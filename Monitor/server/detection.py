import re

import numpy as np

from sklearn.ensemble import IsolationForest

from datetime import datetime, timezone
import pytz

import os

import joblib

from collections import deque, defaultdict

from typing import Tuple, Optional

from server.websocket_manager import manager

from server.ip_reputation import get_ip_reputation

from server.geo_enrichment import get_geo_location, get_geo_location_structured

from server.backup_integration import handle_critical_threat

import logging

# Import advanced detection features
try:
    from server.advanced_detection import enhanced_threat_detection
    ADVANCED_DETECTION_ENABLED = True
except ImportError:
    ADVANCED_DETECTION_ENABLED = False
    logging.warning("Advanced detection features not available")


logging.basicConfig(level=logging.INFO)

logger = logging.getLogger(__name__)


# Route whitelisting configuration
WHITELISTED_ROUTES = [
    "/api/auth/login",
    "/api/auth/register",
    "/api/auth/logout",
    "/api/auth/user"
]

# Improved SQL Injection patterns
SQLI_PATTERNS = [
    r"(?:\'|\").*?\s+(?:OR|AND)\s+\d+=\d+",        # ' OR 1=1
    r"(?:\'|\").*?\s+(?:OR|AND)\s+[\'\"]\d*[\'\"]\s*=\s*[\'\"]\d*[\'\"]",  # ' OR '1'='1'
    r"(?:\'|\").*?\s+UNION\s+.*?\s+SELECT",       # ' UNION SELECT
    r"(?:\'|\").*?\s+DROP\s+TABLE",               # ' DROP TABLE
    r"(?:\'|\").*?\s+INSERT\s+INTO",              # ' INSERT INTO
    r"(?:\'|\").*?\s+DELETE\s+FROM",              # ' DELETE FROM
    r"(?:\'|\").*?\s+UPDATE\s+.*?\s+SET",         # ' UPDATE SET
    r"(?:\'|\").*?--",                           # Comments at end
    r"(?:\'|\").*?#",                            # Comments at end
    r"\bUNION\b.*\bSELECT\b",                  # UNION SELECT (standalone)
    r"\bDROP\b\s+\bTABLE\b",                   # DROP TABLE (standalone)
    r"\bINSERT\b\s+\bINTO\b",                  # INSERT INTO (standalone)
    r"\bDELETE\b\s+\bFROM\b",                  # DELETE FROM (standalone)
    r"\bUPDATE\b\s+\bSET\b",                   # UPDATE SET (standalone)
    r"\bSELECT\b.*\bFROM\b.*\b(?:WHERE|GROUP|ORDER|HAVING|LIMIT)\b",  # SELECT FROM WHERE/GROUP/ORDER/HAVING/LIMIT
    r"(?:\'|\")\s*OR\s+[\'\"]\d*[\'\"]\s*=\s*[\'\"]\d*[\'\"]",  # 'OR'1'='1' without spaces
    r"(?:\'|\")\s*AND\s+[\'\"]\d*[\'\"]\s*=\s*[\'\"]\d*[\'\"]", # 'AND'1'='1' without spaces
    r"(\%27)|(\')|(\-\-)|(\%23)|(#)",          # quotes and comments
]


# Initial unsupervised anomaly detector

detector = IsolationForest(contamination=0.05, random_state=42)



# Try load persisted model if available

MODEL_FILE = "anomaly_model.pkl"

if os.path.exists(MODEL_FILE):

    try:

        detector = joblib.load(MODEL_FILE)

    except Exception:

        # Fallback to default detector

        detector = IsolationForest(contamination=0.05, random_state=42)



# Simple in-memory stats for rate-based anomaly detection

_ip_events = defaultdict(lambda: deque(maxlen=100))  # store recent timestamps per IP

_global_payload_stats = deque(maxlen=500)  # store recent payload lengths for simple z-score



def _calc_rate_per_minute(ip: str, now: datetime) -> float:

    q = _ip_events[ip]

    # prune entries older than 60s

    while q and (now - q[0]).total_seconds() > 60:

        q.popleft()

    return len(q) / 1.0  # per minute proxy (count in last ~60s)



def _update_stats(ip: str, payload_len: int, now: datetime) -> float:

    _ip_events[ip].append(now)

    _global_payload_stats.append(payload_len)

    return _calc_rate_per_minute(ip, now)



def detect_sql_injection(payload: str) -> bool:
    """Detect SQL injection patterns in payload."""
    for pattern in SQLI_PATTERNS:
        if re.search(pattern, payload, re.IGNORECASE):
            return True
    return False


