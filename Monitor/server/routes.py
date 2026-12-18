from fastapi import APIRouter, Request, HTTPException, WebSocket, WebSocketDisconnect, Query
from fastapi.responses import JSONResponse
from server.detection import detect_and_log
from server.websocket_manager import manager
from server.trainer import retrain_model
from server.ip_reputation import get_ip_reputation
from server.autoHealService import handle_security_incident
from bson import ObjectId
from datetime import datetime, timezone
from fastapi.responses import JSONResponse 
import json 
import traceback
import logging

logger = logging.getLogger(__name__) 

router = APIRouter()

@router.post("/monitor")
async def monitor_request(request: Request):
    try:
        body = await request.body()
        print("--- DEBUG 2: Received raw body from Node.js ---", body)
        
        user_agent = request.headers.get("user-agent", "")
        fwd_for = request.headers.get("x-forwarded-for") or request.headers.get("x-real-ip")
        client_ip = (fwd_for.split(",")[0].strip() if fwd_for else request.client.host)
        
        # --- ROBUST LOGIC: Handle empty or invalid JSON body for site_url extraction ---
        site_url = "unknown"
        body_decoded = body.decode("utf-8")
        
        if body_decoded.strip():
            try:
                body_json = json.loads(body_decoded)
                site_url = body_json.get("site", "unknown") 
            except json.JSONDecodeError:
                 print("WARNING: Payload is not valid JSON, cannot extract site.")
                 pass
        # ----------------------------------------------------------------------------------

        # NOTE: Assumes detect_and_log has been fixed to accept 'site_url'
        threat_logs = request.app.state.db["threat_logs"]
        log_entry = await detect_and_log(
            ip=client_ip,
            method=request.method,
            endpoint=str(request.url.path),
            payload=body_decoded,
            user_agent=user_agent,
            site_url=site_url, # Now includes the site_url argument
            threat_logs_collection=threat_logs
        )
        
       # Implement decision engine for blocking
        if isinstance(log_entry, dict) and log_entry.get("threat_type"):
            severity = log_entry.get("severity", "Low")
            
            # Decision engine: block high/critical threats
            blocked = False
            action = "allow"
            
            if severity in ["High", "Critical"]:
                blocked = True
                action = "block"
                
                # Trigger emergency backup for critical threats
                try:
                    logger.warning(f"[MONITOR] {severity} threat detected: {log_entry.get('threat_type')}")
                    
                    # Prepare threat details for emergency backup
                    threat_details = {
                        "threat_type": log_entry.get("threat_type"),
                        "severity": severity,
                        "ip": client_ip,
                        "user_agent": user_agent,
                        "payload": body_decoded[:500],  # First 500 chars
                        "endpoint": str(request.url.path),
                        "method": request.method,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                        "blocked": blocked,
                        "action": action
                    }
                    
                    # Handle security incident (trigger automated recovery for client websites)
                    # Extract site_id from request if available (e.g., from headers or body)
                    site_id = request.headers.get('X-Site-ID') or body_decoded.get('site_id')
                    incident_result = await handle_security_incident(threat_details, site_id)
                    
                    if incident_result.get('success'):
                        logger.info(f"[AUTO-HEAL] Security incident handled successfully")
                        # Add incident handling details to log entry
                        log_entry["incident_handled"] = True
                        log_entry["auto_heal_completed"] = incident_result.get('heal_result', {}).get('success', False)
                        log_entry["healed_sites"] = incident_result.get('heal_result', {}).get('healed_sites', 0)
                        log_entry["heal_results"] = incident_result.get('heal_result', {}).get('heal_results', [])
                        if incident_result.get('heal_result', {}).get('heal_results'):
                            # Get restore IDs from results
                            restore_ids = [r.get('restore_id') for r in incident_result['heal_result']['heal_results'] if r.get('restore_id')]
                            log_entry["restore_ids"] = restore_ids
                    else:
                        logger.error(f"[AUTO-HEAL] Failed to handle security incident: {incident_result.get('error')}")
                        log_entry["incident_handled"] = False
                        log_entry["incident_error"] = incident_result.get('error')
                        
                except Exception as e:
                    logger.error(f"[RECOVERY] Error handling security incident: {e}")
                    log_entry["incident_handled"] = False
                    log_entry["incident_error"] = str(e)
            
            # Update threat log with decision
            log_entry["blocked"] = blocked
            log_entry["action"] = action
            
            # Update MongoDB with blocking decision
            if "_id" in log_entry:
                await threat_logs.update_one(
                    {"_id": log_entry["_id"]},
                    {"$set": {"blocked": blocked, "action": action}}
                )
            
            # Block the request if threat is severe
            if blocked:
                return JSONResponse(
                    status_code=403,
                    content={
                        "status": "blocked",
                        "message": "Request blocked by ADAR security system",
                        "threat_type": log_entry.get("threat_type"),
                        "severity": severity,
                        "action": action,
                        "incident_handled": log_entry.get("incident_handled", False),
                        "auto_heal_completed": log_entry.get("auto_heal_completed", False),
                        "healed_sites": log_entry.get("healed_sites", 0),
                        "restore_ids": log_entry.get("restore_ids", []),
                        "site_id": site_id
                    }
                )
        
        # Allow request to proceed
        if isinstance(log_entry, dict) and "_id" in log_entry:
            log_entry["_id"] = str(log_entry["_id"])
            
        return {"status": "allowed", "threat": log_entry if isinstance(log_entry, dict) else None}
    except Exception as e:
        import traceback
        print("="*60)
        print("FATAL ERROR in /monitor:")
        traceback.print_exc()
        print("="*60)
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/threats")
async def get_threats(request: Request):
    try:
        threat_logs = request.app.state.db["threat_logs"]
        threats = await threat_logs.find().sort("timestamp", -1).to_list(100)
        
        for threat in threats:
            threat["_id"] = str(threat["_id"])
            
            # --- FIX: Convert datetime objects to ISO string format ---
            if "timestamp" in threat and isinstance(threat["timestamp"], datetime):
                threat["timestamp"] = threat["timestamp"].isoformat()
            
            # (Add similar checks for any other datetime fields if they exist)
            # ------------------------------------------------------------
            
        # FIX: Use JSONResponse with headers to disable caching (304 Not Modified fix)
        return JSONResponse(
            content=threats,
            headers={
                "Cache-Control": "no-cache, no-store, must-revalidate",
                "Pragma": "no-cache",
                "Expires": "0",
            }
        )
    except Exception as e:
        import traceback
        print("="*60)
        print("FATAL ERROR in /threats:")
        traceback.print_exc()
        print("="*60)
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/debug/threats")
async def debug_threats(request: Request):
    try:
        threat_logs = request.app.state.db["threat_logs"]
        threats = await threat_logs.find().sort("timestamp", -1).to_list(100)
        return threats
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/events")
async def receive_event(request: Request):
    """
    Receive events from Node.js backend (recovery status, threat alerts, etc.)
    """
    try:
        event_data = await request.body()
        print(f"Event received from backend: {event_data}")
        
        # Process different event types
        event_type = event_data.get("event", "unknown")
        
        if event_type == "recovery_completed":
            print(f"Recovery completed: {event_data.get('data', {})}")
        elif event_type == "recovery_failed":
            print(f"Recovery failed: {event_data.get('data', {})}")
        elif event_type == "threat_detected":
            print(f"Threat detected: {event_data.get('data', {})}")
        elif event_type == "system_alert":
            print(f"System alert: {event_data.get('data', {})}")
        else:
            print(f"Unknown event type: {event_type}")
        
        return {
            "success": True,
            "message": "Event processed successfully",
            "event_type": event_type
        }
        
    except Exception as e:
        print(f"Error processing event: {e}")
        return {
            "success": False,
            "error": str(e)
        }

