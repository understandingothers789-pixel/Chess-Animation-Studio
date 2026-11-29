import {
  Group,
  type Mesh,
  type MeshBasicMaterial,
  type BufferAttribute,
} from "three";
import { BoardSystem } from "../src/render/systems/BoardSystem";
import { MotionSystem } from "../src/render/systems/MotionSystem";
import { evaluateRenderFrame } from "../src/render/engine/frame";
import { evaluatePresentationFrame } from "../src/render/engine/presentation";
import { compileStoryboard, shotFromMove } from "../src/core/storyboard";
import { describe, expect, it } from "vitest";
import { buildGame, importPgn } from "../src/core/chess";
import { pasteSettings } from "../src/core/editing";
import { blank, effect, effectSchema, type Effect } from "../src/core/project";
import {
  afterEffectWindow,
  evaluate,
  segments,
  targetShade,
} from "../src/core/timeline";
import { beatEventTime, resolveMoveBeatPins } from "../src/core/beatPins";
import {
  alignMoveEvent,
  moveFrameStops,
  movePreviewWindow,
} from "../src/ui/movePreview";

function fixture(kind: Effect["after"]["kind"]) {
  const project = importPgn(blank(), "1. e4 d5 2. exd5 Nf6");
  const index = 2;
  const fx = project.moves[index].effect;
  Object.assign(fx, {
    duration: 1,
    hold: 0.1,
    after: { kind, delay: 0.2, duration: 0.8, strength: 0.5 },
  });
  const game = buildGame(project);
  const step = game.steps[index];
  const frames = segments(project);
  const sample = (time: number) =>
    evaluate(project, time, game, project.format);
  const mover = (time: number) =>
    sample(time).pieces.find((piece) => piece.id === step.pieceId)!;
  return { project, index, fx, step, frames, sample, mover };
}

describe("modular move follow-ups", () => {
  it("plays a rebound after a capture with a smooth return and stays in its clip", () => {
    const { project, index, fx, step, frames, sample, mover } =
      fixture("rebound");
    const segment = frames[index];
    const window = afterEffectWindow(fx, segment)!;
    const peak = (window.start + window.end) / 2;
    expect(window.start).toBeCloseTo(segment.finish + 0.2);
    expect(frames[index + 1].start).toBeCloseTo(window.end);
    expect(movePreviewWindow(project, index)?.end).toBeCloseTo(window.end);
    expect(moveFrameStops(project, index).slice(-2)).toEqual([
      { label: "After-effect peak", time: peak },
      { label: "After-effect end", time: window.end },
    ]);
    expect(
      sample(peak).pieces.some((piece) => piece.id === step.capturedId),
    ).toBe(false);
    expect(mover(peak)).toMatchObject({ square: "d5", z: 0.35, scale: 1 });
    for (const time of [window.start, window.end])
      expect(mover(time).z).toBe(0);
  });

  it.each(["size-pulse", "camera-pulse"] as const)(
    "isolates %s from movement and restores the resting frame",
    (kind) => {
      const { fx, frames, index, sample, mover } = fixture(kind);
      const { start, end } = afterEffectWindow(fx, frames[index])!;
      const mid = (start + end) / 2;
      expect(mover(mid).z).toBe(0);
      expect(mover(mid).scale).toBe(kind === "size-pulse" ? 1.5 : 1);
      expect(mover(end).scale).toBe(1);
      if (kind === "camera-pulse")
        expect(sample(mid).camera.zoom).toBeGreaterThan(
          sample(start).camera.zoom,
        );
    },
  );

  it("defaults older moves to no follow-up and copies each module independently", () => {
    const { after: _, ...older } = effect("hop");
    const target = effectSchema.parse(older);
    const source = effect("somersault");
    source.after = {
      kind: "rebound",
      delay: 0.2,
      duration: 0.7,
      strength: 0.9,
    };
    source.scale = 0.7;
    source.keys.scale = [{ at: 0.5, value: 0.8, ease: "smooth" }];
    const paste = (kind: "movement" | "size" | "after-effect", to = target) =>
      pasteSettings(to, { kind, source, format: "vertical" });
    expect(paste("movement")).toMatchObject({
      preset: "somersault",
      after: { kind: "none" },
      scale: target.scale,
      keys: {},
    });
    expect(paste("size")).toMatchObject({
      preset: "hop",
      scale: 0.7,
      after: { kind: "none" },
      keys: { scale: source.keys.scale },
    });
    expect(paste("after-effect")).toMatchObject({
      preset: "hop",
      scale: target.scale,
      after: source.after,
    });
    expect(paste("after-effect", { ...target, locked: true }).after).toEqual({
      ...target.after,
      strength: source.after.strength,
    });
  });
});

