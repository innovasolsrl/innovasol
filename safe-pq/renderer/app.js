import * as PQ from '../core/pq.js';
import { verificaLicenza, PIANI } from '../core/license.js';
import { unb64 } from '../core/pq.js';
import LIC_PUB from '../config/licenza-pubblica.json';
import { creaSchema } from './diagram.js';
import * as P from './platform.js';
import { initCaveau } from './caveau-ui.js';
import { daJson as elementoDaJson } from '../core/caveau.js';

// Avvia l'interfaccia nella pagina corrente. signal (facoltativo) rimuove ascoltatori e osservatori
// quando la pagina viene smontata (versione web dentro un'app React).
export function avvia({ signal } = {}) {
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kb = (n) => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1).replace('.', ',') + ' KB' : (n / 1048576).toFixed(1).replace('.', ',') + ' MB';
const ora = () => new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const oggi = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const te = new TextEncoder();
const LIC_PK = unb64(LIC_PUB.pubblica);

const S = { ids: [], files: {}, lic: null, licTesto: null, arch: {} };
const D = creaSchema($('svg'), $('fig'), $('f-title'), esc, signal);
const prog = (p) => { $('prog').style.width = Math.round(p * 100) + '%'; };
const piano = () => (S.lic?.valida ? S.lic.piano : PIANI.prova);

/* ---------- anatomia del file ---------- */
function anatomia(bytes) {
  const f = PQ.inspect(bytes);
  const parti = [['Intestazione e nome', 4 + 16 + te.encode(f.nome).length + 32 + 12], ['Chiave X25519', f.ephPub.length, 1],
    ['Capsula ML-KEM-768', f.kemCt.length, 1], ['Contenuto cifrato + tag', f.ct.length + 4], ['Firma ML-DSA-65', f.sig.length + 4, 1]];
  const tot = parti.reduce((a, p) => a + p[1], 0), max = Math.max(...parti.map((p) => p[1]));
  $('a-tot').textContent = 'totale ' + kb(tot);
  $('anat').innerHTML = parti.map(([n, v, k]) => `<div class="r${k ? ' k' : ''}"><span>${esc(n)}</span><div class="bar"><i style="--w:${Math.max(1, v / max * 100).toFixed(1)}%"></i></div><span class="n">${kb(v)}</span></div>`).join('');
  return f;
}

/* ---------- identità e archivio ---------- */
async function salvaChiavi() {
  await P.archivioScrivi('chiavi', S.ids.map((i) => ({ pub: i.pub, priv: i.priv || null })));
}
async function aggiungi(pubText, privText, salva = true) {
  const p = PQ.parsePublic(pubText), fp = await PQ.fingerprint(pubText);
  let id = S.ids.find((i) => i.fp === fp);
  if (!id) { id = { nome: p.nome, pub: pubText, parsed: p, priv: null, fp }; S.ids.push(id); }
  if (privText) id.priv = privText;
  if (salva) await salvaChiavi();
  render(); return id;
}
const perFp = (fp) => S.ids.find((i) => i.fp === fp);
async function sblocca(id, campo) {
  if (!campo.value) throw new PQ.PQError('Inserisci la password della chiave di ' + id.nome + '.');
  const u = await PQ.unlockPrivate(id.priv, campo.value, prog);
  campo.value = '';
  return u;
}

function render() {
  const mie = S.ids.filter((i) => i.priv), tutte = S.ids;
  const opz = (l) => l.map((i) => `<option value="${esc(i.fp)}">${esc(i.nome)}</option>`).join('');
  for (const [el, lista, def] of [['e-from', mie, 0], ['d-me', mie, 0], ['e-to', tutte, 1], ['d-from', tutte, 0]]) {
    const cur = $(el).value; $(el).innerHTML = opz(lista);
    if (lista.some((i) => i.fp === cur)) $(el).value = cur; else if (lista[def]) $(el).value = lista[def].fp;
  }
  $('e-empty').hidden = mie.length > 0 && tutte.length > 0; $('e-form').hidden = !$('e-empty').hidden;
  $('d-empty').hidden = mie.length > 0; $('d-form').hidden = !$('d-empty').hidden;
  $('k-list').innerHTML = tutte.length ? tutte.map((i) => `<div class="key"><b>${esc(i.nome)}</b><span class="tg${i.priv ? ' p' : ''}">${i.priv ? 'Tua' : 'Contatto'}</span><span class="fp">Impronta ${esc(i.fp)}</span>
    <div class="acts"><button class="btn sec" data-a="pub" data-f="${esc(i.fp)}">Esporta .pub</button>${i.priv ? `<button class="btn sec" data-a="key" data-f="${esc(i.fp)}">Backup .key</button>` : ''}<button class="btn sec" data-a="del" data-f="${esc(i.fp)}">Rimuovi</button></div></div>`).join('')
    : '<div class="empty"><b>Nessuna chiave</b>Crea la tua identità qui sopra o importa le chiavi dei tuoi contatti.</div>';
  const pl = piano();
  $('e-limit').textContent = `Qualsiasi formato, fino a ${kb(pl.maxFile)} con il piano ${pl.nome}`;
  renderLicenza();
  CAV?.render();
}

