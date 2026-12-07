import { useEffect, useRef } from "react";
import { Captions, Crosshair, Mic, Play, Sparkles } from "lucide-react";
import {
  fullTipBoard,
  setTipLowerPanel,
  setTipText,
  tipCaption,
  tipCrop,
  type TipCamera,
  type TipLayout,
} from "../../core/chessTips";
import type { Project } from "../../core/project";
import type { CompiledShot } from "../../core/storyboard";
import { clock, Range } from "../controls";
import type { Edit } from "../state";
import { ShotThumbnail } from "./ShotThumbnail";
import type { StoryThumbnails } from "./thumbnails";

export function ChessTipSequence({
  project,
  shots,
  selected,
  seek,
  thumbnails,
  graphicsRevision,
  playing,
}: {
  project: Project;
  shots: CompiledShot[];
  selected?: string;
  seek: (time: number) => void;
  thumbnails: StoryThumbnails;
  graphicsRevision: number;
  playing: boolean;
}) {
  return (
    <nav className="tip-sequence" aria-label="Chess tip shots">
      {shots.map(({ shot, start, issue }) => (
        <button
          key={shot.id}
          aria-pressed={shot.id === selected}
          onClick={() => seek(start)}
        >
          <span aria-hidden="true" className="tip-sequence-preview">
            <ShotThumbnail
              p={project}
              shot={shot}
              service={thumbnails}
              graphicsRevision={graphicsRevision}
              playing={playing}
            />
          </span>
          <span className="tip-sequence-label">
            <strong>{shot.name}</strong>
            <small>
              {issue
                ? "Needs repair"
                : `${clock(start)} · ${+shot.duration.toFixed(2)}s`}
            </small>
          </span>
        </button>
      ))}
    </nav>
  );
}

export function TipPanelChoice({
  value,
  change,
}: {
  value: TipLayout["lowerPanel"];
  change: (value: TipLayout["lowerPanel"]) => void;
}) {
  return (
    <div className="tip-choice" role="group" aria-label="Lower panel">
      <button
        type="button"
        aria-pressed={value === "lesson"}
        onClick={() => change("lesson")}
      >
        <Captions size={15} aria-hidden="true" /> Lesson text
      </button>
      <button
        type="button"
        aria-pressed={value === "facecam"}
        onClick={() => change("facecam")}
      >
        <Mic size={15} aria-hidden="true" /> OBS facecam
      </button>
    </div>
  );
}

const anchors = [
  ["Top left", 0, 0],
  ["Top center", 50, 0],
  ["Top right", 100, 0],
  ["Middle left", 0, 50],
  ["Center", 50, 50],
  ["Middle right", 100, 50],
  ["Bottom left", 0, 100],
  ["Bottom center", 50, 100],
  ["Bottom right", 100, 100],
] as const;

