import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { clamp, theme } from "../theme";

// Entrata: opacità + salita + scala, con molla.
export const Entrance: React.FC<{ delay?: number; children: React.ReactNode; style?: React.CSSProperties; rise?: number }> = ({ delay = 0, children, style, rise = 40 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - delay, fps, config: theme.spring.smooth });
  return (
    <div style={{ opacity: p, transform: `translateY(${interpolate(p, [0, 1], [rise, 0])}px) scale(${interpolate(p, [0, 1], [0.94, 1])})`, ...style }}>
      {children}
    </div>
  );
};

export const WordReveal: React.FC<{ text: string; delay?: number; per?: number; style?: React.CSSProperties; hero?: string[] }> = ({ text, delay = 0, per = 3, style, hero = [] }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div style={{ display: "flex", flexWrap: "wrap", columnGap: 22, ...style }}>
      {text.split(" ").map((word, i) => {
        const p = spring({ frame: frame - delay - i * per, fps, config: theme.spring.snappy });
        return (
          <span key={i} style={{ display: "inline-block", opacity: p, color: hero.includes(word) ? theme.colors.primary : undefined,
            transform: `translateY(${interpolate(p, [0, 1], [34, 0])}px) scale(${interpolate(p, [0, 1], [0.96, 1])})` }}>{word}</span>
        );
      })}
    </div>
  );
};

// Uscita veloce (≈ 1/3 di secondo) a fine sequenza: restituisce lo stile da applicare.
export const useExit = (length: number, enabled = true): React.CSSProperties => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!enabled) return {};
  const d = Math.round(fps / 3);
  const t = interpolate(frame, [length - d, length - 1], [0, 1], { ...clamp, easing: theme.ease.in });
  return { opacity: 1 - t, transform: `translateY(${-42 * t}px) scale(${1 + 0.04 * t})`, filter: t > 0 ? `blur(${6 * t}px)` : undefined };
};

export const breathe = (frame: number, amount = 0.015) => 1 + Math.sin(frame / 22) * amount;
export const float = (frame: number, px = 4) => Math.sin(frame / 30) * px;
