import { isBoardMark } from "./annotations";
import type { Effect, Project } from "./project";
import { firstMatchingIndex } from "./sorted";
import { moveHold, moveLead, segments } from "./timeline";

const minimumDuration = 0.2;
const maximumSlot = 120;
const tolerance = 1e-8;

function scaleTiming(effect: Effect, scale: number): Effect {
  const scaleTime = (value: number, min: number, max: number) =>
    Math.min(max, Math.max(min, value * scale));
  return {
    ...effect,
    duration: scaleTime(effect.duration, minimumDuration, 30),
    delay: scaleTime(effect.delay, 0, 30),
    hold: scaleTime(effect.hold, 0, 60),
    preMoveMeme: effect.preMoveMeme && {
      ...effect.preMoveMeme,
      duration: scaleTime(effect.preMoveMeme.duration, 0.1, 4),
    },
    after: {
      ...effect.after,
      delay: scaleTime(effect.after.delay, 0, 3),
      duration: scaleTime(effect.after.duration, 0.1, 5),
      beat: null,
    },
    jam: {
      ...effect.jam,
      duration: scaleTime(effect.jam.duration, 0.6, 8),
      beat: null,
    },
    capture: { ...effect.capture, beat: null },
    landingBeat: null,
  };
}

const slotLength = (effect: Effect) =>
  moveLead(effect) + effect.duration + moveHold(effect);

function fitMove(effect: Effect, slot: number): Effect {
  // Effects can impose longer holds than the explicit hold setting. Measure the
  // whole slot as it will actually play and retain the authored timing ratios
  // as far as the individual effect controls allow.
  let low = 0;
  let high = 1;
  while (
    slotLength(scaleTiming(effect, high)) < slot - tolerance &&
    high < 4096
  )
    high *= 2;
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (slotLength(scaleTiming(effect, middle)) <= slot) low = middle;
    else high = middle;
  }
  const next = scaleTiming(effect, low);
  let remaining = slot - slotLength(next);
  if (remaining <= tolerance) return next;

  // Padding can be needed when the user's original timings were zero or the
  // settings reached their maximum values before filling the requested slot.
  const hold = moveHold(next);
  const holdPadding = Math.min(remaining, 60 - hold);
  next.hold = hold + holdPadding;
  remaining -= holdPadding;
  const motionPadding = Math.min(remaining, 30 - next.duration);
  next.duration += motionPadding;
  // Increasing motion can absorb part of an effect-driven hold. Keep the hold
  // explicit so the resulting slot stays exactly the requested length.
  remaining = slot - slotLength(next);
  if (remaining > tolerance)
    next.delay = Math.min(30, moveLead(next) + remaining);
  return next;
}

export function gameDurationLimits(p: Project) {
  const minimumSlot = p.moves.reduce(
    (min, move) => Math.max(min, slotLength(scaleTiming(move.effect, 0))),
    minimumDuration,
  );
  const bookends = p.lead + p.tail;
  return {
    min: bookends + minimumSlot * p.moves.length,
    max: bookends + maximumSlot * p.moves.length,
  };
}

export function fitGameDuration(
  p: Project,
  seconds: number,
  includeLocked = false,
) {
  if (!p.moves.length) throw Error("Add moves before fitting the game.");
  if (!includeLocked && p.moves.some((move) => move.effect.locked))
    throw Error(
      "Include timing-locked moves to give every move the same length.",
    );
  const { min, max } = gameDurationLimits(p);
  if (
    !Number.isFinite(seconds) ||
    seconds < min - tolerance ||
    seconds > max + tolerance
  )
    throw Error(
      `Choose a duration from ${min.toFixed(2)} to ${max.toFixed(2)} seconds for this game and its effects.`,
    );

  const slot = (seconds - p.lead - p.tail) / p.moves.length;
  const before = segments(p);
  const moves = p.moves.map((move) => {
    const { autoPreset, ...rest } = move;
    return { ...rest, effect: fitMove(move.effect, slot) };
  });
  const next = { ...p, moves };
  const after = segments(next);
  const map = (time: number) => {
    if (time <= p.lead) return time;
    const index = firstMatchingIndex(before, (segment) => time <= segment.end);
    if (index === before.length)
      return time + after.at(-1)!.end - before.at(-1)!.end;
    const old = before[index];
    const current = after[index];
    return (
      current.start +
      ((time - old.start) / (old.end - old.start)) *
        (current.end - current.start)
    );
  };
  next.annotations = p.annotations.map((a) =>
    isBoardMark(a.kind) ? { ...a, start: map(a.start), end: map(a.end) } : a,
  );
  return next;
}
