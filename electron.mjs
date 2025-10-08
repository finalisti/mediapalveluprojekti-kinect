// electron.mjs (ESM)
import {app, BrowserWindow} from 'electron';
import path from 'path';
import {fileURLToPath} from 'url';
import process from 'node:process';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 750,
    webPreferences: {nodeIntegration: true, contextIsolation: false},
  });
  win.loadFile(path.join(__dirname, 'public', 'index.html'));
}
app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
