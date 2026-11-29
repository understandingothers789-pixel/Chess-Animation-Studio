import { animationPreset } from "../src/core/animationPresets";
import { captureImpact } from "../src/render/engine/impact";
import { describe, it, expect } from "vitest";
import {
  blank,
  effect,
  parseProject,
  presets,
  VERSION,
} from "../src/core/project";
import packageInfo from "../package.json";
import {
  importPgn,
  importFen,
  buildGame,
  selectLine,
  appendMove,
  sample,
} from "../src/core/chess";
import {
  evaluate,
  segments,
  duration,
  sway,
  particle,
  shortsFraming,
  captureDustParticle,
  evaluateMoveLight,
  evaluateBeatSpotlight,
  moveChannelSampler,
  spotlightStart,
  spotlightPeaks,
  stepFrame,
} from "../src/core/timeline";
it("uses the package version for the application and saved projects", () => {
  expect(VERSION).toBe(packageInfo.version);
  expect(blank().appVersion).toBe(packageInfo.version);
});
import {
  align,
  analyze,
  syncMarkers,
  musicAt,
  landingDuration,
} from "../src/core/audio";
it.each(["1. Nf3", "1. e4"])(
  "somersaults and lands upright after %s",
  (pgn) => {
    const p = importPgn(blank(), pgn);
    p.moves[0].effect = effect("somersault");
    const game = buildGame(p);
    const [s] = segments(p);
    const pose = (time: number) =>
      evaluate(p, time, game).pieces.find(
        (v) => v.id === game.steps[0].pieceId,
      )!;
    const at =
      s.depart + p.moves[0].effect.duration * p.moves[0].effect.landing;
    const mid = pose((s.depart + at) / 2);
    expect(mid.rz).toBeCloseTo(Math.PI);
    expect(mid.z).toBeGreaterThan(0.4);
    expect(pose(at).rz).toBeCloseTo(2 * Math.PI);
    expect(pose(s.end)).toMatchObject({
      square: game.steps[0].to,
      z: 0,
      rz: 0,
    });
  },
);
it("eases the spotlight zoom around even a single corrected music marker", () => {
  const p = importPgn(blank(), "1. e4");
  const e = p.moves[0].effect;
  Object.assign(e.jam, { enabled: true, rhythm: "swell" });
  const start = segments(p)[0].finish;
  const beat = { id: "one", time: start + 0.53, enabled: true, accent: false };
  p.beats = [beat];
  const zoom = (t: number) => evaluateBeatSpotlight(p, e, t, start, [0, 0])!;
  expect(zoom(beat.time).clock).toBe("markers");
  expect(zoom(beat.time).zoomLevel).toBeCloseTo(1);
  expect(zoom(beat.time - 0.04).zoomLevel).toBeGreaterThan(0.15);
  expect(zoom(beat.time - 0.04).zoomLevel).toBeLessThan(1);
  expect(zoom(beat.time + 0.14).zoomLevel).toBeGreaterThan(0.15);
  expect(zoom(beat.time + 0.29).zoomLevel).toBeCloseTo(0.15);
  beat.time += 0.31;
  expect(zoom(beat.time).zoomLevel).toBeCloseTo(1);
  expect(zoom(beat.time - 0.31).zoomLevel).toBeCloseTo(0.15);
});
describe("legal state and stable identities", () => {
  it("assigns capture flips and a final impact while retaining manual move effects", () => {
    const p = importPgn(blank(), "1. e4 d5 2. exd5 Qxd5");
    expect(p.moves[2].effect.preset).toBe("flip");
    expect(p.moves[3].effect.preset).toBe("finale");
    expect(p.moves[3].effect.jam.enabled).toBe(true);
    const step = buildGame(p).steps[2],
      seg = segments(p)[2];
    const rotation = (at: number) =>
      evaluate(p, seg.depart + at * p.moves[2].effect.duration).pieces.find(
        (v) => v.id === step.pieceId,
      )!.ry;
    expect(rotation(0.2)).toBeGreaterThan(2 * Math.PI * 0.2);
    expect(rotation(0.5)).toBeCloseTo(
      2 * Math.PI * (0.5 / p.moves[2].effect.landing),
      0,
    );
    p.moves[2].effect = effect("soft");
    delete p.moves[2].autoPreset;
    expect(importPgn(p, p.pgn).moves[2].effect.preset).toBe("soft");
    const extended = importPgn(p, "1. e4 d5 2. exd5 Qxd5 3. Nc3");
    expect(extended.moves[3].effect.preset).toBe("flip");
    expect(extended.moves.at(-1)!.effect.preset).toBe("finale");
  });
  it("coordinates castling, en passant and promotion", () => {
    const p = importPgn(blank(), "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. O-O");
    const s = buildGame(p).steps.at(-1)!;
    expect(s.rook?.to).toBe("f1");
    const ep = buildGame(
      importPgn(blank(), "1. e4 a6 2. e5 d5 3. exd6"),
    ).steps.at(-1)!;
    expect(ep.before.find((p) => p.id === ep.capturedId)?.square).toBe("d5");
    const promo = importFen(blank(), "7k/P7/8/8/8/8/8/7K w - - 0 1");
    const next = appendMove(promo, -1, "a7", "a8", "n");
    const g = buildGame(next);
    expect(
      g.steps[0].after.find((p) => p.id === g.steps[0].pieceId)?.type,
    ).toBe("n");
  });
  it("keeps variations separate and preserves effects only for common legal prefixes", () => {
    const p = importPgn(blank(), "1. e4 (1. d4 d5) e5 2. Nf3");
    p.moves[0].effect = effect("spin");
    expect(p.moves.map((m) => m.san)).toEqual(["e4", "e5", "Nf3"]);
    expect(selectLine(p, 1).moves.map((m) => m.san)).toEqual(["d4", "d5"]);
    expect(importPgn(p, "1. e4 e5 2. Nf3 Nc6").moves[0].effect.preset).toBe(
      "spin",
    );
    expect(() => importPgn(p, "1. e5")).toThrow();
    expect(p.moves[0].san).toBe("e4");
  });
  it("handles a terminal game", () => {
    const p = sample();
    expect(buildGame(p).steps).toHaveLength(33);
    expect(evaluate(p, duration(p)).pieces.length).toBeGreaterThan(0);
    expect(() => parseProject({ ...p, scenes: [{}] })).toThrow();
  });
});
describe("deterministic evaluation", () => {
  it("starts new clean slides briskly and slows to the authored landing", () => {
    const p = importPgn(blank(), "1. e4 e5 2. Nf3");
    const move = p.moves[1];
    expect(move.effect.easing).toBe("ease-out");
    expect(animationPreset("slide").easing).toBe(move.effect.easing);

    const { pieceId } = buildGame(p).steps[1];
    const { depart, land, finish } = segments(p)[1];
    const position = (time: number) =>
      evaluate(p, time).pieces.find((piece) => piece.id === pieceId)!.y;
    const start = position(depart);
    const end = position(land);
    const [first, half, third] = [0.25, 0.5, 0.75].map(
      (phase) =>
        (position(depart + (land - depart) * phase) - start) / (end - start),
    );
    const advances = [first, half - first, third - half, 1 - third];
    expect(half).toBeGreaterThan(0.6);
    expect(half).toBeLessThan(0.7);
    for (let i = 1; i < advances.length; i++)
      expect(advances[i]).toBeLessThan(advances[i - 1]);
    expect(position((land + finish) / 2)).toBeCloseTo(end);

    move.effect.easing = "linear";
    const authored = parseProject(p);
    expect(authored.moves[1].effect.easing).toBe("linear");
    expect(
      moveChannelSampler(authored, 1, "travel", false)(move.effect.landing / 2),
    ).toBeCloseTo(0.5);
  });
  it("sways slowly once each way and settles, independent of travel easing", () => {
    const p = importPgn(blank(), "1. e4");
    p.moves[0].effect = effect("sway");
    const e = p.moves[0].effect,
      start = segments(p)[0].depart;
    const at = (u: number) =>
      evaluate(p, start + u * e.duration).pieces.find(
        (v) => v.id === buildGame(p).steps[0].pieceId,
      )!;
    expect(at(0.25).rz).toBeCloseTo((24 * Math.PI) / 180);
    expect(at(0.75).rz).toBeCloseTo((-24 * Math.PI) / 180);
    e.easing = "accelerate";
    expect(at(0.25).rz).toBeCloseTo((24 * Math.PI) / 180);
    expect(at(1).rz).toBe(0);
    expect(sway(0)).toBe(0);
    expect(sway(1)).toBe(0);
  });
  it("reconstructs backward seeks, normalized keys, particles and per-format cameras", () => {
    const p = sample();
    p.moves[0].effect.keys.rz = [
      { at: 0, value: 0, ease: "smooth" },
      { at: 0.5, value: 120, ease: "smooth" },
      { at: 1, value: 0, ease: "smooth" },
    ];
    p.moves[0].effect.cameras.vertical = {
      mode: "manual",
      x: 2,
      y: 1,
      zoom: 2,
      tilt: 8,
      rotation: 7,
      padding: 0,
      transition: 0.1,
    };
    const s = segments(p)[0],
      a = evaluate(p, s.depart + p.moves[0].effect.duration * 0.5);
    for (let i = 0; i < 50; i++) evaluate(p, i);
    expect(evaluate(p, s.depart + p.moves[0].effect.duration * 0.5)).toEqual(a);
    expect(evaluate(p, s.finish + 0.1).pieces.every((v) => v.rz === 0)).toBe(
      true,
    );
    expect(
      evaluate(p, s.depart + 0.5, buildGame(p), "vertical").camera.zoom,
    ).toBeCloseTo(2);
    expect(particle(4, 2, p.ambient)).toEqual(particle(4, 2, p.ambient));
    const old = p.moves[0].effect.duration;
    p.moves[0].effect.duration *= 2;
    expect(
      evaluate(p, segments(p)[0].depart + old).pieces.find((v) => v.moving)?.rz,
    ).toBeCloseTo((120 * Math.PI) / 180);
  });
});
describe("audio markers and alignment", () => {
  it("aligns landings without breaking locks or order", () => {
    const p = importPgn(blank(), "1. e4 e5 2. Nf3");
    p.moves[1].effect.locked = true;
    p.beats = Array.from({ length: 15 }, (_, i) => ({
      id: String(i),
      time: 1 + i * 0.7,
      accent: i % 4 === 0,
      enabled: true,
    }));
    const result = align(p);
    expect(result.aligned).toBeGreaterThan(0);
    expect(result.project.moves[1].effect.duration).toBe(
      p.moves[1].effect.duration,
    );
    for (const s of segments(result.project))
      if (result.project.moves[s.i].effect.landingBeat)
        expect(s.land).toBeCloseTo(
          p.beats.find(
            (b) => b.id === result.project.moves[s.i].effect.landingBeat,
          )!.time,
        );
  });
  it("keeps source marker corrections during trim and offset edits", () => {
    const p = blank();
    p.music.trimStart = 0.2;
    p.music.offset = 0.4;
    p.beats = [
      { id: "a", time: 0.7, sourceTime: 0.5, accent: true, enabled: true },
    ];
    expect(syncMarkers(p).beats[0].time).toBeCloseTo(0.7);
    expect(musicAt(p, 0.7)).toBeCloseTo(0.5);
  });
  it("detects transients without inventing an exact tempo", () => {
    const pcm = new Float32Array(48000 * 2);
    for (const t of [0.5, 1, 1.5])
      for (let i = 0; i < 180; i++)
        pcm[Math.round(t * 48000) + i] = Math.sin(i * 0.2) * 0.9;
    const result = analyze(pcm, 48000);
    expect(result.peaks.length).toBeGreaterThanOrEqual(3);
    expect(result.waveform.length).toBeLessThanOrEqual(1600);
  });
});

