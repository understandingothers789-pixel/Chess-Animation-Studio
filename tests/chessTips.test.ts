import { describe, expect, it } from "vitest";
import { importPgn } from "../src/core/chess";
import {
  createChessTip,
  fullTipBoard,
  setTipLowerPanel,
  setTipText,
  tipCaption,
  tipCrop,
} from "../src/core/chessTips";
import { annotation } from "../src/core/annotations";
import { blank, projectSchema } from "../src/core/project";
import { compileStoryboard } from "../src/core/storyboard";
import {
  addManualLyrics,
  generateTranscriptCaptions,
} from "../src/core/transcripts";
import { evaluatePresentationFrame } from "../src/render/engine/presentation";

describe("Chess tips", () => {
  function draft(duration: 5 | 10 | 30, useMove = true, facecam = false) {
    const p = importPgn(blank(), "1. e4 e5 2. Nf3 Nc6");
    const tip = createChessTip(p, {
      moveId: useMove ? p.moves[2].id : undefined,
      duration,
      layout: { title: "", lowerPanel: facecam ? "facecam" : "lesson" },
      hook: "Can you develop with tempo?",
      explanation: "Bring the knight to its natural square.",
      takeaway: "Develop before you attack.",
    });
    return projectSchema.parse({
      ...p,
      format: "vertical",
      chessTips: tip.layout,
      storyboard: { shots: tip.shots, beats: [] },
    });
  }
  it("builds an exact, legal three-shot draft for each duration and supports a static position", () => {
    for (const seconds of [5, 10, 30] as const) {
      for (const useMove of [true, false]) {
        const p = draft(seconds, useMove);
        const compiled = compileStoryboard(p);
        expect(compiled.duration).toBe(seconds);
        expect(compiled.issues).toEqual([]);
        expect(compiled.shots).toHaveLength(3);
        expect(compiled.shots[1].shot.kind).toBe(
          useMove ? "move-range" : "position-hold",
        );
        expect(p.chessTips?.title).toBe(`${seconds}-SECOND CHESS TIPS`);
      }
    }
  });
  it("frames the OBS-style board and keeps the soundtrack captions clear of the facecam", () => {
    const p = draft(30, true, true);
    const hook = evaluatePresentationFrame(
      p,
      0,
      1080,
      1920,
      "vertical",
      "storyboard",
    );
    expect([
      hook.viewX,
      1920 - hook.viewY - hook.viewH,
      hook.viewW,
      hook.viewH,
    ]).toEqual([164, 334, 752, 752]);
    expect(hook.crop?.halfX).toBe(4);
    const landing = evaluatePresentationFrame(
      p,
      5.45,
      1080,
      1920,
      "vertical",
      "storyboard",
    );
    expect(landing.crop?.halfX).toBeCloseTo(2);
    const takeaway = evaluatePresentationFrame(
      p,
      23,
      1080,
      1920,
      "vertical",
      "storyboard",
    );
    expect(takeaway.crop?.halfX).toBe(1);
    expect(takeaway.p.annotations[0].y).toBeLessThan(334 / 1920);
    const lyrics = addManualLyrics(
      undefined,
      "storyboard",
      "Check here",
      5,
      6,
      30,
    );
    generateTranscriptCaptions(p, lyrics, 3, "standard");
    expect(p.storyboard.shots[1].annotations.at(-1)?.y).toBeGreaterThan(
      (1209 + 423) / 1920,
    );
    expect(
      evaluatePresentationFrame(p, 0, 1080, 1920, "vertical", "source").tip,
    ).toBeNull();
  });
  it("uses exact crop sizes and displayed pan endpoints without overshooting", () => {
    const rightTop = { zoom: 4, focusX: 100, focusY: 0 };
    expect(tipCrop(fullTipBoard)).toEqual({ x: 0, y: 0, halfX: 4, halfY: 4 });
    expect(tipCrop(rightTop)).toEqual({ x: 3, y: 3, halfX: 1, halfY: 1 });
    expect(tipCrop(rightTop, fullTipBoard, 0.5)).toEqual({
      x: 1.5,
      y: 1.5,
      halfX: 2.5,
      halfY: 2.5,
    });
  });
  it("edits legacy lesson text in place and leaves timed or manually positioned captions alone", () => {
    const project = draft(30);
    const shot = project.storyboard.shots[0];
    const legacy = shot.annotations[0];
    delete legacy.tipCaption;
    const other = annotation("caption", 2);
    other.y = 0.91;
    shot.annotations.push(other);
    setTipText(shot, "Look for a fork.", "lesson");
    expect(tipCaption(shot)?.id).toBe(legacy.id);
    setTipLowerPanel(project, "facecam");
    expect(shot.annotations[0]).toMatchObject({
      text: "Look for a fork.",
      tipCaption: true,
      y: 0.115,
    });
    expect(shot.annotations[1]).toMatchObject({ start: 2, y: 0.91 });
    setTipLowerPanel(project, "lesson");
    expect(legacy.y).toBe(0.736);
    expect(
      projectSchema.parse(project).storyboard.shots[0].annotations[0]
        .tipCaption,
    ).toBe(true);
  });
});
