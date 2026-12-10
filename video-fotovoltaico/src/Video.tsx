import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useVideoConfig } from "remotion";
import { BgMesh, Grade, Grain, Vignette } from "./components/Layers";
import { CTA } from "./scenes/CTA";
import { Hook } from "./scenes/Hook";
import { Payoff } from "./scenes/Payoff";
import { Steps } from "./scenes/Steps";
import { sceneFrames } from "./theme";

export const Video: React.FC = () => {
  const { fps } = useVideoConfig();
  const f = sceneFrames(fps);
  const a = f.hook, b = a + f.steps, c = b + f.payoff;
  return (
    <AbsoluteFill>
      <BgMesh />
      <Sequence durationInFrames={f.hook}><Hook length={f.hook} /></Sequence>
      <Sequence from={a} durationInFrames={f.steps}><Steps step={f.step} /></Sequence>
      <Sequence from={b} durationInFrames={f.payoff}><Payoff length={f.payoff} /></Sequence>
      <Sequence from={c} durationInFrames={f.cta}><CTA length={f.cta} /></Sequence>
      <Grade />
      <Grain />
      <Vignette />
      <Audio src={staticFile("audio/colonna.wav")} />
    </AbsoluteFill>
  );
};
