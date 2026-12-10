// Colonna sonora "virale" (stile dance-pop da Reel/TikTok), sintetizzata da zero: niente diritti.
// 0–3 s: intro filtrata + salita + rullata, un attimo di silenzio, poi il DROP sul primo taglio.
// Fasi e riepilogo: cassa dritta, clap, charleston in sedicesimi, basso 808, accordi "pompati"
// dal sidechain e un riff pizzicato. Chiusura: mezzo tempo, colpo finale e dissolvenza.
// Uscita: public/audio/colonna-grezza.wav (poi scripts/audio.sh normalizza a -14 LUFS).
import fs from "node:fs";

const SR = 48000, FPS = 30, BPM = 120;
const T = { hook: 3, step: 2.5, steps: 5, payoff: 5, cta: 6 }; // come src/theme.ts
const fr = (s) => Math.round(s * FPS);
const HOOK = fr(T.hook), STEP = fr(T.step), STEPS = STEP * T.steps, PAY = fr(T.payoff), CTA = fr(T.cta);
const TOTAL = HOOK + STEPS + PAY + CTA;
const DUR = TOTAL / FPS, N = Math.ceil(DUR * SR);
const sec = (f) => f / FPS;
const DROP = sec(HOOK), CUT2 = sec(HOOK + STEPS), CUT3 = sec(HOOK + STEPS + PAY);
const B = 60 / BPM, BAR = 4 * B;
const midi = (m) => 440 * 2 ** ((m - 69) / 12);
let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

// Due bus: "pompa" (subisce il sidechain della cassa) e "secco"
const bus = () => ({ L: new Float32Array(N), R: new Float32Array(N) });
const PUMP = bus(), DRY = bus();
const add = (b, t0, len, fn, gain = 1, pan = 0) => {
  const a = Math.max(0, Math.floor(t0 * SR)), e = Math.min(N, Math.floor((t0 + len) * SR));
  const gl = gain * Math.min(1, 1 - pan), gr = gain * Math.min(1, 1 + pan);
  for (let i = a; i < e; i++) { const v = fn((i - a) / SR, (i - a) / Math.max(1, e - a)); b.L[i] += v * gl; b.R[i] += v * gr; }
};
const saw = (f, x, h = 14) => { let s = 0; for (let k = 1; k <= h; k++) s += Math.sin(2 * Math.PI * f * k * x) / k; return s * 0.6; };
const adsr = (x, len, a = 0.005, r = 0.08) => Math.min(1, x / a) * Math.min(1, Math.max(0, (len - x) / r));

// Accordi: La-, Fa, Do, Sol (un accordo per battuta, ancorati al drop) – giro tipico pop
const PROG = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
const chordAt = (t) => PROG[((Math.floor((t - DROP) / BAR) % 4) + 4) % 4];

/* ---------- INTRO (0 – 3 s) ---------- */
for (let t = 0; t < DROP - 0.15; t += B) {
  // accordi staccati, scuri (poche armoniche = filtro chiuso che si apre)
  const open = Math.round(3 + 9 * (t / DROP)), ch = PROG[0];
  ch.forEach((m, j) => add(DRY, t, B * 0.45, (x) => adsr(x, B * 0.45, 0.004, 0.06) * saw(midi(m + 12), x, open), 0.12, j - 1 ? 0.35 : -0.35));
}
// salita di rumore (riser) con filtro che si apre
{ let lp = 0; add(DRY, 0.4, DROP - 0.55, (x, p) => { lp += (rnd() - lp) * (0.01 + 0.5 * p * p); return lp * p * p; }, 0.9); }
// rullata che accelera (ottavi → sedicesimi → trentaduesimi)
const roll = (from, to, gain) => {
  for (let t = from; t < to - 0.02;) {
    const p = (t - from) / (to - from), step = p < 0.5 ? B / 2 : p < 0.8 ? B / 4 : B / 8;
    add(DRY, t, 0.12, (x) => (rnd() * 0.8 + Math.sin(2 * Math.PI * (190 + 160 * p) * x) * 0.5) * Math.exp(-x * 30), gain * (0.25 + 0.75 * p));
    t += step;
  }
};
roll(DROP - 2 * B * 2, DROP - 0.12, 0.35);

