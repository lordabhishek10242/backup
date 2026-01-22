
import uvicorn
import sys
try:
    from app.main import app
    print("App imported successfully. Starting server...")
    uvicorn.run(app, host="127.0.0.1", port=8000)
except Exception as e:
    import traceback
    traceback.print_exc()
