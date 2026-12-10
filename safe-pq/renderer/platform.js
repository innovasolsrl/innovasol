// Strato piattaforma: lo stesso codice gira come app desktop (Electron) e, in futuro,
// come app mobile (Capacitor) o web. Solo questo file cambia da una piattaforma all'altra.
const desktop = typeof window !== 'undefined' && window.safepq;
const LS = 'safepq-archivio';

export const piattaforma = desktop ? 'desktop' : 'web';

export async function archivioLeggi() {
  if (desktop) return desktop.archivioLeggi();
  try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; }
}

export async function archivioScrivi(chiave, valore) {
  if (desktop) return desktop.archivioScrivi(chiave, valore);
  const a = await archivioLeggi(); a[chiave] = valore;
  localStorage.setItem(LS, JSON.stringify(a));
  return true;
}

// Restituisce il nome del file salvato, oppure null se l'utente annulla.
export async function salvaFile(nome, dati) {
  if (desktop) return desktop.salvaFile(nome, dati);
  const url = URL.createObjectURL(new Blob([dati]));
  const a = Object.assign(document.createElement('a'), { href: url, download: nome });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return nome;
}

export async function info() {
  if (desktop) return desktop.info();
  return { versione: 'web', piattaforma: 'browser' };
}

// Dopo aver copiato un segreto: svuota gli appunti dopo `secondi`, se contengono ancora quel testo
export function pulisciAppuntiTra(testo, secondi = 30) {
  setTimeout(async () => {
    if (desktop) { await desktop.pulisciAppunti(testo); return; }
    try { if ((await navigator.clipboard.readText()) === testo) await navigator.clipboard.writeText(''); } catch {}
  }, secondi * 1000);
}
