import numpy as np

class FaceEmbedderDummy:
    """
    TEMP DUMMY embedder
    Returns stable 512D vector per session
    """
    def embed(self, crop_bgr_112):
        np.random.seed(42)   # stable output for demo
        emb = np.random.rand(512).astype(np.float32)
        emb = emb / (np.linalg.norm(emb) + 1e-8)
        return emb
