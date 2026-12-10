// Licenze firmate con ML-DSA-65: verificabili offline, impossibili da falsificare
// senza la chiave privata del venditore (che NON deve mai stare in questo repository).
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { b64, unb64 } from './pq.js';

const te = new TextEncoder(), td = new TextDecoder();
const BEGIN = '-----BEGIN LICENZA SAFE PQ-----', END = '-----END LICENZA SAFE PQ-----';

export const PIANI = {
  prova:          { nome: 'Prova gratuita',  maxFile: 5 * 1024 * 1024,   maxCaveau: 10,       uso: 'personale, valutazione' },
  privato:        { nome: 'Privato',         maxFile: 250 * 1024 * 1024, maxCaveau: Infinity, uso: 'personale' },
  professionista: { nome: 'Professionista',  maxFile: 250 * 1024 * 1024, maxCaveau: Infinity, uso: 'professionale e commerciale' },
  azienda:        { nome: 'Azienda',         maxFile: 250 * 1024 * 1024, maxCaveau: Infinity, uso: 'aziendale, più postazioni' },
};

// Serializzazione canonica: chiavi in ordine fisso, così firma e verifica vedono gli stessi byte.
const CAMPI = ['id', 'cliente', 'piano', 'postazioni', 'emessa', 'scadenza'];
export const canonica = (d) => JSON.stringify(CAMPI.map((k) => [k, d[k] ?? null]));

export function emettiLicenza(dati, venditoreSk) {
  if (!PIANI[dati.piano] || dati.piano === 'prova') throw new Error('Piano non valido: ' + dati.piano);
  if (!dati.cliente || !dati.id || !dati.emessa) throw new Error('Mancano cliente, id o data di emissione.');
  const d = Object.fromEntries(CAMPI.map((k) => [k, dati[k] ?? null]));
  const firma = ml_dsa65.sign(te.encode(canonica(d)), venditoreSk);
  const corpo = b64(te.encode(JSON.stringify({ dati: d, firma: b64(firma) })));
  return [BEGIN, ...corpo.match(/.{1,64}/g), END].join('\n');
}

// oggi: stringa 'AAAA-MM-GG' della data locale (passata dall'interfaccia, utile anche nei test)
export function verificaLicenza(testo, venditorePk, oggi) {
  let o;
  try {
    const pulito = String(testo).replace(BEGIN, '').replace(END, '').replace(/\s+/g, '');
    o = JSON.parse(td.decode(unb64(pulito)));
  } catch {
    return { valida: false, motivo: 'Il testo non è una licenza Safe PQ.' };
  }
  const d = o?.dati;
  if (!d || typeof o.firma !== 'string') return { valida: false, motivo: 'Licenza incompleta.' };
  let ok = false;
  try { ok = ml_dsa65.verify(unb64(o.firma), te.encode(canonica(d)), venditorePk); } catch { ok = false; }
  if (!ok) return { valida: false, motivo: 'Firma della licenza non valida: licenza falsa o modificata.' };
  if (!PIANI[d.piano] || d.piano === 'prova') return { valida: false, motivo: 'Piano sconosciuto.' };
  if (d.scadenza && oggi > d.scadenza) return { valida: false, scaduta: true, dati: d, motivo: `Licenza scaduta il ${d.scadenza}.` };
  return { valida: true, dati: d, piano: PIANI[d.piano] };
}

export function generaChiaviVenditore() {
  const { publicKey, secretKey } = ml_dsa65.keygen();
  return { pubblica: b64(publicKey), privata: b64(secretKey) };
}
