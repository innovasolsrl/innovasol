#!/usr/bin/env node
// Strumento del VENDITORE per gestire le licenze della Cassaforte.
//
//   node tools/licenze.mjs chiavi <file-privato.json>
//       Crea la coppia di chiavi del venditore. La parte privata va in <file-privato.json>
//       (tienilo fuori dal repository, con backup cifrato); la pubblica viene scritta in
//       config/licenza-pubblica.json, che finisce dentro l'app.
//
//   node tools/licenze.mjs emetti <file-privato.json> --cliente "Studio Rossi" --piano professionista \
//       [--postazioni 1] [--scadenza 2027-12-31]
//       Stampa la licenza da inviare al cliente.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { emettiLicenza, generaChiaviVenditore, PIANI } from '../core/license.js';
import { unb64 } from '../core/pq.js';

const radice = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pubPath = path.join(radice, 'config', 'licenza-pubblica.json');
const [cmd, file, ...resto] = process.argv.slice(2);
const opz = {};
for (let i = 0; i < resto.length; i += 2) opz[resto[i].replace(/^--/, '')] = resto[i + 1];
const esci = (m) => { console.error('ERRORE: ' + m); process.exit(1); };

if (cmd === 'chiavi') {
  if (!file) esci('indica dove salvare la chiave privata, es. ~/segreti/venditore.json');
  if (fs.existsSync(file)) esci(`${file} esiste già: non lo sovrascrivo.`);
  if (path.resolve(file).startsWith(radice)) esci('la chiave privata non deve stare dentro il progetto.');
  const k = generaChiaviVenditore();
  fs.writeFileSync(file, JSON.stringify({ privata: k.privata, pubblica: k.pubblica }, null, 2), { mode: 0o600 });
  fs.writeFileSync(pubPath, JSON.stringify({ pubblica: k.pubblica, sviluppo: false }, null, 2) + '\n');
  console.log(`Chiave privata del venditore: ${file} (fanne un backup sicuro).`);
  console.log(`Chiave pubblica scritta in ${path.relative(process.cwd(), pubPath)}: ricompila l'app.`);
} else if (cmd === 'emetti') {
  if (!file || !fs.existsSync(file)) esci('indica il file della chiave privata del venditore.');
  const v = JSON.parse(fs.readFileSync(file, 'utf8'));
  const pub = JSON.parse(fs.readFileSync(pubPath, 'utf8'));
  if (pub.pubblica !== v.pubblica) esci("la chiave pubblica nell'app non corrisponde a questa chiave privata.");
  if (!PIANI[opz.piano] || opz.piano === 'prova') esci('piano tra: privato, professionista, azienda.');
  if (opz.scadenza && !/^\d{4}-\d{2}-\d{2}$/.test(opz.scadenza)) esci('scadenza nel formato AAAA-MM-GG.');
  const d = new Date();
  const oggi = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  console.log(emettiLicenza({
    id: crypto.randomUUID(), cliente: opz.cliente, piano: opz.piano,
    postazioni: Number(opz.postazioni || 1), emessa: oggi, scadenza: opz.scadenza || null,
  }, unb64(v.privata)));
} else {
  console.log('Uso: node tools/licenze.mjs chiavi <file-privato.json> | emetti <file-privato.json> --cliente ... --piano ...');
}
