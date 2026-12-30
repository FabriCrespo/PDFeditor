const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('printerBridge', {
  printers: () => ipcRenderer.invoke('printers'),
  print: options => ipcRenderer.invoke('print', options)
});
