import React from "react";
import { ReactionPicker, type Reaction } from "./ReactionPicker";
import {
  accentEffects,
  addOverlay,
  clipDuration,
  isAccentEffect,
  overlayPlacementLabel,
  followNames,
  newMotion,
  phases,
  phaseStart,
  presetNames,
  readAsset,
  newId,
  type Motion,
  type Node,
  type Project,
  type Overlay,
  type Mark,
} from "./model";
import { SQUARES } from "chess.js";

export type Edit = (change: (draft: Project) => void) => void;
export type EditNode = (change: (node: Node, draft: Project) => void) => void;
export const seconds = (ms: number) => (ms / 1000).toFixed(2) + " s";

export function Inspector({
  project,
  node,
  edit,
  editNode,
  seek,
  report,
  copyMarks,
  pasteMarks,
  tool,
  setTool,
}: {
  project: Project;
  node: Node;
  edit: Edit;
  editNode: EditNode;
  seek: (at: number) => void;
  report: (message: string) => void;
  copyMarks: () => void;
  pasteMarks: () => void;
  tool: string;
  setTool: (tool: "move" | Mark["kind"]) => void;
}) {
  const motion = node.motion;
  const change = <K extends keyof Motion>(key: K, value: Motion[K]) =>
    editNode((draft) => {
      draft.motion[key] = value;
    });
  function applyMotionPreset(preset: Motion["preset"]) {
    const next = {
      ...newMotion(preset),
      before: motion.before,
      after: motion.after,
      follow: motion.follow,
      delay: motion.delay,
      followDuration: motion.followDuration,
      accentColor: motion.accentColor,
      accentSpread: motion.accentSpread,
    };
    if (preset === "Capture pulse" && next.follow === "None")
      next.follow = "Pulse";
    editNode((draft) => {
      draft.motion = next;
    });
    return next;
  }
  const accent = isAccentEffect(motion.follow)
    ? accentEffects[motion.follow]
    : undefined;
  function previewFollow(next: Motion) {
    const point =
      next.follow === "Impact streaks" || next.follow === "Capture sparks"
        ? 0.16
        : 0.38;
    if (next.follow !== "None")
      seek(
        next.before +
          next.travel +
          next.delay +
          Math.round(next.followDuration * point),
      );
  }
  function selectFollow(follow: Motion["follow"]) {
    const next = {
      ...motion,
      follow,
      followDuration: isAccentEffect(follow)
        ? accentEffects[follow].duration
        : motion.followDuration,
    };
    editNode((draft) => {
      draft.motion = next;
    });
    previewFollow(next);
  }
  function addReaction(reaction: Reaction) {
    let preview: number | undefined;
    const duration = 700;
    editNode((step, draft) => {
      addOverlay(
        step,
        draft,
        {
          id: "obs-reaction:v1:" + reaction.id,
          name: reaction.name + " GIF",
          data: reaction.gif,
        },
        {
          square: reaction.square,
          phase: reaction.phase,
          duration,
          offset: 0,
          fade: 65,
          fit: "cover",
          loop: false,
        },
      );
      if (reaction.phase === "Before move")
        step.motion.before = Math.max(step.motion.before, duration);
      preview = phaseStart(step.motion, reaction.phase) + 230;
    });
    if (preview !== undefined) seek(preview);
  }
  const changeMark = (id: string, values: Partial<Mark>) =>
    editNode((draft) =>
      Object.assign(draft.marks.find((item) => item.id === id)!, values),
    );
  const changeOverlay = (id: string, values: Partial<Overlay>) =>
    editNode((draft) =>
      Object.assign(draft.overlays.find((item) => item.id === id)!, values),
    );
  const numeric = (
    key: keyof Motion,
    label: string,
    min: number,
    max: number,
    step: number,
  ) => (
    <label key={key}>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={motion[key]}
        onChange={(e) => {
          if (!Number.isFinite(e.target.valueAsNumber)) return;
          const value =
            step >= 1
              ? Math.round(e.target.valueAsNumber)
              : e.target.valueAsNumber;
          change(key, Math.max(min, Math.min(max, value)));
        }}
      />
    </label>
  );
  return (
    <div className="inspector">
      {node.move && (
        <nav className="inspector-jump" aria-label="Move editing">
          <a href="#board-marks">Marks</a>
          <a href="#move-animation">Animation</a>
          <a href="#reaction-gifs">Reaction GIFs</a>
        </nav>
      )}
      <section className="card" id="board-marks">
        <h2>Board marks</h2>
        <div className="button-row" role="group" aria-label="Board tools">
          {(
            [
              ["move", "Play moves"],
              ["arrow", "Arrow"],
              ["fill", "Square"],
              ["circle", "Circle"],
            ] as const
          ).map(([kind, label]) => (
            <button
              key={kind}
              aria-pressed={tool === kind}
              onClick={() => setTool(kind)}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="muted small">
          Right-drag an arrow or right-click to highlight a square.
        </p>
        <div className="layer-list">
          {node.marks.map((mark) => (
            <details key={mark.id}>
              <summary>
                <i style={{ background: mark.color }} />{" "}
                {mark.kind === "fill" ? "Square" : mark.kind} {mark.from}
                {mark.from !== mark.to && " → " + mark.to}{" "}
                <small>{mark.phase}</small>
              </summary>
              <div className="fields">
                <label>
                  Mark color
                  <input
                    type="color"
                    value={mark.color}
                    onChange={(e) =>
                      changeMark(mark.id, { color: e.target.value })
                    }
                  />
                </label>
                <label>
                  Opacity
                  <input
                    type="range"
                    min=".05"
                    max="1"
                    step=".05"
                    value={mark.opacity}
                    onChange={(e) =>
                      changeMark(mark.id, { opacity: +e.target.value })
                    }
                  />
                </label>
                {mark.kind !== "fill" && (
                  <label>
                    Stroke width
                    <input
                      type="range"
                      min=".02"
                      max=".3"
                      step=".01"
                      value={mark.width}
                      onChange={(e) =>
                        changeMark(mark.id, { width: +e.target.value })
                      }
                    />
                  </label>
                )}
                {node.move && (
                  <label>
                    Mark timing
                    <select
                      value={mark.phase}
                      onChange={(e) =>
                        changeMark(mark.id, {
                          phase: e.target.value as Mark["phase"],
                        })
                      }
                    >
                      <option>Position</option>
                      {phases.map((phase) => (
                        <option key={phase}>{phase}</option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              <button
                onClick={() =>
                  editNode((draft) => {
                    draft.marks = draft.marks.filter(
                      (item) => item.id !== mark.id,
                    );
                  })
                }
              >
                Remove mark
              </button>
            </details>
          ))}
        </div>
        <div className="button-row">
          <button disabled={!node.marks.length} onClick={copyMarks}>
            Copy marks
          </button>
          <button onClick={pasteMarks}>Paste marks</button>
          <button
            disabled={!node.marks.length}
            onClick={() =>
              editNode((draft) => {
                draft.marks = [];
              })
            }
          >
            Clear this step
          </button>
        </div>
      </section>
      {node.move && (
        <>
          <section className="card" id="move-animation">
            <h2>Move animation</h2>
            <div className="fields">
              <label>
                Main motion
                <select
                  value={motion.preset}
                  onChange={(e) => {
                    const next = applyMotionPreset(
                      e.target.value as Motion["preset"],
                    );
                    seek(next.before + next.travel / 2);
                  }}
                >
                  {presetNames.map((preset) => (
                    <option key={preset}>{preset}</option>
                  ))}
                </select>
              </label>
              <label>
                Follow-up effect
                <select
                  value={motion.follow}
                  onChange={(e) =>
                    selectFollow(e.target.value as Motion["follow"])
                  }
                >
                  {followNames.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
              {project.presets.length > 0 && (
                <label>
                  Saved preset
                  <select
                    value=""
                    onChange={(e) => {
                      const saved = project.presets[Number(e.target.value)];
                      if (saved)
                        editNode((draft) => {
                          draft.motion = { ...saved.motion };
                        });
                    }}
                  >
                    <option value="" disabled>
                      Choose a saved preset
                    </option>
                    {project.presets.map((preset, i) => (
                      <option value={i} key={i}>
                        {preset.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {accent && <p className="small muted">{accent.description}</p>}
            <div className="button-row">
              <button onClick={() => seek(motion.before + motion.travel / 2)}>
                Preview motion frame
              </button>
              {motion.follow !== "None" && (
                <button onClick={() => previewFollow(motion)}>
                  Preview follow-up
                </button>
              )}
              <button onClick={() => applyMotionPreset(motion.preset)}>
                Reset motion
              </button>
              <button
                onClick={() => {
                  const name = prompt("Preset name", motion.preset)
                    ?.trim()
                    .slice(0, 60);
                  if (name)
                    edit((draft) => {
                      const existing = draft.presets.findIndex(
                        (value) => value.name === name,
                      );
                      if (existing >= 0)
                        draft.presets[existing].motion = { ...motion };
                      else if (draft.presets.length < 40)
                        draft.presets.push({ name, motion: { ...motion } });
                      else
                        throw Error(
                          "This project can save 40 presets. Enter an existing name to update it.",
                        );
                    });
                }}
              >
                Save as preset
              </button>
            </div>
            <details className="precision">
              <summary>Fine-tune timing and motion</summary>
              <div className="fields">
                {numeric("before", "Before hold (ms)", 0, 12000, 10)}
                {numeric("travel", "Travel duration (ms)", 50, 12000, 10)}
                {numeric("after", "After hold (ms)", 0, 12000, 10)}
                <label>
                  Easing
                  <select
                    value={motion.easing}
                    onChange={(e) =>
                      change("easing", e.target.value as Motion["easing"])
                    }
                  >
                    {[
                      "Gentle deceleration",
                      "Ease out",
                      "Smooth",
                      "Linear",
                    ].map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                </label>
                {numeric("lift", "Lift (squares)", 0, 2, 0.05)}
                {numeric("rotation", "Rotation (°)", -720, 720, 15)}
                {numeric("strength", "Effect intensity", 0, 1, 0.05)}
                {numeric("startScale", "Start scale", 0.5, 2, 0.05)}
                {numeric("peakScale", "Peak scale", 0.5, 2, 0.05)}
                {numeric("endScale", "End scale", 0.5, 2, 0.05)}
                {numeric("delay", "Follow-up delay (ms)", 0, 12000, 10)}
                {numeric(
                  "followDuration",
                  "Follow-up duration (ms)",
                  50,
                  12000,
                  10,
                )}
              </div>
              {accent && (
                <div className="fields">
                  <label>
                    Follow-up color
                    <input
                      type="color"
                      value={motion.accentColor ?? accent.color}
                      onChange={(event) =>
                        change("accentColor", event.target.value)
                      }
                    />
                  </label>
                  <label>
                    Follow-up spread
                    <input
                      type="range"
                      min=".5"
                      max="2"
                      step=".05"
                      value={motion.accentSpread ?? 1}
                      onChange={(event) =>
                        change("accentSpread", event.target.valueAsNumber)
                      }
                    />
                  </label>
                  <button
                    onClick={() =>
                      editNode((draft) => {
                        delete draft.motion.accentColor;
                        delete draft.motion.accentSpread;
                      })
                    }
                  >
                    Reset follow-up appearance
                  </button>
                </div>
              )}
            </details>
          </section>
          <section className="card" id="reaction-gifs">
            <h2>GIF and image overlays</h2>
            <ReactionPicker key={node.id} add={addReaction} />
            <label className="file-control">
              Add overlay image
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  try {
                    const asset = await readAsset(file);
                    editNode((step, draft) => {
                      addOverlay(step, draft, asset, {
                        square: "start",
                        phase: "Before move",
                        offset: 0,
                        duration: Math.max(100, step.motion.before),
                        fade: 0,
                        fit: "cover",
                        loop: true,
                      });
                    });
                  } catch (error) {
                    report((error as Error).message);
                  }
                }}
              />
            </label>
            <div className="layer-list">
              {node.overlays.map((overlay) => (
                <details key={overlay.id}>
                  <summary>
                    {project.assets.find((asset) => asset.id === overlay.asset)
                      ?.name ?? "Overlay"}
                    <small>
                      {overlay.phase} · {overlayPlacementLabel(overlay.square)}
                    </small>
                  </summary>
                  <div className="fields">
                    <label>
                      Overlay placement
                      <select
                        value={overlay.square}
                        onChange={(e) =>
                          changeOverlay(overlay.id, {
                            square: e.target.value as Overlay["square"],
                          })
                        }
                      >
                        <option value="start">Starting square</option>
                        <option value="end">Landing square</option>
                        <option value="board">Whole board</option>
                        {SQUARES.map((sq) => (
                          <option key={sq}>{sq}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Overlay phase
                      <select
                        value={overlay.phase}
                        onChange={(e) =>
                          changeOverlay(overlay.id, {
                            phase: e.target.value as Overlay["phase"],
                          })
                        }
                      >
                        {phases.map((phase) => (
                          <option key={phase}>{phase}</option>
                        ))}
                      </select>
                    </label>
                    {(
                      [
                        ["offset", "Offset from phase (ms)", 0],
                        ["duration", "Overlay duration (ms)", 50],
                        ["fade", "Fade in/out (ms)", 0],
                      ] as const
                    ).map(([key, label, min]) => (
                      <label key={key}>
                        {label}
                        <input
                          type="number"
                          min={min}
                          max="12000"
                          step="10"
                          value={overlay[key]}
                          onChange={(e) => {
                            if (Number.isFinite(e.target.valueAsNumber))
                              changeOverlay(overlay.id, {
                                [key]: Math.max(
                                  min,
                                  Math.min(
                                    12000,
                                    Math.round(e.target.valueAsNumber),
                                  ),
                                ),
                              });
                          }}
                        />
                      </label>
                    ))}
                    <label>
                      Image fit
                      <select
                        value={overlay.fit}
                        onChange={(e) =>
                          changeOverlay(overlay.id, {
                            fit: e.target.value as Overlay["fit"],
                          })
                        }
                      >
                        <option value="cover">Fill and crop</option>
                        <option value="contain">Fit inside</option>
                      </select>
                    </label>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={overlay.loop}
                        onChange={(e) =>
                          changeOverlay(overlay.id, { loop: e.target.checked })
                        }
                      />{" "}
                      Loop GIF
                    </label>
                  </div>
                  <div className="button-row">
                    <button
                      onClick={() =>
                        seek(
                          Math.min(
                            clipDuration(node),
                            phaseStart(motion, overlay.phase) +
                              overlay.offset +
                              overlay.duration / 2,
                          ),
                        )
                      }
                    >
                      Preview overlay
                    </button>
                    <button
                      onClick={() =>
                        editNode((draft, p) => {
                          draft.overlays = draft.overlays.filter(
                            (item) => item.id !== overlay.id,
                          );
                          if (
                            !p.nodes.some((step) =>
                              step.overlays.some(
                                (item) => item.asset === overlay.asset,
                              ),
                            ) &&
                            !Object.values(p.customPieces).includes(
                              overlay.asset,
                            )
                          )
                            p.assets = p.assets.filter(
                              (asset) => asset.id !== overlay.asset,
                            );
                        })
                      }
                    >
                      Remove overlay
                    </button>
                  </div>
                </details>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
