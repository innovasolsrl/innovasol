// Genera i file da incollare in Base44 (cartella base44/):
//   components/safepq/SafePQEngine.js  app web completa (motore crittografico + interfaccia), JS puro
//   pages/SafePQApp.jsx                pagina React che monta l'app
//   pages/SafePQ.jsx                   pagina di vendita in JSX
import { build } from 'esbuild';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const HTMLtoJSX = require('htmltojsx');
const OUT = 'base44';
const FONTS = 'https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700&family=Inter:wght@400;500;600&display=swap';

/* ---------- CSS confinato sotto una classe, per non toccare il resto dell'app Base44 ---------- */
function confina(css, radice) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  let i = 0;
  const blocco = (da) => { let p = 0, j = da; for (; j < css.length; j++) { if (css[j] === '{') p++; else if (css[j] === '}' && --p === 0) break; } return j; };
  while (i < css.length) {
    const a = css.indexOf('{', i); if (a < 0) break;
    const sel = css.slice(i, a).trim(), fine = blocco(a), corpo = css.slice(a + 1, fine);
    i = fine + 1;
    if (sel.startsWith('@font-face')) continue;                          // caratteri da Google Fonts
    if (sel.includes('prefers-color-scheme')) continue;                   // tema chiaro fisso dentro Base44
    if (sel.startsWith('@keyframes')) { out.push(`${sel}{${corpo}}`); continue; }
    if (sel.startsWith('@media')) { out.push(`${sel}{${confina(corpo, radice)}}`); continue; }
    const sels = sel.split(',').map((s) => s.trim()).filter((s) => !s.includes('data-theme'));
    if (!sels.length) continue;
    const mappati = sels.flatMap((s) => {
      if (s === '*') return [radice, `${radice} *`];
      if (/^(html|body|:root)$/.test(s)) return [radice];
      if (s.startsWith(':root')) return [radice + s.slice(5)];
      return [`${radice} ${s}`];
    });
    out.push(`${[...new Set(mappati)].join(',')}{${corpo.replace(/color-scheme:\s*light dark/g, 'color-scheme:light')}}`);
  }
  return out.join('\n');
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(`${OUT}/components/safepq`, { recursive: true });
fs.mkdirSync(`${OUT}/pages`, { recursive: true });

/* ---------- 1. App web: markup e stile dell'app desktop, stesso codice ---------- */
const html = fs.readFileSync('renderer/index.html', 'utf8');
const markup = html.slice(html.indexOf('<body>') + 6, html.indexOf('<script src="app.js">')).trim();
const cssApp = confina(fs.readFileSync('renderer/style.css', 'utf8'), '.spq-app');
fs.mkdirSync('build-web', { recursive: true });
fs.writeFileSync('build-web/assets.js', `export const MARKUP = ${JSON.stringify(markup)};\nexport const CSS = ${JSON.stringify(cssApp)};\nexport const FONTS = ${JSON.stringify(FONTS)};\n`);
fs.writeFileSync('build-web/entry.js', `import { avvia } from '../renderer/app.js';
import { MARKUP, CSS, FONTS } from './assets.js';

// Monta Safe PQ dentro "contenitore" e restituisce la funzione che la smonta.
export function avviaSafePQ(contenitore) {
  if (!document.querySelector('link[data-safepq-fonts]')) {
    const l = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: FONTS });
    l.dataset.safepqFonts = '1'; document.head.append(l);
  }
  contenitore.classList.add('spq-app');
  contenitore.innerHTML = '<style>' + CSS + '</style>' + MARKUP;
  const ac = new AbortController();
  avvia({ signal: ac.signal });
  return () => { ac.abort(); contenitore.innerHTML = ''; };
}
`);
const banner = `// Safe PQ, app web per Base44. File generato da safe-pq/scripts/build-base44.mjs: non modificarlo a mano.
// Cifratura X25519 + ML-KEM-768, AES-256-GCM, firme ML-DSA-65. Tutto avviene nel browser dell'utente.
// Contiene librerie open source con licenza MIT (@noble/*, @scure/bip39): avvisi in fondo al file.`;
await build({
  entryPoints: ['build-web/entry.js'], bundle: true, minify: true, format: 'esm', target: ['es2020'],
  outfile: `${OUT}/components/safepq/SafePQEngine.js`, legalComments: 'eof', banner: { js: banner },
});

