// Costruisce dist/russobet-demo.html: un'unica pagina con motore, dati demo e interfaccia.
import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pub = (f) => fs.readFileSync(path.join(root, "public", f), "utf8");

const result = await build({
  entryPoints: [path.join(root, "src/demo-browser.js")],
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  minify: true,
  write: false,
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const logo = "data:image/svg+xml;base64," + Buffer.from(pub("logo.svg")).toString("base64");
const css = pub("styles.css");
const html = pub("index.html");
const body = html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"))
  .replace(/<script[^>]*src="\/app\.js"[^>]*><\/script>/, "")
  .replaceAll('src="/logo.svg"', `src="${logo}"`)
  .replace('href="#/"', 'href="#/"');

const out = `<title>RussoBet</title>
<meta name="claude:viewport-fit-sides" content="cover">
<meta name="description" content="RussoBet: pronostici calcio con percentuali di vincita (demo)">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
${css}
:root { color-scheme: dark; }
</style>
${body.trim()}
<script type="module">
${js}
</script>
`;
fs.mkdirSync(path.join(root, "dist"), { recursive: true });
fs.writeFileSync(path.join(root, "dist", "russobet-demo.html"), out);
console.log(`dist/russobet-demo.html (${Math.round(out.length / 1024)} KB)`);
