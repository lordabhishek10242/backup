import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

UPLOAD_DIR = os.path.join(BASE_DIR, "..", "uploads")
MODEL_DIR = os.path.join(BASE_DIR, "..", "models")

SESSION_EXPIRE_SEC = 180        # 3 minutes
SESSION_CLEANUP_EVERY_SEC = 60

# thresholds
MIN_LIVENESS_TRUST = 0.90
SWAP_MIN_COS = 0.80
MATCH_MIN_COS = 0.50
MAX_MATCH_ATTEMPTS = 2