def rule_based_detection(payload: str):
    """Improved rule-based detection with better SQL injection detection."""
    # Use improved SQL injection detection
    if detect_sql_injection(payload):
        return "SQL Injection", "High"

    # Expanded XSS patterns
    elif re.search(r"<script|<iframe|<object|<embed|javascript:|on\w+\s*=", payload, re.IGNORECASE):
        return "XSS", "Medium"

    # Command Injection
    elif re.search(r";\s*(rm|ls|cat|wget|curl|ping|nc|netcat)", payload, re.IGNORECASE):
        return "Command Injection", "High"

    # Path Traversal
    elif re.search(r"\.\./|\.\.\\|%2e%2e%2f|%2e%2e%5c", payload):
        return "Path Traversal", "Medium"

    # DDoS (large payload)
    elif len(payload) > 5000:
        return "DDoS", "Critical"

    return None, None



def _severity_from_score(score: float) -> str:

    # Map 0-100 score to buckets

    if score >= 80:

        return "Critical"

    if score >= 60:

        return "High"

    if score >= 40:

        return "Medium"

    return "Low"



def _score_layers(rule: Optional[str], rate_anom: bool, size_z: float, ml_anom: bool, rep: dict) -> int:
    score = 0
    
    if rule:
        score += {"SQL Injection": 65, "XSS": 45, "DDoS": 90, "Command Injection": 70, "Path Traversal": 50}.get(rule, 40)
    if rate_anom:
        score += 25
    # payload size z-score contribution (cap at 30)
    score += int(min(max(size_z, 0.0) * 10, 30))
    if ml_anom:
        score += 35
    # IP reputation contribution
    if rep.get("blacklisted"):
        score += 25
    score += int(min(max(int(rep.get("risk_score", 0)), 0), 20))
    
    # Ensure minimum score for demo attacks
    if rule and score < 50:
        score = 50  # Force minimum score for detected threats
    
    return int(min(score, 100))



def _decide_action(severity: str, score: int, rep: dict) -> tuple[str, bool]:

    sev = (severity or "Low").title()

    if sev == "Low":

        action = "allow"

    elif sev == "Medium":

        action = "throttle"

    elif sev == "High":

        action = "block"

    else:

        action = "recover"  # Critical

    if rep.get("blacklisted") or rep.get("risk_score", 0) >= 70:

        if action in ("allow", "throttle"):

            action = "block"

    blocked = action == "block"

    return action, blocked



# --- FIX 1: ADD 'site_url' TO THE FUNCTION SIGNATURE ---

