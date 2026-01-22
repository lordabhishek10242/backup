import numpy as np
import os
from ..config import SESSION_TIMEOUT  # Unused here, but kept for future

MODEL_PATH = os.path.join(os.path.dirname(__file__), '..', 'models', 'face.model.onnx')

def load_model(dummy=False):
    """
    Load the ONNX face recognition model.
    - dummy=True: Returns placeholder for testing (no onnxruntime needed).
    - dummy=False: Loads real model with onnxruntime.
    """
    if dummy:
        print("Using dummy model for testing.")
        return {'dummy': True}
    
    try:
        import onnxruntime as ort
        if not os.path.exists(MODEL_PATH):
            raise FileNotFoundError(f"ONNX model not found: {MODEL_PATH}")
        
        # Use CPU provider; add 'CUDAExecutionProvider' for GPU
        session = ort.InferenceSession(
            MODEL_PATH, 
            providers=['CPUExecutionProvider'],
            provider_options=[{}]
        )
        print(f"Loaded real model: {MODEL_PATH}")
        print(f"Input name/shape: {session.get_inputs()[0].name} / {session.get_inputs()[0].shape}")
        print(f"Output name/shape: {session.get_outputs()[0].name} / {session.get_outputs()[0].shape}")
        return session
    except ImportError:
        raise ImportError("Install onnxruntime: pip install onnxruntime")
    except Exception as e:
        raise RuntimeError(f"Failed to load model: {e}")

_MODEL = load_model(dummy=False)  # Start with dummy; set False for real

def preprocess_to_tensor(roi):
    """
    Preprocess face ROI (BGR NumPy array) to model input tensor.
    - Assumes ROI is ~face crop (e.g., 100x100+).
    - Output: (1, 3, 112, 112) float32, RGB, [0,1] normalized.
    """
    import cv2
    if roi is None or len(roi.shape) != 3 or roi.shape[2] != 3:
        raise ValueError("Invalid ROI: Expected BGR image array (H, W, 3)")
    
    roi_rgb = cv2.cvtColor(roi, cv2.COLOR_BGR2RGB)
    img = cv2.resize(roi_rgb, (112, 112)).astype('float32') / 255.0
    tensor = np.transpose(img, (2, 0, 1))[None, ...]  # CHW + batch
    return tensor

def infer_embedding(roi):
    """
    Extract 512-dim embedding from ROI using the model.
    - Normalizes to unit L2 vector.
    - Returns: np.array (512,) float32.
    """
    tensor = preprocess_to_tensor(roi)
    
    if isinstance(_MODEL, dict) and _MODEL.get('dummy'):
        # Dummy: Deterministic based on image sum (for reproducible tests)
        seed = int((tensor.sum() * 1e6) % (2**31 - 1))
        rng = np.random.RandomState(seed)
        emb = rng.normal(size=(512,)).astype('float32')
    else:
        # Real inference
        try:
            # Assumes input name 'input' and output [0] is embedding
            inputs = { _MODEL.get_inputs()[0].name: tensor }
            outputs = _MODEL.run(None, inputs)
            emb = outputs[0][0].flatten().astype('float32')  # [1,512] -> [512]
        except Exception as e:
            raise RuntimeError(f"Inference failed: {e}")
    
    # L2 normalize (essential for cosine sim)
    norm = np.linalg.norm(emb) + 1e-10
    return emb / norm

def cosine_sim(a, b):
    """
    Cosine similarity between two embeddings (0-1 for matches).
    """
    a = np.asarray(a)
    b = np.asarray(b)
    if a.shape != b.shape:
        return 0.0
    return float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-10))