it("moves a board ripple outward from the destination and reconstructs it after seeking", () => {
  const { project, fx, frames, index, sample } = fixture("board-ripple");
  fx.after.rippleColor = "#28DDE4";
  fx.after.rippleRadius = 3.35;
  project.style.coordinates = false;
  project.boardFX.enabled = false;
  const { start, end } = afterEffectWindow(fx, frames[index])!;
  expect(sample(start).boardRipple).toBeNull();
  expect(sample(end).boardRipple).toBeNull();
  const board = new BoardSystem(new Group());
  try {
    const center = board.squares[35];
    const neighbor = board.squares[36];
    const colors = (time: number) => {
      board.update(evaluateRenderFrame(project, time, 320, 320, "square"));
      return [center, neighbor].map((tile) =>
        (tile.material as MeshBasicMaterial).color.getHexString(),
      );
    };
    const base = colors(start);
    expect(colors(start + 0.05)[0]).not.toBe(base[0]);
    const ring = start + 0.2;
    const outward = colors(ring);
    expect(outward[0]).toBe(base[0]);
    expect(outward[1]).not.toBe(base[1]);
    expect(colors(end)).toEqual(base);
    expect(colors(ring)).toEqual(outward);
  } finally {
    board.dispose();
  }
});

it("carries a customized ripple into Storyboard and pins its start to the output beat", () => {
  const { project, fx, index } = fixture("board-ripple");
  fx.after.rippleRadius = 5;
  fx.after.rippleColor = "#DE80EA";
  const shot = shotFromMove(project, project.moves[index].id);
  project.storyboard.shots = [shot];
  project.storyboard.beats = [
    { id: "hook", time: 1, enabled: true, accent: true },
  ];
  shot.beatPin = {
    beatId: "hook",
    moveId: project.moves[index].id,
    event: "after",
  };
  const entry = compileStoryboard(project).shots[0];
  expect(entry.pinIssue).toBeUndefined();
  const sample = (time: number) =>
    evaluatePresentationFrame(project, time, 360, 640, "vertical", "storyboard")
      .e.boardRipple;
  expect(sample(0.99)).toBeNull();
  expect(sample(1.1)).toMatchObject({
    radius: 5,
    color: "#DE80EA",
    strength: 0.5,
  });
});

it("fires Impact streaks on an exact landing and allows a beat pin before the move settles", () => {
  const { project, fx, index, sample } = fixture("impact-streaks");
  fx.after.delay = 0;
  fx.after.accentColor = "#FFAA55";
  fx.after.accentSpread = 1.65;
  const segment = segments(project)[index];
  const { start, end } = afterEffectWindow(fx, segment)!;
  expect(start).toBe(segment.land);
  expect(sample(start - 0.001).moveAccent).toBeNull();
  expect(sample(start).moveAccent).toMatchObject({
    kind: "impact-streaks",
    x: -0.5,
    y: 0.5,
    phase: 0,
    opacity: 0.5,
    color: "#FFAA55",
    spread: 1.65,
  });
  const preview = moveFrameStops(project, index).find(
    ({ label }) => label === "After-effect peak",
  )!;
  expect(sample(preview.time).moveAccent?.opacity).toBeGreaterThan(0.4);
  expect(sample(end).moveAccent).toBeNull();
  const beat = (segment.land + segment.finish) / 2;
  const aligned = alignMoveEvent(project, index, "after", "accent", beat)!;
  expect(beatEventTime(project, aligned, segment.depart, "after")).toBeCloseTo(
    beat,
  );
  expect(
    resolveMoveBeatPins(
      { ...fx, after: { ...fx.after, beat: "accent" } },
      segment.depart,
      new Map([["accent", beat]]),
    ),
  ).toEqual(aligned);
  project.moves[index].effect = aligned;
  const shot = shotFromMove(project, project.moves[index].id);
  project.storyboard.shots = [shot];
  const outputBeat = beat - segment.start;
  project.storyboard.beats = [
    { id: "impact", time: outputBeat, enabled: true, accent: true },
  ];
  shot.beatPin = {
    beatId: "impact",
    moveId: project.moves[index].id,
    event: "after",
  };
  expect(compileStoryboard(project).shots[0].pinIssue).toBeUndefined();
  const output = (time: number) =>
    evaluatePresentationFrame(project, time, 360, 640, "vertical", "storyboard")
      .e.moveAccent;
  expect(output(outputBeat - 0.01)).toBeNull();
  expect(output(outputBeat + 0.01)?.color).toBe("#FFAA55");
});

it("keeps the Target lock destination bright and restores surrounding squares on the next move", () => {
  const { project, fx, index, sample } = fixture("target-lock");
  project.style.coordinates = false;
  project.boardFX.enabled = false;
  const segment = segments(project)[index];
  const { start, end } = afterEffectWindow(fx, segment)!;
  expect(start).toBeCloseTo(segment.finish + fx.after.delay);
  const peak = (start + end) / 2;
  const accent = sample(peak).moveAccent!;
  expect(targetShade(accent, accent.x, accent.y)).toBe(1);
  expect(targetShade(accent, accent.x + 2, accent.y)).toBeCloseTo(0.65);
  const board = new BoardSystem(new Group());
  try {
    const colors = (time: number) => {
      board.update(evaluateRenderFrame(project, time, 320, 320, "square"));
      return [35, 37].map(
        (square) =>
          (board.squares[square].material as MeshBasicMaterial).color.r,
      );
    };
    const base = colors(start);
    const focused = colors(peak);
    expect(focused[0]).toBe(base[0]);
    expect(focused[1]).toBeLessThan(base[1]);
    expect(colors(end)).toEqual(base);
    expect(colors(peak)).toEqual(focused);
  } finally {
    board.dispose();
  }
});

