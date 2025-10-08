// Status UI (optional – guard in case elements are missing)
const wsStatus = document.getElementById('wsStatus') || null;
const fpsEl = document.getElementById('fps') || null;
const debugImg = document.getElementById('debugImg') || null;

// Canvases
const canvas = document.getElementById('colorCanvas');
const skelCanvas = document.getElementById('skeletonCanvas');
const ctx = canvas.getContext('2d');
const skelCtx = skelCanvas.getContext('2d');

let srcW = 1920,
  srcH = 1080;
let frames = 0;

// ---------- sizing ----------
function fitCanvasToBox(cnv) {
  const rect = cnv.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(2, Math.round(rect.width * dpr));
  const h = Math.max(2, Math.round(rect.height * dpr));
  if (cnv.width !== w || cnv.height !== h) {
    cnv.width = w;
    cnv.height = h;
  }
}
function fitAll() {
  fitCanvasToBox(canvas);
  fitCanvasToBox(skelCanvas);
}

// ---------- color drawing ----------
let firstFrame = true;
function drawJPEGtoCanvas(base64, w, h) {
  srcW = w;
  srcH = h;
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    if (firstFrame) {
      fitAll();
      firstFrame = false;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, srcW, srcH, 0, 0, canvas.width, canvas.height);
  };
  img.onerror = (e) => console.error('Image decode error', e);
  const url = `data:image/jpeg;base64,${base64}`;
  //if (debugImg) debugImg.src = url; // optional: direct <img> preview
  img.src = url;

  frames++;
  if ((frames & 15) === 0 && fpsEl) fpsEl.textContent = `Frames: ${frames}`;
}

// ---------- skeleton helpers ----------
function clearSkeleton() {
  fitCanvasToBox(skelCanvas);
  skelCtx.clearRect(0, 0, skelCanvas.width, skelCanvas.height);
}

// Map color-space coords (0..srcW, 0..srcH) -> overlay canvas pixels
function mapColorToCanvas(x, y) {
  // If the feed is normalized (0..1), convert to pixel space first
  let px = x,
    py = y;
  if (px <= 2 && py <= 2) {
    // cheap heuristic: treat as normalized
    px = x * srcW;
    py = y * srcH;
  }
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const scaleX = (rect.width * dpr) / srcW;
  const scaleY = (rect.height * dpr) / srcH;
  return {x: px * scaleX, y: py * scaleY};
}

// Simple bone list for stick figure
const BONES = [
  ['SpineBase', 'SpineMid'],
  ['SpineMid', 'SpineShoulder'],
  ['SpineShoulder', 'Neck'],
  ['Neck', 'Head'],
  ['SpineShoulder', 'ShoulderLeft'],
  ['ShoulderLeft', 'ElbowLeft'],
  ['ElbowLeft', 'WristLeft'],
  ['WristLeft', 'HandLeft'],
  ['SpineShoulder', 'ShoulderRight'],
  ['ShoulderRight', 'ElbowRight'],
  ['ElbowRight', 'WristRight'],
  ['WristRight', 'HandRight'],
  ['SpineBase', 'HipLeft'],
  ['HipLeft', 'KneeLeft'],
  ['KneeLeft', 'AnkleLeft'],
  ['AnkleLeft', 'FootLeft'],
  ['SpineBase', 'HipRight'],
  ['HipRight', 'KneeRight'],
  ['KneeRight', 'AnkleRight'],
  ['AnkleRight', 'FootRight'],
];

function drawSkeleton(joints) {
  // joints: array of { name, colorX, colorY, trackingState }
  const byName = {};
  (joints || []).forEach((j) => {
    if (j && j.name) byName[j.name] = j;
  });

  fitCanvasToBox(skelCanvas);

  const dpr = window.devicePixelRatio || 1;
  skelCtx.lineWidth = 3 * dpr;
  skelCtx.strokeStyle = '#00FFAA';
  skelCtx.fillStyle = '#00FFAA';

  // Bones (lines)
  BONES.forEach(([a, b]) => {
    const ja = byName[a],
      jb = byName[b];
    if (!ja || !jb) return;
    if (ja.trackingState === 0 || jb.trackingState === 0) return; // notTracked
    if (typeof ja.colorX !== 'number' || typeof jb.colorX !== 'number') return;
    const p1 = mapColorToCanvas(ja.colorX, ja.colorY);
    const p2 = mapColorToCanvas(jb.colorX, jb.colorY);
    skelCtx.beginPath();
    skelCtx.moveTo(p1.x, p1.y);
    skelCtx.lineTo(p2.x, p2.y);
    skelCtx.stroke();
  });

  // Joints (dots)
  (joints || []).forEach((j) => {
    if (!j || j.trackingState === 0 || typeof j.colorX !== 'number') return;
    const p = mapColorToCanvas(j.colorX, j.colorY);
    skelCtx.beginPath();
    skelCtx.arc(p.x, p.y, 5 * dpr, 0, Math.PI * 2);
    skelCtx.fill();
  });
}

// ---------- WebSocket ----------
(function connect() {
  const url =
    (location.protocol === 'https:' ? 'wss' : 'ws') + '://' + location.host;
  console.log('WS connecting to', url);
  const ws = new WebSocket(url);

  ws.onopen = () => {
    if (wsStatus) wsStatus.textContent = 'WS: open';
  };
  ws.onclose = () => {
    if (wsStatus) wsStatus.textContent = 'WS: closed (reconnecting…)';
    setTimeout(connect, 1000);
  };
  ws.onerror = (e) => {
    if (wsStatus) wsStatus.textContent = 'WS: error';
    console.error('WS error', e);
  };
  ws.onmessage = async (e) => {
    try {
      const text = typeof e.data === 'string' ? e.data : await e.data.text();
      const msg = JSON.parse(text);

      // 🔎 Always log the message type (throttle color logs)
      if (msg.type !== 'color') {
        console.log('WS message type:', msg.type, msg);
      } else if (frames % 60 === 0) {
        console.log('WS message type: color');
      }

      if (msg.type === 'color' && msg.data) {
        drawJPEGtoCanvas(msg.data, msg.w || 1920, msg.h || 1080);
      } else if (msg.type === 'body') {
        const total = (msg.bodies || []).length;
        const tracked = (msg.bodies || []).filter((b) => b && b.tracked);
        console.log('Body msg -> total:', total, 'tracked:', tracked.length);

        // Show a sample joint so we can see fields like colorX/colorY
        if (tracked.length && tracked[0].joints && tracked[0].joints.length) {
          console.log('Sample joint:', tracked[0].joints[0]);
        }

        clearSkeleton();
        tracked.forEach((b) => drawSkeleton(b.joints || []));
      }
    } catch (err) {
      console.error('Bad WS message', err, e.data);
    }
  };
})();

window.addEventListener('resize', fitAll);
fitAll();
