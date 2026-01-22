import React, {useState} from 'react'
import { Button, Box } from '@mui/material'
import api from '../services/api'

export default function DocumentUpload({sessionId, onPreview}){
  const [file, setFile] = useState(null)

  async function upload(){
    if(!file || !sessionId) return
    const res = await api.uploadDocument(file, sessionId)
    if(res.status === 'DOCUMENT_READY'){
      const previewUrl = `/uploads/${res.preview.split('uploads\\')?.pop() || ''}`
      onPreview(previewUrl)
    } else {
      alert(res.message || 'Upload failed')
    }
  }

  return (
    <Box>
      <input type="file" accept="image/*" onChange={e=>setFile(e.target.files[0])} />
      <Box mt={1}>
        <Button variant="contained" onClick={upload} disabled={!file || !sessionId}>Upload Document</Button>
      </Box>
    </Box>
  )
}
