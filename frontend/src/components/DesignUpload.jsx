import React, {useState} from 'react'
import { Box } from '@mui/material'

export default function UploadArea(){
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)

  function startUpload(){
    setUploading(true); setProgress(0)
    const timer = setInterval(()=>{
      setProgress(p=>{
        if(p>=100){ clearInterval(timer); setUploading(false); return 100 }
        return p+7
      })
    },120)
  }

  return (
    <Box>
      <div className="upload-area">
        <div className="upload-graphic">⬆</div>
        <div className="upload-text">Drop ID photo here or click to browse</div>
        <button className="upload-btn" onClick={startUpload}>{uploading ? 'Uploading...' : 'Upload Document'}</button>
        {uploading && <div className="progress-orbit" style={{'--p': `${progress}%`}}><div className="orbit-particle" /></div>}
      </div>
    </Box>
  )
}