it("half sway leans once without reversing and settles smoothly", () => {
  const p = importPgn(blank(), "1. e4");
  p.moves[0].effect = effect("sway-half");
  expect(p.moves[0].effect.cycles).toBe(0.5);
  expect(sway(0.5, 0.5)).toBeCloseTo(1);
  for (let i = 0; i <= 100; i++)
    expect(sway(i / 100, 0.5)).toBeGreaterThanOrEqual(0);
  expect(sway(1, 0.5)).toBe(0);
  expect(parseProject(p).moves[0].effect.cycles).toBe(0.5);
});

it("board effects have bounded non-blackout defaults and a first-move sway", () => {
  const p = importPgn(blank(), "1. e4 e5");
  expect(p.moves[0].effect.preset).toBe("sway");
  expect(p.lead).toBeGreaterThanOrEqual(p.boardFX.introDuration);
  expect(p.boardFX.shimmer).toBeLessThan(0.2);
  expect(p.boardFX.introTurn).toBe(45);
  const old = JSON.parse(JSON.stringify(p));
  delete old.boardFX;
  expect(parseProject(old).boardFX.intro).toBe(true);
});

it("defaults legacy projects to board-only snow and a selectable zoom-turn opener", () => {
  const old: any = blank();
  delete old.ambient.insideBoard;
  delete old.boardFX.introPreset;
  const p = parseProject(old);
  expect(p.ambient.insideBoard).toBe(true);
  expect(p.boardFX.introPreset).toBe("zoom-turn");
  for (const preset of ["zoom-turn", "zoom", "turn", "still"] as const) {
    p.boardFX.introPreset = preset;
    expect(parseProject(p).boardFX.introPreset).toBe(preset);
  }
});