it("settles all four Target lock brackets inside the board and reuses their vertices", () => {
  const p = importPgn(
    blank(),
    '[SetUp "1"]\n[FEN "7k/8/8/8/8/8/8/R6K w - - 0 1"]\n\n1. Ra8+',
  );
  const fx = p.moves[0].effect;
  fx.after = {
    kind: "target-lock",
    delay: 0,
    duration: 0.9,
    strength: 0.8,
    accentSpread: 2.2,
  };
  const root = new Group();
  const motion = new MotionSystem(root);
  try {
    const brackets = root.children.at(-1) as Mesh;
    const points = brackets.geometry.getAttribute(
      "position",
    ) as BufferAttribute;
    const { start, end } = afterEffectWindow(fx, segments(p)[0])!;
    const draw = (time: number) =>
      motion.update(evaluateRenderFrame(p, time, 360, 640, "vertical"));
    draw(start + 0.09);
    expect(brackets.visible).toBe(true);
    expect(brackets.geometry.drawRange.count).toBe(48);
    const width = brackets.scale.x;
    const version = points.version;
    draw(start + 0.45);
    expect(brackets.scale.x).toBeLessThan(width);
    expect(points.version).toBe(version);
    for (let i = 0; i < brackets.geometry.drawRange.count; i++) {
      expect(
        Math.abs(points.getX(i) * brackets.scale.x + brackets.position.x),
      ).toBeLessThanOrEqual(4);
      expect(
        Math.abs(points.getY(i) * brackets.scale.y + brackets.position.y),
      ).toBeLessThanOrEqual(4);
    }
    draw(end);
    expect(brackets.visible).toBe(false);
    draw(start + 0.45);
    expect(brackets.visible).toBe(true);
    expect(points.version).toBe(version);
  } finally {
    motion.dispose();
  }
});

it("reveals an opened file on landing and respects the selected targets", () => {
  const p = importPgn(
    blank(),
    '[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4B3/4R1K1 w - - 0 1"]\n\n1. Bb5+',
  );
  const fx = p.moves[0].effect;
  fx.after = {
    kind: "threat-reveal",
    delay: 0.1,
    duration: 0.8,
    strength: 0.8,
  };
  const segment = segments(p)[0];
  const window = afterEffectWindow(fx, segment)!;
  const game = buildGame(p);
  expect(window.start).toBeCloseTo(segment.land + 0.1);
  expect(evaluate(p, window.start - 0.001, game).threatReveal).toBeNull();
  expect(
    evaluate(p, window.start + 0.4, game).threatReveal?.threats,
  ).toContainEqual({ from: "e1", to: "e8", kind: "discovered" });
  fx.after.threatTargets = [];
  expect(evaluate(p, window.start + 0.4, game).threatReveal).toBeNull();
});

it("marks both fork targets and keeps only the targets chosen for the move", () => {
  const p = importPgn(
    blank(),
    '[SetUp "1"]\n[FEN "3r3k/8/8/4N3/8/8/8/K7 w - - 0 1"]\n\n1. Nf7+',
  );
  const fx = p.moves[0].effect;
  fx.after = { kind: "threat-reveal", delay: 0, duration: 0.8, strength: 0.7 };
  const time = segments(p)[0].land + 0.3;
  const draw = () => evaluate(p, time).threatReveal?.threats;
  expect(draw()?.map(({ to, kind }) => [to, kind])).toEqual([
    ["h8", "fork"],
    ["d8", "fork"],
  ]);
  fx.after.threatTargets = ["d8"];
  expect(draw()).toEqual([{ from: "f7", to: "d8", kind: "fork" }]);
});

it("samples the real keyed piece rotation and positions for its silhouettes and clears them at landing", () => {
  const p = importPgn(blank(), "1. Nf3");
  const fx = (p.moves[0].effect = effect("somersault"));
  fx.axis = "y";
  fx.keys.x = [
    { at: 0, value: 2.5, ease: "linear" },
    { at: 0.75, value: 1.5, ease: "linear" },
  ];
  fx.afterimages = {
    count: 3,
    spacing: 0.08,
    opacity: 0.4,
    fade: 0.16,
    color: "#77D9ED",
  };
  const game = buildGame(p);
  const segment = segments(p)[0];
  const time = segment.depart + 0.58;
  const frame = evaluate(p, time, game);
  expect(frame.afterimages).toHaveLength(3);
  const earlier = evaluate(p, time - 0.08, game).pieces.find(
    ({ id }) => id === game.steps[0].pieceId,
  )!;
  const closest = frame.afterimages.at(-1)!;
  for (const key of ["x", "y", "z", "rx", "ry", "rz", "scale"] as const)
    expect(closest[key]).toBeCloseTo(earlier[key]);
  expect(closest.opacity).toBeCloseTo(0.4);
  expect(evaluate(p, segment.land, game).afterimages).toEqual([]);
  expect(evaluate(p, time, game).afterimages).toEqual(frame.afterimages);
});
