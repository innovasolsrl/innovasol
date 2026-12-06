// Motore crittografico compatibile con pq_cifra.py (formato PQC1 / pq-cifra-v1)
import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { scryptAsync } from '@noble/hashes/scrypt.js';
import { gcm } from '@noble/ciphers/aes.js';
import { randomBytes } from '@noble/hashes/utils.js';

const VER = 'pq-cifra-v1';
const MAGIC = new Uint8Array([0x50, 0x51, 0x43, 0x31]); // "PQC1"
const te = new TextEncoder(), td = new TextDecoder();

export class PQError extends Error {}
const fail = (m) => { throw new PQError(m); };

export const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
const u32 = (n) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n); return b; };
const pack = (...f) => cat(...f.flatMap((x) => [u32(x.length), x]));
function unpack(d, pos, n) {
  const out = [], dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
  for (let i = 0; i < n; i++) {
    if (pos + 4 > d.length) fail('File troncato o non valido.');
    const l = dv.getUint32(pos); pos += 4;
    if (pos + l > d.length) fail('File troncato o non valido.');
    out.push(d.subarray(pos, pos + l)); pos += l;
  }
  return [out, pos];
}

export async function fingerprint(pubJson) {
  const p = typeof pubJson === 'string' ? JSON.parse(pubJson) : pubJson;
  const h = sha256(cat(unb64(p.x25519), unb64(p.mlkem768), unb64(p.mldsa65)));
  return Array.from(h.subarray(0, 10), (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase().match(/.{4}/g).join(' ');
}

const pwKey = (pw, salt, onProgress) =>
  scryptAsync(te.encode(pw), salt, { N: 2 ** 17, r: 8, p: 1, dkLen: 32, onProgress, asyncTick: 25 });

export async function generateKeys(name, password, onProgress) {
  name = name.trim();
  if (!name) fail('Inserisci un nome.');
  if (password.length < 10) fail('La password deve avere almeno 10 caratteri.');
  const xs = randomBytes(32), ks = randomBytes(64), ds = randomBytes(32);
  const pub = {
    versione: VER, nome: name,
    x25519: b64(x25519.getPublicKey(xs)),
    mlkem768: b64(ml_kem768.keygen(ks).publicKey),
    mldsa65: b64(ml_dsa65.keygen(ds).publicKey),
  };
  const secrets = te.encode(JSON.stringify({ x25519: b64(xs), mlkem768: b64(ks), mldsa65: b64(ds) }));
  const salt = randomBytes(16), nonce = randomBytes(12);
  const k = await pwKey(password, salt, onProgress);
  const priv = { versione: VER, nome: name, pubblica: pub, sale: b64(salt), nonce: b64(nonce),
    cifrato: b64(gcm(k, nonce, te.encode(name)).encrypt(secrets)) };
  return { pub: JSON.stringify(pub, null, 2), priv: JSON.stringify(priv, null, 2) };
}

export function parsePublic(text) {
  let d; try { d = JSON.parse(text); } catch { fail('Il file non è una chiave valida.'); }
  if (d.versione !== VER) fail('Formato chiave non riconosciuto.');
  if (d.pubblica) fail('Questa è una chiave PRIVATA: serve la chiave pubblica (.pub).');
  return { nome: d.nome, json: d, x: unb64(d.x25519), kem: unb64(d.mlkem768), dsa: unb64(d.mldsa65) };
}

export function parsePrivateMeta(text) {
  let d; try { d = JSON.parse(text); } catch { fail('Il file non è una chiave valida.'); }
  if (d.versione !== VER || !d.pubblica) fail('Serve una chiave privata (.key).');
  return d;
}

export async function unlockPrivate(text, password, onProgress) {
  const d = parsePrivateMeta(text);
  const k = await pwKey(password, unb64(d.sale), onProgress);
  let s;
  try { s = JSON.parse(td.decode(gcm(k, unb64(d.nonce), te.encode(d.nome)).decrypt(unb64(d.cifrato)))); }
  catch { fail('Password errata o file chiave alterato.'); }
  const p = d.pubblica;
  return { nome: d.nome, pubJson: p, xs: unb64(s.x25519), kemSk: ml_kem768.keygen(unb64(s.mlkem768)).secretKey,
    dsaSk: ml_dsa65.keygen(unb64(s.mldsa65)).secretKey, raw: cat(unb64(p.x25519), unb64(p.mlkem768)) };
}

const derive = (ssC, ssPQ, ctx) =>
  hkdf(sha256, cat(ssC, ssPQ), undefined, cat(te.encode('pq-cifra-v1|X25519+MLKEM768|'), ctx), 32);

export function encrypt(dest, sender, data) {
  const eph = randomBytes(32), ephPub = x25519.getPublicKey(eph);
  const ssC = x25519.getSharedSecret(eph, dest.x);
  const { cipherText: kemCt, sharedSecret: ssPQ } = ml_kem768.encapsulate(dest.kem);
  const key = derive(ssC, ssPQ, cat(ephPub, kemCt, dest.x, dest.kem));
  const nonce = randomBytes(12);
  const header = cat(MAGIC, pack(te.encode(sender.nome), ephPub, kemCt, nonce));
  const body = cat(header, pack(gcm(key, nonce, header).encrypt(data)));
  const sig = ml_dsa65.sign(body, sender.dsaSk);
  return { out: cat(body, pack(sig)), steps: { ephPub, kemCt, sig, nonce } };
}

export function inspect(data) {
  if (data.length < 4 || MAGIC.some((b, i) => data[i] !== b)) fail('Non è un file cifrato pq-cifra.');
  const [[nome, ephPub, kemCt, nonce], p1] = unpack(data, 4, 4);
  const [[ct], p2] = unpack(data, p1, 1);
  const [[sig], p3] = unpack(data, p2, 1);
  if (p3 !== data.length) fail('Dati estranei in coda al file.');
  return { nome: td.decode(nome), ephPub, kemCt, nonce, ct, sig, bodyLen: p2 };
}

export function decrypt(me, sender, data) {
  const f = inspect(data);
  if (!ml_dsa65.verify(f.sig, data.subarray(0, f.bodyLen), sender.dsa))
    fail('FIRMA NON VALIDA: il file non proviene da questo mittente oppure è stato alterato.');
  const ssC = x25519.getSharedSecret(me.xs, f.ephPub);
  const ssPQ = ml_kem768.decapsulate(f.kemCt, me.kemSk);
  const key = derive(ssC, ssPQ, cat(f.ephPub, f.kemCt, me.raw));
  const header = cat(MAGIC, pack(te.encode(f.nome), f.ephPub, f.kemCt, f.nonce));
  try { return { out: gcm(key, f.nonce, header).decrypt(f.ct), info: f }; }
  catch { fail('Impossibile decifrare: il file non è destinato a questa chiave.'); }
}

