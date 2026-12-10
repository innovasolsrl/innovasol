// Unica fonte di colori, caratteri, tempi e curve del video (Design System Innovasol).
import { Easing } from "remotion";

export const theme = {
  colors: {
    bg: "#141C16", // fondo
    bgAlt: "#1F2A22", // verde scuro Innovasol, superfici
    primary: "#86BB46", // verde Innovasol: il colore protagonista
    primaryDark: "#4A7A1E", // verde scuro Innovasol
    sun: "#F2A900", // giallo sole
    panel: "#1D3557", // moduli fotovoltaici
    panelLine: "#4F7CAC",
    text: "#F3F7EC",
    textDim: "#A7B3AA",
    line: "rgba(243,247,236,0.14)",
    glow: "rgba(134,187,70,0.45)",
  },
  fonts: {
    display: "Montserrat",
    body: "'Source Sans 3'",
  },
  ease: {
    out: Easing.bezier(0.16, 1, 0.3, 1),
    inOut: Easing.bezier(0.83, 0, 0.17, 1),
    in: Easing.bezier(0.7, 0, 0.84, 0),
  },
  spring: {
    snappy: { damping: 14, stiffness: 160, mass: 0.6 },
    smooth: { damping: 20, stiffness: 90, mass: 1 },
    bouncy: { damping: 11, stiffness: 170, mass: 0.7 },
  },
  // Durate in secondi; i fotogrammi si ricavano da fps. 120 BPM: un battito = 0,5 s.
  timing: { hook: 3, step: 2.5, steps: 5, payoff: 5, cta: 6 },
  contacts: { tel: "095 836 3670", mail: "info@innovasol.it", place: "Acireale (CT)" },
} as const;

export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export const sceneFrames = (fps: number) => {
  const t = theme.timing;
  const hook = Math.round(t.hook * fps);
  const step = Math.round(t.step * fps);
  const steps = step * t.steps;
  const payoff = Math.round(t.payoff * fps);
  const cta = Math.round(t.cta * fps);
  return { hook, step, steps, payoff, cta, total: hook + steps + payoff + cta };
};
