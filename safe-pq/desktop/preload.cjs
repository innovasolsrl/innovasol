// Ponte minimo e controllato tra interfaccia e sistema: niente accesso diretto a Node.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('safepq', {
  salvaFile: (nome, dati) => ipcRenderer.invoke('salva-file', String(nome), new Uint8Array(dati)),
  archivioLeggi: () => ipcRenderer.invoke('archivio-leggi'),
  archivioScrivi: (chiave, valore) => ipcRenderer.invoke('archivio-scrivi', String(chiave), valore),
  info: () => ipcRenderer.invoke('info'),
  pulisciAppunti: (testo) => ipcRenderer.invoke('pulisci-appunti', String(testo)),
});