/* ---------- GROOVE (drop → fine) ---------- */
const halfTime = (t) => t >= CUT3 + B * 2; // chiusura a mezzo tempo dopo il logo
const END = DUR - 0.5;
const kickT = [];
for (let t = DROP; t < END; t += B) {
  const beatN = Math.round((t - DROP) / B);
  if (halfTime(t) && beatN % 2) continue;
  kickT.push(t);
  add(DRY, t, 0.45, (x) => Math.tanh(1.6 * Math.sin(2 * Math.PI * (48 + 130 * Math.exp(-x * 28)) * x)) * Math.exp(-x * 6.5), 0.75);
  add(DRY, t, 0.01, (x) => rnd() * (1 - x / 0.01), 0.25); // click d'attacco
}
for (let t = DROP; t < END; t += B / 4) {
  const n = Math.round((t - DROP) / (B / 4)), inBeat = n % 4;
  if (halfTime(t) && inBeat % 2) continue;
  // charleston: sedicesimi con accento sul controtempo, aperto sul "e"
  const open = inBeat === 2;
  add(DRY, t, open ? 0.18 : 0.04, (x) => { const v = rnd() - (rnd() * 0.6); return v * Math.exp(-x * (open ? 18 : 90)); }, open ? 0.12 : 0.07 + (inBeat === 0 ? 0 : 0.02), 0.25);
  // clap sul 2 e sul 4 (tre colpi ravvicinati + coda)
  if (inBeat === 0 && n % 8 === 4 && !halfTime(t)) {
    add(DRY, t, 0.3, (x) => { const burst = [0, 0.011, 0.022].some((o) => x >= o && x < o + 0.006) ? 1 : 0; return rnd() * (burst + 0.6 * Math.exp(-x * 14) * (x > 0.022 ? 1 : 0)); }, 0.42);
  }
}
// Basso 808: fondamentale con piccola scivolata, ritmo sincopato
const BASS = [0, 0.75, 1.5, 2, 3, 3.5]; // posizioni in battiti dentro la battuta
for (let bar = DROP; bar < END; bar += BAR) {
  const root = chordAt(bar + 0.01)[0] - 24 - (chordAt(bar + 0.01)[0] >= 55 ? 12 : 0);
  BASS.forEach((p, k) => {
    const t = bar + p * B, len = (k + 1 < BASS.length ? BASS[k + 1] - p : 4 - p) * B * 0.9;
    if (t >= END || (halfTime(t) && k % 2)) return;
    const f = midi(root + 12);
    add(PUMP, t, len, (x) => adsr(x, len, 0.004, 0.05) * Math.tanh(1.4 * Math.sin(2 * Math.PI * f * (1 + 0.06 * Math.exp(-x * 40)) * x)), 0.42);
  });
}
// Accordi "supersaw" pompati
for (let bar = DROP; bar < END; bar += BAR) {
  const ch = chordAt(bar + 0.01), len = Math.min(BAR, END - bar);
  ch.forEach((m, j) => [-0.12, 0, 0.12].forEach((d, v) => {
    const f = midi(m + 12) * 2 ** (d / 12);
    add(PUMP, bar, len, (x) => adsr(x, len, 0.01, 0.05) * saw(f, x + v * 0.003, 10), 0.028, (v - 1) * 0.7);
  }));
}
// Riff pizzicato orecchiabile (note dell'accordo, ritmo sincopato), un'ottava sopra nel riepilogo
const RIFF = [[0, 2], [0.75, 1], [1.5, 0], [2, 1], [2.5, 2], [3.25, 1]];
for (let bar = DROP; bar < END; bar += BAR) {
  const ch = chordAt(bar + 0.01);
  RIFF.forEach(([p, idx]) => {
    const t = bar + p * B; if (t >= END - 0.2) return;
    const up = t >= CUT2 && t < CUT3 ? 12 : 0, f = midi(ch[idx] + 24 + up);
    add(DRY, t, 0.32, (x) => Math.exp(-x * 11) * saw(f * (1 + 0.003 * Math.sin(2 * Math.PI * 5 * x)), x, 8), 0.075, idx === 1 ? 0 : idx ? 0.35 : -0.35);
  });
}

