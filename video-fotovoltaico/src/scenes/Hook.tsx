import React from "react";
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Entrance, WordReveal, breathe, useExit } from "../components/Motion";
import { theme } from "../theme";

export const Hook: React.FC<{ length: number }> = ({ length }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const mark = spring({ frame, fps, config: theme.spring.bouncy });
  const turn = spring({ frame, fps, config: theme.spring.smooth });
  const exit = useExit(length);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", ...exit }}>
      <Img src={staticFile("simbolo.png")} style={{ width: 300, height: 300, marginBottom: 90, opacity: mark,
        transform: `scale(${interpolate(mark, [0, 1], [0.4, 1]) * breathe(frame, 0.02)}) rotate(${interpolate(turn, [0, 1], [-140, 0]) + frame * 0.25}deg)`,
        filter: `drop-shadow(0 0 70px ${theme.colors.glow})` }} />
      <WordReveal text="Il tuo fotovoltaico," delay={Math.round(fps * 0.25)} style={{ fontFamily: theme.fonts.display, fontWeight: 800, fontSize: 104, lineHeight: 1.05, letterSpacing: "-0.03em", color: theme.colors.text, justifyContent: "center" }} />
      <WordReveal text="chiavi in mano." delay={Math.round(fps * 0.55)} hero={["chiavi", "in", "mano."]} style={{ fontFamily: theme.fonts.display, fontWeight: 800, fontSize: 104, lineHeight: 1.05, letterSpacing: "-0.03em", color: theme.colors.text, justifyContent: "center", marginTop: 8 }} />
      <Entrance delay={Math.round(fps * 1.1)} style={{ marginTop: 48 }}>
        <div style={{ fontFamily: theme.fonts.body, fontSize: 46, color: theme.colors.textDim, textAlign: "center", maxWidth: 860, lineHeight: 1.3 }}>
          Dal sopralluogo al collaudo, pensiamo a tutto noi.
        </div>
      </Entrance>
    </AbsoluteFill>
  );
};
