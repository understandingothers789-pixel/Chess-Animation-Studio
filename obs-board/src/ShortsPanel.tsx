import React, { memo, useMemo } from "react";
import { Timer, Orbit, GitFork, Play, Sparkles } from "lucide-react";
import {
  badgeColors,
  phaseStart,
  revealDuration,
  type Badge,
  type Node,
  type Shorts,
  type Style,
} from "./model";
import { attackLines, shortsColor } from "./shorts";

type Props = {
  node: Node;
  layout: Style["captionLayout"];
  changeLayout: (layout: NonNullable<Style["captionLayout"]>) => void;
  apply: (next: Shorts | undefined, mode: "full" | "move" | "still") => void;
  replay: () => void;
  seek: (at: number) => void;
};
export const ShortsPanel = memo(function ShortsPanel({
  node,
  apply,
  replay,
  seek,
  layout,
  changeLayout,
}: Props) {
  const fx = node.motion.shorts;
  const to = node.move?.to;
  const lines = useMemo(
    () => (to ? attackLines(node.fen, to) : []),
    [node.fen, to],
  );
  if (!node.move) return null;
  const route = !lines.length;
  const targetText = lines.map((l) => l.from + " → " + l.to).join("  ·  ");
  const landing = phaseStart(node, "On landing");
  const travel = node.motion.travel;
  const preview = (stage: "timer" | "comet" | "landing") =>
    seek(
      stage === "timer"
        ? 250
        : stage === "comet"
          ? landing - travel * 0.45
          : landing + revealDuration(fx) * 0.55,
    );
  function change(patch: Shorts, full = false) {
    const next = { ...fx, ...patch };
    apply(
      next.countdown || next.comet || next.lines || next.badge
        ? next
        : undefined,
      full ? "full" : "move",
    );
  }
  return (
    <section className="shorts-panel" aria-label="Shorts effects">
      <div className="move-heading">
        <h3>
          <Sparkles size={15} /> Shorts effects <span>· {node.san}</span>
        </h3>
        <button className="shorts-replay" onClick={replay}>
          <Play size={12} fill="currentColor" /> Replay move
        </button>
      </div>
      <div className="shorts-tools">
        <button
          aria-pressed={!!fx?.countdown}
          onClick={() =>
            change({ countdown: fx?.countdown ? undefined : 3 }, true)
          }
          title="Give viewers time to guess before hints and memes appear."
        >
          <Timer /> Countdown
        </button>
        <button
          aria-pressed={!!fx?.comet}
          onClick={() => change({ comet: !fx?.comet })}
          title="Follow the moving piece with a tapered trail of light."
        >
          <Orbit /> Comet
        </button>
        <button
          aria-pressed={!!fx?.lines}
          onClick={() => change({ lines: !fx?.lines })}
          title={
            route
              ? "No attacked pieces here. Trace the move after landing."
              : "Show attacks after landing · " + targetText
          }
        >
          <GitFork /> {route ? "Move trace" : "Attacks"}
        </button>
        <button
          aria-pressed={!!fx?.badge}
          onClick={() => change({ badge: fx?.badge ? undefined : "!!" })}
          title="Color the start and finish and pop a symbol onto the landing square."
        >
          <span
            aria-hidden="true"
            className="shorts-symbol"
            style={{ background: badgeColors[fx?.badge ?? "!!"] }}
          >
            {fx?.badge ?? "!!"}
          </span>{" "}
          Badge
        </button>
      </div>
      {!fx && (
        <p className="muted small">
          {route
            ? "Choose an effect to apply and play it."
            : "Choose Attacks to show " + targetText}
        </p>
      )}
      {fx && (
        <>
          {fx.countdown && (
            <div className="shorts-options">
              <label>
                Countdown
                <select
                  aria-label="Countdown length"
                  value={fx.countdown}
                  onChange={(e) =>
                    change({ countdown: Number(e.target.value) }, true)
                  }
                >
                  {[1, 2, 3, 4, 5].map((s) => (
                    <option key={s} value={s}>
                      {s} s
                    </option>
                  ))}
                </select>
              </label>
              <button onClick={() => preview("timer")}>See timer</button>
            </div>
          )}
          {fx.countdown && (
            <label className="small shorts-question">
              Top caption until landing
              <input
                placeholder="Optional · Can you win the queen?"
                maxLength={80}
                value={fx.question ?? ""}
                onChange={(event) => {
                  apply({ ...fx, question: event.target.value }, "still");
                  preview("timer");
                }}
              />
            </label>
          )}
          {fx.countdown && fx.question?.trim() && (
            <label className="small check">
              <input
                type="checkbox"
                checked={layout === "bands"}
                onChange={(e) =>
                  changeLayout(e.target.checked ? "bands" : "inside")
                }
              />
              Keep captions outside the board for this project
            </label>
          )}
          {fx.badge && (
            <div
              className="badge-choices"
              role="group"
              aria-label="Choose move badge"
            >
              {(Object.keys(badgeColors) as Badge[]).map((symbol) => (
                <button
                  key={symbol}
                  aria-label={"Badge " + symbol}
                  aria-pressed={symbol === fx.badge}
                  onClick={() => change({ badge: symbol })}
                >
                  <span
                    className="shorts-symbol"
                    style={{ background: badgeColors[symbol] }}
                  >
                    {symbol}
                  </span>
                </button>
              ))}
            </div>
          )}
          {(fx.comet || fx.lines || fx.countdown) && (
            <div className="shorts-options">
              <label>
                Accent{" "}
                <input
                  type="color"
                  aria-label="Shorts accent color"
                  value={fx.color ?? shortsColor}
                  onChange={(e) => {
                    apply({ ...fx, color: e.target.value }, "still");
                    preview(
                      fx.lines ? "landing" : fx.comet ? "comet" : "timer",
                    );
                  }}
                />
              </label>
              {fx.comet && (
                <button onClick={() => preview("comet")}>See trail</button>
              )}
              {fx.lines && (
                <span className="muted">
                  {route ? node.move.from + " → " + to : targetText}
                </span>
              )}
            </div>
          )}
          {(fx.badge || fx.lines) && (
            <div className="shorts-options">
              <label>
                Reveal
                <select
                  aria-label="Reveal duration"
                  value={revealDuration(fx)}
                  onChange={(e) => change({ revealMs: Number(e.target.value) })}
                >
                  {[500, 800, 1250, 1800, 2500, 4000].map((ms) => (
                    <option key={ms} value={ms}>
                      {ms / 1000} s
                    </option>
                  ))}
                </select>
              </label>
              <button onClick={() => preview("landing")}>See landing</button>
            </div>
          )}
        </>
      )}
    </section>
  );
});
