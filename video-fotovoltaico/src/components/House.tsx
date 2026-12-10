import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { clamp, theme } from "../theme";

// Casa disegnata in SVG che si "costruisce" fase dopo fase.
// Ogni valore va da 0 a 1: scan = sopralluogo, plan = progetto, docs = pratiche,
// install = moduli posati, live = impianto in funzione.
export type HouseState = { scan: number; plan: number; docs: number; install: number; live: number };

const C = theme.colors;
const ROWS = 3, COLS = 6;
const roof = { y0: 250, y1: 410, tl: 300, tr: 600, bl: 190, br: 710 };
const pt = (u: number, v: number): [number, number] => {
  const y = roof.y0 + v * (roof.y1 - roof.y0);
  const l = roof.tl + (roof.bl - roof.tl) * v, r = roof.tr + (roof.br - roof.tr) * v;
  return [l + u * (r - l), y];
};
const panelPoly = (r: number, c: number) => {
  const du = 0.84 / COLS, dv = 0.72 / ROWS, g = 0.008;
  const u0 = 0.08 + c * du + g, u1 = 0.08 + (c + 1) * du - g;
  const v0 = 0.14 + r * dv + g * 2, v1 = 0.14 + (r + 1) * dv - g * 2;
  return [pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)];
};
const poly = (p: [number, number][]) => p.map((q) => q.join(",")).join(" ");

