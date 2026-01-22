from fastapi.testclient import TestClient
from backend.app.main import app
import numpy as np

from backend.app.services.quality import pre_check_quality


def main():
    client = TestClient(app)
    print('health:', client.get('/health').json())
    # synthetic mid-gray frame
    frame = (np.ones((480, 640, 3), dtype='uint8') * 127)
    ok, res = pre_check_quality(frame)
    print('pre_check_quality.ok:', ok)
    print('pre_check_quality.res:', res)


if __name__ == '__main__':
    main()
