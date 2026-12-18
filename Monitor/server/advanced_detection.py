import asyncio
import hashlib
import json
import logging
import os
import time
import requests
import numpy as np
from sklearn.ensemble import IsolationForest
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Any, Optional, Tuple
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler
from server.ip_reputation import get_ip_reputation
from server.backup_integration import handle_critical_threat
from server.websocket_manager import manager

logger = logging.getLogger(__name__)

# File patterns to ignore for monitoring
IGNORED_EXTENSIONS = {'.tmp', '.log', '.swp', '.bak', '.cache', '.pkl', '.pyc', '__pycache__'}
IGNORED_DIRECTORIES = {'__pycache__', '.git', '.svn', 'node_modules', '.vscode'}
IGNORED_FILES = {'anomaly_model.pkl', 'model_backup.pkl'}

# Recovery state and duplicate prevention
LAST_EVENTS = {}  # Track last event timestamps to prevent duplicates
BACKEND_BASE_URL = "http://localhost:5000"  # Backend API URL

# Project configuration mapping - will be populated from MongoDB
PROJECTS = {}  # {project_path: project_id}

async def load_project_ids_from_db(threat_logs_collection):
    """Load real project IDs from MongoDB sites collection"""
    global PROJECTS
    try:
        if threat_logs_collection is None:
            return
        
        # Get sites collection from same database
        sites_collection = threat_logs_collection.database.sites
        
        # Clear existing mappings and reload
        PROJECTS.clear()
        
        # Load all sites and map paths to project IDs
        cursor = sites_collection.find({})
        async for site in cursor:
            project_path = site.get("projectPath", "")
            project_id = str(site.get("_id"))
            if project_path and project_id:
                PROJECTS[project_path] = project_id
                logger.info(f"Loaded project mapping: {project_path} -> {project_id}")
                
        logger.info(f"Loaded {len(PROJECTS)} project mappings from database")
    except Exception as e:
        logger.error(f"Error loading project IDs from database: {e}")

def is_recovering(site_id: str) -> bool:
    """Check if a site is currently in recovery mode"""
    try:
        response = requests.get(
            f"{BACKEND_BASE_URL}/api/recovery/state",
            params={"siteId": site_id},
            timeout=1
        )
        if response.status_code == 200:
            return response.json().get("isRecovering", False)
    except Exception as e:
        logger.warning(f"Failed to check recovery state for {site_id}: {e}")
    return False

def is_duplicate_event(file_path: str) -> bool:
    """Check if this is a duplicate event within 1 second"""
    global LAST_EVENTS
    now = time.time()
    if file_path in LAST_EVENTS and now - LAST_EVENTS[file_path] < 1:
        return True
    LAST_EVENTS[file_path] = now
    return False

def should_ignore_file(file_path: str) -> bool:
    """Check if file should be ignored (backup files, etc.)"""
    file_name = os.path.basename(file_path)
    file_lower = file_path.lower()
    
    # Ignore backup files
    if ".env.backup" in file_path:
        return True
    if "backup" in file_lower:
        return True
    if file_name.endswith(".backup"):
        return True
    if file_name.endswith(".bak"):
        return True
        
    # Ignore temporary files
    if file_name.startswith(".~"):
        return True
    if file_name.endswith("~"):
        return True
        
    return False

def get_site_id_from_path(file_path: str) -> str:
    """Get site ID from file path using PROJECTS mapping with flexible path matching"""
    # Normalize the file path for consistent comparison
    normalized_path = os.path.normpath(file_path).replace('\\', '/')
    
    for project_path, site_id in PROJECTS.items():
        # Normalize project path as well
        normalized_project_path = os.path.normpath(project_path).replace('\\', '/')
        
        # Check if the normalized file path starts with normalized project path
        if normalized_path.startswith(normalized_project_path):
            logger.debug(f"Path match found: {normalized_path} -> {site_id} (via {normalized_project_path})")
            return site_id
            
        # Also check if any part of the path contains the project identifier
        # This handles cases where paths might be slightly different
        project_identifier = os.path.basename(normalized_project_path)
        if project_identifier and project_identifier in normalized_path:
            logger.debug(f"Fuzzy path match found: {normalized_path} -> {site_id} (via identifier {project_identifier})")
            return site_id
    
    logger.debug(f"No site ID found for path: {normalized_path}")
    return ""

