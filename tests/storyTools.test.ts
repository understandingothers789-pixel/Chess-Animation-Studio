import { expect, it } from "vitest";
import { blank, parseProject } from "../src/core/project";
import { annotation, annotationOpacity } from "../src/core/annotations";
import { importPgn } from "../src/core/chess";
import { evaluatePresentationFrame } from "../src/render/engine/presentation";
import {
  createStoryTemplate,
  alternativeReplies,
  createReplyComparison,
  storyTemplates,
} from "../src/core/storyTemplates";
import { highlightGroups, highlightMatches } from "../src/core/highlights";
import {
  compileStoryboard,
  replayShot,
  resolveStoryboardFrame,
  shotFromMove,
} from "../src/core/storyboard";
it("finds legal checkmate, castling and capture events without inventing assessments", () => {
  const p = importPgn(blank(), "1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#");
  const g = highlightGroups(p);
  expect(g.Checkmates).toEqual([p.moves[6].id]);
  expect(highlightMatches(p, ["Checkmates"]).map((m) => m.id)).toEqual([
    p.moves[6].id,
  ]);
  expect(g["Analysis labels"]).toEqual([]);
  const c = importPgn(blank(), "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. O-O");
  expect(highlightMatches(c, ["Castling"]).map((m) => m.san)).toEqual(["O-O"]);
});
it("builds all editable templates from real source references, leaving source and existing story untouched", () => {
  const p = importPgn(blank(), "1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#");
  const before = JSON.stringify(p);
  for (const name of storyTemplates) {
    const shots = createStoryTemplate(p, name, [p.moves[0].id, p.moves[6].id]);
    expect(shots.length).toBeGreaterThan(2);
    expect(JSON.stringify(p)).toBe(before);
    const next = parseProject({ ...p, storyboard: { shots, beats: [] } });
    expect(compileStoryboard(next).issues).toEqual([]);
    expect(new Set(shots.map((s) => s.id)).size).toBe(shots.length);
  }
});
it("rejects ungrounded mate/trap templates and uses neutral prompts for combinations", () => {
  const p = importPgn(blank(), "1. e4 e5");
  expect(() =>
    createStoryTemplate(p, "Checkmate Reveal", [p.moves[0].id]),
  ).toThrow(/checkmate/);
  expect(() => createStoryTemplate(p, "Opening Trap", [p.moves[0].id])).toThrow(
    /two/,
  );
  expect(() => createStoryTemplate(p, "Puzzle Challenge", [])).toThrow(
    /Choose/,
  );
  expect(
    JSON.stringify(
      createStoryTemplate(
        p,
        "Combination",
        p.moves.map((m) => m.id),
      ),
    ),
  ).not.toMatch(/brilliant|winning|sacrifice/i);
});

it("counts down on the unrevealed board and shows the played move after the reveal", () => {
  const p = importPgn(blank(), "1. e4 e5");
  const [countdown, reveal, payoff] = createStoryTemplate(
    p,
    "Puzzle Challenge",
    [p.moves[0].id],
    5,
  );
  p.storyboard.shots = [countdown, reveal, payoff];
  expect(countdown.duration).toBe(5);
  expect(countdown.camera?.mode).toBe("full");
  for (let second = 0; second < 5; second++) {
    expect(
      countdown.annotations
        .filter(
          (layer) => layer.kind === "text" && annotationOpacity(layer, second),
        )
        .map((layer) => layer.text),
    ).toEqual([String(5 - second)]);
  }
  const unrevealed = resolveStoryboardFrame(p, 4.99)!;
  expect(unrevealed.game.initial.some((piece) => piece.square === "e4")).toBe(
    false,
  );
  expect(
    unrevealed.project.annotations.every((layer) => !layer.text.includes("e4")),
  ).toBe(true);
  expect(resolveStoryboardFrame(p, 5)?.game.steps[0]?.move.san).toBe("e4");
  expect(payoff.annotations[0].text).toBe("Played move · e4");
});

