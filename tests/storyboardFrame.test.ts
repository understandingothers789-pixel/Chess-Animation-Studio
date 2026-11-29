import { it, expect } from "vitest";
import { blank, camera } from "../src/core/project";
import { appendMove, importPgn, selectLine } from "../src/core/chess";
import { annotation } from "../src/core/annotations";
import { segments, evaluate } from "../src/core/timeline";
import {
  shotFromMove,
  titleShot,
  resolveStoryboardFrame,
} from "../src/core/storyboard";
import { evaluatePresentationFrame } from "../src/render/engine/presentation";
const make = () =>
  importPgn(blank(), "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6");

it("uses the variation’s own move clock, landing accent, and framing while editing a different line", () => {
  const variation = appendMove(make(), 0, "c7", "c5");
  variation.moves[0].effect.delay = 3;
  const move = variation.moves[1];
  const fx = move.effect;
  fx.delay = 0.25;
  fx.after = { kind: "impact-streaks", delay: 0, duration: 0.5, strength: 0.8 };
  fx.cameras.vertical = { ...camera(), mode: "game" };
  const reveal = shotFromMove(variation, move.id);
  variation.storyboard.shots = [
    reveal,
    shotFromMove(variation, move.id, "position-hold"),
  ];
  const p = selectLine(variation, 0);
  expect(p.moves[1].san).toBe("e5");
  const draw = (time: number) =>
    evaluatePresentationFrame(p, time, 360, 640, "vertical", "storyboard");
  const landing = fx.delay + fx.duration * fx.landing;
  expect(draw(landing - 0.01).e.moveAccent).toBeNull();
  expect(draw(landing).e.moveAccent).toMatchObject({
    kind: "impact-streaks",
    x: -1.5,
    y: 0.5,
  });
  const hold = draw(reveal.duration + 0.3);
  expect(hold.gameFraming).toBe(true);
  expect(hold.e.pieces.some(({ square }) => square === "c5")).toBe(true);
});
it("reuses source animation frames at mapped timestamps and never plays excluded intermediate moves", () => {
  const p = make(),
    s = shotFromMove(p, p.moves[6].id);
  s.duration = 4;
  p.storyboard.shots = [s, shotFromMove(p, p.moves[0].id)];
  for (const t of [0, 0.1, 1.5, 3.99, 4, 4.2, 0, 3]) {
    const mapped = resolveStoryboardFrame(p, t)!,
      actual = evaluatePresentationFrame(
        p,
        t,
        640,
        360,
        undefined,
        "storyboard",
      );
    const expected = evaluate(p, mapped.sourceTime);
    expect(actual.e.pieces).toEqual(expected.pieces);
    expect(actual.e.camera).toEqual(expected.camera);
    expect(actual.p.moves.map((m) => m.id)).toEqual([
      mapped.shot.source!.startMoveId,
    ]);
  }
});
it("keeps stable legal holds, independent camera settings and local captions across out-of-order requests", () => {
  const p = make(),
    s = shotFromMove(p, p.moves[6].id, "position-hold", "after");
  s.duration = 5;
  s.camera = { ...camera(), mode: "manual", zoom: 1.8 };
  const ann = { ...annotation("caption", 1), end: 4, text: "Look at the file" };
  s.annotations = [ann];
  p.annotations = [annotation("text", 0)];
  p.storyboard.shots = [s];
  const a = evaluatePresentationFrame(p, 1, 640, 360, undefined, "storyboard"),
    b = evaluatePresentationFrame(p, 4.9, 640, 360, undefined, "storyboard");
  expect(a.e.pieces).toEqual(b.e.pieces);
  expect(a.e.pieces.every((piece) => !piece.moving)).toBe(true);
  expect(a.p.annotations).toEqual([ann]);
  expect(a.annotationTime).toBe(1);
  expect(b.annotationTime).toBe(4.9);
  expect(a.e.camera.zoom).toBe(1.8);
  expect(p.moves[6].effect.cameras.landscape).toBeUndefined();
});
it("uses output-domain soundtrack beats and distinct title/repair frames", () => {
  const p = make(),
    s = shotFromMove(p, p.moves[6].id);
  p.pulse.enabled = true;
  p.storyboard.shots = [s];
  p.storyboard.beats = [{ id: "out", time: 0.4, enabled: true, accent: false }];
  p.beats = [
    { id: "source", time: segments(p)[6].start, enabled: true, accent: false },
  ];
  expect(
    evaluatePresentationFrame(p, 0.4, 640, 360, undefined, "storyboard").e
      .pulse,
  ).toBe(p.pulse.intensity);
  const title = {
    ...p,
    storyboard: { ...p.storyboard, shots: [titleShot(p, "Find the move", 3)] },
  };
  expect(
    evaluatePresentationFrame(title, 1, 360, 640, "vertical", "storyboard")
      .titleCard,
  ).toBe(true);
  const invalid = {
    ...p,
    storyboard: {
      ...p.storyboard,
      shots: [{ ...s, source: { ...s.source!, startMoveId: "missing" } }],
    },
  };
  const c = evaluatePresentationFrame(
    invalid,
    0,
    640,
    360,
    undefined,
    "storyboard",
  );
  expect(c.titleCard).toBe(true);
  expect(c.e.pieces).toEqual([]);
  expect(c.p.annotations[0].text).toMatch(/missing/);
});
it("inherits only annotations visible at a held source position when explicitly enabled", () => {
  const p = make(),
    s = shotFromMove(p, p.moves[2].id, "position-hold", "after"),
    t = segments(p)[2].finish;
  p.annotations = [
    { ...annotation("circle", 0), end: t + 1, fade: 0 },
    { ...annotation("text", t + 2), end: t + 3 },
  ];
  s.inheritAnnotations = true;
  p.storyboard.shots = [s];
  const a = evaluatePresentationFrame(
      p,
      0.5,
      640,
      360,
      undefined,
      "storyboard",
    ),
    b = evaluatePresentationFrame(p, 2, 640, 360, undefined, "storyboard");
  expect(a.p.annotations).toHaveLength(1);
  expect(a.p.annotations[0].id).toBe(`source-${p.annotations[0].id}`);
  expect(a.p.annotations).toEqual(b.p.annotations);
  expect(p.annotations[0].end).toBe(t + 1);
});
it("preserves inherited game framing and applies hold camera overrides before Shorts cropping", async () => {
  const { evaluateRenderFrame } = await import("../src/render/engine/frame");
  const { shortsFraming } = await import("../src/core/timeline");
  const p = make();
  p.moves[2].effect.cameras.landscape = { ...camera(), mode: "game" };
  p.moves[2].effect.cameras.vertical = { ...camera(), mode: "game" };
  const s = shotFromMove(p, p.moves[2].id, "position-hold", "after");
  p.storyboard.shots = [s];
  for (const f of ["landscape", "vertical"] as const) {
    const expected = evaluateRenderFrame(p, segments(p)[2].finish, 360, 640, f);
    const actual = evaluatePresentationFrame(p, 1, 360, 640, f, "storyboard");
    expect(actual.gameFraming).toBe(expected.gameFraming);
    expect(actual.short).toBe(expected.short);
    expect(actual.viewH).toBe(expected.viewH);
    expect(actual.crop).toEqual(expected.crop);
  }
  const q = structuredClone(p);
  q.shorts.enabled = true;
  q.storyboard.shots[0].camera = {
    ...camera(),
    mode: "manual",
    zoom: 1.8,
    x: 1,
    y: 1,
  };
  const frame = evaluatePresentationFrame(
    q,
    1,
    360,
    640,
    "vertical",
    "storyboard",
  );
  expect(frame.crop).toEqual(
    shortsFraming(
      q,
      { x: 1, y: 1, zoom: 1.8, tilt: 0, rotation: 0 },
      360,
      640,
      0,
    ),
  );
  expect(frame.e.pieces.every((x) => !x.moving)).toBe(true);
});

it("renders individual output flash overrides at the trimmed music time", () => {
  const p = make();
  p.storyboard.shots = [shotFromMove(p, p.moves[0].id)];
  p.pulse.enabled = true;
  p.pulse.sensitivity = "strict";
  p.music.trimStart = 2;
  p.music.trimEnd = 3.5;
  p.music.offset = 0.25;
  p.storyboard.beats = [
    {
      id: "forced",
      sourceTime: 2.25,
      time: 1.5,
      enabled: true,
      accent: false,
      pulseOverride: "on",
    },
    {
      id: "skipped",
      time: 1.2,
      enabled: true,
      accent: true,
      pulseOverride: "off",
    },
    {
      id: "trimmed",
      sourceTime: 4,
      time: 1.6,
      enabled: true,
      accent: true,
      pulseOverride: "on",
    },
  ];
  const frame = (at: number) =>
    evaluatePresentationFrame(p, at, 640, 360, undefined, "storyboard").e;
  expect(frame(0.5).pulse).toBe(p.pulse.intensity);
  expect(frame(1.2).pulse).toBe(0);
  expect(frame(1.5).pulse).toBe(0);
  expect(frame(1.6).pulse).toBe(0);
});
