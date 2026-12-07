import React, { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";

// Pagina di vendita di Safe PQ. I pulsanti di prova aprono la pagina SafePQApp;
// i pulsanti "Acquista" mostrano per ora un avviso: vanno collegati al sistema di pagamento.
const APP = createPageUrl("SafePQApp");
const FONTS = "https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700&family=Inter:wght@400;500;600&display=swap";
const CSS = ".spq{color-scheme:light;--bg:light-dark(#ffffff,#0b1726);--ink:light-dark(#10223a,#e6eef6);--mute:light-dark(#4d6178,#9db0c4);--sky:#4fb3e8;--skyd:light-dark(#4fb3e8,#14395a);--deep:#10223a;--or:#ff7a1a;--line:light-dark(#d4e2ee,#24405e);--panel:light-dark(#f2f8fc,#102238);--sk2:light-dark(#d9effb,#16304b)}\n.spq,.spq *{box-sizing:border-box;min-width:0}\n.spq{scroll-padding-top:76px}\n.spq{margin:0}\n.spq{background:var(--bg);color:var(--ink);font:17px/1.6 Inter,system-ui,sans-serif;overflow-x:clip}\n.spq h1,.spq h2,.spq h3{font-family:Outfit,Inter,sans-serif;font-weight:700;letter-spacing:-.02em;line-height:1.05;margin:0;text-wrap:balance}\n.spq a{color:inherit}\n.spq .band{padding-block:clamp(48px,7vw,96px);padding-left:max(5vw,16px,env(safe-area-inset-left,0px));padding-right:max(5vw,16px,env(safe-area-inset-right,0px))}\n.spq .wrap{max-width:1180px;margin:0 auto}\n.spq .btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:50px;padding:0 24px;border-radius:10px;border:0;font:600 17px Inter,sans-serif;cursor:pointer;text-decoration:none;white-space:nowrap}\n.spq .btn.o{background:var(--or);color:#10223a}\n.spq .btn.d{background:var(--deep);color:#fff}\n.spq .btn.g{background:transparent;color:inherit;border:1.5px solid currentColor}\n.spq .btn:focus-visible,.spq a:focus-visible,.spq summary:focus-visible{outline:3px solid var(--or);outline-offset:3px}\n.spq .btn:hover{filter:brightness(1.06)}\n.spq nav{position:sticky;top:0;z-index:5;background:var(--skyd);color:var(--deep)}\n.spq nav .wrap{display:flex;align-items:center;gap:20px;min-height:68px;flex-wrap:wrap;padding-block:8px}\n.spq .logo{display:flex;align-items:center;gap:10px;font:700 22px Outfit,sans-serif;text-decoration:none}\n.spq .logo svg{width:34px;height:34px}\n.spq .links{display:flex;gap:4px 22px;margin-left:auto;flex-wrap:wrap;font-weight:500;font-size:16px}\n.spq .links a{text-decoration:none;padding:10px 0}\n.spq .links a:hover{text-decoration:underline}\n.spq nav .btn{min-height:44px;padding:0 18px;font-size:16px}\n.spq .hero{background:var(--skyd);color:var(--deep);padding-bottom:0;overflow:hidden}\n.spq .hero h1{font-size:clamp(38px,5.6vw,64px);max-width:17ch}\n.spq .hero .lead{font-size:clamp(17px,1.6vw,20px);max-width:58ch;margin:18px 0 26px}\n.spq .cta{display:flex;flex-wrap:wrap;gap:12px;align-items:center}\n.spq .os{font-size:15px;margin-top:12px;opacity:.9}\n.spq .stage{position:relative;margin-top:clamp(36px,5vw,56px);display:grid;place-items:center}\n.spq .win{width:min(100%,980px);background:var(--bg);color:var(--ink);border-radius:14px 14px 0 0;box-shadow:0 -1px 0 rgba(16,34,58,.12),0 30px 60px rgba(16,34,58,.25);overflow:hidden}\n.spq .bar{display:flex;align-items:center;gap:8px;padding:10px 14px;background:light-dark(#e9f1f7,#132a42);font-size:13px;color:var(--mute)}\n.spq .bar i{width:12px;height:12px;border-radius:50%;background:#f26b5b}\n.spq .bar i+i{background:#f6c044}\n.spq .bar i+i+i{background:#55c26a}\n.spq .bar span{margin-left:10px}\n.spq .ahead{background:var(--sky);color:var(--deep);padding:16px 22px 0}\n.spq .ahead b{font:700 22px Outfit,sans-serif}\n.spq .tabs{display:flex;gap:2px;margin-top:12px;font-weight:600;font-size:14px}\n.spq .tabs span{padding:9px 16px;border-radius:8px 8px 0 0}\n.spq .tabs span:first-child{background:var(--bg);color:var(--ink)}\n.spq .abody{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,7fr);gap:22px;padding:22px}\n.spq .form{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:16px;font-size:14px}\n.spq .form b{display:block;font:600 18px Outfit,sans-serif;margin-bottom:10px}\n.spq .field{margin-bottom:10px}\n.spq .field small{display:block;font-weight:600;color:var(--mute);font-size:13px;margin-bottom:4px}\n.spq .field div{border:1px solid var(--line);border-radius:7px;padding:8px 10px;background:var(--bg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.spq .go{background:var(--or);color:#10223a;font-weight:600;border-radius:7px;padding:9px 12px;display:inline-block;margin-top:4px}\n.spq .ok{margin-top:12px;border:1px solid #2e9a62;background:light-dark(#e8f6ee,#123327);border-radius:7px;padding:8px 10px}\n.spq .fig{position:relative;min-height:260px}\n.spq .fig>svg{position:absolute;inset:0;width:100%;height:100%}\n.spq .chip{position:absolute;right:max(2vw,8px);top:-18px;background:var(--deep);color:#fff;border-radius:12px;padding:14px 16px;display:flex;gap:12px;align-items:center;box-shadow:0 14px 30px rgba(16,34,58,.3);font-size:14px}\n.spq .chip svg{width:34px;height:40px;flex:none}\n.spq .chip b{display:block;font-size:15px}\n.spq .strip{background:var(--deep);color:#fff;padding-block:28px}\n.spq .strip .wrap{display:grid;grid-template-columns:repeat(auto-fit,minmax(11em,1fr));gap:18px 28px}\n.spq .strip b{display:block;font:700 24px Outfit,sans-serif;color:var(--sky)}\n.spq .strip span{font-size:15px;color:#c8d6e4}\n.spq .kick{color:var(--or);font-weight:600;margin:0 0 10px}\n.spq .sec h2{font-size:clamp(32px,4vw,46px);max-width:22ch}\n.spq .sec .intro{max-width:62ch;color:var(--mute);margin:14px 0 0}\n.spq .split{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:clamp(28px,5vw,64px);align-items:center}\n.spq .tl{position:relative;min-height:300px}\n.spq .tl>svg{position:absolute;inset:0;width:100%;height:100%}\n.spq .steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:28px;margin-top:40px;counter-reset:s}\n.spq .step svg{width:100%;height:auto;display:block;border-radius:12px;background:#e8f4fb;border:1px solid var(--line)}\n.spq .step h3{font-size:22px;margin:16px 0 6px}\n.spq .step p{margin:0;color:var(--mute);font-size:16px}\n.spq .feat{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 48px;margin-top:36px}\n.spq .feat div{display:grid;grid-template-columns:44px minmax(0,1fr);gap:14px;padding:20px 0;border-top:1px solid var(--line)}\n.spq .feat svg{width:40px;height:40px}\n.spq .feat svg [fill=\"#10223a\"]{fill:var(--ink)}\n.spq .feat svg [stroke=\"#10223a\"]{stroke:var(--ink)}\n.spq .feat h3{font-size:20px;margin-bottom:4px}\n.spq .feat p{margin:0;color:var(--mute);font-size:16px}\n.spq .who{background:var(--panel)}\n.spq .who .grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:28px;margin-top:34px}\n.spq .who h3{font-size:22px;margin-bottom:8px}\n.spq .who ul{margin:0;padding-left:18px;color:var(--mute);font-size:16px}\n.spq .who li{margin-bottom:6px}\n.spq .who .tag{display:inline-block;background:var(--sky);color:var(--deep);font-weight:600;font-size:14px;border-radius:6px;padding:3px 10px;margin-bottom:12px}\n.spq .vault{background:var(--deep);color:#fff}\n.spq .vault .intro{color:#c8d6e4}\n.spq .vault .kick{color:var(--or)}\n.spq .vlist{list-style:none;padding:0;margin:22px 0 0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 24px;font-size:16px;color:#e6eef6}\n.spq .vlist li{padding-left:22px;position:relative}\n.spq .vlist li::before{content:\"\";position:absolute;left:0;top:9px;width:10px;height:10px;border-radius:3px;background:var(--sky)}\n.spq .vcard{background:#fff;color:#10223a;border-radius:14px;box-shadow:0 24px 50px rgba(0,0,0,.35);overflow:hidden}\n.spq .vcard .vh{background:#4fb3e8;padding:16px 20px}\n.spq .vcard .vh b{font:700 20px Outfit,sans-serif;display:block}\n.spq .vcard .vh span{font-size:14px}\n.spq .vrow{display:grid;grid-template-columns:minmax(0,1fr) max-content;gap:2px 14px;padding:14px 20px;border-top:1px solid #d4e2ee;align-items:center}\n.spq .vrow b{font-size:16px}\n.spq .vrow small{color:#4d6178;font-size:14px}\n.spq .vrow .val{font:700 17px Outfit,sans-serif;white-space:nowrap;text-align:right}\n.spq .vty{display:inline-block;font-size:12px;font-weight:600;border-radius:5px;padding:2px 7px;margin-right:8px;background:#d9effb}\n.spq .vty.o{background:#ff7a1a}\n.spq .okg{color:#1d7a4c;font-weight:600}\n.spq .words{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;padding:4px 20px 16px;margin:0;list-style:none;counter-reset:w;font:13px ui-monospace,Menlo,monospace}\n.spq .words li{counter-increment:w;background:#f2f8fc;border:1px solid #d4e2ee;border-radius:5px;padding:4px 6px;white-space:nowrap;overflow:hidden}\n.spq .words li::before{content:counter(w) \". \";color:#4d6178}\n.spq .vfoot{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;background:#f2f8fc;padding:12px 20px;font-size:14px}\n.spq .vfoot b{font:700 18px Outfit,sans-serif}\n@media(max-width:700px){.spq .vlist{grid-template-columns:minmax(0,1fr)}\n.spq .words{grid-template-columns:repeat(3,minmax(0,1fr))}}\n.spq .plans{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;margin-top:36px;align-items:stretch}\n.spq .plan{border:1px solid var(--line);border-radius:14px;padding:24px 20px;display:flex;flex-direction:column;background:var(--bg)}\n.spq .plan.star{background:var(--deep);color:#fff;border-color:var(--deep);position:relative}\n.spq .plan.star .pm,.spq .plan.star li{color:#c8d6e4}\n.spq .plan .best{position:absolute;top:-13px;left:20px;background:var(--or);color:#10223a;font-weight:600;font-size:13px;border-radius:6px;padding:3px 10px}\n.spq .plan h3{font-size:22px}\n.spq .plan .pr{font:700 clamp(36px,4vw,46px)/1 Outfit,sans-serif;margin:16px 0 4px;white-space:nowrap}\n.spq .plan .pr small{font:500 16px Inter,sans-serif}\n.spq .pm{color:var(--mute);font-size:14px;min-height:2.6em}\n.spq .plan ul{list-style:none;padding:0;margin:16px 0 22px;font-size:15px;flex:1}\n.spq .plan li{padding:7px 0 7px 26px;border-top:1px solid color-mix(in srgb,currentColor 14%,transparent);position:relative}\n.spq .plan li::before{content:\"\";position:absolute;left:2px;top:13px;width:12px;height:7px;border-left:2.5px solid var(--sky);border-bottom:2.5px solid var(--sky);transform:rotate(-45deg)}\n.spq .plan .btn{width:100%}\n.spq .free{margin-top:22px;display:flex;gap:14px;align-items:center;flex-wrap:wrap;font-size:16px}\n.spq .free b{background:var(--sky);color:var(--deep);border-radius:6px;padding:3px 10px}\n.spq .note{color:var(--mute);font-size:14px;margin-top:10px}\n.spq .faq{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,7fr);gap:clamp(28px,5vw,64px)}\n.spq details{border-top:1px solid var(--line);padding:4px 0}\n.spq details:last-child{border-bottom:1px solid var(--line)}\n.spq summary{cursor:pointer;font:600 18px Inter,sans-serif;min-height:56px;display:flex;align-items:center;justify-content:space-between;gap:16px;list-style:none}\n.spq summary::-webkit-details-marker{display:none}\n.spq summary::after{content:\"+\";font:500 26px Outfit,sans-serif;color:var(--or);flex:none}\n.spq details[open] summary::after{content:\"−\"}\n.spq details p{margin:0 0 18px;color:var(--mute);max-width:64ch}\n.spq .close{background:var(--sky);color:var(--deep);text-align:left}\n.spq .close .wrap{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:24px;align-items:center}\n.spq .close h2{font-size:clamp(30px,4vw,44px);max-width:20ch}\n.spq .close p{margin:10px 0 0;max-width:52ch}\n.spq footer{background:var(--deep);color:#c8d6e4;font-size:15px}\n.spq footer .wrap{display:grid;grid-template-columns:minmax(0,2fr) repeat(2,minmax(0,1fr));gap:28px}\n.spq footer b{color:#fff;display:block;margin-bottom:8px}\n.spq footer a{display:block;text-decoration:none;padding:4px 0}\n.spq footer a:hover{text-decoration:underline}\n.spq .legal{border-top:1px solid #24405e;margin-top:32px;padding-top:18px;font-size:13px;color:#9db0c4}\n.spq .toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%) translateY(20px);opacity:0;background:var(--deep);color:#fff;padding:14px 20px;border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.3);font-size:16px;transition:.25s;pointer-events:none;max-width:calc(100vw - 32px);z-index:9}\n.spq .toast.on{opacity:1;transform:translateX(-50%)}\n@media(max-width:980px){.spq .plans{grid-template-columns:repeat(2,minmax(0,1fr));row-gap:28px}}\n@media(max-width:900px){.spq .split,.spq .faq{grid-template-columns:minmax(0,1fr)}\n.spq .abody{grid-template-columns:minmax(0,1fr)}\n.spq .form{display:none}\n.spq .who .grid,.spq .steps{grid-template-columns:minmax(0,1fr)}\n.spq .step{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:18px;align-items:center}\n.spq .step h3{margin-top:0}}\n@media(max-width:700px){.spq .links{display:none}\n.spq .feat{grid-template-columns:minmax(0,1fr)}\n.spq .close .wrap,.spq footer .wrap{grid-template-columns:minmax(0,1fr)}}\n@media(max-width:560px){.spq .plans{grid-template-columns:minmax(0,1fr)}\n.spq .step{grid-template-columns:minmax(0,1fr)}\n.spq .chip{position:relative;right:auto;top:auto;margin:0 0 14px;justify-self:start}\n.spq .stage{display:flex;flex-direction:column}\n.spq .fig{min-height:420px}}\n@media(prefers-reduced-motion:reduce){.spq,.spq *{transition:none!important;animation:none!important}}\n@keyframes travel{from{offset-distance:0%}to{offset-distance:100%}}\n.spq .token{offset-path:var(--p);animation:travel 4.5s ease-in-out infinite}\n.spq section,.spq header{scroll-margin-top:76px}";

// Disegni (schema delle chiavi, linea del tempo) e avvisi dei pulsanti
function avviaGrafica(root) {
  const $ = (id) => root.querySelector("#" + id);
  
  /* finestra dell'app: percorso delle chiavi */
  const svg = $('route');
  const NODES = [['doc','Documento'],['x','X25519'],['k','ML-KEM-768'],['h','HKDF'],['a','AES-256'],['s','ML-DSA-65'],['out','File .pqc']];
  const COLS = [['doc'],['x','k'],['h'],['a'],['s'],['out']];
  function drawRoute(){
   const W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
   const vert = W < 470, P = {}, n = COLS.length, name = Object.fromEntries(NODES);
   COLS.forEach((c, i) => c.forEach((id, j) => { const t = i/(n-1), lane = c.length === 1 ? 0 : (j ? 1 : -1);
    P[id] = vert ? [W/2 + lane*Math.min(96, W/2 - 100), 26 + t*(H - 70)] : [44 + t*(W - 88), H/2 - 8 + lane*Math.min(H*.3, 70)]; }));
   const r = vert ? 15 : Math.max(15, Math.min(21, W/34));
   let h = '', paths = [];
   for (let i = 0; i < n-1; i++) for (const a of COLS[i]) for (const b of COLS[i+1]){
    const [x1,y1] = P[a], [x2,y2] = P[b];
    const d = vert ? `M${x1},${y1} C${x1},${(y1+y2)/2} ${x2},${(y1+y2)/2} ${x2},${y2}` : `M${x1},${y1} C${(x1+x2)/2},${y1} ${(x1+x2)/2},${y2} ${x2},${y2}`;
    h += `<path d="${d}" fill="none" stroke="#4fb3e8" stroke-width="3.5"/>`;
   }
   const lab = 'paint-order:stroke;stroke:var(--bg);stroke-width:4px';
   for (const id in P){ const [x,y] = P[id], sq = id === 'doc' || id === 'out';
    h += sq ? `<rect x="${x-r}" y="${y-r}" width="${2*r}" height="${2*r}" rx="5" fill="${id === 'out' ? '#ff7a1a' : '#4fb3e8'}"/>` : `<circle cx="${x}" cy="${y}" r="${r}" fill="#4fb3e8"/>`;
    h += `<path d="M${x-6},${y} l4,4 l8,-9" fill="none" stroke="#10223a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    const lane = id === 'x' || id === 'k';
    let tx = x, ty = y + r + 17, an = 'middle';
    if (!vert && id === 'x') ty = y - r - 9;
    if (vert){ if (lane){ tx = id === 'x' ? x - r - 6 : x + r + 6; ty = y + 5; an = id === 'x' ? 'end' : 'start'; } else { tx = x + r + 9; ty = y + 5; an = 'start'; } }
    h += `<text x="${tx}" y="${ty}" text-anchor="${an}" font-size="13" font-weight="600" fill="var(--ink)" style="${lab}">${name[id]}</text>`;
   }
   const main = vert ? `M${P.doc[0]},${P.doc[1]} V${P.out[1]}` : `M${P.doc[0]},${P.doc[1]} C${(P.doc[0]+P.x[0])/2},${P.doc[1]} ${(P.doc[0]+P.x[0])/2},${P.k[1]} ${P.k[0]},${P.k[1]} C${(P.k[0]+P.h[0])/2},${P.k[1]} ${(P.k[0]+P.h[0])/2},${P.h[1]} ${P.h[0]},${P.h[1]} L${P.out[0]},${P.out[1]}`;
   h += `<circle r="6" fill="#ff7a1a" class="token" style="--p:path('${main}')"/>`;
   svg.innerHTML = h;
  }
  const roR = new ResizeObserver(drawRoute); roR.observe(svg);
  
  /* linea del tempo */
  const tl = $('tl');
  function drawTl(){
   const W = tl.clientWidth, H = tl.clientHeight; if (!W) return;
   const y0 = 2026, y1 = 2036, m = { l: 12, r: 16 }, X = (y) => m.l + (y - y0) / (y1 - y0) * (W - m.l - m.r);
   const narrow = W < 460, rowA = H * .34, rowB = H * .72, bar = 30;
   const st = 'paint-order:stroke;stroke:var(--bg);stroke-width:4px';
   let h = '';
   for (let y = y0; y <= y1; y += narrow ? 2 : 1) h += `<text x="${X(y)}" y="${H - 6}" text-anchor="middle" font-size="13" fill="var(--mute)">${y}</text>`;
   h += `<line x1="${m.l}" x2="${W - m.r}" y1="${H - 26}" y2="${H - 26}" stroke="var(--line)" stroke-width="2"/>`;
   // zona quantistica
   h += `<rect x="${X(2030)}" y="12" width="${X(2036) - X(2030)}" height="${H - 46}" fill="#ff7a1a" opacity=".1" rx="6"/>`;
   h += `<text x="${X(2030) + 8}" y="32" font-size="13" font-weight="600" fill="var(--ink)" style="${st}">${narrow ? 'Computer quantistici' : 'Possibile arrivo dei computer quantistici'}</text>`;
   // cifratura tradizionale
   h += `<text x="${m.l}" y="${rowA - bar/2 - 10}" font-size="14" font-weight="600" fill="var(--ink)" style="${st}">Cifratura tradizionale</text>`;
   h += `<rect x="${X(2026)}" y="${rowA - bar/2}" width="${X(2031) - X(2026)}" height="${bar}" rx="6" fill="var(--sk2)"/>`;
   h += `<rect x="${X(2031)}" y="${rowA - bar/2}" width="${X(2036) - X(2031)}" height="${bar}" rx="6" fill="#ff7a1a"/>`;
   h += `<text x="${X(2031) + 10}" y="${rowA + 5}" font-size="13" font-weight="600" fill="#10223a">${narrow ? 'A rischio' : 'File archiviati ora: a rischio'}</text>`;
   // safe pq
   h += `<text x="${m.l}" y="${rowB - bar/2 - 10}" font-size="14" font-weight="600" fill="var(--ink)" style="${st}">Con Safe PQ</text>`;
   h += `<rect x="${X(2026)}" y="${rowB - bar/2}" width="${X(2036) - X(2026)}" height="${bar}" rx="6" fill="#4fb3e8"/>`;
   h += `<text x="${X(2026) + 10}" y="${rowB + 5}" font-size="13" font-weight="600" fill="#10223a">${narrow ? 'Sigillato' : 'Sigillato, oggi e dopo il 2030'}</text>`;
   h += `<circle cx="${X(2026)}" cy="${H - 26}" r="6" fill="var(--ink)"/>`;
   tl.innerHTML = h;
  }
  const roT = new ResizeObserver(drawTl); roT.observe(tl);
  
  /* pulsanti non ancora collegati */
  const MSG = { download: 'Il download della prova sarà disponibile a breve.', privato: "L'acquisto online del piano Privato sarà attivo a breve.",
   professionista: "L'acquisto online del piano Professionista sarà attivo a breve.", azienda: "L'acquisto online del piano Azienda sarà attivo a breve." };
  let tt;
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-cta]'); if (!b) return;
   const t = $('toast'); t.textContent = MSG[b.dataset.cta]; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); });
  return () => { roR.disconnect(); roT.disconnect(); clearTimeout(tt); };
}

export default function SafePQ() {
  const ref = useRef(null);
  useEffect(() => {
    if (!document.querySelector("link[data-safepq-fonts]")) {
      const l = Object.assign(document.createElement("link"), { rel: "stylesheet", href: FONTS });
      l.dataset.safepqFonts = "1";
      document.head.append(l);
    }
    return avviaGrafica(ref.current);
  }, []);
  return (
    <div className="spq" ref={ref}>
      <style>{CSS}</style>
      <div>
        <nav aria-label="Principale">
          <div className="wrap">
            <a className="logo" href="#top" aria-label="Safe PQ, inizio pagina"><svg viewBox="0 0 64 64" aria-hidden="true"><rect x={2} y={2} width={60} height={60} rx={14} fill="#10223a" /><path d="M22 29v-7a10 10 0 0 1 20 0v7" fill="none" stroke="#4fb3e8" strokeWidth={5} strokeLinecap="round" /><rect x={16} y={28} width={32} height={24} rx={5} fill="#4fb3e8" /><circle cx={32} cy={38} r={4} fill="#ff7a1a" /><rect x="30.5" y={39} width={3} height={7} rx="1.5" fill="#ff7a1a" /></svg>Safe PQ</a>
            <div className="links"><a href="#perche">Perché ora</a><a href="#come">Come funziona</a><a href="#caveau">Caveau</a><a href="#prezzi">Prezzi</a><a href="#domande">Domande</a></div>
            <Link className="btn d" to={APP}>Prova gratis</Link>
          </div>
        </nav>
        <header className="hero band" id="top">
          <div className="wrap">
            <h1>I tuoi documenti al sicuro, anche dai computer quantistici</h1>
            <p className="lead">Safe PQ cifra e firma contratti, progetti e preventivi con i nuovi standard NIST post-quantistici, e custodisce nel suo Caveau frasi di recupero crypto, password e documenti di valore.</p>
            <div className="cta"><Link className="btn o" to={APP}>Prova gratis online</Link><a className="btn g" href="#prezzi">Vedi i prezzi</a></div>
            <p className="os">Online nel browser o installata su Windows, macOS e Linux. Funziona senza connessione: nessun file lascia il tuo computer.</p>
            <div className="stage">
              <div className="chip" aria-hidden="true"><svg viewBox="0 0 34 40"><path d="M3 3h19l9 9v25H3z" fill="#4fb3e8" /><path d="M22 3v9h9" fill="#9fd6f4" /><rect x={9} y={20} width={16} height={12} rx="2.5" fill="#10223a" /><path d="M12 20v-3a5 5 0 0 1 10 0v3" fill="none" stroke="#10223a" strokeWidth="2.5" /></svg><span><b>contratto.pdf.pqc</b>sigillato e firmato</span></div>
              <div className="win" role="img" aria-label="La finestra di Safe PQ mentre cifra un contratto per un cliente">
                <div className="bar"><i /><i /><i /><span>Safe PQ</span></div>
                <div className="ahead"><b>Safe PQ</b><div className="tabs"><span>Cifra</span><span>Decifra</span><span>Chiavi</span><span>Licenza</span></div></div>
                <div className="abody">
                  <div className="form"><b>Cifra e firma</b>
                    <div className="field"><small>Firma come</small><div>Studio Tecnico Rossi</div></div>
                    <div className="field"><small>Destinatario</small><div>Condominio Le Querce</div></div>
                    <div className="field"><small>Documento</small><div>contratto.pdf · 2,4 MB</div></div>
                    <span className="go">Cifra e firma</span>
                    <div className="ok">Sigillato per Condominio Le Querce.</div>
                  </div>
                  <div className="fig" id="fig"><svg id="route" /></div>
                </div>
              </div>
            </div>
          </div>
        </header>
        <section className="strip" aria-label="Standard usati">
          <div className="wrap">
            <div><b>ML-KEM-768</b><span>scambio di chiavi, standard NIST FIPS 203</span></div>
            <div><b>ML-DSA-65</b><span>firma digitale, standard NIST FIPS 204</span></div>
            <div><b>AES-256</b><span>cifratura del contenuto</span></div>
            <div><b>0 byte</b><span>inviati in rete: tutto resta sul tuo computer</span></div>
          </div>
        </section>
        <section className="band sec" id="perche">
          <div className="wrap split">
            <div>
              <p className="kick">Perché proteggersi adesso</p>
              <h2>Chi intercetta oggi i tuoi file potrà leggerli domani</h2>
              <p className="intro">RSA e le curve ellittiche, che proteggono oggi email, PEC e allegati, saranno violabili da un computer quantistico abbastanza grande. Chi raccoglie ora i dati cifrati può conservarli e aprirli più avanti: si chiama <em>harvest now, decrypt later</em>.</p>
              <p className="intro">Per questo il NIST ha pubblicato nel 2024 i nuovi standard e prevede di dismettere RSA ed ECC entro il 2035. Contratti, progetti e dati sanitari devono restare riservati per anni: vanno protetti da subito.</p>
            </div>
            <div className="tl"><svg id="tl" role="img" aria-label="Linea del tempo: un documento intercettato nel 2026 con la cifratura tradizionale diventa leggibile quando arrivano i computer quantistici; con Safe PQ resta sigillato" /></div>
          </div>
        </section>
        <section className="band sec" id="come" style={{paddingTop: 0}}>
          <div className="wrap">
            <p className="kick">Come funziona</p>
            <h2>Tre passi, nessuna competenza tecnica</h2>
            <div className="steps">
              <div className="step"><svg viewBox="0 0 360 200" aria-hidden="true"><rect x={110} y={40} width={140} height={120} rx={14} fill="#10223a" /><circle cx={180} cy={86} r={22} fill="#4fb3e8" /><path d="M140 146a40 30 0 0 1 80 0" fill="#4fb3e8" /><rect x={212} y={104} width={64} height={48} rx={8} fill="#ff7a1a" /><path d="M226 104v-10a18 18 0 0 1 36 0v10" fill="none" stroke="#ff7a1a" strokeWidth={7} /></svg>
                <div><h3>1. Crea la tua identità</h3><p>Safe PQ genera le tue chiavi e le protegge con una password che conosci solo tu.</p></div></div>
              <div className="step"><svg viewBox="0 0 360 200" aria-hidden="true"><rect x={40} y={60} width={96} height={80} rx={12} fill="#10223a" /><rect x={224} y={60} width={96} height={80} rx={12} fill="#10223a" /><path d="M146 88h62m-14-12 14 12-14 12M214 116h-62m14-12-14 12 14 12" fill="none" stroke="#4fb3e8" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" /><text x={88} y={107} textAnchor="middle" fontFamily="Inter" fontWeight={600} fontSize={20} fill="#4fb3e8">.pub</text><text x={272} y={107} textAnchor="middle" fontFamily="Inter" fontWeight={600} fontSize={20} fill="#4fb3e8">.pub</text></svg>
                <div><h3>2. Scambia la chiave pubblica</h3><p>Mandi ai tuoi contatti il file .pub e ricevi il loro. Confrontate l'impronta a voce: è la vostra garanzia.</p></div></div>
              <div className="step"><svg viewBox="0 0 360 200" aria-hidden="true"><path d="M60 40h88l30 30v90H60z" fill="#4fb3e8" /><path d="M148 40v30h30" fill="#9fd6f4" /><rect x={88} y={98} width={64} height={48} rx={8} fill="#10223a" /><path d="M102 98v-10a18 18 0 0 1 36 0v10" fill="none" stroke="#10223a" strokeWidth={7} /><path d="M200 100h70" stroke="#ff7a1a" strokeWidth={7} strokeLinecap="round" strokeDasharray="2 14" /><circle cx={296} cy={100} r={28} fill="#10223a" /><path d="M284 100l9 9 17-19" fill="none" stroke="#4fb3e8" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" /></svg>
                <div><h3>3. Cifra, firma e invia</h3><p>Trascini il file, scegli il destinatario e lo mandi come vuoi: email, PEC, chiavetta. Lui verifica la firma e lo apre.</p></div></div>
            </div>
          </div>
        </section>
        <section className="band sec" style={{paddingTop: 0}}>
          <div className="wrap">
            <p className="kick">Cosa ottieni</p>
            <h2>Protezione da specialisti, semplice come allegare un file</h2>
            <div className="feat">
              <div><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 6 9v10c0 9 6 15 14 18 8-3 14-9 14-18V9z" fill="#4fb3e8" /><path d="m13 20 5 5 9-10" fill="none" stroke="#10223a" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></svg><span><h3>Sicurezza ibrida</h3><p>Ogni file combina un algoritmo classico e uno post-quantistico: per aprirlo andrebbero violati entrambi.</p></span></div>
              <div><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 30c6-2 8-14 14-14s4 10 10 8" fill="none" stroke="#ff7a1a" strokeWidth="3.5" strokeLinecap="round" /><path d="M6 34h28" stroke="#10223a" strokeWidth={3} strokeLinecap="round" /></svg><span><h3>Firma che non si falsifica</h3><p>Il destinatario sa chi ha mandato il file. Se qualcuno cambia anche un solo bit, Safe PQ lo blocca.</p></span></div>
              <div><svg viewBox="0 0 40 40" aria-hidden="true"><rect x={5} y={8} width={30} height={20} rx={3} fill="#10223a" /><path d="M14 34h12M20 28v6" stroke="#10223a" strokeWidth={3} strokeLinecap="round" /><path d="m12 18 16 0" stroke="#4fb3e8" strokeWidth={3} strokeLinecap="round" /><path d="M5 34 35 4" stroke="#ff7a1a" strokeWidth={3} strokeLinecap="round" /></svg><span><h3>Niente cloud, niente account</h3><p>Cifratura e chiavi restano sul tuo computer. Safe PQ non si collega a internet e non raccoglie dati.</p></span></div>
              <div><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 4h17l7 7v25H8z" fill="#4fb3e8" /><path d="M14 22h12M14 28h8" stroke="#10223a" strokeWidth={3} strokeLinecap="round" /></svg><span><h3>Qualsiasi file o messaggio</h3><p>PDF, DWG, fogli di calcolo, foto. Oppure un messaggio breve da incollare in una email o in chat.</p></span></div>
              <div><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx={20} cy={20} r={15} fill="#4fb3e8" /><path d="M14 20h12M20 14v12" stroke="#10223a" strokeWidth="3.5" strokeLinecap="round" /></svg><span><h3>Chi riceve non paga</h3><p>Aprire i file ricevuti è sempre gratuito: i tuoi clienti scaricano la prova e leggono i tuoi documenti.</p></span></div>
              <div><svg viewBox="0 0 40 40" aria-hidden="true"><rect x={6} y={16} width={28} height={20} rx={4} fill="#10223a" /><path d="M12 16v-4a8 8 0 0 1 16 0v4" fill="none" stroke="#10223a" strokeWidth="3.5" /><circle cx={20} cy={26} r={3} fill="#ff7a1a" /></svg><span><h3>Chiave protetta da password</h3><p>Anche se rubano il tuo computer, la chiave privata è cifrata e inutilizzabile senza la tua password.</p></span></div>
            </div>
          </div>
        </section>
        <section className="band sec vault" id="caveau">
          <div className="wrap split">
            <div>
              <p className="kick">Novità: il Caveau</p>
              <h2>Custodisci crypto e tutto ciò che ha valore</h2>
              <p className="intro">Chi possiede la frase di recupero possiede i fondi. Safe PQ la sigilla con la tua identità post-quantistica, insieme a chiavi, password e documenti importanti. Niente cloud: resta sul tuo computer.</p>
              <ul className="vlist">
                <li>Frasi di recupero dei wallet, con controllo BIP39 degli errori di battitura</li>
                <li>Chiavi private e indirizzi</li>
                <li>Password, codici e PIN</li>
                <li>Atti, polizze e certificati</li>
                <li>Valore stimato di ogni bene, con il totale</li>
                <li>Consegna sigillata a un erede o a un socio</li>
              </ul>
              <p className="intro">Le criptovalute restano sulla blockchain: il Caveau protegge l'accesso ai tuoi fondi, non sostituisce il tuo wallet.</p>
            </div>
            <div className="vcard" role="img" aria-label="Il Caveau di Safe PQ con una frase di recupero Bitcoin verificata, una polizza e un accesso bancario">
              <div className="vh"><b>Caveau di Mario Rossi</b><span>Si chiude da solo dopo 5 minuti</span></div>
              <div className="vrow"><b><span className="vty o">Frase di recupero</span>Ledger di casa</b><span className="val">18.500 €</span><small>Bitcoin, 24 parole <span className="okg">BIP39 valida</span></small></div>
              <ol className="words"><li>pioggia</li><li>fumetto</li><li>••••••</li><li>••••••</li><li>••••••</li><li>••••••</li><li>••••••</li><li>••••••</li></ol>
              <div className="vrow"><b><span className="vty">Documento</span>Polizza casa</b><span className="val">1.200 €</span><small>polizza-casa.pdf, 840 KB</small></div>
              <div className="vrow"><b><span className="vty">Accesso</span>Home banking</b><span className="val" /><small>Banca, mario.rossi</small></div>
              <div className="vfoot"><span>3 elementi sigillati</span><span>Valore registrato <b>19.700 €</b></span></div>
            </div>
          </div>
        </section>
        <section className="band sec who">
          <div className="wrap">
            <p className="kick">Per chi è</p>
            <h2>Per chi scambia documenti che non devono finire in mani sbagliate</h2>
            <div className="grid">
              <div><span className="tag">Professionisti</span><h3>Studi tecnici, legali e commercialisti</h3><ul><li>Progetti, perizie e contratti per i clienti</li><li>Bilanci e dichiarazioni</li><li>Firma che prova chi ha emesso il documento</li></ul></div>
              <div><span className="tag">Aziende</span><h3>PMI e uffici</h3><ul><li>Offerte e listini riservati ai fornitori</li><li>Dati del personale e documenti HR</li><li>Più postazioni con un'unica licenza</li></ul></div>
              <div><span className="tag">Privati</span><h3>Famiglie e persone</h3><ul><li>Documenti d'identità e sanitari</li><li>Atti, testamenti, contratti di casa</li><li>Backup da conservare per anni</li></ul></div>
            </div>
          </div>
        </section>
        <section className="band sec" id="prezzi">
          <div className="wrap">
            <p className="kick">Prezzi</p>
            <h2>Prova gratis, poi scegli il piano giusto</h2>
            <div className="plans">
              <div className="plan"><h3>Prova</h3><div className="pr">0 €</div><div className="pm">per sempre, senza registrazione</div>
                <ul><li>Cifra file fino a 5 MB</li><li>Caveau fino a 10 elementi</li><li>Messaggi senza limiti</li><li>Apre tutti i file ricevuti</li><li>Windows, macOS, Linux</li></ul>
                <Link className="btn g" to={APP}>Prova online</Link></div>
              <div className="plan"><h3>Privato</h3><div className="pr">59 € <small>/anno</small></div><div className="pm">IVA inclusa, 1 dispositivo, uso personale</div>
                <ul><li>File fino a 250 MB</li><li>Caveau senza limiti</li><li>Tutte le funzioni di cifratura e firma</li><li>Aggiornamenti inclusi</li><li>Assistenza via email</li></ul>
                <button className="btn d" data-cta="privato">Acquista Privato</button></div>
              <div className="plan star"><span className="best">Consigliato</span><h3>Professionista</h3><div className="pr">149 € <small>/anno</small></div><div className="pm">+ IVA, per postazione, uso professionale</div>
                <ul><li>Tutto il piano Privato</li><li>Uso commerciale con i clienti</li><li>Fattura alla tua partita IVA</li><li>Assistenza prioritaria</li></ul>
                <button className="btn o" data-cta="professionista">Acquista Professionista</button></div>
              <div className="plan"><h3>Azienda</h3><div className="pr">690 € <small>/anno</small></div><div className="pm">+ IVA, fino a 5 postazioni</div>
                <ul><li>Tutto il piano Professionista</li><li>5 postazioni, ampliabili</li><li>Installazione guidata per l'ufficio</li><li>Referente dedicato</li></ul>
                <button className="btn d" data-cta="azienda">Acquista Azienda</button></div>
            </div>
            <div className="free"><b>Sempre gratis</b>Chi riceve un file Safe PQ lo apre con la prova gratuita, senza comprare nulla.</div>
            <p className="note">La licenza arriva per email e si attiva incollandola nell'app, anche senza connessione.</p>
          </div>
        </section>
        <section className="band sec" id="domande" style={{background: 'var(--panel)'}}>
          <div className="wrap faq">
            <div><p className="kick">Domande frequenti</p><h2>Prima di proteggere i tuoi documenti</h2></div>
            <div>
              <details open><summary>Cos'è la crittografia post-quantistica?</summary><p>È crittografia basata su problemi matematici che restano difficili anche per un computer quantistico. Funziona sui computer di oggi. Safe PQ usa ML-KEM e ML-DSA, standardizzati dal NIST statunitense nel 2024 (FIPS 203 e 204), insieme ad algoritmi classici collaudati.</p></details>
              <details><summary>Se perdo la password o la chiave privata?</summary><p>Nessuno può recuperare i file cifrati per te, nemmeno noi: è la garanzia che nessun altro possa leggerli. Per questo Safe PQ ti chiede di salvare subito una copia di backup della chiave in un posto sicuro.</p></details>
              <details><summary>Dove finiscono i miei documenti?</summary><p>Da nessuna parte: Safe PQ lavora solo sul tuo computer e non si collega a internet. Il file cifrato lo invii tu, con il mezzo che preferisci.</p></details>
              <details><summary>Il destinatario deve comprare Safe PQ?</summary><p>No. Per aprire e verificare i file ricevuti basta la versione di prova gratuita. Serve solo creare la propria identità e mandarti la chiave pubblica.</p></details>
              <details><summary>Safe PQ è un wallet per criptovalute?</summary><p>No. Le criptovalute restano sulla loro blockchain e si spendono con il tuo wallet. Il Caveau custodisce cifrato ciò che dà accesso ai fondi: la frase di recupero e le chiavi private. Per sicurezza, inserisci la frase solo su un computer di cui ti fidi; per somme importanti resta consigliato anche un hardware wallet.</p></details>
              <details><summary>Sostituisce la firma digitale qualificata?</summary><p>No. La firma di Safe PQ prova chi ha inviato il file e che non è stato modificato, ma non è una firma elettronica qualificata secondo il regolamento eIDAS. Per gli atti che la richiedono continua a usare la tua firma digitale.</p></details>
              <details><summary>Come attivo la licenza?</summary><p>Dopo l'acquisto ricevi un testo di licenza: lo incolli nella scheda Licenza dell'app. Viene verificato sul tuo computer, senza connessione.</p></details>
              <details><summary>Posso provarlo prima di comprare?</summary><p>Sì: la prova è gratuita per sempre, con tutte le funzioni e file fino a 5 MB. Passi a un piano a pagamento solo se ti serve cifrare file più grandi o usarlo per lavoro.</p></details>
            </div>
          </div>
        </section>
        <section className="band close">
          <div className="wrap">
            <div><h2>Proteggi oggi i documenti che devono restare riservati domani</h2><p>Scarica la prova gratuita e cifra il tuo primo file in due minuti.</p></div>
            <div className="cta"><Link className="btn d" to={APP}>Prova gratis online</Link></div>
          </div>
        </section>
        <footer className="band">
          <div className="wrap">
            <div><b>Safe PQ</b>Cifratura e firma post-quantistica per documenti. Un prodotto Innovasol S.r.l.</div>
            <div><b>Prodotto</b><a href="#come">Come funziona</a><a href="#prezzi">Prezzi</a><a href="#domande">Domande</a></div>
            <div><b>Standard</b><a href="https://csrc.nist.gov/pubs/fips/203/final">NIST FIPS 203</a><a href="https://csrc.nist.gov/pubs/fips/204/final">NIST FIPS 204</a></div>
          </div>
          <div className="wrap legal">© 2026 Innovasol S.r.l. Bozza della pagina: acquisto e download non sono ancora collegati.</div>
        </footer>
        <div className="toast" id="toast" role="status" aria-live="polite" />
      </div>
    </div>
  );
}
