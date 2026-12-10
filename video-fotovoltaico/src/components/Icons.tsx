import React from "react";
import { theme } from "../theme";

const s = { fill: "none", stroke: theme.colors.text, strokeWidth: 2.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
export const IconPhone: React.FC<{ size?: number }> = ({ size = 44 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24"><path {...s} d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2" /></svg>
);
export const IconMail: React.FC<{ size?: number }> = ({ size = 44 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24"><rect {...s} x="3" y="5" width="18" height="14" rx="2" /><path {...s} d="m3 7 9 6 9-6" /></svg>
);
export const IconPin: React.FC<{ size?: number }> = ({ size = 44 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24"><path {...s} d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z" /><circle {...s} cx="12" cy="9" r="2.5" /></svg>
);
