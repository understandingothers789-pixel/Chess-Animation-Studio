import { describe, expect, it } from "vitest";
import { annotation } from "../src/core/annotations";
import { importPgn } from "../src/core/chess";
import {
  fitGameDuration,
  gameDurationLimits,
} from "../src/core/fitGameDuration";
import { blank, projectSchema } from "../src/core/project";
import { duration, segments } from "../src/core/timeline";
import { evaluatePresentationFrame } from "../src/render/engine/presentation";
import { quickCaption } from "../src/core/transcripts";
import { formats, sizes } from "../src/core/project";

describe("Fit game to duration", () => {
  const game = () => importPgn(blank(), "1. e4 e5 2. Nf3 Nc6");
  it("fits equally sized clips and remaps board marks while keeping audio and captions on their own clock", () => {
    const p = game();
    p.moves[0].effect.jam.enabled = true;
    p.moves[0].effect.jam.beat = "music-beat";
    p.moves[1].effect.after.kind = "impact-streaks";
    p.moves[1].effect.after.beat = "music-beat";
    p.moves[2].effect.preMoveMeme = { asset: "gag", duration: 0.4 };
    p.moves[2].effect.landingBeat = "music-beat";
    p.moves[3].effect.hold = 2;
    const old = segments(p)[1];
    p.annotations = [
      { ...annotation("arrow", old.start), end: old.end },
      { ...annotation("caption", 2), end: 3 },
    ];
    for (const target of [30, 60, 12.75, gameDurationLimits(p).max]) {
      const next = fitGameDuration(p, target);
      const clips = segments(next);
      expect(duration(next)).toBeCloseTo(target, 7);
      for (const clip of clips)
        expect(clip.end - clip.start).toBeCloseTo(
          (target - p.lead - p.tail) / p.moves.length,
          7,
        );
      expect(next.annotations[0].start).toBeCloseTo(clips[1].start, 7);
      expect(next.annotations[0].end).toBeCloseTo(clips[1].end, 7);
      expect(next.annotations[1]).toBe(p.annotations[1]);
      expect(next.music).toBe(p.music);
      expect(next.moves[0].effect.jam).toMatchObject({
        enabled: true,
        beat: null,
      });
      expect(next.moves[1].effect.after).toMatchObject({
        kind: "impact-streaks",
        beat: null,
      });
      expect(next.moves[2].effect.preMoveMeme?.asset).toBe("gag");
      expect(next.moves[2].effect.landingBeat).toBeNull();
      expect(projectSchema.safeParse(next).success).toBe(true);
    }
    expect(p.moves[2].effect.landingBeat).toBe("music-beat");
  });

  it("validates minimum effect lengths and honors the timing lock until explicitly included", () => {
    const p = game();
    p.moves[0].effect.locked = true;
    p.moves[0].effect.jam.enabled = true;
    const { min } = gameDurationLimits(p);
    expect(() => fitGameDuration(p, 30)).toThrow(/timing-locked/);
    expect(() => fitGameDuration(p, min - 0.01, true)).toThrow(
      /Choose a duration/,
    );
    const next = fitGameDuration(p, min, true);
    expect(duration(next)).toBeCloseTo(min, 7);
    expect(next.moves[0].effect.locked).toBe(true);
  });
});

it("reserves outside-board caption room in each output format only when enabled", () => {
  const p = importPgn(blank(), "1. e4 e5");
  const above = quickCaption(0, 3, "above");
  const below = quickCaption(0, 3, "below");
  for (const format of formats) {
    const [w, h] = sizes[format];
    const before = evaluatePresentationFrame(p, 0, w, h, format);
    const next = {
      ...p,
      layouts: {
        ...p.layouts,
        [format]: { ...p.layouts[format], captionBands: true },
      },
    };
    const frame = evaluatePresentationFrame(next, 0, w, h, format);
    expect(before.captionBands).toBe(false);
    expect(frame.captionBands).toBe(true);
    expect(1 - (frame.viewY + frame.viewH) / h).toBeGreaterThan(above.y);
    expect(1 - frame.viewY / h).toBeLessThan(below.y);
  }
});
