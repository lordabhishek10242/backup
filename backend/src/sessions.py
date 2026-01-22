import time
import threading
from .config import SESSION_EXPIRE_SEC, SESSION_CLEANUP_EVERY_SEC

_sessions = {}
_lock = threading.Lock()

def create_session(session_id: str):
    with _lock:
        _sessions[session_id] = {
            "start_ts": time.time(),
            "id_embedding": None,
            "liveness_passed": False,
            "locked_live_embedding": None,
            "match_attempts": 0,
        }

def get_session(session_id: str):
    with _lock:
        return _sessions.get(session_id)

def delete_session(session_id: str):
    with _lock:
        _sessions.pop(session_id, None)

def is_expired(session) -> bool:
    return (time.time() - session["start_ts"]) > SESSION_EXPIRE_SEC

def start_cleanup_thread():
    def loop():
        while True:
            time.sleep(SESSION_CLEANUP_EVERY_SEC)
            now = time.time()
            with _lock:
                expired = [
                    sid for sid, s in _sessions.items()
                    if (now - s["start_ts"]) > SESSION_EXPIRE_SEC
                ]
                for sid in expired:
                    _sessions.pop(sid, None)

    t = threading.Thread(target=loop, daemon=True)
    t.start()