def get_site_url_for_project(file_path: str) -> Optional[str]:
    """Get site URL for project based on file path"""
    # For now, return localhost as default since that's our demo site
    # In a real system, this would look up the site URL from the project configuration
    if "localhost" in file_path.lower() or file_path.startswith(("C:", "D:", "E:", "/")):
        return "http://localhost:5173"
    
    # Try to determine from project path if available
    for path, project_id in PROJECTS.items():
        if file_path.startswith(path):
            # Default to localhost for demo purposes
            return "http://localhost:5173"
    
    return "http://localhost:5173"  # Fallback to localhost

# Global instances - initialized lazily to avoid event loop issues
file_tampering_detector = None
attack_fingerprinting = None
risk_scoring_engine = None
behavioral_detector = None
threat_correlation = None

def _get_instances(threat_logs_collection=None):
    """Get or create global instances safely"""
    global attack_fingerprinting, risk_scoring_engine, behavioral_detector, threat_correlation
    
    if attack_fingerprinting is None:
        attack_fingerprinting = AttackFingerprinting(threat_logs_collection)
        risk_scoring_engine = RiskScoringEngine()
        behavioral_detector = BehavioralAnomalyDetector(threat_logs_collection)
        threat_correlation = ThreatCorrelationEngine()
        logger.info("Advanced detection instances initialized")
    
    return attack_fingerprinting, risk_scoring_engine, behavioral_detector, threat_correlation

class FileTamperingDetector(FileSystemEventHandler):
    """Real-time file tampering detection"""
    
    def __init__(self, project_paths: List[str], callback, threat_logs_collection=None, loop=None):
        self.project_paths = project_paths
        self.callback = callback
        self.threat_logs_collection = threat_logs_collection
        self.loop = loop
        self.file_hashes = {}  # Track file integrity
        self.observers = []
        
    async def initialize_hashes(self):
        """Initialize file hashes for integrity checking"""
        for project_path in self.project_paths:
            if os.path.exists(project_path):
                await self._scan_directory(project_path)
    
    async def _scan_directory(self, directory: str):
        """Scan directory and compute file hashes"""
        for root, dirs, files in os.walk(directory):
            for file in files:
                file_path = os.path.join(root, file)
                try:
                    file_hash = await self._compute_file_hash(file_path)
                    self.file_hashes[file_path] = file_hash
                except Exception as e:
                    logger.warning(f"Failed to hash {file_path}: {e}")
    
    async def _compute_file_hash(self, file_path: str) -> str:
        """Compute SHA-256 hash of file"""
        hash_sha256 = hashlib.sha256()
        try:
            with open(file_path, "rb") as f:
                for chunk in iter(lambda: f.read(4096), b""):
                    hash_sha256.update(chunk)
            return hash_sha256.hexdigest()
        except Exception:
            return ""
    
    def on_modified(self, event):
        """Handle file modification events"""
        if not event.is_directory:
            if self.loop:
                asyncio.run_coroutine_threadsafe(
                    self._handle_file_change(event.src_path, "modified"),
                    self.loop
                )
            else:
                # Fallback for when no loop is available
                try:
                    loop = asyncio.get_running_loop()
                    asyncio.create_task(self._handle_file_change(event.src_path, "modified"))
                except RuntimeError:
                    logger.error("No event loop available for file event handling")
    
    def on_created(self, event):
        """Handle file creation events"""
        if not event.is_directory:
            if self.loop:
                asyncio.run_coroutine_threadsafe(
                    self._handle_file_change(event.src_path, "created"),
                    self.loop
                )
            else:
                # Fallback for when no loop is available
                try:
                    loop = asyncio.get_running_loop()
                    asyncio.create_task(self._handle_file_change(event.src_path, "created"))
                except RuntimeError:
                    logger.error("No event loop available for file event handling")
    
    def on_deleted(self, event):
        """Handle file deletion events"""
        if not event.is_directory:
            if self.loop:
                asyncio.run_coroutine_threadsafe(
                    self._handle_file_change(event.src_path, "deleted"),
                    self.loop
                )
            else:
                # Fallback for when no loop is available
                try:
                    loop = asyncio.get_running_loop()
                    asyncio.create_task(self._handle_file_change(event.src_path, "deleted"))
                except RuntimeError:
                    logger.error("No event loop available for file event handling")
    
    async def _handle_file_change(self, file_path: str, event_type: str):
        """Handle file change events"""
        try:
            # Check if this is a monitored project file
            is_monitored = any(file_path.startswith(path) for path in self.project_paths)
            if not is_monitored:
                return
            
            # Skip ignored files and directories
            file_name = os.path.basename(file_path)
            file_dir = os.path.dirname(file_path)
            
            # Check ignored extensions
            if any(file_path.endswith(ext) for ext in IGNORED_EXTENSIONS):
                return
                
            # Check ignored directories
            if any(ignored_dir in file_dir for ignored_dir in IGNORED_DIRECTORIES):
                return
                
            # Check ignored files
            if file_name in IGNORED_FILES:
                return
            
            # NEW: Check if this is a backup file that should be ignored
            if should_ignore_file(file_path):
                logger.info(f"Ignoring backup/temporary file: {file_path}")
                return
            
            # NEW: Check for duplicate events
            if is_duplicate_event(file_path):
                logger.debug(f"Skipping duplicate event for: {file_path}")
                return
            
            # NEW: Check if site is in recovery mode
            site_id = get_site_id_from_path(file_path)
            if site_id:
                recovering = is_recovering(site_id)
                logger.debug(f"Recovery check for {site_id}: {recovering}")
                
                if recovering:
                    logger.info(f"Skipping event during recovery for site {site_id}: {file_path}")
                    return
            else:
                logger.debug(f"No site ID found for path: {file_path}")
            
            current_hash = ""
            if event_type != "deleted":
                current_hash = await self._compute_file_hash(file_path)
            
            previous_hash = self.file_hashes.get(file_path, "")
            
            # Detect tampering
            if event_type == "modified" and previous_hash and current_hash != previous_hash:
                await self.callback({
                    "type": "File Tampering",
                    "severity": "Critical",
                    "file_path": file_path,
                    "event_type": event_type,
                    "previous_hash": previous_hash,
                    "current_hash": current_hash
                }, self.threat_logs_collection)
            elif event_type == "created":
                await self.callback({
                    "type": "File Creation",
                    "severity": "Medium", 
                    "file_path": file_path,
                    "event_type": event_type,
                    "file_hash": current_hash
                }, self.threat_logs_collection)
            elif event_type == "deleted":
                await self.callback({
                    "type": "File Deletion",
                    "severity": "High",
                    "file_path": file_path,
                    "event_type": event_type,
                    "previous_hash": previous_hash
                }, self.threat_logs_collection)
            
            # Update hash tracking
            if event_type != "deleted":
                self.file_hashes[file_path] = current_hash
            else:
                self.file_hashes.pop(file_path, None)
                
        except Exception as e:
            logger.error(f"Error handling file change {file_path}: {e}")
    
    def start_monitoring(self):
        """Start file monitoring"""
        for project_path in self.project_paths:
            if os.path.exists(project_path):
                observer = Observer()
                observer.schedule(self, project_path, recursive=True)
                observer.start()
                self.observers.append(observer)
                logger.info(f"Started file monitoring for: {project_path}")
    
    def stop_monitoring(self):
        """Stop file monitoring"""
        for observer in self.observers:
            observer.stop()
            observer.join()

