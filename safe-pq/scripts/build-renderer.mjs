// Compila l'interfaccia in dist-renderer/ (un solo app.js, nessuna dipendenza esterna a runtime)
import { build } from 'esbuild';
import fs from 'node:fs';

fs.rmSync('dist-renderer', { recursive: true, force: true });
fs.mkdirSync('dist-renderer/fonts', { recursive: true });
await build({
  entryPoints: ['renderer/desktop.js'], bundle: true, minify: true, format: 'iife',
  target: ['chrome120'], outfile: 'dist-renderer/app.js', legalComments: 'external',
});
for (const f of ['index.html', 'style.css']) fs.copyFileSync(`renderer/${f}`, `dist-renderer/${f}`);
for (const f of fs.readdirSync('renderer/fonts')) fs.copyFileSync(`renderer/fonts/${f}`, `dist-renderer/fonts/${f}`);
// Avvisi di licenza dei componenti open source inclusi (obbligatori per MIT e OFL)
const comp = ['@noble/post-quantum', '@noble/curves', '@noble/hashes', '@noble/ciphers', '@fontsource/inter', '@fontsource/outfit'];
fs.writeFileSync('dist-renderer/THIRD_PARTY_NOTICES.txt', comp.map((c) =>
  `==== ${c} ====\n` + fs.readFileSync(`node_modules/${c}/LICENSE`, 'utf8').trim()).join('\n\n') + '\n');
console.log('Interfaccia compilata in dist-renderer/');
