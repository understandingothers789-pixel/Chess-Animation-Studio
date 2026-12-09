import React, { memo, useEffect, useState } from "react";
import { defaultMemeDuration, memeDuration } from "./gifTiming";
import { canSeekGif } from "./gifFrames";
import { CaptionEditor } from "./CaptionEditor";
import { MoveLookEditor } from "./MoveLookEditor";
import { pruneLookMedia } from "./moveLooks";
import { ReactionPicker, type Reaction } from "./ReactionPicker";
import {
  accentEffects,
  addOverlay,
  clipDuration,
  defaultSpillScale,
  beforeHold,
  validateMemeHold,
  minimumMemeHold,
  overlayModeLabels,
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
export type EditNode = (
  change: (node: Node, draft: Project) => void,
  target?: string,
) => void;
export const seconds = (ms: number) => (ms / 1000).toFixed(2) + " s";

export const Inspector = memo(function Inspector({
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
  inspectedOverlay,
  pickSquare,
  changeCaption,
  changeCaptionLayout,
  rangeLookCount,
  saveLook,
  applyLook,
  deleteLook,
}: {
  project: Project;
  node: Node;
  edit: Edit;
  editNode: EditNode;
  seek: (at: number, target?: string) => void;
  report: (message: string) => void;
  copyMarks: () => void;
  pasteMarks: () => void;
  tool: string;
  setTool: (tool: "move" | Mark["kind"]) => void;
  inspectedOverlay?: string;
  pickSquare: (id: string) => void;
  changeCaption: (caption: NonNullable<Node["captions"]>) => void;
  changeCaptionLayout: (
    layout: NonNullable<Project["style"]["captionLayout"]>,
  ) => void;
  rangeLookCount: number;
  saveLook: (name: string) => string | undefined;
  applyLook: (id: string, range: boolean) => void;
  deleteLook: (id: string) => void;
}) {
  useEffect(() => {
    if (!inspectedOverlay) return;
    const panel = document.getElementById(
      "overlay-inspector-" + inspectedOverlay,
    ) as HTMLDetailsElement | null;
    if (!panel) return;
    panel.open = true;
    panel.scrollIntoView({ block: "nearest" });
  }, [node.id, inspectedOverlay]);
  const motion = node.motion;
  const [uploadMode, setUploadMode] = useState<"replace" | "spill">("replace");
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
        beforeHold({ ...node, motion: next }) +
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
    const duration = defaultMemeDuration;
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
          mode: "replace",
        },
      );
      validateMemeHold(step);
      preview = phaseStart(step, reaction.phase) + 230;
    });
    if (preview !== undefined) seek(preview);
  }
  const changeMark = (id: string, values: Partial<Mark>) =>
    editNode((draft) =>
      Object.assign(draft.marks.find((item) => item.id === id)!, values),
    );
  const changeOverlay = (id: string, values: Partial<Overlay>) =>
    editNode((draft) => {
      const overlay = draft.overlays.find((item) => item.id === id);
      if (!overlay) return;
      Object.assign(overlay, values);
      validateMemeHold(draft);
    });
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
          <a href="#move-captions">Captions</a>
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
            <MoveLookEditor
              node={node}
              looks={project.looks}
              rangeCount={rangeLookCount}
              saveLook={saveLook}
              applyLook={applyLook}
              deleteLook={deleteLook}
            />
            <div className="fields">
              <label>
                Main motion
                <select
                  value={motion.preset}
                  onChange={(e) => {
                    const next = applyMotionPreset(
                      e.target.value as Motion["preset"],
                    );
                    seek(
                      beforeHold({ ...node, motion: next }) + next.travel / 2,
                    );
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
              <button
                onClick={() => seek(beforeHold(node) + motion.travel / 2)}
              >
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
              {minimumMemeHold(node) > motion.before && (
                <p className="small muted">
                  Meme extends the total before-move hold to{" "}
                  {seconds(beforeHold(node))}.
                </p>
              )}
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
            {!canSeekGif && (
              <p className="small muted">
                This browser displays GIFs as stills. Use current Chrome or Edge
                for timeline playback.
              </p>
            )}
            <ReactionPicker key={node.id} add={addReaction} />
            <div className="meme-upload">
              <label>
                New meme style
                <select
                  value={uploadMode}
                  onChange={(e) =>
                    setUploadMode(
                      e.target.value === "spill" ? "spill" : "replace",
                    )
                  }
                >
                  <option value="replace">Replace piece</option>
                  <option value="spill">Spill past square</option>
                </select>
              </label>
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
                      const duration = memeDuration(asset.data);
                      let added = false;
                      editNode((step, draft) => {
                        addOverlay(step, draft, asset, {
                          square: "start",
                          phase: "Before move",
                          offset: 0,
                          duration,
                          fade: 0,
                          fit: uploadMode === "spill" ? "contain" : "cover",
                          loop: false,
                          mode: uploadMode,
                        });
                        validateMemeHold(step);
                        added = true;
                      }, node.id);
                      if (added)
                        seek(Math.min(230, Math.round(duration / 2)), node.id);
                    } catch (error) {
                      report((error as Error).message);
                    }
                  }}
                />
              </label>
            </div>
            <p className="small muted">
              {uploadMode === "spill"
                ? "Artwork can extend over neighboring squares. Transparent GIFs and PNGs keep the board visible around the artwork."
                : "The meme fills the starting square and hides the piece while it plays."}
            </p>
            <div className="layer-list">
              {node.overlays.map((overlay) => (
                <details
                  key={overlay.id}
                  id={"overlay-inspector-" + overlay.id}
                >
                  <summary>
                    {project.assets.find((asset) => asset.id === overlay.asset)
                      ?.name ?? "Overlay"}
                    <small>
                      {overlay.phase} · {overlayPlacementLabel(overlay.square)}
                      {overlay.square !== "board" &&
                        ` · ${overlayModeLabels[overlay.mode ?? "layer"]}`}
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
                    <button
                      type="button"
                      onClick={() => pickSquare(overlay.id)}
                    >
                      Pick square on board
                    </button>
                    {overlay.square !== "board" && (
                      <label>
                        Square style
                        <select
                          value={overlay.mode ?? "layer"}
                          onChange={(e) => {
                            const mode = e.target.value as NonNullable<
                              Overlay["mode"]
                            >;
                            changeOverlay(overlay.id, {
                              mode,
                              fit:
                                mode === "spill"
                                  ? "contain"
                                  : mode === "replace"
                                    ? "cover"
                                    : overlay.fit,
                            });
                          }}
                        >
                          {Object.entries(overlayModeLabels).map(
                            ([mode, label]) => (
                              <option key={mode} value={mode}>
                                {label}
                              </option>
                            ),
                          )}
                        </select>
                      </label>
                    )}
                    {overlay.square !== "board" && overlay.mode === "spill" && (
                      <>
                        <label>
                          Spill size (% of square)
                          <input
                            type="range"
                            min="100"
                            max="225"
                            step="5"
                            value={overlay.spillScale ?? defaultSpillScale}
                            onChange={(e) =>
                              changeOverlay(overlay.id, {
                                spillScale: e.target.valueAsNumber,
                              })
                            }
                          />
                          <output>
                            {overlay.spillScale ?? defaultSpillScale}%
                          </output>
                        </label>
                        {(
                          [
                            ["shiftX", "Horizontal spill offset"],
                            ["shiftY", "Vertical spill offset"],
                          ] as const
                        ).map(([key, label]) => (
                          <label key={key}>
                            {label}
                            <input
                              type="range"
                              min="-100"
                              max="100"
                              step="5"
                              value={overlay[key] ?? 0}
                              onChange={(e) =>
                                changeOverlay(overlay.id, {
                                  [key]: e.target.valueAsNumber,
                                })
                              }
                            />
                            <output>{overlay[key] ?? 0}% of square</output>
                          </label>
                        ))}
                        <label className="check">
                          <input
                            type="checkbox"
                            checked={overlay.hidePiece ?? false}
                            onChange={(e) =>
                              changeOverlay(overlay.id, {
                                hidePiece: e.target.checked,
                              })
                            }
                          />
                          Hide piece during spill
                        </label>
                      </>
                    )}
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
                            phaseStart(node, overlay.phase) +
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
                          pruneLookMedia(p, [overlay.asset]);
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
      <CaptionEditor
        node={node}
        layout={project.style.captionLayout}
        change={changeCaption}
        changeLayout={changeCaptionLayout}
      />
    </div>
  );
});
