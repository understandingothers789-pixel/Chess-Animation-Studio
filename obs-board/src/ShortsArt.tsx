import React from "react";
import { badgeColors, type Badge, type Square } from "./model";
import { type Line } from "./shorts";

type Point = number[];
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const easeOut = (n: number) => 1 - (1 - clamp(n)) ** 3;

export function PuzzleClock({
  remaining,
  total,
  color,
  at,
}: {
  remaining: number;
  total: number;
  color: string;
  at: Point;
}) {
  const beat = 1 - (remaining % 1000) / 1000;
  return (
    <g data-countdown={Math.ceil(remaining / 1000)}>
      <rect
        x=".045"
        y=".045"
        width="7.91"
        height="7.91"
        pathLength="1"
        fill="none"
        stroke="#102426"
        strokeWidth=".09"
      />
      <rect
        x=".045"
        y=".045"
        width="7.91"
        height="7.91"
        pathLength="1"
        fill="none"
        stroke={color}
        strokeWidth=".075"
        strokeDasharray={remaining / total + " 1"}
      />
      <g
        transform={`translate(${at[0] + 0.5} ${at[1] + 0.5}) scale(${1 + 0.08 * (1 - easeOut(beat * 4))})`}
      >
        <circle r=".438" fill="#112226" stroke="#fff" strokeWidth=".027" />
        <circle
          r=".375"
          fill="none"
          stroke={color}
          strokeWidth=".059"
          pathLength="1"
          transform="rotate(-90)"
          strokeDasharray={remaining / total + " 1"}
          strokeLinecap="round"
        />
        <text
          y=".182"
          textAnchor="middle"
          fill="white"
          fontSize=".53"
          fontWeight="850"
        >
          {Math.ceil(remaining / 1000)}
        </text>
      </g>
    </g>
  );
}

// Sample the same eased, lifted path as the piece. The tail catches up
// before touchdown, avoiding a hard cut on the landing frame.
export function Comet({
  point,
  raw,
  color,
}: {
  point: (at: number) => Point;
  raw: number;
  color: string;
}) {
  const length = Math.min(raw, 0.44, (1 - raw) * 2.2);
  const points = Array.from({ length: 10 }, (_, i) =>
    point(raw - length * (1 - i / 9)),
  );
  return (
    <g data-comet="" opacity={Math.min(1, length * 9)}>
      {points.slice(1).map(([x, y], i) => {
        const [a, b] = points[i];
        const w = (i + 1) / 9;
        return (
          <g key={i} strokeLinecap="round">
            <line
              x1={a}
              y1={b}
              x2={x}
              y2={y}
              stroke={color}
              strokeWidth={0.34 * w}
              opacity={0.13 + w * 0.22}
            />
            <line
              x1={a}
              y1={b}
              x2={x}
              y2={y}
              stroke={color}
              strokeWidth={0.16 * w}
            />
            <line
              x1={a}
              y1={b}
              x2={x}
              y2={y}
              stroke="#fffadf"
              strokeWidth={0.054 * w}
            />
            {i % 2 === 0 && (
              <circle
                cx={a + 0.17 * Math.sin(i * 7)}
                cy={b + 0.18 * Math.cos(i * 4)}
                r={0.028 + 0.022 * w}
                fill="white"
              />
            )}
          </g>
        );
      })}
    </g>
  );
}

export function AttackReveal({
  lines,
  move,
  position,
  phase,
  color,
}: {
  lines: Line[];
  move: Line;
  position: (square: Square) => Point;
  phase: number;
  color: string;
}) {
  const route = lines.length === 0;
  return (
    <g data-reveal={route ? "route" : "attack"}>
      {(route ? [move] : lines).map(({ from, to }, i) => {
        const [x, y] = position(from);
        const [u, v] = position(to);
        const distance = Math.hypot(u - x, v - y);
        const angle = (Math.atan2(v - y, u - x) * 180) / Math.PI;
        const progress = easeOut((phase - i * 0.11) / 0.31);
        const tip = 0.29 + (distance - 0.72) * progress;
        const focus = easeOut((phase - i * 0.11 - 0.13) / 0.15);
        return (
          <g key={from + to} data-line={from + "-" + to}>
            <g
              transform={`translate(${x + 0.5} ${y + 0.5}) rotate(${angle})`}
              opacity={clamp(progress * 3)}
            >
              <path
                d={`M.29 0H${tip}m-.14 -.105L${tip} 0l-.14 .105`}
                fill="none"
                stroke="#172028"
                strokeWidth=".13"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={`M.29 0H${tip}m-.14 -.105L${tip} 0l-.14 .105`}
                fill="none"
                stroke={color}
                strokeWidth=".075"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
            <g
              transform={`translate(${u + 0.5} ${v + 0.5}) scale(${1 + 0.2 * (1 - focus)})`}
              opacity={focus}
            >
              {[0, 90, 180, 270].map((angle) => (
                <g
                  key={angle}
                  transform={`rotate(${angle})`}
                  fill="none"
                  strokeLinecap="round"
                >
                  <path
                    d="M-.438 -.213V-.37Q-.438 -.438 -.37 -.438H-.213"
                    stroke="#142126"
                    strokeWidth=".113"
                  />
                  <path
                    d="M-.438 -.213V-.37Q-.438 -.438 -.37 -.438H-.213"
                    stroke={color}
                    strokeWidth=".064"
                  />
                </g>
              ))}
            </g>
          </g>
        );
      })}
    </g>
  );
}

export function MoveBadge({
  badge,
  at,
  phase,
}: {
  badge: Badge;
  at: Point;
  phase: number;
}) {
  const x = Math.min(at[0] + 0.94, 7.69);
  const y = Math.max(at[1] + 0.06, 0.31);
  const scale =
    easeOut(phase / 0.12) + 0.12 * Math.sin(clamp(phase / 0.23) * Math.PI);
  return (
    <g data-badge={badge} transform={`translate(${x} ${y}) scale(${scale})`}>
      <circle cy=".027" r=".266" fill="#142127" opacity=".56" />
      <circle
        r=".249"
        fill={badgeColors[badge]}
        stroke="white"
        strokeWidth=".026"
      />
      <text
        textAnchor="middle"
        y=".108"
        fill="white"
        fontWeight="950"
        fontSize=".325"
        fontFamily="Arial,sans-serif"
      >
        {badge}
      </text>
    </g>
  );
}
