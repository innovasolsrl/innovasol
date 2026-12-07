// Scheda Caveau: custodia cifrata di frasi di recupero, chiavi, password, codici e documenti.
import * as PQ from '../core/pq.js';
import * as C from '../core/caveau.js';
import * as P from './platform.js';

const BLOCCO_MIN = 5;
const RETI = ['Bitcoin', 'Ethereum', 'Solana', 'Cardano', 'Polygon', 'BNB Chain', 'Litecoin', 'XRP', 'Tron', 'Monero'];
// [chiave, etichetta, tipo campo, facoltativo]
const CAMPI = {
  frase: [['rete', 'Rete o wallet', 'rete', 1], ['frase', 'Frase di recupero (12-24 parole)', 'area'], ['passphrase', 'Passphrase aggiuntiva (25ª parola)', 'secret', 1]],
  chiave: [['rete', 'Rete', 'rete', 1], ['indirizzo', 'Indirizzo pubblico', 'text', 1], ['chiavePrivata', 'Chiave privata', 'area']],
  password: [['servizio', 'Servizio o sito', 'text', 1], ['utente', 'Utente o email', 'text', 1], ['password', 'Password', 'pw'], ['url', 'Indirizzo web', 'text', 1]],
  codice: [['istituto', 'Banca, ente o dispositivo', 'text', 1], ['codice', 'Codice, PIN o combinazione', 'secret']],
  documento: [['descrizione', 'Descrizione', 'text', 1]],
  nota: [['testo', 'Testo riservato', 'area']],
};
const SEGRETI = new Set(['frase', 'passphrase', 'chiavePrivata', 'password', 'codice', 'testo']);
const eur = (v) => Number(v).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });

