const { app, BrowserWindow, Menu, dialog, shell, session, ipcMain } = require('electron');
const path = require('path');

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => {
  const w = BrowserWindow.getAllWindows()[0];
  if (w) { if (w.isMinimized()) w.restore(); w.focus(); }
});
ipcMain.handle('printers', e => e.sender.getPrintersAsync());
ipcMain.handle('print', (e, o) => new Promise(done => e.sender.print(
  { silent: true, printBackground: true, deviceName: o.device, copies: o.copies, color: o.color, landscape: o.landscape, pageSize: o.paper, margins: { marginType: 'none' } },
  (success, reason) => done({ success, reason }))));
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  // El editor no necesita internet: se bloquea toda conexión.
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (d, done) => done({ cancel: true }));
  const win = new BrowserWindow({ width: 1280, height: 860, title: 'Editor PDF', icon: path.join(__dirname, 'icon.png'), backgroundColor: '#0d1017', webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false } });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('will-prevent-unload', e => {
    const quit = dialog.showMessageBoxSync(win, { type: 'warning', buttons: ['Salir sin guardar', 'Cancelar'], defaultId: 1, cancelId: 1, message: 'Hay cambios sin guardar.' }) === 0;
    if (quit) e.preventDefault();
  });
  session.defaultSession.on('will-download', (e, item) => {
    item.setSaveDialogOptions({ defaultPath: path.join(app.getPath('downloads'), item.getFilename()), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  });
  // Clic derecho sobre texto: Copiar / Pegar.
  win.webContents.on('context-menu', (e, p) => {
    const items = [];
    if (p.selectionText) items.push({ label: 'Copiar', role: 'copy' });
    if (p.isEditable) items.push({ label: 'Cortar', role: 'cut' }, { label: 'Pegar', role: 'paste' });
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win });
  });
  win.loadFile('index.html');
});
app.on('window-all-closed', () => app.quit());
