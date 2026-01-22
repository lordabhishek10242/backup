import React, { useState } from 'react'
import { Box } from '@mui/material'

export default function UploadArea({ onUpload, disabled }) {
  const [active, setActive] = useState(false)
  const inputRef = React.useRef(null)

  function handleFile(e) {
    const file = e.target.files[0]
    if (file && onUpload) onUpload(file)
  }

  function onDragOver(e) { e.preventDefault(); setActive(true) }
  function onDragLeave(e) { e.preventDefault(); setActive(false) }
  function onDrop(e) {
    e.preventDefault(); setActive(false)
    const file = e.dataTransfer.files[0]
    if (file && onUpload) onUpload(file)
  }

  return (
    <Box>
      <div
        className={`upload-area ${active ? 'active' : ''}`}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onClick={() => !disabled && inputRef.current.click()}
        style={{ cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.6 : 1 }}
      >
        <input
          type="file"
          hidden
          ref={inputRef}
          accept="image/*"
          onChange={handleFile}
        />
        <div className="upload-graphic">⬆</div>
        <div className="upload-text">{disabled ? 'Uploading...' : 'Drop ID photo here or click to browse'}</div>
        <button className="upload-btn" disabled={disabled}>{disabled ? 'Please wait...' : 'Select Document'}</button>
      </div>
    </Box>
  )
}
