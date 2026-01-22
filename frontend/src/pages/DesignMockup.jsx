import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { Box, IconButton, Typography, Container, Button, Alert, CircularProgress } from '@mui/material';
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

  // Backend base (use '/api' if vite proxy set)
  const API_BASE = 'http://localhost:8000';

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
      setError('Upload failed. Check console.');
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

        // Capture and send frame every 1s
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
                    if (res.data.status === 'COMPLETE') {
                      clearInterval(captureIntervalRef.current);
                      alert('Verification Complete! Face matched.');
                      setIsVerifying(false);
                    } else if (res.data.status === 'PAUSED') {
                      setStatus(`${res.data.message} (${res.data.reason})`);
                    }
                  })
                  .catch((err) => {
                    console.error('Frame error:', err);
                    setStatus('Frame processing failed');
                  });
              }
            });
          }
        }, 1000);  // Adjust for performance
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
                {previewSrc ? (
                  <img
                    src={`${API_BASE}/uploads/${previewSrc.split('/').pop()}`}
                    alt="ID Preview"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 8 }}
                  />
                ) : (
                  <MockWebcam />  // Fallback; replace with <video ref={videoRef} /> for live
                )}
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
                <Typography variant="body2" sx={{ color: '#9fb4d6' }}>
                  <strong>Status:</strong> {status}
                </Typography>
                {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}
              </Box>
            </Box>
          </Box>
        </Box>
      </Container>
    </Box>
  );
}