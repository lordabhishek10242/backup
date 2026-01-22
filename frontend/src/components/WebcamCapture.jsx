import React, {useRef, useEffect, useState} from 'react'
import Webcam from 'react-webcam'
import api from '../services/api'
import { Box, Typography } from '@mui/material'

export default function WebcamCapture({sessionId, onStatus}){
  const webcamRef = useRef(null)
  const [running, setRunning] = useState(false)

  useEffect(()=>{
    let timer = null
    if(sessionId){
      setRunning(true)
      timer = setInterval(async ()=>{
        if(!webcamRef.current) return
        const img = webcamRef.current.getScreenshot()
        if(!img) return
        // convert base64 to blob
        const res = await fetch(img)
        const blob = await res.blob()
        const form = new FormData()
        form.append('frame', blob, 'frame.jpg')
        form.append('session_id', sessionId)
        const resp = await api.processFrame(form)
        onStatus(resp)
      }, 300)
    }
    return ()=>{ if(timer) clearInterval(timer); setRunning(false) }
  }, [sessionId])

  return (
    <Box>
      <Webcam audio={false} ref={webcamRef} screenshotFormat="image/jpeg" width={480} videoConstraints={{width:640, height:480}} />
      <Box mt={1}><Typography variant="caption">Webcam capture running: {running ? 'Yes' : 'No'}</Typography></Box>
    </Box>
  )
}
