import os
import numpy as np
from sklearn.ensemble import IsolationForest
import joblib

# Resolve model path relative to Monitor project root (parent of server/)
_MODEL_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL_FILE = os.getenv("ANOMALY_MODEL_PATH", os.path.join(_MODEL_DIR, "anomaly_model.pkl"))


async def retrain_model(threat_logs_collection=None):
    # Get payload lengths + digit counts from logs
    data = []
    async for log in threat_logs_collection.find():
        payload = log.get("payload", "")
        data.append([len(payload), sum(c.isdigit() for c in payload)])

    min_data_threshold = int(os.getenv("RETRAIN_DATA_THRESHOLD", 5))
    if len(data) <= min_data_threshold:
        return {"status": f"Not enough data to retrain (need >{min_data_threshold})"}

    try:
        model = IsolationForest(contamination=0.05, random_state=42)
        model.fit(np.array(data))
        # Ensure parent directory exists; handle missing path gracefully
        model_dir = os.path.dirname(MODEL_FILE)
        if model_dir:
            os.makedirs(model_dir, exist_ok=True)
        joblib.dump(model, MODEL_FILE)
        return {"status": "Model retrained"}
    except FileNotFoundError:
        return {"status": "Model path invalid or not writable", "path": MODEL_FILE}
    except Exception as e:
        return {"status": "Retrain failed", "error": str(e)}
