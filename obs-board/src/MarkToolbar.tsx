import React, { memo } from "react";
import { markColors, type Mark } from "./model";

export type BoardTool = "move" | Mark["kind"];

export const markLabels: Record<Mark["kind"], string> = {
  arrow: "arrow",
  fill: "Square fill",
  box: "Box",
  circle: "Circle",
};

export const MarkToolbar = memo(function MarkToolbar({
  tool,
  setTool,
  color,
  setColor,
  squareStyle,
  setSquareStyle,
}: {
  tool: BoardTool;
  setTool: (tool: BoardTool) => void;
  color: string;
  setColor: (color: string) => void;
  squareStyle: "fill" | "box";
  setSquareStyle: (kind: "fill" | "box") => void;
}) {
  return (
    <section className="mark-toolbar" aria-label="Board drawing tools">
      <div className="mark-controls">
        <label>
          Left button
          <select
            value={tool}
            onChange={(event) => setTool(event.target.value as BoardTool)}
          >
            <option value="move">Play moves</option>
            <option value="arrow">Draw arrows</option>
            <option value="fill">Fill squares</option>
            <option value="box">Draw boxes</option>
            <option value="circle">Draw circles</option>
          </select>
        </label>
        <label>
          Right-click square
          <select
            value={squareStyle}
            onChange={(event) =>
              setSquareStyle(event.target.value === "box" ? "box" : "fill")
            }
          >
            <option value="fill">Fill</option>
            <option value="box">Outline</option>
          </select>
        </label>
        <div className="mark-swatches" role="group" aria-label="Drawing color">
          {Object.entries(markColors).map(([name, swatch]) => (
            <button
              key={name}
              type="button"
              aria-label={`${name} drawing color`}
              title={name}
              aria-pressed={swatch === color}
              onClick={() => setColor(swatch)}
            >
              <span style={{ backgroundColor: swatch }} />
            </button>
          ))}
          <label className="custom-mark-color" title="Custom drawing color">
            <input
              type="color"
              aria-label="Custom drawing color"
              value={color}
              onChange={(event) => setColor(event.target.value)}
            />
          </label>
        </div>
      </div>
      <p className="small muted">
        Right-drag for an arrow. Shift draws red. Ctrl or ⌘ draws blue.
      </p>
    </section>
  );
});
