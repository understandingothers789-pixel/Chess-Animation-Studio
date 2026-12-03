import { animationPreset } from "./animationPresets";
import { beatEventTime } from "./beatPins";
import { outputBeats } from "./beatMarkers";
import {
  annotation,
  annotationOpacity,
  remapLyric,
  type Annotation,
} from "./annotations";
import { buildGame, viewLine, type Game } from "./chess";
import {
  compileTimeline,
  evaluate,
  type Frame,
  type CompiledTimeline,
} from "./timeline";
import {
  musicDucking,
  transition,
  camera,
  uid,
  type Project,
  type StoryboardShot,
  type PlaybackMode,
  type Format,
} from "./project";
import { pasteSettings } from "./editing";
export type CompiledShot = {
  shot: StoryboardShot;
  index: number;
  start: number;
  end: number;
  sourceStart: number;
  sourceEnd: number;
  sourceLine: number;
  sourceTimeline: CompiledTimeline;
  sourceProject: Project;
  sourceGame: Game;
  startIndex: number;
  endIndex: number;
  issue: string | null;
  pinIssue?: string;
  project: Project;
  game: Game;
  initialCameras: Record<Format, Frame["camera"]>;
};
export type CompiledStoryboard = {
  shots: CompiledShot[];
  duration: number;
  issues: { id: string; message: string }[];
  source: CompiledTimeline;
  game: Game;
};
/** Fit one source cue to an output hit without moving either shot boundary. */
export function fitShotBeat(
  shot: Pick<StoryboardShot, "duration" | "preHold" | "postHold">,
  fraction: number,
  local: number,
) {
  if (fraction <= 0 || fraction >= 1 || local <= 0 || local >= shot.duration)
    return null;
  const expected =
    shot.preHold + fraction * (shot.duration - shot.preHold - shot.postHold);
  let { preHold, postHold } = shot;
  if (local > expected) preHold += (local - expected) / (1 - fraction);
  else postHold += (expected - local) / fraction;
  return preHold <= 120 &&
    postHold <= 120 &&
    preHold + postHold < shot.duration - 0.01
    ? { preHold, postHold, expected }
    : null;
}

const cache = new WeakMap<Project, CompiledStoryboard>();
/** Draft operations that compile before mutating must invalidate that draft. */
export function invalidateStoryboard(p: Project) {
  cache.delete(p);
}
const sourceContexts = new Map<
  string,
  {
    game: Game;
    timeline: CompiledTimeline;
    cameras: Map<string, Record<Format, Frame["camera"]>>;
  }
