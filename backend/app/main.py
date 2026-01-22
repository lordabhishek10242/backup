from fastapi import FastAPI, UploadFile, File, Form
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
import os, time
from .services import session as session_svc
from .services import alignment, quality, liveness, verification
from .config import UPLOAD_FOLDER, SESSION_TIMEOUT, MIN_BUFFER, TRUST_THRESHOLD, MATCH_THRESHOLD, SWAP_THRESHOLD
from .utils.io import imdecode_bytes
import cv2

app = FastAPI(title='Face Verification API')

# Serve uploaded files for development
UPLOAD_DIR = UPLOAD_FOLDER
if not UPLOAD_DIR:
    UPLOAD_DIR = '.'
app.mount('/uploads', StaticFiles(directory=UPLOAD_DIR), name='uploads')

# Allow CORS from local frontend during development
app.add_middleware(
    CORSMiddleware,
    # Allow common local dev ports
    allow_origins=["http://localhost:3000", "http://localhost:3002"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/", include_in_schema=False)
def root():
    return {"status": "ok", "message": "Face Verification API", "docs": "http://localhost:8000/docs"}


@app.get('/health')
def health():
    return {'status': 'ok', 'time': time.time()}

@app.get('/api/health')
def api_health():
    return health()

@app.post('/start-session')
def start_session():
    sess = session_svc.create_session()
    return {'status':'OK', 'session_id': sess['session_id']}

@app.post('/api/start-session')
def api_start_session():
    return start_session()


@app.post('/upload-document')
async def upload_document(file: UploadFile = File(...), session_id: str = Form(...)):
    sess = session_svc.get_session(session_id)
    if not sess:
        return JSONResponse({'status':'FAILED','message':'Invalid session'}, status_code=400)
    data = await file.read()
    os.makedirs(UPLOAD_FOLDER, exist_ok=True)
    doc_path = os.path.join(UPLOAD_FOLDER, f"{session_id}_doc.jpg")
    with open(doc_path, 'wb') as f:
        f.write(data)
    # extract face
    out_path = os.path.join(UPLOAD_FOLDER, f"{session_id}_id_face.jpg")
    res = alignment.extract_face_from_id(doc_path, out_path)
    if res is None:
        return {'status':'FAILED','message':'No face detected'}
    # compute id embedding (dummy)
    img = imdecode_bytes(data)
    id_face = cv2.imread(out_path)
    emb = verification.infer_embedding(id_face)
    session_svc.set_session(session_id, {'id_embedding': emb, 'doc_face_path': out_path})
    return {'status':'DOCUMENT_READY','message':'ID face extracted', 'preview': out_path}

@app.post('/api/upload-document')
async def api_upload_document(file: UploadFile = File(...), session_id: str = Form(...)):
    return await upload_document(file, session_id)


@app.post('/process-frame')
async def process_frame(frame: UploadFile = File(...), session_id: str = Form(...)):
    sess = session_svc.get_session(session_id)
    if not sess:
        return JSONResponse({'status':'FAILED','message':'Invalid session'}, status_code=400)
    # expiry
    if time.time() - sess['start_ts'] > SESSION_TIMEOUT:
        return {'status':'EXPIRED','message':'Session expired'}
    data = await frame.read()
    img = imdecode_bytes(data)
    if img is None:
        return JSONResponse({'status':'FAILED','message':'Invalid frame'}, status_code=400)
    # quality gate
    ok, qres = quality.pre_check_quality(img)
    if not ok:
        # pause but keep liveness buffers
        session_svc.set_session(session_id, {'paused': True})
        return {'status':'PAUSED','message': qres.get('message','Quality issue'), 'reason': qres.get('reason'), 'metrics': qres.get('metrics',{})}
    else:
        if sess.get('paused'):
            session_svc.set_session(session_id, {'paused': False})
    # ensure liveness instance
    if not sess.get('liveness_instance'):
        lv = liveness.UltimateLiveness10()
        session_svc.set_session(session_id, {'liveness_instance': lv})
        sess = session_svc.get_session(session_id)
    lv = sess.get('liveness_instance')
    # if not liveness passed, call verify
    if not sess.get('liveness_passed'):
        result = lv.verify(img)
        status = result.get('status')
        trust = result.get('trust', 0.0)
        metrics = result.get('metrics', {})
        if status == 'LIVE HUMAN' and trust >= TRUST_THRESHOLD:
            # lock live embedding
            emb = verification.infer_embedding(img)
            session_svc.set_session(session_id, {'liveness_passed': True, 'locked_live_embedding': emb})
            return {'status':'PROCESSING','message':'Liveness passed, checking identity...','metrics': metrics, 'trust': trust}
        else:
            return {'status':'PROCESSING','message':'Checking liveness...','metrics': metrics, 'trust': trust}
    # After liveness passed
    if sess.get('liveness_passed'):
        # compute live embedding
        live_emb = verification.infer_embedding(img)
        locked = sess.get('locked_live_embedding')
        # swap check
        if verification.cosine_sim(live_emb, locked) < SWAP_THRESHOLD:
            # reset and pause
            session_svc.set_session(session_id, {'liveness_passed': False})
            return {'status':'PAUSED','message':'Keep the same face','metrics':{}}
        # compare with ID embedding
        id_emb = sess.get('id_embedding')
        if id_emb is None:
            return {'status':'FAILED','message':'ID not provided'}
        sim = verification.cosine_sim(live_emb, id_emb)
        if sim > MATCH_THRESHOLD:
            return {'status':'COMPLETE','message':'Verified!','metrics':{'similarity': sim}}
        else:
            sess['attempts'] = sess.get('attempts',0) + 1
            session_svc.set_session(session_id, {'attempts': sess['attempts']})
            if sess['attempts'] >= 2:
                return {'status':'FAILED','message':'Face mismatch','attempts': sess['attempts']}
            return {'status':'PROCESSING','message':'Face not matching, try again','metrics':{'similarity': sim}, 'attempts': sess['attempts']}

@app.post('/api/process-frame')
async def api_process_frame(frame: UploadFile = File(...), session_id: str = Form(...)):
    return await process_frame(frame, session_id)
@app.get('/status/{session_id}')
def get_status(session_id: str):
    sess = session_svc.get_session(session_id)
    return {'status': sess.get('status', 'Unknown') if sess else 'Expired'}