class AttackFingerprinting:
    """Self-learning attack fingerprinting system"""
    
    def __init__(self, threat_logs_collection=None):
        self.threat_logs = threat_logs_collection
        self.fingerprints = {}  # Known attack fingerprints
        self.fingerprint_stats = defaultdict(lambda: {"count": 0, "last_seen": None, "severity": "Low"})
        # Don't load fingerprints at initialization to avoid event loop issues
        self._loaded = False
    
    async def load_fingerprints(self):
        """Load existing fingerprints from database"""
        if self._loaded or self.threat_logs is None:
            return
            
        try:
            # Load recent threats to build fingerprint database
            recent_threats = await self.threat_logs.find({"threat_type": {"$ne": None}}).sort("timestamp", -1).to_list(1000)
            
            for threat in recent_threats:
                # Build fingerprint from threat data
                fingerprint = self.generate_fingerprint(
                    threat.get("ip", ""),
                    threat.get("user_agent", ""),
                    threat.get("payload", ""),
                    threat.get("endpoint", "")
                )
                
                # Update fingerprint statistics
                stats = self.fingerprint_stats[fingerprint]
                stats["count"] += 1
                stats["last_seen"] = threat.get("timestamp", datetime.now(timezone.utc))
                stats["severity"] = threat.get("severity", "Low")
            
            self._loaded = True
            logger.info(f"Loaded {len(self.fingerprint_stats)} attack fingerprints")
            
        except Exception as e:
            logger.error(f"Failed to load fingerprints: {e}")
            # Don't fail - continue with empty fingerprints
            self._loaded = True
    
    def generate_fingerprint(self, ip: str, user_agent: str, payload: str, endpoint: str) -> str:
        """Generate attack fingerprint"""
        fingerprint_data = {
            "ip": ip[:15],  # Truncate for privacy
            "user_agent": user_agent[:100] if user_agent else "",
            "payload_pattern": self._extract_payload_pattern(payload),
            "endpoint": endpoint[:50]
        }
        
        fingerprint_str = json.dumps(fingerprint_data, sort_keys=True)
        return hashlib.md5(fingerprint_str.encode()).hexdigest()
    
    def _extract_payload_pattern(self, payload: str) -> str:
        """Extract attack pattern from payload"""
        # Normalize payload for pattern matching
        normalized = payload.lower()[:200]  # First 200 chars, lowercase
        
        # Replace common values with placeholders
        replacements = {
            r'\d+': 'NUM',
            r'[a-f0-9]{32,}': 'HASH',
            r'[a-f0-9]{8,}': 'SHORT_HASH',
            r"'[^']*'": "'STRING'",
            r'"[^"]*"': '"STRING"',
            r'\s+': ' '
        }
        
        import re
        for pattern, replacement in replacements.items():
            normalized = re.sub(pattern, replacement, normalized)
        
        return normalized.strip()
    
    def check_fingerprint(self, fingerprint: str, threat_type: str, severity: str) -> Tuple[bool, Dict]:
        """Check if fingerprint matches known attacks"""
        stats = self.fingerprint_stats.get(fingerprint, {"count": 0, "last_seen": None, "severity": "Low"})
        
        # If fingerprint seen before, it's likely a repeat attack
        is_match = stats["count"] > 0
        
        # Update fingerprint statistics
        stats["count"] += 1
        stats["last_seen"] = datetime.now(timezone.utc)
        stats["severity"] = severity
        self.fingerprint_stats[fingerprint] = stats
        
        # Enhance severity for repeat attacks
        if is_match:
            enhanced_severity = self._enhance_severity(severity, stats["count"])
            return True, {"original_severity": severity, "enhanced_severity": enhanced_severity, "attack_count": stats["count"]}
        
        return False, {"original_severity": severity, "enhanced_severity": severity, "attack_count": 1}
    
    def _enhance_severity(self, original_severity: str, attack_count: int) -> str:
        """Enhance severity based on attack frequency"""
        severity_map = {"Low": "Medium", "Medium": "High", "High": "Critical", "Critical": "Critical"}
        
        if attack_count >= 5:
            return "Critical"
        elif attack_count >= 3:
            return severity_map.get(original_severity, "High")
        elif attack_count >= 2:
            return original_severity
        
        return original_severity

