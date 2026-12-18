from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from server.routes import router
from server.reporting import router as report_router
from server.enhanced_routes import router as enhanced_router
from server.database import connect_to_mongo, close_mongo_connection
import pathlib
import asyncio
from server.trainer import retrain_model
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse
import os

# Import advanced detection
try:
    from server.advanced_detection import initialize_advanced_detection, shutdown_advanced_detection
    ADVANCED_DETECTION_AVAILABLE = True
except ImportError:
    ADVANCED_DETECTION_AVAILABLE = False

app = FastAPI(title="ADAR - Threat Monitor & Detection")

app.include_router(router, prefix="/api")
app.include_router(report_router)
app.include_router(enhanced_router, prefix="/api")

# Serve static files from the frontend directory
frontend_path = pathlib.Path(__file__).parent.parent.parent / "frontend"

# Mount static files without html=True to avoid conflict with API
app.mount("/static", StaticFiles(directory=str(frontend_path)), name="frontend")

# Catch-all route to serve index.html for SPA
@app.get("/{path:path}")
async def serve_frontend(path: str):
    file_path = frontend_path / path
    if file_path.exists() and file_path.is_file():
        return FileResponse(str(file_path))
    else:
        return FileResponse(str(frontend_path / "index.html"))

# Allow CORS for local dev frontends and common ports
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5000",
        "http://127.0.0.1:5000",
        "null",  # Allow requests from browser console/file://
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/dashboard")
async def dashboard_redirect():
    return RedirectResponse(url="/")

import os

@app.on_event("startup")
async def _startup_tasks():
    # Capture the main event loop for file monitoring
    import asyncio
    app.state.loop = asyncio.get_running_loop()
    
    # Initialize MongoDB connection first and store in app.state
    await connect_to_mongo()
    from server.database import client, db
    app.state.mongo_client = client
    app.state.db = db
    
    async def _loop():
        # periodic retraining without downtime
        while True:
            try:
                threat_logs = app.state.db["threat_logs"]
                await retrain_model(threat_logs_collection=threat_logs)
            except Exception:
                pass
            interval = int(os.getenv("RETRAIN_INTERVAL", 600))  # configurable interval
            await asyncio.sleep(interval)
    asyncio.create_task(_loop())
    
    # Initialize advanced detection system
    if ADVANCED_DETECTION_AVAILABLE:
        try:
            # Initialize advanced detection with database (will load project paths from database)
            threat_logs = app.state.db["threat_logs"]
            # Pass None for project_paths to let database mappings take precedence
            await initialize_advanced_detection(None, threat_logs_collection=threat_logs, loop=app.state.loop)
            
        except Exception as e:
            print(f"Failed to initialize advanced detection: {e}")

@app.on_event("shutdown")
async def _shutdown_tasks():
    # Close MongoDB connection using app.state
    if hasattr(app.state, 'mongo_client'):
        app.state.mongo_client.close()
    
    # Also call the close function for cleanup
    await close_mongo_connection()
    
    # Shutdown advanced detection
    if ADVANCED_DETECTION_AVAILABLE:
        try:
            await shutdown_advanced_detection()
            print("Advanced detection shutdown completed")
        except Exception as e:
            print(f"Error during advanced detection shutdown: {e}")
