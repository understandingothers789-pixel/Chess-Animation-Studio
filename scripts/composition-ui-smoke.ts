import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { spawn } from "node:child_process";
import { blank } from "../src/core/project";
import { importPgn } from "../src/core/chess";
import { titleShot, shotFromMove } from "../src/core/storyboard";
import { annotation } from "../src/core/annotations";
const fixture = importPgn(blank(), "1. e4 e5 2. Nf3 Nc6");
fixture.format = "vertical";
fixture.storyboard.shots = [
  shotFromMove(fixture, fixture.moves[0].id, "position-hold", "after"),
  titleShot(fixture, "Transition title", 1),
  shotFromMove(fixture, fixture.moves[3].id),
];
fixture.storyboard.shots[0].duration = 4;
fixture.storyboard.shots[2].duration = 1;
fixture.storyboard.shots[2].preHold = 0;
fixture.storyboard.shots[2].postHold = 0;
fixture.storyboard.shots[0].annotations = [0, 1, 2].map((i) => ({
  ...annotation("caption", 0),
  id: "text" + i,
  text: [
    "FIND THE WINNING MOVE",
    "White to move",
    "This bishop sacrifice wins the queen and ends the game",
  ][i],
  y: [0.15, 0.55, 0.8][i],
  end: 4,
  entrance: "none" as const,
  exit: "none" as const,
  layout: {
    ...annotation("caption", 0).layout,
    maxWidth: i === 2 ? 0.5 : 0.88,
    autoSize: false,
  },
}));
const audio: Record<string, string> = {};
fixture.annotations = [
  {
    ...annotation("caption", 0),
    id: "inherited",
    text: "Source-owned caption",
    y: 0.35,
    end: 60,
    entrance: "none",
    exit: "none",
  },
];
fixture.storyboard.shots[0].inheritAnnotations = true;
const evidenceDir =
  process.env.COMPOSITION_EVIDENCE_DIR ?? "docs/composition-033";
await fs.mkdir(evidenceDir, { recursive: true });
const port = process.env.COMPOSITION_PORT ?? "5194",
  origin = `http://127.0.0.1:${port}`;