it("opens on the result, rewinds and replays at 0.6×, then returns to the same result and caption", () => {
  const p = importPgn(blank(), "1. e4 e5 2. Nf3");
  p.storyboard.shots = createStoryTemplate(p, "Cold Open Replay", [
    p.moves[2].id,
  ]);
  const story = compileStoryboard(p);
  expect(story.issues).toEqual([]);
  const [hook, setup, reveal, replay, loop] = story.shots;
  const frame = (time: number) => resolveStoryboardFrame(p, time)!;
  const opening = frame(hook.start),
    ending = frame(loop.end - 0.01);
  expect(opening.game.initial).toEqual(ending.game.initial);
  expect(opening.game.initial.some((piece) => piece.square === "f3")).toBe(
    true,
  );
  expect(
    frame(setup.start).game.initial.some((piece) => piece.square === "f3"),
  ).toBe(false);
  expect(opening.shot.camera).toEqual(ending.shot.camera);
  expect(opening.project.annotations[0].text).toBe(
    ending.project.annotations[0].text,
  );
  for (const frame of [opening, ending])
    expect(frame.project.annotations[1]).toMatchObject({
      kind: "circle",
      from: "f3",
      entrance: "none",
      exit: "none",
    });
  expect(replay.shot.duration).toBeCloseTo(reveal.shot.duration / 0.6);
  expect(frame(replay.start).rate).toBeCloseTo(0.6);
  expect(frame(replay.start).game.steps[0].move.san).toBe("Nf3");
});

it("skips idle lead time and plays an authored starting-square meme only on the first pass", () => {
  const p = importPgn(blank(), "1. e4 e5 2. Nf3");
  const m = p.moves[2];
  m.effect.delay = 7;
  m.effect.duration = 1;
  m.effect.hold = 3;
  m.effect.jam.enabled = false;
  m.effect.after = {
    kind: "target-lock",
    delay: 0.1,
    duration: 0.6,
    strength: 0.7,
  };
  m.effect.preMoveMeme = { asset: "reaction", duration: 0.5 };
  p.storyboard.shots = createStoryTemplate(p, "Cold Open Replay", [m.id]);
  const story = compileStoryboard(p);
  expect(story.issues).toEqual([]);
  const [, setup, reveal, replay] = story.shots;
  expect(setup.shot.annotations[1]).toMatchObject({
    kind: "circle",
    from: "g1",
    entrance: "none",
  });
  expect(reveal.shot.trimStart).toBe(6.5);
  expect(replay.shot.trimStart).toBe(7);
  expect(replay.shot.trimEnd).toBeCloseTo(2.3);
  expect(story.duration).toBeLessThan(10);
  const draw = (time: number) =>
    evaluatePresentationFrame(p, time, 360, 640, "vertical", "storyboard").e;
  expect(draw(reveal.start).preMoveMeme?.asset).toBe("reaction");
  expect(draw(replay.start).preMoveMeme).toBeNull();
  expect(draw(replay.end - 0.2).moveAccent?.kind).toBe("target-lock");
  expect(resolveStoryboardFrame(p, replay.start)?.rate).toBeCloseTo(0.6);
});

it("retains the capture dust on a slow replay when it extends into the hold", () => {
  const p = importPgn(blank(), "1. e4 d5 2. exd5");
  const move = p.moves[2];
  move.effect.duration = 1;
  move.effect.hold = 1.2;
  move.effect.jam.enabled = false;
  move.effect.capture.exit = "dust";
  move.effect.capture.exitAt = 0.9;
  move.effect.capture.dustDuration = 1;
  p.storyboard.shots = createStoryTemplate(p, "Cold Open Replay", [move.id]);
  const replay = compileStoryboard(p).shots[3];
  expect(replay.shot.trimEnd).toBe(0);
  const frame = evaluatePresentationFrame(
    p,
    replay.start + 1.7 / 0.6,
    360,
    640,
    "vertical",
    "storyboard",
  );
  expect(frame.e.dust).toHaveLength(1);
});

it("marks actual checking pieces, including a discovered check, and both castling paths", () => {
  const p = importPgn(
    blank(),
    `[SetUp "1"]
[FEN "4k3/8/8/8/8/8/4B3/4R1K1 w - - 0 1"]

1. Bb5+`,
  );
  const [setup, , result] = createStoryTemplate(p, "Tactical Breakdown", [
    p.moves[0].id,
  ]);
  expect(result.camera?.mode).toBe("full");
  expect(setup.annotations).toContainEqual(
    expect.objectContaining({ kind: "circle", from: "e2" }),
  );
  expect(result.annotations).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ kind: "arrow", from: "e2", to: "b5" }),
      expect.objectContaining({ kind: "arrow", from: "e1", to: "e8" }),
      expect.objectContaining({ kind: "circle", from: "e8" }),
    ]),
  );
  const castle = importPgn(blank(), "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. O-O");
  const [, , castled] = createStoryTemplate(castle, "Tactical Breakdown", [
    castle.moves[6].id,
  ]);
  expect(castled.annotations).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ kind: "arrow", from: "e1", to: "g1" }),
      expect.objectContaining({ kind: "arrow", from: "h1", to: "f1" }),
    ]),
  );
});