function renderLicenza() {
  const l = S.lic, pl = piano();
  $('l-plan').textContent = pl.nome;
  const righe = l?.dati ? [['Intestatario', l.dati.cliente], ['Uso', PIANI[l.dati.piano]?.uso || ''], ['Postazioni', String(l.dati.postazioni ?? 1)],
    ['Emessa il', l.dati.emessa], ['Scadenza', l.dati.scadenza || 'nessuna'], ['Stato', l.valida ? 'Attiva' : l.motivo]]
    : [['Uso', PIANI.prova.uso], ['File cifrabili', 'fino a ' + kb(PIANI.prova.maxFile)], ['Apertura file ricevuti', 'sempre gratuita']];
  $('l-det').innerHTML = righe.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('');
  $('l-del').hidden = !S.licTesto;
}

/* ---------- messaggi, registro ---------- */
function avviso(el, tipo, html) { const m = $(el); m.className = 'msg ' + tipo; m.innerHTML = html; }
function registra(t) { $('log').insertAdjacentHTML('afterbegin', `<li><time>${ora()}</time><span>${esc(t)}</span></li>`); }
const armatura = (u) => '-----BEGIN PQ-CIFRA-----\n' + PQ.b64(u).match(/.{1,64}/g).join('\n') + '\n-----END PQ-CIFRA-----';
const disarma = (t) => PQ.unb64(t.replace(/-----[A-Z -]+-----/g, '').replace(/\s+/g, ''));
async function copia(testo, btn) { try { await navigator.clipboard.writeText(testo); btn.textContent = 'Copiato'; } catch { btn.textContent = 'Copia non riuscita'; } }
async function salva(nome, dati, btn) {
  try { const r = await P.salvaFile(nome, dati); if (r) { btn.textContent = 'Salvato: ' + r; registra('Salvato ' + r); } }
  catch (e) { btn.textContent = 'Salvataggio non riuscito'; registra('Errore di salvataggio: ' + e.message); }
}

/* ---------- zone di trascinamento ---------- */
for (const [z, inp, nm, k] of [['e-drop', 'e-file', 'e-fname', 'enc'], ['d-drop', 'd-file', 'd-fname', 'dec']]) {
  const zona = $(z);
  const scegli = async (f) => {
    S.files[k] = { name: f.name, data: new Uint8Array(await f.arrayBuffer()) };
    $(nm).textContent = f.name + ' · ' + kb(f.size);
    if (k === 'dec') {
      try { const n = anatomia(S.files.dec.data).nome, m = S.ids.find((i) => i.nome === n); if (m) $('d-from').value = m.fp; }
      catch (e) { avviso('d-msg', 'err', esc(e.message)); }
    }
  };
  zona.addEventListener('dragover', (e) => { e.preventDefault(); zona.classList.add('on'); });
  zona.addEventListener('dragleave', () => zona.classList.remove('on'));
  zona.addEventListener('drop', (e) => { e.preventDefault(); zona.classList.remove('on'); if (e.dataTransfer.files[0]) scegli(e.dataTransfer.files[0]); });
  $(inp).addEventListener('change', (e) => { if (e.target.files[0]) scegli(e.target.files[0]); });
}
// Un file trascinato fuori dalle zone non deve far navigare la finestra
window.addEventListener('dragover', (e) => e.preventDefault(), { signal });
window.addEventListener('drop', (e) => e.preventDefault(), { signal });