describe("Shorts close-up framing", () => {
  it("loads older projects with Shorts off and computes a cropped portrait window", () => {
    const old: any = blank();
    delete old.shorts;
    const p = parseProject(old);
    expect(p.shorts.enabled).toBe(false);
    const frame = evaluate(p, 0).camera;
    const c = shortsFraming(p, { ...frame, zoom: 1, x: 0, y: 0 }, 1080, 1920);
    expect(c.halfX * 2).toBeCloseTo(6);
    expect(c.halfY * 2).toBeLessThan(8);
    expect(c.viewH).toBe(1382);
    expect(c.viewY).toBe(269);
  });
  it("bounds tracking to the board and reconstructs identical framing after seeking", () => {
    const p = sample();
    p.shorts.enabled = true;
    p.format = "vertical";
    const first = shortsFraming(p, evaluate(p, 6).camera, 1080, 1920);
    shortsFraming(p, evaluate(p, 30).camera, 1080, 1920);
    expect(shortsFraming(p, evaluate(p, 6).camera, 1080, 1920)).toEqual(first);
    const c = shortsFraming(
      p,
      { ...evaluate(p, 6).camera, x: 100, y: -100, zoom: 1 },
      1080,
      1920,
    );
    expect(c.x + c.halfX).toBeLessThanOrEqual(4);
    expect(c.y - c.halfY).toBeGreaterThanOrEqual(-4);
    p.shorts.follow = false;
    expect(
      shortsFraming(p, { ...evaluate(p, 6).camera, x: 100 }, 1080, 1920).x,
    ).toBe(0);
  });
});