const server = spawn(
  process.execPath,
  ["node_modules/vite/bin/vite.js", "--port", port, "--strictPort"],
  { stdio: "pipe" },
);
let browser;
let page: import("@playwright/test").Page | undefined;
try {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(origin)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
    args: [
      "--no-sandbox",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
  });
  page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error("Page error:", e.message);
  });
  page.setDefaultTimeout(90000);
  await page.addInitScript(
    ({ fixture, audio }) => {
      const w = window as any;
      w.__name = (f: any) => f;
      w.__stored = fixture;
      w.studio = {
        settings: async () => ({
          ffmpeg: "ffmpeg",
          stockfish: "",
          encoder: "software",
          tokenPresent: false,
        }),
        recent: async () => [],
        recover: async () => null,
        onAnalysis: () => () => {},
        onExport: () => () => {},
        autosave: async () => {},
        present: (s: any) => {
          w.__state = s;
        },
        assetStatus: async () => ({}),
        assetData: async (a: any) => audio[a.id],
        open: async () => ({
          project: structuredClone(w.__stored),
          path: "/test/duck.castudio",
        }),
        save: async (p: any) => {
          w.__stored = structuredClone(p);
          return "/test/duck.castudio";
        },
      };
    },
    { fixture, audio },
  );
  await page.goto(origin);
  await page.getByTitle("Open composition", { exact: true }).click();
  await expect(page.locator(".shot-card")).toHaveCount(3);
  await page.locator(".shot-card").first().click();
  const state = () => page!.evaluate(() => (window as any).__state.project);
  const settleGeometry = () =>
    page!.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
  async function exposedCaptionPoint(id: string) {
    const caption = page!.locator(`[data-annotation-id="${id}"]`);
    await expect(caption).toBeVisible();
    await settleGeometry();
    const point = await caption.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      const samples = [0.5, 0.2, 0.8, 0.05, 0.95];
      for (const row of samples) {
        for (const column of samples) {
          const x = bounds.left + bounds.width * column;
          const y = bounds.top + bounds.height * row;
          if (document.elementFromPoint(x, y) === element) return { x, y };
        }
      }
      return null;
    });
    return point;
  }
  const layer = page.locator('[data-annotation-id="text2"]');
  await expect(layer).toBeVisible();
  await page.locator('[data-annotation-id="source-inherited"]').click();
  await expect(
    page.getByText(
      /Text inherited from Source or an outgoing transition is read-only/,
    ),
  ).toBeVisible();
  assert.deepEqual((await state()).annotations, fixture.annotations);
  const pixelsBeforeSelection = await page
    .getByLabel("Chess composition preview", { exact: true })
    .evaluate((c: HTMLCanvasElement) => c.toDataURL());
  await layer.click();
  assert.equal(
    await page
      .getByLabel("Chess composition preview", { exact: true })
      .evaluate((c: HTMLCanvasElement) => c.toDataURL()),
    pixelsBeforeSelection,
    "Selection handles must not change composited/export pixels",
  );
  await expect(page.getByLabel("Shot caption", { exact: true })).toHaveValue(
    fixture.storyboard.shots[0].annotations[2].text,
  );
  await expect(layer).toHaveClass(/text-selected/);
  await expect(
    page.getByLabel("Shot caption", { exact: true }),
  ).toBeInViewport();
  await page.screenshot({ path: `${evidenceDir}/selected-layers.png` });
  console.log(
    "PASS: selection and inspector synchronization; source ownership is preserved",
  );
  // Source localization must replace only the inherited rendering, never its owner.
  await page.getByText("Inherited source text", { exact: true }).click();
  await page
    .getByRole("button", {
      name: "Make local copy: Source-owned caption",
      exact: true,
    })
    .click();
  const localCopy = (await state()).storyboard.shots[0].annotations.at(-1);
  assert.equal(localCopy.sourceAnnotationId, "inherited");
  await page.screenshot({ path: `${evidenceDir}/local-copy.png` });
  await expect(
    page.locator('[data-annotation-id="source-inherited"]'),
  ).toHaveCount(0);
  await expect(
    page.locator(`[data-annotation-id="${localCopy.id}"]`),
  ).toBeVisible();
  assert.deepEqual((await state()).annotations, fixture.annotations);
  await page.getByTitle("Undo", { exact: true }).click();
  await expect(
    page.locator('[data-annotation-id="source-inherited"]'),
  ).toBeVisible();
  await layer.click();
  const visiblePixels = await page
    .getByLabel("Chess composition preview", { exact: true })
    .evaluate((c: HTMLCanvasElement) => c.toDataURL());
  await page.getByLabel("Show text layer", { exact: true }).uncheck();
  await expect(layer).toHaveCount(0);
  assert.notEqual(
    await page
      .getByLabel("Chess composition preview", { exact: true })
      .evaluate((c: HTMLCanvasElement) => c.toDataURL()),
    visiblePixels,
  );
  await page.getByLabel("Show text layer", { exact: true }).check();
  await expect(layer).toBeVisible();
  await page.getByLabel("Lock text on canvas", { exact: true }).check();
  const locked = (await state()).storyboard.shots[0].annotations[2];
  await page.screenshot({ path: `${evidenceDir}/locked-layer.png` });
  await expect(
    page.getByLabel("Resize text width", { exact: true }),
  ).toHaveCount(0);
  const lb = (await layer.boundingBox())!;
  await page.mouse.move(lb.x + lb.width / 2, lb.y + lb.height / 2);
  await page.mouse.down();
  await page.mouse.move(lb.x + lb.width / 2 + 30, lb.y + lb.height / 2 + 20);
  await page.mouse.up();
  await layer.focus();
  await page.keyboard.press("ArrowLeft");
  assert.deepEqual((await state()).storyboard.shots[0].annotations[2], locked);
  await page.getByLabel("Lock text on canvas", { exact: true }).uncheck();
  await expect(
    page.getByLabel("Resize text width", { exact: true }),
  ).toBeVisible();
  console.log(
    "PASS: source localization and Undo, nondestructive visibility, canvas locks for drag/resize/keyboard",
  );
  const groupBefore = (await state()).storyboard.shots[0].annotations;
  await page
    .locator(".text-layer-list button")
    .filter({ hasText: "FIND THE WINNING MOVE" })
    .click({ modifiers: ["Shift"] });
  await page
    .locator(".text-layer-list button")
    .filter({ hasText: "White to move" })
    .click({ modifiers: ["Shift"] });
  await expect(page.locator(".text-selected")).toHaveCount(3);
  await expect(
    page.getByRole("toolbar", { name: "Text group layout" }),
  ).toBeVisible();
  await settleGeometry();
  await page.getByRole("button", { name: "Align left", exact: true }).click();
  await settleGeometry();
  const aligned = await page
    .locator(".text-selected")
    .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().left));
  assert(
    Math.max(...aligned) - Math.min(...aligned) < 2,
    "Measured left edges align",
  );
  await page.screenshot({ path: `${evidenceDir}/group-align.png` });
  await page
    .getByRole("button", { name: "Caption guides", exact: true })
    .click();
  await expect(
    page.getByLabel("Drag caption position", { exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Caption guides", exact: true })
    .click();
  await page.getByTitle("Undo", { exact: true }).click();
  assert.deepEqual(
    (await state()).storyboard.shots[0].annotations,
    groupBefore,
  );
  await settleGeometry();
  await page
    .getByRole("button", { name: "Distribute vertically", exact: true })
    .click();
  await settleGeometry();
  const distributed = await page.locator(".text-selected").evaluateAll((els) =>
    els
      .map((e) => {
        const r = e.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom };
      })
      .sort((a, b) => a.top - b.top),
  );
  assert(
    Math.abs(
      distributed[1].top -
        distributed[0].bottom -
        (distributed[2].top - distributed[1].bottom),
    ) < 2,
  );
  await page.getByTitle("Undo", { exact: true }).click();
  assert.deepEqual(
    (await state()).storyboard.shots[0].annotations,
    groupBefore,
  );
  await settleGeometry();
  const gb = (await layer.boundingBox())!;
  await page.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2);
  await page.mouse.down();
  await page.mouse.move(gb.x + gb.width / 2 + 10, gb.y + gb.height / 2 - 10, {
    steps: 6,
  });
  await page.mouse.up();
  const movedGroup = (await state()).storyboard.shots[0].annotations;
  for (let i = 1; i < 3; i++) {
    assert(
      Math.abs(
        movedGroup[i].x -
          groupBefore[i].x -
          (movedGroup[0].x - groupBefore[0].x),
      ) < 1e-6,
    );
    assert(
      Math.abs(
        movedGroup[i].y -
          groupBefore[i].y -
          (movedGroup[0].y - groupBefore[0].y),
      ) < 1e-6,
    );
  }
  assert.notEqual(movedGroup[0].x, groupBefore[0].x);
  await page.getByTitle("Undo", { exact: true }).click();
  assert.deepEqual(
    (await state()).storyboard.shots[0].annotations,
    groupBefore,
  );
  await layer.focus();
  await page.keyboard.press("ArrowRight");
  assert(
    (await state()).storyboard.shots[0].annotations[0].x > groupBefore[0].x,
  );
  await page.getByTitle("Undo", { exact: true }).click();
  assert.deepEqual(
    (await state()).storyboard.shots[0].annotations,
    groupBefore,
  );
  await layer.focus();
  await page.keyboard.press("Escape");
  await expect(page.locator(".text-selected")).toHaveCount(0);
  await layer.click();
  await settleGeometry();
  console.log(
    "PASS: group selection, measured alignment/distribution, common drag/nudge, one-step Undo and Escape",
  );
  const box = (await layer.boundingBox())!;
  const before = (await state()).storyboard.shots[0].annotations[2];
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    box.x + box.width / 2 + 20,
    box.y + box.height / 2 - 45,
    { steps: 8 },
  );
  await page.screenshot({ path: `${evidenceDir}/dragging.png` });
  await page.mouse.up();
  await expect
    .poll(async () => (await state()).storyboard.shots[0].annotations[2].y)
    .not.toBe(before.y);
  await page.getByTitle("Undo", { exact: true }).click();
  assert.deepEqual((await state()).storyboard.shots[0].annotations[2], before);
  await page.getByTitle("Redo", { exact: true }).click();
  await settleGeometry();
  console.log("PASS: drag transaction Undo and Redo");
  const handle = page.getByLabel("Resize text width", { exact: true });
  const hb = (await handle.boundingBox())!;
  const beforeResize = (await state()).storyboard.shots[0].annotations[2];
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + hb.width / 2 + 60, hb.y + hb.height / 2, {
    steps: 10,
  });
  const liveResize = (await state()).storyboard.shots[0].annotations[2];
  assert(liveResize.layout.maxWidth > beforeResize.layout.maxWidth);
  await page.mouse.up();
  const resized = (await state()).storyboard.shots[0].annotations[2];
  assert(resized.layout.maxWidth > before.layout.maxWidth);
  assert(
    Math.abs(resized.layout.maxWidth - 0.88) < 1e-10,
    "Resize is capped by the configured safe width",
  );
  assert.equal(resized.size, before.size);
  await page.screenshot({ path: `${evidenceDir}/resizing.png` });
  await page.getByTitle("Undo", { exact: true }).click();
  assert.deepEqual(
    (await state()).storyboard.shots[0].annotations[2],
    beforeResize,
  );
  await page.getByTitle("Redo", { exact: true }).click();
  assert.deepEqual((await state()).storyboard.shots[0].annotations[2], resized);
  // A wide text area containing short words must not collapse to word width
  // on the first pointer movement. The selected guide exposes the true area.
  const shortLayer = page.locator('[data-annotation-id="text1"]');
  const frame = (await page
    .getByLabel("Chess composition preview", { exact: true })
    .boundingBox())!;
  await page.mouse.click(frame.x + 2, frame.y + 2);
  await expect(page.locator(".text-selected")).toHaveCount(0);
  await expect(page.getByLabel("Shot caption", { exact: true })).toHaveCount(0);
  await shortLayer.focus();
  await page.keyboard.press("Enter");
  await expect(shortLayer).toHaveClass(/text-selected/);
  await expect(page.getByLabel("Shot caption", { exact: true })).toHaveValue(
    "White to move",
  );
  await settleGeometry();
  const shortBefore = (await state()).storyboard.shots[0].annotations[1];
  const shortHandle = (await handle.boundingBox())!;
  await page.mouse.move(
    shortHandle.x + shortHandle.width / 2,
    shortHandle.y + shortHandle.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    shortHandle.x + shortHandle.width / 2 - 8,
    shortHandle.y + shortHandle.height / 2,
    { steps: 4 },
  );
  await page.mouse.up();
  const shortAfter = (await state()).storyboard.shots[0].annotations[1];
  assert(
    Math.abs(
      shortAfter.layout.maxWidth -
        (shortBefore.layout.maxWidth - 16 / frame.width),
    ) < 0.005,
  );
  assert.equal(shortAfter.size, shortBefore.size);
  await page.screenshot({ path: `${evidenceDir}/short-text-width.png` });
  await page.getByTitle("Undo", { exact: true }).click();
  assert.deepEqual(
    (await state()).storyboard.shots[0].annotations[1],
    shortBefore,
  );
  for (const align of ["right", "left"] as const) {
    await page
      .getByLabel("Caption alignment", { exact: true })
      .selectOption(align);
    await settleGeometry();
    const edgeBefore = (await state()).storyboard.shots[0].annotations[1];
    await handle.hover();
    const edge = (await handle.boundingBox())!;
    const edgeFrame = (await page
      .getByLabel("Chess composition preview", { exact: true })
      .boundingBox())!;
    assert(
      edge.x + edge.width / 2 >= edgeFrame.x &&
        edge.x + edge.width / 2 <= edgeFrame.x + edgeFrame.width,
      "An off-frame wrapping edge must leave a reachable resize handle",
    );
    const dx = align === "right" ? -8 : 8;
    await page.mouse.move(edge.x + edge.width / 2, edge.y + edge.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      edge.x + edge.width / 2 + dx,
      edge.y + edge.height / 2,
      { steps: 4 },
    );
    await page.mouse.up();
    await expect
      .poll(async () => {
        const edgeAfter = (await state()).storyboard.shots[0].annotations[1];
        return Math.abs(
          edgeAfter.layout.maxWidth -
            (edgeBefore.layout.maxWidth - 8 / edgeFrame.width),
        );
      })
      .toBeLessThan(0.005);
    const edgeAfter = (await state()).storyboard.shots[0].annotations[1];
    assert(
      Math.abs(edgeAfter.x - (edgeBefore.x + dx / edgeFrame.width)) < 0.005,
    );
    await page.getByTitle("Undo", { exact: true }).click();
    assert.deepEqual(
      (await state()).storyboard.shots[0].annotations[1],
      edgeBefore,
    );
  }
  await page
    .getByLabel("Caption alignment", { exact: true })
    .selectOption("center");
  await layer.click();
  console.log(
    "PASS: live width resize, one-step Undo/Redo, short text area, empty selection and keyboard selection",
  );
  await layer.focus();
  await page.keyboard.press("ArrowLeft");
  const nudged = (await state()).storyboard.shots[0].annotations[2];
  assert(nudged.x < resized.x);
  await page
    .getByRole("button", { name: "Duplicate layer", exact: true })
    .click();
  await expect
    .poll(async () => (await state()).storyboard.shots[0].annotations.length)
    .toBe(4);
  const copyId = (await state()).storyboard.shots[0].annotations[3].id;
  const copyLayer = page.locator(`[data-annotation-id="${copyId}"]`);
  const cb = (await copyLayer.boundingBox())!,
    ob = (await layer.boundingBox())!;
  const left = Math.max(cb.x, ob.x),
    right = Math.min(cb.x + cb.width, ob.x + ob.width),
    top = Math.max(cb.y, ob.y),
    bottom = Math.min(cb.y + cb.height, ob.y + ob.height);
  assert(
    right > left && bottom > top,
    "Duplicate fixture must overlap for hit testing",
  );
  await page.mouse.click((left + right) / 2, (top + bottom) / 2);
  await expect(copyLayer).toHaveClass(/text-selected/);
  await page
    .getByLabel("Shot caption", { exact: true })
    .fill("Another editable layer");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByTitle("Open composition", { exact: true }).click();
  await page.locator(".shot-card").first().click();
  assert.equal(
    (await state()).storyboard.shots[0].annotations[3].text,
    "Another editable layer",
  );
  await page
    .getByRole("button", { name: "Caption guides", exact: true })
    .click();
  await page.screenshot({ path: `${evidenceDir}/safe-guides.png` });
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.screenshot({ path: `${evidenceDir}/narrow.png` });
  console.log(
    "PASS: resize, keyboard, duplicate, persistence and narrow layout",
  );
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.locator(".shot-card").nth(1).click();
  await page
    .getByLabel("Transition type", { exact: true })
    .selectOption("cross-dissolve");
  await page
    .getByLabel("Transition duration value", { exact: true })
    .fill("0.4");
  await page.getByLabel("Seek storyboard", { exact: true }).fill("4.2");
  await page.screenshot({
    path: `${evidenceDir}/transition-dissolve.png`,
  });
  await page
    .getByRole("button", { name: "Preview transition", exact: true })
    .click();
  await expect(
    page.getByLabel("Pause storyboard", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Pause storyboard", { exact: true }).click();
  await page.locator(".shot-card").nth(2).click();
  await page
    .getByLabel("Transition type", { exact: true })
    .selectOption("fade-through-black");
  await page.getByLabel("Seek storyboard", { exact: true }).fill("5.25");
  await page.screenshot({ path: `${evidenceDir}/transition-black.png` });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByTitle("Open composition", { exact: true }).click();
  assert.equal(
    (await state()).storyboard.shots[1].transition.type,
    "cross-dissolve",
  );
  await page
    .getByRole("main")
    .getByLabel("Output format", { exact: true })
    .selectOption("landscape");
  await page.screenshot({ path: `${evidenceDir}/landscape.png` });
  await page.getByLabel("UI scale", { exact: true }).selectOption("150");
  await page.screenshot({ path: `${evidenceDir}/scale150.png` });
  await page.getByLabel("UI scale", { exact: true }).selectOption("100");
  await page.locator(".shot-card").first().click();
  await page.getByLabel("Seek storyboard", { exact: true }).fill("0.5");
  await page
    .getByRole("main")
    .getByLabel("Output format", { exact: true })
    .selectOption("square");
  await page.getByLabel("Preview zoom", { exact: true }).fill("150");
  const zoomLayers = (await state()).storyboard.shots[0].annotations as {
    id: string;
    text: string;
  }[];
  let zoomSelection: (typeof zoomLayers)[number] | undefined;
  for (const candidate of zoomLayers) {
    const point = await exposedCaptionPoint(candidate.id);
    if (!point) continue;
    await page.mouse.click(point.x, point.y);
    zoomSelection = candidate;
    break;
  }
  assert.ok(zoomSelection, "Zoomed preview must expose an editable caption");
  await expect(page.getByLabel("Shot caption", { exact: true })).toHaveValue(
    zoomSelection.text,
  );
  await page.screenshot({ path: `${evidenceDir}/zoom-square.png` });
  await page.getByRole("button", { name: "Reset view", exact: true }).click();
  await page.getByRole("button", { name: "Full preview", exact: true }).click();
  const fullPoint = await exposedCaptionPoint("text0");
  assert.ok(fullPoint, "Fullscreen preview must expose the title caption");
  await page.mouse.click(fullPoint.x, fullPoint.y);
  await expect(page.locator('[data-annotation-id="text0"]')).toHaveClass(
    /text-selected/,
  );
  await page.screenshot({ path: `${evidenceDir}/fullscreen.png` });
  await page.keyboard.press("Escape");
  assert.deepEqual((await state()).annotations, fixture.annotations);
  assert.deepEqual((await state()).moves, fixture.moves);
  assert.deepEqual(errors, []);
  console.log(
    "PASS: multi-layer selection, live dragging, one-step Undo/Redo, resizing without font mutation, keyboard nudge, duplicate, persistence, source preservation",
  );
} catch (e) {
  await page
    ?.screenshot({ path: "test-results/composition-ui-failure.png" })
    .catch(() => {});
  throw e;
} finally {
  await browser?.close();
  server.kill();
}
