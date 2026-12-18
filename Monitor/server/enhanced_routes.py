# Enhanced Monitor Service Routes
# Adds ML threat detection endpoints according to the master prompt

from fastapi import APIRouter, HTTPException, BackgroundTasks, Request
from pydantic import BaseModel, HttpUrl
from typing import Optional, Dict, Any, List
from datetime import datetime, timedelta
import pytz
import json
import traceback
import os
from server.detection import detect_and_log
from server.trainer import retrain_model
from server.ip_reputation import get_ip_reputation
from server.websocket_manager import manager
from server.advanced_detection import (
    initialize_advanced_detection, 
    enhanced_threat_detection,
    _get_instances
)
import asyncio

router = APIRouter()

# Pydantic models for request/response validation
class ThreatDetectionRequest(BaseModel):
    ip: str
    payload: str
    headers: Dict[str, str]
    request_rate: float
    user_agent: Optional[str] = None
    endpoint: Optional[str] = None
    method: Optional[str] = "POST"

class ThreatDetectionResponse(BaseModel):
    threat: Optional[str] = None
    severity: Optional[str] = None
    confidence: float
    action: str
    blocked: bool
    metadata: Dict[str, Any]

class BatchDetectionRequest(BaseModel):
    requests: List[ThreatDetectionRequest]

class BatchDetectionResponse(BaseModel):
    results: List[ThreatDetectionResponse]
    summary: Dict[str, int]

@router.post("/detect", response_model=ThreatDetectionResponse)
async def detect_threat(request: ThreatDetectionRequest, http_request: Request):
    """
    Enhanced ML threat detection endpoint
    
    Analyzes incoming request data for various attack patterns:
    - SQL Injection
    - XSS
    - DDoS
    - Command Injection
    - File Inclusion
    - Abnormal payload size
    - Request frequency anomalies
    """
    try:
        # Get IP reputation
        ip_rep = get_ip_reputation(request.ip)
        
        # Prepare data for ML detection
        detection_data = {
            "ip": request.ip,
            "method": request.method or "POST",
            "endpoint": request.endpoint or "/unknown",
            "payload": request.payload,
            "user_agent": request.user_agent or "Unknown",
            "headers": request.headers,
            "request_rate": request.request_rate,
            "ip_reputation": ip_rep
        }
        
        # Get database collection
        threat_logs = http_request.app.state.db["threat_logs"]
        
        # Run ML detection
        log_entry = await detect_and_log(
            ip=detection_data["ip"],
            method=detection_data["method"],
            endpoint=detection_data["endpoint"],
            payload=detection_data["payload"],
            user_agent=detection_data["user_agent"],
            site_url=detection_data.get("site_url", "unknown"),
            threat_logs_collection=threat_logs
        )
        
        # Extract threat information
        threat_type = log_entry.get("threat_type", "UNKNOWN")
        severity = log_entry.get("severity", "LOW")
        confidence = log_entry.get("score", 0) / 100.0
        action = log_entry.get("action", "allow")
        blocked = log_entry.get("blocked", False)
        
        # Create response
        response = ThreatDetectionResponse(
            threat=threat_type if threat_type != "UNKNOWN" else None,
            severity=severity,
            confidence=confidence,
            action=action,
            blocked=blocked,
            metadata={
                "ip_reputation": ip_rep,
                "detection_engine": "ADAR-ML",
                "timestamp": datetime.now(pytz.timezone('Asia/Kolkata')).isoformat(),
                "request_rate": request.request_rate,
                "payload_size": len(request.payload)
            }
        )
        
        # Send real-time alert if threat detected
        if threat_type != "UNKNOWN" and severity in ["HIGH", "CRITICAL"]:
            await manager.broadcast({
                "type": "threat_detected",
                "data": {
                    "threat_type": threat_type,
                    "severity": severity,
                    "ip": request.ip,
                    "confidence": confidence,
                    "action": action,
                    "timestamp": datetime.now(pytz.timezone('Asia/Kolkata')).isoformat(),
                }
            })
        
        return response
        
    except Exception as e:
        print(f"Error in threat detection: {str(e)}")
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Detection failed: {str(e)}")

