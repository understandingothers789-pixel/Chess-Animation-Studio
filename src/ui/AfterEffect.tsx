import {
  afterEffectDefaults,
  boardRippleDefaults,
  moveAccentDefaults,
  threatRevealColor,
  type Effect,
} from "../core/project";
import { afterEffectPreviewTime, afterEffectWindow } from "../core/timeline";
import { maxThreatTargets, type Threat } from "../core/threats";
import { Color, Range, Section, Select } from "./controls";

const names = {
  none: "None",
  rebound: "Piece rebound",
  "size-pulse": "Piece size pulse",
  "camera-pulse": "Camera push-in",
  "board-ripple": "Board ripple",
  "impact-streaks": "Impact streaks",
  "target-lock": "Target lock",
  "threat-reveal": "Threat Reveal",
} as const;

function isMoveAccent(
  kind: Effect["after"]["kind"],
): kind is keyof typeof moveAccentDefaults {
  return kind === "impact-streaks" || kind === "target-lock";
}

export function AfterEffect({
  effect,
  selection,
  preview,
  update,
  seek,
  threats,
}: {
  effect: Effect;
  selection: Effect[];
  preview: ReturnType<typeof afterEffectWindow>;
  update: (label: string, change: (effect: Effect) => void) => void;
  seek?: (time: number) => void;
  threats?: Threat[];
}) {
  const mixed = <K extends keyof Effect["after"]>(key: K) =>
    selection.some((fx) => fx.after[key] !== effect.after[key]);
  const locked = selection.every((fx) => fx.locked);
  const visible = selection.some((fx) => fx.after.kind !== "none");
  const accents = selection
    .map((fx) => fx.after)
    .filter((after) => isMoveAccent(after.kind));
  const accent = isMoveAccent(effect.after.kind) ? effect.after : accents[0];
  const accentControls =
    accent && isMoveAccent(accent.kind)
      ? {
          color: accent.accentColor ?? moveAccentDefaults[accent.kind].color,
          spread: accent.accentSpread ?? moveAccentDefaults[accent.kind].spread,
          defaultSpread: moveAccentDefaults[accent.kind].spread,
        }
      : null;
  const chosen =
    effect.after.threatTargets ??
    threats?.slice(0, maxThreatTargets).map(({ to }) => to) ??
    [];
  return (
    <Section
      title="After effect"
      status={mixed("kind") ? "Mixed" : names[effect.after.kind]}
      onReset={() =>
        update("Reset after effect", (fx) => {
          fx.after = { ...afterEffectDefaults };
        })
      }
    >
      <Select
        label="After-effect type"
        value={effect.after.kind}
        mixed={mixed("kind")}
        disabled={locked}
        options={Object.entries(names) as [keyof typeof names, string][]}
        onChange={(kind) =>
          update("After-effect type", (fx) => {
            fx.after.kind = kind;
          })
        }
      />
      {visible && (
        <>
          <Range
            label="After-effect delay"
            value={effect.after.delay}
            mixed={mixed("delay")}
            disabled={locked}
            min={0}
            max={3}
            step={0.01}
            unit="s"
            onChange={(delay) =>
              update("After-effect delay", (fx) => {
                fx.after.delay = delay;
              })
            }
          />
          <Range
            label="After-effect duration"
            value={effect.after.duration}
            mixed={mixed("duration")}
            disabled={locked}
            min={0.1}
            max={5}
            step={0.01}
            unit="s"
            onChange={(duration) =>
              update("After-effect duration", (fx) => {
                fx.after.duration = duration;
              })
            }
          />
          <Range
            label="After-effect strength"
            value={effect.after.strength * 100}
            mixed={mixed("strength")}
            min={0}
            max={100}
            step={1}
            unit="%"
            onChange={(strength) =>
              update("After-effect strength", (fx) => {
                fx.after.strength = strength / 100;
              })
            }
          />
        </>
      )}
      {selection.some((fx) => fx.after.kind === "board-ripple") && (
        <>
          <Range
            label="Ripple radius"
            value={effect.after.rippleRadius ?? boardRippleDefaults.radius}
            mixed={mixed("rippleRadius")}
            resetValue={boardRippleDefaults.radius}
            min={1}
            max={8}
            step={0.1}
            unit=" squares"
            onChange={(radius) =>
              update("Ripple radius", (fx) => {
                if (fx.after.kind === "board-ripple")
                  fx.after.rippleRadius = radius;
              })
            }
          />
          <Color
            label="Ripple color"
            value={effect.after.rippleColor ?? boardRippleDefaults.color}
            mixed={mixed("rippleColor")}
            onChange={(color) =>
              update("Ripple color", (fx) => {
                if (fx.after.kind === "board-ripple")
                  fx.after.rippleColor = color;
              })
            }
          />
        </>
      )}
      {accentControls && (
        <>
          <Range
            label="Accent spread"
            value={accentControls.spread}
            mixed={mixed("kind") || mixed("accentSpread")}
            resetValue={accentControls.defaultSpread}
            min={0.65}
            max={2.2}
            step={0.05}
            unit="×"
            onChange={(spread) =>
              update("Accent spread", (fx) => {
                if (isMoveAccent(fx.after.kind)) fx.after.accentSpread = spread;
              })
            }
          />
          <Color
            label="Accent color"
            value={accentControls.color}
            mixed={mixed("kind") || mixed("accentColor")}
            onChange={(color) =>
              update("Accent color", (fx) => {
                if (isMoveAccent(fx.after.kind)) fx.after.accentColor = color;
              })
            }
          />
        </>
      )}
      {effect.after.kind === "threat-reveal" && (
        <>
          <Color
            label="Threat color"
            value={effect.after.accentColor ?? threatRevealColor}
            mixed={mixed("accentColor")}
            onChange={(color) =>
              update("Threat color", (fx) => {
                if (fx.after.kind === "threat-reveal")
                  fx.after.accentColor = color;
              })
            }
          />
          {selection.length > 1 ? (
            <p className="hint">Select one move to choose its targets.</p>
          ) : threats?.length ? (
            <fieldset className="threat-targets">
              <legend>Threat targets</legend>
              {threats.map(({ from, to, kind }) => (
                <label key={to}>
                  <input
                    type="checkbox"
                    aria-label={`Reveal threat on ${to}`}
                    checked={chosen.includes(to)}
                    disabled={
                      !chosen.includes(to) && chosen.length >= maxThreatTargets
                    }
                    onChange={(ev) => {
                      const targets = ev.target.checked
                        ? [...chosen, to]
                        : chosen.filter((square) => square !== to);
                      update("Choose threat targets", (fx) => {
                        fx.after.threatTargets = targets;
                      });
                    }}
                  />
                  {from} → {to} · {kind === "discovered" ? "Opened line" : kind}
                </label>
              ))}
              <button
                onClick={() =>
                  update("Use automatic threat targets", (fx) => {
                    delete fx.after.threatTargets;
                  })
                }
              >
                Use automatic targets
              </button>
            </fieldset>
          ) : (
            <p className="hint">
              This move has no new attack or fork to reveal.
            </p>
          )}
        </>
      )}
      {preview && (
        <div className="button-row">
          <p className="hint">
            {preview.start.toFixed(2)}–{preview.end.toFixed(2)} s on the
            timeline.
          </p>
          {seek && (
            <button onClick={() => seek(afterEffectPreviewTime(preview))}>
              View after-effect peak
            </button>
          )}
        </div>
      )}
      <p className="hint">
        {mixed("kind")
          ? "Impact streaks and Threat Reveal start at landing. Other after effects start when the move finishes."
          : effect.after.kind === "threat-reveal"
            ? "Starts at landing. Add delay or pin After-effect start to a beat."
            : effect.after.kind === "impact-streaks"
              ? "Starts at landing. Add delay to show the streaks later."
              : "Starts when the move finishes. The clip holds long enough to show it."}
      </p>
    </Section>
  );
}
