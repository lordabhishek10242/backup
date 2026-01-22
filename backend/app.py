from flask import Flask
from src.routes import bp
from src.sessions import start_cleanup_thread
from src.config import UPLOAD_DIR
import os

def create_app():
    app = Flask(__name__)
    os.makedirs(UPLOAD_DIR, exist_ok=True)

    app.register_blueprint(bp)

    start_cleanup_thread()
    return app

if __name__ == "__main__":
    app = create_app()
    app.run(debug=True)
