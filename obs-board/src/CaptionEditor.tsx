import React from "react";
import type { Node, Style } from "./model";

const blank = { top: "", bottom: "", timing: "whole" } as const;
type Caption = NonNullable<Node["captions"]>;

export function CaptionEditor({
  node,
  layout,
  change,
  changeLayout,
}: {
  node: Node;
  layout: Style["captionLayout"];
  change: (caption: Caption) => void;
  changeLayout: (layout: NonNullable<Style["captionLayout"]>) => void;
}) {
  const current = node.captions ?? blank;
  const save = (patch: Partial<Caption>) => change({ ...current, ...patch });
  return (
    <section className="card" id="move-captions">
      <h2>Capture captions</h2>
      <div className="fields">
        <label>
          Top caption
          <textarea
            rows={2}
            maxLength={160}
            value={current.top}
            onChange={(event) => save({ top: event.target.value })}
          />
        </label>
        <label>
          Bottom caption
          <textarea
            rows={2}
            maxLength={160}
            value={current.bottom}
            onChange={(event) => save({ bottom: event.target.value })}
          />
        </label>
        <label>
          Caption timing
          <select
            value={current.timing}
            disabled={!node.move}
            onChange={(event) =>
              save({ timing: event.target.value as Caption["timing"] })
            }
          >
            <option value="whole">Whole move</option>
            <option value="before">Before move</option>
            <option value="landing">On landing</option>
          </select>
        </label>
        <label>
          Capture caption layout
          <select
            value={layout ?? "inside"}
            onChange={(event) =>
              changeLayout(event.target.value === "bands" ? "bands" : "inside")
            }
          >
            <option value="inside">Inside board edges</option>
            <option value="bands">Bands above and below board</option>
          </select>
        </label>
      </div>
      {node.cue?.trim() && (
        <button
          type="button"
          onClick={() => save({ bottom: node.cue!.trim().slice(0, 160) })}
        >
          Use narration cue as bottom caption
        </button>
      )}
    </section>
  );
}