class RiskScoringEngine:
    """Advanced risk scoring engine"""
    
    def __init__(self):
        self.risk_weights = {
            "SQL Injection": 40,
            "XSS": 30,
            "DDoS": 20,
            "Command Injection": 45,
            "Path Traversal": 25,
            "File Tampering": 80,
            "Behavioral Anomaly": 25,
            "Fingerprint Match": 35,
            "Multi-Vector Attack": 60
        }
        
        self.cumulative_risk_scores = defaultdict(lambda: {"score": 0, "last_reset": datetime.now(timezone.utc), "threats": []})
    
    def calculate_risk_score(self, threat_data: Dict) -> Tuple[int, str, List[str]]:
        """Calculate comprehensive risk score"""
        base_score = 0
        risk_factors = []
        
        # Base threat score
        threat_type = threat_data.get("threat_type", "")
        if threat_type in self.risk_weights:
            base_score += self.risk_weights[threat_type]
            risk_factors.append(f"Threat type: {threat_type}")
        
        # Severity multiplier
        severity = threat_data.get("severity", "Low")
        severity_multipliers = {"Low": 1.0, "Medium": 1.5, "High": 2.0, "Critical": 3.0}
        base_score = int(base_score * severity_multipliers.get(severity, 1.0))
        risk_factors.append(f"Severity: {severity}")
        
        # IP reputation
        ip_rep = threat_data.get("ip_reputation", {})
        if ip_rep.get("blacklisted"):
            base_score += 30
            risk_factors.append("Blacklisted IP")
        
        ip_risk_score = ip_rep.get("risk_score", 0)
        if ip_risk_score >= 70:
            base_score += 20
            risk_factors.append("High IP risk score")
        
        # Request rate anomaly
        request_rate = threat_data.get("ip_request_rate", 0)
        if request_rate > 30:  # High request rate
            base_score += 15
            risk_factors.append("High request rate")
        
        # Payload size anomaly
        payload_size = threat_data.get("payload_size", 0)
        if payload_size > 5000:
            base_score += 10
            risk_factors.append("Large payload")
        
        # Geographic risk (simplified)
        geo_location = threat_data.get("geo_location", {})
        if geo_location.get("country") in ["CN", "RU", "KP", "IR"]:  # High-risk countries
            base_score += 10
            risk_factors.append("High-risk geography")
        
        # Multi-vector detection
        if threat_data.get("multi_vector", False):
            base_score += 20
            risk_factors.append("Multi-vector attack")
        
        return min(base_score, 100), self._get_risk_level(base_score), risk_factors
    
    def update_cumulative_risk(self, ip: str, threat_data: Dict) -> Tuple[int, bool]:
        """Update and check cumulative risk per IP"""
        current_time = datetime.now(timezone.utc)
        ip_risk = self.cumulative_risk_scores[ip]
        
        # Reset if older than 24 hours
        if (current_time - ip_risk["last_reset"]).hours > 24:
            ip_risk = {"score": 0, "last_reset": current_time, "threats": []}
        
        # Add current threat
        threat_score, _, _ = self.calculate_risk_score(threat_data)
        ip_risk["score"] += threat_score
        ip_risk["threats"].append({
            "timestamp": current_time,
            "threat_type": threat_data.get("threat_type"),
            "score": threat_score
        })
        
        # Keep only last 24 hours of threats
        ip_risk["threats"] = [
            t for t in ip_risk["threats"] 
            if (current_time - t["timestamp"]).hours <= 24
        ]
        
        self.cumulative_risk_scores[ip] = ip_risk
        
        # Check if cumulative risk exceeds threshold
        autoheal_threshold = 100
        should_autoheal = ip_risk["score"] >= autoheal_threshold
        
        return ip_risk["score"], should_autoheal
    
    def _get_risk_level(self, score: int) -> str:
        """Get risk level from score"""
        if score >= 80:
            return "Critical"
        elif score >= 60:
            return "High"
        elif score >= 40:
            return "Medium"
        else:
            return "Low"

