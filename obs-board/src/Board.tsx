import React, {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { Chess } from "chess.js";
import { acquireGif, gifFrameIndex, releaseGif } from "./gifFrames";
import { gifFrameEnds } from "./gifTiming";
import { attackLines, shortsColor } from "./shorts";
import { AttackReveal, Comet, PuzzleClock, MoveBadge } from "./ShortsArt";
import { FollowEffect } from "./FollowEffect";
import { pieceImage, pieceSetFor } from "./pieces";
import { depthPose, isDepthSet } from "./depthPieces";
import { PieceVisual } from "./PieceVisual";
import {
  beforeHold,
  countdownMs,
  revealDuration,
  badgeColors,
  defaultSpillScale,
  defaultStyle,
  isAccentEffect,
  markColors,
  phases,
  type Mark,
  type Node,
  type Project,
  type Square,
} from "./model";

export type Frame = {
  selected: string;
  clip?: { id: string; time: number; run: number; playing?: boolean };
  hint?: boolean;
};
type BoardGesture = (
  from: Square,
  to: Square,
  mode: "move" | "mark",
  color?: string,
) => void;

export function squarePoint(square: Square, black: boolean) {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  return black ? [7 - file, rank] : [file, 7 - rank];
}
export function pointSquare(file: number, rank: number, black: boolean) {
  return (
    black
      ? String.fromCharCode(104 - file) + (rank + 1)
      : String.fromCharCode(97 + file) + (8 - rank)
  ) as Square;
}

function TimedImage({
  url,
  time,
  playing,
  loop,
  fit,
  overlayKey,
  replacesPiece,
  onReady,
}: {
  url: string;
  time: number;
  playing?: boolean;
  loop: boolean;
  fit: "contain" | "cover";
  overlayKey: string;
  replacesPiece: boolean;
  onReady: (key: string, url: string, ready: boolean) => void;
}) {
  const animated = url.startsWith("data:image/gif");
  const ends = useMemo(
    () => (animated ? gifFrameEnds(url) : []),
    [url, animated],
  );
  const index = gifFrameIndex(ends, time, loop);
  const [decoded, setDecoded] = useState<{ url: string; image: string }>();
  const wanted = useRef({ index, playing });
  wanted.current = { index, playing };
  const wake = useRef<() => void>(undefined);
  const imageElement = useRef<HTMLImageElement>(null);
  useLayoutEffect(() => {
    if (!replacesPiece) return;
    const image = imageElement.current;
    if (image?.complete && image.naturalWidth) onReady(overlayKey, url, true);
    return () => onReady(overlayKey, url, false);
  }, [overlayKey, replacesPiece, onReady, url]);
  useEffect(() => {
    if (!animated) return;
    const gif = acquireGif(url);
    let closed = false;
    let busy = false;
    let previous = -1;
    const request = () => {
      if (closed || busy || previous === wanted.current.index) return;
      const next = wanted.current.index;
      previous = next;
      busy = true;
      void gif
        .frame(next)
        .then(
          (image) => {
            if (
              !closed &&
              (wanted.current.playing || wanted.current.index === next)
            )
              setDecoded({ url, image });
          },
          () => {
            if (!closed && replacesPiece && wanted.current.index === next)
              onReady(overlayKey, url, false);
          },
        )
        .finally(() => {
          busy = false;
          request();
        });
    };
    wake.current = request;
    request();
    return () => {
      closed = true;
      wake.current = undefined;
      releaseGif(gif);
    };
  }, [animated, url, overlayKey, replacesPiece, onReady]);
  useEffect(() => wake.current?.(), [index, playing]);
  const source = animated
    ? decoded?.url === url
      ? decoded.image
      : undefined
    : url;
  if (!source) return null;
  return (
    <img
      ref={imageElement}
      alt=""
      src={source}
      style={{ objectFit: fit }}
      draggable={false}
      onLoad={replacesPiece ? () => onReady(overlayKey, url, true) : undefined}
      onError={
        replacesPiece ? () => onReady(overlayKey, url, false) : undefined
      }
    />
  );
}

function ease(p: number, name: Node["motion"]["easing"]) {
  if (name === "Ease out") return 1 - (1 - p) ** 2.4;
  if (name === "Gentle deceleration") return p + 0.23 * p * (1 - p);
  if (name === "Smooth") return p * p * (3 - 2 * p);
  return p;
}

const emptySquares: Square[] = [];

function coordinateColor(hex: string) {
  const channels = [1, 3, 5].map((offset) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const lightness =
    channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  return lightness > 0.18 ? "#111" : "#fff";
}

// Editor and capture board wrappers share the same immutable node array.
const boardLookups = new WeakMap<Node[], Map<string, Node>>();
export function boardNodeLookup(nodes: Node[]) {
  let lookup = boardLookups.get(nodes);
  if (!lookup) {
    lookup = new Map(nodes.map((node) => [node.id, node]));
    boardLookups.set(nodes, lookup);
  }
  return lookup;
}

export function Board({
  project,
  frame,
  interactive,
  selected,
  legal = emptySquares,
  onBoard,
  drawMark,
  onWheelStep,
  pickSquare,
  pickAnchor,
  showBounds,
}: {
  project: Project;
  frame: Frame;
  interactive?: boolean;
  pickSquare?: boolean;
  pickAnchor?: Square;
  showBounds?: boolean;
  selected?: Square | null;
  legal?: Square[];
  onBoard?: BoardGesture;
  drawMark?: (...gesture: Parameters<BoardGesture>) => Mark | undefined;
  onWheelStep?: (direction: -1 | 1) => void;
}) {
  const lookup = boardNodeLookup(project.nodes);
  const staticNode = lookup.get(frame.selected) ?? project.nodes[0];
  const animated = frame.clip ? lookup.get(frame.clip.id) : undefined;
  const parent = animated?.parent ? lookup.get(animated.parent) : undefined;
  const time = frame.clip?.time ?? 0;
  const motion = animated?.motion;
  const hold = animated ? beforeHold(animated) : 0;
  const intro = animated ? countdownMs(animated) : 0;
  const landing = motion ? hold + motion.travel : 0;
  const travelling = !!(
    motion &&
    parent &&
    animated?.move &&
    time >= hold &&
    time < landing
  );
  const current =
    animated && parent ? (time < landing ? parent : animated) : staticNode;
  const board = useMemo(
    () =>
      new Chess(current.fen)
        .board()
        .flat()
        .filter((piece) => piece !== null),
    [current.fen],
  );
  const black = project.style.orientation === "black";
  const boardColors = useMemo(
    () =>
      ({
        "--light": project.style.light ?? defaultStyle.light,
        "--dark": project.style.dark ?? defaultStyle.dark,
        "--light-ink": coordinateColor(
          project.style.light ?? defaultStyle.light,
        ),
        "--dark-ink": coordinateColor(project.style.dark ?? defaultStyle.dark),
      }) as React.CSSProperties,
    [project.style.light, project.style.dark],
  );
  const positionOf = (sq: Square) => squarePoint(sq, black);
  const artwork = useMemo(
    () =>
      board.map((piece) => {
        const set = pieceSetFor(project.style, piece.color);
        const source = pieceImage(
          project,
          piece.color + piece.type.toUpperCase(),
          set,
        );
        const [x, y] = squarePoint(piece.square, black);
        return {
          ...piece,
          set,
          key: piece.color + piece.type.toUpperCase(),
          source,
          x,
          y,
        };
      }),
    [
      board,
      black,
      project.style.pieceSet,
      project.style.blackPieceSet,
      project.customPieces,
      project.assets,
    ],
  );
  const moving = animated?.move;
  const raw = travelling && motion ? (time - hold) / motion.travel : 0;
  const progress = motion ? ease(raw, motion.easing) : 0;
  const arc = Math.sin(raw * Math.PI);
  const fx = motion?.shorts;
  const tint = fx?.color ?? shortsColor;
  const revealMs = revealDuration(fx);
  const revealPhase = revealMs ? (time - landing) / revealMs : -1;
  const revealing = revealPhase >= 0 && revealPhase < 1;
  const revealAlpha = Math.min(1, (1 - revealPhase) * 6);
  const attacks = useMemo(
    () =>
      fx?.lines && moving && animated
        ? attackLines(animated.fen, moving.to)
        : [],
    [fx?.lines, moving?.to, animated?.fen],
  );
  const clockPoint = useMemo(() => {
    if (!intro) return;
    // Keep the clock clear of the pieces, coordinates and both caption bands.
    for (const y of [1, 6, 2, 5, 3, 4])
      for (const x of [6, 1, 5, 2, 4, 3, 7, 0])
        if (!artwork.some((piece) => piece.x === x && piece.y === y))
          return [x, y];
  }, [intro, artwork]);
  const phase =
    motion && time >= intro
      ? phases[
          time < hold ? 0 : time < landing ? 1 : time < landing + 100 ? 2 : 3
        ]
      : undefined;
  const marks = useMemo(() => {
    const visible = current.marks.filter((mark) => mark.phase === "Position");
    if (animated && phase)
      visible.push(...animated.marks.filter((mark) => mark.phase === phase));
    if (frame.hint) {
      let first = lookup.get(project.line);
      while (first?.parent && first.parent !== project.root)
        first = lookup.get(first.parent);
      if (first?.move)
        visible.push({
          id: "hint",
          kind: "arrow",
          from: first.move.from,
          to: first.move.to,
          color: markColors.Gold,
          opacity: 0.9,
          width: 0.13,
          phase: "Position",
        });
    }
    return visible;
  }, [
    current.marks,
    animated?.marks,
    phase,
    frame.hint,
    lookup,
    project.line,
    project.root,
  ]);
  const boardElement = useRef<HTMLDivElement>(null);
  const wheelStep = useRef(onWheelStep);
  wheelStep.current = onWheelStep;
  const wheelEnabled = !!onWheelStep;
  useEffect(() => {
    const element = boardElement.current;
    if (!element || !wheelEnabled) return;
    let accumulated = 0;
    let lastInput = -Infinity;
    let lastStep = -Infinity;
    const wheel = (event: WheelEvent) => {
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        Math.abs(event.deltaY) <= Math.abs(event.deltaX)
      )
        return;
      event.preventDefault();
      const now = performance.now();
      const direction = event.deltaY < 0 ? -1 : 1;
      // A wheel notch is discrete. Smaller pixel deltas accumulate for trackpads.
      const notch =
        event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL ||
        Math.abs(event.deltaY) >= 90;
      if (
        notch ||
        now - lastInput > 150 ||
        Math.sign(accumulated) !== direction
      )
        accumulated = 0;
      lastInput = now;
      accumulated += event.deltaY;
      if (!notch && (Math.abs(accumulated) < 36 || now - lastStep < 75)) return;
      accumulated = 0;
      lastStep = now;
      wheelStep.current?.(direction);
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [wheelEnabled]);
  const pointer = useRef<{
    id: number;
    scope: string;
    button: number;
    from: Square;
    mode: "move" | "mark";
    color?: string;
    target?: Square;
  } | null>(null);
  const [markPreview, setMarkPreview] = useState<Mark>();
  const gestureScope = `${project.root}/${frame.selected}/${current.id}/${frame.clip?.id ?? ""}/${black}/${pickSquare ?? false}`;
  const clearPointer = useCallback((pointerId: number) => {
    if (pointer.current?.id !== pointerId) return;
    pointer.current = null;
    const board = boardElement.current;
    if (board?.hasPointerCapture(pointerId))
      board.releasePointerCapture(pointerId);
    setMarkPreview(undefined);
  }, []);
  useLayoutEffect(() => {
    const active = pointer.current;
    if (active && (!interactive || active.scope !== gestureScope))
      clearPointer(active.id);
  }, [interactive, gestureScope, clearPointer]);
  useEffect(() => {
    if (!interactive) return;
    const escape = (event: KeyboardEvent) => {
      if (pointer.current && event.key === "Escape")
        clearPointer(pointer.current.id);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [interactive, clearPointer]);
  const squareAt = (event: PointerEvent<HTMLDivElement>) => {
    const target = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-square]");
    return target && event.currentTarget.contains(target)
      ? (target.dataset.square as Square)
      : undefined;
  };
  const followAt = motion
    ? (time - landing - motion.delay) / motion.followDuration
    : -1;
  const follow =
    motion &&
    moving &&
    motion.follow !== "None" &&
    followAt >= 0 &&
    followAt < 1;
  const castleSide =
    travelling &&
    moving &&
    moving.from[0] === "e" &&
    Math.abs(moving.from.charCodeAt(0) - moving.to.charCodeAt(0)) === 2 &&
    board.some((piece) => piece.square === moving.from && piece.type === "k")
      ? moving.to[0] === "g"
        ? "h"
        : "a"
      : undefined;
  const camera =
    travelling && motion?.preset === "Zoom"
      ? 1 + arc * motion.strength * 0.12
      : 1;
  const assets = useMemo(
    () => new Map(project.assets.map((asset) => [asset.id, asset.data])),
    [project.assets],
  );
  const [readyOverlays, setReadyOverlays] = useState(
    () => new Map<string, string>(),
  );

  const preparedOverlays = useMemo(() => {
    const phaseTimes = {
      "Before move": intro,
      "During move": hold,
      "On landing": landing,
      "After move": landing + 100,
    };
    return (
      animated?.overlays.flatMap((overlay) => {
        const url = assets.get(overlay.asset);
        if (!url) return [];
        const anchor =
          overlay.square === "start"
            ? moving?.from
            : overlay.square === "end"
              ? moving?.to
              : overlay.square;
        const square = anchor === "board" ? undefined : anchor;
        const mode = square ? (overlay.mode ?? "layer") : "layer";
        return [
          {
            overlay,
            url,
            square,
            mode,
            start: phaseTimes[overlay.phase] + overlay.offset,
            key: JSON.stringify([animated.id, frame.clip?.run, overlay.id]),
          },
        ];
      }) ?? []
    );
  }, [animated, assets, frame.clip?.run, hold, landing, moving, intro]);
  const overlays = preparedOverlays.flatMap(
    ({ overlay, url, square, mode, start, key }) => {
      const local = time - start;
      if (local < 0 || local >= overlay.duration) return [];
      const opacity = overlay.fade
        ? Math.min(
            1,
            local / overlay.fade,
            (overlay.duration - local) / overlay.fade,
          )
        : 1;
      return [{ overlay, url, square, local, opacity, mode, key }];
    },
  );

  const coveredPieces = new Map<Square, number>();
  for (const { overlay, url, square, opacity, mode, key } of overlays) {
    if (
      square &&
      readyOverlays.get(key) === url &&
      (mode === "replace" || (mode === "spill" && overlay.hidePiece))
    ) {
      coveredPieces.set(
        square,
        Math.max(opacity, coveredPieces.get(square) ?? 0),
      );
    }
  }

  const updateOverlayLoad = useCallback(
    (id: string, url: string, loaded: boolean) => {
      setReadyOverlays((previous) => {
        if ((previous.get(id) === url) === loaded) return previous;
        const next = new Map(previous);
        if (loaded) next.set(id, url);
        else next.delete(id);
        return next;
      });
    },
    [],
  );

  return (
    <div
      ref={boardElement}
      className="board"
      data-pick-square={pickSquare || undefined}
      data-board-finish={project.style.boardFinish ?? "Flat"}
      data-fen={current.fen}
      aria-label="Chessboard"
      style={boardColors}
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={
        interactive
          ? (event) => {
              if (pointer.current || (event.button !== 0 && event.button !== 2))
                return;
              const from = squareAt(event);
              if (!from) return;
              event.preventDefault();
              pointer.current = {
                id: event.pointerId,
                scope: gestureScope,
                button: event.button,
                from,
                mode: event.button === 2 ? "mark" : "move",
                color: event.shiftKey
                  ? markColors.Red
                  : event.ctrlKey || event.metaKey
                    ? markColors.Blue
                    : undefined,
                target: from,
              };
              event.currentTarget.setPointerCapture(event.pointerId);
            }
          : undefined
      }
      onPointerMove={
        interactive && drawMark
          ? (event) => {
              const start = pointer.current;
              if (!start || start.id !== event.pointerId) return;
              if (start.scope !== gestureScope) {
                clearPointer(event.pointerId);
                return;
              }
              const to = squareAt(event);
              if (start.target === to) return;
              start.target = to;
              setMarkPreview(
                to && to !== start.from
                  ? drawMark(start.from, to, start.mode, start.color)
                  : undefined,
              );
            }
          : undefined
      }
      onPointerUp={
        interactive
          ? (event) => {
              const start = pointer.current;
              if (!start || start.id !== event.pointerId) return;
              const to =
                event.button === start.button && start.scope === gestureScope
                  ? squareAt(event)
                  : undefined;
              clearPointer(event.pointerId);
              if (to) onBoard?.(start.from, to, start.mode, start.color);
            }
          : undefined
      }
      onPointerCancel={(event) => clearPointer(event.pointerId)}
      onLostPointerCapture={(event) => clearPointer(event.pointerId)}
    >
      <div className="board-stage" style={{ transform: `scale(${camera})` }}>
        <BoardGrid
          black={black}
          coordinates={project.style.coordinates}
          interactive={interactive}
          selected={selected}
          legal={legal}
          pickSquare={pickSquare}
          pickAnchor={pickAnchor}
          onBoard={onBoard}
        />
        <Marks marks={marks} black={black} kind="fill" />
        {moving && motion && fx && (travelling || revealing) && (
          <svg
            viewBox="0 0 8 8"
            aria-hidden="true"
            className="board-accent board-accent-under"
          >
            {fx.badge &&
              [moving.from, moving.to].map((square) => {
                const [x, y] = positionOf(square);
                return (
                  <rect
                    key={square}
                    x={x}
                    y={y}
                    width="1"
                    height="1"
                    fill={badgeColors[fx.badge!]}
                    opacity={
                      0.55 * (travelling ? Math.min(1, raw * 7) : revealAlpha)
                    }
                  />
                );
              })}
            {travelling && fx.comet && (
              <Comet
                raw={raw}
                color={tint}
                point={(at) => {
                  const [x, y] = positionOf(moving.from);
                  const [u, v] = positionOf(moving.to);
                  const p = ease(at, motion.easing);
                  return [
                    x + 0.5 + (u - x) * p,
                    y +
                      0.5 +
                      (v - y) * p -
                      motion.lift * Math.sin(at * Math.PI),
                  ];
                }}
              />
            )}
          </svg>
        )}
        {artwork.map((piece) => {
          const { x, y, source, set } = piece;
          const hasDepth = isDepthSet(set);
          let shiftX = 0,
            shiftY = 0,
            rotation = 0,
            scale = 1;
          let movingPiece = false;
          let yaw = 0;
          if (travelling && moving && motion) {
            const castling =
              piece.type === "r" &&
              piece.square[0] === castleSide &&
              piece.square[1] === moving.from[1];
            if (piece.square === moving.from || castling) {
              const destination = castling
                ? (((moving.to[0] === "g" ? "f" : "d") +
                    moving.to[1]) as Square)
                : moving.to;
              const [toX, toY] = positionOf(destination);
              shiftX = (toX - x) * progress;
              shiftY =
                (toY - y) * progress - (castling ? 0 : motion.lift * arc);
              rotation = castling || hasDepth ? 0 : motion.rotation * progress;
              if (hasDepth && !castling)
                yaw = depthPose(
                  motion.rotation,
                  progress,
                  motion.preset === "Soft landing" ? 18 * arc : 0,
                );
              const midpoint =
                raw < 0.5
                  ? motion.startScale +
                    (motion.peakScale - motion.startScale) * raw * 2
                  : motion.peakScale +
                    (motion.endScale - motion.peakScale) * (raw - 0.5) * 2;
              const settle = Math.min(1, raw / 0.08, (1 - raw) / 0.08);
              scale = castling ? 1 : 1 + (midpoint - 1) * settle;
              movingPiece = true;
            }
          }
          const ghostTarget =
            motion?.preset === "Ghost trail" &&
            movingPiece &&
            moving?.from === piece.square
              ? positionOf(moving.to)
              : null;
          return (
            <React.Fragment key={piece.square}>
              {ghostTarget &&
                motion &&
                [3, 2, 1].map((gap) => {
                  const age = raw - gap * 0.085;
                  if (age <= 0) return null;
                  const at = ease(age, motion.easing);
                  return (
                    <div
                      key={gap}
                      className="piece ghost-piece"
                      aria-hidden="true"
                      style={{
                        left: `${(x + (ghostTarget[0] - x) * at) * 12.5}%`,
                        top: `${(y + (ghostTarget[1] - y) * at - Math.sin(age * Math.PI) * motion.lift) * 12.5}%`,
                        opacity:
                          (0.58 - gap * 0.13) *
                          motion.strength *
                          Math.min(1, age * 15, (1 - raw) * 9),
                        transform: `rotate(${hasDepth ? 0 : motion.rotation * at}deg) scale(${1 - gap * 0.048})`,
                      }}
                    >
                      <PieceVisual
                        source={source}
                        set={set}
                        piece={piece.key}
                        edge={project.style.pieceEdge}
                        yaw={hasDepth ? depthPose(motion.rotation, at) : 0}
                      />
                    </div>
                  );
                })}
              <BoardPiece
                square={piece.square}
                set={set}
                piece={piece.key}
                edge={project.style.pieceEdge}
                yaw={yaw}
                source={source}
                x={x + shiftX}
                y={y + shiftY}
                moving={movingPiece}
                rotation={rotation}
                scale={scale}
                opacity={
                  movingPiece ? 1 : 1 - (coveredPieces.get(piece.square) ?? 0)
                }
              />
            </React.Fragment>
          );
        })}
        <Marks marks={marks} black={black} kind="lines" />
        {interactive && markPreview && (
          <Marks
            marks={[{ ...markPreview, opacity: markPreview.opacity * 0.75 }]}
            black={black}
            kind={markPreview.kind === "fill" ? "fill" : "lines"}
            preview
          />
        )}
        {follow &&
          motion &&
          moving &&
          (() => {
            const [x, y] = positionOf(moving.to);
            if (isAccentEffect(motion.follow))
              return (
                <FollowEffect
                  name={motion.follow}
                  x={x + 0.5}
                  y={y + 0.5}
                  phase={followAt}
                  strength={motion.strength}
                  color={motion.accentColor}
                  spread={motion.accentSpread}
                />
              );
            return (
              <div
                className={`follow ${motion.follow === "Target ring" ? "ring" : motion.follow.toLowerCase()}`}
                style={{
                  left: `${x * 12.5}%`,
                  top: `${y * 12.5}%`,
                  opacity: (1 - followAt) * motion.strength,
                  transform: `scale(${1 + followAt * 0.38})`,
                }}
              />
            );
          })()}
        {time < intro && clockPoint && (
          <svg viewBox="0 0 8 8" aria-hidden="true" className="board-accent">
            <PuzzleClock
              remaining={intro - time}
              total={intro}
              color={tint}
              at={clockPoint}
            />
          </svg>
        )}
        {revealing && fx && moving && (
          <svg
            viewBox="0 0 8 8"
            aria-hidden="true"
            className="board-accent"
            opacity={revealAlpha}
          >
            {fx.lines && (
              <AttackReveal
                lines={attacks}
                move={moving}
                position={positionOf}
                phase={revealPhase}
                color={tint}
              />
            )}
            {fx.badge && (
              <MoveBadge
                badge={fx.badge}
                at={positionOf(moving.to)}
                phase={revealPhase}
              />
            )}
          </svg>
        )}
        {showBounds && overlays.some((entry) => entry.mode === "spill") && (
          <div className="overlay-capture-guide" aria-hidden="true" />
        )}
        {overlays.map(({ overlay, url, square, local, opacity, mode, key }) => {
          const [x, y] = square ? positionOf(square) : [0, 0];
          const size = !square
            ? 100
            : mode === "spill"
              ? (12.5 * (overlay.spillScale ?? defaultSpillScale)) / 100
              : 12.5;
          const spillOffset = mode === "spill" ? (size - 12.5) / 2 : 0;
          return (
            <React.Fragment key={key}>
              {showBounds && square && (
                <>
                  <div
                    className="overlay-anchor-guide"
                    aria-hidden="true"
                    style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%` }}
                  />
                  {mode === "spill" && (
                    <div
                      className="overlay-spill-guide"
                      aria-hidden="true"
                      style={{
                        left: `${x * 12.5 - spillOffset + (overlay.shiftX ?? 0) / 8}%`,
                        top: `${y * 12.5 - spillOffset + (overlay.shiftY ?? 0) / 8}%`,
                        width: `${size}%`,
                        height: `${size}%`,
                      }}
                    />
                  )}
                </>
              )}
              <div
                className="media-overlay"
                data-overlay={overlay.id}
                data-overlay-mode={mode}
                data-overlay-square={square}
                style={{
                  left: `${x * 12.5 - spillOffset + (mode === "spill" ? (overlay.shiftX ?? 0) / 8 : 0)}%`,
                  top: `${y * 12.5 - spillOffset + (mode === "spill" ? (overlay.shiftY ?? 0) / 8 : 0)}%`,
                  width: `${size}%`,
                  height: `${size}%`,
                  opacity,
                }}
              >
                <TimedImage
                  url={url}
                  time={local}
                  playing={frame.clip?.playing}
                  loop={overlay.loop}
                  fit={overlay.fit}
                  overlayKey={key}
                  replacesPiece={
                    !!square &&
                    (mode === "replace" ||
                      (mode === "spill" && !!overlay.hidePiece))
                  }
                  onReady={updateOverlayLoad}
                />
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

const BoardPiece = memo(function BoardPiece({
  square,
  set,
  piece,
  edge,
  yaw,
  source,
  x,
  y,
  moving,
  rotation,
  scale,
  opacity,
}: {
  square: Square;
  set: string;
  piece: string;
  edge?: number;
  yaw: number;
  source: string;
  x: number;
  y: number;
  moving: boolean;
  rotation: number;
  scale: number;
  opacity: number;
}) {
  return (
    <div
      className={`piece ${moving ? "moving-piece" : ""}`}
      data-piece={square}
      data-piece-set={set}
      style={{
        left: `${x * 12.5}%`,
        top: `${y * 12.5}%`,
        opacity,
        transform: `rotate(${rotation}deg) scale(${scale})`,
      }}
    >
      <PieceVisual
        source={source}
        set={set}
        piece={piece}
        edge={edge}
        yaw={yaw}
      />
    </div>
  );
});

const BoardGrid = memo(function BoardGrid({
  black,
  coordinates,
  interactive,
  selected,
  legal,
  pickSquare,
  pickAnchor,
  onBoard,
}: {
  black: boolean;
  coordinates: boolean;
  interactive?: boolean;
  selected?: Square | null;
  legal: Square[];
  pickSquare?: boolean;
  pickAnchor?: Square;
  onBoard?: BoardGesture;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState<Square>("e4");
  useEffect(() => {
    if (!pickSquare || !interactive) return;
    const target = pickAnchor ?? "e4";
    grid.current
      ?.querySelector<HTMLButtonElement>(`[data-square="${target}"]`)
      ?.focus({ preventScroll: true });
  }, [pickSquare, pickAnchor, interactive]);

  function navigate(
    event: React.KeyboardEvent<HTMLButtonElement>,
    file: number,
    rank: number,
  ) {
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey)
      return;
    const key = event.key;
    if (
      key !== "ArrowLeft" &&
      key !== "ArrowRight" &&
      key !== "ArrowUp" &&
      key !== "ArrowDown"
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    const nextFile = Math.min(
      7,
      Math.max(
        0,
        file + (key === "ArrowLeft" ? -1 : key === "ArrowRight" ? 1 : 0),
      ),
    );
    const nextRank = Math.min(
      7,
      Math.max(
        0,
        rank + (key === "ArrowUp" ? -1 : key === "ArrowDown" ? 1 : 0),
      ),
    );
    grid.current
      ?.querySelector<HTMLButtonElement>(
        `[data-square="${pointSquare(nextFile, nextRank, black)}"]`,
      )
      ?.focus({ preventScroll: true });
  }

  return (
    <div className="board-grid" ref={grid}>
      {Array.from({ length: 64 }, (_, i) => {
        const file = i % 8,
          rank = Math.floor(i / 8);
        const square = pointSquare(file, rank, black);
        const className = [
          "tile",
          (file + rank) % 2 ? "dark" : "light",
          selected === square ? "selected" : "",
          legal.includes(square) ? "legal" : "",
        ].join(" ");
        const labels = coordinates && (
          <>
            {file === 0 && <span className="rank">{square[1]}</span>}
            {rank === 7 && <span className="file">{square[0]}</span>}
          </>
        );
        return interactive ? (
          <button
            key={square}
            type="button"
            className={className}
            data-square={square}
            aria-label={`Square ${square}`}
            tabIndex={square === focused ? 0 : -1}
            onFocus={() => setFocused(square)}
            onKeyDown={(event) => navigate(event, file, rank)}
            onClick={(event) => {
              if (event.detail === 0) onBoard?.(square, square, "move");
            }}
          >
            {labels}
          </button>
        ) : (
          <div key={square} className={className}>
            {labels}
          </div>
        );
      })}
    </div>
  );
});

const Marks = memo(function Marks({
  marks,
  black,
  kind,
  preview = false,
}: {
  marks: Mark[];
  black: boolean;
  kind: "fill" | "lines";
  preview?: boolean;
}) {
  return (
    <svg
      className={`marks marks-${kind}`}
      viewBox="0 0 8 8"
      aria-hidden="true"
      data-mark-preview={preview || undefined}
    >
      {marks
        .filter((mark) =>
          kind === "fill" ? mark.kind === "fill" : mark.kind !== "fill",
        )
        .map((mark) => {
          const [x, y] = squarePoint(mark.from, black);
          if (mark.kind === "fill" || mark.kind === "box") {
            const [toX, toY] = squarePoint(mark.to, black);
            const outline = mark.kind === "box";
            const inset = outline ? mark.width / 2 + 0.035 : 0;
            return (
              <rect
                data-mark={mark.kind}
                key={mark.id}
                x={Math.min(x, toX) + inset}
                y={Math.min(y, toY) + inset}
                width={Math.abs(x - toX) + 1 - 2 * inset}
                height={Math.abs(y - toY) + 1 - 2 * inset}
                rx={outline ? 0.07 : undefined}
                fill={outline ? "none" : mark.color}
                stroke={outline ? mark.color : undefined}
                strokeWidth={outline ? mark.width : undefined}
                opacity={mark.opacity}
              />
            );
          }
          if (mark.kind === "circle")
            return (
              <circle
                data-mark={mark.kind}
                key={mark.id}
                cx={x + 0.5}
                cy={y + 0.5}
                r=".42"
                fill="none"
                stroke={mark.color}
                strokeWidth={mark.width}
                opacity={mark.opacity}
              />
            );
          const [toX, toY] = squarePoint(mark.to, black);
          const length = Math.hypot(toX - x, toY - y) || 1;
          const ux = (toX - x) / length,
            uy = (toY - y) / length;
          const tx = toX + 0.5,
            ty = toY + 0.5,
            head = Math.max(0.23, mark.width * 2.2);
          const bx = tx - head * ux,
            by = ty - head * uy;
          return (
            <g data-mark={mark.kind} key={mark.id} opacity={mark.opacity}>
              <line
                x1={x + 0.5}
                y1={y + 0.5}
                x2={bx}
                y2={by}
                stroke={mark.color}
                strokeLinecap="round"
                strokeWidth={mark.width}
              />
              <polygon
                fill={mark.color}
                points={`${tx},${ty} ${bx - uy * head * 0.6},${by + ux * head * 0.6} ${bx + uy * head * 0.6},${by - ux * head * 0.6}`}
              />
            </g>
          );
        })}
    </svg>
  );
});
