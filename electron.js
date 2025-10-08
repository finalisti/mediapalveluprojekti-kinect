import {app, BrowserWindow} from 'electron';
import path from 'path';
import {fileURLToPath} from 'url';
import process from 'process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 750,
    webPreferences: {
      nodeIntegration: true, // allow require('kinect2') in page
      contextIsolation: false, // simpler access in renderer
    },
    backgroundColor: '#0b0e13',
  });

  win.loadFile(path.join(__dirname, 'public', 'index.html'));
  // win.webContents.openDevTools(); // uncomment to debug
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