@router.get("/health")
async def health():
    return {"status": "ok"}

@router.post("/test-insert")
async def test_insert(request: Request):
    try:
        threat_logs = request.app.state.db["threat_logs"]
        test_entry = {
            "ip": "127.0.0.1",
            "method": "POST",
            "endpoint": "/test",
            "payload": "test payload",
            "threat_type": "Test Threat",
            "severity": "Low",
            "score": 10,
            "ip_request_rate": 1.0,
            "payload_size": 12,
            "ip_reputation": {"blacklisted": False, "risk_score": 0},
            "action": "allow",
            "blocked": False,
            "user_agent": "test",
            "geo_location": {"country": "Unknown"},
            "detection_engine": "Test",
            "false_positive": False,
            "attack_pattern_id": None,
            "alert_status": "new",
            "timestamp": datetime.now(timezone.utc),
            "site_url": "test-site.com" 
        }
        result = await threat_logs.insert_one(test_entry)
        return {"inserted_id": str(result.inserted_id), "status": "success"}
    except Exception as e:
        return {"error": str(e), "status": "failed"}

@router.post("/retrain")
async def trigger_retrain():
    try:
        result = await retrain_model()
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)

@router.get("/decision")
async def decision(
    ip: str = Query(...),
    score: int = Query(0, ge=0, le=100),
    severity: str | None = Query(None),
    threat_type: str | None = Query(None),
):
    rep = get_ip_reputation(ip)
    sev = (severity or ("Critical" if score >= 80 else "High" if score >= 60 else "Medium" if score >= 40 else "Low")).title()

    if sev == "Low":
        action = "allow"
    elif sev == "Medium":
        action = "throttle"
    elif sev == "High":
        action = "block"
    else:
        action = "recover"

    if rep.get("blacklisted") or rep.get("risk_score", 0) >= 70:
        if action in ("allow", "throttle"):
            action = "block"

    return {
        "ip": ip,
        "severity": sev,
        "score": score,
        "threat_type": threat_type,
        "ip_reputation": rep,
        "action": action,
        "blocked": action == "block",
    }

