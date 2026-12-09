import React, { memo, useLayoutEffect, useRef, useState } from "react";
import {
  depthFrame,
  isDepthSet,
  isFullDepthSet,
  spriteSize,
} from "./depthPieces";
import { defaultEdge } from "./model";

let depthAvailable: boolean | undefined;

export function supportsPieceDepth() {
  if (depthAvailable !== undefined) return depthAvailable;
  try {
    depthAvailable =
      !!document.createElement("canvas").getContext("2d") &&
      typeof ImageData !== "undefined";
  } catch {
    depthAvailable = false;
  }
  return depthAvailable;
}

export const PieceVisual = memo(function PieceVisual({
  set,
  piece,
  source,
  yaw = 0,
  edge = defaultEdge,
}: {
  set: string;
  piece: string;
  source: string;
  yaw?: number;
  edge?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const pose = (((Math.round(yaw / 3) * 3) % 360) + 360) % 360;
  const depth = isDepthSet(set) && !failed && supportsPieceDepth();

  useLayoutEffect(() => {
    if (!depth || !isDepthSet(set)) return;
    try {
      const context = canvas.current?.getContext("2d");
      if (!context) throw Error("Canvas unavailable");
      context.putImageData(depthFrame(set, piece, pose, edge), 0, 0);
    } catch {
      setFailed(true);
    }
  }, [depth, set, piece, pose, edge]);

  return depth ? (
    <canvas
      className="piece-visual"
      ref={canvas}
      width={spriteSize}
      height={spriteSize}
      data-depth={isFullDepthSet(set) ? "3d" : "2.5d"}
      data-pose={pose}
      aria-hidden="true"
    />
  ) : (
    <img
      className="piece-visual"
      src={source}
      alt=""
      draggable={false}
      data-depth-fallback={isDepthSet(set) || undefined}
      style={yaw ? { transform: `rotate(${yaw}deg)` } : undefined}
    />
  );
});
