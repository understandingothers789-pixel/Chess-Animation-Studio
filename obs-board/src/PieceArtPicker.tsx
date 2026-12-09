import React, { useEffect, useMemo, useState } from "react";
import { Board } from "./Board";
import { artworkCredit, pieceDimension } from "./pieceCatalog";
import { isDepthSet, isFullDepthSet } from "./depthPieces";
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

const pieceSides = ["White", "Black", "Both"] as const;
export type ArtworkSide = (typeof pieceSides)[number];
const samplePieces = [
  ["K", "King"],
  ["Q", "Queen"],
  ["R", "Rook"],
  ["B", "Bishop"],
  ["N", "Knight"],
  ["P", "Pawn"],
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
  applySet,
  changeEdge,
}: {
  project: Project;
  sets: readonly PieceSet[];
  applySet: (value: Style["pieceSet"], side: ArtworkSide) => void;
  changeEdge: (value: number) => void;
}) {
  const { style } = project;
  const [showCompare, setShowCompare] = useState(false);
  const [showFullSet, setShowFullSet] = useState(false);
  const [side, setSide] = useState<ArtworkSide>("White");
  const [filter, setFilter] = useState("");
  const edge = style.pieceEdge ?? defaultEdge;
  const black = pieceSetFor(style, "b");
  const selected = side === "Black" ? black : style.pieceSet;
  const selectedCredit = artworkCredit[selected];
  const sites = [...new Set(sets.map((set) => artworkCredit[set].site))];
  const source = sites.includes(filter) ? filter : "";
  const depthInUse = isDepthSet(style.pieceSet) || isDepthSet(black);
  const usesEdge = [style.pieceSet, black].some(
    (set) => isDepthSet(set) && !isFullDepthSet(set),
  );
  return (
    <>
      {depthInUse && !supportsPieceDepth() && (
        <p role="status" className="notice">
          Depth rendering is unavailable. The board is showing flat fallback
          pieces.
        </p>
      )}
      {[style.pieceSet, black].includes("Custom") &&
        Object.keys(project.customPieces).length < 12 && (
          <p role="status" className="notice">
            Neo artwork fills any missing pieces in the local pack.
          </p>
        )}
      <div className="artwork-controls">
        <div>
          <h3>Piece library</h3>
          <div
            className="button-row"
            role="group"
            aria-label="Apply artwork to"
          >
            {pieceSides.map((choice) => (
              <button
                type="button"
                key={choice}
                aria-pressed={side === choice}
                onClick={() => setSide(choice)}
              >
                {choice}
              </button>
            ))}
          </div>
        </div>
        <label>
          Artwork source
          <select
            value={source}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="">All sources</option>
            {sites.map((site) => (
              <option key={site}>{site}</option>
            ))}
          </select>
        </label>
      </div>
      <div
        className="piece-gallery"
        role="group"
        aria-label={`${side} piece set previews`}
      >
        {sets
          .filter((set) => !source || artworkCredit[set].site === source)
          .map((set) => (
            <button
              className="piece-card"
              key={set}
              type="button"
              aria-label={`Use ${pieceSetLabel(set)} for ${side === "Both" ? "both sides" : side}`}
              aria-pressed={
                selected === set && (side !== "Both" || black === set)
              }
              onClick={() => applySet(set, side)}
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
                {artworkCredit[set].site} · {pieceDimension(set)}
              </small>
            </button>
          ))}
      </div>
      <details
        className="artwork-full-set"
        onToggle={(event) => setShowFullSet(event.currentTarget.open)}
      >
        <summary>Full set and credits · {pieceSetLabel(selected)}</summary>
        {showFullSet && (
          <>
            <p className="small muted">
              {selectedCredit.site} · {selectedCredit.credit}
            </p>
            {selectedCredit.source && (
              <a
                href={selectedCredit.source}
                target="_blank"
                rel="noopener noreferrer"
              >
                View {pieceSetLabel(selected)} artwork source
              </a>
            )}
            {(["w", "b"] as const).map((color) => (
              <div
                className="artwork-full-row"
                key={color}
                role="group"
                aria-label={`${color === "w" ? "White" : "Black"} artwork in ${pieceSetLabel(selected)}`}
              >
                {samplePieces.map(([type, name], i) => {
                  const key = color + type;
                  return (
                    <figure key={type}>
                      <div
                        style={{ background: i % 2 ? style.dark : style.light }}
                      >
                        <PieceVisual
                          set={selected}
                          source={pieceImage(project, key, selected)}
                          piece={key}
                          edge={edge}
                        />
                      </div>
                      <figcaption>{name}</figcaption>
                    </figure>
                  );
                })}
              </div>
            ))}
          </>
        )}
      </details>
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
