// Processo principale Electron: finestra blindata, salvataggio file e archivio locale.
const { app, BrowserWindow, ipcMain, dialog, shell, session, Menu } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const RENDERER = path.join(__dirname, '..', 'dist-renderer', 'index.html');
const MAX_FILE = 600 * 1024 * 1024;
const storePath = () => path.join(app.getPath('userData'), 'archivio.json');

if (!app.requestSingleInstanceLock()) app.quit();

function leggiArchivio() {
  try { return JSON.parse(fs.readFileSync(storePath(), 'utf8')); } catch { return {}; }
}
function scriviArchivio(dati) {
  const tmp = storePath() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(dati, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, storePath()); // scrittura atomica: niente archivi a metà se l'app si chiude
}

let win;
function crea() {
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 380, minHeight: 600,
    title: 'Cassaforte PQ', backgroundColor: '#ffffff', show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, sandbox: true, nodeIntegration: false,
      webSecurity: true, spellcheck: false, devTools: !app.isPackaged,
    },
  });
  win.once('ready-to-show', () => win.show());
  win.loadFile(RENDERER);
  // Nessuna navigazione o finestra esterna: i link https si aprono nel browser di sistema.
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
}

ipcMain.handle('salva-file', async (_e, nome, dati) => {
  if (typeof nome !== 'string' || !(dati instanceof Uint8Array) || dati.length > MAX_FILE) throw new Error('Richiesta non valida.');
  const { canceled, filePath } = await dialog.showSaveDialog(win, { defaultPath: path.basename(nome) });
  if (canceled || !filePath) return null;
  fs.writeFileSync(filePath, dati);
  return path.basename(filePath);
});

ipcMain.handle('archivio-leggi', () => leggiArchivio());
ipcMain.handle('archivio-scrivi', (_e, chiave, valore) => {
  if (!['chiavi', 'licenza', 'preferenze'].includes(chiave)) throw new Error('Chiave di archivio non ammessa.');
  const s = JSON.stringify(valore ?? null);
  if (s.length > 5 * 1024 * 1024) throw new Error('Dati troppo grandi.');
  const a = leggiArchivio(); a[chiave] = JSON.parse(s); scriviArchivio(a);
  return true;
});
ipcMain.handle('info', () => ({ versione: app.getVersion(), piattaforma: process.platform }));

app.whenReady().then(() => {
  // Nessun permesso a fotocamera, microfono, posizione, notifiche...
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  if (app.isPackaged) Menu.setApplicationMenu(null);
  crea();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) crea(); });
});
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
