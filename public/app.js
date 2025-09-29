const video = document.getElementById('camera');
const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const overlay = document.getElementById('overlay');
const errEl = document.getElementById('error');

let currentStream = null;

async function startCamera() {
  errEl.textContent = '';
  overlay.classList.add('hidden');

  try {
    const constraints = {
      video: {width: {ideal: 1280}, height: {ideal: 720}, facingMode: 'user'},
      audio: false,
    };
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    currentStream = stream;
    video.srcObject = stream;
    startBtn.disabled = true;
    stopBtn.disabled = false;
  } catch (err) {
    console.error(err);
    overlay.classList.remove('hidden');
    overlay.textContent =
      'Could not start camera. Check permissions and HTTPS/localhost.';
    errEl.textContent = err.name + (err.message ? `: ${err.message}` : '');
  }
}

function stopCamera() {
  if (currentStream) {
    currentStream.getTracks().forEach((t) => t.stop());
    currentStream = null;
  }
  video.srcObject = null;
  startBtn.disabled = false;
  stopBtn.disabled = true;
  overlay.classList.remove('hidden');
  overlay.textContent = "Camera stopped. Click 'Start Camera' to resume.";
}

startBtn.addEventListener('click', startCamera);
stopBtn.addEventListener('click', stopCamera);
window.addEventListener('beforeunload', stopCamera);
