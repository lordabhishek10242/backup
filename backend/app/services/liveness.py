import time
import random
import numpy as np
import cv2
import mediapipe as mp
from scipy.signal import butter, filtfilt, hilbert
from scipy.fft import rfft, rfftfreq
from scipy.stats import entropy

BUFFER_RPPG = 200
BUFFER_BLINK = 100
BUFFER_TEMPORAL = 50
MIN_BUFFER = 30

def adaptive_bandpass(sig, fps, env_var):
    low = max(0.5, 0.7 - env_var * 0.2)
    high = min(5.0, 4.0 + env_var * 0.5)
    nyq = 0.5 * fps
    b, a = butter(4, [low/nyq, high/nyq], btype='band')
    filt = filtfilt(b, a, sig)
    phase = np.unwrap(np.angle(hilbert(filt)))
    return filt, float(np.std(np.diff(phase)))

def fft_metrics(sig, fps):
    yf = np.abs(rfft(sig))
    xf = rfftfreq(len(sig), 1/fps)
    idx = int(np.argmax(yf))
    bpm = float(xf[idx] * 60) if len(xf)>0 else 0.0
    side_low = yf[:max(1, idx//2)]
    side_high = yf[min(len(yf)-1, idx*2):]
    sidebands = float(np.mean(np.concatenate([side_low, side_high])))
    sharpness = float(yf[idx] / (sidebands + 1e-6))
    return bpm, float(entropy(yf + 1e-6)), sharpness

def dense_flow(prev, curr):
    if prev is None:
        return 0.0
    p = cv2.cvtColor(prev, cv2.COLOR_BGR2GRAY)
    c = cv2.cvtColor(curr, cv2.COLOR_BGR2GRAY)
    flow = cv2.calcOpticalFlowFarneback(p, c, None, 0.5, 3, 15, 3, 5, 1.2, 0)
    mag = np.sqrt(flow[...,0]**2 + flow[...,1]**2)
    return float(np.mean(mag))

def frame_lsb_bits(frame):
    lsb = frame & 1
    return np.packbits(lsb.flatten())

def hamming(a, b):
    return int(np.count_nonzero(a != b))

class UltimateLiveness10:
    def __init__(self):
        self.mesh = mp.solutions.face_mesh.FaceMesh(max_num_faces=1, refine_landmarks=True)
        self.rgb_buf = []
        self.blink_buf = []
        self.pulse_env_buf = []
        self.z_buf = []
        self.pose_buf = []
        self.hash_chain = []
        self.prev_roi = None
        self.start = time.perf_counter()
        self.frames = 0
        self.fps = 30
        self.env_var = 0.0
        self.challenge = random.choice(["BLINK", "SMILE", "TURN"])
        self.challenge_start = time.time()

    def skin_roi(self, frame, lm):
        h, w, _ = frame.shape
        idx = [10, 338, 297, 332]
        pts = np.array([(int(lm[i].x*w), int(lm[i].y*h)) for i in idx])
        x, y, w1, h1 = cv2.boundingRect(pts)
        return frame[y:y+h1, x:x+w1]

    def rppg(self):
        rgb = np.array(self.rgb_buf)
        mean = np.mean(rgb, axis=0)
        norm = rgb / (mean + 1e-6)
        s1 = norm[:,1] - norm[:,2]
        s2 = -2*norm[:,0] + norm[:,1] + norm[:,2]
        alpha = np.std(s1) / (np.std(s2) + 1e-6)
        pulse_raw = s1 + alpha*s2
        pulse, phase_std = adaptive_bandpass(pulse_raw, self.fps, self.env_var)
        bpm, ent, sharp = fft_metrics(pulse, self.fps)
        self.pulse_env_buf.append(abs(pulse[-1]))
        if len(self.pulse_env_buf) > 50:
            self.pulse_env_buf.pop(0)
        return bpm, ent, sharp, phase_std

    def blink_entropy(self, lm):
        ear = (abs(lm[159].y - lm[145].y) + abs(lm[386].y - lm[374].y)) / 2
        self.blink_buf.append(ear)
        if len(self.blink_buf) > BUFFER_BLINK:
            self.blink_buf.pop(0)
        hist, _ = np.histogram(self.blink_buf, bins=10, density=True)
        return float(entropy(hist + 1e-6))

    def depth_score(self, lm):
        z = np.mean([lm[i].z for i in [10, 33, 263]])
        self.z_buf.append(z)
        if len(self.z_buf) > BUFFER_BLINK:
            self.z_buf.pop(0)
        if len(self.z_buf) < 10:
            return 0.0
        return float(np.var(np.diff(self.z_buf)))

    def temporal_score(self, roi):
        flow = dense_flow(self.prev_roi, roi)
        if roi is not None:
            self.prev_roi = roi.copy()
        h = frame_lsb_bits(roi)
        self.hash_chain.append(h)
        if len(self.hash_chain) > BUFFER_TEMPORAL:
            self.hash_chain.pop(0)
        if len(self.hash_chain) > 1:
            jumps = sum(hamming(self.hash_chain[i-1], self.hash_chain[i]) > 2 for i in range(1, len(self.hash_chain)))
            if jumps / (len(self.hash_chain)-1) > 0.2:
                return 0.0
        return float(flow)

    def challenge_ok(self, lm):
        now = time.time()
        if now - self.challenge_start > 8:
            self.challenge = random.choice(["BLINK", "SMILE", "TURN"])
            self.challenge_start = now
            return 0
        if self.challenge == "BLINK":
            if len(self.blink_buf) < 20:
                return 0
            return int(np.std(self.blink_buf[-20:]) > 0.03)
        if self.challenge == "SMILE":
            mouth = abs(lm[13].y - lm[14].y)
            return int(mouth > 0.04)
        yaw = abs(lm[1].x - (lm[234].x + lm[454].x)/2)
        return int(yaw > 0.03)

    def verify(self, frame):
        # returns dict {'status': status, 'trust': trust, 'metrics': metrics}
        self.frames += 1
        elapsed = time.perf_counter() - self.start
        self.fps = self.frames / max(elapsed, 1e-6)
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        res = self.mesh.process(rgb)
        if not res.multi_face_landmarks:
            return {'status': 'NO FACE', 'trust': 0.0, 'metrics': {}}
        lm = res.multi_face_landmarks[0].landmark
        roi = self.skin_roi(frame, lm)
        mean_rgb = np.mean(roi, axis=(0, 1))
        self.rgb_buf.append(mean_rgb)
        if len(self.rgb_buf) > BUFFER_RPPG:
            self.rgb_buf.pop(0)
        if len(self.rgb_buf) < MIN_BUFFER:
            self.env_var = float(np.std(self.rgb_buf)) if len(self.rgb_buf)>0 else 0.0
            return {'status': 'CALIBRATING', 'trust': 0.0, 'metrics': {'buffer_size': len(self.rgb_buf)}}
        bpm, ent, sharp, phase = self.rppg()
        blink_e = self.blink_entropy(lm)
        depth = self.depth_score(lm)
        temp = self.temporal_score(roi)
        chall = self.challenge_ok(lm)
        metrics = {
            'bpm': bpm, 'entropy': ent, 'sharpness': sharp, 'phase_std': phase,
            'blink_entropy': blink_e, 'depth': depth, 'temporal': temp, 'challenge': chall, 'fps': self.fps
        }
        if depth < 1e-5 or phase > 1.0 or temp < 0.3:
            return {'status': 'SPOOF', 'trust': 0.0, 'metrics': metrics}
        scores = [45 < bpm < 160, ent > 1.2, sharp > 3, blink_e > 1.3, depth > 1e-5, temp > 0.5, bool(chall)]
        trust = float(sum(scores) / len(scores))
        status = 'LIVE HUMAN' if trust > 0.9 else 'SPOOF'
        return {'status': status, 'trust': trust, 'metrics': metrics}
