import React, {useRef, useEffect, useState} from 'react'
import Webcam from 'react-webcam'
import { Box, Typography } from '@mui/material'

export default function MockWebcam(){
  const ref = useRef(null)
  const [pulse, setPulse] = useState(false)

  useEffect(()=>{
    const t = setTimeout(()=> setPulse(true), 500)
    return ()=> clearTimeout(t)
  },[])

  return (
    <Box sx={{position:'relative', width:'100%', height:360, display:'flex', alignItems:'center', justifyContent:'center'}}>
      <div className="webcam-frame">
        <Webcam audio={false} ref={ref} screenshotFormat="image/jpeg" videoConstraints={{width:640, height:480}} style={{width:'100%', height:'100%', objectFit:'cover', borderRadius:12}}/>
        <div className={`scan-overlay ${pulse ? 'pulse' : ''}`}>
          <div className="scan-line" />
          <div className="scan-particles" />
        </div>
        <div className="face-box" />
      </div>
      <Box sx={{position:'absolute', right:12, bottom:12}}>
        <Typography variant="caption" sx={{color:'#cfe6ff'}}>Status: <strong style={{color:'#7fffd4'}}>Waiting</strong></Typography>
      </Box>
    </Box>
  )
}
