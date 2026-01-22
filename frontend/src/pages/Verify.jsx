import React, {useEffect, useState} from 'react'
import { Box, Button, Grid, Paper, Typography } from '@mui/material'
import DocumentUpload from '../components/DocumentUpload'
import WebcamCapture from '../components/WebcamCapture'
import StatusOverlay from '../components/StatusOverlay'
import api from '../services/api'

export default function Verify(){
  const [sessionId, setSessionId] = useState(null)
  const [status, setStatus] = useState({})
  const [preview, setPreview] = useState(null)
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState(null)

  async function start(){
    setStarting(true)
    setStartError(null)
    try {
      const res = await api.startSession()
      setSessionId(res.session_id)
    } catch (err) {
      setStartError(err?.message || 'Failed to start session')
    } finally {
      setStarting(false)
    }
  }

  useEffect(()=>{
    // Auto-start session on first load so the user doesn't get stuck
    if(!sessionId){
      start().catch(()=>{})
    }
  }, [sessionId])

  return (
    <Grid container spacing={2}>
      <Grid item xs={12} md={6}>
        <Paper sx={{p:2}}>
          <Typography variant="h6">1. Upload Document</Typography>
          <DocumentUpload sessionId={sessionId} onPreview={setPreview} />
        </Paper>
        <Paper sx={{p:2, mt:2}}>
          <Typography variant="h6">2. Webcam</Typography>
          <Box mt={1}>
            <Button variant="contained" onClick={start} disabled={!!sessionId || starting}>
              {sessionId ? 'Session Ready' : (starting ? 'Starting...' : 'Start Verification')}
            </Button>
          </Box>
          <Box mt={1}>
            {sessionId && <Typography variant="caption">Session: {sessionId}</Typography>}
            {startError && <Typography variant="caption" color="error">Error: {startError}</Typography>}
          </Box>
          <Box mt={2}>
            <WebcamCapture sessionId={sessionId} onStatus={setStatus} />
          </Box>
        </Paper>
      </Grid>
      <Grid item xs={12} md={6}>
        <Paper sx={{p:2}}>
          <Typography variant="h6">Preview / Status</Typography>
          {preview && <img src={preview} alt="id preview" style={{width:'100%'}} />}
          <Box mt={2}><StatusOverlay status={status} /></Box>
        </Paper>
      </Grid>
    </Grid>
  )
}
