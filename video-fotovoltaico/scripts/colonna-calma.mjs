// Colonna sonora sintetizzata da zero (niente diritti): base musicale a 120 BPM + effetti
// sincronizzati con i tagli del video. Uscita: public/audio/colonna-grezza.wav
// Uso: node scripts/colonna.mjs  (poi scripts/audio.sh normalizza a -14 LUFS)
import fs from "node:fs";

const SR = 48000, FPS = 30, BPM = 120;
const T = { hook: 3, step: 2.5, steps: 5, payoff: 5, cta: 6 }; // come src/theme.ts
const fr = (s) => Math.round(s * FPS);
const HOOK = fr(T.hook), STEP = fr(T.step), STEPS = STEP * T.steps, PAY = fr(T.payoff), CTA = fr(T.cta);
const TOTAL = HOOK + STEPS + PAY + CTA;
const DUR = TOTAL / FPS, N = Math.ceil(DUR * SR);
const L = new Float32Array(N), R = new Float32Array(N);
const beat = 60 / BPM;
const sec = (f) => f / FPS;
const midi = (m) => 440 * 2 ** ((m - 69) / 12);
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

const add = (t0, len, fn, gain = 1, pan = 0) => {
  const a = Math.max(0, Math.floor(t0 * SR)), b = Math.min(N, Math.floor((t0 + len) * SR));
  const gl = gain * Math.min(1, 1 - pan), gr = gain * Math.min(1, 1 + pan);
  for (let i = a; i < b; i++) { const v = fn((i - a) / SR, (i - a) / (b - a)); L[i] += v * gl; R[i] += v * gr; }
};
const env = (t, len, at = 0.01, rel = 0.1) => Math.min(1, t / at) * Math.min(1, Math.max(0, (len - t) / rel));

// Accordi: Do, Sol, La-, Fa (2 battute ciascuno)
const CHORDS = [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]];
const BAR = beat * 4;
for (let t = 0, k = 0; t < DUR; t += BAR * 2, k++) {
  const ch = CHORDS[k % 4], len = Math.min(BAR * 2 + 0.3, DUR - t);
  ch.forEach((m, j) => {
    [-0.07, 0.07].forEach((det, d) => {
      const f = midi(m) * 2 ** (det / 12);
      add(t, len, (x) => env(x, len, 0.6, 0.6) * (Math.sin(2 * Math.PI * f * x) + 0.25 * Math.sin(4 * Math.PI * f * x) + 0.1 * Math.sin(6 * Math.PI * f * x)), 0.045, d ? 0.4 : -0.4);
    });
  });
  // Basso: fondamentale su ogni battito 1 e 3
  for (let q = 0; q < 4; q++) {
    const bt = t + q * beat * 2, f = midi(ch[0] - 24);
    if (bt < DUR) add(bt, beat * 1.8, (x) => env(x, beat * 1.8, 0.01, 0.3) * Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 1.2), 0.22);
  }
  // Arpeggio pizzicato (crome) dalle fasi in poi
  for (let q = 0; q < 16; q++) {
    const at = t + q * beat / 2;
    if (at < sec(HOOK) - 0.01 || at > DUR - 0.5) continue;
    const m = ch[[0, 1, 2, 1][q % 4]] + 12, f = midi(m);
    add(at, 0.35, (x) => Math.exp(-x * 9) * (2 / Math.PI) * Math.asin(Math.sin(2 * Math.PI * f * x)), 0.07, q % 2 ? 0.3 : -0.3);
  }
}
// Cassa: in ogni battito dopo l'apertura; charleston sui controtempi nel finale
for (let t = sec(HOOK); t < DUR - 0.4; t += beat) {
  add(t, 0.3, (x) => Math.sin(2 * Math.PI * (45 + 90 * Math.exp(-x * 30)) * x) * Math.exp(-x * 11), 0.5);
  if (t >= sec(HOOK + STEPS)) add(t + beat / 2, 0.06, (x) => rnd() * Math.exp(-x * 70), 0.08, 0.2);
}

// Effetti
const whoosh = (cut) => { const len = 0.55; let lp = 0;
  add(sec(cut) - len + 0.05, len, (x, p) => { lp += (rnd() - lp) * (0.02 + 0.25 * p); return lp * Math.sin(Math.PI * p) ** 2; }, 1.6); };
const pop = (f) => add(sec(f) - 0.08, 0.18, (x) => Math.sin(2 * Math.PI * (900 * Math.exp(-x * 18) + 220) * x) * Math.exp(-x * 26), 0.35);
const impact = (f) => add(sec(f) - 0.03, 1.2, (x) => Math.sin(2 * Math.PI * (40 + 60 * Math.exp(-x * 20)) * x) * Math.exp(-x * 3.2), 0.6);
const shimmer = (f) => [76, 79, 83, 88].forEach((m, j) =>
  add(sec(f) + j * 0.06, 1.6, (x) => Math.sin(2 * Math.PI * midi(m) * x) * Math.exp(-x * 2.6) * Math.min(1, x / 0.01), 0.06, j % 2 ? 0.5 : -0.5));

pop(2); // il rosone entra
[HOOK, HOOK + STEPS, HOOK + STEPS + PAY].forEach((c) => { whoosh(c); impact(c); });
for (let k = 1; k < T.steps; k++) pop(HOOK + k * STEP);
for (let k = 0; k < 4; k++) pop(HOOK + STEPS + fr(1.5) + k * 5); // etichette del riepilogo
shimmer(HOOK + STEPS + PAY + 4); // logo
pop(HOOK + STEPS + PAY + fr(1.1)); // pulsante

// Dissolvenza finale e scrittura WAV 16 bit stereo
const fade = Math.floor(0.6 * SR);
for (let i = N - fade; i < N; i++) { const g = (N - i) / fade; L[i] *= g; R[i] *= g; }
let peak = 0; for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const g = 0.9 / peak, buf = Buffer.alloc(44 + N * 4);
buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28);
buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { buf.writeInt16LE(Math.round(L[i] * g * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(R[i] * g * 32767), 46 + i * 4); }
fs.mkdirSync("public/audio", { recursive: true });
fs.writeFileSync("public/audio/colonna-grezza.wav", buf);
console.log(`colonna-grezza.wav: ${DUR.toFixed(2)} s, ${TOTAL} fotogrammi`);