/* ---------- EFFETTI SUI TAGLI ---------- */
const impact = (t) => {
  add(DRY, t, 1.6, (x) => Math.tanh(2 * Math.sin(2 * Math.PI * (36 + 70 * Math.exp(-x * 18)) * x)) * Math.exp(-x * 2.4), 0.6);
  let lp = 0; add(DRY, t, 1.2, (x) => { lp += (rnd() - lp) * (0.3 * Math.exp(-x * 3) + 0.01); return lp * Math.exp(-x * 2.5); }, 0.6); // discesa
};
const whoosh = (t) => { let lp = 0; add(DRY, t - 0.5, 0.5, (x, p) => { lp += (rnd() - lp) * (0.02 + 0.4 * p); return lp * Math.sin(Math.PI * p) ** 2; }, 1.3); };
const pop = (t, g = 0.3) => add(DRY, t - 0.06, 0.16, (x) => Math.sin(2 * Math.PI * (1100 * Math.exp(-x * 20) + 260) * x) * Math.exp(-x * 26), g);
const shimmer = (t) => [81, 84, 88, 93].forEach((m, j) =>
  add(DRY, t + j * 0.05, 1.8, (x) => Math.sin(2 * Math.PI * midi(m) * x) * Math.exp(-x * 2.4) * Math.min(1, x / 0.01), 0.05, j % 2 ? 0.6 : -0.6));

pop(sec(2), 0.25);
impact(DROP);
roll(CUT2 - B * 2, CUT2 - 0.05, 0.3); whoosh(CUT2); impact(CUT2);
whoosh(CUT3); impact(CUT3);
for (let k = 1; k < T.steps; k++) { whoosh(sec(HOOK + k * STEP) + 0.02); pop(sec(HOOK + k * STEP)); }
for (let k = 0; k < 4; k++) pop(sec(HOOK + STEPS + fr(1.5) + k * 5), 0.22);
shimmer(CUT3 + 0.13);
pop(sec(HOOK + STEPS + PAY + fr(1.1)), 0.3);
// colpo finale
const FINAL = Math.min(END - 0.05, CUT3 + 4 * B * 2);
impact(FINAL); PROG[2].forEach((m, j) => add(DRY, FINAL, DUR - FINAL, (x) => saw(midi(m + 12), x, 8) * Math.exp(-x * 1.2), 0.05, j - 1));

/* ---------- MIX ---------- */
// Sidechain: il bus "pompa" si abbassa a ogni cassa e risale (effetto respiro tipico)
const duck = new Float32Array(N).fill(1);
kickT.forEach((t) => { const a = Math.floor(t * SR); for (let i = a; i < Math.min(N, a + B * SR); i++) duck[i] = Math.min(duck[i], 1 - 0.8 * Math.exp(-((i - a) / SR) * 9)); });
// Taglio di silenzio prima del drop: tutto si ferma per un istante
const gap = (i) => { const t = i / SR; return t > DROP - 0.12 && t < DROP - 0.005 ? 0.05 : 1; };
const L = new Float32Array(N), R = new Float32Array(N);
const fade = Math.floor(0.5 * SR);
for (let i = 0; i < N; i++) {
  const g = gap(i) * (i > N - fade ? (N - i) / fade : 1);
  L[i] = Math.tanh((PUMP.L[i] * duck[i] + DRY.L[i]) * 1.1) * g;
  R[i] = Math.tanh((PUMP.R[i] * duck[i] + DRY.R[i]) * 1.1) * g;
}
let peak = 0; for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const gn = 0.9 / peak, buf = Buffer.alloc(44 + N * 4);
buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28);
buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { buf.writeInt16LE(Math.round(L[i] * gn * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(R[i] * gn * 32767), 46 + i * 4); }
fs.mkdirSync("public/audio", { recursive: true });
fs.writeFileSync("public/audio/colonna-grezza.wav", buf);
console.log(`colonna-grezza.wav (virale): ${DUR.toFixed(2)} s, ${BPM} BPM, drop a ${DROP} s`);
