import { annotation, type Annotation } from "./annotations";
import { buildGame, xy } from "./chess";
import type { Project, StoryboardShot } from "./project";
import { shotFromMove } from "./storyboard";

export const tipDurations = [5, 10, 30] as const;
export type TipDuration = (typeof tipDurations)[number];
export type TipCamera = NonNullable<StoryboardShot["tipCamera"]>;
export type TipLayout = NonNullable<Project["chessTips"]>;
export const fullTipBoard: TipCamera = { zoom: 1, focusX: 50, focusY: 50 };
export const tipZoomSeconds = 0.45;
export const tipLengths: Record<
  TipDuration,
  readonly [number, number, number]
> = { 5: [1, 2.5, 1.5], 10: [2, 5, 3], 30: [5, 17, 8] };
export const tipBounds = {
  board: { x: 164, y: 334, width: 752, height: 752 },
  title: { x: 164, y: 1104, width: 752, height: 86 },
  lower: { x: 164, y: 1209, width: 752, height: 423 },
} as const;

function clamp(value: number, low: number, high: number) {
  return Math.max(low, Math.min(high, value));
}

export function tipCaption(shot: StoryboardShot) {
  return (
    shot.annotations.find(
      (layer) => layer.kind === "caption" && layer.tipCaption,
    ) ??
    (shot.tipCamera &&
      shot.annotations.find(
        (layer) =>
          layer.kind === "caption" &&
          !layer.transcriptId &&
          layer.size === 56 &&
          layer.color === "#F6E6C8" &&
          layer.background === "#16191E" &&
          layer.start === 0 &&
          (layer.y === 0.115 || layer.y === 0.736),
      ))
  );
}

function placeTipCaption(
  layer: Annotation,
  lowerPanel: TipLayout["lowerPanel"],
) {
  layer.tipCaption = true;
  layer.y = lowerPanel === "facecam" ? 0.115 : 0.736;
  layer.layout.maxLines = lowerPanel === "facecam" ? 3 : 4;
}

export function setTipText(
  shot: StoryboardShot,
  text: string,
  lowerPanel: TipLayout["lowerPanel"],
) {
  const existing = tipCaption(shot);
  if (existing) {
    existing.tipCaption = true;
    existing.text = text;
    return;
  }
  if (!text || shot.annotations.length >= 2000) return;
  const layer = annotation("caption", 0);
  Object.assign(layer, {
    text,
    end: shot.duration,
    size: 56,
    color: "#F6E6C8",
    background: "#16191E",
    entrance: "none",
    exit: "none",
  });
  layer.layout.maxWidth = 0.65;
  layer.layout.weight = 700;
  placeTipCaption(layer, lowerPanel);
  shot.annotations.push(layer);
}

export function setTipLowerPanel(
  project: Project,
  lowerPanel: TipLayout["lowerPanel"],
) {
  if (!project.chessTips || project.chessTips.lowerPanel === lowerPanel) return;
  project.chessTips.lowerPanel = lowerPanel;
  for (const shot of project.storyboard.shots) {
    const layer = tipCaption(shot);
    if (layer) placeTipCaption(layer, lowerPanel);
  }
}

export function tipCrop(camera: TipCamera, previous?: TipCamera, progress = 1) {
  // Interpolate the crop edges just like a crop-and-pan during capture.
  const rect = ({ zoom, focusX, focusY }: TipCamera) => {
    const half = 4 / zoom;
    const range = 4 - half;
    return { x: (focusX / 50 - 1) * range, y: (1 - focusY / 50) * range, half };
  };
  const to = rect(camera);
  const from = previous ? rect(previous) : to;
  const u = clamp(progress, 0, 1);
  const easing = u * u * (3 - 2 * u);
  const x = from.x + (to.x - from.x) * easing;
  const y = from.y + (to.y - from.y) * easing;
  const half = from.half + (to.half - from.half) * easing;
  return { x, y, halfX: half, halfY: half };
}

function focusOn(
  squares: string[],
  orientation: Project["style"]["orientation"],
  zoom: 1 | 2 | 4,
): TipCamera {
  if (zoom === 1) return { ...fullTipBoard };
  const points = squares.map(xy);
  const sign = orientation === "white" ? 1 : -1;
  const range = 4 - 4 / zoom;
  const mean = (axis: 0 | 1) =>
    (points.reduce((sum, point) => sum + point[axis], 0) * sign) /
    points.length;
  return {
    zoom,
    focusX: clamp((mean(0) / range + 1) * 50, 0, 100),
    focusY: clamp((1 - mean(1) / range) * 50, 0, 100),
  };
}

export function createChessTip(
  project: Project,
  options: {
    moveId?: string;
    duration: TipDuration;
    layout: TipLayout;
    hook: string;
    explanation: string;
    takeaway: string;
  },
) {
  if (!tipDurations.includes(options.duration))
    throw Error("Choose a tip length.");
  const step = options.moveId
    ? buildGame(project).steps.find(({ move }) => move.id === options.moveId)
    : undefined;
  if (options.moveId && !step)
    throw Error("Choose a move from the current game.");
  const position = (side: "before" | "after") =>
    shotFromMove(project, step?.move.id ?? "@start", "position-hold", side);
  const setup = position("before");
  const demonstration = step
    ? shotFromMove(project, step.move.id)
    : position("before");
  const takeaway = position("after");
  const lengths = tipLengths[options.duration];
  const title =
    options.layout.title.trim() || `${options.duration}-SECOND CHESS TIPS`;
  const captions = [options.hook, options.explanation, options.takeaway];
  const shots = [setup, demonstration, takeaway];
  const wideMove =
    step &&
    (() => {
      const from = xy(step.from);
      const to = xy(step.to);
      return Math.max(Math.abs(from[0] - to[0]), Math.abs(from[1] - to[1])) > 3;
    })();
  const cameras = [
    fullTipBoard,
    step && !wideMove
      ? focusOn([step.from, step.to], project.style.orientation, 2)
      : fullTipBoard,
    step ? focusOn([step.to], project.style.orientation, 4) : fullTipBoard,
  ];
  for (const [i, shot] of shots.entries()) {
    shot.name = [
      "Hook",
      step ? "Demonstrate the move" : "Explain the position",
      "Takeaway",
    ][i];
    const sourceDuration = shot.duration;
    shot.duration = lengths[i];
    shot.tipCamera = { ...cameras[i] };
    if (shot.kind === "move-range") {
      // Keep the position visible while narrating. Use only enough active time
      // to show the authored move and its effects, then hold the result.
      shot.preHold = Math.min(tipZoomSeconds, shot.duration / 4);
      const active = Math.min(
        shot.duration - shot.preHold,
        Math.max(0.35, sourceDuration),
      );
      shot.postHold = shot.duration - shot.preHold - active;
    }
    setTipText(shot, captions[i].trim(), options.layout.lowerPanel);
  }
  return { shots, layout: { ...options.layout, title } };
}
