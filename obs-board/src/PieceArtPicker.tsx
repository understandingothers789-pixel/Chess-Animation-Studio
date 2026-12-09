import React, { useEffect, useMemo, useState } from "react";
import { Board } from "./Board";
import { isDepthSet } from "./depthPieces";
import { PieceVisual, supportsPieceDepth } from "./PieceVisual";
import {
  pieceImage,
  pieceSetFor,
  pieceSetLabel,
  type PieceSet,
} from "./pieces";
import {
  clipDuration,
  defaultEdge,
  makeMark,
  newFromPgn,
  newMotion,
  palettes,
  type Project,
  type Style,
} from "./model";

const comparisons = [
  ["2D", "Neo"],
  ["2.5D", "Tactics Rim"],
  ["3D", "Staunton 3D"],
] as const;

function depthDemo() {
  const p = newFromPgn(
    '[Event "The knight fork"]\n[FEN "4q1k1/5p1p/8/7N/8/8/5PPP/6K1 w - - 0 1"]\n\n1. Nf6+ *',
  );
  const move = p.nodes[1];
  move.motion = {
    ...newMotion("Flip"),
    before: 160,
    after: 690,
    peakScale: 1.07,
    follow: "Target ring",
    followDuration: 460,
  };
  move.marks = [
    { ...makeMark("fill", "h5", "h5", "#21bfae"), phase: "Before move" },
    { ...makeMark("fill", "f6", "f6", "#21bfae"), phase: "On landing" },
  ];
  const [light, dark] = palettes["Broadcast Gray"];
  p.style = { ...p.style, light, dark, coordinates: false };
  return p;
}

function TurnComparison({ edge }: { edge: number }) {
  const sample = useMemo(depthDemo, []);
  const [preview, setPreview] = useState(1);
  const [run, setRun] = useState<{ start: number; all: boolean }>();
  const [elapsed, setElapsed] = useState(0);
  const move = sample.nodes[1];
  const duration = clipDuration(move);
  const segment = duration + 200;
  const current = run?.all
    ? Math.min(comparisons.length - 1, Math.floor(elapsed / segment))
    : preview;
  const [dimension, set] = comparisons[current];
  const time = run
    ? Math.min(duration, run.all ? elapsed - current * segment : elapsed)
    : 0;
  const project = useMemo(
    () => ({
      ...sample,
      style: { ...sample.style, pieceSet: set, pieceEdge: edge },
    }),
    [sample, set, edge],
  );

  useEffect(() => {
    if (!run) return;
    let frame = 0;
    const finish = run.all ? segment * comparisons.length : duration;
    const tick = (now: number) => {
      const next = Math.max(0, Math.min(finish, now - run.start));
      setElapsed(next);
      if (next < finish) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [run, segment, duration]);

  return (
    <>
      <div className="depth-compare-controls">
        <div
          className="button-row"
          role="group"
          aria-label="Comparison piece style"
        >
          {comparisons.map(([label], index) => (
            <button
              key={label}
              type="button"
              aria-pressed={current === index}
              onClick={() => {
                setPreview(index);
                setElapsed(0);
                setRun({ start: performance.now(), all: false });
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            setElapsed(0);
            setRun({ start: performance.now(), all: true });
          }}
        >
          Replay comparison
        </button>
      </div>
      <div className="depth-phone" data-comparison-style={dimension}>
        <div className="depth-phone-title">
          <strong>Knight fork</strong>
          <span>
            {dimension} · {set}
          </span>
        </div>
        <Board
          project={project}
          frame={{
            selected: sample.root,
            clip: { id: move.id, run: run?.start ?? 0, time },
          }}
        />
        <span className="depth-phone-move">
          {time >= move.motion.before + move.motion.travel
            ? "Nf6+ forks king and queen"
            : "White to move"}
        </span>
      </div>
    </>
  );
}

export function PieceArtPicker({
  project,
  sets,
  changeWhite,
  changeEdge,
}: {
  project: Project;
  sets: readonly PieceSet[];
  changeWhite: (value: Style["pieceSet"]) => void;
  changeEdge: (value: number) => void;
}) {
  const { style } = project;
  const [showCompare, setShowCompare] = useState(false);
  const edge = style.pieceEdge ?? defaultEdge;
  const black = pieceSetFor(style, "b");
  const depthInUse = isDepthSet(style.pieceSet) || isDepthSet(black);
  const usesEdge = [style.pieceSet, black].some(
    (set) => isDepthSet(set) && set !== "Staunton 3D",
  );
  return (
    <>
      {depthInUse && !supportsPieceDepth() && (
        <p role="status" className="notice">
          Depth rendering is unavailable. The board is showing flat fallback
          pieces.
        </p>
      )}
      <div
        className="piece-gallery"
        role="group"
        aria-label="White piece set previews"
      >
        {sets.map((set) => (
          <button
            className="piece-card"
            key={set}
            type="button"
            aria-label={`Use ${pieceSetLabel(set)} for White`}
            aria-pressed={style.pieceSet === set}
            onClick={() => changeWhite(set)}
          >
            <span
              className="piece-card-sample"
              aria-hidden="true"
              style={{
                background: `linear-gradient(90deg, ${style.light} 50%, ${style.dark} 50%)`,
              }}
            >
              <PieceVisual
                set={set}
                source={pieceImage(project, "wN", set)}
                piece="wN"
                edge={edge}
              />
              <PieceVisual
                set={set}
                source={pieceImage(project, "bQ", set)}
                piece="bQ"
                edge={edge}
              />
            </span>
            <span>{pieceSetLabel(set)}</span>
            <small>
              {set === "Staunton 3D" ? "3D" : isDepthSet(set) ? "2.5D" : "2D"}
            </small>
          </button>
        ))}
      </div>
      {usesEdge && (
        <label className="depth-edge" htmlFor="piece-edge">
          <span>
            Edge thickness <output>{edge}%</output>
          </span>
          <input
            id="piece-edge"
            type="range"
            min="6"
            max="26"
            step="1"
            value={edge}
            onChange={(event) => changeEdge(event.target.valueAsNumber)}
          />
        </label>
      )}
      <details
        className="depth-compare"
        onToggle={(event) => setShowCompare(event.currentTarget.open)}
      >
        <summary>Compare the knight flip in 9:16</summary>
        {showCompare && <TurnComparison edge={edge} />}
      </details>
    </>
  );
}
