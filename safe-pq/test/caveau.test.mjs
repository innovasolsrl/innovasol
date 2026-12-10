import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateMnemonic } from '@scure/bip39';
import { wordlist as EN } from '@scure/bip39/wordlists/english.js';
import { wordlist as IT } from '@scure/bip39/wordlists/italian.js';
import * as PQ from '../core/pq.js';
import * as C from '../core/caveau.js';

const VETTORE = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';

test('verifica delle frasi di recupero BIP39', () => {
  assert.equal(C.verificaFrase(VETTORE).valida, true);
  assert.equal(C.verificaFrase('  Abandon ' + VETTORE.slice(8).toUpperCase() + '  ').valida, true, 'maiuscole e spazi non contano');
  const it = generateMnemonic(IT, 256);
  assert.deepEqual([C.verificaFrase(it).valida, C.verificaFrase(it).lingua, C.verificaFrase(it).parole], [true, 'italiano', 24]);
  assert.equal(C.verificaFrase(generateMnemonic(EN, 128)).lingua, 'inglese');
  assert.match(C.verificaFrase(VETTORE.replace(/about$/, 'abandon')).motivo, /checksum/);
  assert.match(C.verificaFrase(VETTORE.replace(/about$/, 'bitcoinz')).motivo, /bitcoinz/);
  assert.match(C.verificaFrase('una due tre').motivo, /12, 15, 18, 21 o 24/);
});

test('sigilla e apre elementi, compresi documenti', async () => {
  const k = await PQ.generateKeys('Anna', 'password-lunga-1');
  const io = await PQ.unlockPrivate(k.priv, 'password-lunga-1'), pub = PQ.parsePublic(k.pub);
  const frase = { id: C.nuovoId(), tipo: 'frase', titolo: 'Ledger principale', valore: 12500, campi: { rete: 'Bitcoin', frase: VETTORE, passphrase: 'extra' } };
  const blob = C.sigilla(frase, io, pub);
  assert.ok(!atob(blob).includes('abandon'), 'la frase non compare in chiaro');
  assert.deepEqual(C.apri(blob, io, pub), { formato: C.FORMATO, ...frase, file: null });

  const dati = new Uint8Array([1, 2, 3, 250, 0, 7]);
  const doc = { id: C.nuovoId(), tipo: 'documento', titolo: 'Atto casa', campi: {}, file: { nome: 'atto.pdf', tipo: 'application/pdf', dati } };
  assert.deepEqual(C.apri(C.sigilla(doc, io, pub), io, pub).file.dati, dati);

  // un elemento manomesso non si apre
  const raw = PQ.unb64(blob); raw[2000] ^= 1;
  assert.throws(() => C.apri(PQ.b64(raw), io, pub), /FIRMA NON VALIDA/);
  assert.equal(C.valoreTotale([frase, { valore: '300' }, { valore: '' }, {}]), 12800);
});

test('passaggio di un elemento a un erede o contatto', async () => {
  const a = await PQ.generateKeys('Anna', 'password-lunga-1'), b = await PQ.generateKeys('Erede', 'password-lunga-2');
  const ia = await PQ.unlockPrivate(a.priv, 'password-lunga-1'), ib = await PQ.unlockPrivate(b.priv, 'password-lunga-2');
  const el = { id: C.nuovoId(), tipo: 'chiave', titolo: 'Wallet ETH', campi: { rete: 'Ethereum', indirizzo: '0xabc', chiavePrivata: '0x' + 'f'.repeat(64) } };
  const perErede = C.sigilla(el, ia, PQ.parsePublic(b.pub));
  assert.equal(C.apri(perErede, ib, PQ.parsePublic(a.pub)).campi.chiavePrivata, el.campi.chiavePrivata);
  assert.throws(() => C.apri(perErede, ia, PQ.parsePublic(a.pub)), /non è destinato/);
});

test('validazione e password generate', () => {
  assert.throws(() => C.validaElemento({ tipo: 'frase', titolo: 'x', campi: {} }), /Manca/);
  assert.throws(() => C.validaElemento({ tipo: 'boh', titolo: 'x' }), /Tipo/);
  assert.throws(() => C.validaElemento({ tipo: 'nota', titolo: ' ', campi: { testo: 'a' } }), /titolo/);
  assert.throws(() => C.validaElemento({ tipo: 'nota', titolo: 'x', valore: -5, campi: { testo: 'a' } }), /positivo/);
  const p = C.generaPassword(24);
  assert.equal(p.length, 24); assert.notEqual(p, C.generaPassword(24));
});