export function initCaveau(ctx) {
  const { $, esc, kb, piano, avviso, registra } = ctx;
  const V = { io: null, pub: null, id: null, el: [], blobs: new Map(), filtro: '', q: '', aperti: new Set(), visibili: new Set(), timer: null };

  const archivio = () => ctx.archivio().caveau || null;
  const mie = () => ctx.ids().filter((i) => i.priv);

  function renderBloccato() {
    const m = mie(), a = archivio();
    $('c-empty').hidden = m.length > 0;
    $('c-lock').hidden = !m.length || !!V.io; $('c-open').hidden = !V.io;
    const lista = a?.proprietario ? m.filter((i) => i.fp === a.proprietario) : m;
    $('c-id').innerHTML = lista.map((i) => `<option value="${esc(i.fp)}">${esc(i.nome)}</option>`).join('');
    $('c-id').disabled = !!a?.proprietario;
  }

  async function salvaArchivio() {
    // Si risigillano solo gli elementi nuovi o modificati
    const blobs = V.el.map((e) => { let b = V.blobs.get(e.id); if (!b) { b = C.sigilla(e, V.io, V.pub); V.blobs.set(e.id, b); } return { id: e.id, blob: b }; });
    await P.archivioScrivi('caveau', { proprietario: V.id.fp, elementi: blobs });
    ctx.archivio().caveau = { proprietario: V.id.fp, elementi: blobs };
  }

  function riarma() {
    clearTimeout(V.timer);
    if (V.io) V.timer = setTimeout(() => { chiudi(); avviso('c-msg', 'ok', 'Caveau chiuso automaticamente dopo 5 minuti di inattività.'); }, BLOCCO_MIN * 60000);
  }
  for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, () => V.io && riarma(), { passive: true, signal: ctx.signal });
  // Pagina smontata: chiavi azzerate e timer fermati, senza toccare un DOM che non c'è più
  ctx.signal?.addEventListener('abort', () => { clearTimeout(V.timer); if (V.io) for (const k of ['xs', 'kemSk', 'dsaSk']) V.io[k]?.fill?.(0); V.io = null; });

  function chiudi() {
    if (V.io) for (const k of ['xs', 'kemSk', 'dsaSk']) V.io[k]?.fill?.(0); // azzera le chiavi in memoria
    Object.assign(V, { io: null, pub: null, id: null, el: [] }); V.aperti.clear(); V.visibili.clear(); V.blobs = new Map();
    clearTimeout(V.timer); $('c-ed').hidden = true; $('c-ed').innerHTML = ''; renderBloccato();
  }

  $('c-go').addEventListener('click', async () => {
    const b = $('c-go'); b.disabled = true;
    try {
      const id = ctx.perFp($('c-id').value);
      if (!id) throw new PQ.PQError('Scegli la tua identità.');
      if (!$('c-pw').value) throw new PQ.PQError('Inserisci la password.');
      const io = await PQ.unlockPrivate(id.priv, $('c-pw').value, ctx.prog); $('c-pw').value = '';
      const pub = PQ.parsePublic(id.pub), a = archivio(), el = [];
      for (const x of a?.elementi || []) {
        try { el.push(C.apri(x.blob, io, pub)); V.blobs.set(x.id, x.blob); } catch (e) { registra('Elemento del Caveau non leggibile: ' + e.message); }
      }
      Object.assign(V, { io, pub, id, el });
      avviso('c-msg', '', ''); registra(`Aperto il Caveau di ${id.nome}`); riarma(); render();
    } catch (e) { avviso('c-msg', 'err', esc(e.message)); }
    b.disabled = false; ctx.prog(0);
  });
  $('c-close').addEventListener('click', () => { chiudi(); registra('Caveau chiuso'); });

  /* ---------- elenco ---------- */
  function sottotitolo(e) {
    const c = e.campi || {};
    if (e.tipo === 'frase') { const v = C.verificaFrase(c.frase); return `${esc(c.rete || 'Wallet')}, ${v.parole} parole ` + (v.valida ? `<span class="ok-b">BIP39 valida (${v.lingua})</span>` : '<span class="ko-b">da controllare</span>'); }
    if (e.tipo === 'chiave') return esc([c.rete, c.indirizzo].filter(Boolean).join(', ') || 'Chiave privata');
    if (e.tipo === 'password') return esc([c.servizio, c.utente].filter(Boolean).join(', ') || 'Accesso');
    if (e.tipo === 'codice') return esc(c.istituto || 'Codice');
    if (e.tipo === 'documento') return esc(`${e.file?.nome || ''}, ${kb(e.file?.dati?.length || 0)}`);
    return esc((c.testo || '').length + ' caratteri');
  }
  function dettagli(e) {
    const vis = V.visibili.has(e.id), righe = [];
    for (const [k, lab] of CAMPI[e.tipo]) {
      const v = e.campi?.[k]; if (!v) continue;
      if (k === 'frase' && vis) { righe.push(`<dt>${esc(lab)}</dt><dd><ol class="words">${C.normalizzaFrase(v).split(' ').map((w) => `<li>${esc(w)}</li>`).join('')}</ol></dd>`); continue; }
      righe.push(`<dt>${esc(lab)}</dt><dd>${SEGRETI.has(k) && !vis ? '•••••••• nascosto' : esc(v)}</dd>`);
    }
    if (e.note) righe.push(`<dt>Note</dt><dd>${esc(e.note)}</dd>`);
    righe.push(`<dt>Aggiornato</dt><dd>${esc(e.aggiornato || '')}</dd>`);
    const contatti = ctx.ids().filter((i) => i.fp !== V.id.fp);
    return `<div class="det"><dl>${righe.join('')}</dl>
      <div class="iact">${e.tipo === 'documento' ? `<button class="btn sec" data-c="doc">Salva documento</button>` : `<button class="btn sec" data-c="vis">${vis ? 'Nascondi' : 'Mostra segreti'}</button><button class="btn sec" data-c="copia">Copia segreto</button>`}
       <button class="btn sec" data-c="mod">Modifica</button><button class="btn sec" data-c="del">Elimina</button></div>
      <div class="send"><select data-c="dest" aria-label="Contatto a cui consegnare">${contatti.length ? contatti.map((i) => `<option value="${esc(i.fp)}">${esc(i.nome)}</option>`).join('') : '<option value="">Nessun contatto: importalo in Chiavi</option>'}</select>
       <button class="btn sec" data-c="invia"${contatti.length ? '' : ' disabled'}>Consegna sigillato a un contatto</button></div></div>`;
  }
  function render() {
    renderBloccato();
    if (!V.io) return;
    const pl = piano();
    $('c-title').textContent = 'Caveau di ' + V.id.nome;
    $('c-stats').innerHTML = `<span><b>${V.el.length}</b>${V.el.length === 1 ? "elemento" : "elementi"}${pl.maxCaveau !== Infinity ? ` su ${pl.maxCaveau} del piano ${esc(pl.nome)}` : ''}</span><span><b>${esc(eur(C.valoreTotale(V.el)))}</b>valore stimato registrato</span>`;
    const conti = Object.fromEntries(Object.keys(C.TIPI).map((t) => [t, V.el.filter((e) => e.tipo === t).length]));
    $('c-filt').innerHTML = [['', `Tutti ${V.el.length}`], ...Object.entries(C.TIPI).filter(([t]) => conti[t]).map(([t, d]) => [t, `${d.nome} ${conti[t]}`])]
      .map(([t, l]) => `<button type="button" data-f="${t}" aria-pressed="${V.filtro === t}">${esc(l)}</button>`).join('');
    const q = V.q.toLowerCase();
    const lista = V.el.filter((e) => (!V.filtro || e.tipo === V.filtro) && (!q || [e.titolo, e.note, ...Object.entries(e.campi || {}).filter(([k]) => !SEGRETI.has(k)).map(([, v]) => v)].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => (Number(b.valore) || 0) - (Number(a.valore) || 0) || a.titolo.localeCompare(b.titolo));
    $('c-list').innerHTML = lista.length ? lista.map((e) => `<div class="it" data-id="${esc(e.id)}"><div class="ih"><b><span class="ty ${e.tipo}">${esc(C.TIPI[e.tipo].nome)}</span>${esc(e.titolo)}</b><span class="v">${Number(e.valore) > 0 ? esc(eur(e.valore)) : ''}</span><small>${sottotitolo(e)}</small>
      <button class="btn sec" data-c="apri" style="min-height:40px;font-size:14px">${V.aperti.has(e.id) ? 'Chiudi' : 'Apri'}</button></div>${V.aperti.has(e.id) ? dettagli(e) : ''}</div>`).join('')
      : `<div class="empty" style="margin-top:12px"><b>${V.el.length ? 'Nessun elemento trovato' : 'Il Caveau è vuoto'}</b>${V.el.length ? 'Cambia filtro o ricerca.' : 'Aggiungi la frase di recupero del tuo wallet, una password importante o un documento di valore.'}</div>`;
  }
  $('c-filt').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (b) { V.filtro = b.dataset.f; render(); } });
  $('c-q').addEventListener('input', (e) => { V.q = e.target.value; render(); });

  /* ---------- editor ---------- */
  let modifica = null, fileScelto = null;
  function campoHtml([k, lab, tipo, fac], val = '') {
    const id = 'cf-' + k, opz = fac ? ' <span style="font-weight:400;color:var(--mute)">(facoltativo)</span>' : '';
    if (tipo === 'area') return `<label for="${id}">${esc(lab)}${opz}</label><textarea id="${id}" data-k="${k}" spellcheck="false" autocomplete="off">${esc(val)}</textarea>${k === 'frase' ? '<div class="chk" id="c-chk"></div>' : ''}`;
    if (tipo === 'rete') return `<label for="${id}">${esc(lab)}${opz}</label><input id="${id}" data-k="${k}" list="c-reti" value="${esc(val)}"><datalist id="c-reti">${RETI.map((r) => `<option value="${r}">`).join('')}</datalist>`;
    if (tipo === 'pw') return `<label for="${id}">${esc(lab)}</label><div class="send" style="margin:0"><input id="${id}" data-k="${k}" type="text" spellcheck="false" autocomplete="off" value="${esc(val)}" style="flex:1 1 200px;width:auto"><button type="button" class="btn sec" id="c-genpw">Genera</button></div>`;
    return `<label for="${id}">${esc(lab)}${opz}</label><input id="${id}" data-k="${k}" type="${tipo === 'secret' ? 'password' : 'text'}" spellcheck="false" autocomplete="off" value="${esc(val)}">`;
  }
  function apriEditor(el) {
    modifica = el || null; fileScelto = el?.file || null;
    const tipo = el?.tipo || 'frase';
    $('c-ed').hidden = false;
    $('c-ed').innerHTML = `<h4>${el ? 'Modifica elemento' : 'Nuovo elemento'}</h4>
      <div class="two"><div><label for="cf-tipo">Tipo</label><select id="cf-tipo"${el ? ' disabled' : ''}>${Object.entries(C.TIPI).map(([t, d]) => `<option value="${t}"${t === tipo ? ' selected' : ''}>${esc(d.nome)}</option>`).join('')}</select></div>
      <div><label for="cf-titolo">Titolo</label><input id="cf-titolo" value="${esc(el?.titolo || '')}" placeholder="es. Ledger di casa, Conto Banca, Atto notarile"></div></div>
      <div id="cf-campi"></div>
      <div class="two"><div><label for="cf-valore">Valore stimato in € <span style="font-weight:400;color:var(--mute)">(facoltativo)</span></label><input id="cf-valore" type="number" min="0" step="any" inputmode="decimal" value="${esc(el?.valore ?? '')}"></div>
      <div><label for="cf-note">Note <span style="font-weight:400;color:var(--mute)">(facoltativo)</span></label><input id="cf-note" value="${esc(el?.note || '')}" placeholder="Dove si trova il dispositivo, a chi rivolgersi"></div></div>
      <div class="row"><button type="submit" class="btn">${el ? 'Salva modifiche' : 'Sigilla nel Caveau'}</button><button type="button" class="btn sec" id="cf-annulla">Annulla</button></div>`;
    campiPer(tipo, el);
    $('cf-tipo').addEventListener('change', (e) => campiPer(e.target.value));
    $('cf-annulla').addEventListener('click', () => { $('c-ed').hidden = true; $('c-ed').innerHTML = ''; });
    $('cf-titolo').focus();
  }
  function campiPer(tipo, el) {
    let h = CAMPI[tipo].map((c) => campoHtml(c, el?.campi?.[c[0]] || '')).join('');
    if (tipo === 'documento') h = `<label>Documento</label><div class="drop"><input type="file" id="cf-file"><b id="cf-fname">${fileScelto ? esc(fileScelto.nome + ' · ' + kb(fileScelto.dati.length)) : 'Scegli il file: atto, polizza, certificato, foto di un bene'}</b><small>Fino a ${kb(piano().maxFile)}</small></div>` + h;
    $('cf-campi').innerHTML = h;
    const fr = $('cf-frase');
    if (fr) { const chk = () => { const v = C.verificaFrase(fr.value); $('c-chk').innerHTML = !fr.value.trim() ? 'Scrivi le parole separate da spazi.' : v.valida ? `<span class="ok-b">Frase BIP39 valida: ${v.parole} parole, elenco ${v.lingua}.</span>` : `<span class="ko-b">${esc(v.motivo)}</span>`; }; fr.addEventListener('input', chk); chk(); }
    $('c-genpw')?.addEventListener('click', () => { $('cf-password').value = C.generaPassword(20); });
    $('cf-file')?.addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (f.size > piano().maxFile) { avviso('c-msg', 'err', `Il file supera il limite del piano ${esc(piano().nome)} (${kb(piano().maxFile)}).`); return; }
      fileScelto = { nome: f.name, tipo: f.type, dati: new Uint8Array(await f.arrayBuffer()) };
      $('cf-fname').textContent = f.name + ' · ' + kb(f.size);
    });
  }
  $('c-new').addEventListener('click', () => {
    const pl = piano();
    if (V.el.length >= pl.maxCaveau) { avviso('c-msg', 'err', `Il piano ${esc(pl.nome)} custodisce fino a ${pl.maxCaveau} elementi. Attiva una licenza nella scheda Licenza.`); return; }
    apriEditor(null);
  });
  $('c-ed').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      const tipo = modifica?.tipo || $('cf-tipo').value, campi = {};
      for (const inp of $('c-ed').querySelectorAll('[data-k]')) if (inp.value.trim()) campi[inp.dataset.k] = inp.dataset.k === 'frase' ? C.normalizzaFrase(inp.value) : inp.value.trim();
      const el = { id: modifica?.id || C.nuovoId(), tipo, titolo: $('cf-titolo').value.trim(), campi,
        valore: $('cf-valore').value === '' ? null : Number($('cf-valore').value), note: $('cf-note').value.trim(),
        file: tipo === 'documento' ? fileScelto : null, aggiornato: new Date().toLocaleString('it-IT') };
      C.validaElemento(el);
      V.blobs.delete(el.id);
      V.el = modifica ? V.el.map((x) => (x.id === el.id ? el : x)) : [...V.el, el];
      await salvaArchivio();
      $('c-ed').hidden = true; $('c-ed').innerHTML = '';
      avviso('c-msg', 'ok', `<b>${esc(el.titolo)}</b> sigillato nel Caveau.` + (tipo === 'frase' && !C.verificaFrase(el.campi.frase).valida ? ' Attenzione: la frase non supera il controllo BIP39, ricontrolla le parole.' : ''));
      registra(`${modifica ? 'Aggiornato' : 'Aggiunto'} nel Caveau: ${el.titolo}`); render();
    } catch (e) { avviso('c-msg', 'err', esc(e.message)); }
  });

  /* ---------- azioni sugli elementi ---------- */
  $('c-list').addEventListener('click', async (ev) => {
    const b = ev.target.closest('button[data-c]'); if (!b) return;
    const it = b.closest('.it'), e = V.el.find((x) => x.id === it.dataset.id); if (!e) return;
    const a = b.dataset.c;
    if (a === 'apri') { V.aperti.has(e.id) ? (V.aperti.delete(e.id), V.visibili.delete(e.id)) : V.aperti.add(e.id); render(); return; }
    if (a === 'vis') { V.visibili.has(e.id) ? V.visibili.delete(e.id) : V.visibili.add(e.id); render(); return; }
    if (a === 'copia') {
      const s = e.campi[C.TIPI[e.tipo].segreto];
      try { await navigator.clipboard.writeText(s); P.pulisciAppuntiTra(s, 30); b.textContent = 'Copiato per 30 secondi'; } catch { b.textContent = 'Copia non riuscita'; }
      return;
    }
    if (a === 'doc') { await ctx.salva(e.file.nome, e.file.dati, b); return; }
    if (a === 'mod') { apriEditor(e); return; }
    if (a === 'del') {
      if (b.dataset.ok !== '1') { b.dataset.ok = '1'; b.textContent = 'Conferma eliminazione'; return; }
      V.el = V.el.filter((x) => x !== e); await salvaArchivio(); registra('Eliminato dal Caveau: ' + e.titolo); render(); return;
    }
    if (a === 'invia') {
      const dest = ctx.perFp(it.querySelector('[data-c=dest]').value); if (!dest) return;
      const out = PQ.unb64(C.sigilla(e, V.io, dest.parsed));
      await ctx.salva(e.titolo.replace(/[^\w-]+/g, '_') + '.pqc', out, b);
      registra(`Consegnato sigillato "${e.titolo}" a ${dest.nome}`);
    }
  });

  /* ---------- backup ---------- */
  $('c-exp').addEventListener('click', async (ev) => {
    const a = archivio(); if (!a) { avviso('c-msg', 'err', 'Il Caveau è vuoto.'); return; }
    const backup = { formato: 'safepq-caveau-backup-v1', creato: ctx.oggi(), proprietario: a.proprietario, chiavePubblica: V.id.pub, elementi: a.elementi };
    await ctx.salva(`caveau-backup-${ctx.oggi()}.safepq`, new TextEncoder().encode(JSON.stringify(backup)), ev.target);
  });
  $('c-imp').addEventListener('change', async (ev) => {
    const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
    try {
      const b = JSON.parse(await f.text());
      if (b.formato !== 'safepq-caveau-backup-v1') throw new PQ.PQError('Il file non è un backup del Caveau.');
      if (b.proprietario !== V.id.fp) throw new PQ.PQError('Questo backup appartiene a un’altra identità.');
      let nuovi = 0;
      for (const x of b.elementi) { if (V.el.some((e) => e.id === x.id)) continue; V.el.push(C.apri(x.blob, V.io, V.pub)); V.blobs.set(x.id, x.blob); nuovi++; }
      await salvaArchivio(); avviso('c-msg', 'ok', `Backup importato: ${nuovi} elementi nuovi.`); registra('Importato backup del Caveau'); render();
    } catch (e) { avviso('c-msg', 'err', esc(e.message || 'Backup non valido.')); }
  });

  return {
    render,
    aperto: () => !!V.io,
    // Elemento ricevuto da un contatto (scheda Decifra): lo aggiunge al Caveau aperto
    async ricevi(el) {
      if (!V.io) throw new PQ.PQError('Apri prima il tuo Caveau, poi riprova.');
      const pl = piano(); if (V.el.length >= pl.maxCaveau) throw new PQ.PQError(`Il piano ${pl.nome} custodisce fino a ${pl.maxCaveau} elementi.`);
      const nuovo = { ...el, id: V.el.some((e) => e.id === el.id) ? C.nuovoId() : el.id, aggiornato: new Date().toLocaleString('it-IT') };
      delete nuovo.formato;
      V.el.push(nuovo); await salvaArchivio(); render(); return nuovo;
    },
  };
}