function CropPicker({
  camera,
  style,
  change,
}: {
  camera: TipCamera;
  style: Project["style"];
  change: (camera: TipCamera) => void;
}) {
  const crop = tipCrop(camera);
  return (
    <div className="tip-crop" aria-label="Board focus positions" role="group">
      <svg viewBox="0 0 8 8" aria-hidden="true">
        {Array.from({ length: 64 }, (_, i) => (
          <rect
            key={i}
            x={i % 8}
            y={Math.floor(i / 8)}
            width={1}
            height={1}
            fill={(i + Math.floor(i / 8)) % 2 ? style.dark : style.light}
          />
        ))}
        <rect
          x={4 + crop.x - crop.halfX}
          y={4 - crop.y - crop.halfY}
          width={crop.halfX * 2}
          height={crop.halfY * 2}
          fill="transparent"
          stroke="#fff4c8"
          strokeWidth=".16"
        />
      </svg>
      {anchors.map(([name, x, y]) => (
        <button
          key={name}
          type="button"
          aria-label={`Focus ${name.toLowerCase()}`}
          title={name}
          aria-pressed={camera.focusX === x && camera.focusY === y}
          onClick={() => change({ ...camera, focusX: x, focusY: y })}
        >
          <Crosshair size={15} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

export function ChessTipInspector({
  project,
  entry,
  edit,
  preview,
  focus,
  animate,
  advanced,
  importNarration,
}: {
  project: Project;
  entry?: CompiledShot;
  edit: Edit;
  preview: (id: string) => void;
  focus: (entry: CompiledShot) => void;
  animate: (entry: CompiledShot) => void;
  advanced: () => void;
  importNarration: () => void;
}) {
  const textEdit = useRef(false);
  const { end } = edit;
  useEffect(
    () => () => {
      if (textEdit.current) end();
    },
    [end],
  );
  const layout = project.chessTips!;
  const shot = entry?.shot;
  const supportsTip =
    shot?.kind === "move-range" || shot?.kind === "position-hold";
  const caption = supportsTip ? tipCaption(shot) : undefined;
  const camera = shot?.tipCamera ?? fullTipBoard;
  const changeCamera = (next: TipCamera) => {
    if (!entry || !shot) return;
    focus(entry);
    edit.shot?.("Frame chess tip shot", shot.id, (draft) => {
      draft.tipCamera = next;
    });
  };
  const finishText = () => {
    if (!textEdit.current) return;
    textEdit.current = false;
    edit.end();
  };
  return (
    <aside className="tip-inspector" aria-label="Chess tip controls">
      <section className="tip-panel">
        <div className="tip-shot-heading">
          <div>
            <h2>{shot?.name ?? "Chess tip"}</h2>
            {entry && (
              <small>
                {clock(entry.start)}–{clock(entry.end)}
              </small>
            )}
          </div>
          {shot && (
            <button onClick={() => preview(shot.id)}>
              <Play size={14} aria-hidden="true" /> Play shot
            </button>
          )}
        </div>
        {entry?.issue && (
          <p role="alert" className="danger">
            {entry.issue}
          </p>
        )}
        {supportsTip && (
          <>
            <label className="tip-field">
              <span>
                {layout.lowerPanel === "facecam"
                  ? "Text above board"
                  : "Lesson text"}
              </span>
              <textarea
                aria-label="Shot lesson text"
                rows={3}
                maxLength={500}
                value={caption?.text ?? ""}
                placeholder="Write what viewers should see in this shot."
                onFocus={() => {
                  if (entry) focus(entry);
                  if (!textEdit.current) {
                    edit.begin();
                    textEdit.current = true;
                  }
                }}
                onBlur={finishText}
                onChange={(event) => {
                  const text = event.target.value;
                  edit.shot?.("Edit chess tip text", shot.id, (draft) =>
                    setTipText(draft, text, layout.lowerPanel),
                  );
                }}
              />
            </label>
            {shot.kind === "move-range" && entry && !entry.issue && (
              <button onClick={() => animate(entry)}>
                <Sparkles size={14} aria-hidden="true" /> Edit move animation
              </button>
            )}
          </>
        )}
        {!supportsTip && shot && (
          <button onClick={advanced}>Open full shot settings</button>
        )}
      </section>
      {supportsTip && (
        <section className="tip-panel" aria-label="Chess tip framing">
          <h3>Board framing</h3>
          <div className="tip-choice" role="group" aria-label="Tip board zoom">
            {([1, 2, 4] as const).map((zoom, index) => (
              <button
                key={zoom}
                aria-pressed={camera.zoom === zoom}
                onClick={() => changeCamera({ ...camera, zoom })}
              >
                {zoom}× {["Full", "Quarter", "Detail"][index]}
              </button>
            ))}
          </div>
          {camera.zoom > 1 && (
            <div className="tip-focus-tools">
              <CropPicker
                camera={camera}
                style={project.style}
                change={changeCamera}
              />
              <div>
                <Range
                  label="Horizontal focus"
                  value={camera.focusX}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(focusX) => changeCamera({ ...camera, focusX })}
                />
                <Range
                  label="Vertical focus"
                  value={camera.focusY}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(focusY) => changeCamera({ ...camera, focusY })}
                />
              </div>
            </div>
          )}
        </section>
      )}
      <section className="tip-panel" aria-label="Video layout and narration">
        <h3>Video layout</h3>
        <label className="tip-field">
          <span>Series title</span>
          <input
            value={layout.title}
            maxLength={60}
            onChange={(event) => {
              const title = event.target.value;
              edit("Set chess tip title", (draft) => {
                if (draft.chessTips) draft.chessTips.title = title;
              });
            }}
          />
        </label>
        <TipPanelChoice
          value={layout.lowerPanel}
          change={(value) =>
            edit("Set chess tip lower panel", (draft) =>
              setTipLowerPanel(draft, value),
            )
          }
        />
        <button onClick={importNarration}>
          <Mic size={14} aria-hidden="true" />{" "}
          {project.music.asset
            ? "Replace narration or music"
            : "Import narration or music"}
        </button>
      </section>
    </aside>
  );
}
