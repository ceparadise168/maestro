/**
 * camera.js — 鏡頭 + 手部偵測(MediaPipe Hand Landmarker)。影像只在這台裝置上處理。
 */
export class CamError extends Error {}

const FRIENDLY = {
  NotAllowedError: '鏡頭權限沒有打開。請在網址列旁的圖示允許使用鏡頭，再試一次。',
  NotFoundError: '這台裝置找不到鏡頭。可以改用手機打開，或先用鍵盤、觸控練習。',
  NotReadableError: '鏡頭正被其他程式使用（例如視訊會議）。請先關掉它，再試一次。',
};

const make = async (delegate) => {
  const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
  const files = await FilesetResolver.forVisionTasks('/mediapipe');
  return HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: '/models/hand_landmarker.task', delegate },
    runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
};

/** 模型載一次就留著，換課不用重載。 */
const engine = { lm: null, delegate: null, tuned: false };
let loading = null;
function loadLandmarker() {
  if (!loading) {
    loading = (async () => {
      try { engine.lm = await make('GPU'); engine.delegate = 'GPU'; } catch { engine.lm = await make('CPU'); engine.delegate = 'CPU'; engine.tuned = true; }
    })();
    loading.catch(() => { loading = null; });
  }
  return loading;
}

const SLOW_MS = 55;

/** 沒有真正顯示卡加速的電腦，走 GPU 反而慢好幾倍。量幾幀，太慢就換 CPU。 */
function createTuner() {
  let n = 0;
  let sum = 0;
  let switching = false;
  return (ms) => {
    n++;
    if (n <= 3) return null; // 前幾幀在暖機
    sum += ms;
    if (n < 10) return null;
    const mean = sum / (n - 3);
    n = 3; sum = 0;
    if (!engine.tuned && !switching && engine.delegate === 'GPU' && mean > SLOW_MS) {
      switching = true;
      make('CPU').then((cpu) => { engine.lm.close(); engine.lm = cpu; engine.delegate = 'CPU'; }).catch(() => {}).finally(() => { engine.tuned = true; });
      return null;
    }
    return mean;
  };
}

export function createCamera(onFrame) {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  let stream = null;
  let running = false;
  let lastTs = 0;
  let deviceId = null;
  let session = 0; // 開啟途中若被關掉，用它認出過期的那一次

  async function open(mine) {
    if (!navigator.mediaDevices?.getUserMedia) throw new CamError('這個瀏覽器不支援鏡頭。LINE、FB 裡的瀏覽器常常不行，請改用 Safari 或 Chrome 開啟。');
    let got;
    try {
      got = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 }, ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }) },
      });
    } catch (e) {
      throw new CamError(FRIENDLY[e.name] || `鏡頭打不開（${e.name}）。請重新整理再試一次。`);
    }
    // 等權限的時候使用者可能已經離開，鏡頭要立刻關掉
    if (mine !== session) { got.getTracks().forEach((t) => t.stop()); return; }
    stream = got;
    video.srcObject = stream;
    await video.play();
  }

  async function start() {
    if (running) return;
    const mine = ++session;
    await open(mine);
    if (mine !== session) return;
    try { await loadLandmarker(); } catch { stop(); throw new CamError('手部辨識模型載入失敗，可能是網路不穩。請再試一次。'); }
    if (mine !== session) return;
    running = true;
    const tune = createTuner();
    let cost = 0;
    const tick = (now, meta) => {
      if (!running) return;
      schedule();
      if (video.readyState < 2) return;
      const ts = Math.max(lastTs + 1, now);
      lastTs = ts;
      const before = performance.now();
      const res = engine.lm.detectForVideo(video, ts);
      cost = tune(performance.now() - before) ?? cost;
      onFrame({ t: meta?.captureTime ?? now, video, width: video.videoWidth, height: video.videoHeight, hands: res.landmarks, worlds: res.worldLandmarks, labels: res.handedness.map(([c]) => (c && c.score > 0.8 ? c.categoryName[0] : null)), slow: cost > 110 });
    };
    let lastMedia = -1;
    function schedule() {
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(tick);
      else requestAnimationFrame((now) => { if (video.currentTime === lastMedia) { if (running) schedule(); return; } lastMedia = video.currentTime; tick(now); });
    }
    schedule();
  }

  function stop() {
    session++;
    running = false;
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
  }

  return {
    video,
    start,
    stop,
    get running() { return running; },
    async cameras() { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'); },
    /** 換下一顆鏡頭。 */
    async next() {
      const list = await this.cameras();
      if (list.length < 2) return false;
      const cur = stream?.getVideoTracks()[0]?.getSettings().deviceId;
      deviceId = list[(list.findIndex((d) => d.deviceId === cur) + 1) % list.length].deviceId;
      stream?.getTracks().forEach((t) => t.stop());
      await open(session);
      return true;
    },
  };
}
