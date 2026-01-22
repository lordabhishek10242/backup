import React from 'react'
import { Box, Typography, Paper } from '@mui/material'

export default function StatusOverlay({status}){
  if(!status || Object.keys(status).length===0) return <Typography>No status yet</Typography>
  const s = status.status || status.message || 'PROCESSING'
  const metrics = status.metrics || {}
  return (
    <Paper sx={{p:2}}>
      <Typography variant="h5">{s}</Typography>
      {status.trust !== undefined && <Typography>Trust: {Number(status.trust).toFixed(2)}</Typography>}
      <Box mt={1}>
        {Object.keys(metrics).slice(0,8).map(k=> (
          <Typography key={k} variant="body2">{k}: {String(metrics[k])}</Typography>
        ))}
      </Box>
      {status.message && <Box mt={1}><Typography color="text.secondary">{status.message}</Typography></Box>}
    </Paper>
  )
}
