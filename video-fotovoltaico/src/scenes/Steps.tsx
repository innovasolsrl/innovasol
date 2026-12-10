import React from "react";
import { AbsoluteFill, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { House } from "../components/House";
import { Entrance, float } from "../components/Motion";
import { clamp, theme } from "../theme";

export const STEPS = [
  { title: "Sopralluogo", text: "Vediamo tetto, consumi e impianto elettrico di casa tua." },
  { title: "Progetto", text: "Studio 3D del tetto e produzione stimata con PVGIS." },
  { title: "Pratiche", text: "Burocrazia e documenti? Li seguiamo noi." },
  { title: "Installazione", text: "Moduli, inverter e accumulo montati dalle nostre squadre." },
  { title: "Collaudo", text: "Verifiche finali e dichiarazione di conformità DM 37/08." },
];

const StepText: React.FC<{ i: number; step: number; last: boolean }> = ({ i, step, last }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const d = Math.round(fps / 3);
  const t = last ? 0 : interpolate(frame, [step - d, step - 1], [0, 1], { ...clamp, easing: theme.ease.in });
  const num = spring({ frame, fps, config: theme.spring.snappy });
  return (
    <div style={{ position: "absolute", left: 90, right: 90, top: 0, opacity: 1 - t, transform: `translateX(${-80 * t}px)`, filter: t > 0 ? `blur(${5 * t}px)` : undefined }}>
      <div style={{ fontFamily: theme.fonts.display, fontWeight: 700, fontSize: 40, letterSpacing: "0.12em", color: theme.colors.sun,
        opacity: num, transform: `translateY(${interpolate(num, [0, 1], [24, 0])}px)` }}>
        {String(i + 1).padStart(2, "0")} <span style={{ color: theme.colors.textDim }}>/ 0{STEPS.length}</span>
      </div>
      <Entrance delay={3} style={{ marginTop: 14 }}>
        <div style={{ fontFamily: theme.fonts.display, fontWeight: 800, fontSize: 112, letterSpacing: "-0.03em", lineHeight: 1.02, color: theme.colors.text }}>{STEPS[i].title}</div>
      </Entrance>
      <Entrance delay={8} style={{ marginTop: 26 }}>
        <div style={{ fontFamily: theme.fonts.body, fontSize: 48, lineHeight: 1.3, color: theme.colors.textDim, maxWidth: 880 }}>{STEPS[i].text}</div>
      </Entrance>
    </div>
  );
};

export const Steps: React.FC<{ step: number }> = ({ step }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const cur = Math.min(STEPS.length - 1, Math.floor(frame / step));
  const prog = (k: number) => interpolate(frame, [k * step + 4, (k + 1) * step - 4], [0, 1], { ...clamp, easing: theme.ease.inOut });
  const house = spring({ frame, fps, config: theme.spring.smooth });
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: 40, right: 40, top: 360, opacity: house,
        transform: `translateY(${interpolate(house, [0, 1], [60, 0]) + float(frame)}px) scale(${interpolate(house, [0, 1], [0.92, 1])})` }}>
        <House s={{ scan: prog(0), plan: prog(1), docs: prog(2), install: prog(3), live: prog(4) }} style={{ width: "100%" }} />
      </div>
      <div style={{ position: "absolute", top: 1210, left: 0, right: 0 }}>
        {STEPS.map((_, k) => (
          <Sequence key={k} from={k * step} durationInFrames={k === STEPS.length - 1 ? undefined : step} layout="none">
            <StepText i={k} step={step} last={k === STEPS.length - 1} />
          </Sequence>
        ))}
      </div>
      {/* Avanzamento */}
      <div style={{ position: "absolute", top: 1660, left: 90, display: "flex", gap: 14 }}>
        {STEPS.map((_, k) => {
          const on = interpolate(frame, [k * step, k * step + 10], [0, 1], { ...clamp, easing: theme.ease.out });
          return <div key={k} style={{ height: 10, borderRadius: 5, width: 40 + 60 * (k === cur ? on : 0),
            background: k <= cur ? theme.colors.text : theme.colors.line, opacity: k <= cur ? 0.4 + 0.6 * on : 1 }} />;
        })}
      </div>
    </AbsoluteFill>
  );
};
