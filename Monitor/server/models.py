from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional

class ThreatLog(BaseModel):
    ip: str
    method: str
    endpoint: str
    threat_type: str
    severity: str
    payload: Optional[str] = None
    timestamp: datetime = Field(default_factory=datetime.utcnow)

class MonitorRequest(BaseModel):
    ip: str
    headers: dict
    method: str
    endpoint: str
    payload_size: int
    payload_content: Optional[str] = None