describe("captured-piece dust", () => {
  it("defaults to dust on ordinary captures and carries the cloud into the next move", () => {
    const p = importPgn(blank(), "1. e4 d5 2. exd5 Qxd5");
    expect(p.moves[2].effect.preset).toBe("flip");
    expect(p.moves[2].effect.capture.exit).toBe("dust");
    const seq = segments(p),
      start =
        seq[2].depart +
        p.moves[2].effect.duration * p.moves[2].effect.capture.exitAt;
    expect(evaluate(p, start - 0.001).dust).toEqual([]);
    const f = evaluate(p, start + 0.18);
    expect(f.dust).toHaveLength(1);
    expect(f.dust[0]).toMatchObject({ color: "b", type: "p", x: -0.5, y: 0.5 });
    expect(
      f.pieces.find((v) => v.id === f.dust[0].id)!.crumble,
    ).toBeGreaterThan(0);
    expect(
      evaluate(p, seq[2].end + 0.02).dust.some((d) => d.id === f.dust[0].id),
    ).toBe(true);
    const a = captureDustParticle(3, f.dust[0], { x: 0.1, y: 0.2 });
    evaluate(p, seq[3].end);
    expect(evaluate(p, start + 0.18).dust).toEqual(f.dust);
    expect(captureDustParticle(3, f.dust[0], { x: 0.1, y: 0.2 })).toEqual(a);
    expect(
      evaluate(
        p,
        start + p.moves[2].effect.capture.dustDuration + 0.001,
      ).dust.some((d) => d.id === f.dust[0].id),
    ).toBe(false);
  });
  it("uses the actual en passant victim square and preserves older explicit exit modes", () => {
    const p = importPgn(blank(), "1. e4 a6 2. e5 d5 3. exd6");
    const seq = segments(p),
      m = p.moves[4];
    const f = evaluate(
      p,
      seq[4].depart + m.effect.duration * m.effect.capture.exitAt + 0.05,
    );
    expect(f.dust[0]).toMatchObject({ x: -0.5, y: 0.5, color: "b", type: "p" });
    const old: any = structuredClone(p);
    old.moves[4].effect.capture.exit = "fade";
    for (const key of ["dustDuration", "dustAmount", "dustSpread", "dustSize"])
      delete old.moves[4].effect.capture[key];
    expect(parseProject(old).moves[4].effect.capture.dustDuration).toBe(0.7);
    expect(evaluate(parseProject(old), f.time).dust).toEqual([]);
  });
});

