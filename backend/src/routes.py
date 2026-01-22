import secrets
from flask import Blueprint, jsonify

from .sessions import create_session

bp = Blueprint("api", __name__)

@bp.route("/start-session", methods=["POST"])
def start_session():
    session_id = secrets.token_hex(16)
    create_session(session_id)

    return jsonify({
        "session_id": session_id,
        "status": "INIT_COMPLETE"
    })
