// Schema animato delle fasi crittografiche (SVG disegnato a misura reale)
export function creaSchema(svg, figura, titolo, esc, signal) {
 const S = { route: 'enc' };
const ROUTES = {
 enc: { title:'Percorso di cifratura', nodes:[
  ['doc','Documento','in chiaro'],['x','X25519','classico'],['k','ML-KEM-768','post-quantum'],
  ['h','HKDF-SHA256','unisce i segreti'],['a','AES-256-GCM','cifra i dati'],['s','ML-DSA-65','firma'],['out','File .pqc','sigillato']],
  cols:[['doc'],['x','k'],['h'],['a'],['s'],['out']] },
 dec: { title:'Percorso di decifratura', nodes:[
  ['doc','File .pqc','ricevuto'],['s','ML-DSA-65','verifica firma'],['x','X25519','classico'],['k','ML-KEM-768','post-quantum'],
  ['h','HKDF-SHA256','chiave AES'],['a','AES-256-GCM','apre i dati'],['out','Documento','autentico']],
  cols:[['doc'],['s'],['x','k'],['h'],['a'],['out']] },
};
const ST = {}; // node id -> idle|act|done|err
function setRoute(v){ S.route = v; for (const n of ROUTES[v].nodes) ST[n[0]] = 'idle'; titolo.textContent = ROUTES[v].title; draw(); }

function draw(){
 const W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
 const R = ROUTES[S.route], vert = W < 520, info = Object.fromEntries(R.nodes.map(n => [n[0], n]));
 const cols = R.cols, nC = cols.length, P = {};
 cols.forEach((c, i) => c.forEach((id, j) => {
  const t = i / (nC - 1), lane = c.length === 1 ? 0 : (j === 0 ? -1 : 1);
  P[id] = vert ? [W/2 + lane*Math.max(40, Math.min(120, W/2 - 124)), 30 + t*(H-80)] : [50 + t*(W-100), H/2 - 10 + lane*Math.min(H*0.3, 90)];
 }));
 const r = vert ? 18 : Math.max(17, Math.min(24, W/36));
 const col = (s) => s === 'done' ? 'var(--sky)' : s === 'act' ? 'var(--or)' : s === 'err' ? 'var(--bad)' : 'var(--panel)';
 let h = '';
 for (let i = 0; i < nC - 1; i++) for (const a of cols[i]) for (const b of cols[i+1]){
  const [x1,y1] = P[a], [x2,y2] = P[b], on = ST[a] === 'done' && ST[b] !== 'idle';
  const d = vert ? `M${x1},${y1} C${x1},${(y1+y2)/2} ${x2},${(y1+y2)/2} ${x2},${y2}` : `M${x1},${y1} C${(x1+x2)/2},${y1} ${(x1+x2)/2},${y2} ${x2},${y2}`;
  h += `<path d="${d}" fill="none" stroke="${on ? 'var(--sky)' : 'var(--line)'}" stroke-width="${on ? 4 : 2}"/>`;
 }
 const lab = 'paint-order:stroke;stroke:var(--bg);stroke-width:4px';
 for (const id in P){
  const [x,y] = P[id], s = ST[id], [, name, sub] = info[id], sq = id === 'doc' || id === 'out';
  const st = s === 'idle' ? 'var(--line)' : col(s);
  h += `<g class="${s === 'act' ? 'act' : ''}">` + (sq ? `<rect x="${x-r}" y="${y-r}" width="${2*r}" height="${2*r}" rx="6" fill="${col(s)}" stroke="${st}" stroke-width="2"/>` : `<circle cx="${x}" cy="${y}" r="${r}" fill="${col(s)}" stroke="${st}" stroke-width="2"/>`);
  const mark = s === 'done' ? '✓' : s === 'err' ? '✕' : '';
  if (mark) h += `<text x="${x}" y="${y+6}" text-anchor="middle" font-size="17" font-weight="700" fill="${s === 'err' ? '#fff' : 'var(--bg)'}">${mark}</text>`;
  h += '</g>';
  const lane = id === 'x' || id === 'k';
  let tx = x, ty = y + r + 18, an = 'middle';
  if (vert && !lane){ tx = x + r + 10; ty = y - 1; an = 'start'; }
  if (vert && lane){ tx = id === 'x' ? x - r - 6 : x + r + 6; ty = y - 1; an = id === 'x' ? 'end' : 'start'; }
  if (!vert && id === 'x') ty = y - r - 26;
  h += `<text x="${tx}" y="${ty}" text-anchor="${an}" font-size="${vert && lane ? 13 : 14}" font-weight="600" fill="var(--ink)" style="${lab}">${esc(name)}</text>`;
  h += `<text x="${tx}" y="${ty+17}" text-anchor="${an}" font-size="13" fill="var(--mute)" style="${lab}">${esc(sub)}</text>`;
 }
 svg.innerHTML = h;
}
const ro = new ResizeObserver(draw); ro.observe(figura);
signal?.addEventListener('abort', () => ro.disconnect());
const tick = () => new Promise(r => setTimeout(r, 260));
async function step(id, fn){ ST[id] = 'act'; draw(); await tick(); try { const v = await fn(); ST[id] = 'done'; draw(); return v; } catch(e){ ST[id] = 'err'; draw(); throw e; } }
 return { setRoute, step, draw, ST, ROUTES };
}