/* ---------- cifra ---------- */
$('e-go').addEventListener('click', async () => {
  const b = $('e-go'); b.disabled = true; D.setRoute('enc'); prog(0); $('f-state').textContent = 'In corso';
  try {
    const da = perFp($('e-from').value), a = perFp($('e-to').value);
    if (!da || !a) throw new PQ.PQError('Scegli mittente e destinatario.');
    const file = S.files.enc, dati = file ? file.data : te.encode($('e-text').value);
    if (!dati.length) throw new PQ.PQError('Scegli un file o scrivi un messaggio.');
    const pl = piano();
    if (dati.length > pl.maxFile) throw new PQ.PQError(`Il file supera il limite del piano ${pl.nome} (${kb(pl.maxFile)}). Attiva una licenza nella scheda Licenza.`);
    const io = await D.step('doc', () => sblocca(da, $('e-pw')));
    let r;
    await D.step('x', () => {}); await D.step('k', () => {});
    await D.step('h', () => { r = PQ.encrypt(a.parsed, io, dati); });
    await D.step('a', () => {}); await D.step('s', () => {}); await D.step('out', () => {});
    prog(1); anatomia(r.out); $('f-state').textContent = 'Completato';
    const nome = (file ? file.name : 'messaggio.txt') + '.pqc';
    avviso('e-msg', 'ok', `Sigillato per <b>${esc(a.nome)}</b>: ${kb(r.out.length)}.<div class="row"><button class="btn sec" id="e-save">Salva ${esc(nome)}</button><button class="btn sec" id="e-copy">Copia come testo</button></div>`);
    $('e-save').onclick = (ev) => salva(nome, r.out, ev.target);
    $('e-copy').onclick = (ev) => copia(armatura(r.out), ev.target);
    registra(`Cifrato ${file ? file.name : 'un messaggio'} per ${a.nome}`);
  } catch (e) { avviso('e-msg', 'err', esc(e.message)); $('f-state').textContent = 'Interrotto'; registra('Cifratura interrotta: ' + e.message); }
  b.disabled = false;
});

/* ---------- decifra ---------- */
$('d-go').addEventListener('click', async () => {
  const b = $('d-go'); b.disabled = true; D.setRoute('dec'); prog(0); $('f-state').textContent = 'In corso';
  try {
    const io = perFp($('d-me').value), da = perFp($('d-from').value);
    if (!io || !da) throw new PQ.PQError('Scegli la tua chiave e il mittente.');
    let dati = S.files.dec ? S.files.dec.data : null;
    if (!dati && $('d-text').value.trim()) { try { dati = disarma($('d-text').value); } catch { throw new PQ.PQError('Il testo incollato non è un messaggio cifrato valido.'); } }
    if (!dati) throw new PQ.PQError('Scegli un file .pqc o incolla un messaggio cifrato.');
    const f = await D.step('doc', () => anatomia(dati));
    const u = await sblocca(io, $('d-pw'));
    let r;
    await D.step('s', () => { r = PQ.decrypt(u, da.parsed, dati); });
    for (const n of ['x', 'k', 'h', 'a', 'out']) await D.step(n, () => {});
    prog(1); $('f-state').textContent = 'Firma verificata';
    const nome = S.files.dec ? S.files.dec.name.replace(/\.pqc$/i, '') : 'messaggio.txt';
    let testo = null; try { testo = new TextDecoder('utf-8', { fatal: true }).decode(r.out); } catch {}
    let elem = null; try { if (testo !== null) elem = elementoDaJson(testo); } catch {}
    if (elem) {
      avviso('d-msg', 'ok', `Firma di <b>${esc(f.nome)}</b> verificata. Contiene un elemento del Caveau: <b>${esc(elem.titolo)}</b>.<div class="row"><button class="btn sec" id="d-cav">Aggiungi al mio Caveau</button></div>`);
      $('d-cav').onclick = async (ev) => {
        try { await CAV.ricevi(elem); ev.target.textContent = 'Aggiunto al Caveau'; registra(`Ricevuto nel Caveau: ${elem.titolo} da ${f.nome}`); }
        catch (e) { ev.target.textContent = e.message; }
      };
    } else {
      avviso('d-msg', 'ok', `Firma di <b>${esc(f.nome)}</b> verificata. Contenuto integro, ${kb(r.out.length)}.<div class="row"><button class="btn sec" id="d-save">Salva ${esc(nome)}</button></div>` + (testo !== null && r.out.length < 20000 && !S.files.dec ? `<pre>${esc(testo)}</pre>` : ''));
      $('d-save').onclick = (ev) => salva(nome, r.out, ev.target);
    }
    registra(`Decifrato ${nome} da ${f.nome}: firma valida`);
  } catch (e) { avviso('d-msg', 'err', esc(e.message)); $('f-state').textContent = 'Bloccato'; registra('Decifratura bloccata: ' + e.message); }
  b.disabled = false;
});

