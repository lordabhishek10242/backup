import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Box, Typography, Button, LinearProgress } from '@mui/material';
import { useLocation, useNavigate } from 'react-router-dom';

const AnalysisPage = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const { idImage, liveImage, result, similarity, sessionId } = location.state || {};

    const [stage, setStage] = useState(0); // 0: loading, 1: scanning, 2: comparing, 3: result
    const [progress, setProgress] = useState(0);
    const [scanLine, setScanLine] = useState(0);

    useEffect(() => {
        if (!idImage || !liveImage) {
            navigate('/');
            return;
        }

        // Stage 0: Initial loading
        const timer1 = setTimeout(() => setStage(1), 500);

        // Stage 1: Scanning animation
        const timer2 = setTimeout(() => setStage(2), 2500);

        // Stage 2: Comparing
        const timer3 = setTimeout(() => setStage(3), 4500);

        return () => {
            clearTimeout(timer1);
            clearTimeout(timer2);
            clearTimeout(timer3);
        };
    }, [idImage, liveImage, navigate]);

    // Progress bar animation
    useEffect(() => {
        if (stage < 3) {
            const interval = setInterval(() => {
                setProgress(prev => Math.min(prev + 2, stage === 2 ? 100 : 60));
            }, 50);
            return () => clearInterval(interval);
        } else {
            setProgress(100);
        }
    }, [stage]);

    // Scan line animation
    useEffect(() => {
        if (stage === 1) {
            const interval = setInterval(() => {
                setScanLine(prev => (prev >= 100 ? 0 : prev + 2));
            }, 30);
            return () => clearInterval(interval);
        }
    }, [stage]);

    const isSuccess = result === 'success';

    const getStageText = () => {
        switch (stage) {
            case 0: return 'Initializing Analysis...';
            case 1: return 'Scanning Facial Features...';
            case 2: return 'Comparing Biometric Data...';
            case 3: return isSuccess ? 'IDENTITY VERIFIED' : 'VERIFICATION FAILED';
            default: return '';
        }
    };

    return (
        <Box sx={{
            minHeight: '100vh',
            background: 'linear-gradient(135deg, #0f0c29 0%, #302b63 50%, #24243e 100%)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 4,
            position: 'relative',
            overflow: 'hidden'
        }}>
            {/* Background Effects */}
            <Box sx={{
                position: 'absolute',
                top: 0, left: 0, right: 0, bottom: 0,
                background: 'radial-gradient(circle at 50% 50%, rgba(99, 102, 241, 0.1) 0%, transparent 50%)',
                pointerEvents: 'none'
            }} />

            {/* Title */}
            <Typography variant="h4" sx={{
                color: '#fff',
                mb: 6,
                fontWeight: 700,
                letterSpacing: '3px',
                textShadow: '0 0 30px rgba(99, 102, 241, 0.5)'
            }}>
                BIOMETRIC ANALYSIS
            </Typography>

            {/* Main Comparison Area */}
            <Box sx={{
                display: 'flex',
                gap: 6,
                alignItems: 'center',
                mb: 6
            }}>
                {/* ID Photo */}
                <Box sx={{ textAlign: 'center', position: 'relative' }}>
                    <Box sx={{
                        width: 240,
                        height: 320,
                        borderRadius: 3,
                        overflow: 'hidden',
                        border: stage === 3
                            ? `4px solid ${isSuccess ? '#4ade80' : '#ff1744'}`
                            : '4px solid rgba(99, 102, 241, 0.5)',
                        boxShadow: stage === 3
                            ? `0 0 40px ${isSuccess ? 'rgba(74, 222, 128, 0.4)' : 'rgba(255, 23, 68, 0.4)'}`
                            : '0 0 30px rgba(99, 102, 241, 0.3)',
                        transition: 'all 0.5s ease',
                        position: 'relative'
                    }}>
                        <img
                            src={idImage}
                            alt="ID Document"
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                        {/* Scan Line Effect */}
                        {stage === 1 && (
                            <Box sx={{
                                position: 'absolute',
                                left: 0,
                                right: 0,
                                height: 3,
                                background: 'linear-gradient(90deg, transparent, #6366f1, transparent)',
                                top: `${scanLine}%`,
                                boxShadow: '0 0 20px #6366f1'
                            }} />
                        )}
                    </Box>
                    <Typography sx={{ color: 'rgba(255,255,255,0.7)', mt: 2, fontWeight: 500 }}>
                        ID Document
                    </Typography>
                </Box>

                {/* Center Analysis Icon */}
                <Box sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 2
                }}>
                    <Box sx={{
                        width: 80,
                        height: 80,
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: stage === 3
                            ? (isSuccess ? 'linear-gradient(135deg, #4ade80, #22c55e)' : 'linear-gradient(135deg, #ff1744, #d50000)')
                            : 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                        boxShadow: stage === 3
                            ? `0 0 40px ${isSuccess ? 'rgba(74, 222, 128, 0.6)' : 'rgba(255, 23, 68, 0.6)'}`
                            : '0 0 30px rgba(99, 102, 241, 0.5)',
                        animation: stage < 3 ? 'pulse 1.5s infinite' : 'none',
                        transition: 'all 0.5s ease'
                    }}>
                        <Typography sx={{ fontSize: '2.5rem' }}>
                            {stage === 3 ? (isSuccess ? '✓' : '✗') : '⚡'}
                        </Typography>
                    </Box>

                    {/* Connection Lines */}
                    <Box sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1
                    }}>
                        <Box sx={{
                            width: 60,
                            height: 3,
                            background: stage >= 2
                                ? `linear-gradient(90deg, ${isSuccess && stage === 3 ? '#4ade80' : '#6366f1'}, transparent)`
                                : 'rgba(255,255,255,0.2)',
                            transition: 'all 0.5s'
                        }} />
                        <Box sx={{
                            width: 60,
                            height: 3,
                            background: stage >= 2
                                ? `linear-gradient(90deg, transparent, ${isSuccess && stage === 3 ? '#4ade80' : '#6366f1'})`
                                : 'rgba(255,255,255,0.2)',
                            transition: 'all 0.5s'
                        }} />
                    </Box>
                </Box>

                {/* Live Photo */}
                <Box sx={{ textAlign: 'center', position: 'relative' }}>
                    <Box sx={{
                        width: 240,
                        height: 320,
                        borderRadius: 3,
                        overflow: 'hidden',
                        border: stage === 3
                            ? `4px solid ${isSuccess ? '#4ade80' : '#ff1744'}`
                            : '4px solid rgba(99, 102, 241, 0.5)',
                        boxShadow: stage === 3
                            ? `0 0 40px ${isSuccess ? 'rgba(74, 222, 128, 0.4)' : 'rgba(255, 23, 68, 0.4)'}`
                            : '0 0 30px rgba(99, 102, 241, 0.3)',
                        transition: 'all 0.5s ease',
                        position: 'relative'
                    }}>
                        <img
                            src={liveImage}
                            alt="Live Capture"
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                        {/* Scan Line Effect */}
                        {stage === 1 && (
                            <Box sx={{
                                position: 'absolute',
                                left: 0,
                                right: 0,
                                height: 3,
                                background: 'linear-gradient(90deg, transparent, #6366f1, transparent)',
                                top: `${scanLine}%`,
                                boxShadow: '0 0 20px #6366f1'
                            }} />
                        )}
                    </Box>
                    <Typography sx={{ color: 'rgba(255,255,255,0.7)', mt: 2, fontWeight: 500 }}>
                        Live Capture
                    </Typography>
                </Box>
            </Box>

            {/* Status Text */}
            <Typography variant="h5" sx={{
                color: stage === 3 ? (isSuccess ? '#4ade80' : '#ff1744') : '#fff',
                fontWeight: 700,
                letterSpacing: '2px',
                mb: 3,
                textShadow: stage === 3
                    ? `0 0 20px ${isSuccess ? 'rgba(74, 222, 128, 0.5)' : 'rgba(255, 23, 68, 0.5)'}`
                    : 'none',
                transition: 'all 0.5s'
            }}>
                {getStageText()}
            </Typography>

            {/* Progress Bar */}
            {stage < 3 && (
                <Box sx={{ width: 400, mb: 4 }}>
                    <LinearProgress
                        variant="determinate"
                        value={progress}
                        sx={{
                            height: 8,
                            borderRadius: 4,
                            backgroundColor: 'rgba(255,255,255,0.1)',
                            '& .MuiLinearProgress-bar': {
                                background: 'linear-gradient(90deg, #6366f1, #8b5cf6)',
                                borderRadius: 4
                            }
                        }}
                    />
                </Box>
            )}

            {/* Similarity Score (shown on result) */}
            {stage === 3 && similarity !== undefined && (
                <Box sx={{
                    display: 'flex',
                    gap: 4,
                    mb: 4,
                    p: 3,
                    borderRadius: 3,
                    background: 'rgba(255,255,255,0.05)',
                    backdropFilter: 'blur(10px)'
                }}>
                    <Box sx={{ textAlign: 'center' }}>
                        <Typography sx={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.9rem' }}>
                            Similarity Score
                        </Typography>
                        <Typography sx={{
                            color: isSuccess ? '#4ade80' : '#ff1744',
                            fontSize: '2rem',
                            fontWeight: 700
                        }}>
                            {(similarity * 100).toFixed(1)}%
                        </Typography>
                    </Box>
                    <Box sx={{ textAlign: 'center' }}>
                        <Typography sx={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.9rem' }}>
                            Confidence Level
                        </Typography>
                        <Typography sx={{
                            color: '#6366f1',
                            fontSize: '2rem',
                            fontWeight: 700
                        }}>
                            {isSuccess ? 'HIGH' : 'LOW'}
                        </Typography>
                    </Box>
                </Box>
            )}

            {/* Action Button */}
            {stage === 3 && (
                <Button
                    variant="contained"
                    onClick={async () => {
                        // Cleanup uploaded images before navigating
                        if (sessionId) {
                            try {
                                const formData = new FormData();
                                formData.append('session_id', sessionId);
                                await axios.post('/api/cleanup-session', formData);
                            } catch (err) {
                                console.error('Cleanup failed:', err);
                            }
                        }
                        navigate('/');
                    }}
                    sx={{
                        px: 6,
                        py: 1.5,
                        fontSize: '1.1rem',
                        fontWeight: 700,
                        borderRadius: '30px',
                        background: isSuccess
                            ? 'linear-gradient(135deg, #4ade80, #22c55e)'
                            : 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                        boxShadow: isSuccess
                            ? '0 10px 40px rgba(74, 222, 128, 0.3)'
                            : '0 10px 40px rgba(99, 102, 241, 0.3)',
                        '&:hover': {
                            transform: 'scale(1.05)',
                            transition: 'transform 0.2s'
                        }
                    }}
                >
                    {isSuccess ? 'Continue to Dashboard' : 'Try Again'}
                </Button>
            )}

            {/* CSS Animations */}
            <style>{`
        @keyframes pulse {
          0% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.1); opacity: 0.8; }
          100% { transform: scale(1); opacity: 1; }
        }
      `}</style>
        </Box>
    );
};

export default AnalysisPage;