describe("move light and flicker", () => {
  it("is optional, backwards compatible, and fades around only the chosen move", () => {
    const p = importPgn(blank(), "1. e4 e5 2. Nf3");
    expect(evaluateMoveLight(blank(), 0).strength).toBe(0);
    const old: any = structuredClone(p);
    delete old.moves[0].effect.light;
    expect(parseProject(old).moves[0].effect.light.enabled).toBe(false);
    const s = segments(p)[1],
      l = p.moves[1].effect.light;
    l.enabled = true;
    l.flicker = 0;
    expect(evaluate(p, s.depart - 0.001).light.strength).toBe(0);
    expect(evaluate(p, s.depart).light.strength).toBe(0);
    expect(evaluate(p, s.depart + l.fadeIn + 0.01).light.strength).toBeCloseTo(
      l.strength,
    );
    expect(
      evaluate(p, s.finish + l.hold + l.fadeOut + 0.001).light.strength,
    ).toBe(0);
  });
  it("bounds flicker and reconstructs the same light after seeking", () => {
    const p = importPgn(blank(), "1. e4 e5");
    p.moves[0].effect.light.enabled = true;
    const s = segments(p)[0],
      l = p.moves[0].effect.light,
      t = s.depart + 0.5;
    const first = evaluate(p, t).light;
    evaluate(p, t + 1);
    expect(evaluate(p, t).light).toEqual(first);
    expect(evaluate(p, t + 0.047).light.strength).not.toBeCloseTo(
      first.strength,
      5,
    );
    for (let i = 0; i < 50; i++) {
      const v = evaluate(p, s.depart + l.fadeIn + i * 0.01).light.strength;
      expect(v).toBeGreaterThanOrEqual(l.strength * (1 - l.flicker));
      expect(v).toBeLessThanOrEqual(l.strength);
    }
  });
});

