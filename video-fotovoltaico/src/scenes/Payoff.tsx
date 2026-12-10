import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { House } from "../components/House";
import { Entrance, WordReveal, float, useExit } from "../components/Motion";
import { theme } from "../theme";

const CHIPS = ["Fotovoltaico", "Accumulo", "Pratiche", "Collaudo"];

export const Payoff: React.FC<{ length: number }> = ({ length }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const exit = useExit(length);
  const zoom = spring({ frame, fps, config: theme.spring.smooth });
  return (
    <AbsoluteFill style={exit}>
      {/* La casa completa si rimpicciolisce verso l'alto */}
      <div style={{ position: "absolute", left: 40, right: 40, top: interpolate(zoom, [0, 1], [300, 250]),
        transform: `scale(${interpolate(zoom, [0, 1], [1, 0.78])}) translateY(${float(frame)}px)`, transformOrigin: "50% 0%",
        filter: `drop-shadow(0 0 60px ${theme.colors.glow})` }}>
        <House s={{ scan: 1, plan: 1, docs: 1, install: 1, live: 1 }} style={{ width: "100%" }} />
      </div>
      <div style={{ position: "absolute", top: 1010, left: 90, right: 90 }}>
        <WordReveal text="Un solo referente." delay={Math.round(fps * 0.3)} style={{ fontFamily: theme.fonts.display, fontWeight: 800, fontSize: 100, letterSpacing: "-0.03em", lineHeight: 1.05, color: theme.colors.text }} />
        <WordReveal text="Dall'idea all'energia." delay={Math.round(fps * 0.75)} hero={["all'energia."]} style={{ fontFamily: theme.fonts.display, fontWeight: 800, fontSize: 100, letterSpacing: "-0.03em", lineHeight: 1.05, color: theme.colors.text, marginTop: 10 }} />
        <div style={{ display: "flex", flexWrap: "wrap", gap: 18, marginTop: 64 }}>
          {CHIPS.map((c, i) => (
            <Entrance key={c} delay={Math.round(fps * 1.5) + i * 5} rise={24}>
              <div style={{ fontFamily: theme.fonts.body, fontWeight: 600, fontSize: 40, color: theme.colors.text, padding: "14px 30px", borderRadius: 999,
                border: `2px solid ${theme.colors.line}`, background: "rgba(31,42,34,0.75)" }}>{c}</div>
            </Entrance>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};