@router.post("/detect/batch", response_model=BatchDetectionResponse)
async def detect_threats_batch(request: BatchDetectionRequest, http_request: Request):
    """
    Batch threat detection for multiple requests
    """
    try:
        # Get database collection
        threat_logs = http_request.app.state.db["threat_logs"]
        
        results = []
        threat_counts = {"LOW": 0, "MEDIUM": 0, "HIGH": 0, "CRITICAL": 0}
        
        for req_data in request.requests:
            detection_req = ThreatDetectionRequest(**req_data)
            result = await detect_threat(detection_req, http_request)
            results.append(ThreatDetectionResponse(**result.dict()))
            
            # Count threats by severity
            if result.severity:
                threat_counts[result.severity] += 1
        
        summary = {
            "total_requests": len(request.requests),
            "threats_detected": len([r for r in results if r.threat]),
            "blocked_requests": len([r for r in results if r.blocked]),
            "severity_breakdown": threat_counts
        }
        
        return BatchDetectionResponse(results=results, summary=summary)
        
    except Exception as e:
        print(f"Error in batch detection: {str(e)}")
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Batch detection failed: {str(e)}")

@router.get("/detect/patterns")
async def get_attack_patterns():
    """
    Get known attack patterns for ML model
    """
    try:
        # This would typically come from your ML model or database
        patterns = {
            "sql_injection": {
                "signatures": [
                    "UNION SELECT",
                    "OR '1'='1",
                    "DROP TABLE",
                    "INSERT INTO",
                    "DELETE FROM"
                ],
                "severity": "HIGH",
                "description": "SQL injection attempts"
            },
            "xss": {
                "signatures": [
                    "<script>",
                    "javascript:",
                    "onerror=",
                    "onload=",
                    "alert("
                ],
                "severity": "MEDIUM",
                "description": "Cross-site scripting attempts"
            },
            "command_injection": {
                "signatures": [
                    "; ls",
                    "| cat",
                    "&& rm",
                    "|| wget",
                    "`whoami`"
                ],
                "severity": "CRITICAL",
                "description": "Command injection attempts"
            },
            "ddos": {
                "indicators": [
                    "high_request_rate",
                    "repeated_patterns",
                    "large_payloads"
                ],
                "severity": "HIGH",
                "description": "DDoS attack patterns"
            }
        }
        
        return {
            "patterns": patterns,
            "total_patterns": len(patterns),
            "last_updated": datetime.now(pytz.timezone('Asia/Kolkata')).isoformat()
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get patterns: {str(e)}")

@router.post("/detect/analyze")
async def analyze_request(request: ThreatDetectionRequest):
    """
    Deep analysis of a single request with detailed breakdown
    """
    try:
        analysis = {
            "request_info": {
                "ip": request.ip,
                "endpoint": request.endpoint,
                "method": request.method,
                "payload_size": len(request.payload),
                "request_rate": request.request_rate
            },
            "threat_analysis": {},
            "risk_factors": [],
            "recommendations": []
        }
        
        # Get IP reputation
        ip_rep = get_ip_reputation(request.ip)
        analysis["ip_reputation"] = ip_rep
        
        # Analyze payload for threats
        payload_lower = request.payload.lower()
        
        # SQL Injection detection
        sql_signatures = ["union select", "or '1'='1", "drop table", "insert into", "delete from"]
        sql_matches = [sig for sig in sql_signatures if sig in payload_lower]
        if sql_matches:
            analysis["threat_analysis"]["sql_injection"] = {
                "detected": True,
                "matches": sql_matches,
                "severity": "HIGH",
                "confidence": min(0.9, len(sql_matches) * 0.3)
            }
            analysis["risk_factors"].append("SQL injection patterns detected")
        
        # XSS detection
        xss_signatures = ["<script>", "javascript:", "onerror=", "onload=", "alert("]
        xss_matches = [sig for sig in xss_signatures if sig in payload_lower]
        if xss_matches:
            analysis["threat_analysis"]["xss"] = {
                "detected": True,
                "matches": xss_matches,
                "severity": "MEDIUM",
                "confidence": min(0.8, len(xss_matches) * 0.25)
            }
            analysis["risk_factors"].append("XSS patterns detected")
        
        # Command injection detection
        cmd_signatures = ["; ls", "| cat", "&& rm", "|| wget", "`whoami`"]
        cmd_matches = [sig for sig in cmd_signatures if sig in payload_lower]
        if cmd_matches:
            analysis["threat_analysis"]["command_injection"] = {
                "detected": True,
                "matches": cmd_matches,
                "severity": "CRITICAL",
                "confidence": min(0.95, len(cmd_matches) * 0.35)
            }
            analysis["risk_factors"].append("Command injection patterns detected")
        
        # Request rate analysis
        if request.request_rate > 100:
            analysis["threat_analysis"]["ddos"] = {
                "detected": True,
                "request_rate": request.request_rate,
                "severity": "HIGH",
                "confidence": min(0.9, request.request_rate / 1000)
            }
            analysis["risk_factors"].append(f"High request rate: {request.request_rate} req/s")
        
        # Payload size analysis
        if len(request.payload) > 1000000:  # 1MB
            analysis["threat_analysis"]["large_payload"] = {
                "detected": True,
                "payload_size": len(request.payload),
                "severity": "MEDIUM",
                "confidence": min(0.7, len(request.payload) / 10000000)
            }
            analysis["risk_factors"].append(f"Large payload: {len(request.payload)} bytes")
        
        # Generate recommendations
        if analysis["risk_factors"]:
            analysis["recommendations"].append("Consider blocking this IP temporarily")
            analysis["recommendations"].append("Monitor for similar requests from this IP")
            
            if any("injection" in factor.lower() for factor in analysis["risk_factors"]):
                analysis["recommendations"].append("Review input validation and sanitization")
            
            if "High request rate" in analysis["risk_factors"]:
                analysis["recommendations"].append("Implement rate limiting")
        
        # Calculate overall risk score
        threat_scores = [
            analysis.get("threat_analysis", {}).get(threat, {}).get("confidence", 0)
            for threat in analysis.get("threat_analysis", {})
        ]
        overall_risk = max(threat_scores) if threat_scores else 0.1
        
        analysis["overall_risk_score"] = overall_risk
        analysis["risk_level"] = (
            "CRITICAL" if overall_risk >= 0.8 else
            "HIGH" if overall_risk >= 0.6 else
            "MEDIUM" if overall_risk >= 0.4 else
            "LOW"
        )
        
        return analysis
        
    except Exception as e:
        print(f"Error in request analysis: {str(e)}")
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")

@router.get("/detect/stats")
async def get_detection_stats(http_request: Request):
    """
    Get detection statistics and performance metrics
    """
    try:
        # Get database collection
        threat_logs = http_request.app.state.db["threat_logs"]
        # Get recent threats from database
        recent_threats = await threat_logs.find().sort("timestamp", -1).limit(1000).to_list()
        
        # Calculate statistics
        total_threats = len(recent_threats)
        threat_types = {}
        severity_counts = {"LOW": 0, "MEDIUM": 0, "HIGH": 0, "CRITICAL": 0}
        
        for threat in recent_threats:
            threat_type = threat.get("threat_type", "UNKNOWN")
            severity = threat.get("severity", "LOW")
            
            threat_types[threat_type] = threat_types.get(threat_type, 0) + 1
            if severity in severity_counts:
                severity_counts[severity] += 1
        
        # Calculate detection rate (threats vs total requests)
        detection_rate = (total_threats / 10000) * 100  # Assuming 10k total requests
        
        stats = {
            "total_threats_detected": total_threats,
            "detection_rate": round(detection_rate, 2),
            "threat_types": threat_types,
            "severity_breakdown": severity_counts,
            "top_threats": sorted(threat_types.items(), key=lambda x: x[1], reverse=True)[:5],
            "model_performance": {
                "accuracy": 0.94,  # These would be calculated from actual model performance
                "precision": 0.91,
                "recall": 0.89,
                "f1_score": 0.90
            },
            "last_updated": datetime.now(pytz.timezone('Asia/Kolkata')).isoformat()
        }
        
        return stats
        
    except Exception as e:
        print(f"Error getting detection stats: {str(e)}")
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Failed to get stats: {str(e)}")

@router.post("/detect/retrain")
async def retrain_model_endpoint(background_tasks: BackgroundTasks, http_request: Request):
    """
    Trigger model retraining with recent data
    """
    try:
        # Get database collection
        threat_logs = http_request.app.state.db["threat_logs"]
        # Add retraining task to background
        background_tasks.add_task(retrain_model_background, threat_logs)
        
        return {
            "message": "Model retraining started",
            "status": "in_progress",
            "estimated_time": "5-10 minutes",
            "timestamp": datetime.now(pytz.timezone('Asia/Kolkata')).isoformat()
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to start retraining: {str(e)}")

async def retrain_model_background(threat_logs_collection):
    """
    Background task for model retraining
    """
    try:
        print("Starting model retraining...")
        
        # Call the actual retrain_model function
        result = await retrain_model(threat_logs_collection=threat_logs_collection)
        print(f"Model retraining result: {result}")
        
        # Notify clients of retraining completion
        await manager.broadcast({
            "type": "model_retrained",
            "data": {
                "timestamp": datetime.now(pytz.timezone('Asia/Kolkata')).isoformat(),
                "status": "completed",
                "result": result
            }
        })
        
    except Exception as e:
        print(f"Model retraining failed: {str(e)}")
        
        await manager.broadcast({
            "type": "model_retrained",
            "data": {
                "timestamp": datetime.now(pytz.timezone('Asia/Kolkata')).isoformat(),
                "status": "failed",
                "error": str(e)
            }
        })

# New Advanced Detection Endpoints

class FileMonitoringConfig(BaseModel):
    project_paths: List[str]
    enabled: bool = True

@router.post("/advanced/file-monitoring/start")
async def start_file_monitoring(config: FileMonitoringConfig):
    """
    Start real-time file tampering detection
    """
    try:
        # Initialize file monitoring with project paths
        project_paths = [os.path.abspath(path) for path in config.project_paths]
        
        await initialize_advanced_detection(project_paths)
        
        return {
            "status": "success",
            "message": f"File monitoring started for {len(project_paths)} projects",
            "monitored_paths": project_paths,
            "timestamp": datetime.now(pytz.timezone('Asia/Kolkata')).isoformat(),
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to start file monitoring: {str(e)}")

@router.get("/advanced/fingerprints")
async def get_attack_fingerprints():
    """
    Get known attack fingerprints and statistics
    """
    try:
        # Get instances safely
        attack_fingerprinting, _, _, _ = _get_instances()
        
        fingerprints = []
        
        for fp_id, stats in attack_fingerprinting.fingerprint_stats.items():
            fingerprints.append({
                "fingerprint_id": fp_id,
                "attack_count": stats["count"],
                "last_seen": stats["last_seen"].isoformat() if stats["last_seen"] else None,
                "severity": stats["severity"]
            })
        
        # Sort by attack frequency
        fingerprints.sort(key=lambda x: x["attack_count"], reverse=True)
        
        return {
            "total_fingerprints": len(fingerprints),
            "top_attackers": fingerprints[:20],  # Top 20 most frequent
            "last_updated": datetime.now(pytz.timezone('Asia/Kolkata')).isoformat()
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get fingerprints: {str(e)}")

@router.get("/advanced/risk-scores")
async def get_risk_scores():
    """
    Get cumulative risk scores by IP
    """
    try:
        # Get instances safely
        _, risk_scoring_engine, _, _ = _get_instances()
        
        risk_scores = []
        
        for ip, risk_data in risk_scoring_engine.cumulative_risk_scores.items():
            recent_threats = [
                {
                    "timestamp": threat["timestamp"].isoformat(),
                    "threat_type": threat["threat_type"],
                    "score": threat["score"]
                }
                for threat in risk_data["threats"][-5:]  # Last 5 threats
            ]
            
            risk_scores.append({
                "ip": ip,
                "cumulative_score": risk_data["score"],
                "last_reset": risk_data["last_reset"].isoformat(),
                "threat_count": len(risk_data["threats"]),
                "recent_threats": recent_threats,
                "risk_level": "Critical" if risk_data["score"] >= 80 else "High" if risk_data["score"] >= 60 else "Medium" if risk_data["score"] >= 40 else "Low"
            })
        
        # Sort by risk score
        risk_scores.sort(key=lambda x: x["cumulative_score"], reverse=True)
        
        return {
            "total_tracked_ips": len(risk_scores),
            "high_risk_ips": [rs for rs in risk_scores if rs["cumulative_score"] >= 60],
            "top_risks": risk_scores[:50],  # Top 50 highest risk IPs
            "last_updated": datetime.now(pytz.timezone('Asia/Kolkata')).isoformat()
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get risk scores: {str(e)}")

@router.post("/advanced/behavioral/train")
async def train_behavioral_models(background_tasks: BackgroundTasks, http_request: Request):
    """
    Train behavioral anomaly detection models
    """
    try:
        # Get database collection
        threat_logs = http_request.app.state.db["threat_logs"]
        # Add training task to background
        background_tasks.add_task(train_behavioral_background, threat_logs)
        
        return {
            "status": "training_started",
            "message": "Behavioral model training initiated",
            "estimated_time": "2-5 minutes",
            "timestamp": datetime.now(pytz.timezone('Asia/Kolkata')).isoformat(),
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to start training: {str(e)}")

async def train_behavioral_background(threat_logs_collection):
    """
    Background task for behavioral model training
    """
    try:
        print("Starting behavioral model training...")
        
        # Get instances safely
        _, _, behavioral_detector, _ = _get_instances()
        
        # Train global model
        await behavioral_detector.train_model("global")
        
        # Train models for different endpoints if enough data
        recent_threats = await threat_logs_collection.find({
            "endpoint": {"$ne": None},
            "timestamp": {"$gte": datetime.now(pytz.timezone('Asia/Kolkata')) - timedelta(hours=24)}
        }).to_list(1000)
        
        endpoint_counts = {}
        for threat in recent_threats:
            endpoint = threat.get("endpoint", "unknown")
            endpoint_counts[endpoint] = endpoint_counts.get(endpoint, 0) + 1
        
        # Train models for endpoints with sufficient data
        for endpoint, count in endpoint_counts.items():
            if count >= 50:  # Minimum samples for training
                await behavioral_detector.train_model(endpoint)
                print(f"Trained behavioral model for endpoint: {endpoint}")
        
        print("Behavioral model training completed")
        
        # Notify clients of training completion
        await manager.broadcast({
            "type": "behavioral_models_trained",
            "data": {
                "timestamp": datetime.now(pytz.timezone('Asia/Kolkata')).isoformat(),
                "status": "completed",
                "models_trained": len(behavioral_detector.models)
            }
        })
        
    except Exception as e:
        print(f"Behavioral model training failed: {str(e)}")
        
        await manager.broadcast({
            "type": "behavioral_models_trained",
            "data": {
                "timestamp": datetime.now(pytz.timezone('Asia/Kolkata')).isoformat(),
                "status": "failed",
                "error": str(e)
            }
        })

@router.post("/advanced/detect/enhanced")
async def enhanced_detect_threat(request: ThreatDetectionRequest, http_request: Request):
    """
    Enhanced threat detection with all advanced features
    """
    try:
        # Get IP reputation
        ip_rep = get_ip_reputation(request.ip)
        
        # Prepare data for enhanced detection
        detection_data = {
            "ip": request.ip,
            "method": request.method or "POST",
            "endpoint": request.endpoint or "/unknown",
            "payload": request.payload,
            "user_agent": request.user_agent or "Unknown",
            "headers": request.headers,
            "request_rate": request.request_rate,
            "ip_reputation": ip_rep
        }
        
        # Get database collection
        threat_logs = http_request.app.state.db["threat_logs"]
        
        # Run enhanced detection
        enhanced_threat = await enhanced_threat_detection(detection_data, threat_logs_collection=threat_logs)
        
        # Extract enhanced threat information
        threat_type = enhanced_threat.get("threat_type", "UNKNOWN")
        severity = enhanced_threat.get("severity", "LOW")
        confidence = enhanced_threat.get("risk_score", 0) / 100.0
        action = enhanced_threat.get("action", "allow")
        blocked = enhanced_threat.get("blocked", False)
        
        # Create enhanced response
        response = ThreatDetectionResponse(
            threat=threat_type if threat_type != "UNKNOWN" else None,
            severity=severity,
            confidence=confidence,
            action=action,
            blocked=blocked,
            metadata={
                "ip_reputation": ip_rep,
                "detection_engine": "ADAR-Advanced",
                "timestamp": datetime.now(pytz.timezone('Asia/Kolkata')).isoformat(),
                "request_rate": request.request_rate,
                "payload_size": len(request.payload),
                "enhanced_features": {
                    "fingerprint_match": enhanced_threat.get("fingerprint_match", False),
                    "fingerprint_info": enhanced_threat.get("fingerprint_info", {}),
                    "behavioral_anomaly": enhanced_threat.get("behavioral_anomaly", False),
                    "anomaly_score": enhanced_threat.get("anomaly_score", 0.0),
                    "risk_score": enhanced_threat.get("risk_score", 0),
                    "cumulative_risk_score": enhanced_threat.get("cumulative_risk_score", 0),
                    "risk_factors": enhanced_threat.get("risk_factors", []),
                    "correlated_threats": enhanced_threat.get("correlated_threats", 0),
                    "multi_vector": enhanced_threat.get("multi_vector", False)
                }
            }
        )
        
        # Send real-time alert for high-severity threats
        if severity in ["HIGH", "CRITICAL"] or enhanced_threat.get("should_autoheal", False):
            await manager.broadcast({
                "type": "enhanced_threat_detected",
                "data": {
                    "threat_type": threat_type,
                    "severity": severity,
                    "ip": request.ip,
                    "confidence": confidence,
                    "action": action,
                    "enhanced_features": response.metadata["enhanced_features"],
                    "timestamp": datetime.now(pytz.timezone('Asia/Kolkata')).isoformat(),
                }
            })
        
        return response
        
    except Exception as e:
        print(f"Error in enhanced threat detection: {str(e)}")
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Enhanced detection failed: {str(e)}")

@router.get("/advanced/correlations")
async def get_threat_correlations():
    """
    Get recent threat correlations and patterns
    """
    try:
        # Get instances safely
        _, _, _, threat_correlation = _get_instances()
        
        correlations = []
        
        # Get recent correlated threats
        for threat_data in threat_correlation.recent_threats:
            if threat_data.get("correlated_threats", 0) > 0:
                correlations.append({
                    "timestamp": threat_data["timestamp"].isoformat(),
                    "ip": threat_data.get("ip", ""),
                    "threat_type": threat_data.get("threat_type", ""),
                    "severity": threat_data.get("severity", ""),
                    "correlated_threats": threat_data.get("correlated_threats", 0),
                    "multi_vector": threat_data.get("multi_vector", False),
                    "correlation_details": threat_data.get("correlation_details", [])
                })
        
        # Sort by correlation count
        correlations.sort(key=lambda x: x["correlated_threats"], reverse=True)
        
        return {
            "total_correlations": len(correlations),
            "multi_vector_attacks": [c for c in correlations if c["multi_vector"]],
            "high_correlation_events": [c for c in correlations if c["correlated_threats"] >= 3],
            "recent_correlations": correlations[:100],  # Last 100 correlations
            "last_updated": datetime.now(pytz.timezone('Asia/Kolkata')).isoformat()
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get correlations: {str(e)}")

@router.get("/advanced/status")
async def get_advanced_detection_status():
    """
    Get status of all advanced detection components
    """
    try:
        # Get instances safely
        attack_fingerprinting, risk_scoring_engine, behavioral_detector, threat_correlation = _get_instances()
        
        status = {
            "file_monitoring": {
                "active": False,  # Would check actual file monitor status
                "monitored_paths": [],
                "last_event": None
            },
            "attack_fingerprinting": {
                "active": True,
                "total_fingerprints": len(attack_fingerprinting.fingerprint_stats),
                "top_attackers": len([fp for fp in attack_fingerprinting.fingerprint_stats.values() if fp["count"] >= 3])
            },
            "risk_scoring": {
                "active": True,
                "tracked_ips": len(risk_scoring_engine.cumulative_risk_scores),
                "high_risk_ips": len([ip for ip, data in risk_scoring_engine.cumulative_risk_scores.items() if data["score"] >= 60])
            },
            "behavioral_detection": {
                "active": behavioral_detector.is_trained,
                "trained_models": len(behavioral_detector.models),
                "model_types": list(behavioral_detector.models.keys())
            },
            "threat_correlation": {
                "active": True,
                "correlation_window": threat_correlation.correlation_window,
                "recent_threats": len(threat_correlation.recent_threats),
                "correlated_events": len([t for t in threat_correlation.recent_threats if t.get("correlated_threats", 0) > 0])
            }
        }
        
        return {
            "status": "operational",
            "components": status,
            "last_updated": datetime.now(pytz.timezone('Asia/Kolkata')).isoformat()
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get status: {str(e)}")
