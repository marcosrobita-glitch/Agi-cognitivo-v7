import React from "react";

export type AxiomaEmblemMood = "idle" | "thinking" | "paused" | "fired";
export type BuddyFaceMood = AxiomaEmblemMood;

export interface BuddyResolvedPalette {
  isDark: boolean;
  bg: string;
  card: string;
  card2: string;
  text: string;
  text2: string;
  muted: string;
  line: string;
  outline: string;
  accent: string;
  onAccent: string;
  accentSoft: string;
  ok: string;
  err: string;
}

function hexLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return 0.4;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function resolveBuddyPalette(
  mode: "system" | "light" | "dark",
  surface: "axioma_obsidian" | "slate_lab" | "void_black" | "warm" | "neutral" | "black" | string,
  accent: string
): BuddyResolvedPalette {
  const prefersDark =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = mode === "dark" ? true : mode === "light" ? false : prefersDark;
  const rawAccent = /^#[0-9a-fA-F]{6}$/.test(accent) ? accent : "#06B6D4";
  const validAccent = rawAccent.toUpperCase() === "#D97757" ? "#06B6D4" : rawAccent;
  const onAccent = hexLuminance(validAccent) > 0.56 ? "#020617" : "#F8FAFC";

  if (isDark) {
    const surfaces =
      surface === "slate_lab" || surface === "neutral"
        ? { bg: "#0B1120", card: "#111827", card2: "#1E293B" }
        : surface === "void_black" || surface === "black"
          ? { bg: "#000000", card: "#090D16", card2: "#131B2E" }
          : { bg: "#020617", card: "#0F172A", card2: "#1E293B" };

    return {
      isDark: true,
      ...surfaces,
      text: "#F1F5F9",
      text2: "#CBD5E1",
      muted: "#94A3B8",
      line: "rgba(148, 163, 184, 0.16)",
      outline: "rgba(148, 163, 184, 0.28)",
      accent: validAccent,
      onAccent,
      accentSoft: `${validAccent}24`,
      ok: "#10B981",
      err: "#F43F5E",
    };
  }

  const surfaces =
    surface === "slate_lab" || surface === "neutral"
      ? { bg: "#F1F5F9", card: "#FFFFFF", card2: "#E2E8F0" }
      : { bg: "#F8FAFC", card: "#FFFFFF", card2: "#F1F5F9" };

  return {
    isDark: false,
    ...surfaces,
    text: "#0F172A",
    text2: "#334155",
    muted: "#64748B",
    line: "rgba(15, 23, 42, 0.10)",
    outline: "rgba(15, 23, 42, 0.20)",
    accent: validAccent,
    onAccent,
    accentSoft: `${validAccent}1F`,
    ok: "#059669",
    err: "#DC2626",
  };
}

interface AxiomaCoreEmblemProps {
  mood?: AxiomaEmblemMood;
  size?: number;
  className?: string;
  accent?: string;
}

/**
 * Emblema geométrico Axioma (Núcleo Cuaterniónico QNSS / Kernel Cerrado AGI v7.0)
 */
export const AxiomaCoreEmblem: React.FC<AxiomaCoreEmblemProps> = ({
  mood = "idle",
  size = 42,
  className = "",
  accent = "#06B6D4",
}) => {
  const coreColor =
    mood === "paused"
      ? "#F59E0B"
      : mood === "fired"
        ? "#38BDF8"
        : mood === "thinking"
          ? "#22D3EE"
          : accent || "#06B6D4";
  const secondaryColor = mood === "paused" ? "#FBBF24" : "#10B981";
  const uid = React.useId().replace(/:/g, "");

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`ax-bg-${uid}`} cx="50%" cy="38%" r="65%">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="68%" stopColor="#0B1120" />
          <stop offset="100%" stopColor="#020617" />
        </radialGradient>
        <linearGradient id={`ax-ring-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={coreColor} />
          <stop offset="100%" stopColor={secondaryColor} />
        </linearGradient>
      </defs>

      {/* Base obsidian neural disc */}
      <circle cx="32" cy="32" r="29" fill={`url(#ax-bg-${uid})`} stroke="rgba(148,163,184,0.28)" strokeWidth="1.4" />

      {/* Outer quaternion gauge ticks */}
      <circle
        cx="32"
        cy="32"
        r="24.5"
        fill="none"
        stroke={coreColor}
        strokeOpacity="0.28"
        strokeWidth="1"
        strokeDasharray="3 3"
      />

      {/* Active orbital arc */}
      <g>
        <path
          d="M 32 9 A 23 23 0 0 1 55 32"
          fill="none"
          stroke={`url(#ax-ring-${uid})`}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M 32 55 A 23 23 0 0 1 9 32"
          fill="none"
          stroke={secondaryColor}
          strokeOpacity="0.7"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {mood === "thinking" && (
          <animateTransform
            attributeName="transform"
            type="rotate"
            from="0 32 32"
            to="360 32 32"
            dur="2.4s"
            repeatCount="indefinite"
          />
        )}
      </g>

      {/* Inner octahedral / hexagonal lattice */}
      <polygon
        points="32,14 47.6,23 47.6,41 32,50 16.4,41 16.4,23"
        fill="rgba(6, 182, 212, 0.06)"
        stroke={coreColor}
        strokeOpacity="0.65"
        strokeWidth="1.35"
      />

      {/* Crosshair causal axes */}
      <line x1="32" y1="14" x2="32" y2="50" stroke={coreColor} strokeOpacity="0.28" strokeWidth="1" />
      <line x1="16.4" y1="23" x2="47.6" y2="41" stroke={coreColor} strokeOpacity="0.28" strokeWidth="1" />
      <line x1="47.6" y1="23" x2="16.4" y2="41" stroke={coreColor} strokeOpacity="0.28" strokeWidth="1" />

      {/* Central vector diamond & state core */}
      <polygon
        points="32,22 41,32 32,42 23,32"
        fill="#020617"
        stroke={`url(#ax-ring-${uid})`}
        strokeWidth="1.8"
      />

      {mood === "paused" ? (
        <>
          <rect x="28.6" y="27.2" width="2.4" height="9.6" rx="1" fill="#F59E0B" />
          <rect x="33" y="27.2" width="2.4" height="9.6" rx="1" fill="#F59E0B" />
        </>
      ) : (
        <circle cx="32" cy="32" r={mood === "fired" ? "4.2" : "3.3"} fill={coreColor}>
          {mood === "thinking" && (
            <animate attributeName="r" values="2.6;4.2;2.6" dur="1.1s" repeatCount="indefinite" />
          )}
        </circle>
      )}

      {/* Four cardinal telemetry vertices */}
      <circle cx="32" cy="14" r="1.9" fill={secondaryColor} />
      <circle cx="47.6" cy="41" r="1.7" fill={coreColor} />
      <circle cx="16.4" cy="41" r="1.7" fill={coreColor} />
    </svg>
  );
};

export const BuddyMascotFace = AxiomaCoreEmblem;