>();
function sourceContext(p: Project) {
  const key = JSON.stringify({
    fen: p.fen,
    moves: p.moves,
    lead: p.lead,
    tail: p.tail,
    shorts: p.shorts.enabled,
    pulse: p.pulse,
    beats: p.beats,
    layouts: p.layouts,
    style: p.style,
    boardFX: p.boardFX,
    squareIntro: p.squareIntro,
  });
  let value = sourceContexts.get(key);
  if (!value) {
    value = {
      game: buildGame(p),
      timeline: compileTimeline(p),
      cameras: new Map(),
    };
    sourceContexts.set(key, value);
    while (sourceContexts.size > 4)
      sourceContexts.delete(sourceContexts.keys().next().value!);
  }
  return value;
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Compile immutable project snapshots, matching the source timeline cache contract. */
export function compileStoryboard(p: Project): CompiledStoryboard {
  const cached = cache.get(p);
  if (cached) return cached;
  const active = sourceContext(p);
  const lines = new Map<
    number,
    { project: Project; indices: Map<string, number>; context?: typeof active }
  >();
  const readLine = (line: number) => {
    let data = lines.get(line);
    if (!data) {
      const project = viewLine(p, line);
      data = {
        project,
        indices: new Map(project.moves.map((m, i) => [m.id, i])),
      };
      lines.set(line, data);
    }
    return data;
  };
  let at = 0;
  const beats = outputBeats(p);
  const shots = p.storyboard.shots.map((authored, index): CompiledShot => {
    let shot = authored;
    const start = at;
    at = Math.round((at + shot.duration) * 1e9) / 1e9;
    const from = shot.source?.startMoveId ?? "";
    const to = shot.source?.endMoveId ?? "";
    const preferred = shot.source?.line;
    let line =
      preferred !== undefined && p.lines[preferred] ? preferred : p.line;
    const matches = (index: number) => {
      const { indices } = readLine(index);
      return indices.has(from) && indices.has(to);
    };
    if (from && from !== "@start" && !matches(line))
      line = matches(p.line)
        ? p.line
        : p.lines.findIndex((_, candidate) => matches(candidate));
    if (line < 0) line = p.line;
    const branch = readLine(line);
    const context = (branch.context ??=
      line === p.line ? active : sourceContext(branch.project));
    const { game, timeline } = context;
    const i = branch.indices.get(from) ?? -1;
    const j = branch.indices.get(to) ?? -1;
    const starting =
      shot.kind === "position-hold" &&
      shot.source?.startMoveId === "@start" &&
      shot.source?.endMoveId === "@start";
    const opening = shot.kind === "opening";
    let issue: string | null = null;
    if (shot.kind !== "title-card" && !opening && !starting && (i < 0 || j < 0))
      issue = "Source move is missing. Relink or remove this shot.";
    else if (shot.kind === "move-range" && j < i)
      issue = "The source end must follow its start.";
    const a = timeline.segments[i]?.start ?? 0,
      b = timeline.segments[j]?.end ?? 0;
    if (
      !issue &&
      shot.kind === "move-range" &&
      b - a - shot.trimStart - shot.trimEnd < 0.01
    )
      issue = "Trims remove the entire source range.";
    let pinIssue: string | undefined;
    if (shot.beatPin && !issue && shot.kind === "move-range") {
      const pin = shot.beatPin;
      const beat = beats.find((item) => item.enabled && item.id === pin.beatId);
      const targetIndex = branch.indices.get(pin.moveId) ?? -1;
      const segment = timeline.segments[targetIndex];
      const effect = branch.project.moves[targetIndex]?.effect;
      const eventTime =
        segment &&
        effect &&
        targetIndex >= i &&
        targetIndex <= j &&
        (pin.event !== "capture" || game.steps[targetIndex]?.capturedId) &&
        beatEventTime(branch.project, effect, segment.depart, pin.event);
      const trimStart = a + shot.trimStart;
      const trimEnd = b - shot.trimEnd;
      if (
        !beat ||
        beat.time <= start ||
        beat.time >= at ||
        typeof eventTime !== "number" ||
        eventTime <= trimStart ||
        eventTime >= trimEnd
      ) {
        pinIssue =
          "The pinned beat or event is outside this shot. Check its trim, timing, and soundtrack.";
      } else {
        const fraction = (eventTime - trimStart) / (trimEnd - trimStart);
        const local = beat.time - start;
        const fit = fitShotBeat(shot, fraction, local);
        const expected =
          shot.preHold +
          fraction * (shot.duration - shot.preHold - shot.postHold);
        if (effect!.locked && Math.abs(expected - local) > 0.001)
          pinIssue =
            "The move’s timing is locked. Unlock it or choose another hit.";
        else if (!fit)
          pinIssue =
            "This hit needs more room in the shot. Adjust its holds or choose another hit.";
        else shot = { ...shot, preHold: fit.preHold, postHold: fit.postHold };
      }
    }
    let projection: Project = {
      ...p,
      boardFX: { ...p.boardFX, intro: opening && p.boardFX.intro },
      introTitle: { ...p.introTitle, enabled: opening && p.introTitle.enabled },
      annotations: shot.annotations,
      evalBar: shot.kind === "title-card" ? false : p.evalBar,
    };
    let shotGame = game;
    const cameraKey = `${i}:${shot.kind === "position-hold" ? shot.source?.position : "before"}`;
    let initialCameras = context.cameras.get(cameraKey);
    if (!initialCameras) {
      initialCameras = Object.fromEntries(
        (Object.keys(p.layouts) as Format[]).map((f) => [
          f,
          evaluate(
            branch.project,
            shot.kind === "position-hold" && shot.source?.position === "after"
              ? (timeline.segments[i]?.finish ?? 0)
              : a,
            game,
            f,
            timeline,
          ).camera,
        ]),
      ) as Record<Format, Frame["camera"]>;
      context.cameras.set(cameraKey, initialCameras);
    }
    if (shot.kind === "move-range") {
      const moves = branch.project.moves
        .slice(Math.max(0, i), j + 1)
        .map((m) => {
          let e =
            shot.preset === "inherit"
              ? m.effect
              : pasteSettings(m.effect, {
                  kind: "movement",
                  source: animationPreset(shot.preset),
                  format: p.format,
                });
          if (
            !pinIssue &&
            shot.beatPin?.event === "zoom" &&
            shot.beatPin.moveId === m.id
          )
            e = {
              ...e,
              jam: {
                ...e.jam,
                beat: shot.beatPin.beatId,
                clock: "auto",
                rhythm: e.jam.rhythm === "alternate" ? "punch" : e.jam.rhythm,
              },
            };
          if (shot.camera) {
            e = { ...e, cameras: { ...e.cameras } };
            for (const f of Object.keys(p.layouts) as Format[])
              e.cameras[f] = { ...shot.camera };
          }
          return { ...m, effect: e };
        });
      projection = {
        ...projection,
        fen: game.steps[i]?.fen ?? p.fen,
        moves,
        lead: 0,
        tail: 0,
      };
      shotGame = {
        initial: game.steps[i]?.before ?? game.initial,
        end: game.steps[j + 1]?.fen ?? game.end,
        steps: game.steps
          .slice(Math.max(0, i), j + 1)
          .map((step, k) => ({ ...step, move: moves[k] })),
      };
      const rate =
        (b - a - shot.trimStart - shot.trimEnd) /
        (shot.duration - shot.preHold - shot.postHold);
      projection.beats = beats
        .filter((beat) => beat.time >= start && beat.time < at)
        .map((beat) => ({
          ...beat,
          time: shot.trimStart + (beat.time - start - shot.preHold) * rate,
        }));
      const mapAnnotationTime = (time: number) =>
        shot.preHold + (time - a - shot.trimStart) / rate;
      if (shot.inheritAnnotations && !issue)
        projection.annotations = [
          ...p.annotations
            .filter(
              (ann) =>
                !ann.transcriptId ||
                !p.transcripts?.some(
                  (t) =>
                    t.mode === "storyboard" &&
                    shot.annotations.some(
                      (local) => local.transcriptId === t.id,
                    ),
                ),
            )
            .filter(
              (ann) =>
                !shot.annotations.some(
                  (local) => local.sourceAnnotationId === ann.id,
                ),
            )
            .filter(
              (ann) =>
                ann.end > a + shot.trimStart && ann.start < b - shot.trimEnd,
            )
            .map((ann) => ({
              ...ann,
              id: `source-${ann.id}`,
              start: Math.max(
                shot.preHold,
                shot.preHold + (ann.start - a - shot.trimStart) / rate,
              ),
              end: Math.min(
                shot.duration - shot.postHold,
                shot.preHold + (ann.end - a - shot.trimStart) / rate,
              ),
              lyric: remapLyric(
                ann,
                Math.max(shot.preHold, mapAnnotationTime(ann.start)),
                mapAnnotationTime,
              ),
              fade: Math.min(5, ann.fade / rate),
            })),
          ...shot.annotations,
        ];
    } else {
      const after = shot.source?.position === "after",
        step = game.steps[i];
      const fen = step
        ? after
          ? (game.steps[i + 1]?.fen ?? game.end)
          : step.fen
        : p.fen;
      projection = {
        ...projection,
        fen,
        moves: [],
        lead: opening ? shot.duration : 0,
        tail: opening ? 0 : shot.duration,
      };
      shotGame = {
        initial: step ? (after ? step.after : step.before) : game.initial,
        steps: [],
        end: fen,
      };
      if (shot.kind === "position-hold" && shot.inheritAnnotations && !issue) {
        const sourceTime = after ? (timeline.segments[i]?.finish ?? 0) : a;
        projection.annotations = [
          ...p.annotations
            .filter(
              (ann) =>
                !ann.transcriptId ||
                !p.transcripts?.some(
                  (t) =>
                    t.mode === "storyboard" &&
                    shot.annotations.some(
                      (local) => local.transcriptId === t.id,
                    ),
                ),
            )
            .filter(
              (ann) =>
                !shot.annotations.some(
                  (local) => local.sourceAnnotationId === ann.id,
                ),
            )
            .filter((ann) => annotationOpacity(ann, sourceTime) > 0)
            .map((ann) => ({
              ...ann,
              id: `source-${ann.id}`,
              start: 0,
              lyric: undefined,
              end: shot.duration,
              fade: 0,
              entrance: "none" as const,
              exit: "none" as const,
              opacity: annotationOpacity(ann, sourceTime),
            })),
          ...shot.annotations,
        ];
      }
    }
    return {
      shot,
      index,
      start,
      end: at,
      sourceStart: a + shot.trimStart,
      sourceEnd: opening ? shot.duration : b - shot.trimEnd,
      sourceLine: line,
      sourceTimeline: timeline,
      sourceProject: branch.project,
      sourceGame: game,
      startIndex: i,
      endIndex: j,
      issue,
      pinIssue,
      project: projection,
      game: shotGame,
      initialCameras,
    };
  });
  const result = {
    shots,
    duration: at,
    issues: shots
      .filter((s) => s.issue)
      .map((s) => ({ id: s.shot.id, message: s.issue! })),
    source: active.timeline,
    game: active.game,
  };
  cache.set(p, result);
  return result;
}
export function storyboardDuration(p: Project) {
  return compileStoryboard(p).duration;
}
export function presentationDuration(
  p: Project,
  mode: PlaybackMode = "source",
) {
  return mode === "storyboard"
    ? storyboardDuration(p)
    : compileTimeline(p).duration;
}
export function resolveStoryboardFrame(p: Project, outputTime: number) {
  if (!Number.isFinite(outputTime))
    throw RangeError("Storyboard time must be finite.");
  const compiled = compileStoryboard(p);
  if (!compiled.shots.length) return null;
  const t = clamp(outputTime, 0, compiled.duration),
    entry = compiled.shots.find((s) => t < s.end) ?? compiled.shots.at(-1)!;
  const localTime = clamp(t - entry.start, 0, entry.shot.duration),
    s = entry.shot;
  const active = s.duration - s.preHold - s.postHold;
  const ratio =
    s.kind === "move-range" ? clamp((localTime - s.preHold) / active, 0, 1) : 0;
  const progress = (entry.sourceEnd - entry.sourceStart) * ratio;
  const sourceTime =
    s.kind === "move-range"
      ? entry.sourceStart + progress
      : s.kind === "opening"
        ? localTime
        : s.source?.position === "after"
          ? (entry.sourceTimeline.segments[entry.startIndex]?.finish ?? 0)
          : (entry.sourceTimeline.segments[entry.startIndex]?.start ?? 0);
  return {
    ...entry,
    outputTime: t,
    localTime,
    sourceTime,
    evaluationTime:
      s.kind !== "move-range"
        ? localTime
        : ratio === 0
          ? s.trimStart
          : sourceTime -
            (entry.sourceTimeline.segments[entry.startIndex]?.start ?? 0),
    held:
      s.kind !== "move-range" ||
      localTime < s.preHold ||
      localTime >= s.duration - s.postHold,
    rate:
      s.kind === "move-range"
        ? (entry.sourceEnd - entry.sourceStart) / active
        : 0,
  };
}
/** Return all occurrences, since one source moment may appear repeatedly in a reel. */
export function sourceToStoryboard(
  p: Project,
  sourceTime: number,
  line = p.line,
) {
  const c = compileStoryboard(p);
  return c.shots.flatMap<{ id: string; time: number; end?: number }>((e) => {
    if (
      e.issue ||
      e.shot.kind === "title-card" ||
      (e.shot.kind !== "opening" && e.sourceLine !== line)
    )
      return [];
    if (e.shot.kind === "opening")
      return sourceTime >= 0 && sourceTime < e.shot.duration
        ? [{ id: e.shot.id, time: e.start + sourceTime }]
        : [];
    if (e.shot.kind === "position-hold") {
      const held =
        e.shot.source?.position === "after"
          ? (e.sourceTimeline.segments[e.startIndex]?.finish ?? 0)
          : (e.sourceTimeline.segments[e.startIndex]?.start ?? 0);
      return Math.abs(sourceTime - held) < 1e-9
        ? [{ id: e.shot.id, time: e.start, end: e.end }]
        : [];
    }
    if (sourceTime < e.sourceStart || sourceTime >= e.sourceEnd) return [];
    return [
      {
        id: e.shot.id,
        time:
          e.start +
          e.shot.preHold +
          ((sourceTime - e.sourceStart) / (e.sourceEnd - e.sourceStart)) *
            (e.shot.duration - e.shot.preHold - e.shot.postHold),
        end: undefined,
      },
    ];
  });
}
export function shotFromMove(
  p: Project,
  id: string,
  kind: StoryboardShot["kind"] = "move-range",
  position: "before" | "after" = "after",
): StoryboardShot {
  if (id === "@start" && kind === "position-hold")
    return {
      ...titleShot(p, "Starting position", 3),
      kind,
      source: {
        startMoveId: "@start",
        endMoveId: "@start",
        position: "before",
        line: p.line,
      },
      annotations: [],
    };
  const i = p.moves.findIndex((m) => m.id === id);
  if (i < 0) throw Error("Choose a source move.");
  const seg = compileTimeline(p).segments[i];
  return {
    id: uid(),
    name:
      kind === "position-hold"
        ? `Position ${position} ${p.moves[i].san}`
        : p.moves[i].san,
    kind,
    source: { startMoveId: id, endMoveId: id, position, line: p.line },
    duration: kind === "move-range" ? Math.max(0.1, seg.end - seg.start) : 3,
    preHold: 0,
    postHold: 0,
    trimStart: 0,
    trimEnd: 0,
    preset: "inherit",
    camera: null,
    inheritAnnotations: false,
    musicDucking: musicDucking(),
    transition: transition(),
    annotations: [],
  };
}
export function openingShot(p: Project): StoryboardShot {
  return {
    ...titleShot(p, "Opening", Math.max(0.2, p.lead)),
    kind: "opening",
    camera: null,
    annotations: [],
  };
}
export function shotCaption(
  p: Project,
  text: string,
  duration: number,
): Annotation {
  return {
    ...annotation("caption", 0),
    text,
    end: duration,
    size:
      p.format === "vertical" || p.format === "square-in-vertical" ? 82 : 54,
    y: p.format === "vertical" ? 0.15 : 0.1,
    entrance: "fade",
    fade: 0.2,
  };
}
export function titleShot(
  p: Project,
  title = "Your chess story",
  duration = 2.5,
): StoryboardShot {
  return {
    id: uid(),
    name: title,
    kind: "title-card",
    source: null,
    duration,
    preHold: 0,
    postHold: 0,
    trimStart: 0,
    trimEnd: 0,
    preset: "inherit",
    camera: { ...camera(), mode: "full" },
    inheritAnnotations: false,
    musicDucking: musicDucking(),
    transition: transition(),
    annotations: [
      {
        ...shotCaption(p, title, duration),
        kind: "text",
        y: 0.45,
        size: p.format === "vertical" ? 110 : 78,
      },
    ],
  };
}
export function resizeShot(shot: StoryboardShot, duration: number) {
  const next = clamp(duration, 0.1, 600);
  shot.duration = next;
  shot.transition.duration = Math.min(shot.transition.duration, next);
  if (shot.preHold + shot.postHold >= next - 0.01) {
    const scale = (next - 0.02) / Math.max(0.001, shot.preHold + shot.postHold);
    shot.preHold *= scale;
    shot.postHold *= scale;
  }
  shot.annotations = shot.annotations.map((a) => ({
    ...a,
    start: Math.min(a.start, Math.max(0, next - 0.05)),
    end: Math.max(0.05, Math.min(a.end, next)),
  }));
}
export function duplicateShot(shot: StoryboardShot): StoryboardShot {
  return {
    ...structuredClone(shot),
    id: uid(),
    name: shot.name.slice(0, 115) + " copy",
    annotations: shot.annotations.map((a) => ({
      ...structuredClone(a),
      id: uid(),
    })),
  };
}
/** Replay a move range at a fraction of the selected shot's speed. */
export function replayShot(
  p: Project,
  entry: CompiledShot,
  rate: number,
): StoryboardShot | null {
  const original = entry.shot;
  if (
    entry.issue ||
    original.kind !== "move-range" ||
    !original.source ||
    !Number.isFinite(rate) ||
    rate <= 0
  )
    return null;
  const { preHold, postHold } = original;
  const active = original.duration - preHold - postHold;
  const slowed = active / rate;
  const duration = preHold + slowed + postHold;
  if (active <= 0.01 || slowed <= 0.01 || duration < 0.1 || duration > 600)
    return null;

  const replay = duplicateShot(original);
  replay.name = `Replay · ${original.name}`.slice(0, 120);
  replay.duration = duration;
  replay.source!.line = entry.sourceLine;
  delete replay.beatPin;
  replay.transition = transition();
  const remap = (time: number) =>
    time <= preHold
      ? time
      : time >= original.duration - postHold
        ? time + duration - original.duration
        : preHold + (time - preHold) / rate;
  replay.annotations = replay.annotations
    .filter((layer) => layer.start < original.duration)
    .map((layer) => ({
      ...layer,
      start: remap(layer.start),
      lyric: remapLyric(layer, remap(layer.start), remap),
      end: remap(Math.min(layer.end, original.duration)),
      fade: Math.min(
        5,
        remap(Math.min(layer.start + layer.fade, original.duration)) -
          remap(layer.start),
      ),
    }));
  if (
    !replay.annotations.some(
      (layer) =>
        !layer.hidden &&
        (layer.kind === "text" || layer.kind === "caption") &&
        layer.start < 1.25,
    )
  )
    replay.annotations.push(
      shotCaption(p, `Replay · ${rate}× speed`, Math.min(1.25, duration)),
    );
  return replay;
}

export function reorderShot(
  shots: StoryboardShot[],
  id: string,
  beforeId: string | null,
) {
  const from = shots.findIndex((s) => s.id === id);
  if (from < 0 || beforeId === id) return;
  const [shot] = shots.splice(from, 1);
  const to = beforeId ? shots.findIndex((s) => s.id === beforeId) : -1;
  shots.splice(to < 0 ? shots.length : to, 0, shot);
}
export function validateStoryboardExport(p: Project) {
  const c = compileStoryboard(p);
  if (!c.shots.length) throw Error("Add storyboard shots before exporting.");
  if (c.issues.length) throw Error(c.issues[0].message);
  if (c.duration > 3600)
    throw Error("Storyboard export is limited to one hour.");
  return c;
}

/** Turn the already time-mapped inherited text into a local override. Deleting
 * the override reveals the source again; source authoring data never changes. */
export function localizeInheritedText(
  p: Project,
  shotId: string,
  inheritedId: string,
) {
  const entry = compileStoryboard(p).shots.find((e) => e.shot.id === shotId);
  const a = entry?.project.annotations.find((a) => a.id === inheritedId);
  if (
    !entry ||
    !a ||
    !inheritedId.startsWith("source-") ||
    (a.kind !== "text" && a.kind !== "caption") ||
    entry.shot.annotations.length >= 50
  )
    return null;
  const copy = structuredClone(a);
  copy.id = crypto.randomUUID();
  copy.sourceAnnotationId = inheritedId.slice(7);
  copy.canvasLocked = false;
  entry.shot.annotations.push(copy);
  cache.delete(p);
  return copy.id;
}