class BehavioralAnomalyDetector:
    """Advanced behavioral anomaly detection"""
    
    def __init__(self, threat_logs_collection=None):
        self.threat_logs = threat_logs_collection
        self.models = {}
        self.request_patterns = defaultdict(lambda: deque(maxlen=100))  # Store recent requests
        self.endpoint_patterns = defaultdict(lambda: deque(maxlen=50))   # Per-endpoint patterns
        self.is_trained = False
        
    def extract_features(self, request_data: Dict) -> np.ndarray:
        """Extract features from request data"""
        features = []
        
        # Basic request features
        features.append(len(request_data.get("payload", "")))  # Payload size
        features.append(request_data.get("payload", "").count("<"))  # HTML tags count
        features.append(request_data.get("payload", "").count("="))  # Assignment count
        features.append(len(request_data.get("user_agent", "")))  # User agent length
        features.append(request_data.get("payload", "").count(" "))  # Space count
        features.append(request_data.get("payload", "").count(";"))  # Semicolon count
        
        # Pattern features
        payload = request_data.get("payload", "").lower()
        features.append(1 if "script" in payload else 0)
        features.append(1 if "select" in payload else 0)
        features.append(1 if "union" in payload else 0)
        features.append(1 if "javascript:" in payload else 0)
        features.append(1 if "../" in payload else 0)
        
        return np.array(features).reshape(1, -1)
    
    async def train_model(self, endpoint: str = "global"):
        """Train anomaly detection model"""
        try:
            if self.threat_logs is None:
                logger.warning("No database connection available for training")
                return
                
            # Severity mapping for numeric conversion
            severity_map = {
                "Low": 1,
                "Medium": 2,
                "High": 3,
                "Critical": 4
            }
            
            # Get recent threat logs for training (both threats and normal requests)
            recent_logs = await self.threat_logs.find({
                "timestamp": {"$gte": datetime.now(timezone.utc) - timedelta(hours=24)}
            }).to_list(1000)
            
            # Extract features from threat logs
            features = []
            for log in recent_logs:
                features.append([
                    log.get("ip_request_rate", 0),
                    log.get("payload_size", 0),
                    log.get("score", 0),
                    severity_map.get(log.get("severity", "Low"), 1)
                ])
            
            if len(features) >= 50:  # Minimum samples for training
                # Train Isolation Forest
                model = IsolationForest(
                    contamination=0.02,
                    random_state=42
                )
                model.fit(features)
                self.models[endpoint] = model
                self.is_trained = True
                logger.info(f"Trained behavioral anomaly model for {endpoint} with {len(features)} samples")
            else:
                logger.warning(f"Insufficient data for training {endpoint}: {len(features)} samples")
                
        except Exception as e:
            logger.error(f"Failed to train anomaly model: {e}")
    
    def detect_anomaly(self, request_data: Dict, endpoint: str = "global") -> Tuple[bool, float]:
        """Detect behavioral anomaly"""
        if not self.is_trained or endpoint not in self.models:
            return False, 0.0
        
        try:
            # Use same feature extraction as training
            severity_map = {
                "Low": 1,
                "Medium": 2,
                "High": 3,
                "Critical": 4
            }
            
            features = [[
                request_data.get("ip_request_rate", 0),
                request_data.get("payload_size", 0),
                request_data.get("score", 0),
                severity_map.get(request_data.get("severity", "Low"), 1)
            ]]
            
            model = self.models[endpoint]
            
            # Predict anomaly (-1 for anomaly, 1 for normal)
            prediction = model.predict(features)[0]
            anomaly_score = model.decision_function(features)[0]
            
            is_anomaly = prediction == -1
            return is_anomaly, float(anomaly_score)
            
        except Exception as e:
            logger.error(f"Anomaly detection error: {e}")
            return False, 0.0

