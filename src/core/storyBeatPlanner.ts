import {
  activeBeats,
  beatStrength,
  outputBeats,
  type Beat,
} from "./beatMarkers";
import { beatEventTime, type PinEvent } from "./beatPins";
import type { Project, StoryboardShot } from "./project";
import {
  compileStoryboard,
  fitShotBeat,
  type CompiledShot,
} from "./storyboard";

export type StoryBeatSuggestion = {
  shotId: string;
  moveId: string;
  event: PinEvent;
  original: number;
  beat: Beat;
};
export type StoryBeatRow = {
  entry: CompiledShot;
  suggestion?: StoryBeatSuggestion;
  status: string;
};

function cues(entry: CompiledShot, event: PinEvent) {
  return entry.sourceGame.steps
    .slice(entry.startIndex, entry.endIndex + 1)
    .flatMap((step, i) => {
      const effect = step.move.effect;
      const segment = entry.sourceTimeline.segments[entry.startIndex + i];
      if (event === "capture" && !step.capturedId) return [];
      const at = beatEventTime(
        entry.sourceProject,
        effect,
        segment.depart,
        event,
      );
      if (at === undefined || at <= entry.sourceStart || at >= entry.sourceEnd)
        return [];
      return [
        {
          moveId: step.move.id,
          fraction:
            (at - entry.sourceStart) / (entry.sourceEnd - entry.sourceStart),
        },
      ];
    });
}

export function planStoryBeats(
  p: Project,
  priorityShot: string,
  priorityEvent: PinEvent,
  maxShift: number,
  includeDetected = !p.storyboard.beats.length,
): StoryBeatRow[] {
  const output = outputBeats(p);
  const existing = new Set(output.map((beat) => beat.id));
  const beats = [
    ...output,
    ...(includeDetected
      ? activeBeats(p)
          .filter((beat) => !existing.has(beat.id))
          .slice(0, Math.max(0, 10000 - output.length))
      : []),
  ].filter((beat) => beat.enabled);
  return compileStoryboard(p).shots.flatMap((entry): StoryBeatRow[] => {
    const { shot, start, end } = entry;
    if (shot.kind !== "move-range") return [];
    if (entry.issue) return [{ entry, status: entry.issue }];
    if (shot.beatPin)
      return [{ entry, status: entry.pinIssue ?? "Existing pin" }];
    if (
      entry.sourceProject.moves
        .slice(entry.startIndex, entry.endIndex + 1)
        .some(({ effect }) => effect.locked)
    )
      return [{ entry, status: "Timing locked" }];
    const priority = shot.id === priorityShot;
    const event = priority ? priorityEvent : "landing";
    const events = cues(entry, event);
    if (!events.length)
      return [{ entry, status: "Cue outside playable range" }];
    let best: StoryBeatSuggestion | undefined;
    let bestScore = -Infinity;
    for (const beat of beats) {
      if (beat.time <= start || beat.time >= end) continue;
      for (const cue of events) {
        const fit = fitShotBeat(shot, cue.fraction, beat.time - start);
        if (!fit) continue;
        const original = start + fit.expected;
        const shift = Math.abs(beat.time - original);
        if (shift > maxShift + 1e-8) continue;
        const score =
          beatStrength(beat) * (priority ? 2 : 1) -
          shift / Math.max(0.01, maxShift);
        if (score <= bestScore) continue;
        bestScore = score;
        best = { shotId: shot.id, moveId: cue.moveId, event, original, beat };
      }
    }
    return [
      {
        entry,
        suggestion: best,
        status: best ? "Proposed" : "No reachable hit",
      },
    ];
  });
}

/** Materialize checked suggestions into a transaction or a temporary preview. */
export function applyStoryBeatPlan(
  p: Project,
  suggestions: readonly StoryBeatSuggestion[],
) {
  const byShot = new Map(
    suggestions.map((suggestion) => [suggestion.shotId, suggestion]),
  );
  const byBeat = new Map(p.storyboard.beats.map((beat) => [beat.id, beat]));
  p.storyboard.shots = p.storyboard.shots.map((shot): StoryboardShot => {
    const suggestion = byShot.get(shot.id);
    if (!suggestion || shot.beatPin) return shot;
    const { beat, moveId, event } = suggestion;
    // Detected hits stay anchored to the soundtrack if its offset or trim changes.
    if (!byBeat.has(beat.id)) byBeat.set(beat.id, { ...beat });
    return { ...shot, beatPin: { beatId: beat.id, moveId, event } };
  });
  p.storyboard.beats = [...byBeat.values()].sort((a, b) => a.time - b.time);
}
