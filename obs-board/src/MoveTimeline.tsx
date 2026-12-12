import React, {
  memo,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import {
  clipDuration,
  phaseStart,
  phases,
  validateMemeHold,
  type Node,
  type Project,
} from "./model";
import { shortsCues } from "./shorts";
import { seconds, type EditNode } from "./Inspector";

type Block = {
  key: string;
  label: string;
  kind: "motion" | "effect" | "meme";
  start: number;
  length: number;
  phase: number;
  extendsHold?: boolean;
};

export const MoveTimeline = memo(function MoveTimeline({
  node,
  assets,
  localTime,
  seek,
  play,
  editNode,
  inspect,
}: {
  node: Node;
  assets: Project["assets"];
  localTime: number;
  seek: (time: number) => void;
  play: () => void;
  editNode: EditNode;
  inspect: (id: string) => void;
}) {
  const duration = clipDuration(node);
  const departure = phaseStart(node, "During move");
  const landing = phaseStart(node, "On landing");
  const shorts = useMemo(
    () => shortsCues(node, departure, landing),
    [node, departure, landing],
  );
  const blocks: Block[] = [
    {
      key: "motion",
      label: node.motion.preset,
      kind: "motion",
      start: departure,
      length: node.motion.travel,
      phase: 0,
    },
    ...node.overlays.map((item): Block => {
      const phase = phaseStart(node, item.phase);
      return {
        key: item.id,
        label: assets.find((asset) => asset.id === item.asset)?.name ?? "Meme",
        kind: "meme",
        start: phase + item.offset,
        length: item.duration,
        phase,
        extendsHold:
          item.phase === "Before move" &&
          item.square !== "board" &&
          (item.mode === "replace" || item.mode === "spill"),
      };
    }),
    ...(node.motion.follow !== "None"
      ? [
          {
            key: "effect",
            label: node.motion.follow,
            kind: "effect" as const,
            start: landing + node.motion.delay,
            length: node.motion.followDuration,
            phase: landing,
          },
        ]
      : []),
  ];
  const gesture = useRef<
    | {
        block: Block;
        mode: "move" | "trim";
        x: number;
        step: number;
      }
    | undefined
  >(undefined);
  const draggedButton = useRef<string | null>(null);
  const [preview, setPreview] = useState<{
    key: string;
    start: number;
    length: number;
  }>();
  function bounds(block: Block, mode: "move" | "trim", delta: number) {
    if (mode === "move") {
      const latest = block.extendsHold ? 12000 - block.length : 12000;
      const offset = Math.max(
        0,
        Math.min(latest, block.start - block.phase + delta),
      );
      return { start: block.phase + offset, length: block.length };
    }
    const latest = block.extendsHold
      ? 12000 - (block.start - block.phase)
      : 12000;
    return {
      start: block.start,
      length: Math.max(50, Math.min(latest, block.length + delta)),
    };
  }
  function begin(
    event: PointerEvent<HTMLButtonElement>,
    block: Block,
    mode: "move" | "trim",
  ) {
    draggedButton.current = null;
    if (event.button !== 0 || (block.kind === "motion" && mode === "move"))
      return;
    const width = event.currentTarget
      .closest(".timeline-track")
      ?.getBoundingClientRect().width;
    if (!width) return;
    gesture.current = {
      block,
      mode,
      x: event.clientX,
      step: duration / width,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<HTMLButtonElement>) {
    const drag = gesture.current;
    if (!drag) return;
    const distance = event.clientX - drag.x;
    if (Math.abs(distance) > 3)
      setPreview({
        key: drag.block.key,
        ...bounds(
          drag.block,
          drag.mode,
          Math.round((distance * drag.step) / 10) * 10,
        ),
      });
    else setPreview(undefined);
  }
  function cancel() {
    gesture.current = undefined;
    setPreview(undefined);
  }
  function end(event: PointerEvent<HTMLButtonElement>) {
    const drag = gesture.current;
    cancel();
    if (!drag || Math.abs(event.clientX - drag.x) <= 3) return;
    draggedButton.current = drag.block.key;
    const delta = Math.round(((event.clientX - drag.x) * drag.step) / 10) * 10;
    commit(drag.block, drag.mode, delta);
  }
  function commit(block: Block, mode: "trim" | "move", delta: number) {
    const { start, length } = bounds(block, mode, delta);
    editNode((draft) => {
      if (block.kind === "motion") draft.motion.travel = length;
      else if (block.kind === "effect") {
        draft.motion.delay = start - block.phase;
        draft.motion.followDuration = length;
      } else {
        const overlay = draft.overlays.find((item) => item.id === block.key);
        if (!overlay) return;
        overlay.offset = start - block.phase;
        overlay.duration = length;
        validateMemeHold(draft);
      }
    });
  }
  return (
    <section className="timeline card" aria-label="Move timeline">
      <div className="timeline-heading">
        <h2>
          {node.san} <small>· {seconds(duration)}</small>
        </h2>
        <button onClick={play}>Play this move</button>
      </div>
      <div className="phase-row">
        {phases.map((phase) => (
          <button key={phase} onClick={() => seek(phaseStart(node, phase))}>
            <strong>{phase}</strong>
            <small>{seconds(phaseStart(node, phase))}</small>
          </button>
        ))}
      </div>
      <input
        type="range"
        aria-label="Seek selected move"
        min="0"
        step="1"
        max={duration}
        value={localTime}
        onChange={(e) => seek(e.target.valueAsNumber)}
      />
      <div className="timeline-rows">
        {shorts.length > 0 && (
          <div className="timeline-row">
            <span>Shorts</span>
            <div className="timeline-track">
              <div
                className="timeline-cursor"
                aria-hidden="true"
                style={{ left: (localTime / duration) * 100 + "%" }}
              />
              {shorts.map((cue) => (
                <button
                  className="shorts-cue"
                  key={cue.text}
                  style={{
                    left: (cue.at / duration) * 100 + "%",
                    width: (cue.duration / duration) * 100 + "%",
                  }}
                  title={cue.text + " · " + seconds(cue.at)}
                  aria-label={"Inspect " + cue.text}
                  onClick={() => seek(cue.at + cue.duration * 0.55)}
                >
                  {cue.text}
                </button>
              ))}
            </div>
          </div>
        )}
        {blocks.map((block) => {
          const shown = preview?.key === block.key ? preview : block;
          const left = Math.min(97, (shown.start / duration) * 100);
          const width = Math.min(
            100 - left,
            Math.max(3, (shown.length / duration) * 100),
          );
          const label =
            block.kind === "motion"
              ? "Motion"
              : block.kind === "effect"
                ? "Follow-up"
                : "Meme";
          const open = () => {
            seek(Math.min(duration, block.start + block.length / 2));
            if (block.kind === "meme") inspect(block.key);
          };
          return (
            <div className="timeline-row" key={block.key}>
              <span>{label}</span>
              <div className="timeline-track">
                <div
                  className="timeline-cursor"
                  aria-hidden="true"
                  style={{ left: `${(localTime / duration) * 100}%` }}
                />
                <div
                  className="timeline-block"
                  data-kind={block.kind}
                  style={{ left: `${left}%`, width: `${width}%` }}
                >
                  <button
                    type="button"
                    title={`${block.label} · ${seconds(shown.start)}–${seconds(shown.start + shown.length)}`}
                    aria-label={`Preview ${block.label}`}
                    onClick={(event) => {
                      if (
                        event.detail === 0 ||
                        draggedButton.current !== block.key
                      )
                        open();
                      draggedButton.current = null;
                    }}
                    onPointerDown={(event) => begin(event, block, "move")}
                    onPointerMove={move}
                    onPointerUp={end}
                    onPointerCancel={cancel}
                    onLostPointerCapture={cancel}
                  >
                    {block.label}
                  </button>
                  <button
                    className="timeline-trim"
                    type="button"
                    aria-label={`Trim ${block.label}`}
                    title="Drag to trim. Left and Right arrows adjust by 10 ms."
                    onPointerDown={(event) => begin(event, block, "trim")}
                    onPointerMove={move}
                    onPointerUp={end}
                    onPointerCancel={cancel}
                    onLostPointerCapture={cancel}
                    onKeyDown={(event) => {
                      const delta =
                        event.key === "ArrowLeft"
                          ? -10
                          : event.key === "ArrowRight"
                            ? 10
                            : 0;
                      if (!delta) return;
                      event.preventDefault();
                      event.stopPropagation();
                      commit(block, "trim", delta);
                    }}
                  >
                    ⋮
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
});