describe("beat spotlight transition", () => {
  it("reserves an automatic hold and returns to ordinary timing when disabled", () => {
    const p = importPgn(blank(), "1. e4 e5");
    const before = segments(p);
    p.moves[0].effect.jam.enabled = true;
    const during = segments(p),
      j = p.moves[0].effect.jam;
    expect(during[0].finish).toBe(before[0].finish);
    expect(during[1].start).toBeCloseTo(during[0].finish + j.duration);
    expect(p.moves[0].effect.hold).toBe(0.25);
    const t = during[0].finish + 0.5,
      f = evaluate(p, t);
    expect(f.jam).not.toBeNull();
    expect(f.jam!.x).toBe(0.5);
    expect(f.jam!.y).toBe(-0.5);
    expect(f.pieces.find((v) => v.square === "e4")).toBeDefined();
    evaluate(p, t + 1);
    expect(evaluate(p, t)).toEqual(f);
    p.moves[0].effect.jam.enabled = false;
    expect(segments(p)).toEqual(before);
  });
  it("hits corrected markers exactly and falls back to the selected BPM", () => {
    const p = importPgn(blank(), "1. e4 e5");
    const e = p.moves[0].effect;
    e.jam.enabled = true;
    const start = segments(p)[0].finish;
    p.beats = [
      { id: "a", time: start + 0.2, enabled: true, accent: true },
      { id: "b", time: start + 0.61, enabled: true, accent: false },
      { id: "off", time: start + 0.4, enabled: false, accent: false },
    ];
    const a = evaluateBeatSpotlight(p, e, start + 0.2, start, [0.5, -0.5])!;
    expect(a.clock).toBe("markers");
    expect(a.pulse).toBeCloseTo(1);
    expect(a.beat).toBe(0);
    expect(
      evaluateBeatSpotlight(p, e, start + 0.3, start, [0.5, -0.5])!.pulse,
    ).toBeLessThan(1);
    expect(
      evaluateBeatSpotlight(p, e, start + 0.61, start, [0.5, -0.5])!.pulse,
    ).toBeCloseTo(1);
    e.jam.clock = "bpm";
    e.jam.bpm = 120;
    e.jam.offset = 0.1;
    const b = evaluateBeatSpotlight(p, e, start + 0.6, start, [0.5, -0.5])!;
    expect(b.clock).toBe("bpm");
    expect(b.pulse).toBeCloseTo(1);
    expect(
      evaluateBeatSpotlight(p, e, start - 0.001, start, [0, 0]),
    ).toBeNull();
    expect(
      evaluateBeatSpotlight(p, e, start + e.jam.duration, start, [0, 0]),
    ).toBeNull();
  });
  it("defaults legacy moves off and bounds zoom/focus at every output format", () => {
    const old: any = blank();
    delete old.defaults.jam;
    expect(parseProject(old).defaults.jam.enabled).toBe(false);
    const p = importPgn(blank(), "1. e4 e5");
    p.moves[0].effect.jam.enabled = true;
    const start = segments(p)[0].finish;
    for (const format of [
      "landscape",
      "vertical",
      "square",
      "square-in-vertical",
    ] as const) {
      const f = evaluate(p, start + 0.5, undefined, format);
      expect(Number.isFinite(f.camera.zoom)).toBe(true);
      expect(f.camera.zoom).toBeGreaterThan(0);
      const crop = shortsFraming(p, f.camera, 1080, 1920, f.jam!.envelope);
      expect(Math.abs(crop.x) + crop.halfX).toBeLessThanOrEqual(4);
    }
  });
});

it("alternates close and wider views on successive hits, with a punch option", () => {
  const p = importPgn(blank(), "1. e4 e5"),
    e = p.moves[0].effect;
  e.jam.enabled = true;
  e.jam.clock = "bpm";
  e.jam.bpm = 120;
  const start = segments(p)[0].finish;
  const inside = evaluateBeatSpotlight(p, e, start + 0.2, start, [0, 0])!;
  const outside = evaluateBeatSpotlight(p, e, start + 0.7, start, [0, 0])!;
  expect(inside.zoomLevel).toBeCloseTo(1);
  expect(outside.zoomLevel).toBeCloseTo(0.1);
  e.jam.rhythm = "punch";
  expect(
    evaluateBeatSpotlight(p, e, start + 0.5, start, [0, 0])!.zoomLevel,
  ).toBeCloseTo(1);
});

