import React from "react";
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { IconMail, IconPhone, IconPin } from "../components/Icons";
import { Entrance, breathe } from "../components/Motion";
import { clamp, theme } from "../theme";

export const CTA: React.FC<{ length: number }> = ({ length }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const wipe = interpolate(frame, [4, Math.round(fps * 0.9)], [0, 100], { ...clamp, easing: theme.ease.out });
  const logo = spring({ frame, fps, config: theme.spring.smooth });
  const end = interpolate(frame, [length - Math.round(fps / 3), length - 1], [1, 0], { ...clamp, easing: theme.ease.in });
  const row = { display: "flex", alignItems: "center", gap: 24, fontFamily: theme.fonts.body, fontWeight: 600, fontSize: 50, color: theme.colors.text } as const;
  const c = theme.contacts;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: end }}>
      <Img src={staticFile("logo.png")} style={{ width: 900, clipPath: `inset(0 ${100 - wipe}% 0 0)`, opacity: logo,
        transform: `scale(${interpolate(logo, [0, 1], [0.92, 1]) * breathe(frame, 0.008)})` }} />
      <Entrance delay={Math.round(fps * 1.1)} style={{ marginTop: 110 }}>
        <div style={{ fontFamily: theme.fonts.display, fontWeight: 800, fontSize: 60, color: theme.colors.bg, background: theme.colors.primary,
          padding: "30px 60px", borderRadius: 999, letterSpacing: "-0.01em", transform: `scale(${breathe(frame, 0.02)})`,
          boxShadow: `0 0 60px ${theme.colors.primary}66, 0 0 120px ${theme.colors.primary}33` }}>
          Richiedi il tuo sopralluogo
        </div>
      </Entrance>
      <div style={{ marginTop: 90, display: "flex", flexDirection: "column", gap: 34 }}>
        {[[<IconPhone key="p" />, c.tel], [<IconMail key="m" />, c.mail], [<IconPin key="a" />, c.place]].map(([icon, label], i) => (
          <Entrance key={i} delay={Math.round(fps * 1.6) + i * 5} rise={24}>
            <div style={row}>{icon}<span>{label}</span></div>
          </Entrance>
        ))}
      </div>
    </AbsoluteFill>
  );
};
