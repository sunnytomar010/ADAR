import os
from typing import Dict
from dotenv import load_dotenv

# Pluggable provider via env: 'none', 'env_blacklist', future: 'abuseipdb', 'ipinfo', etc.
load_dotenv()
PROVIDER = os.getenv("IP_REP_PROVIDER", "none").lower()
# Comma-separated blacklist in env for simple provider
ENV_BLACKLIST = set(ip.strip() for ip in os.getenv("IP_BLACKLIST", "").split(",") if ip.strip())

RISKY_COUNTRIES = set((os.getenv("RISKY_COUNTRIES", "").split(","))) if os.getenv("RISKY_COUNTRIES") else set()


def get_ip_reputation(ip: str) -> Dict:
    """Return a reputation dict for the IP. Avoids network calls by default.
    Schema:
    {
      'blacklisted': bool,
      'source': str,
      'country': str|None,
      'risk_score': int (0-100),
    }
    """
    if PROVIDER == "env_blacklist":
        blacklisted = ip in ENV_BLACKLIST
        score = 80 if blacklisted else 0
        country = None
        if RISKY_COUNTRIES:
            # no geo lookup; rely on env static default if provided
            # in real provider, fill with IP-to-country
            pass
        return {
            "blacklisted": blacklisted,
            "source": "env_blacklist",
            "country": country,
            "risk_score": score,
        }
    # default no-op provider
    return {
        "blacklisted": False,
        "source": "none",
        "country": None,
        "risk_score": 0,
    }