@router.patch("/threats/{threat_id}")
async def update_threat(threat_id: str, payload: dict, request: Request):
    try:
        threat_logs = request.app.state.db["threat_logs"]
        allowed = {"alert_status", "false_positive"}
        update_fields = {k: v for k, v in (payload or {}).items() if k in allowed}
        if not update_fields:
            raise HTTPException(status_code=400, detail="No valid fields to update")

        if "alert_status" in update_fields:
            if str(update_fields["alert_status"]).lower() not in {"new", "acknowledged", "mitigated"}:
                raise HTTPException(status_code=400, detail="Invalid alert_status")
            update_fields["alert_status"] = str(update_fields["alert_status"]).lower()
        if "false_positive" in update_fields:
            update_fields["false_positive"] = bool(update_fields["false_positive"])

        oid = ObjectId(threat_id)
        res = await threat_logs.find_one_and_update({"_id": oid}, {"$set": update_fields}, return_document=True)
        if not res:
            raise HTTPException(status_code=404, detail="Threat not found")
        res["_id"] = str(res["_id"])
        return res
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/stats")
async def get_stats(request: Request):
    try:
        threat_logs = request.app.state.db["threat_logs"]
        # 1️⃣ Fetch all threats
        threats = await threat_logs.find().to_list(5000)

        # --- Prepare base values ---
        total_attacks = len(threats)
        monthly_attacks = [0] * 12
        blocked_attacks = [0] * 12

        for t in threats:
            # Convert timestamp → Python datetime
            dt = t["timestamp"]
            if isinstance(dt, str):
                dt = datetime.fromisoformat(dt)

            month = dt.month - 1  # Jan = 0

            # Count total threats per month
            monthly_attacks[month] += 1

            # Count blocked attacks (example: severity HIGH)
            if t.get("severity") in ["high", "critical"]:
                blocked_attacks[month] += 1

        # Risk score logic
        risk_score = min(100, total_attacks * 3)

        # System status logic
        system_status = (
            "Secure" if total_attacks < 5
            else "Warning" if total_attacks < 20
            else "Under Attack"
        )

        return {
            "systemStatus": system_status,
            "systemStatusLevel": 1,
            "riskScore": risk_score,
            "lastBackup": "Not Available",
            "attackDetected": total_attacks,
            "monthlyAttacks": monthly_attacks,
            "blockedAttacks": blocked_attacks
        }

    except Exception as e:
        print("Error:", e)
        raise HTTPException(status_code=500, detail=str(e))
