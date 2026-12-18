import os
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
MONGO_DB = os.getenv("MONGO_DB", "adar")

# Global variables will be initialized during FastAPI startup
client = None
db = None
threat_logs = None

async def connect_to_mongo():
    """Initialize MongoDB connection (used on app startup)."""
    global client, db, threat_logs
    client = AsyncIOMotorClient(MONGO_URI)
    db = client[MONGO_DB]
    threat_logs = db["threat_logs"]

async def close_mongo_connection():
    """Close MongoDB connection (used on app shutdown)."""
    global client
    if client:
        client.close()
