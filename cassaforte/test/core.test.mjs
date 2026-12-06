import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodeCrypto from 'node:crypto';
import * as PQ from '../core/pq.js';
import { emettiLicenza, verificaLicenza, generaChiaviVenditore, PIANI } from '../core/license.js';

const fx = (f) => new URL(`./fixtures/${f}`, import.meta.url);
const te = new TextEncoder();

test('cifra e decifra: il contenuto torna identico', async () => {
  const a = await PQ.generateKeys('Anna', 'password-lunga-1'), b = await PQ.generateKeys('Bruno', 'password-lunga-2');
  const ua = await PQ.unlockPrivate(a.priv, 'password-lunga-1'), ub = await PQ.unlockPrivate(b.priv, 'password-lunga-2');
  const dati = new Uint8Array(nodeCrypto.randomBytes(100_000));
  const { out } = PQ.encrypt(PQ.parsePublic(b.pub), ua, dati);
  assert.deepEqual(PQ.decrypt(ub, PQ.parsePublic(a.pub), out).out, dati);
  // un bit alterato fa fallire la firma
  const rotto = out.slice(); rotto[3000] ^= 1;
  assert.throws(() => PQ.decrypt(ub, PQ.parsePublic(a.pub), rotto), /FIRMA NON VALIDA/);
  // mittente sbagliato
  assert.throws(() => PQ.decrypt(ub, PQ.parsePublic(b.pub), out), /FIRMA NON VALIDA/);
  // destinatario sbagliato
  assert.throws(() => PQ.decrypt(ua, PQ.parsePublic(a.pub), out), /non è destinato/);
  // password errata
  await assert.rejects(PQ.unlockPrivate(a.priv, 'sbagliata-123'), /Password errata/);
  // file troncato
  assert.throws(() => PQ.inspect(out.subarray(0, 500)), /troncato/);
});

test('compatibile con i file dello strumento Python pq_cifra.py', async () => {
  const bruno = await PQ.unlockPrivate(fs.readFileSync(fx('bruno.key'), 'utf8'), 'password-bruno-1');
  const anna = PQ.parsePublic(fs.readFileSync(fx('anna.pub'), 'utf8'));
  const { out } = PQ.decrypt(bruno, anna, new Uint8Array(fs.readFileSync(fx('contratto.txt.pqc'))));
  assert.deepEqual(Buffer.from(out), fs.readFileSync(fx('contratto.txt')));
});

test('le chiavi non vengono accettate con password corte', async () => {
  await assert.rejects(PQ.generateKeys('X', 'corta'), /almeno 10/);
});

test('licenze: valida, scaduta, falsificata, di un altro venditore', () => {
  const v = generaChiaviVenditore(), altro = generaChiaviVenditore();
  const pk = PQ.unb64(v.pubblica), sk = PQ.unb64(v.privata);
  const base = { id: 'L-1', cliente: 'Studio Rossi', piano: 'professionista', postazioni: 2, emessa: '2026-12-01', scadenza: '2027-12-31' };
  const lic = emettiLicenza(base, sk);

  const ok = verificaLicenza(lic, pk, '2027-06-01');
  assert.equal(ok.valida, true); assert.equal(ok.piano, PIANI.professionista); assert.equal(ok.dati.cliente, 'Studio Rossi');

  const scad = verificaLicenza(lic, pk, '2028-01-01');
  assert.equal(scad.valida, false); assert.equal(scad.scaduta, true);

  // Il cliente prova a passare al piano Azienda modificando la licenza
  const o = JSON.parse(new TextDecoder().decode(PQ.unb64(lic.split('\n').slice(1, -1).join(''))));
  o.dati.piano = 'azienda'; o.dati.postazioni = 50;
  const falsa = PQ.b64(te.encode(JSON.stringify(o)));
  assert.match(verificaLicenza(falsa, pk, '2027-06-01').motivo, /non valida/);

  assert.equal(verificaLicenza(lic, PQ.unb64(altro.pubblica), '2027-06-01').valida, false);
  assert.equal(verificaLicenza('testo a caso', pk, '2027-06-01').valida, false);
  assert.throws(() => emettiLicenza({ ...base, piano: 'prova' }, sk), /Piano non valido/);
});
