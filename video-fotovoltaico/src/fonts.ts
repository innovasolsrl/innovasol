import { continueRender, delayRender, staticFile } from "remotion";

const FILES: [string, string, string][] = [
  ["Montserrat", "600", "montserrat-latin-600-normal.woff2"],
  ["Montserrat", "700", "montserrat-latin-700-normal.woff2"],
  ["Montserrat", "800", "montserrat-latin-800-normal.woff2"],
  ["Source Sans 3", "400", "source-sans-3-latin-400-normal.woff2"],
  ["Source Sans 3", "600", "source-sans-3-latin-600-normal.woff2"],
];

const handle = delayRender("Caratteri Innovasol");
Promise.all(
  FILES.map(([family, weight, file]) =>
    new FontFace(family, `url(${staticFile(`fonts/${file}`)}) format("woff2")`, { weight })
      .load()
      .then((f) => document.fonts.add(f)),
  ),
).then(() => continueRender(handle));
