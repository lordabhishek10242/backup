import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Box, IconButton, Typography, Container, Button, Alert, CircularProgress, Snackbar } from '@mui/material';
import MockWebcam from '../components/MockWebcam';  // Replace with real if needed
import UploadArea from '../components/DesignUpload';  // Assume it exposes onUpload prop

const Header = () => (
  <Box sx={{ position: 'fixed', top: 16, left: 24, right: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 40 }}>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
      <div style={{ width: 44, height: 44, borderRadius: 10, background: 'linear-gradient(135deg,#6cc8ff,#7b61ff)' }} />
      <Typography variant="h6" sx={{ color: '#dbeafe', fontWeight: 700 }}>Global Biometrics Inc.</Typography>
    </Box>
    <Box>
      <IconButton sx={{ color: '#cbd5e1' }} aria-label="menu">≡</IconButton>
    </Box>
  </Box>
);

export default function DesignMockup() {
  const navigate = useNavigate();
  const [sessionId, setSessionId] = useState(null);
  const [status, setStatus] = useState('Waiting for session...');
  const [isUploading, setIsUploading] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [error, setError] = useState(null);
  const [previewSrc, setPreviewSrc] = useState(null);  // For ID preview
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const pollIntervalRef = useRef(null);
  const captureIntervalRef = useRef(null);
  const [metrics, setMetrics] = useState(null);
  const [snackbar, setSnackbar] = useState({ open: false, message: '' });
  const [liveImage, setLiveImage] = useState(null);
  const [verificationResult, setVerificationResult] = useState('success');

  // Backend base (use '/api' if vite proxy set)
  const API_BASE = '/api';

  // Start session on mount
  useEffect(() => {
    axios.post(`${API_BASE}/start-session`)
      .then((res) => {
        setSessionId(res.data.session_id);
        setStatus('Session started! Upload your ID photo.');
      })
      .catch((err) => {
        console.error('Session error:', err);
        setError('Failed to start session. Check backend.');
        setStatus('Error starting session');
      });

    // Cleanup on unmount
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
      if (captureIntervalRef.current) clearInterval(captureIntervalRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  // Poll status after upload (every 3s)
  const startPolling = () => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    pollIntervalRef.current = setInterval(() => {
      if (sessionId) {
        // Add /status/{id} endpoint to main.py if missing
        axios.get(`${API_BASE}/status/${sessionId}`)
          .then((res) => setStatus(res.data.status || 'Processing...'))
          .catch((err) => console.error('Poll error:', err));
      }
    }, 3000);
  };

  // Handle upload from UploadArea
  const handleUpload = async (file) => {
    if (!file || !sessionId) return;
    setIsUploading(true);
    setError(null);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('session_id', sessionId);

    try {
      const res = await axios.post(`${API_BASE}/upload-document`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setPreviewSrc(res.data.preview);  // Backend returns preview path
      setStatus('ID uploaded! Starting verification...');
      startPolling();
    } catch (err) {
      console.error('Upload error:', err);
      const msg = err.response?.data?.message || 'Upload failed. Check console.';
      alert('BACKEND ERROR: ' + msg);
      setError(msg);
      setStatus('Upload error');
    } finally {
      setIsUploading(false);
    }
  };

  // Start live verification (webcam + frame processing)
  const startVerification = async () => {
    if (!sessionId || isVerifying) return;
    setIsVerifying(true);
    setError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        video.play();

        video.play();

        // ... (inside startVerification)
        captureIntervalRef.current = setInterval(() => {
          if (canvasRef.current && video.videoWidth > 0) {
            canvasRef.current.width = video.videoWidth;
            canvasRef.current.height = video.videoHeight;
            const ctx = canvasRef.current.getContext('2d');
            ctx.drawImage(video, 0, 0);
            canvasRef.current.toBlob((blob) => {
              if (blob) {
                const formData = new FormData();
                formData.append('frame', blob, 'frame.jpg');
                formData.append('session_id', sessionId);
                axios.post(`${API_BASE}/process-frame`, formData)
                  .then((res) => {
                    setStatus(res.data.message);
                    if (res.data.metrics) setMetrics(res.data.metrics); // Update metrics
                    if (res.data.status === 'COMPLETE') {
                      clearInterval(captureIntervalRef.current);
                      // proper cleanup of video stream
                      if (videoRef.current && videoRef.current.srcObject) {
                        const tracks = videoRef.current.srcObject.getTracks();
                        tracks.forEach(track => track.stop());
                      }
                      setMetrics(prev => ({ ...prev, passed: true, command: 'COMPLETE' }));
                      setIsVerifying(false);
                      // Navigate to analysis page
                      navigate('/analysis', {
                        state: {
                          idImage: previewSrc,
                          liveImage: res.data.live_image,
                          result: 'success',
                          similarity: res.data.metrics?.similarity,
                          sessionId: sessionId
                        }
                      });
                    } else if (res.data.status === 'FAILED') {
                      clearInterval(captureIntervalRef.current);
                      if (videoRef.current && videoRef.current.srcObject) {
                        const tracks = videoRef.current.srcObject.getTracks();
                        tracks.forEach(track => track.stop());
                      }
                      setIsVerifying(false);
                      // Navigate to analysis page
                      navigate('/analysis', {
                        state: {
                          idImage: previewSrc,
                          liveImage: res.data.live_image,
                          result: 'failure',
                          similarity: res.data.metrics?.similarity,
                          sessionId: sessionId
                        }
                      });
                    } else if (res.data.status === 'PAUSED') {
                      setStatus(`${res.data.message} (${res.data.reason})`);
                    }
                  })
                  .catch((err) => {
                    console.error('Frame error:', err);
                    const msg = err.response?.data?.message || 'Frame processing failed';
                    console.error('BACKEND ERROR MESSAGE:', msg);
                    setStatus(`Error: ${msg}`);
                  });
              }
            });
          }
        }, 300);  // Reduce interval to 300ms for smoother metrics
      }
    } catch (err) {
      console.error('Webcam error:', err);
      setError('Camera access denied. Allow permissions.');
      setStatus('Webcam error');
      setIsVerifying(false);
    }
  };

  return (
    <Box className="gb-dark" sx={{ minHeight: '100vh', pb: 8 }}>
      <Header />
      <Container maxWidth="lg" sx={{ pt: 12 }}>
        <Typography variant="h2" sx={{ textAlign: 'center', color: '#e6f0ff', fontWeight: 800, mb: 4, letterSpacing: 1 }}>
          Professional Face Verification
        </Typography>
        <Box sx={{ display: 'flex', gap: 4, alignItems: 'flex-start' }}>
          <Box sx={{ flex: 1 }}>
            <Box className="glass-card" sx={{ p: 4, mb: 3 }}>
              <Typography variant="h6" sx={{ color: '#dbeafe', mb: 1 }}>1. Upload Document</Typography>
              <UploadArea onUpload={handleUpload} disabled={isUploading} />  {/* Pass handler */}
              {isUploading && <CircularProgress sx={{ mt: 2, display: 'block' }} />}
            </Box>
            <Box className="glass-card" sx={{ p: 4 }}>
              <Typography variant="h6" sx={{ color: '#dbeafe', mb: 1 }}>2. Verification Steps</Typography>
              <Box sx={{ mt: 1, color: '#9fb4d6' }}>
                <Typography>• Hold ID steady; ensure good lighting</Typography>
                <Typography>• Center your face in the frame</Typography>
                <Typography>• Follow challenge prompts</Typography>
              </Box>
              <Box sx={{ mt: 3 }}>
                <Button
                  className="cta"
                  variant="contained"
                  onClick={startVerification}
                  disabled={!sessionId || isVerifying || !previewSrc}
                  sx={{ px: 4, py: 1.5, fontWeight: 600 }}
                >
                  {isVerifying ? 'Verifying...' : 'Start Verification'}
                </Button>
              </Box>
            </Box>
          </Box>
          <Box sx={{ width: 560 }}>
            <Box className="glass-card large" sx={{ p: 3, position: 'relative' }}>
              <Typography variant="subtitle1" sx={{ color: '#cfe6ff', mb: 1 }}>Preview / Status</Typography>
              <div style={{ height: '300px', position: 'relative' }}>
                {!isVerifying && previewSrc ? (
                  <Box position="relative">
                    <img
                      src={`${API_BASE}/uploads/${previewSrc.split(/[/\\]/).pop()}`}
                      alt="ID Preview"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 8 }}
                    />
                    <IconButton
                      onClick={() => {
                        setPreviewSrc(null);
                        setSessionId(null);
                        setStatus('Waiting for upload...');
                        setMetrics(null);
                      }}
                      sx={{
                        position: 'absolute',
                        top: 8,
                        right: 8,
                        bgcolor: 'rgba(0,0,0,0.6)',
                        color: '#ff1744',
                        '&:hover': { bgcolor: 'rgba(0,0,0,0.8)' }
                      }}
                    >
                      X
                    </IconButton>
                  </Box>
                ) : !isVerifying ? (
                  <MockWebcam />
                ) : null}
                <video
                  ref={videoRef}
                  style={{
                    display: isVerifying ? 'block' : 'none',
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    borderRadius: 8,
                  }}
                  autoPlay
                  muted
                />
                <canvas ref={canvasRef} style={{ display: 'none' }} />
              </div>
              <Box sx={{ mt: 2 }}>
                <Typography variant="body2" sx={{ color: '#9fb4d6', mb: 1 }}>
                  <strong>Status:</strong> {status}
                </Typography>

                {/* Liveness Metrics Panel */}
                {isVerifying && metrics && (
                  <Box sx={{
                    mt: 2,
                    p: 2,
                    bgcolor: 'rgba(0,0,0,0.3)',
                    borderRadius: 2,
                    border: '1px solid rgba(255,255,255,0.1)',
                    fontFamily: 'monospace',
                    fontSize: '0.75rem',
                    color: '#64ffda',
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 1
                  }}>
                    <div>FPS: {metrics.fps?.toFixed(1) || '--'}</div>
                    <div>BPM: {metrics.bpm?.toFixed(0) || '--'}</div>
                    <div>Blur (Sharp): {metrics.sharpness?.toFixed(2) || '--'}</div>
                    <div>Entropy: {metrics.entropy?.toFixed(2) || '--'}</div>
                    <div>Blink Ent: {metrics.blink_entropy?.toFixed(2) || '--'}</div>
                    <div>Depth: {metrics.depth?.toExponential(1) || '--'}</div>
                    <div>Temporal: {metrics.temporal?.toFixed(2) || '--'}</div>
                    <div>Challenge: {metrics.challenge ? 'OK' : 'WAIT'}</div>
                    <div style={{ gridColumn: 'span 2', textAlign: 'center', color: '#ff4081', fontWeight: 'bold', fontSize: '1rem', marginTop: '8px' }}>
                      {metrics.command === 'BLINK' && 'Please BLINK your eyes'}
                      {metrics.command === 'SMILE' && 'Please SMILE'}
                      {metrics.command === 'TURN_LEFT' && 'Turn your head LEFT'}
                      {metrics.command === 'TURN_RIGHT' && 'Turn your head RIGHT'}
                      {!metrics.command && (
                        <span style={{ color: status.includes('Error') || status.includes('FAILED') ? '#ff1744' : '#ffd740' }}>
                          {status === 'Waiting...' ? 'Analyzing...' : status}
                        </span>
                      )}
                    </div>
                    <div style={{ gridColumn: 'span 2', marginTop: 8, fontSize: '0.8rem', color: '#ccc', display: 'flex', justifyContent: 'space-around' }}>
                      <span style={{ color: metrics.step > 0 || metrics.passed ? '#00e676' : '#555' }}>Blink {metrics.step > 0 || metrics.passed ? '✅' : '⬜'}</span>
                      <span style={{ color: metrics.step > 1 || metrics.passed ? '#00e676' : '#555' }}>Left {metrics.step > 1 || metrics.passed ? '✅' : '⬜'}</span>
                      <span style={{ color: metrics.step > 2 || metrics.passed ? '#00e676' : '#555' }}>Right {metrics.step > 2 || metrics.passed ? '✅' : '⬜'}</span>
                      <span style={{ color: metrics.step > 3 || metrics.passed ? '#00e676' : '#555' }}>Smile {metrics.step > 3 || metrics.passed ? '✅' : '⬜'}</span>
                    </div>
                    {metrics.passed && (
                      <div style={{ gridColumn: 'span 2', textAlign: 'center', fontSize: '1.2rem', color: '#00e676', fontWeight: 'bold', marginTop: 10, border: '2px solid #00e676', borderRadius: 8, padding: 5 }}>
                        ✅ LIVENESS APPROVED
                      </div>
                    )}
                  </Box>
                )}

                {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}
              </Box>
            </Box>
          </Box>
        </Box>
      </Container>

      {/* Success Overlay */}
      {liveImage && (
        <Box sx={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          bgcolor: 'rgba(0,0,0,0.92)', zIndex: 9999,
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          animation: 'fadeIn 0.6s cubic-bezier(0.22, 1, 0.36, 1)'
        }}>
          <Typography variant="h3" sx={{
            color: verificationResult === 'success' ? '#4ade80' : '#ff1744',
            mb: 6, fontWeight: '800', letterSpacing: '2px',
            textShadow: verificationResult === 'success' ? '0 0 20px rgba(74, 222, 128, 0.5)' : '0 0 20px rgba(255, 23, 68, 0.5)'
          }}>
            {verificationResult === 'success' ? 'MATCH CONFIRMED' : 'MATCH FAILED'}
          </Typography>
          <Box sx={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <Box sx={{ textAlign: 'center', animation: 'slideRight 0.8s ease-out' }}>
              <img src={previewSrc} alt="ID" style={{ width: 220, height: 290, objectFit: 'cover', borderRadius: 16, border: '4px solid rgba(255,255,255,0.3)' }} />
              <Typography sx={{ color: 'rgba(255,255,255,0.6)', mt: 2, fontWeight: 500 }}>ID Document</Typography>
            </Box>

            <Box sx={{ fontSize: '3rem', color: verificationResult === 'success' ? '#4ade80' : '#ff1744', animation: 'pulse 1.5s infinite' }}>
              {verificationResult === 'success' ? '⚡' : '❌'}
            </Box>

            <Box sx={{ textAlign: 'center', animation: 'slideLeft 0.8s ease-out' }}>
              <img src={liveImage} alt="Live" style={{
                width: 220, height: 290, objectFit: 'cover', borderRadius: 16,
                border: `4px solid ${verificationResult === 'success' ? '#4ade80' : '#ff1744'}`,
                boxShadow: verificationResult === 'success' ? '0 0 30px rgba(74, 222, 128, 0.4)' : '0 0 30px rgba(255, 23, 68, 0.4)'
              }} />
              <Typography sx={{ color: verificationResult === 'success' ? '#4ade80' : '#ff1744', mt: 2, fontWeight: 600 }}>Live Capture</Typography>
            </Box>
          </Box>
          <Button
            variant="contained"
            sx={{
              mt: 8,
              bgcolor: '#fff',
              color: '#000',
              px: 5,
              py: 1.5,
              fontSize: '1.1rem',
              borderRadius: '30px',
              fontWeight: 'bold',
              '&:hover': { bgcolor: '#f0fdf4', transform: 'scale(1.05)', transition: 'all 0.2s' }
            }}
            onClick={() => setLiveImage(null)}
          >
            {verificationResult === 'success' ? 'Continue' : 'Try Again'}
          </Button>
          <style>{`
            @keyframes fadeIn { from { opacity: 0; backdrop-filter: blur(0px); } to { opacity: 1; backdrop-filter: blur(10px); } }
            @keyframes slideRight { from { opacity: 0; transform: translateX(-50px); } to { opacity: 1; transform: translateX(0); } }
            @keyframes slideLeft { from { opacity: 0; transform: translateX(50px); } to { opacity: 1; transform: translateX(0); } }
            @keyframes pulse { 0% { opacity: 0.5; transform: scale(0.9); } 50% { opacity: 1; transform: scale(1.1); } 100% { opacity: 0.5; transform: scale(0.9); } }
          `}</style>
        </Box>
      )}

      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert
          onClose={() => setSnackbar({ ...snackbar, open: false })}
          severity="error"
          sx={{
            width: '100%',
            fontSize: '1.2rem',
            fontWeight: 'bold',
            bgcolor: '#ff1744',
            color: 'white'
          }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}