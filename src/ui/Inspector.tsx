import { animationPreset } from "../core/animationPresets";
import { buildGame } from "../core/chess";
import { moveThreats } from "../core/threats";
import { activeBeats } from "../core/beatMarkers";
import { StartingSquareMeme } from "./StartingSquareMeme";
import { AfterEffect } from "./AfterEffect";
import { settingsLabel } from "./commands/bulkEditing";
import { BeatAlignment } from "./BeatAlignment";
import { EffectPicker } from "./EffectPicker";
import {
  applyPresetEffect,
  type SettingsKind,
  settingsKinds,
} from "../core/editing";
import { landingDuration } from "../core/audio";
import {
  afterEffectWindow,
  segments,
  moveHold,
  spotlightStart,
  spotlightPeaks,
  pieceSizeProfile,
} from "../core/timeline";
import { focusSetting } from "./focusSetting";
import { KeyframePanel } from "./keyframes/KeyframePanel";
import { CurveEditor } from "./keyframes/CurveEditor";
import { settingHelp } from "./help";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import {
  uid,
  moveLightDefaults,
  afterimageDefaults,
  beatSpotlightDefaults,
  camera,
  channels,
  presets,
  badgeNames,
  type Project,
  type Effect,
  type Channel,
  type Preset,
} from "../core/project";
import type { Edit } from "./state";
import { Section, Range, Select, Toggle, Color, ScrubNumber } from "./controls";
import { presetDescriptions, presetLabels } from "./presets/catalog";
import { PresetPreview } from "./presets/PresetPreview";
export function Inspector({
  project,
  requestedTab,
  index,
  checked,
  edit,
  onCopy,
  onPaste,
  onBrowsePresets,
  onInspectFrames,
  onPausePreview,
  time,
  fps,
  onGlobalEffects,
  images,
  run,
  seek,
}: {
  project: Project;
  requestedTab?: { section: string; version: number } | null;
  index: number;
  checked: Set<string>;
  edit: Edit;
  onCopy: () => void;
  onPaste: () => void;
  onBrowsePresets: () => void;
  onInspectFrames: () => void;
  onPausePreview: () => void;
  time: number;
  fps: number;
  onGlobalEffects: () => void;
  images: Record<string, string>;
  run: (job: () => Promise<unknown>) => void;
  seek?: (time: number) => void;
}) {
  const [tab, setTab] = useState("move"),
    [channel, setChannel] = useState<Channel>("rz"),
    [presetName, setPresetName] = useState(""),
    [presetKind, setPresetKind] = useState<SettingsKind>("movement"),
    [updatePreset, setUpdatePreset] = useState("");
  const [demoPreset, setDemoPreset] = useState<Preset | null>(null);
  const [keyChannel, setKeyChannel] = useState<{ channel: Channel }>();
  const [timingNotice, setTimingNotice] = useState<{
    id: string;
    text: string;
  }>();
  const contextualTarget = () => {
    const targets: Record<string, [string, string, string]> = {
      move: ["move", "Movement", "Move preset"],
      duration: ["move", "Movement", "Duration value"],
      camera: ["camera", `Camera · ${project.format}`, "Camera framing"],
      effects: ["effects", "Capture impact", "Capture camera shake value"],
      badge: ["effects", "Move badge", "Badge override"],
      spotlight: ["effects", "Beat spotlight transition", "Beat spotlight"],
      meme: ["move", "Starting-square meme", "Meme image"],
      size: ["move", "Piece size", "Size during move"],
      "after-effect": ["move", "After effect", "After-effect type"],
      timing: ["move", "Timing & landing", "Departure delay"],
      light: ["effects", "Move light & flicker", "Move light wash"],
    };
    return targets[requestedTab!.section] ?? [requestedTab!.section, "", ""];
  };
  useEffect(() => {
    if (requestedTab) setTab(contextualTarget()[0]);
  }, [requestedTab]);
  useLayoutEffect(() => {
    if (!requestedTab) return;
    const [nextTab, section, control] = contextualTarget();
    if (tab === nextTab)
      focusSetting(
        document.querySelector(`.inspector [data-inspector-tab="${nextTab}"]`),
        section,
        control,
      );
  }, [requestedTab, tab]);
  const move = project.moves[index];
  const threats = useMemo(
    () =>
      move?.effect.after.kind === "threat-reveal"
        ? moveThreats(buildGame(project).steps[index])
        : undefined,
    [project, index, move],
  );
  if (!move)
    return (
      <aside className="inspector empty">
        <p>Select a move to shape its animation.</p>
      </aside>
    );
  const validChecked = new Set(
    project.moves.filter((m) => checked.has(m.id)).map((m) => m.id),
  );
  const selectionCount = validChecked.size || 1;
  const targets = (p: Project) =>
    validChecked.size
      ? p.moves.filter((m) => validChecked.has(m.id))
      : [p.moves[index]];
  const each = (p: Project, fn: (e: Effect) => void) =>
    targets(p).forEach((m) => fn(m.effect));
  const editMoves = (
    label: string,
    change: (m: Project["moves"][number]) => void,
  ) => {
    if (edit.moves)
      edit.moves(
        label,
        validChecked.size ? validChecked : new Set([move.id]),
        change,
      );
    else edit(label, (p) => targets(p).forEach(change));
  };
  const editEffects = (label: string, change: (e: Effect) => void) =>
    editMoves(label, (m) => change(m.effect));
  const applyMovement = (preset: Preset) => {
    const settings = animationPreset(preset);
    editMoves("Apply preset", (m) => {
      m.effect = applyPresetEffect(
        m.effect,
        settings,
        project.format,
        false,
        "movement",
        true,
        false,
      );
    });
  };
  const resetFields = (keys: (keyof Effect)[]) =>
    editEffects("Reset " + keys.join(","), (e) => {
      const defaults = animationPreset(e.preset);
      for (const key of keys) (e as any)[key] = structuredClone(defaults[key]);
    });
  const e =
      validChecked.size && !validChecked.has(move.id)
        ? targets(project)[0].effect
        : move.effect,
    change = <K extends keyof Effect>(key: K, value: Effect[K]) =>
      editEffects(String(key), (e) => {
        e[key] = structuredClone(value);
      });
  const selectedEffects = targets(project).map((m) => m.effect);
  const frame = segments(project)[index];
  const hasSizeKeys = selectedEffects.some((fx) => fx.keys.scale?.length);
  const usesImpactSize = (fx: Effect) =>
    fx.preset === "capture" || fx.preset === "finale";
  const mixed = (get: (v: Effect) => unknown) =>
    selectedEffects.some(
      (v) => JSON.stringify(get(v)) !== JSON.stringify(get(e)),
    );
  const effectStatus = (get: (v: Effect) => unknown) =>
    mixed(get)
      ? "Mixed"
      : JSON.stringify(get(e)) ===
          JSON.stringify(get(animationPreset(e.preset)))
        ? "Default"
        : "Customized";
  const range = (
    key:
      | "duration"
      | "delay"
      | "hold"
      | "intensity"
      | "rotation"
      | "sway"
      | "cycles"
      | "hop"
      | "path"
      | "overshoot"
      | "scale"
      | "peak"
      | "landing"
      | "settle",
    label: string,
    min: number,
    max: number,
    step = 0.01,
    unit = "",
  ) => (
    <Range
      key={key}
      disabled={
        ["duration", "delay", "hold", "landing"].includes(key) &&
        targets(project).every((m) => m.effect.locked)
      }
      label={label}
      value={e[key]}
      mixed={mixed((v) => v[key])}
      onReset={() => resetFields([key])}
      onChange={(v) => change(key, v)}
      min={min}
      max={max}
      step={step}
      unit={unit}
    />
  );
  const capture = <K extends keyof Effect["capture"]>(
    k: K,
    v: Effect["capture"][K],
  ) =>
    editEffects("Capture " + k, (e) => {
      e.capture[k] = v;
    });
  const look = <K extends keyof Effect["highlight"]>(
    k: K,
    v: Effect["highlight"][K],
  ) =>
    editEffects("Highlight " + k, (e) => {
      e.highlight[k] = v;
      if (k === "source" || k === "destination") {
        e.highlight.byNotation = false;
        e.highlight.byMover = false;
      } else if (k === "whiteColor" || k === "blackColor") {
        e.highlight.byNotation = false;
        e.highlight.byMover = true;
      }
    });
  const badge = <K extends keyof Effect["badge"]>(
    k: K,
    v: Effect["badge"][K],
  ) =>
    editEffects("Badge " + k, (e) => {
      e.badge[k] = v;
    });
  return (
    <aside className="inspector">
      <div className="inspector-title">
        <span className="eyebrow">SELECTED MOVE · {index + 1}</span>
        <h2>
          {move.san}
          <small>{presetLabels[move.effect.preset]}</small>
        </h2>
        <p className="hint">
          {selectionCount} move{selectionCount > 1 ? "s" : ""} selected · keys
          edit the active move.
        </p>
        {move.san.includes("x") && (
          <button className="wide" onClick={() => setTab("effects")}>
            Capture selected · Edit capture effects
          </button>
        )}
        <details className="secondary-actions">
          <summary>Copy / Paste</summary>
          <div className="button-row">
            <button
              onClick={onCopy}
              title="Copy all animation, camera and Look settings from this move"
            >
              Copy
            </button>
            <button
              onClick={onPaste}
              title="Paste the copied effect onto the selected moves"
            >
              Paste
            </button>
          </div>
        </details>
      </div>
      <EffectPicker
        project={project}
        index={index}
        checked={checked}
        edit={edit}
        browse={onBrowsePresets}
        inspect={(nextTab, section) => {
          setTab(nextTab);
          requestAnimationFrame(() =>
            focusSetting(
              document.querySelector(
                `.inspector [data-inspector-tab="${nextTab}"]`,
              ),
              section,
              (
                {
                  Movement: "Move preset",
                  "Beat spotlight transition": "Beat zoom rhythm",
                  "After effect": "After-effect type",
                  "Piece Afterimages": "Enable piece afterimages",
                  "Starting-square meme": "Meme image",
                  "Capture impact": "Captured piece exit",
                  "Move light & flicker": "Move light wash",
                } as Record<string, string>
              )[section ?? ""] ?? "Camera framing",
            ),
          );
        }}
        global={onGlobalEffects}
      />
      <nav className="tabs">
        {["move", "effects", "camera", "keys"].map((t) => (
          <button
            className={tab === t ? "active" : ""}
            aria-pressed={tab === t}
            data-tab={t}
            key={t}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </nav>
      <div className="inspector-content">
        {targets(project).some((m) => m.effect.locked) && (
          <p className="hint">
            🔒 {targets(project).filter((m) => m.effect.locked).length} timing
            locked. Timing edits affect unlocked moves only.
          </p>
        )}
        <p className="inspector-guide">
          {
            (
              {
                move: "How the piece moves and lands.",
                camera: "Framing and camera movement for this move.",
                effects:
                  "Capture impact, move lighting, highlights, badges and Beat spotlight — the music-synced zoom effect.",
                keys: "Advanced: animate individual values over the move.",
              } as Record<string, string>
            )[tab]
          }
        </p>
        {
          <div data-inspector-tab="move" hidden={tab !== "move"}>
            <>
              <nav className="button-row" aria-label="Move effect modules">
                {[
                  [
                    "Starting-square meme",
                    "Starting-square meme",
                    "Meme image",
                  ],
                  ["Main effect", "Movement", "Move preset"],
                  ["Piece size", "Piece size", "Size during move"],
                  ["After effect", "After effect", "After-effect type"],
                ].map(([label, section, control]) => (
                  <button
                    key={label}
                    onClick={() =>
                      focusSetting(
                        document.querySelector(
                          '.inspector [data-inspector-tab="move"]',
                        ),
                        section,
                        control,
                      )
                    }
                  >
                    {label}
                  </button>
                ))}
              </nav>
              <StartingSquareMeme
                project={project}
                index={index}
                targets={targets(project)}
                edit={edit}
                images={images}
                run={run}
                seek={seek}
                segment={frame}
              />
              <Section
                title="Movement"
                onReset={() =>
                  resetFields([
                    "duration",
                    "intensity",
                    "easing",
                    "motionStyle",
                    "axis",
                    "rotation",
                    "turnSpan",
                    "sway",
                    "cycles",
                    "hop",
                    "path",
                    "overshoot",
                  ])
                }
              >
                <Select
                  label="Move preset"
                  value={e.preset}
                  mixed={mixed((v) => v.preset)}
                  options={presets.map((v) => [v, presetLabels[v]] as const)}
                  optionDescriptions={presetDescriptions}
                  onChange={applyMovement}
                />
                <div className="button-row move-preset-tools">
                  <button
                    onClick={() => {
                      onPausePreview();
                      setDemoPreset(e.preset);
                    }}
                  >
                    Preview move presets
                  </button>
                  <button onClick={onBrowsePresets}>
                    Open animation library
                  </button>
                  <button onClick={onInspectFrames}>Inspect move frames</button>
                  <button
                    onClick={(event) =>
                      focusSetting(
                        event.currentTarget.closest(
                          '[data-inspector-tab="move"]',
                        ),
                        undefined,
                        "Preset name",
                      )
                    }
                  >
                    Save current settings as preset
                  </button>
                </div>
                {demoPreset && (
                  <PresetPreview
                    initial={demoPreset}
                    style={project.style}
                    onClose={() => setDemoPreset(null)}
                    onApply={(preset) => {
                      applyMovement(preset);
                      setDemoPreset(null);
                    }}
                  />
                )}
                {range("duration", "Duration", 0.2, 30, 0.05, "s")}
                {e.preset === "somersault" && (
                  <>
                    <Select
                      label="Flip direction"
                      value={e.rotation < 0 ? "reverse" : "forward"}
                      options={[
                        ["forward", "Clockwise"],
                        ["reverse", "Counterclockwise"],
                      ]}
                      onChange={(v) =>
                        edit("Flip direction", (p) =>
                          each(p, (fx) => {
                            fx.rotation =
                              (v === "reverse" ? -1 : 1) *
                              (Math.abs(fx.rotation) || 360);
                          }),
                        )
                      }
                    />
                    {range("hop", "Hop height", 0, 3)}
                    <Range
                      label="Flip turn span"
                      value={e.turnSpan * 100}
                      min={20}
                      max={100}
                      step={1}
                      unit="%"
                      mixed={mixed((fx) => fx.turnSpan)}
                      resetValue={100}
                      onChange={(v) => change("turnSpan", v / 100)}
                    />
                    <p className="hint">
                      A shorter turn span spins faster without changing the
                      landing time.
                    </p>
                    {range("landing", "Landing phase", 0.25, 0.98)}
                  </>
                )}
                {range("intensity", "Intensity", 0, 2)}
                <Select
                  label="Easing"
                  value={e.easing}
                  mixed={mixed((v) => v.easing)}
                  options={[
                    ["smooth", "Smooth"],
                    ["linear", "Linear"],
                    ["ease-out", "Gentle ease-out"],
                    ["soft", "Soft landing"],
                    ["accelerate", "Accelerate"],
                    ["bounce", "Bounce"],
                    ["overshoot", "Overshoot"],
                  ]}
                  optionDescriptions={{
                    "ease-out":
                      "Start slightly faster and slow smoothly into the destination square.",
                  }}
                  onChange={(v) => change("easing", v)}
                />
                <Select
                  label="Motion profile"
                  value={e.motionStyle ?? "classic"}
                  mixed={mixed((fx) => fx.motionStyle ?? "classic")}
                  options={[
                    ["polished", "Polished"],
                    ["classic", "Classic"],
                  ]}
                  optionDescriptions={{
                    polished:
                      "Smooth the move’s lift, landing, and effects with its current timing and keyframes.",
                    classic: "Use the original animation curves.",
                  }}
                  onChange={(value) => change("motionStyle", value)}
                />
                <Section title="Advanced movement" open={false}>
                  <Select
                    label="Turn axis"
                    value={e.axis}
                    mixed={mixed((v) => v.axis)}
                    options={["x", "y", "z"]}
                    onChange={(v) => change("axis", v)}
                  />
                  {range("rotation", "Rotation", -720, 720, 5, "°")}
                  {range("sway", "Sway angle", 0, 45, 1, "°")}
                  {range("cycles", "Sway cycles", 0.5, 6, 0.5)}
                  {e.preset !== "somersault" &&
                    range("hop", "Hop height", 0, 3)}
                  {range("path", "Curved path", -3, 3)}
                  {range(
                    "overshoot",
                    e.preset === "feint" ? "Feint distance" : "Overshoot",
                    0,
                    0.3,
                  )}
                </Section>
              </Section>
              <Section
                title="Piece size"
                onReset={() => {
                  edit("Reset piece size", (p) =>
                    each(p, (fx) => {
                      const defaults = animationPreset(fx.preset);
                      fx.scale = defaults.scale;
                      fx.peak = defaults.peak;
                      fx.sizeProfile = defaults.sizeProfile;
                      fx.sizeReturn = defaults.sizeReturn;
                      if (usesImpactSize(fx))
                        fx.capture.grow = defaults.capture.grow;
                    }),
                  );
                }}
              >
                <Select
                  label="Size during move"
                  value={e.sizeProfile ?? "auto"}
                  mixed={mixed((fx) => fx.sizeProfile ?? "auto")}
                  options={[
                    ["auto", "Automatic"],
                    ["constant", "Keep normal size"],
                    ["smooth", "Grow and return smoothly"],
                    ["original", "Original size curve"],
                  ]}
                  onChange={(v) => change("sizeProfile", v)}
                />
                {e.sizeProfile === "auto" && (
                  <p className="hint">
                    {pieceSizeProfile(e) === "smooth"
                      ? "This turn returns to normal size by landing."
                      : "This move follows its original size curve."}
                  </p>
                )}
                {hasSizeKeys && (
                  <div className="button-row">
                    <p className="hint">
                      Custom scale keys control size on this selection.
                    </p>
                    <button
                      onClick={() => {
                        setKeyChannel({ channel: "scale" });
                        setTab("keys");
                      }}
                    >
                      Edit scale keys
                    </button>
                    <button
                      onClick={() =>
                        edit("Restore size profile", (p) =>
                          each(p, (fx) => {
                            delete fx.keys.scale;
                          }),
                        )
                      }
                    >
                      Use size profile
                    </button>
                  </div>
                )}
                {(pieceSizeProfile(e) !== "constant" ||
                  mixed(pieceSizeProfile)) && (
                  <Range
                    label="Peak piece size"
                    value={(usesImpactSize(e) ? e.capture.grow : e.scale) * 100}
                    mixed={mixed((fx) =>
                      usesImpactSize(fx) ? fx.capture.grow : fx.scale,
                    )}
                    min={selectedEffects.some(usesImpactSize) ? 100 : 50}
                    max={300}
                    step={1}
                    unit="%"
                    onChange={(value) =>
                      edit("Peak piece size", (p) =>
                        each(p, (fx) => {
                          if (usesImpactSize(fx)) fx.capture.grow = value / 100;
                          else fx.scale = value / 100;
                        }),
                      )
                    }
                  />
                )}
                {(pieceSizeProfile(e) !== "constant" ||
                  mixed(pieceSizeProfile)) &&
                  (!usesImpactSize(e) || pieceSizeProfile(e) === "smooth") &&
                  range("peak", "Size peak phase", 0.1, 0.95)}
                {(pieceSizeProfile(e) === "smooth" ||
                  selectedEffects.some(
                    (fx) => pieceSizeProfile(fx) === "smooth",
                  )) && (
                  <Range
                    label="Size return span"
                    value={(e.sizeReturn ?? 0.5) * 100}
                    mixed={mixed((fx) => fx.sizeReturn ?? 0.5)}
                    min={10}
                    max={80}
                    step={1}
                    unit="%"
                    resetValue={50}
                    onChange={(v) => change("sizeReturn", v / 100)}
                  />
                )}
              </Section>
              <AfterEffect
                effect={e}
                selection={selectedEffects}
                preview={afterEffectWindow(move.effect, frame)}
                threats={selectedEffects.length === 1 ? threats : undefined}
                seek={seek}
                update={(label, change) =>
                  edit(label, (draft) => each(draft, change))
                }
              />
              <BeatAlignment project={project} index={index} edit={edit} />
              <Section
                title="Timing & landing"
                onReset={() =>
                  resetFields([
                    "delay",
                    "hold",
                    "landing",
                    "settle",
                    "locked",
                    "landingBeat",
                  ])
                }
              >
                {range("delay", "Departure delay", 0, 10, 0.05, "s")}
                {range("hold", "Hold after move", 0, 10, 0.05, "s")}
                {e.preset !== "somersault" &&
                  range("landing", "Landing phase", 0.25, 0.98)}
                {range("settle", "Settle window", 0.01, 0.5)}
                <Toggle
                  label="Lock timing"
                  checked={e.locked}
                  mixed={mixed((v) => v.locked)}
                  onChange={(v) => change("locked", v)}
                />
                <Select
                  label="Landing beat"
                  value={move.effect.landingBeat ?? ""}
                  options={[
                    ["", "Automatic / none"],
                    ...activeBeats(project).map(
                      (b) =>
                        [
                          b.id,
                          `${b.time.toFixed(2)}s${b.accent ? " · accent" : ""}`,
                        ] as [string, string],
                    ),
                  ]}
                  disabled={move.effect.locked}
                  onChange={(v) => {
                    const segment = segments(project)[index];
                    const marker = activeBeats(project).find((b) => b.id === v);
                    const duration = marker
                      ? landingDuration(
                          move.effect,
                          segment.depart,
                          marker.time,
                        )
                      : null;
                    if (v && duration === null) {
                      setTimingNotice({
                        id: move.id,
                        text: "This beat is outside the reachable timing for this move.",
                      });
                      return;
                    }
                    edit("Set landing beat", (draft) => {
                      const fx = draft.moves[index].effect;
                      fx.landingBeat = v || null;
                      if (duration !== null) fx.duration = duration;
                    });
                    const delta =
                      duration === null
                        ? 0
                        : duration +
                          moveHold({ ...move.effect, duration }) -
                          move.effect.duration -
                          moveHold(move.effect);
                    setTimingNotice({
                      id: move.id,
                      text: marker
                        ? `Lands at ${marker.time.toFixed(3)} s. Later moves shift by ${delta >= 0 ? "+" : ""}${delta.toFixed(3)} s.`
                        : "Landing beat cleared.",
                    });
                  }}
                />
                <p className="hint">
                  Landing beat applies to {move.san} at{" "}
                  {segments(project)[index].land.toFixed(3)} s.
                </p>
                {timingNotice?.id === move.id && (
                  <p role="status">{timingNotice.text}</p>
                )}
              </Section>
              <label>
                Save settings{" "}
                <select
                  aria-label="Save preset category"
                  title="Choose which settings this reusable preset applies."
                  aria-description="Choose which settings this reusable preset applies."
                  value={presetKind}
                  onChange={(e) =>
                    setPresetKind(e.target.value as SettingsKind)
                  }
                >
                  {settingsKinds.map((k) => (
                    <option key={k} value={k}>
                      {settingsLabel(k)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-field">
                Preset name
                <input
                  title={settingHelp("Preset name")}
                  aria-description={settingHelp("Preset name")}
                  aria-label="Preset name"
                  value={presetName}
                  maxLength={100}
                  onChange={(e) => setPresetName(e.target.value)}
                />
              </label>
              <button
                className="wide"
                disabled={!presetName.trim() || project.presets.length >= 100}
                onClick={() => {
                  edit("Save preset", (p) => {
                    p.presets.push({
                      id: uid(),
                      name: presetName.trim(),
                      effect: structuredClone(e),
                      kind: presetKind,
                    });
                  });
                  setPresetName("");
                }}
              >
                Save as reusable preset
              </button>
              <label>
                Update saved preset
                <select
                  aria-label="Saved preset to update"
                  title="Choose a project preset to replace with the active move settings."
                  aria-description="Choose a project preset to replace with the active move settings."
                  value={updatePreset}
                  onChange={(event) => setUpdatePreset(event.target.value)}
                >
                  <option value="">Choose saved preset</option>
                  {project.presets.map((v, i) => (
                    <option key={v.id ?? i} value={String(i)}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                disabled={
                  updatePreset === "" || !project.presets[+updatePreset]
                }
                onClick={() =>
                  edit("Update saved preset", (draft) => {
                    const saved = draft.presets[+updatePreset];
                    if (saved) {
                      saved.effect = structuredClone(e);
                      saved.kind = presetKind;
                    }
                  })
                }
              >
                Update saved preset from active move
              </button>
            </>
          </div>
        }
        {(() => {
          const c = e.cameras[project.format] ?? camera();
          const changeCamera = (key: keyof typeof c, value: unknown) =>
            editEffects("Camera " + key, (e) => {
              e.cameras[project.format] = {
                ...(e.cameras[project.format] ?? camera()),
                [key]: value,
              };
            });
          return (
            <div data-inspector-tab="camera" hidden={tab !== "camera"}>
              <Section
                title={`Camera · ${project.format}`}
                onReset={() =>
                  edit("Reset camera", (p) =>
                    each(p, (e) => {
                      delete e.cameras[p.format];
                    }),
                  )
                }
              >
                <Select
                  label="Camera framing"
                  value={c.mode}
                  mixed={mixed(
                    (v) => (v.cameras[project.format] ?? camera()).mode,
                  )}
                  options={[
                    ["route", "Include source & destination"],
                    ["follow", "Follow moving piece"],
                    ["game", "Game close-up"],
                    ["manual", "Manual framing"],
                    ["full", "Full board"],
                  ]}
                  onChange={(v) => changeCamera("mode", v)}
                />
                <Range
                  label="Game close-up width (all moves)"
                  value={project.gameViewWidth}
                  resetValue={8}
                  min={3}
                  max={16}
                  step={0.1}
                  onChange={(v) =>
                    edit("Game close-up width", (p) => {
                      p.gameViewWidth = v;
                    })
                  }
                />
                <p className="hint">
                  Width in board squares. Shorts close-ups use an 8-by-7 window
                  with background above and below. Square videos show equal
                  width and height.
                </p>
                <button
                  onClick={() =>
                    edit("Use game close-up for all moves", (p) => {
                      for (const move of p.moves)
                        move.effect.cameras[p.format] = {
                          ...(move.effect.cameras[p.format] ?? camera()),
                          mode: "game",
                        };
                    })
                  }
                >
                  Use game close-up for all moves
                </button>
                {(
                  [
                    "x",
                    "y",
                    "zoom",
                    "tilt",
                    "rotation",
                    "padding",
                    "transition",
                  ] as const
                ).map((k) => (
                  <Range
                    key={k}
                    label={
                      {
                        x: "Pan X",
                        y: "Pan Y",
                        zoom: "Camera zoom",
                        tilt: "Camera tilt",
                        rotation: "Camera roll",
                        padding: "Framing padding",
                        transition: "Camera transition",
                      }[k]
                    }
                    value={c[k]}
                    mixed={mixed(
                      (v) => (v.cameras[project.format] ?? camera())[k],
                    )}
                    resetValue={camera()[k]}
                    min={
                      k === "zoom"
                        ? 0.6
                        : k === "tilt"
                          ? -25
                          : k === "rotation"
                            ? -35
                            : k === "padding"
                              ? 0
                              : k === "transition"
                                ? 0.05
                                : -10
                    }
                    max={
                      k === "zoom"
                        ? 3
                        : k === "tilt"
                          ? 25
                          : k === "rotation"
                            ? 35
                            : k === "padding"
                              ? 2
                              : k === "transition"
                                ? 3
                                : 10
                    }
                    onChange={(v) => changeCamera(k, v)}
                  />
                ))}
                <p className="hint">
                  Framing is saved separately for each output format.
                </p>
              </Section>
            </div>
          );
        })()}
        {
          <div data-inspector-tab="effects" hidden={tab !== "effects"}>
            <Section
              title="Piece Afterimages"
              onReset={() =>
                editEffects("Reset piece afterimages", (fx) => {
                  if (fx.afterimages)
                    fx.afterimages = { ...afterimageDefaults };
                })
              }
            >
              <Toggle
                label="Enable piece afterimages"
                checked={!!e.afterimages}
                mixed={mixed((fx) => !!fx.afterimages)}
                onChange={(enabled) =>
                  editEffects("Toggle piece afterimages", (fx) => {
                    if (enabled) fx.afterimages ??= { ...afterimageDefaults };
                    else delete fx.afterimages;
                  })
                }
              />
              {selectedEffects.some((fx) => fx.afterimages) && (
                <>
                  {(
                    [
                      ["count", "Afterimage count", 1, 4, 1, ""],
                      [
                        "spacing",
                        "Afterimage spacing",
                        0.025,
                        0.24,
                        0.005,
                        "s",
                      ],
                      ["opacity", "Afterimage opacity", 0.05, 0.8, 0.01, ""],
                      [
                        "fade",
                        "Afterimage fade before landing",
                        0.05,
                        0.8,
                        0.01,
                        "s",
                      ],
                    ] as const
                  ).map(([key, label, min, max, step, unit]) => (
                    <Range
                      key={key}
                      label={label}
                      min={min}
                      max={max}
                      step={step}
                      unit={unit}
                      value={(e.afterimages ?? afterimageDefaults)[key]}
                      mixed={mixed((fx) => fx.afterimages?.[key])}
                      onChange={(value) =>
                        editEffects(label, (fx) => {
                          if (fx.afterimages) fx.afterimages[key] = value;
                        })
                      }
                    />
                  ))}
                  <Color
                    label="Afterimage color"
                    value={(e.afterimages ?? afterimageDefaults).color}
                    mixed={mixed((fx) => fx.afterimages?.color)}
                    onChange={(color) =>
                      editEffects("Afterimage color", (fx) => {
                        if (fx.afterimages) fx.afterimages.color = color;
                      })
                    }
                  />
                  <button
                    onClick={() =>
                      seek?.(frame.depart + (frame.land - frame.depart) * 0.65)
                    }
                  >
                    View afterimages in preview
                  </button>
                </>
              )}
            </Section>
            <>
              <p className="hint">
                Capture impact shapes this move. Global cinema adds a separate
                particle layer at the move’s impact time; it does not override
                these values.
              </p>
              <button className="wide" onClick={onGlobalEffects}>
                Composition · Cinematic Captures & Bloom
              </button>
              <Section
                title="Capture impact"
                status={effectStatus((x) => x.capture)}
                onReset={() => resetFields(["capture"])}
              >
                {(
                  [
                    "cameraShake",
                    "impactLight",
                    "grow",
                    "expansion",
                    "returnTime",
                    "impact",
                    "exitAt",
                    "glow",
                    "radius",
                  ] as const
                ).map((k) => (
                  <Range
                    key={k}
                    label={
                      {
                        cameraShake: "Capture camera shake",
                        impactLight: "Capture light pulse",
                        grow: "Capture size",
                        expansion: "Expansion window",
                        returnTime: "Return window",
                        impact: "Impact phase",
                        exitAt: "Captured exit phase",
                        glow: "Glow strength",
                        radius: "Glow radius",
                      }[k]
                    }
                    value={e.capture[k]}
                    mixed={mixed((v) => v.capture[k])}
                    onReset={() =>
                      edit("Reset capture " + k, (p) =>
                        each(p, (v) => {
                          v.capture[k] = animationPreset(v.preset).capture[k];
                        }),
                      )
                    }
                    onChange={(v) => capture(k, v)}
                    min={
                      k === "grow"
                        ? 1
                        : k === "radius"
                          ? 0.3
                          : k === "impact"
                            ? 0.2
                            : k === "expansion"
                              ? 0.02
                              : k === "returnTime"
                                ? 0.05
                                : 0
                    }
                    max={
                      k === "grow" || k === "radius"
                        ? 3
                        : k === "glow"
                          ? 2
                          : k === "expansion"
                            ? 0.5
                            : k === "returnTime"
                              ? 0.8
                              : k === "impact"
                                ? 0.95
                                : 1
                    }
                  />
                ))}
                <Color
                  label="Capture glow"
                  value={e.capture.color}
                  mixed={mixed((v) => v.capture.color)}
                  onChange={(v) => capture("color", v)}
                />
                <Select
                  label="Captured piece exit"
                  value={e.capture.exit}
                  mixed={mixed((v) => v.capture.exit)}
                  options={[
                    ["dust", "Crumble into dust"],
                    ["fade", "Fade"],
                    ["shrink", "Shrink"],
                    ["drop", "Drop"],
                  ]}
                  onChange={(v) => capture("exit", v)}
                />
                {e.capture.exit === "dust" && (
                  <>
                    <Range
                      label="Dust duration"
                      value={e.capture.dustDuration}
                      mixed={mixed((v) => v.capture.dustDuration)}
                      min={0.15}
                      max={1.5}
                      step={0.05}
                      resetValue={0.7}
                      onChange={(v) => capture("dustDuration", v)}
                      unit="s"
                    />
                    <Range
                      label="Dust amount"
                      value={e.capture.dustAmount}
                      mixed={mixed((v) => v.capture.dustAmount)}
                      min={16}
                      max={256}
                      step={1}
                      resetValue={128}
                      onChange={(v) => capture("dustAmount", v)}
                    />
                    <Range
                      label="Dust spread"
                      value={e.capture.dustSpread}
                      mixed={mixed((v) => v.capture.dustSpread)}
                      min={0.1}
                      max={2}
                      step={0.05}
                      resetValue={0.85}
                      onChange={(v) => capture("dustSpread", v)}
                    />
                    <Range
                      label="Dust fragment size"
                      value={e.capture.dustSize}
                      mixed={mixed((v) => v.capture.dustSize)}
                      min={0.015}
                      max={0.15}
                      step={0.005}
                      resetValue={0.055}
                      onChange={(v) => capture("dustSize", v)}
                    />
                  </>
                )}
                <Toggle
                  label="Impact particles"
                  checked={e.capture.particles}
                  mixed={mixed((v) => v.capture.particles)}
                  onChange={(v) => capture("particles", v)}
                />
              </Section>

              <Section
                title="Beat spotlight transition"
                status={
                  mixed((v) => v.jam.enabled)
                    ? "Mixed"
                    : e.jam.enabled
                      ? "Enabled"
                      : "Off"
                }
                onReset={() => resetFields(["jam"])}
              >
                <button
                  className="wide"
                  title="Hold on the moved piece and add beat-synced zoom, rocking, glow, colors and sparkles to every selected move."
                  onClick={() =>
                    edit("Apply beat spotlight", (p) =>
                      each(p, (fx) => {
                        fx.jam.enabled = true;
                        fx.jam.rhythm = "swell";
                      }),
                    )
                  }
                >
                  Apply beat spotlight
                </button>
                <Toggle
                  label="Beat spotlight"
                  disabled={selectedEffects.every((v) => v.locked)}
                  checked={e.jam.enabled}
                  mixed={mixed((v) => v.jam.enabled)}
                  onChange={(v) =>
                    edit("Beat spotlight", (p) =>
                      each(p, (e) => {
                        e.jam.enabled = v;
                      }),
                    )
                  }
                />
                <p className="hint">
                  Beat source ·{" "}
                  {e.jam.enabled
                    ? (spotlightPeaks(
                        project,
                        e,
                        spotlightStart(e, segments(project)[index]),
                      )[0]?.clock ?? "No beats within this spotlight")
                    : "Spotlight off"}
                </p>
                <p className="hint">
                  {e.jam.enabled
                    ? `Starts at ${spotlightStart(move.effect, segments(project)[index]).toFixed(3)} s. Hold after motion: ${moveHold(move.effect).toFixed(2)} s.`
                    : "Add beat-synced framing and optional lighting."}
                </p>
                {e.jam.enabled && (
                  <>
                    <Select
                      label="Spotlight start"
                      value={e.jam.start}
                      options={[
                        ["finish", "After the move"],
                        ["landing", "Lead into landing"],
                      ]}
                      disabled={selectedEffects.every((fx) => fx.locked)}
                      mixed={mixed((fx) => fx.jam.start)}
                      onChange={(v) =>
                        edit("Spotlight start", (p) =>
                          each(p, (fx) => {
                            fx.jam.start = v;
                          }),
                        )
                      }
                    />
                    <Select
                      label="Beat zoom rhythm"
                      value={e.jam.rhythm}
                      mixed={mixed((v) => v.jam.rhythm)}
                      options={[
                        ["alternate", "In / out on alternating beats"],
                        ["punch", "Punch in on each beat"],
                        ["swell", "Ease in and out on each beat"],
                      ]}
                      onChange={(v) =>
                        edit("Spotlight rhythm", (p) =>
                          each(p, (e) => {
                            e.jam.rhythm = v;
                          }),
                        )
                      }
                    />
                    <Select
                      label="Spotlight beat source"
                      value={e.jam.clock}
                      mixed={mixed((v) => v.jam.clock)}
                      options={[
                        ["auto", "Music markers, else BPM"],
                        ["bpm", "BPM grid"],
                      ]}
                      onChange={(v) =>
                        edit("Spotlight clock", (p) =>
                          each(p, (e) => {
                            e.jam.clock = v;
                          }),
                        )
                      }
                    />
                    <Range
                      label="Beat zoom amount"
                      value={e.jam.zoom}
                      min={0}
                      max={2}
                      resetValue={beatSpotlightDefaults.zoom}
                      mixed={mixed((fx) => fx.jam.zoom)}
                      onChange={(v) =>
                        edit("Spotlight zoom", (p) =>
                          each(p, (fx) => {
                            fx.jam.zoom = v;
                          }),
                        )
                      }
                    />
                    {e.jam.rhythm === "swell" &&
                      (["attack", "release"] as const).map((k) => (
                        <Range
                          key={k}
                          label={
                            k === "attack" ? "Zoom ease in" : "Zoom ease out"
                          }
                          value={e.jam[k]}
                          min={0.01}
                          max={k === "attack" ? 1 : 2}
                          unit="s"
                          resetValue={beatSpotlightDefaults[k]}
                          mixed={mixed((fx) => fx.jam[k])}
                          onChange={(v) =>
                            edit("Spotlight " + k, (p) =>
                              each(p, (fx) => {
                                fx.jam[k] = v;
                              }),
                            )
                          }
                        />
                      ))}
                    <Range
                      label="Spotlight duration"
                      value={e.jam.duration}
                      min={0.6}
                      max={8}
                      unit="s"
                      disabled={selectedEffects.every((fx) => fx.locked)}
                      resetValue={beatSpotlightDefaults.duration}
                      mixed={mixed((fx) => fx.jam.duration)}
                      onChange={(v) =>
                        edit("Spotlight duration", (p) =>
                          each(p, (fx) => {
                            fx.jam.duration = v;
                          }),
                        )
                      }
                    />
                    <details>
                      <summary>Advanced spotlight settings</summary>
                      <Color
                        label="Spotlight primary color"
                        value={e.jam.primary}
                        mixed={mixed((v) => v.jam.primary)}
                        onChange={(v) =>
                          edit("Spotlight color", (p) =>
                            each(p, (e) => {
                              e.jam.primary = v;
                            }),
                          )
                        }
                      />
                      <Color
                        label="Spotlight secondary color"
                        value={e.jam.secondary}
                        mixed={mixed((v) => v.jam.secondary)}
                        onChange={(v) =>
                          edit("Spotlight color 2", (p) =>
                            each(p, (e) => {
                              e.jam.secondary = v;
                            }),
                          )
                        }
                      />
                      {(
                        [
                          "bpm",
                          "offset",
                          "roll",
                          "focus",
                          "colorEvery",
                          "colorStrength",
                          "glow",
                          "particles",
                          "shake",
                          "blur",
                          "flash",
                          "desaturate",
                          "vignette",
                        ] as const
                      ).map((k) => (
                        <Range
                          key={k}
                          label={
                            {
                              bpm: "Spotlight BPM",
                              offset: "Spotlight beat offset",
                              roll: "Beat camera rock",
                              focus: "Spotlight focus",
                              colorEvery: "Beats per color",
                              colorStrength: "Beat color strength",
                              glow: "Spotlight glow",
                              particles: "Spotlight sparkles",
                              shake: "Beat shake",
                              blur: "Beat zoom blur",
                              flash: "Beat light flash",
                              desaturate: "Spotlight desaturation",
                              vignette: "Spotlight vignette",
                            }[k]
                          }
                          value={e.jam[k]}
                          mixed={mixed((v) => v.jam[k])}
                          min={
                            k === "bpm"
                              ? 40
                              : k === "offset"
                                ? -1
                                : k === "colorEvery"
                                  ? 1
                                  : 0
                          }
                          max={
                            k === "colorEvery"
                              ? 8
                              : k === "bpm"
                                ? 300
                                : k === "roll"
                                  ? 30
                                  : k === "particles"
                                    ? 128
                                    : k === "colorStrength"
                                      ? 0.75
                                      : k === "glow"
                                        ? 1.5
                                        : k === "shake"
                                          ? 0.4
                                          : k === "flash"
                                            ? 0.65
                                            : k === "vignette"
                                              ? 0.8
                                              : 1
                          }
                          step={
                            ["bpm", "colorEvery", "particles"].includes(k)
                              ? 1
                              : 0.01
                          }
                          resetValue={beatSpotlightDefaults[k]}
                          unit={
                            k === "offset"
                              ? "s"
                              : k === "roll"
                                ? "°"
                                : k === "bpm"
                                  ? "BPM"
                                  : ""
                          }
                          onChange={(v) =>
                            edit("Spotlight " + k, (p) =>
                              each(p, (e) => {
                                e.jam[k] = v;
                              }),
                            )
                          }
                        />
                      ))}
                    </details>
                  </>
                )}
              </Section>
              <Section
                title="Move light & flicker"
                status={
                  mixed((v) => v.light.enabled)
                    ? "Mixed"
                    : e.light.enabled
                      ? "Enabled"
                      : "Off"
                }
                onReset={() => resetFields(["light"])}
              >
                <button
                  className="wide"
                  title="Apply the red light wash and restrained flicker to every selected move."
                  onClick={() =>
                    change("light", { ...moveLightDefaults, enabled: true })
                  }
                >
                  Apply red flicker
                </button>
                <Toggle
                  label="Move light wash"
                  checked={e.light.enabled}
                  mixed={mixed((v) => v.light.enabled)}
                  onChange={(v) =>
                    edit("Move light enabled", (p) =>
                      each(p, (e) => {
                        e.light.enabled = v;
                      }),
                    )
                  }
                />
                <Color
                  label="Move light color"
                  value={e.light.color}
                  mixed={mixed((v) => v.light.color)}
                  onChange={(v) =>
                    edit("Move light color", (p) =>
                      each(p, (e) => {
                        e.light.color = v;
                      }),
                    )
                  }
                />
                <Toggle
                  label="Match move highlights"
                  checked={e.light.highlights}
                  mixed={mixed((v) => v.light.highlights)}
                  onChange={(v) =>
                    edit("Move light highlights", (p) =>
                      each(p, (e) => {
                        e.light.highlights = v;
                      }),
                    )
                  }
                />
                {(
                  [
                    "strength",
                    "flicker",
                    "speed",
                    "fadeIn",
                    "hold",
                    "fadeOut",
                  ] as const
                ).map((k) => (
                  <Range
                    key={k}
                    label={
                      {
                        strength: "Move light strength",
                        flicker: "Move light flicker",
                        speed: "Move flicker speed",
                        fadeIn: "Move light fade in",
                        hold: "Move light hold",
                        fadeOut: "Move light fade out",
                      }[k]
                    }
                    value={e.light[k]}
                    mixed={mixed((v) => v.light[k])}
                    min={k === "speed" ? 0.2 : 0}
                    max={
                      k === "strength"
                        ? 0.65
                        : k === "flicker"
                          ? 0.8
                          : k === "speed"
                            ? 10
                            : 2
                    }
                    step={0.01}
                    resetValue={moveLightDefaults[k]}
                    unit={
                      k === "speed"
                        ? " Hz"
                        : ["fadeIn", "hold", "fadeOut"].includes(k)
                          ? "s"
                          : ""
                    }
                    onChange={(v) =>
                      edit("Move light " + k, (p) =>
                        each(p, (e) => {
                          e.light[k] = v;
                        }),
                      )
                    }
                  />
                ))}
              </Section>
              <Section
                title="Highlights & trail"
                status={
                  mixed((v) => v.highlight)
                    ? "Mixed"
                    : e.highlight.showSource ||
                        e.highlight.showDestination ||
                        e.highlight.showPath ||
                        e.highlight.trail
                      ? "Enabled"
                      : "Off"
                }
                onReset={() => resetFields(["highlight"])}
              >
                <Toggle
                  label="Match notation colors for selected moves"
                  checked={e.highlight.byNotation}
                  mixed={mixed((v) => v.highlight.byNotation)}
                  onChange={(v) => look("byNotation", v)}
                />
                <p className="hint">
                  {project.reviewColors.enabled
                    ? "Moves without a rating use the colors below. Choosing a source, destination, or side color switches the selected moves to manual colors."
                    : "Automatic notation colors are off for this project. Turn them on in Analysis."}
                </p>
                <Toggle
                  label="Use different colors for White and Black"
                  checked={e.highlight.byMover}
                  mixed={mixed((v) => v.highlight.byMover)}
                  onChange={(v) => look("byMover", v)}
                />
                {e.highlight.byMover ? (
                  <>
                    <Color
                      label="White move color"
                      value={e.highlight.whiteColor}
                      mixed={mixed((v) => v.highlight.whiteColor)}
                      onChange={(v) => look("whiteColor", v)}
                    />
                    <Color
                      label="Black move color"
                      value={e.highlight.blackColor}
                      mixed={mixed((v) => v.highlight.blackColor)}
                      onChange={(v) => look("blackColor", v)}
                    />
                  </>
                ) : (
                  <>
                    {(["source", "destination", "path"] as const).map((k) => (
                      <div className="highlight-color-apply" key={k}>
                        <Color
                          label={k + " color"}
                          value={e.highlight[k]}
                          mixed={mixed((v) => v.highlight[k])}
                          onChange={(v) => look(k, v)}
                        />
                        <button
                          type="button"
                          title={`Apply the ${k} color to all highlight squares for the selected moves`}
                          aria-label={`Apply ${k} color to all`}
                          onClick={() => {
                            const color = e.highlight[k];
                            edit("Apply color to all highlights", (p) =>
                              each(p, (v) => {
                                v.highlight.byNotation = false;
                                v.highlight.byMover = false;
                                v.highlight.source = color;
                                v.highlight.destination = color;
                                v.highlight.path = color;
                              }),
                            );
                          }}
                        >
                          Apply to all
                        </button>
                      </div>
                    ))}
                  </>
                )}
                {(
                  [
                    "showSource",
                    "showDestination",
                    "showPath",
                    "trail",
                    "persist",
                  ] as const
                ).map((k) => (
                  <Toggle
                    key={k}
                    label={
                      {
                        showSource: "Source square",
                        showDestination: "Destination square",
                        showPath: "Route squares",
                        trail: "Motion trail",
                        persist: "Persist after landing",
                      }[k]
                    }
                    checked={e.highlight[k]}
                    mixed={mixed((v) => v.highlight[k])}
                    onChange={(v) => look(k, v)}
                  />
                ))}
                <Range
                  label="Trail width"
                  value={e.highlight.width}
                  mixed={mixed((v) => v.highlight.width)}
                  onReset={() =>
                    edit("Reset highlight width", (p) =>
                      each(p, (v) => {
                        v.highlight.width = animationPreset(
                          v.preset,
                        ).highlight.width;
                      }),
                    )
                  }
                  min={0.02}
                  max={0.6}
                  onChange={(v) => look("width", v)}
                />
                <Range
                  label="Highlight glow"
                  value={e.highlight.glow}
                  mixed={mixed((v) => v.highlight.glow)}
                  onReset={() =>
                    edit("Reset highlight glow", (p) =>
                      each(p, (v) => {
                        v.highlight.glow = animationPreset(
                          v.preset,
                        ).highlight.glow;
                      }),
                    )
                  }
                  min={0}
                  max={1}
                  onChange={(v) => look("glow", v)}
                />
                <Range
                  label="Highlight opacity"
                  value={e.highlight.opacity}
                  mixed={mixed((v) => v.highlight.opacity)}
                  onReset={() =>
                    edit("Reset highlight opacity", (p) =>
                      each(p, (v) => {
                        v.highlight.opacity = animationPreset(
                          v.preset,
                        ).highlight.opacity;
                      }),
                    )
                  }
                  min={0}
                  max={1}
                  onChange={(v) => look("opacity", v)}
                />
                <Range
                  label="Highlight reveal phase"
                  value={e.highlight.reveal}
                  mixed={mixed((v) => v.highlight.reveal)}
                  onReset={() =>
                    edit("Reset highlight reveal", (p) =>
                      each(p, (v) => {
                        v.highlight.reveal = animationPreset(
                          v.preset,
                        ).highlight.reveal;
                      }),
                    )
                  }
                  min={0}
                  max={0.9}
                  onChange={(v) => look("reveal", v)}
                />
                <Range
                  label="Highlight fade"
                  value={e.highlight.fade}
                  mixed={mixed((v) => v.highlight.fade)}
                  onReset={() =>
                    edit("Reset highlight fade", (p) =>
                      each(p, (v) => {
                        v.highlight.fade = animationPreset(
                          v.preset,
                        ).highlight.fade;
                      }),
                    )
                  }
                  min={0.02}
                  max={2}
                  onChange={(v) => look("fade", v)}
                />
              </Section>
              <Section
                title="Move badge"
                status={
                  mixed((v) => v.badge)
                    ? "Mixed"
                    : e.badge.manual === "none"
                      ? "Off"
                      : e.badge.manual
                        ? "Customized"
                        : "Enabled"
                }
                onReset={() => resetFields(["badge"])}
              >
                <Select
                  label="Badge override"
                  value={e.badge.manual ?? "auto"}
                  mixed={mixed((v) => v.badge.manual)}
                  options={[
                    ["auto", "Automatic suggestion"],
                    ["none", "No badge"],
                    ...badgeNames.map((v) => [v, v] as [string, string]),
                  ]}
                  onChange={(v) =>
                    badge(
                      "manual",
                      v === "auto" ? null : (v as Effect["badge"]["manual"]),
                    )
                  }
                />
                <label className="text-field">
                  Custom badge text
                  <input
                    title={settingHelp("Custom badge text")}
                    aria-description={settingHelp("Custom badge text")}
                    aria-label={"Custom badge text"}
                    value={mixed((v) => v.badge.text) ? "" : e.badge.text}
                    placeholder={
                      mixed((v) => v.badge.text) ? "Mixed" : undefined
                    }
                    maxLength={12}
                    onChange={(v) => badge("text", v.target.value)}
                  />
                </label>
                {(
                  [
                    "size",
                    "opacity",
                    "offsetX",
                    "offsetY",
                    "start",
                    "end",
                    "glow",
                  ] as const
                ).map((k) => (
                  <Range
                    key={k}
                    label={
                      {
                        size: "Badge size",
                        opacity: "Badge opacity",
                        offsetX: "Badge offset X",
                        offsetY: "Badge offset Y",
                        start: "Badge entry phase",
                        end: "Badge hold after move",
                        glow: "Badge glow",
                      }[k]
                    }
                    value={e.badge[k]}
                    mixed={mixed((v) => v.badge[k])}
                    onReset={() =>
                      edit("Reset badge " + k, (p) =>
                        each(p, (v) => {
                          v.badge[k] = animationPreset(v.preset).badge[k];
                        }),
                      )
                    }
                    min={k === "size" ? 0.2 : k.startsWith("offset") ? -2 : 0}
                    max={
                      k === "size"
                        ? 1.5
                        : k.startsWith("offset")
                          ? 2
                          : k === "end"
                            ? 3
                            : 1
                    }
                    onChange={(v) => badge(k, v)}
                  />
                ))}
                <Select
                  label="Badge entry"
                  value={e.badge.entry}
                  mixed={mixed((v) => v.badge.entry)}
                  options={["pop", "fade", "rise"]}
                  onChange={(v) => badge("entry", v)}
                />
                <Toggle
                  label="Expanding ring"
                  checked={e.badge.ring}
                  mixed={mixed((v) => v.badge.ring)}
                  onChange={(v) => badge("ring", v)}
                />
                <p className="hint">
                  Manual choices always override analysis suggestions.
                </p>
              </Section>
            </>
          </div>
        }
        {tab === "keys" && (
          <div data-inspector-tab="keys">
            <KeyframePanel
              requestedChannel={keyChannel}
              project={project}
              index={index}
              edit={edit}
              seek={seek}
              time={time}
              fps={fps}
            />
          </div>
        )}
      </div>
    </aside>
  );
}