/* ---------- chiavi ---------- */
$('k-go').addEventListener('click', async () => {
  const b = $('k-go'); b.disabled = true;
  try {
    if ($('k-pw').value !== $('k-pw2').value) throw new PQ.PQError('Le password non coincidono.');
    avviso('k-msg', 'ok', 'Generazione in corso: la protezione della password richiede qualche secondo.');
    const k = await PQ.generateKeys($('k-name').value, $('k-pw').value, prog);
    const id = await aggiungi(k.pub, k.priv);
    $('k-pw').value = $('k-pw2').value = ''; $('k-name').value = '';
    avviso('k-msg', 'ok', `Identità <b>${esc(id.nome)}</b> creata, impronta <b>${esc(id.fp)}</b>. Fai subito un backup del file .key in un posto sicuro: senza, i documenti cifrati per te non si potranno più aprire.`);
    registra('Generate le chiavi di ' + id.nome);
  } catch (e) { avviso('k-msg', 'err', esc(e.message)); }
  b.disabled = false; prog(0);
});
$('k-imp').addEventListener('change', async (e) => {
  for (const f of e.target.files) {
    try {
      const t = await f.text(), d = JSON.parse(t);
      if (d.pubblica) { PQ.parsePrivateMeta(t); await aggiungi(JSON.stringify(d.pubblica, null, 2), t); } else await aggiungi(t, null);
      registra('Importata chiave da ' + f.name);
    } catch (err) { avviso('k-msg', 'err', esc(f.name + ': ' + (err.message || 'file non valido'))); }
  }
  e.target.value = '';
});
$('k-list').addEventListener('click', async (e) => {
  const bt = e.target.closest('button'); if (!bt) return;
  const id = perFp(bt.dataset.f), base = id.nome.replace(/[^\w-]+/g, '_');
  if (bt.dataset.a === 'pub') await salva(base + '.pub', te.encode(id.pub), bt);
  if (bt.dataset.a === 'key') await salva(base + '.key', te.encode(id.priv), bt);
  if (bt.dataset.a === 'del') {
    if (id.priv && bt.dataset.ok !== '1') { bt.dataset.ok = '1'; bt.textContent = 'Conferma: elimina la chiave privata'; return; }
    S.ids = S.ids.filter((i) => i !== id); await salvaChiavi(); render(); registra('Rimossa la chiave di ' + id.nome);
  }
});

/* ---------- licenza ---------- */
$('l-go').addEventListener('click', async () => {
  const t = $('l-text').value.trim();
  const r = verificaLicenza(t, LIC_PK, oggi());
  if (!r.valida) { avviso('l-msg', 'err', esc(r.motivo)); return; }
  S.lic = r; S.licTesto = t; await P.archivioScrivi('licenza', t);
  $('l-text').value = ''; avviso('l-msg', 'ok', `Licenza <b>${esc(r.piano.nome)}</b> attivata per ${esc(r.dati.cliente)}. Grazie!`);
  registra('Attivata licenza ' + r.piano.nome); render();
});
$('l-del').addEventListener('click', async () => {
  S.lic = null; S.licTesto = null; await P.archivioScrivi('licenza', null);
  avviso('l-msg', 'ok', 'Licenza rimossa: torni al piano di prova.'); render();
});

/* ---------- caveau ---------- */
const CAV = initCaveau({ $, esc, kb, piano, avviso, registra, prog, oggi, salva, perFp, signal,
  ids: () => S.ids, archivio: () => S.arch });

/* ---------- schede ---------- */
function vai(v) {
  for (const u of document.querySelectorAll('.tabs button')) u.setAttribute('aria-selected', u.dataset.v === v);
  for (const x of ['enc', 'dec', 'cav', 'keys', 'lic']) $('v-' + x).hidden = x !== v;
  $('mainwrap').classList.toggle('pieno', v === 'cav');
  if (v === 'enc' || v === 'dec') D.setRoute(v);
}
for (const t of document.querySelectorAll('.tabs button')) t.addEventListener('click', () => vai(t.dataset.v));
document.addEventListener('click', (e) => { const g = e.target.closest('[data-go]'); if (g) vai(g.dataset.go); }, { signal });

/* ---------- avvio ---------- */
(async () => {
  D.setRoute('enc');
  $('dev').hidden = !LIC_PUB.sviluppo;
  const a = await P.archivioLeggi(); S.arch = a;
  if (signal?.aborted) return; // pagina già smontata (React in modalità sviluppo monta due volte)
  for (const k of a.chiavi || []) { try { await aggiungi(k.pub, k.priv, false); } catch {} }
  if (a.licenza) { S.lic = verificaLicenza(a.licenza, LIC_PK, oggi()); S.licTesto = a.licenza; }
  render();
  const i = await P.info();
  $('ver').textContent = `Safe PQ ${i.versione}. Le chiavi sono salvate solo su questo dispositivo, quelle private protette dalla tua password.`;
})();
}
