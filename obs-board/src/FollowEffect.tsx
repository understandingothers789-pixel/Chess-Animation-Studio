import React, { useId } from "react";
import { cinematicParticle } from "../../src/core/cinematicParticle";
import { accentEffects, type AccentName } from "./model";

type Props = {
  name: AccentName;
  x: number;
  y: number;
  phase: number;
  strength: number;
  color?: string;
  spread?: number;
};

const tiles = Array.from(
  { length: 64 },
  (_, i) => [i % 8, Math.floor(i / 8)] as const,
);
const rays = Array.from({ length: 13 }, (_, i) => ({
  angle: i * (360 / 13) + Math.sin(i * 3.12) * 9,
  length: 0.18 + (i % 5) * 0.07,
}));
const sparkIndices = Array.from({ length: 22 }, (_, i) => i);
const confettiPalette = ["#ffc969", "#eb9dff", "#72d4ff", "#fff4d4"];
const unit = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number) => {
  const v = unit(value);
  return v * v * (3 - 2 * v);
};

export function FollowEffect(props: Props) {
  const gradient = useId();
  const { name, x, y, phase, strength } = props;
  const color = props.color ?? accentEffects[name].color;
  const spread = props.spread ?? 1;
  const entrance = smooth(phase / 0.13);
  const exit = 1 - smooth((phase - 0.65) / 0.35);
  const reveal = entrance * exit * strength;
  const decay = (1 - phase) ** 2 * strength;
  let graphic: React.ReactNode;

  switch (name) {
    case "Board ripple": {
      const leadingEdge = phase * 4.15 * spread;
      graphic = tiles.map(([file, rank]) => {
        const gap = Math.hypot(file + 0.5 - x, rank + 0.5 - y) - leadingEdge;
        const opacity = Math.exp(-((gap / 0.58) ** 2)) * reveal * 0.76;
        return opacity < 0.015 ? null : (
          <rect
            key={file + rank * 8}
            x={file}
            y={rank}
            width="1"
            height="1"
            fill={color}
            opacity={opacity}
          />
        );
      });
      break;
    }
    case "Impact streaks":
      graphic = (
        <g transform={`translate(${x} ${y}) scale(${spread})`} opacity={decay}>
          <circle
            r={0.34 + phase * 1.2}
            stroke={color}
            strokeWidth="0.06"
            fill="none"
          />
          {rays.map(({ angle, length }, i) => {
            const start = 0.44 + (i % 3) * 0.09 + phase * 0.95;
            return (
              <line
                key={i}
                transform={`rotate(${angle})`}
                x1={start}
                x2={start + length}
                y1="0"
                y2="0"
                stroke={i % 3 ? color : "#fff7de"}
                strokeWidth="0.043"
                strokeLinecap="round"
              />
            );
          })}
        </g>
      );
      break;
    case "Target lock":
      graphic = (
        <g
          transform={`translate(${x} ${y}) scale(${spread * (0.88 + 0.8 * (1 - entrance))})`}
          fill="none"
          stroke={color}
          opacity={Math.min(1, reveal * 1.25)}
        >
          <rect
            x="-.48"
            y="-.48"
            width=".96"
            height=".96"
            rx=".16"
            strokeWidth=".042"
            strokeDasharray=".31 .22"
          />
          <circle r=".39" strokeWidth=".023" />
          {[0, 90, 180, 270].map((angle) => (
            <path
              key={angle}
              transform={`rotate(${angle})`}
              d="M-.26 -.55H-.55v.29"
              strokeWidth=".066"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </g>
      );
      break;
    case "Spotlight":
      graphic = (
        <>
          <defs>
            <radialGradient
              id={gradient}
              gradientUnits="userSpaceOnUse"
              cx={x}
              cy={y}
              r={1.65 * spread}
            >
              <stop offset="12%" stopColor={color} stopOpacity=".18" />
              <stop offset="46%" stopColor={color} stopOpacity=".055" />
              <stop offset="100%" stopColor="#111622" stopOpacity=".76" />
            </radialGradient>
          </defs>
          <rect
            width="8"
            height="8"
            fill={`url(#${gradient})`}
            opacity={reveal}
          />
        </>
      );
      break;
    case "Capture sparks":
    case "Confetti": {
      const confetti = name === "Confetti";
      graphic = (
        <g transform={`translate(${x} ${y})`}>
          {!confetti && (
            <circle
              r={(0.2 + phase * 1.58) * spread}
              opacity={decay * 0.84}
              stroke={color}
              strokeWidth=".045"
              fill="none"
            />
          )}
          {sparkIndices.map((i) => {
            const particle = cinematicParticle(
              i,
              phase * 0.92,
              spread * (confetti ? 1.9 : 1.65),
              i % 2,
            );
            const liftedY =
              particle.y +
              (confetti
                ? phase * phase * 1.22 - particle.z
                : -particle.z * 0.25);
            const tint =
              i % 3 === 0
                ? color
                : confetti
                  ? confettiPalette[i % 4]
                  : "#fff5cc";
            const opacity = confetti
              ? strength * (1 - smooth((phase - 0.48) / 0.52))
              : decay;
            const transform = `translate(${particle.x} ${liftedY}) rotate(${particle.rotation * 78 + phase * 192})`;
            return (
              <rect
                key={i}
                transform={transform}
                x="-.022"
                y="-.041"
                rx={confetti ? 0 : 0.023}
                width={i % 4 ? ".049" : ".068"}
                height={confetti ? ".11" : ".086"}
                fill={tint}
                opacity={opacity}
              />
            );
          })}
        </g>
      );
      break;
    }
  }

  return (
    <svg
      viewBox="0 0 8 8"
      aria-hidden="true"
      data-follow-effect={name}
      className={`board-accent ${name === "Board ripple" ? "board-accent-under" : ""}`}
    >
      {graphic}
    </svg>
  );
}