fs.writeFileSync(`${OUT}/pages/SafePQApp.jsx`, `import React, { useEffect, useRef } from "react";
import { avviaSafePQ } from "@/components/safepq/SafePQEngine";

// App web Safe PQ: Cifra, Decifra, Caveau, Chiavi e Licenza.
// Chiavi e Caveau restano nel browser di chi la usa (localStorage), cifrati: niente server.
export default function SafePQApp() {
  const ref = useRef(null);
  useEffect(() => avviaSafePQ(ref.current), []);
  return <div ref={ref} />;
}
`);

/* ---------- 2. Pagina di vendita in JSX ---------- */
let land = fs.readFileSync('web/landing.html', 'utf8');
const cssLand = confina(land.slice(land.indexOf('<style>') + 7, land.indexOf('</style>')), '.spq')
  + '\n.spq section,.spq header{scroll-margin-top:76px}';
const script = land.slice(land.indexOf('<script>') + 8, land.lastIndexOf('</script>')).trim().replace(/^\{|\}$/g, '');
let corpo = land.slice(land.indexOf('<body>') + 6, land.indexOf('<script>')).trim();
// I pulsanti di prova portano all'app web
corpo = corpo
  .replace('<a class="btn d" href="#prezzi">Prova gratis</a>', '<a class="btn d" href="__APP__">Prova gratis</a>')
  .replace('<button class="btn o" data-cta="download">Scarica la prova gratuita</button>', '<a class="btn o" href="__APP__">Prova gratis online</a>')
  .replace('<button class="btn g" data-cta="download">Scarica la prova</button>', '<a class="btn g" href="__APP__">Prova online</a>')
  .replace('<button class="btn d" data-cta="download">Scarica la prova gratuita</button>', '<a class="btn d" href="__APP__">Prova gratis online</a>')
  .replace('<p class="os">Per Windows, macOS e Linux.', '<p class="os">Online nel browser o installata su Windows, macOS e Linux.');
if ((corpo.match(/__APP__/g) || []).length !== 4) throw new Error('Pulsanti della pagina di vendita non trovati');
let jsx = new HTMLtoJSX({ createClass: false }).convert(corpo);
jsx = jsx.replace(/<a ([^>]*?)href="__APP__"([^>]*)>([\s\S]*?)<\/a>/g, '<Link $1to={APP}$2>$3</Link>');
const logica = script
  .replace("const $ = (id) => document.getElementById(id);", 'const $ = (id) => root.querySelector("#" + id);')
  .replace("document.addEventListener('click', (e) =>", "root.addEventListener('click', (e) =>");
fs.writeFileSync(`${OUT}/pages/SafePQ.jsx`, `import React, { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";

// Pagina di vendita di Safe PQ. I pulsanti di prova aprono la pagina SafePQApp;
// i pulsanti "Acquista" mostrano per ora un avviso: vanno collegati al sistema di pagamento.
const APP = createPageUrl("SafePQApp");
const FONTS = ${JSON.stringify(FONTS)};
const CSS = ${JSON.stringify(cssLand)};

// Disegni (schema delle chiavi, linea del tempo) e avvisi dei pulsanti
function avviaGrafica(root) {
  ${logica.trim().split('\n').join('\n  ')}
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
      ${jsx.trim().split('\n').join('\n      ')}
    </div>
  );
}
`);

fs.writeFileSync(`${OUT}/LEGGIMI.md`, fs.readFileSync('scripts/base44-leggimi.md', 'utf8'));
const kb = (f) => (fs.statSync(f).size / 1024).toFixed(0) + ' KB';
console.log(`Creati in ${OUT}/:\n  components/safepq/SafePQEngine.js (${kb(`${OUT}/components/safepq/SafePQEngine.js`)})\n  pages/SafePQApp.jsx\n  pages/SafePQ.jsx (${kb(`${OUT}/pages/SafePQ.jsx`)})`);