class ThreatCorrelationEngine:
    """Threat correlation and deduplication"""
    
    def __init__(self):
        self.recent_threats = deque(maxlen=1000)  # Store recent threats
        self.correlation_window = 300  # 5 minutes correlation window
        
    async def correlate_threat(self, threat_data: Dict) -> Dict:
        """Correlate threat with recent attacks"""
        current_time = datetime.now(timezone.utc)
        correlated_threats = []
        
        # Find related threats in correlation window
        for recent_threat in self.recent_threats:
            time_diff = (current_time - recent_threat["timestamp"]).total_seconds()
            
            if time_diff <= self.correlation_window:
                # Check for correlation patterns
                correlation_score = self._calculate_correlation(threat_data, recent_threat)
                
                if correlation_score > 0.7:  # High correlation threshold
                    correlated_threats.append({
                        "threat": recent_threat,
                        "correlation_score": correlation_score,
                        "time_diff": time_diff
                    })
        
        # Detect multi-vector attacks
        is_multi_vector = len(correlated_threats) >= 2 and self._is_multi_vector(threat_data, correlated_threats)
        
        # Update threat data with correlation info
        enhanced_threat = threat_data.copy()
        enhanced_threat.update({
            "correlated_threats": len(correlated_threats),
            "multi_vector": is_multi_vector,
            "correlation_details": correlated_threats[:5]  # Store top 5 correlations
        })
        
        # Add to recent threats
        self.recent_threats.append({
            **threat_data,
            "timestamp": current_time
        })
        
        return enhanced_threat
    
    def _calculate_correlation(self, threat1: Dict, threat2: Dict) -> float:
        """Calculate correlation score between two threats"""
        score = 0.0
        
        # IP correlation
        if threat1.get("ip") == threat2.get("ip"):
            score += 0.4
        
        # User agent correlation
        ua1 = threat1.get("user_agent", "")
        ua2 = threat2.get("user_agent", "")
        if ua1 and ua2 and ua1 == ua2:
            score += 0.2
        
        # Threat type correlation
        if threat1.get("threat_type") == threat2.get("threat_type"):
            score += 0.2
        
        # Endpoint correlation
        if threat1.get("endpoint") == threat2.get("endpoint"):
            score += 0.1
        
        # Payload pattern correlation
        payload1 = threat1.get("payload", "")[:100]
        payload2 = threat2.get("payload", "")[:100]
        if payload1 and payload2:
            # Simple similarity check
            common_chars = set(payload1.lower()) & set(payload2.lower())
            similarity = len(common_chars) / max(len(set(payload1.lower())), len(set(payload2.lower())))
            score += similarity * 0.1
        
        return min(score, 1.0)
    
    def _is_multi_vector(self, current_threat: Dict, correlated_threats: List[Dict]) -> bool:
        """Detect if this is a multi-vector attack"""
        threat_types = {current_threat.get("threat_type")}
        
        for corr in correlated_threats:
            threat_types.add(corr["threat"].get("threat_type"))
        
        # Multi-vector if different attack types from same source
        return len(threat_types) >= 2