export const House: React.FC<{ s: HouseState; style?: React.CSSProperties }> = ({ s, style }) => {
  const frame = useCurrentFrame();
  const panels = Array.from({ length: ROWS * COLS }, (_, i) => ({ r: Math.floor(i / COLS), c: i % COLS, i }));
  const warm = interpolate(s.live, [0.2, 0.7], [0, 1], clamp);
  const scanX = interpolate(s.scan, [0.1, 0.9], [roof.bl, roof.br], clamp);
  const scanO = interpolate(s.scan, [0, 0.1, 0.9, 1], [0, 1, 1, 0], clamp);
  const ticks = interpolate(s.scan, [0.3, 1], [0, 1], clamp);

  return (
    <svg viewBox="0 0 900 700" style={{ overflow: "visible", ...style }}>
      <defs>
        <linearGradient id="pan" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={C.panelLine} />
          <stop offset="0.45" stopColor={C.panel} />
          <stop offset="1" stopColor="#10203A" />
        </linearGradient>
        <radialGradient id="sunG"><stop offset="0" stopColor="#FFE39A" /><stop offset="1" stopColor={C.sun} /></radialGradient>
      </defs>

      {/* Sole */}
      <g transform={`translate(790 120) rotate(${frame * 0.6})`} opacity={0.35 + 0.65 * s.live}>
        {Array.from({ length: 12 }, (_, i) => {
          const len = 26 + 22 * s.live + Math.sin(frame / 6 + i) * 4 * s.live;
          return <rect key={i} x={-4} y={-58 - len} width={8} height={len} rx={4} fill={C.sun} transform={`rotate(${i * 30})`} />;
        })}
        <circle r={46} fill="url(#sunG)" />
      </g>

      {/* Terreno */}
      <rect x={60} y={600} width={780} height={6} rx={3} fill={C.line} />

      {/* Corpo della casa */}
      <rect x={230} y={400} width={440} height={200} fill={C.bgAlt} stroke={C.line} strokeWidth={3} />
      {[280, 540].map((x) => (
        <g key={x}>
          <rect x={x} y={450} width={80} height={64} rx={6} fill="#0E1510" stroke={C.line} strokeWidth={3} />
          <rect x={x} y={450} width={80} height={64} rx={6} fill="#FFD36B" opacity={warm * 0.9} />
          <line x1={x + 40} y1={450} x2={x + 40} y2={514} stroke={C.bgAlt} strokeWidth={4} />
        </g>
      ))}
      <rect x={420} y={500} width={60} height={100} rx={4} fill="#0E1510" stroke={C.line} strokeWidth={3} />

      {/* Tetto */}
      <polygon points={poly([[roof.tl, roof.y0], [roof.tr, roof.y0], [roof.br, roof.y1], [roof.bl, roof.y1]])} fill="#2A362C" stroke={C.line} strokeWidth={3} />

      {/* Progetto: sagome dei moduli tratteggiate */}
      {panels.map(({ r, c, i }) => {
        const o = interpolate(s.plan * (ROWS * COLS + 6) - i, [0, 3], [0, 1], clamp);
        return <polygon key={`p${i}`} points={poly(panelPoly(r, c))} fill="none" stroke={C.primary} strokeWidth={2.5} strokeDasharray="8 6" opacity={o * (1 - s.install * 0.9)} />;
      })}

      {/* Installazione: moduli posati uno alla volta */}
      {panels.map(({ r, c, i }) => {
        const p = interpolate(s.install * (ROWS * COLS + 4) - i, [0, 3], [0, 1], { ...clamp, easing: theme.ease.out });
        const glint = s.live > 0 ? Math.max(0, Math.sin(frame / 9 - c * 0.6 - r * 0.4)) * 0.35 * s.live : 0;
        return (
          <g key={`m${i}`} opacity={p} transform={`translate(0 ${(1 - p) * -40})`}>
            <polygon points={poly(panelPoly(r, c))} fill="url(#pan)" stroke="#9DB8D8" strokeWidth={1.5} />
            <polygon points={poly(panelPoly(r, c))} fill="#FFFFFF" opacity={glint} />
          </g>
        );
      })}

      {/* Sopralluogo: linea di misura che percorre il tetto */}
      <g opacity={scanO}>
        <line x1={scanX} y1={220} x2={scanX} y2={612} stroke={C.sun} strokeWidth={4} strokeDasharray="10 8" />
        <circle cx={scanX} cy={220} r={10} fill={C.sun} />
      </g>
      <g opacity={ticks * (1 - s.install)}>
        <line x1={roof.bl} y1={440} x2={roof.bl + (roof.br - roof.bl) * ticks} y2={440} stroke={C.sun} strokeWidth={3} />
        {Array.from({ length: 11 }, (_, i) => roof.bl + ((roof.br - roof.bl) / 10) * i)
          .filter((x) => x <= roof.bl + (roof.br - roof.bl) * ticks + 1)
          .map((x, i) => <line key={i} x1={x} y1={430} x2={x} y2={450} stroke={C.sun} strokeWidth={3} />)}
      </g>

      {/* Pratiche: documento con timbro */}
      <g opacity={interpolate(s.docs, [0, 0.3], [0, 1], clamp) * interpolate(s.live, [0, 0.3], [1, 0], clamp)} transform={`translate(30 ${270 + (1 - Math.min(1, s.docs * 3)) * 40})`}>
        <rect width={150} height={190} rx={14} fill={C.text} />
        {[34, 62, 90, 118].map((y, i) => (
          <rect key={y} x={22} y={y} width={interpolate(s.docs, [0.2 + i * 0.1, 0.4 + i * 0.1], [0, i % 2 ? 80 : 106], clamp)} height={10} rx={5} fill="#B9C2BB" />
        ))}
        <g transform={`translate(112 156) scale(${interpolate(s.docs, [0.65, 0.85], [0, 1], { ...clamp, easing: theme.ease.out })})`}>
          <circle r={34} fill={C.primary} />
          <path d="M-15 1 L-4 12 L16 -10" stroke={C.bg} strokeWidth={8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </g>

      {/* Accumulo: batteria che si carica */}
      <g opacity={interpolate(s.install, [0.6, 1], [0, 1], clamp)}>
        <rect x={712} y={470} width={84} height={130} rx={14} fill={C.bgAlt} stroke={C.textDim} strokeWidth={3} />
        <rect x={738} y={460} width={32} height={12} rx={4} fill={C.textDim} />
        {[0, 1, 2, 3].map((k) => (
          <rect key={k} x={726} y={572 - k * 28} width={56} height={20} rx={5} fill={C.primary}
            opacity={interpolate(s.live, [0.15 + k * 0.17, 0.3 + k * 0.17], [0.12, 1], clamp)} />
        ))}
      </g>

      {/* Energia: punti che scorrono dal tetto alla batteria e alla casa */}
      {s.live > 0 &&
        Array.from({ length: 8 }, (_, k) => {
          const t = ((frame / 40 + k / 8) % 1);
          const path: [number, number][] = [[650, 330], [700, 330], [700, 440], [754, 440]];
          const seg = t * 3, j = Math.min(2, Math.floor(seg)), f = seg - j;
          const x = path[j][0] + (path[j + 1][0] - path[j][0]) * f, y = path[j][1] + (path[j + 1][1] - path[j][1]) * f;
          return <circle key={k} cx={x} cy={y} r={7} fill={C.sun} opacity={s.live * Math.sin(t * Math.PI)} />;
        })}
    </svg>
  );
};