it("puts the flip landing and smooth spotlight on the same marker", () => {
  const p = importPgn(blank(), "1. Nf3 Nf6");
  const e = (p.moves[0].effect = effect("somersault"));
  const at = segments(p)[0].depart + 1;
  e.duration = landingDuration(e, segments(p)[0].depart, at)!;
  Object.assign(e.jam, {
    enabled: true,
    start: "landing",
    rhythm: "swell",
    attack: 0.07,
    release: 0.22,
  });
  p.beats = [{ id: "hit", time: at, enabled: true, accent: true }];
  const [s, next] = segments(p);
  const hit = evaluate(p, at);
  expect(s.land).toBeCloseTo(at);
  expect(hit.jam?.zoomLevel).toBeCloseTo(1);
  expect(hit.jam?.envelope).toBeCloseTo(1);
  expect(hit.camera.zoom).toBeGreaterThan(evaluate(p, at - 0.05).camera.zoom);
  expect(next.start).toBeCloseTo(spotlightStart(e, s) + e.jam.duration);
  expect(landingDuration(e, s.depart, s.depart - 0.1)).toBeNull();
});

it("samples the preset curve and steps onto the selected export frame grid", () => {
  const p = importPgn(blank(), "1. Nf3");
  const e = (p.moves[0].effect = effect("somersault"));
  const base = moveChannelSampler(p, 0, "rz", true);
  expect(base(e.landing / 2)).toBeCloseTo(180);
  expect(base(1)).toBeCloseTo(360);
  e.keys.rz = [{ at: 0, value: 112, ease: "linear" }];
  expect(moveChannelSampler(p, 0, "rz", false)(0.4)).toBeCloseTo(112);
  expect(stepFrame(10.01, 24, -1)).toBe(10);
  expect(stepFrame(10.01, 24, 1)).toBe(241 / 24);
});

it("keeps the polished capture payoff on the landing frame", () => {
  const p = importPgn(blank(), "1. e4 d5 2. exd5 Qxd5");
  const e = (p.moves[2].effect = animationPreset("flip"));
  const game = buildGame(p);
  const segment = segments(p)[2];
  expect(e.capture.exitAt).toBe(e.landing);
  expect(e.capture.impact).toBe(e.landing);
  expect(captureImpact(p, game, segment.land - 0.001).light).toBe(0);
  expect(captureImpact(p, game, segment.land + 0.001).light).toBeGreaterThan(
    0.1,
  );
  const pose = evaluate(p, segment.land, game).pieces.find(
    (piece) => piece.id === game.steps[2].pieceId,
  )!;
  expect(pose.scale).toBe(1);
  expect(Math.sin(pose.ry)).toBeCloseTo(0);
});

it("starts the polished finale pulse at landing and skips markers outside the music trim", () => {
  const p = importPgn(blank(), "1. e4");
  const e = (p.moves[0].effect = animationPreset("finale"));
  const [s] = segments(p);
  const start = spotlightStart(e, s);
  p.music.trimStart = 4;
  p.beats = [
    {
      id: "trimmed",
      time: s.land - 0.05,
      sourceTime: 3,
      enabled: true,
      accent: true,
    },
  ];
  expect(spotlightPeaks(p, e, start)[0].time).toBeCloseTo(s.land);
  expect(
    evaluateBeatSpotlight(p, e, s.land, start, [0, 0])?.zoomLevel,
  ).toBeCloseTo(1);
  p.beats = [{ ...p.beats[0], sourceTime: 5 }];
  expect(spotlightPeaks(p, e, start)[0].time).toBeCloseTo(s.land - 0.05);
});

it.each(presets)(
  "settles %s into the legal pose before the next frame",
  (preset) => {
    const p = importPgn(blank(), "1. e4 d5 2. exd5");
    const move = p.moves[2];
    move.effect = animationPreset(preset);
    const game = buildGame(p);
    const step = game.steps[2];
    const { depart, finish } = segments(p)[2];
    const start = evaluate(p, depart, game);
    const before = evaluate(p, finish - 0.0001, game);
    const settled = evaluate(p, finish, game);
    const mover = before.pieces.find(({ id }) => id === step.pieceId)!;
    const target = settled.pieces.find(({ id }) => id === step.pieceId)!;
    const captured = before.pieces.find(({ id }) => id === step.capturedId)!;
    expect(move.effect.motionStyle).toBe("polished");
    expect(start.pieces.find(({ id }) => id === step.pieceId)?.z).toBe(0);
    expect(mover.x).toBeCloseTo(target.x, 5);
    expect(mover.y).toBeCloseTo(target.y, 5);
    expect(mover.z).toBeCloseTo(0, 5);
    expect(mover.scale).toBeCloseTo(1, 5);
    for (const angle of [mover.rx, mover.ry, mover.rz]) {
      expect(Math.sin(angle / 2)).toBeCloseTo(0, 5);
    }
    expect(captured.opacity).toBeCloseTo(0, 5);
    expect(settled.pieces.some(({ id }) => id === step.capturedId)).toBe(false);
  },
);

