import React, { useState } from "react";
import type { MoveLook, Node, Project } from "./model";

export function MoveLookEditor({
  node,
  looks,
  rangeCount,
  saveLook,
  applyLook,
  deleteLook,
}: {
  node: Node;
  looks: Project["looks"];
  rangeCount: number;
  saveLook: (name: string) => string | undefined;
  applyLook: (id: MoveLook["id"], range: boolean) => void;
  deleteLook: (id: MoveLook["id"]) => void;
}) {
  const [name, setName] = useState("");
  const [selected, setSelected] = useState("");
  const look = looks?.find((item) => item.id === selected);
  if (!node.move) return null;

  return (
    <details className="look-editor">
      <summary>Move Looks{looks?.length ? ` · ${looks.length}` : ""}</summary>
      <p className="muted small">
        Save a move’s motion, marks, and memes together.
      </p>
      <div className="look-controls">
        <label>
          Look name
          <input
            maxLength={60}
            value={name}
            placeholder="For example, Knight fork"
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <button
          disabled={!name.trim()}
          type="button"
          onClick={() => {
            const id = saveLook(name);
            if (id) setSelected(id);
          }}
        >
          Save current look
        </button>
      </div>
      {!!looks?.length && (
        <>
          <label>
            Saved move look
            <select
              value={look?.id ?? ""}
              onChange={(event) => setSelected(event.target.value)}
            >
              <option value="">Choose a look</option>
              {looks.map((item) => (
                <option value={item.id} key={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          {look && (
            <>
              <p className="muted small">
                {look.motion.preset} · {look.marks.length} marks ·{" "}
                {look.overlays.length} memes
              </p>
              <div className="button-row">
                <button type="button" onClick={() => applyLook(look.id, false)}>
                  Apply to this move
                </button>
                {rangeCount > 1 && (
                  <button
                    type="button"
                    onClick={() => applyLook(look.id, true)}
                  >
                    Apply to {rangeCount} moves in range
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    deleteLook(look.id);
                    setSelected("");
                  }}
                >
                  Delete look
                </button>
              </div>
            </>
          )}
        </>
      )}
    </details>
  );
}
