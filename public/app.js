const wsStatus = document.getElementById('wsStatus');
const fpsEl = document.getElementById('fps');
const debugImg = document.getElementById('debugImg');
const canvas = document.getElementById('colorCanvas');
const ctx = canvas.getContext('2d');

let srcW = 1920,
  srcH = 1080;
let frames = 0;

function fitCanvasToBox() {
  // Match the CSS box size in device pixels
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(2, Math.round(rect.width * dpr));
  const h = Math.max(2, Math.round(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

function drawJPEGtoCanvas(base64, w, h) {
  srcW = w;
  srcH = h;
  const img = new Image();
  // Speed up decoding + allow data URLs
  img.decoding = 'async';
  img.onload = () => {
    fitCanvasToBox();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Draw full source image scaled to canvas
    ctx.drawImage(img, 0, 0, srcW, srcH, 0, 0, canvas.width, canvas.height);
  };
  img.onerror = (e) => console.error('Image decode error', e);
  const url = `data:image/jpeg;base64,${base64}`;
  debugImg.src = url; // direct <img> for sanity check
  img.src = url; // also render to canvas
  frames++;
  if ((frames & 15) === 0) fpsEl.textContent = `Frames: ${frames}`;
}

(function connect() {
  const url =
    (location.protocol === 'https:' ? 'wss' : 'ws') + '://' + location.host;
  console.log('WS connecting to', url);
  const ws = new WebSocket(url);

  ws.onopen = () => {
    wsStatus.textContent = 'WS: open';
    console.log('WS open');
  };
  ws.onclose = () => {
    wsStatus.textContent = 'WS: closed (reconnecting…)';
    console.log('WS closed; retrying in 1s');
    setTimeout(connect, 1000);
  };
  ws.onerror = (e) => {
    wsStatus.textContent = 'WS: error';
    console.error('WS error', e);
  };
  ws.onmessage = (e) => {
    try {
      const msg = JSON.parse(e.data);
      if (msg.type === 'color' && msg.data)
        drawJPEGtoCanvas(msg.data, msg.w || 1920, msg.h || 1080);
    } catch (err) {
      console.error('Bad WS message', err, e.data);
    }
  };
})();

window.addEventListener('resize', fitCanvasToBox);
fitCanvasToBox();
