import React, {
  memo,
  useLayoutEffect,
  useMemo,
  useRef,
  type RefObject,
} from "react";
import { seconds } from "./Inspector";
import {
  clipDuration,
  overlayPlacementLabel,
  phaseStart,
  type Node,
} from "./model";

type Turn = { number: string; white?: Node; black?: Node };
type CurrentMove = {
  activeId?: string;
  activeButton: RefObject<HTMLButtonElement | null>;
};

function moveButton(
  move: Node | undefined,
  { activeId, activeButton }: CurrentMove,
) {
  if (!move)
    return (
      <span className="empty-ply" aria-hidden="true">
        —
      </span>
    );
  const current = move.id === activeId;
  return (
    <button
      type="button"
      className="move-ply"
      ref={current ? activeButton : undefined}
      aria-current={current ? "step" : undefined}
      data-ply={move.id}
      title={move.move ? `${move.san} · ${move.motion.preset}` : undefined}
    >
      {move.san || "Starting position"}
      {move.motion.shorts && (
        <span className="shorts-dot" aria-hidden="true">
          ✦
        </span>
      )}
    </button>
  );
}

const MoveTurn = memo(function MoveTurn({
  number,
  white,
  black,
  ...current
}: Turn & CurrentMove) {
  return (
    <div className="move-turn" data-move-number={number}>
      <span className="turn-number" aria-label={`Move ${number}`}>
        {number}.
      </span>
      {moveButton(white, current)}
      {moveButton(black, current)}
    </div>
  );
});

export const MoveList = memo(function MoveList({
  line,
  active,
  onSelect,
}: {
  line: Node[];
  active: Node;
  onSelect: (id: string) => void;
}) {
  const scrollPane = useRef<HTMLDivElement>(null);
  const activeButton = useRef<HTMLButtonElement>(null);
  const columnHeaders = useRef<HTMLDivElement>(null);
  const turns = useMemo(() => {
    const rows: Turn[] = [];
    for (let i = 1; i < line.length; i++) {
      const start = line[i - 1].fen.split(" ");
      const number = start[5];
      let turn = rows.at(-1);
      if (turn?.number !== number) {
        turn = { number };
        rows.push(turn);
      }
      turn[start[1] === "w" ? "white" : "black"] = line[i];
    }
    return rows;
  }, [line]);

  useLayoutEffect(() => {
    const pane = scrollPane.current;
    const button = activeButton.current;
    if (!pane || !button) return;
    if (active.id === line[0].id) {
      pane.scrollTop = 0;
      return;
    }
    const top = pane.getBoundingClientRect().top + pane.clientTop;
    const aboveHeaders = top + (columnHeaders.current?.offsetHeight ?? 0);
    const bottom = top + pane.clientHeight;
    const row = button.getBoundingClientRect();
    if (row.top < aboveHeaders) pane.scrollTop += row.top - aboveHeaders;
    else if (row.bottom > bottom) pane.scrollTop += row.bottom - bottom;
  }, [active.id, line[0].id]);

  return (
    <>
      <div
        className="move-list"
        aria-label="Game moves"
        ref={scrollPane}
        onClick={(event) => {
          const target = event.target;
          if (!(target instanceof Element)) return;
          const id =
            target.closest<HTMLButtonElement>("button[data-ply]")?.dataset.ply;
          if (id) onSelect(id);
        }}
      >
        <div className="move-start">
          {moveButton(line[0], { activeId: active.id, activeButton })}
        </div>
        {turns.length > 0 && (
          <div className="turn-table">
            <div className="turn-labels" ref={columnHeaders} aria-hidden="true">
              <span>#</span>
              <span>White</span>
              <span>Black</span>
            </div>
            {turns.map((turn) => (
              <MoveTurn
                key={turn.number}
                {...turn}
                activeButton={activeButton}
                activeId={
                  turn.white?.id === active.id || turn.black?.id === active.id
                    ? active.id
                    : undefined
                }
              />
            ))}
          </div>
        )}
      </div>
      {active.move && (
        <div className="current-move-details small muted">
          <span>
            {active.motion.preset} · {seconds(clipDuration(active))}
          </span>
          {active.motion.follow !== "None" && (
            <span>
              {active.motion.follow} at{" "}
              {seconds(phaseStart(active, "On landing") + active.motion.delay)}
            </span>
          )}
          {active.overlays.map((overlay) => (
            <span key={overlay.id}>
              {overlayPlacementLabel(overlay.square)} · {overlay.phase} ·{" "}
              {seconds(phaseStart(active, overlay.phase) + overlay.offset)}
            </span>
          ))}
        </div>
      )}
    </>
  );
});