it("replays the same trimmed move at the selected speed with independent annotation timing", () => {
  const p = importPgn(blank(), "1. e4 e5");
  const original = shotFromMove(p, p.moves[0].id);
  original.preHold = 0.15;
  original.postHold = 0.21;
  original.trimStart = 0.02;
  original.trimEnd = 0.02;
  original.duration = 2;
  original.annotations = [
    {
      ...annotation("arrow", 0.4),
      end: 1.9,
    },
  ];
  original.beatPin = {
    beatId: "removed",
    moveId: p.moves[0].id,
    event: "landing",
  };
  p.storyboard.shots = [original];
  const originalSnapshot = structuredClone(original);
  const entry = compileStoryboard(p).shots[0];
  const replay = replayShot(p, entry, 0.5)!;
  expect(original).toEqual(originalSnapshot);
  expect(replay).toMatchObject({ preHold: 0.15, postHold: 0.21 });
  expect(replay.duration).toBeCloseTo(0.36 + (original.duration - 0.36) / 0.5);
  expect(replay.beatPin).toBeUndefined();
  expect(replay.id).not.toBe(original.id);
  expect(replay.annotations[0].id).not.toBe(original.annotations[0].id);
  expect(replay.annotations[0].start).toBeCloseTo(
    0.15 + (0.25 * (replay.duration - 0.36)) / (original.duration - 0.36),
  );
  expect(replay.duration - replay.annotations[0].end).toBeCloseTo(0.1);
  const combined = parseProject({
    ...p,
    storyboard: { shots: [original, replay], beats: [] },
  });
  const frame = resolveStoryboardFrame(
    combined,
    entry.end + replay.preHold + 0.1,
  )!;
  expect(frame.shot.id).toBe(replay.id);
  const originalRate =
    (entry.sourceEnd - entry.sourceStart) / (original.duration - 0.36);
  expect(frame.rate).toBeCloseTo(originalRate * 0.5);
  expect(frame.sourceTime).toBeCloseTo(
    entry.sourceStart + 0.1 * originalRate * 0.5,
  );
  expect(frame.sourceEnd).toBeCloseTo(entry.sourceEnd);
});

it("compares a saved alternate reply and the played line from the same board and framing", () => {
  const p = importPgn(blank(), "1. e4 e5 (1... c5 2. c3) 2. Nf3");
  const id = p.moves[0].id;
  const choice = alternativeReplies(p, id)[0];
  expect(choice.label).toContain("c5");
  const draft = createReplyComparison(p, id, choice.id);
  expect(draft.addedLine).toBeUndefined();
  const withStory = parseProject({
    ...p,
    storyboard: { shots: draft.shots, beats: [] },
  });
  const story = compileStoryboard(withStory);
  expect(story.issues).toEqual([]);
  const [setup, alternative, rewind, actual] = story.shots;
  expect(setup.game.initial).toEqual(rewind.game.initial);
  expect(alternative.game.steps.map(({ move }) => move.san)).toEqual([
    "c5",
    "c3",
  ]);
  expect(actual.game.steps.map(({ move }) => move.san)).toEqual(["e5", "Nf3"]);
  const cameraAt = (time: number) =>
    evaluatePresentationFrame(
      withStory,
      time,
      360,
      640,
      "vertical",
      "storyboard",
    ).e.camera;
  expect(cameraAt(alternative.start + 0.1)).toEqual(
    cameraAt(actual.start + 0.2),
  );
  expect(cameraAt(setup.start)).toEqual(cameraAt(alternative.start + 0.1));
});

it("adds a legal Stockfish continuation in the draft without switching or changing the played line", () => {
  const p = importPgn(
    blank(),
    `[SetUp "1"]
[FEN "3rk3/8/8/8/8/8/8/R3K3 w - - 0 1"]

1. Rd1 Kf7 2. Ke2`,
  );
  const id = p.moves[0].id;
  p.moves[0].analysis.engine = {
    state: "done",
    score: 0,
    loss: 0,
    best: "Rd1",
    label: "brilliant",
    depth: 18,
    message: "",
    sacrifice: { reply: "Rxd1+", continuation: "Kxd1", material: 5 },
  };
  const choices = alternativeReplies(p, id);
  expect(choices[0].id).toBe("engine");
  const previous = JSON.stringify(p);
  const draft = createReplyComparison(p, id, "engine");
  expect(JSON.stringify(p)).toBe(previous);
  expect(draft.addedLine?.sans).toEqual(["Rd1", "Rxd1+", "Kxd1"]);
  const reopened = parseProject({
    ...p,
    lines: [...p.lines, draft.addedLine],
    storyboard: { shots: draft.shots, beats: [] },
  });
  expect(compileStoryboard(reopened).issues).toEqual([]);
});
