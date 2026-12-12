import { expect, test } from "vitest";
import { attackLines } from "./src/shorts";
import {
  newFromPgn,
  phaseStart,
  clipDuration,
  timeline,
  validateProject,
} from "./src/model";
import { recordingCues } from "./src/playback";

test("target selection prioritizes king and queen over lesser pieces", () => {
  expect(attackLines("4q1k1/3r4/5N2/7p/8/8/8/6K1 b - - 1 1", "f6")).toEqual([
    { from: "f6", to: "g8" },
    { from: "f6", to: "e8" },
  ]);
});
test("a discovered check comes from the uncovered piece", () => {
  expect(attackLines("4k3/8/8/8/8/2N5/8/4R1K1 b - - 1 1", "c3")).toEqual([
    { from: "e1", to: "e8" },
  ]);
});
test("a quiet move has no invented target", () => {
  const move = newFromPgn("1. e4 *").nodes[1];
  expect(attackLines(move.fen, "e4")).toEqual([]);
});
test("a timer precedes a move and cue-sheet times scale with replay speed", () => {
  const p = newFromPgn("1. e4 e5 *");
  const move = p.nodes[1];
  const old = clipDuration(move);
  move.motion.shorts = {
    countdown: 2,
    lines: true,
    badge: "!",
    comet: true,
    revealMs: 1250,
  };
  expect(phaseStart(move, "Before move")).toBe(2000);
  expect(phaseStart(move, "During move")).toBe(2220);
  expect(clipDuration(move)).toBe(3890);
  expect(
    recordingCues(timeline(p.nodes), [], 2).map((cue) => [cue.at, cue.text]),
  ).toEqual([
    [0, "Puzzle countdown"],
    [1110, "Comet trail"],
    [1320, "e4"],
    [1320, "Move trace · Badge !"],
    [2265, "e5"],
  ]);
  expect(validateProject(p).nodes[1].motion.shorts).toEqual(move.motion.shorts);
  move.motion.shorts.countdown = 500;
  expect(() => validateProject(p)).toThrow();
  delete move.motion.shorts;
  expect(clipDuration(move)).toBe(old);
});
