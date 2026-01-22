import cv2
import numpy as np
import onnxruntime as ort

class FaceEmbedderONNX:
    def __init__(self, model_path: str):
        self.sess = ort.InferenceSession(model_path, providers=["CPUExecutionProvider"])
        self.input_name = self.sess.get_inputs()[0].name
        self.output_name = self.sess.get_outputs()[0].name

    def preprocess_112(self, crop_bgr_112):
        rgb = cv2.cvtColor(crop_bgr_112, cv2.COLOR_BGR2RGB)
        x = rgb.astype(np.float32) / 255.0
        x = np.transpose(x, (2, 0, 1))[None, ...]  # [1,3,112,112]
        return x

    def embed(self, crop_bgr_112):
        x = self.preprocess_112(crop_bgr_112)
        y = self.sess.run([self.output_name], {self.input_name: x})[0]  # [1,512]
        emb = y[0].astype(np.float32)
        emb = emb / (np.linalg.norm(emb) + 1e-8)
        return emb