# Global instances
file_tampering_detector = None
attack_fingerprinting = None
risk_scoring_engine = None
behavioral_detector = None
threat_correlation = None

async def initialize_advanced_detection(project_paths: List[str] = None, threat_logs_collection=None, loop=None):
    """Initialize advanced detection components"""
    global file_tampering_detector
    
    # Initialize detection instances with database
    _get_instances(threat_logs_collection)
    
    # Load real project IDs from database
    await load_project_ids_from_db(threat_logs_collection)
    
    # Initialize file tampering detection with actual project paths from database
    if PROJECTS:
        # Use project paths from database mappings
        actual_project_paths = list(PROJECTS.keys())
        file_tampering_detector = FileTamperingDetector(actual_project_paths, handle_file_tampering_event, threat_logs_collection, loop)
        await file_tampering_detector.initialize_hashes()
        file_tampering_detector.start_monitoring()
        
        print(f"Started file monitoring for {len(actual_project_paths)} projects:")
        for path, project_id in PROJECTS.items():
            print(f"  {path} (Project ID: {project_id})")
    else:
        # Fallback to provided paths if no projects in database
        if project_paths:
            file_tampering_detector = FileTamperingDetector(project_paths, handle_file_tampering_event, threat_logs_collection, loop)
            await file_tampering_detector.initialize_hashes()
            file_tampering_detector.start_monitoring()
            print(f"File monitoring enabled for {len(project_paths)} projects:")
            for path in project_paths:
                project_id = get_project_id(path)
                print(f"  - {path} (Project ID: {project_id})")
        else:
            print("No project paths provided for file monitoring")
    
    # Train behavioral models
    attack_fingerprinting, risk_scoring_engine, behavioral_detector, threat_correlation = _get_instances(threat_logs_collection)
    await behavioral_detector.train_model()

async def handle_file_tampering_event(event_data: Dict, threat_logs_collection=None):
    """Handle file tampering events"""
    try:
        if threat_logs_collection is None:
            logger.error("No database collection available for file tampering logging")
            return
        
        # Get real project ID from file path
        file_path = event_data.get("file_path", "")
        project_id = get_project_id(file_path) or "unknown_project"
        
        # Filter out backup files and recovery artifacts
        if ".env.backup" in file_path:
            logger.info(f"Skipping backup file: {file_path}")
            return
            
        if "backup-agent" in file_path:
            logger.info(f"Skipping backup-agent file: {file_path}")
            return
            
        # Check for common recovery artifacts
        recovery_artifacts = [
            ".backup.", ".bak", ".tmp", ".restore", ".recovery",
            "recovery.log", "restore.log", ".env.old", ".env.previous"
        ]
        
        if any(artifact in file_path for artifact in recovery_artifacts):
            logger.info(f"Skipping recovery artifact: {file_path}")
            return
        
        # Check if site is currently recovering
        try:
            import aiohttp
            async with aiohttp.ClientSession() as session:
                recovery_url = "http://localhost:3000/api/recovery/state"
                params = {"siteId": project_id}
                
                try:
                    async with session.get(recovery_url, params=params, timeout=2) as response:
                        if response.status == 200:
                            recovery_data = await response.json()
                            if recovery_data.get("isRecovering"):
                                logger.info(f"Skipping filesystem event during recovery for site {project_id}: {file_path}")
                                return
                except Exception as recovery_check_error:
                    logger.warning(f"Failed to check recovery state: {recovery_check_error}")
                    # Continue with logging if recovery check fails
                    
        except ImportError:
            logger.warning("aiohttp not available, skipping recovery state check")
        except Exception as e:
            logger.warning(f"Error checking recovery state: {e}")
            # Continue with logging if recovery check fails
        
        # Get the site URL for this project
        site_url = get_site_url_for_project(file_path) or "http://localhost:5173"
        
        # Create threat log entry
        threat_entry = {
            "ip": "FileSystem",
            "method": "FILE_EVENT",
            "endpoint": event_data["file_path"],
            "payload": json.dumps(event_data),
            "threat_type": event_data["type"],
            "severity": event_data["severity"],
            "score": 80 if event_data["severity"] == "Critical" else 40,
            "ip_request_rate": 0,
            "payload_size": len(json.dumps(event_data)),
            "ip_reputation": {"blacklisted": False, "risk_score": 0},
            "action": "recover" if event_data["severity"] == "Critical" else "log",
            "blocked": event_data["severity"] == "Critical",
            "user_agent": "FileSystemMonitor",
            "geo_location": {"country": "Local"},
            "detection_engine": "FileMonitor v1.0",
            "false_positive": False,
            "attack_pattern_id": "CWE-541" if event_data["type"] == "File Tampering" else None,
            "alert_status": "new",
            "timestamp": datetime.now(timezone.utc),
            "site_url": site_url
        }
        
        # Insert into database
        await threat_logs_collection.insert_one(threat_entry)
        
        # Broadcast to dashboards
        await manager.broadcast({
            "type": "threat", 
            "data": {**threat_entry, "timestamp": threat_entry["timestamp"].isoformat() + "Z"}
        })
        
        # Trigger AutoHeal for critical file tampering
        if event_data["severity"] == "Critical":
            await handle_critical_threat(project_id, threat_entry)
        
        logger.warning(f"File tampering detected: {event_data}")
        
    except Exception as e:
        logger.error(f"Error handling file tampering event: {e}")

