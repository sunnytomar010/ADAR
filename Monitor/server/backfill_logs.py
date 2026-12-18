import asyncio
from datetime import datetime
from typing import Tuple
import sys
import os
import pathlib

# Ensure project root is on sys.path so `server` can be imported
ROOT = pathlib.Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv
from server.ip_reputation import get_ip_reputation

load_dotenv()
MONGO_URL = os.getenv("MONGO_URL", "mongodb://localhost:27017")
MONGO_DB = os.getenv("MONGO_DB", "adar")


def severity_to_score(sev: str) -> int:
    sev = (sev or "Low").title()
    if sev == "Critical":
        return 85
    if sev == "High":
        return 70
    if sev == "Medium":
        return 50
    return 25


def decide_action(severity: str, score: int, rep: dict) -> Tuple[str, bool]:
    sev = (severity or "Low").title()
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
    blocked = action == "block"
    return action, blocked


async def backfill():
    client = AsyncIOMotorClient(MONGO_URL)
    db = client[MONGO_DB]
    col = db["threat_logs"]

    cursor = col.find({})

    updated = 0
    async for doc in cursor:
        ip = doc.get("ip", "")
        sev = doc.get("severity", "Low")
        score = doc.get("score", severity_to_score(sev))
        rep = doc.get("ip_reputation") or get_ip_reputation(ip)
        action = doc.get("action")
        blocked = doc.get("blocked")
        if action is None or blocked is None:
            action, blocked = decide_action(sev, score, rep)

        # Enrichment fields defaults
        ua = doc.get("user_agent") or ""
        geo = doc.get("geo_location") if "geo_location" in doc else None
        engine = doc.get("detection_engine") or "ML-IDS v1.0"
        false_pos = bool(doc.get("false_positive", False))
        attack_id = doc.get("attack_pattern_id")
        if not attack_id:
            tt = (doc.get("threat_type") or "").strip()
            if tt == "SQL Injection":
                attack_id = "CWE-89"
            elif tt == "XSS":
                attack_id = "CWE-79"
            elif tt == "DDoS":
                attack_id = "CAPEC-488"
        alert_status = doc.get("alert_status") or "new"

        update = {
            "score": score,
            "ip_reputation": rep,
            "action": action,
            "blocked": blocked,
            "user_agent": ua,
            "geo_location": geo,
            "detection_engine": engine,
            "false_positive": false_pos,
            "attack_pattern_id": attack_id,
            "alert_status": alert_status,
        }
        await col.update_one({"_id": doc["_id"]}, {"$set": update})
        updated += 1

    print(f"Backfill complete. Updated {updated} documents.")


if __name__ == "__main__":
    asyncio.run(backfill())