async def detect_and_log(ip, method, endpoint, payload, user_agent: str = "", site_url: str = "unknown", threat_logs_collection=None):

    logger.info(f"Detecting threat for IP: {ip}, method: {method}, endpoint: {endpoint}")

    # Check if endpoint is whitelisted for authentication
    if endpoint in WHITELISTED_ROUTES:
        # Still log for analytics but don't trigger threat detection
        now = datetime.now(timezone.utc)
        log_entry = {
            "ip": ip,
            "method": method,
            "endpoint": endpoint,
            "payload": payload[:200],
            "threat_type": None,
            "severity": None,
            "score": 0,
            "ip_request_rate": 0,
            "payload_size": len(payload),
            "ip_reputation": get_ip_reputation(ip),
            "action": "allow",
            "blocked": False,
            "user_agent": user_agent or "",
            "geo_location": None,
            "detection_engine": "ML-IDS v1.0",
            "false_positive": False,
            "attack_pattern_id": None,
            "alert_status": "whitelisted",
            "timestamp": now.isoformat(),
            "site_url": site_url,
            "reason": "whitelisted authentication route"
        }
        
        try:
            await threat_logs_collection.insert_one(log_entry)
        except Exception as e:
            logger.error(f"Failed to insert whitelisted log: {e}")
        
        return {"threat": False, "reason": "whitelisted authentication route"}

    # Use UTC timezone for consistent storage
    now = datetime.now(timezone.utc)

    payload_len = len(payload)



    # Rule-based detection

    rule_threat, rule_sev = rule_based_detection(payload)



    # Statistical anomaly: request rate and payload size z-score

    rate = _update_stats(ip, payload_len, now)

    rate_threshold = int(os.getenv("RATE_THRESHOLD", 30))

    rate_anom = rate > rate_threshold  # configurable heuristic: >threshold req/min from same IP

    # compute simple z-score for payload size vs recent global

    if len(_global_payload_stats) >= 20:

        arr = np.fromiter(_global_payload_stats, dtype=np.float64)

        mu, sigma = arr.mean(), arr.std() or 1.0

        size_z = abs((payload_len - mu) / sigma)

    else:

        size_z = 0.0



    # ML anomaly detection

    features = np.array([[payload_len, sum(c.isdigit() for c in payload)]])

    ml_anom = False

    try:

        pred = detector.predict(features)[0]

        ml_anom = (pred == -1)

    except Exception:

        # If detector isn't fitted, fit a tiny model on a placeholder baseline

        baseline = np.array([[0, 0], [100, 5], [200, 10], [500, 20], [1000, 50]])

        detector.fit(baseline)

        ml_anom = detector.predict(features)[0] == -1



    size_z_threshold = float(os.getenv("SIZE_Z_THRESHOLD", 3.5))

    # Compose threat

    chosen_type = rule_threat or ("Anomaly (Potential Zero-Day)" if (ml_anom or rate_anom or size_z >= size_z_threshold) else None)

    

    if chosen_type:

        # IP reputation enrichment

        ip_rep = get_ip_reputation(ip)

        score = _score_layers(rule_threat, rate_anom, size_z, ml_anom, ip_rep)

        severity = _severity_from_score(score)

        action, blocked = _decide_action(severity, score, ip_rep)

        

        # Enrichment mapping

        attack_pattern_id = None

        if rule_threat == "SQL Injection":

            attack_pattern_id = "CWE-89"

        elif rule_threat == "XSS":

            attack_pattern_id = "CWE-79"

        elif rule_threat == "DDoS":

            attack_pattern_id = "CAPEC-488"

        elif rule_threat == "Command Injection":

            attack_pattern_id = "CWE-78"

        elif rule_threat == "Path Traversal":

            attack_pattern_id = "CWE-22"

        

        # Geo enrichment (best-effort, fault-tolerant)
        try:
            geo_loc = await get_geo_location(ip)
        except Exception as e:
            logger.warning(f"Geo lookup failed for IP {ip}, continuing without location: {e}")
            geo_loc = None
        
        # Get structured geo data for enhanced analysis
        try:
            geo_data = await get_geo_location_structured(ip)
        except Exception as e:
            logger.warning(f"Structured geo lookup failed for IP {ip}, using fallback: {e}")
            geo_data = {}

        

        log_entry = {

            "ip": ip,

            "method": method,

            "endpoint": endpoint,

            "payload": payload[:200],

            "threat_type": chosen_type,

            "severity": severity,

            "score": score,

            "ip_request_rate": rate,

            "payload_size": payload_len,

            "ip_reputation": ip_rep,

            "action": action,

            "blocked": blocked,

            # Enrichment fields (mandatory)

            "user_agent": user_agent or "",

            "geo_location": geo_loc,

            "detection_engine": "ML-IDS v1.0",

            "false_positive": False,

            "attack_pattern_id": attack_pattern_id,

            "alert_status": "new",

            "timestamp": now.isoformat(),

            "site_url": site_url, 

        }

        try:

            await threat_logs_collection.insert_one(log_entry)

        except Exception as e:

            logger.error(f"Failed to insert threat log: {e}")

            raise

        # Broadcast to dashboards (ensure timestamp is JSON serializable)

        await manager.broadcast({"type": "threat", "data": log_entry})

        # Email notifications are now handled by backend service only
        # Monitor service should only detect threats, not send emails
        if log_entry.get("severity") in ["High", "Critical"] or log_entry.get("score", 0) >= 50:
            logger.info(f"High/Critical threat detected: {log_entry.get('threat_type')} - Backend will handle email notification")

        # Apply enhanced detection if enabled
        if ADVANCED_DETECTION_ENABLED:
            try:
                enhanced_data = await enhanced_threat_detection(log_entry, threat_logs_collection=threat_logs_collection)
                # Update log_entry with enhanced features
                log_entry.update({
                    "fingerprint_match": enhanced_data.get("fingerprint_match", False),
                    "behavioral_anomaly": enhanced_data.get("behavioral_anomaly", False),
                    "risk_score": enhanced_data.get("risk_score", log_entry.get("score", 0)),
                    "cumulative_risk_score": enhanced_data.get("cumulative_risk_score", 0),
                    "correlated_threats": enhanced_data.get("correlated_threats", 0),
                    "multi_vector": enhanced_data.get("multi_vector", False),
                    "should_autoheal": enhanced_data.get("should_autoheal", False)
                })
                
                # Trigger AutoHeal if enhanced detection recommends it
                if enhanced_data.get("should_autoheal", False):
                    await handle_critical_threat(log_entry)
                    
            except Exception as e:
                logger.error(f"Enhanced detection failed: {e}")

        return log_entry



    return {"status": "clean"}