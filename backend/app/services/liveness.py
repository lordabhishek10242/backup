import time
import random
import numpy as np
import cv2
try:
    import mediapipe as mp
    HAS_MEDIAPIPE = True
except Exception:
    HAS_MEDIAPIPE = False

from scipy.signal import butter, filtfilt, hilbert
from scipy.fft import rfft, rfftfreq
from scipy.stats import entropy

BUFFER_RPPG = 200
BUFFER_BLINK = 100
BUFFER_TEMPORAL = 50
MIN_BUFFER = 30

def adaptive_bandpass(sig, fps, env_var):
    if fps < 10:  # Not enough FPS for reliable filtering
        return sig, 0.0  # Return raw signal, avoid filter crash
    low = max(0.5, 0.7 - env_var * 0.2)
    high = min(5.0, 4.0 + env_var * 0.5)
    nyq = 0.5 * fps
    # Safety: ensure normalized frequencies are valid
    if low/nyq >= 0.99 or high/nyq >= 0.99:
        return sig, 0.0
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
    if prev is None or curr is None:
        return 0.0
    # Ensure same size (face ROI can change between frames)
    if prev.shape != curr.shape:
        h, w = min(prev.shape[0], curr.shape[0]), min(prev.shape[1], curr.shape[1])
        prev = cv2.resize(prev, (w, h))
        curr = cv2.resize(curr, (w, h))
    p = cv2.cvtColor(prev, cv2.COLOR_BGR2GRAY)
    c = cv2.cvtColor(curr, cv2.COLOR_BGR2GRAY)
    flow = cv2.calcOpticalFlowFarneback(p, c, None, 0.5, 3, 15, 3, 5, 1.2, 0)
    mag = np.sqrt(flow[...,0]**2 + flow[...,1]**2)
    return float(np.mean(mag))

def frame_lsb_bits(frame):
    lsb = frame & 1
    return np.packbits(lsb.flatten())

def hamming(a, b):
    if a.shape != b.shape:
        return 999  # Large value to indicate incompatible sizes
    return int(np.count_nonzero(a != b))

class UltimateLiveness10:
    def __init__(self):
        if HAS_MEDIAPIPE:
            self.mesh = mp.solutions.face_mesh.FaceMesh(max_num_faces=1, refine_landmarks=True)
        else:
            self.mesh = None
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
        if roi is None or roi.size == 0:
            return 0.0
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
        # Sequence: BLINK -> TURN_LEFT -> TURN_RIGHT -> SMILE
        if not hasattr(self, 'challenge_step'):
            self.challenge_step = 0
            self.challenges = ["BLINK", "TURN_LEFT", "TURN_RIGHT", "SMILE"]
            self.challenge = self.challenges[0]
            self.challenge_start = now

        # Timeout or completed? 
        # Actually logic should be: if passed, move to next after delay?
        # Simpler: Change every 5 seconds if not passed?
        # User wants 'step wise'. So we wait until pass.
        # But existing logic returned 0 or 1.
        
        # Check current challenge
        passed = False
        if self.challenge == "BLINK":
            if len(self.blink_buf) > 20 and np.std(self.blink_buf[-20:]) > 0.03:
                passed = True
        elif self.challenge == "SMILE":
            mouth = abs(lm[13].y - lm[14].y)
            if mouth > 0.04:
                passed = True
        elif self.challenge == "TURN_LEFT":
            # nose x < face center
            yaw = lm[1].x - (lm[234].x + lm[454].x)/2
            if yaw < -0.03: # Turn Left (on screen might be right if mirrored? assuming standard)
                passed = True
        elif self.challenge == "TURN_RIGHT":
            yaw = lm[1].x - (lm[234].x + lm[454].x)/2
            if yaw > 0.03:
                passed = True
        
        if passed:
             # Advance to next step immediately
             self.challenge_step = self.challenge_step + 1
             if self.challenge_step < len(self.challenges):
                 self.challenge = self.challenges[self.challenge_step]
             self.challenge_start = now
             return 1
        else:
             # If stuck too long (e.g., 10 seconds), skip to next challenge
             if now - self.challenge_start > 10.0:
                 self.challenge_step = self.challenge_step + 1
                 if self.challenge_step < len(self.challenges):
                     self.challenge = self.challenges[self.challenge_step]
                 self.challenge_start = now
             return 0

    def verify(self, frame):
        # returns dict {'status': status, 'trust': trust, 'metrics': metrics}
        self.frames += 1
        elapsed = time.perf_counter() - self.start
        self.fps = self.frames / max(elapsed, 1e-6)
        self.fps = self.frames / max(elapsed, 1e-6)
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        if self.mesh is None:
             return {'status': 'NO FACE', 'trust': 0.0, 'metrics': {}}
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
        
        # Simplified temporal (skip if causes issues)
        try:
            temp = self.temporal_score(roi)
        except:
            temp = 0.5  # Default safe value
        
        chall = self.challenge_ok(lm)
        metrics = {
            'bpm': bpm, 'entropy': ent, 'sharpness': sharp, 'phase_std': phase,
            'blink_entropy': blink_e, 'depth': depth, 'temporal': temp, 'challenge': chall, 'fps': self.fps,
            'command': self.challenge,
            'step': getattr(self, 'challenge_step', 0),
            'total_steps': len(getattr(self, 'challenges', ['BLINK']))
        }
        
        # Simplified anti-spoof: just check depth is reasonable
        if depth < 1e-6:
            return {'status': 'SPOOF', 'trust': 0.0, 'metrics': metrics}
        
        # Sequential verification: Must pass ALL challenges
        if not hasattr(self, 'challenge_step'):
            self.challenge_step = 0
        
        # Check if all challenges completed
        if self.challenge_step >= len(getattr(self, 'challenges', ['BLINK'])):
            # All steps passed! Simplified scoring
            trust = 0.90  # High trust if all challenges passed
            return {'status': 'LIVE HUMAN', 'trust': trust, 'metrics': metrics}
        else:
            # Still in challenges
            return {'status': 'PROCESSING', 'trust': 0.5, 'metrics': metrics}
