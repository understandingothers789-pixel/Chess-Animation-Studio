import React, { type ComponentProps } from "react";
import { Board, boardNodeLookup } from "./Board";
import { phaseStart } from "./model";

export function CaptionedBoard(props: ComponentProps<typeof Board>) {
  const { project, frame } = props;
  const lookup = boardNodeLookup(project.nodes);
  const step = lookup.get(frame.clip?.id ?? frame.selected);
  const caption = step?.captions;
  const local = frame.clip?.time;
  const prompt =
    step?.motion.shorts?.countdown &&
    local !== undefined &&
    local < phaseStart(step, "On landing")
      ? step.motion.shorts.question?.trim()
      : undefined;
  const show =
    step &&
    caption &&
    (local === undefined ||
      caption.timing === "whole" ||
      (caption.timing === "before" &&
        local < phaseStart(step, "During move")) ||
      (caption.timing === "landing" &&
        local >= phaseStart(step, "On landing")));
  const layout = project.style.captionLayout ?? "inside";
  const bands = layout === "bands";

  const render = (side: "top" | "bottom") => {
    const text =
      side === "top" && prompt ? prompt : show ? caption[side].trim() : "";
    if (!text && !bands) return null;
    return (
      <div
        className={`board-caption board-caption-${side}`}
        aria-hidden={!text || undefined}
        data-caption-slot={side}
      >
        {text && (
          <span
            style={{
              fontSize: `clamp(8px, ${Math.min(4.5, 335 / text.length)}cqw, 38px)`,
            }}
          >
            {text}
          </span>
        )}
      </div>
    );
  };
  return (
    <div className="board-display" data-caption-layout={layout}>
      {render("top")}
      <Board {...props} />
      {render("bottom")}
    </div>
  );
}