async def enhanced_threat_detection(request_data: Dict, threat_logs_collection=None) -> Dict:
    """Enhanced threat detection with all advanced features"""
    try:
        # Safety check: ensure request_data is a dictionary
        if isinstance(request_data, str):
            logger.warning(f"enhanced_threat_detection received string instead of dict: {request_data[:100]}...")
            return {"threat_type": "UNKNOWN", "severity": "Low", "score": 0}
        
        # Get instances safely (lazy initialization)
        attack_fingerprinting, risk_scoring_engine, behavioral_detector, threat_correlation = _get_instances(threat_logs_collection)
        
        # Extract basic request info
        ip = request_data.get("ip", "")
        user_agent = request_data.get("user_agent", "")
        payload = request_data.get("payload", "")
        endpoint = request_data.get("endpoint", "")
        
        # 1. Attack fingerprinting
        fingerprint = attack_fingerprinting.generate_fingerprint(ip, user_agent, payload, endpoint)
        is_fingerprint_match, fingerprint_info = attack_fingerprinting.check_fingerprint(
            fingerprint, 
            request_data.get("threat_type", ""),
            request_data.get("severity", "Low")
        )
        
        # 2. Behavioral anomaly detection
        is_behavioral_anomaly, anomaly_score = behavioral_detector.detect_anomaly(request_data)
        
        # 3. Threat correlation
        correlated_threat = await threat_correlation.correlate_threat(request_data)
        
        # 4. Enhanced risk scoring
        risk_score, risk_level, risk_factors = risk_scoring_engine.calculate_risk_score(correlated_threat)
        cumulative_score, should_autoheal = risk_scoring_engine.update_cumulative_risk(ip, correlated_threat)
        
        # 5. Update threat data with enhanced information
        enhanced_threat = correlated_threat.copy()
        enhanced_threat.update({
            "fingerprint": fingerprint,
            "fingerprint_match": is_fingerprint_match,
            "fingerprint_info": fingerprint_info,
            "behavioral_anomaly": is_behavioral_anomaly,
            "anomaly_score": anomaly_score,
            "risk_score": risk_score,
            "risk_level": risk_level,
            "cumulative_risk_score": cumulative_score,
            "risk_factors": risk_factors,
            "should_autoheal": should_autoheal
        })
        
        # 6. Update threat type if enhanced detection found something
        if is_fingerprint_match and fingerprint_info["enhanced_severity"] != request_data.get("severity"):
            enhanced_threat["threat_type"] = "Fingerprint Match"
            enhanced_threat["severity"] = fingerprint_info["enhanced_severity"]
        elif is_behavioral_anomaly:
            enhanced_threat["threat_type"] = "Behavioral Anomaly"
            enhanced_threat["severity"] = "Medium"
        
        # 7. Trigger AutoHeal if needed
        if should_autoheal:
            # Get project ID from endpoint if it's a file path
            project_id = get_project_id(enhanced_threat.get("endpoint", "")) or "enhanced_detection"
            await handle_critical_threat(project_id, enhanced_threat)
        
        return enhanced_threat
        
    except Exception as e:
        logger.error(f"Error in enhanced threat detection: {e}")
        return request_data

async def shutdown_advanced_detection():
    """Shutdown advanced detection components"""
    global file_tampering_detector
    
    if file_tampering_detector:
        file_tampering_detector.stop_monitoring()
        logger.info("File tampering detection stopped")
