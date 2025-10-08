// Runs in Electron renderer with nodeIntegration=true
import Kinect2 from 'kinect2';
const kinect = new Kinect2();

const colorCanvas = document.getElementById('colorCanvas');
const skelCanvas = document.getElementById('skeletonCanvas');
const colorCtx = colorCanvas.getContext('2d');
const skelCtx = skelCanvas.getContext('2d');

const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const statusEl = document.getElementById('status');
const errEl = document.getElementById('error');

const COLOR_W = 1920,
  COLOR_H = 1080;

let running = false;
let usingMulti = false;

function fitCanvasToBox(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(2, Math.round(rect.width * dpr));
  const h = Math.max(2, Math.round(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}
function clearSkeleton() {
  fitCanvasToBox(skelCanvas);
  skelCtx.clearRect(0, 0, skelCanvas.width, skelCanvas.height);
}
function mapColorToCanvas(x, y) {
  const rect = colorCanvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const scaleX = (rect.width * dpr) / COLOR_W;
  const scaleY = (rect.height * dpr) / COLOR_H;
  return {x: x * scaleX, y: y * scaleY};
}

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

function drawSkeleton(jointsByName) {
  fitCanvasToBox(skelCanvas);
  skelCtx.lineWidth = 3 * (window.devicePixelRatio || 1);
  skelCtx.strokeStyle = '#00FFAA';
  skelCtx.fillStyle = '#00FFAA';

  // bones
  BONES.forEach(([a, b]) => {
    const ja = jointsByName[a],
      jb = jointsByName[b];
    if (!ja || !jb) return;
    if (ja.trackingState === 0 || jb.trackingState === 0) return;
    if (typeof ja.colorX !== 'number' || typeof jb.colorX !== 'number') return;
    const p1 = mapColorToCanvas(ja.colorX, ja.colorY);
    const p2 = mapColorToCanvas(jb.colorX, jb.colorY);
    skelCtx.beginPath();
    skelCtx.moveTo(p1.x, p1.y);
    skelCtx.lineTo(p2.x, p2.y);
    skelCtx.stroke();
  });

  // joints
  Object.values(jointsByName).forEach((j) => {
    if (!j || j.trackingState === 0) return;
    if (typeof j.colorX !== 'number') return;
    const p = mapColorToCanvas(j.colorX, j.colorY);
    skelCtx.beginPath();
    skelCtx.arc(p.x, p.y, 5 * (window.devicePixelRatio || 1), 0, Math.PI * 2);
    skelCtx.fill();
  });
}

function renderColorBGRAtoCanvas(bgra) {
  // Convert BGRA → ImageData directly (fastest path without JPEG)
  fitCanvasToBox(colorCanvas);
  const {width, height} = colorCanvas;
  // Scale draw: create an ImageData at native size then drawImage to canvas
  // (To keep things simple, we draw at display size; minor resample blur is fine.)
  const imgData = colorCtx.createImageData(COLOR_W, COLOR_H);
  const dst = imgData.data;
  for (let i = 0, j = 0; i < bgra.length; i += 4, j += 4) {
    const b = bgra[i],
      g = bgra[i + 1],
      r = bgra[i + 2];
    dst[j] = r;
    dst[j + 1] = g;
    dst[j + 2] = b;
    dst[j + 3] = 255;
  }
  // Put native, then scale to canvas
  // Draw to an offscreen canvas to scale efficiently
  const off = document.createElement('canvas');
  off.width = COLOR_W;
  off.height = COLOR_H;
  const offCtx = off.getContext('2d');
  offCtx.putImageData(imgData, 0, 0);
  colorCtx.clearRect(0, 0, width, height);
  colorCtx.drawImage(off, 0, 0, width, height);
}

function start() {
  errEl.textContent = '';
  if (running) return;

  if (!kinect.open()) {
    errEl.textContent =
      'Could not open Kinect. Make sure it’s powered and no other app is using it.';
    return;
  }

  // Multi-source tends to be more reliable for color+body in many builds
  usingMulti = true;
  kinect.openMultiSourceReader({
    frameTypes: Kinect2.FrameType.color | Kinect2.FrameType.body,
  });

  kinect.on('multiSourceFrame', (frame) => {
    if (frame.color && frame.color.buffer) {
      renderColorBGRAtoCanvas(frame.color.buffer);
    }
    clearSkeleton();
    if (frame.body && frame.body.bodies) {
      frame.body.bodies.forEach((body) => {
        if (!body.tracked) return;
        // Build name->joint map; node-kinect2 usually includes colorX/colorY already
        const byName = {};
        (body.joints || []).forEach((j) => {
          // j.name or j.jointType may exist; many builds include .jointType as a string
          // If you see numeric jointType, you can map it here (not needed on common builds).
          byName[j.jointType || j.name] = j;
        });
        drawSkeleton(byName);
      });
    }
  });

  running = true;
  statusEl.textContent = 'Running';
  startBtn.disabled = true;
  stopBtn.disabled = false;
}

async function stop() {
  if (!running) return;
  try {
    if (usingMulti) await kinect.closeMultiSourceReader();
  } catch {
    // intentionally ignored
  }
  try {
    kinect.close();
  } catch {
    // intentionally ignored
  }
  running = false;
  statusEl.textContent = 'Stopped';
  startBtn.disabled = false;
  stopBtn.disabled = true;
  clearSkeleton();
  colorCtx.clearRect(0, 0, colorCanvas.width, colorCanvas.height);
}

startBtn.addEventListener('click', start);
stopBtn.addEventListener('click', stop);
window.addEventListener('beforeunload', stop);
window.addEventListener('resize', () => {
  fitCanvasToBox(colorCanvas);
  fitCanvasToBox(skelCanvas);
});

// Optionally auto-start if you like:
// start();
