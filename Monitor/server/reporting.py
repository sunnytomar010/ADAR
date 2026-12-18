from fastapi import APIRouter, HTTPException, Query
from datetime import datetime, timedelta, timezone
from typing import List, Optional
from pymongo import MongoClient
from bson import ObjectId
from pydantic import BaseModel
import pandas as pd
import numpy as np
from typing import Dict, Any

router = APIRouter(prefix="/api/reports", tags=["reports"])

class TimeRange(BaseModel):
    start_date: datetime
    end_date: datetime

class ThreatStats(BaseModel):
    total_threats: int
    threats_by_type: Dict[str, int]
    threats_by_severity: Dict[str, int]
    threats_over_time: Dict[str, int]
    top_attacker_ips: List[Dict[str, Any]]
    top_targeted_endpoints: List[Dict[str, Any]]

@router.get("/threat-stats", response_model=ThreatStats)
async def get_threat_stats(
    start_date: datetime = Query(datetime.now(timezone.utc) - timedelta(days=30), description="Start date for the report"),
    end_date: datetime = Query(datetime.now(timezone.utc), description="End date for the report")
):
    """
    Get threat statistics for the given time range
    """
    try:
        # Connect to MongoDB (adjust connection string as needed)
        client = MongoClient("mongodb://localhost:27017/")
        db = client["threat_detection"]
        collection = db["threat_logs"]
        
        # Query threats within the date range
        query = {
            "timestamp": {
                "$gte": start_date,
                "$lte": end_date
            }
        }
        
        # Get all threats in the date range
        threats = list(collection.find(query))
        
        if not threats:
            return {
                "total_threats": 0,
                "threats_by_type": {},
                "threats_by_severity": {},
                "threats_over_time": {},
                "top_attacker_ips": [],
                "top_targeted_endpoints": []
            }
        
        # Convert to DataFrame for easier analysis
        df = pd.DataFrame(threats)
        
        # Calculate statistics
        total_threats = len(df)
        
        # Threats by type
        threats_by_type = df['threat_type'].value_counts().to_dict()
        
        # Threats by severity
        threats_by_severity = df['severity'].value_counts().to_dict()
        
        # Threats over time (group by day)
        df['date'] = pd.to_datetime(df['timestamp']).dt.date
        threats_over_time = df.groupby('date').size().to_dict()
        
        # Top attacker IPs
        top_attacker_ips = df['ip'].value_counts().head(10).reset_index()
        top_attacker_ips = top_attacker_ips.rename(columns={"index": "ip", "ip": "count"})
        top_attacker_ips = top_attacker_ips.to_dict('records')
        
        # Top targeted endpoints
        top_endpoints = df['endpoint'].value_counts().head(10).reset_index()
        top_endpoints = top_endpoints.rename(columns={"index": "endpoint", "endpoint": "count"})
        top_endpoints = top_endpoints.to_dict('records')
        
        return {
            "total_threats": total_threats,
            "threats_by_type": threats_by_type,
            "threats_by_severity": threats_by_severity,
            "threats_over_time": threats_over_time,
            "top_attacker_ips": top_attacker_ips,
            "top_targeted_endpoints": top_endpoints
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        client.close()

@router.get("/generate-report", response_model=Dict[str, Any])
async def generate_report(
    start_date: datetime = Query(datetime.now(timezone.utc) - timedelta(days=30)),
    end_date: datetime = Query(datetime.now(timezone.utc))
):
    """
    Generate a comprehensive security report
    """
    try:
        # Get threat stats
        threat_stats = await get_threat_stats(start_date, end_date)
        
        # Add report metadata
        report = {
            "report_id": str(ObjectId()),
            "generated_at": datetime.now(timezone.utc),
            "time_range": {
                "start_date": start_date,
                "end_date": end_date
            },
            "summary": {
                "total_threats": threat_stats["total_threats"],
                "threat_types": threat_stats["threats_by_type"],
                "severity_distribution": threat_stats["threats_by_severity"]
            },
            "top_insights": {
                "top_attacker_ips": threat_stats["top_attacker_ips"],
                "top_targeted_endpoints": threat_stats["top_targeted_endpoints"]
            },
            "recommendations": generate_recommendations(threat_stats)
        }
        
        return report
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

def generate_recommendations(stats: Dict[str, Any]) -> List[str]:
    """Generate security recommendations based on threat statistics"""
    recommendations = []
    
    # Add recommendations based on threat types
    if "sql_injection" in stats["threats_by_type"]:
        recommendations.append(
            "Consider implementing stricter input validation and using parameterized queries "
            "to prevent SQL injection attacks."
        )
    
    if "xss" in stats["threats_by_type"]:
        recommendations.append(
            "Implement Content Security Policy (CSP) headers and ensure proper output encoding "
            "to mitigate XSS vulnerabilities."
        )
    
    # Add recommendations based on severity
    if stats["threats_by_severity"].get("critical", 0) > 0:
        recommendations.append(
            "Immediate attention required: Critical severity threats detected. "
            "Review and patch vulnerabilities immediately."
        )
    
    # Add general recommendations
    if len(recommendations) == 0 and stats["total_threats"] > 0:
        recommendations.append(
            "Regular security monitoring is recommended to maintain a strong security posture."
        )
    elif len(recommendations) == 0:
        recommendations.append("No significant security issues detected in the specified time period.")
    
    return recommendations