it("smooths a late partial turn and fractional sway within the authored move", () => {
  const p = importPgn(blank(), "1. e4");
  const fx = (p.moves[0].effect = animationPreset("dramatic"));
  Object.assign(fx, {
    landing: 0.98,
    settle: 0.5,
    rotation: 220,
    sway: 22,
    cycles: 1.25,
  });
  for (const channel of ["ry", "rz"] as const) {
    const degrees = moveChannelSampler(p, 0, channel, true)(0.99999);
    expect(degrees - Math.round(degrees / 360) * 360).toBeCloseTo(0, 2);
  }
  fx.keys.ry = [{ at: 0, value: 92, ease: "linear" }];
  expect(moveChannelSampler(p, 0, "ry", false)(0.99)).toBeCloseTo(92);
});

it("keeps the beat zoom continuous at the hit and still peaks at the marker", () => {
  const p = blank();
  const fx = animationPreset("finale");
  fx.jam = { ...fx.jam, rhythm: "punch", offset: 0.2 };
  const zoom = (time: number) =>
    evaluateBeatSpotlight(p, fx, time, 0, [0, 0])?.zoomLevel;
  expect(zoom(0.2)).toBeCloseTo(1);
  expect(zoom(0.199)).toBeGreaterThan(0.99);
  expect(zoom(0.201)).toBeGreaterThan(0.99);
});

it("shows the feint and both sidewind bends before the legal landing", () => {
  const p = importPgn(blank(), "1. e4");
  let fx = (p.moves[0].effect = animationPreset("feint"));
  const travel = moveChannelSampler(p, 0, "travel", true);
  expect(travel(fx.landing * 0.14)).toBeGreaterThan(0.2);
  expect(travel(fx.landing * 0.3)).toBeCloseTo(0);
  expect(travel(fx.landing * 0.65)).toBeGreaterThan(0.5);
  expect(travel(fx.landing)).toBe(1);
  fx = p.moves[0].effect = animationPreset("sidewind");
  const x = moveChannelSampler(p, 0, "x", true);
  expect(x(fx.landing * 0.25)).toBeLessThan(x(0));
  expect(x(fx.landing * 0.75)).toBeGreaterThan(x(0));
  expect(x(fx.landing)).toBeCloseTo(x(0));
});

it.each(["feint", "sidewind"] as const)(
  "settles the %s lean and keeps its trail attached during keyed motion",
  (preset) => {
    const p = importPgn(blank(), "1. e4");
    const fx = (p.moves[0].effect = animationPreset(preset));
    fx.cycles = 1.4;
    fx.highlight.trail = true;
    const segment = segments(p)[0];
    const game = buildGame(p);
    const frame = (u: number) =>
      evaluate(p, segment.depart + fx.duration * u, game);
    const piece = (u: number) =>
      frame(u).pieces.find(({ id }) => id === game.steps[0].pieceId)!;
    expect(Math.abs(piece(fx.landing - 0.0001).rz)).toBeLessThan(0.00001);
    expect(piece(fx.landing).rz).toBeCloseTo(0);
    fx.keys.x = [
      { at: 0, value: 0.5, ease: "linear" },
      { at: 0.5, value: 1.5, ease: "linear" },
    ];
    const trail = frame(0.5).trail;
    expect(trail.at(-1)).toEqual([piece(0.5).x, piece(0.5).y]);
    expect(trail[0][0]).toBeGreaterThan(0.5);
    expect(trail[0][0]).toBeLessThan(1.3);
  },
);
