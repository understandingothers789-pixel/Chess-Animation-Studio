import { firstMatchingIndex } from "./sorted";
import { activeBeats, beatStrength, type Beat } from "./beatMarkers";
import { resolveMoveBeatPins } from "./beatPins";
import { afterEffectOrigin, moveHold, moveLead, segments } from "./timeline";
import { type Effect, type Project } from "./project";
export { analyze } from "./musicAnalysis";
export function musicAt(p: Project, time: number) {
  return p.music.trimStart + time - p.music.offset;
}
export function automationPoints(p: Project) {
  // Last edit at a duplicate timestamp wins, identically in preview and FFmpeg.
  return [
    ...new Map(p.music.volumePoints.map((v) => [v.time, v])).values(),
  ].sort((a, b) => a.time - b.time);
}
export function musicVolumeAt(
  p: Project,
  time: number,
  points = automationPoints(p),
) {
  if (!points.length) return p.music.volume;
  const index = firstMatchingIndex(points, (point) => time <= point.time);
  if (index === 0) return points[0].value;
  if (index === points.length) return points[index - 1].value;
  const a = points[index - 1],
    b = points[index];
  return a.value + ((b.value - a.value) * (time - a.time)) / (b.time - a.time);
}
/** Effective source endpoint when a continuous soundtrack is capped by output. */
export function musicEnd(
  p: Project,
  sourceLength: number,
  outputDuration: number,
) {
  return Math.min(
    p.music.trimEnd || sourceLength,
    sourceLength,
    p.music.trimStart + outputDuration - p.music.offset,
  );
}
export function gainAt(p: Project, time: number, length: number) {
  const local = time - p.music.offset,
    end = p.music.trimEnd || length,
    remain = end - musicAt(p, time);
  if (p.music.muted || local < 0 || remain <= 0) return 0;
  return (
    musicVolumeAt(p, time) *
    Math.min(
      1,
      p.music.fadeIn ? local / p.music.fadeIn : 1,
      p.music.fadeOut ? remain / p.music.fadeOut : 1,
    )
  );
}
export function syncMarkers(p: Project) {
  return {
    ...p,
    beats: p.beats.map((b) =>
      b.sourceTime === undefined
        ? b
        : {
            ...b,
            time: Math.max(
              0,
              b.sourceTime - p.music.trimStart + p.music.offset,
            ),
          },
    ),
  };
}
export type SyncMode = "all" | "alternate" | "fourth" | "accents" | "strong";

type AlignmentStep = {
  effect: Effect;
  time: number;
  status: "matched" | "locked" | "unmatched" | "pin conflict";
  beat?: Beat;
};

type Arrangement = {
  end: number;
  cost: number;
  conflicts: number;
  step?: AlignmentStep;
  previous?: Arrangement;
};

export function align(
  p: Project,
  mode: SyncMode = "all",
  min = 0.5,
  max = 5,
  flexibility = Infinity,
) {
  const active = activeBeats(syncMarkers(p)).sort((a, b) => a.time - b.time);
  const byId = new Map(active.map((beat) => [beat.id, beat]));
  const times = new Map(active.map((beat) => [beat.id, beat.time]));
  const reserved = new Set(
    p.moves.flatMap(({ effect }) =>
      effect.landingBeat ? [effect.landingBeat] : [],
    ),
  );
  const candidates = active.filter(
    (beat, i) =>
      !reserved.has(beat.id) &&
      (mode !== "accents" || beat.accent) &&
      (mode !== "alternate" || i % 2 === 0) &&
      (mode !== "fourth" || i % 4 === 0),
  );
  const original = segments(p);
  let beam: Arrangement[] = [{ end: p.lead, cost: 0, conflicts: 0 }];

  // Keeping several partial arrangements lets a later hit influence an earlier move.
  for (const [i, { effect }] of p.moves.entries()) {
    const paths: Arrangement[] = [];
    for (const state of beam) {
      const depart = state.end + moveLead(effect);
      const target = depart + effect.duration * effect.landing;
      const append = (beat?: Beat, hitCost = 0) => {
        const resolved = resolveMoveBeatPins(
          beat ? { ...effect, landingBeat: beat.id } : effect,
          depart,
          times,
        );
        const time = depart + resolved.duration * resolved.landing;
        const end = depart + resolved.duration + moveHold(resolved);
        const misses = (id: string | null | undefined, at: number) =>
          !!id &&
          (times.get(id) === undefined || Math.abs(times.get(id)! - at) > 1e-6);
        const landingMiss = misses(resolved.landingBeat, time);
        const conflict =
          landingMiss ||
          misses(
            resolved.capture.beat,
            depart + resolved.duration * resolved.capture.impact,
          ) ||
          misses(
            resolved.after.beat,
            afterEffectOrigin(resolved, {
              land: time,
              finish: depart + resolved.duration,
            }) + resolved.after.delay,
          );
        const status = conflict
          ? "pin conflict"
          : resolved.locked
            ? "locked"
            : resolved.landingBeat
              ? "matched"
              : "unmatched";
        paths.push({
          end,
          cost: state.cost + hitCost + Math.abs(end - original[i].end) * 0.06,
          conflicts: state.conflicts + Number(conflict),
          previous: state,
          step: {
            effect: resolved,
            time,
            status,
            beat: byId.get(resolved.landingBeat ?? ""),
          },
        });
      };
      if (effect.locked || effect.landingBeat) {
        append();
        continue;
      }

      append(undefined, 0.85);
      const lower =
        depart +
        Math.max(min, effect.duration * (1 - flexibility)) * effect.landing;
      const upper =
        depart +
        Math.min(max, effect.duration * (1 + flexibility)) * effect.landing;
      const first = firstMatchingIndex(
        candidates,
        (beat) => beat.time >= lower,
      );
      for (
        let j = first;
        j < candidates.length && candidates[j].time <= upper;
        j++
      ) {
        const beat = candidates[j];
        const cost =
          Math.abs(beat.time - target) -
          (mode === "strong" ? beatStrength(beat) * 0.46 : 0);
        append(beat, cost);
      }
    }
    paths.sort((a, b) => a.conflicts - b.conflicts || a.cost - b.cost);
    const endings = new Set<number>();
    beam = [];
    for (const path of paths) {
      const millisecond = Math.round(path.end * 1000);
      if (endings.has(millisecond)) continue;
      endings.add(millisecond);
      beam.push(path);
      if (beam.length === 10) break;
    }
  }

  const steps: AlignmentStep[] = [];
  for (
    let path: Arrangement | undefined = beam[0];
    path?.step;
    path = path.previous
  )
    steps.push(path.step);
  steps.reverse();
  const project = structuredClone(syncMarkers(p));
  const rows = steps.map(({ effect, time, status, beat }, i) => {
    const move = project.moves[i];
    if (
      move.autoPreset &&
      JSON.stringify(effect) !== JSON.stringify(move.effect)
    )
      delete move.autoPreset;
    move.effect = structuredClone(effect);
    return {
      id: move.id,
      san: move.san,
      status,
      time,
      before: original[i].land,
      beat,
    };
  });
  const aligned = steps.filter((step) => step.status === "matched").length;
  return { project, aligned, skipped: rows.length - aligned, rows };
}
export function landingDuration(
  effect: Project["moves"][number]["effect"],
  departure: number,
  beatTime: number,
) {
  const requested = (beatTime - departure) / effect.landing;
  return requested >= 0.2 && requested <= 30 ? requested : null;
}
