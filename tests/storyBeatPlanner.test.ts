import { expect, it } from "vitest";
import { importPgn } from "../src/core/chess";
import { blank, effect, parseProject } from "../src/core/project";
import {
  applyStoryBeatPlan,
  planStoryBeats,
} from "../src/core/storyBeatPlanner";
import { compileStoryboard, shotFromMove } from "../src/core/storyboard";

it("proposes strong hits on the priority cue and applies only checked matches with fixed shot boundaries", () => {
  const p = importPgn(blank(), "1. e4 e5 2. Nf3 Nc6");
  for (const move of p.moves)
    move.effect = { ...effect("slide"), duration: 1, landing: 0.8, hold: 0.2 };
  p.moves[0].effect.after = {
    kind: "threat-reveal",
    delay: 0,
    duration: 0.28,
    strength: 0.7,
  };
  p.moves[2].effect.locked = true;
  p.storyboard.shots = p.moves.map((move) => shotFromMove(p, move.id));
  const [a, b, c, d] = p.storyboard.shots;
  const beginsB = a.duration;
  p.beats = [
    { id: "weak", time: 0.8, enabled: true, accent: false },
    { id: "strong", time: 0.95, sourceTime: 0.95, enabled: true, accent: true },
    { id: "second", time: beginsB + 0.72, enabled: true, accent: true },
  ];
  d.beatPin = { moveId: p.moves[3].id, beatId: "given", event: "landing" };
  const plan = planStoryBeats(p, a.id, "after", 0.45, true);
  expect(plan[0].suggestion).toMatchObject({
    event: "after",
    beat: { id: "strong" },
  });
  expect(plan[0].suggestion?.original).toBeCloseTo(0.8);
  expect(plan[1].suggestion?.beat.id).toBe("second");
  expect(plan[2]).toMatchObject({
    entry: { shot: { id: c.id } },
    status: "Timing locked",
  });
  expect(plan[3].suggestion).toBeUndefined();

  const draft = structuredClone(p);
  applyStoryBeatPlan(draft, [plan[0].suggestion!]);
  expect(draft.storyboard.beats).toEqual([p.beats[1]]);
  expect(draft.storyboard.shots[1]).toEqual(b);
  expect(draft.storyboard.shots[3].beatPin).toEqual(d.beatPin);
  expect(p.storyboard.shots[0].beatPin).toBeUndefined();
  const compiled = compileStoryboard(parseProject(draft));
  expect(compiled.shots[0].pinIssue).toBeUndefined();
  expect(compiled.shots[0].shot.preHold).toBeGreaterThan(0);
  expect(compiled.shots[1].start).toBeCloseTo(beginsB);
});

it("does not use a disabled copy of a detected hit or shift another locked move in the same shot", () => {
  const p = importPgn(blank(), "1. e4 e5");
  const shot = shotFromMove(p, p.moves[0].id);
  shot.source!.endMoveId = p.moves[1].id;
  shot.duration = 4;
  p.storyboard.shots = [shot];
  const beat = { id: "hit", time: 1, enabled: true, accent: true };
  p.beats = [beat];
  p.storyboard.beats = [{ ...beat, enabled: false }];
  expect(
    planStoryBeats(p, shot.id, "landing", 2, true)[0].suggestion,
  ).toBeUndefined();
  const locked = structuredClone(p);
  locked.moves[1].effect.locked = true;
  expect(planStoryBeats(locked, shot.id, "landing", 2, true)[0].status).toBe(
    "Timing locked",
  );
});
