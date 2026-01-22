import axios from 'axios'

const API = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api' })

export default {
  startSession: async ()=>{
    const r = await API.post('/start-session')
    return r.data
  },
  uploadDocument: async (file, sessionId)=>{
    const form = new FormData()
    form.append('file', file)
    form.append('session_id', sessionId)
    const r = await API.post('/upload-document', form, { headers: {'Content-Type':'multipart/form-data'} })
    return r.data
  },
  processFrame: async (formData)=>{
    const r = await API.post('/process-frame', formData, { headers: {'Content-Type':'multipart/form-data'} })
    return r.data
  }
}
