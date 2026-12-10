// Caveau: custodia cifrata di ciò che ha valore (frasi di recupero crypto, chiavi private,
// password, codici, documenti). Ogni elemento è un file .pqc cifrato e firmato per la propria
// identità: stesso formato di cifratura dei documenti (X25519 + ML-KEM-768, AES-256-GCM, ML-DSA-65).
import { validateMnemonic } from '@scure/bip39';
import { wordlist as EN } from '@scure/bip39/wordlists/english.js';
import { wordlist as IT } from '@scure/bip39/wordlists/italian.js';
import { encrypt, decrypt, b64, unb64, PQError } from './pq.js';

const te = new TextEncoder(), td = new TextDecoder();
export const FORMATO = 'safepq-elemento-v1';

export const TIPI = {
  frase:     { nome: 'Frase di recupero crypto', segreto: 'frase' },
  chiave:    { nome: 'Chiave privata / wallet',   segreto: 'chiavePrivata' },
  password:  { nome: 'Password e accessi',        segreto: 'password' },
  codice:    { nome: 'Codici e PIN',              segreto: 'codice' },
  documento: { nome: 'Documento di valore',       segreto: null },
  nota:      { nome: 'Nota riservata',            segreto: 'testo' },
};

// Normalizza una frase: minuscole, spazi singoli, forma Unicode NFKD (richiesta da BIP39)
export const normalizzaFrase = (f) => String(f || '').normalize('NFKD').toLowerCase().trim().split(/\s+/).filter(Boolean).join(' ');

export function verificaFrase(frase) {
  const f = normalizzaFrase(frase), n = f ? f.split(' ').length : 0;
  if (!n) return { valida: false, parole: 0, motivo: 'Frase vuota.' };
  if (![12, 15, 18, 21, 24].includes(n)) return { valida: false, parole: n, motivo: `Una frase BIP39 ha 12, 15, 18, 21 o 24 parole: qui sono ${n}.` };
  for (const [lingua, lista] of [['inglese', EN], ['italiano', IT]]) {
    if (validateMnemonic(f, lista)) return { valida: true, parole: n, lingua };
  }
  const sconosciute = f.split(' ').filter((p) => !EN.includes(p) && !IT.map((w) => w.normalize('NFKD')).includes(p));
  return { valida: false, parole: n, motivo: sconosciute.length
    ? `Parole non presenti negli elenchi BIP39: ${sconosciute.slice(0, 4).join(', ')}${sconosciute.length > 4 ? '…' : ''}.`
    : 'Le parole esistono ma il controllo finale (checksum) non torna: probabilmente una parola è sbagliata o in ordine diverso.' };
}

export function nuovoId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function validaElemento(el) {
  if (!el || !TIPI[el.tipo]) throw new PQError('Tipo di elemento non valido.');
  if (!String(el.titolo || '').trim()) throw new PQError('Dai un titolo all’elemento.');
  const s = TIPI[el.tipo].segreto;
  if (s && !String(el.campi?.[s] || '').trim()) throw new PQError('Manca il dato da custodire.');
  if (el.tipo === 'documento' && !el.file?.dati) throw new PQError('Scegli il documento da custodire.');
  if (el.valore != null && el.valore !== '' && !(Number(el.valore) >= 0)) throw new PQError('Il valore stimato deve essere un numero positivo.');
  return true;
}

// Sigilla un elemento: restituisce il .pqc in base64, pronto da archiviare.
// io = identità sbloccata (da unlockPrivate); dest = chiave pubblica analizzata (parsePublic).
export function sigilla(el, io, dest) {
  validaElemento(el);
  const corpo = { formato: FORMATO, ...el, file: el.file ? { nome: el.file.nome, tipo: el.file.tipo || '', dati: b64(el.file.dati) } : null };
  return b64(encrypt(dest, io, te.encode(JSON.stringify(corpo))).out);
}

// Apre un elemento sigillato, verificando la firma di chi lo ha creato.
export function apri(blobB64, io, mittente) {
  const { out } = decrypt(io, mittente, unb64(blobB64));
  return daJson(td.decode(out));
}

export function daJson(testo) {
  let o;
  try { o = JSON.parse(testo); } catch { throw new PQError('Il contenuto non è un elemento del Caveau.'); }
  if (o?.formato !== FORMATO) throw new PQError('Il contenuto non è un elemento del Caveau.');
  if (o.file) o.file = { ...o.file, dati: unb64(o.file.dati) };
  validaElemento(o);
  return o;
}

export const valoreTotale = (elementi) => elementi.reduce((a, e) => a + (Number(e.valore) > 0 ? Number(e.valore) : 0), 0);

// Password casuale robusta (senza caratteri ambigui), per il pulsante "Genera"
export function generaPassword(lung = 20) {
  const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*?-_=+';
  const out = []; const lim = 256 - (256 % alfabeto.length);
  while (out.length < lung) for (const b of crypto.getRandomValues(new Uint8Array(lung * 2))) {
    if (b < lim && out.length < lung) out.push(alfabeto[b % alfabeto.length]);
  }
  return out.join('');
}
