import cv2
import numpy as np
from pathlib import Path
from ..config import ID_FACE_PADDING

try:
    import mediapipe as mp
    mp_face_detector = mp.solutions.face_detection.FaceDetection(model_selection=1, min_detection_confidence=0.5)
    HAS_MEDIAPIPE = True
except Exception:
    mp = None
    mp_face_detector = None
    HAS_MEDIAPIPE = False

def imread_safe(path: str):
    from ..utils.io import imread_safe as _im
    return _im(path)

def extract_face_from_id(image_path: str, output_path: str = "id_face.jpg", padding_ratio: float = ID_FACE_PADDING):
    img = imread_safe(image_path)
    h, w = img.shape[:2]
    if HAS_MEDIAPIPE and mp_face_detector is not None:
        rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
        result = mp_face_detector.process(rgb)
        if not result.detections:
            return None
        detection = max(result.detections, key=lambda d: d.score[0])
        box = detection.location_data.relative_bounding_box
        x1 = int(box.xmin * w)
        y1 = int(box.ymin * h)
        bw = int(box.width * w)
        bh = int(box.height * h)
        x2 = x1 + bw
        y2 = y1 + bh
        pad_x = int(bw * padding_ratio)
        pad_y = int(bh * padding_ratio)
        x1 = max(0, x1 - pad_x)
        y1 = max(0, y1 - pad_y)
        x2 = min(w, x2 + pad_x)
        y2 = min(h, y2 + pad_y)
        face_crop = img[y1:y2, x1:x2]
        cv2.imwrite(output_path, face_crop)
        return output_path
    else:
        # Fallback: center crop if mediapipe unavailable
        half_w = w // 4
        half_h = h // 4
        cx = w // 2
        cy = h // 2
        x1 = max(0, cx - half_w)
        y1 = max(0, cy - half_h)
        x2 = min(w, cx + half_w)
        y2 = min(h, cy + half_h)
        face_crop = img[y1:y2, x1:x2]
        cv2.imwrite(output_path, face_crop)
        return output_path


def align_face_to_112(frame_bgr, landmarks=None):
    # If landmarks are available (mediapipe), perform similarity transform.
    # Otherwise, return a centered 112x112 crop.
    h, w = frame_bgr.shape[:2]
    desired_size = 112
    if landmarks is not None and HAS_MEDIAPIPE:
        # use eye centers and nose tip from mediapipe landmarks
        left_eye = np.array([landmarks[33].x * w, landmarks[33].y * h])
        right_eye = np.array([landmarks[263].x * w, landmarks[263].y * h])
        eyes_center = (left_eye + right_eye) / 2.0
        nose = np.array([landmarks[1].x * w, landmarks[1].y * h])
        dy = right_eye[1] - left_eye[1]
        dx = right_eye[0] - left_eye[0]
        angle = np.degrees(np.arctan2(dy, dx))
        M = cv2.getRotationMatrix2D(tuple(eyes_center), angle, 1.0)
        rotated = cv2.warpAffine(frame_bgr, M, (w, h))
        cx, cy = int(nose[0]), int(nose[1])
        half = desired_size // 2
        x1 = max(0, cx - half)
        y1 = max(0, cy - half)
        x2 = min(w, x1 + desired_size)
        y2 = min(h, y1 + desired_size)
        crop = rotated[y1:y2, x1:x2]
        if crop.shape[0] != desired_size or crop.shape[1] != desired_size:
            crop = cv2.resize(crop, (desired_size, desired_size))
        return crop
    else:
        # center crop
        cx = w // 2
        cy = h // 2
        half = desired_size // 2
        x1 = max(0, cx - half)
        y1 = max(0, cy - half)
        x2 = min(w, cx + half)
        y2 = min(h, cy + half)
        crop = frame_bgr[y1:y2, x1:x2]
        if crop.shape[0] != desired_size or crop.shape[1] != desired_size:
            crop = cv2.resize(crop, (desired_size, desired_size))
        return crop
