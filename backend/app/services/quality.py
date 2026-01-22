import cv2
import numpy as np
from ..config import BRIGHTNESS_MIN, BRIGHTNESS_MAX, BLUR_LAPLACIAN_MIN

# Make mediapipe optional so the backend can start in environments
# where mediapipe is not installed. Prefer MediaPipe -> Haar cascade -> center-crop.
_mp_face = None
_haar = None
try:
    import mediapipe as mp
    _mp_face = mp.solutions.face_detection.FaceDetection(model_selection=0, min_detection_confidence=0.4)
except Exception:
    try:
        cascade_path = cv2.data.haarcascades + 'haarcascade_frontalface_default.xml'
        _haar = cv2.CascadeClassifier(cascade_path)
        if _haar.empty():
            _haar = None
    except Exception:
        _haar = None


def pre_check_quality(frame_bgr: np.ndarray):
    h, w = frame_bgr.shape[:2]
    gray = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2GRAY)

    mean_brightness = float(gray.mean())
    if mean_brightness < BRIGHTNESS_MIN:
        return False, {'ok': False, 'reason': 'LIGHT_LOW', 'message': 'Improve lighting (too dark)', 'metrics': {'brightness': mean_brightness}, 'bbox': None}
    if mean_brightness > BRIGHTNESS_MAX:
        return False, {'ok': False, 'reason': 'LIGHT_HIGH', 'message': 'Reduce brightness (too bright)', 'metrics': {'brightness': mean_brightness}, 'bbox': None}

    lap_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    # Made blur check nearly negligible: set to a very low fixed threshold (e.g., 1.0) so only extremely blurry images fail.
    # This allows testing the liveness model on mostly any sharpness level without removing the check entirely.
    # Adjust the fixed value (e.g., to 0.1 for even more tolerance) if needed.
    if lap_var < 1.0:
        return False, {'ok': False, 'reason': 'BLUR', 'message': 'Hold still (image is blurry)', 'metrics': {'laplacian_var': lap_var}, 'bbox': None}

    # Try MediaPipe first (if available)
    if _mp_face is not None:
        rgb = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2RGB)
        res = _mp_face.process(rgb)
        if not res.detections:
            return False, {'ok': False, 'reason': 'NO_FACE', 'message': 'No face detected. Look at the camera', 'metrics': {}, 'bbox': None}

        det = max(res.detections, key=lambda d: d.score[0])
        box = det.location_data.relative_bounding_box
        x1 = int(box.xmin * w)
        y1 = int(box.ymin * h)
        bw = int(box.width * w)
        bh = int(box.height * h)
        x2 = x1 + bw
        y2 = y1 + bh
        x1 = max(0, x1); y1 = max(0, y1)
        x2 = min(w, x2); y2 = min(h, y2)

    # Fallback to Haar cascade if MediaPipe unavailable
    elif _haar is not None:
        rects = _haar.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=4, minSize=(30, 30))
        if len(rects) == 0:
            return False, {'ok': False, 'reason': 'NO_FACE', 'message': 'No face detected. Look at the camera', 'metrics': {}, 'bbox': None}
        # pick largest rectangle
        x, y, bw, bh = max(rects, key=lambda r: r[2] * r[3])
        x1, y1, x2, y2 = int(x), int(y), int(x + bw), int(y + bh)

    else:
        # No face detector available; use a center-crop as a permissive fallback
        side = int(min(w, h) * 0.5)
        cx, cy = w // 2, h // 2
        x1 = max(0, cx - side // 2)
        y1 = max(0, cy - side // 2)
        x2 = min(w, x1 + side)
        y2 = min(h, y1 + side)

    face_area = max(0, x2 - x1) * max(0, y2 - y1)
    frame_area = w * h
    face_area_ratio = face_area / frame_area if frame_area > 0 else 0.0

    return True, {'ok': True, 'reason': 'GOOD', 'message': 'Quality ok', 'metrics': {'brightness': mean_brightness, 'laplacian_var': lap_var, 'face_area_ratio': face_area_ratio}, 'bbox': [int(x1), int(y1), int(x2), int(y2)]}