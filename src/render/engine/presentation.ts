import {
  fullTipBoard,
  tipBounds,
  tipCrop,
  tipZoomSeconds,
} from "../../core/chessTips";
import { boardPulseAt } from "../../core/boardPulse";
import { annotation } from "../../core/annotations";
import {
  compileStoryboard,
  resolveStoryboardFrame,
} from "../../core/storyboard";
import type { Project, Format, PlaybackMode } from "../../core/project";
import { buildGame, type Game } from "../../core/chess";
import { evaluateRenderFrame } from "./frame";
const emptyCache = new WeakMap<Project, Project>();
export function evaluatePresentationFrame(
  p: Project,
  time: number,
  w: number,
  h: number,
  format: Format = p.format,
  mode: PlaybackMode = "source",
  game?: Game,
) {
  if (mode === "source")
    return evaluateRenderFrame(p, time, w, h, format, game ?? buildGame(p));
  if (!Number.isFinite(time) || time < 0)
    throw RangeError("Invalid storyboard render time.");
  const resolved = resolveStoryboardFrame(p, time);
  if (!resolved || resolved.issue) {
    let empty = emptyCache.get(p);
    const text = resolved?.issue ?? "Add a shot to begin your story";
    if (!empty || empty.annotations[0]?.text !== text) {
      empty = {
        ...p,
        moves: [],
        lead: 0,
        tail: 3600,
        boardFX: { ...p.boardFX, intro: false },
        introTitle: { ...p.introTitle, enabled: false },
        annotations: [
          { ...annotation("caption", 0), text, end: 86400, fade: 0, y: 0.5 },
        ],
      };
      emptyCache.set(p, empty);
    }
    const c = evaluateRenderFrame(empty, time, w, h, format, {
      initial: [],
      steps: [],
      end: p.fen,
    });
    c.authoring = p;
    c.mode = mode;
    c.outputTime = time;
    c.annotationTime = time;
    c.titleCard = true;
    c.short = false;
    c.square = false;
    return c;
  }
  const r = resolved;
  const camera = r.shot.camera;
  const heldCamera =
    r.shot.kind === "move-range" && !(r.shot.fixedCamera && camera)
      ? undefined
      : camera
        ? {
            x: camera.mode === "full" ? 0 : camera.x,
            y: camera.mode === "full" ? 0 : camera.y,
            zoom: camera.mode === "full" ? 1 : camera.zoom,
            tilt: camera.tilt,
            rotation: camera.rotation,
          }
        : { ...r.initialCameras[format] };
  const c = evaluateRenderFrame(
    r.project,
    Math.max(0, r.evaluationTime),
    w,
    h,
    format,
    r.game,
    r.initialCameras[format],
    heldCamera,
  );
  c.authoring = p;
  c.mode = mode;
  c.outputTime = r.outputTime;
  c.annotationTime = r.localTime;
  c.shot = {
    id: r.shot.id,
    index: r.index,
    localTime: r.localTime,
    sourceTime: r.sourceTime,
    ...(r.shot.kind === "opening" ? { opening: true } : {}),
  };
  c.titleCard = r.shot.kind === "title-card";
  if (r.shot.kind === "position-hold" && !camera) {
    // Framing mode is independent of the legal piece list. A static hold has no
    // projected moves, but must retain the source's game/cropped viewport.
    const source = evaluateRenderFrame(
      r.sourceProject,
      r.sourceTime,
      w,
      h,
      format,
      r.sourceGame,
      undefined,
      heldCamera,
    );
    c.gameFraming = source.gameFraming;
    c.short = source.short;
    c.square = source.square;
    c.crop = source.crop;
    c.viewH = source.viewH;
    c.viewY = source.viewY;
  }
  if (c.titleCard) {
    c.short = false;
    c.square = false;
    c.gameFraming = false;
    c.crop = null;
    c.viewH = h;
    c.viewY = 0;
  }
  if (p.chessTips && format === "vertical" && !c.titleCard && !c.shot.opening) {
    const { x, y, width, height } = tipBounds.board;
    const previous = compileStoryboard(p).shots[r.index - 1]?.shot;
    c.tip = p.chessTips;
    c.viewX = Math.round((w * x) / 1080);
    c.viewW = Math.max(1, Math.round((w * width) / 1080));
    c.viewH = Math.max(1, Math.round((h * height) / 1920));
    c.viewY = h - Math.round((h * y) / 1920) - c.viewH;
    const duration = Math.min(r.shot.duration, tipZoomSeconds);
    c.crop = {
      ...tipCrop(
        r.shot.tipCamera ?? fullTipBoard,
        previous?.kind === "position-hold" || previous?.kind === "move-range"
          ? (previous.tipCamera ?? fullTipBoard)
          : undefined,
        r.localTime / duration,
      ),
      viewH: c.viewH,
      viewY: c.viewY,
    };
    c.e.camera.tilt = 0;
    c.e.camera.rotation = 0;
    c.short = false;
    c.square = false;
    c.boardLevel = 0;
  }
  // Source animation clock and soundtrack marker clock are deliberately distinct.
  c.e.pulse = boardPulseAt(p, r.outputTime, "storyboard", true);
  return c;
}
