import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { _electron, chromium, expect } from "@playwright/test";

const source = path.dirname(fileURLToPath(import.meta.url));
const evidence = path.resolve(
  process.env.OBS_BOARD_EVIDENCE ?? "test-results/obs-board",
);
await mkdir(evidence, { recursive: true });
const electron = process.env.OBS_BOARD_TEST_ELECTRON === "1";
const standalone = path.join(source, "obs-chess-board.html");
const temporary = electron
  ? await mkdtemp(path.join(os.tmpdir(), "obs-board-test-"))
  : null;
const shell = temporary && path.join(temporary, "main.cjs");
const nativeDownload = temporary && path.join(temporary, "download");
if (shell)
  await writeFile(
    shell,
    `const {app,BrowserWindow,session}=require("electron");
  const fs=require("node:fs");
  const destination=${JSON.stringify(nativeDownload)};
  app.setPath("userData", ${JSON.stringify(temporary)});
  app.whenReady().then(()=> {
    session.defaultSession.on("will-download", (_event, item) => {
      item.setSavePath(destination);
      item.once("done", (_event, state) => fs.writeFileSync(destination + ".state", state));
    });
    const window=new BrowserWindow({width:1366,height:840});
    void window.loadFile(${JSON.stringify(standalone)});
  });`,
  );
const desktop = shell
  ? await _electron.launch({
      args: [
        shell,
        ...(process.platform === "linux" ? ["--no-sandbox"] : []),
        ...(process.platform === "linux" && !process.env.DISPLAY
          ? ["--ozone-platform=headless"]
          : []),
      ],
    })
  : null;
const browser = desktop
  ? null
  : await chromium.launch({
      ...(process.env.CHROMIUM_PATH
        ? { executablePath: process.env.CHROMIUM_PATH }
        : {}),
      args: ["--no-sandbox"],
    });
const context =
  desktop?.context() ??
  (await browser.newContext({
    offline: true,
    viewport: { width: 1366, height: 768 },
    acceptDownloads: true,
  }));
const network = [],
  errors = [];
context.on("request", (request) => {
  if (/^https?:/.test(request.url())) network.push(request.url());
});
context.on("page", (page) =>
  page.on("pageerror", (error) => errors.push(error.message)),
);
const page = desktop ? await desktop.firstWindow() : await context.newPage();
await context.setOffline(true);
await page.setViewportSize({ width: 1366, height: 768 });
page.on("dialog", (dialog) => dialog.accept());
const button = (name) => page.getByRole("button", { name, exact: true });
const board = page.locator(".board");
const moves = page.locator(".move-list");
const tile = (square) =>
  page.getByRole("button", { name: "Square " + square, exact: true });
const boardFen = /4q1k1\/5p1p\/8\/7N/;
async function position(fen) {
  await button("Paste FEN or PGN").click();
  await page.getByLabel("Position or game text").fill(fen);
  await button("Load position or game").click();
}
async function dragBoard(start, end, mouseButton = "right", beforeRelease) {
  await board.scrollIntoViewIfNeeded();
  const from = await tile(start).boundingBox();
  const to = await tile(end).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down({ button: mouseButton });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2);
  await beforeRelease?.();
  await page.mouse.up({ button: mouseButton });
}
async function download(name, filename) {
  const destination = path.join(evidence, filename);
  if (nativeDownload) {
    await rm(nativeDownload, { force: true });
    await rm(nativeDownload + ".state", { force: true });
    await button(name).click();
    await expect
      .poll(() => readFile(nativeDownload + ".state", "utf8").catch(() => ""))
      .toBe("completed");
    await writeFile(destination, await readFile(nativeDownload));
  } else {
    const event = page.waitForEvent("download");
    await button(name).click();
    await (await event).saveAs(destination);
  }
  return destination;
}
async function capture() {
  const opened = desktop
    ? desktop.waitForEvent("window")
    : page.waitForEvent("popup");
  await button("Open capture view").click();
  const popup = await opened;
  await expect(popup).toHaveTitle("OBS Chess Board — Capture");
  await expect(popup.locator(".board")).toBeVisible();
  return popup;
}
try {
  if (!desktop) await page.goto(pathToFileURL(standalone).href);
  await expect(
    page.getByRole("heading", { name: "The knight fork", exact: true }),
  ).toBeVisible();
  await expect(board).toHaveAttribute("data-fen", boardFen);
  await expect(board.locator('[data-square][tabindex="0"]')).toHaveCount(1);

  await expect(board.locator('[data-piece="h5"]')).toHaveAttribute(
    "data-piece-set",
    "Neo",
  );
  await expect(board.locator('[data-piece="h5"] img')).toHaveAttribute(
    "src",
    /^data:image\/png/,
  );
  const size = await board.boundingBox();
  assert(size && size.width >= 450 && size.height === size.width);
  await page.screenshot({ path: path.join(evidence, "editor.png") });

  const popup = await capture();
  await expect(popup.getByRole("button")).toHaveCount(0);
  await expect(popup.locator(".board")).toHaveAttribute("data-fen", boardFen);
  await popup.screenshot({ path: path.join(evidence, "capture-start.png") });
  await button("Reveal hint").click();
  await expect(popup.locator('[data-mark="arrow"]')).toHaveCount(1);
  await popup.screenshot({ path: path.join(evidence, "capture-hint.png") });
  await page.keyboard.press("ArrowRight");
  await expect(board).toHaveAttribute("data-fen", /5p1p\/5N2/);
  await expect(popup.locator(".board")).toHaveAttribute(
    "data-fen",
    /5p1p\/5N2/,
  );
  await button("Flip board").click();
  await expect(tile("h1")).toBeVisible();
  assert.equal(
    await page
      .locator(".board-grid button")
      .first()
      .getAttribute("data-square"),
    "h1",
  );
  const popupFirst = popup.locator(".board-grid > div").first();
  await expect(popupFirst.locator(".rank")).toHaveText("1");
  await button("Flip board").click();
  await expect(popupFirst.locator(".rank")).toHaveText("8");
  await popup.screenshot({ path: path.join(evidence, "capture-landing.png") });

  // Every Shorts layer is independent of the existing flip, hint and GIF.
  await button("Countdown").click();
  await page.getByLabel("Countdown length").selectOption("2");
  await page.getByLabel("Top caption until landing").fill("Find the fork");
  await expect(popup.locator("[data-countdown]")).toHaveText("2");
  await expect(popup.locator('[data-caption-slot="top"]')).toHaveText(
    "Find the fork",
  );
  await expect(popup.locator(".media-overlay, [data-mark=arrow]")).toHaveCount(
    0,
  );
  await button("Comet").click();
  await button("Attacks").click();
  await button("Badge").click();
  await button("Badge ??").click();
  await page.getByLabel("Reveal duration").selectOption("1800");
  await button("See landing").click();
  for (const view of [board, popup.locator(".board")]) {
    await expect(
      view.locator('[data-line="f6-g8"],[data-line="f6-e8"]'),
    ).toHaveCount(2);
    await expect(view.locator("[data-badge]")).toHaveText("??");
  }
  await expect(popup.locator('[data-caption-slot="top"]')).toHaveCount(0);
  await button("Flip board").click();
  await expect(popup.locator("[data-badge]")).toHaveAttribute(
    "transform",
    /translate\(2.94 5.06\)/,
  );
  await button("Flip board").click();
  await button("Inspect Comet trail").click();
  await expect(popup.locator("[data-comet]")).toHaveCount(1);
  await page.getByLabel("Seek selected move").fill("2200");
  await expect(popup.locator(".media-overlay")).toHaveCount(1);
  await expect(popup.locator('[data-mark="arrow"]')).toHaveCount(1);
  const shortsSaved = await download(
    "Save project",
    "timed-fork.obsboard.json",
  );
  const timedFork = JSON.parse(await readFile(shortsSaved));
  assert.equal(timedFork.nodes[1].motion.preset, "Flip");
  assert.equal(timedFork.nodes[1].motion.before, 720);
  assert.equal(timedFork.nodes[1].motion.shorts.badge, "??");
  await page.getByLabel("Open board project file").setInputFiles(shortsSaved);
  await expect(page.locator(".notice")).toHaveText("Project opened.");
  await button("See landing").click();
  await expect(popup.locator("[data-badge]")).toHaveText("??");
  await button("Countdown").click();
  await button("Comet").click();
  await button("Attacks").click();
  await button("Badge").click();
  await expect(page.getByLabel("Seek selected move")).toHaveAttribute(
    "max",
    "2650",
  );
  await button("Stop").click();

  await button("Marks & effects").click();
  await page.getByLabel("Main motion").selectOption("Zoom");
  await expect(board.locator(".moving-piece")).toHaveCount(1);
  await expect(popup.locator(".moving-piece")).toHaveCount(1);
  await page.getByLabel("Main motion").selectOption("Flip");
  await page
    .locator("summary")
    .filter({ hasText: "Fine-tune timing and motion" })
    .click();
  await page.getByLabel("Travel duration (ms)").fill("2000");
  await button("Play this move").click();
  await expect(popup.locator(".moving-piece")).toHaveCount(1);
  const stage = popup.locator(".capture-stage");
  await expect(stage).toHaveAttribute("data-playing", "true");
  await button("Pause").evaluate((control) => control.click());
  await expect(stage).toHaveAttribute("data-playing", "false");
  const pausedAt = await stage.getAttribute("data-time-ms");
  await popup.waitForTimeout(200);
  assert.equal(await stage.getAttribute("data-time-ms"), pausedAt);
  await button("Stop").click();

  await page.getByLabel("Add overlay image").setInputFiles({
    name: "fork.gif",
    mimeType: "",
    buffer: await readFile(path.join(source, "fork.gif")),
  });
  const newOverlay = page.locator(".layer-list details").filter({
    has: page.locator("summary").filter({ hasText: /^fork\.gif/i }),
  });
  await newOverlay.locator("summary").click();
  await newOverlay.getByLabel("Overlay duration (ms)").fill("620");
  await newOverlay.getByLabel("Loop GIF").uncheck();
  await page.getByLabel("Seek selected move").fill("220");
  await expect(popup.locator(".media-overlay")).toHaveCount(2);
  const overlay = popup.locator(".media-overlay img").first();
  await expect(overlay).toHaveAttribute("src", /^data:image\/png/);
  const frameHash = async () =>
    createHash("sha256")
      .update((await overlay.getAttribute("src")) ?? "")
      .digest("hex");
  const laterGif = await frameHash();
  await popup.evaluate(() => {
    window.lastSeekMessage = null;
    const listener = (event) => {
      if (
        event.data?.type !== "obs-board-state" ||
        event.data.update?.transport?.at !== 90
      )
        return;
      window.removeEventListener("message", listener);
      window.lastSeekMessage = {
        changes: Object.keys(event.data.update.project.changes ?? {}),
        snapshot: !!event.data.update.project.snapshot,
        bytes: JSON.stringify(event.data).length,
      };
    };
    window.addEventListener("message", listener);
  });
  await page.getByLabel("Seek selected move").fill("90");
  await expect.poll(frameHash).not.toBe(laterGif);
  await expect
    .poll(() => popup.evaluate(() => window.lastSeekMessage?.bytes ?? 0))
    .toBeGreaterThan(0);
  const seekMessage = await popup.evaluate(() => window.lastSeekMessage);
  assert.deepEqual(seekMessage.changes, []);
  assert.equal(seekMessage.snapshot, false);
  assert(seekMessage.bytes < 500);
  await page.getByLabel("Seek selected move").fill("220");
  await expect.poll(frameHash).toBe(laterGif);
  await popup.screenshot({ path: path.join(evidence, "capture-overlay.png") });
  await button("Stop").click();

  await page.getByLabel("Seek selected move").fill("3700");
  await page.getByLabel("After hold (ms)").fill("0");
  await expect(popup.locator(".capture-stage")).toHaveAttribute(
    "data-time-ms",
    "3100",
  );
  await expect(popup.locator(".board")).toHaveAttribute(
    "data-fen",
    /4q1k1\/5p1p\/5N2/,
  );
  await button("Stop").click();

  // The sample already has a timed h5–f6 arrow. A board gesture adds a position mark separately.
  await dragBoard("h5", "f6");
  await expect(popup.locator('[data-mark="arrow"]')).toHaveCount(1);
  await page.getByLabel("Seek selected move").fill("300");
  await expect(popup.locator('[data-mark="arrow"]')).toHaveCount(1);
  await button("Stop").click();
  await dragBoard("h5", "f6");
  await expect(popup.locator('[data-mark="arrow"]')).toHaveCount(0);

  await dragBoard("f6", "e8");
  await expect(popup.locator('[data-mark="arrow"]')).toHaveCount(1);
  await button("Undo").click();
  await expect(popup.locator('[data-mark="arrow"]')).toHaveCount(0);
  await button("Redo").click();
  await expect(popup.locator('[data-mark="arrow"]')).toHaveCount(1);

  const saveAs = await download("Save project", "roundtrip.obsboard.json");
  const savedProject = JSON.parse(await readFile(saveAs, "utf8"));
  assert.equal(savedProject.nodes[1].overlays.length, 2);
  assert(
    savedProject.nodes[1].marks.some(
      (mark) => mark.phase === "Before move" && mark.from === "h5",
    ),
  );
  assert(
    savedProject.assets.every((asset) =>
      asset.data.startsWith("data:image/gif;base64,"),
    ),
  );

  await position("4q1k1/5p1p/8/7N/8/8/5PPP/6K1 w - - 0 1");
  await button("Moves & puzzle").click();
  await tile("h5").click();
  await tile("f6").click();
  await expect(moves.getByText("Nf6+", { exact: true })).toBeVisible();
  await button("First position").click();
  await tile("h5").click();
  await tile("g7").click();
  await expect(moves.getByText("Ng7", { exact: true })).toBeVisible();
  await button("First position").click();
  await button("Nf6+").click();
  await expect(moves.getByText("Nf6+", { exact: true })).toBeVisible();
  const pgnPath = await download("Export PGN", "position.pgn");
  assert.match(await readFile(pgnPath, "utf8"), /\[FEN "4q1k1/);

  await page.getByLabel("Open board project file").setInputFiles(saveAs);
  await expect(
    page.getByRole("heading", { name: "The knight fork", exact: true }),
  ).toBeVisible();
  await expect(popup.locator('[data-mark="arrow"]')).toHaveCount(1);
  const timeline = await page.evaluate(() =>
    window.obsChessBoard.getTimeline(),
  );
  assert.equal(timeline.moves.length, 3);
  await page.evaluate(() => window.obsChessBoard.renderAt(280));
  await expect(popup.locator(".media-overlay")).toHaveCount(2);
  await popup.close();
  await expect(button("Open capture view")).toBeVisible();
  const reopened = await capture();
  await expect(reopened.locator(".media-overlay")).toHaveCount(2);
  await button("Board only").click();
  await expect(
    page.getByRole("heading", { name: "OBS Chess Board" }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("heading", { name: "OBS Chess Board" }),
  ).toBeVisible();
  await position("4k3/8/8/8/8/8/8/4K2R w K - 0 1");
  await tile("e1").click();
  await tile("g1").click();
  await expect(board).toHaveAttribute("data-fen", /5RK1 b/);
  await expect(reopened.locator(".board")).toHaveAttribute(
    "data-fen",
    /5RK1 b/,
  );

  await position("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1");
  await tile("e5").click();
  await tile("d6").click();
  await expect(board).toHaveAttribute("data-fen", /3P4\/8\/8/);

  await position("4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
  await tile("a7").click();
  await tile("a8").click();
  await button("Knight").click();
  await expect(board).toHaveAttribute("data-fen", /^N3k3\/8/);

  await position('[Event "Reaction demo"]\n\n1. e4 e5 2. Nf3 *');
  await button("Next position").click();
  await button("Marks & effects").click();
  await page.getByRole("link", { name: "Reaction GIFs", exact: true }).click();
  await page.getByText("Browse reaction GIFs", { exact: true }).click();
  await expect(page.locator(".reaction-card")).toHaveCount(8);
  await expect(button("Add Flagged GIF")).toBeInViewport();
  await page
    .getByRole("button", { name: "Add Oh no, my queen GIF", exact: true })
    .click();
  await expect(reopened.locator(".media-overlay")).toHaveCount(1);
  assert.equal(
    await reopened.locator(".media-overlay").evaluate((el) => el.style.left),
    "50%",
  );
  assert.equal(
    await reopened.locator(".media-overlay").evaluate((el) => el.style.top),
    "75%",
  );
  await expect(reopened.locator(".media-overlay img")).toHaveAttribute(
    "src",
    /^data:image\/png/,
  );
  await page.screenshot({ path: path.join(evidence, "reaction-library.png") });
  await reopened.screenshot({
    path: path.join(evidence, "capture-reaction.png"),
  });

  await page.getByLabel("Main motion").selectOption("Ghost trail");
  await expect(reopened.locator(".ghost-piece")).toHaveCount(3);
  for (const effect of [
    "Board ripple",
    "Impact streaks",
    "Target lock",
    "Capture sparks",
    "Spotlight",
    "Confetti",
  ]) {
    await page.getByLabel("Follow-up effect").selectOption(effect);
    const accent = reopened.locator(`[data-follow-effect="${effect}"]`);
    await expect(accent).toBeVisible();
    if (effect === "Board ripple") {
      assert((await accent.locator("rect").count()) > 1);
      await reopened.screenshot({
        path: path.join(evidence, "capture-ripple.png"),
      });
    }
  }
  await page
    .locator("summary")
    .filter({ hasText: "Fine-tune timing and motion" })
    .click();
  await page.getByLabel("Follow-up color").fill("#65cdec");
  await page.getByLabel("Follow-up spread").fill("1.6");
  await page.getByRole("link", { name: "Reaction GIFs", exact: true }).click();
  await button("Add Brilliant !! GIF").click();
  await expect(reopened.locator(".media-overlay")).toHaveCount(1);
  assert.equal(
    await reopened.locator(".media-overlay").evaluate((el) => el.style.top),
    "50%",
  );
  await page.getByLabel("Seek selected move").fill("1000");
  await expect(reopened.locator(".media-overlay")).toHaveCount(0);

  const reactionSave = await download(
    "Save project",
    "reactions.obsboard.json",
  );
  const reactionProject = JSON.parse(await readFile(reactionSave, "utf8"));
  const authoredMove = reactionProject.nodes[1];
  assert.equal(authoredMove.motion.before, 220);
  assert.equal(authoredMove.motion.preset, "Ghost trail");
  assert.equal(authoredMove.motion.follow, "Confetti");
  assert.equal(authoredMove.motion.accentColor, "#65cdec");
  assert.equal(authoredMove.motion.accentSpread, 1.6);
  assert.deepEqual(
    authoredMove.overlays.map(({ square, phase }) => [square, phase]),
    [
      ["start", "Before move"],
      ["end", "On landing"],
    ],
  );
  assert.equal(reactionProject.assets.length, 2);

  await page.getByLabel("Open board project file").setInputFiles(reactionSave);
  await expect(page.locator(".notice")).toHaveText("Project opened.");
  const landingMs =
    Math.max(authoredMove.motion.before, 700) +
    authoredMove.motion.travel +
    160;
  await page.evaluate((ms) => window.obsChessBoard.renderAt(ms), landingMs);
  await expect(reopened.locator(".media-overlay")).toHaveCount(1);
  const visualEffect = reopened.locator('[data-follow-effect="Confetti"]');
  await expect(visualEffect).toBeVisible();
  const savedFrame = await visualEffect.innerHTML();
  await page.evaluate(() => window.obsChessBoard.renderAt(200));
  await expect(visualEffect).toHaveCount(0);
  await page.evaluate((ms) => window.obsChessBoard.renderAt(ms), landingMs);
  await expect(visualEffect).toBeVisible();
  assert.equal(await visualEffect.innerHTML(), savedFrame);

  await button("Appearance").click();
  await expect(page.getByLabel("Piece set", { exact: true })).toHaveValue(
    "Neo",
  );
  await page.getByLabel("Piece set", { exact: true }).selectOption("Cburnett");
  await page
    .getByLabel("Black piece set", { exact: true })
    .selectOption("Merida");
  await button("Close").click();
  await expect(reopened.locator('[data-piece="b1"]')).toHaveAttribute(
    "data-piece-set",
    "Cburnett",
  );

  const opera =
    '[Event "The Opera Game"]\n\n1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0';
  await position(opera);
  await expect(
    page.getByRole("heading", { name: "The Opera Game", exact: true }),
  ).toBeVisible();
  await expect(board.locator('[data-piece="b1"]')).toHaveAttribute(
    "data-piece-set",
    "Cburnett",
  );
  await expect(reopened.locator('[data-piece="b8"]')).toHaveAttribute(
    "data-piece-set",
    "Merida",
  );
  const currentMove = moves.locator('[aria-current="step"]');
  const moveOne = moves.locator('[data-move-number="1"]');
  await expect(moveOne.getByRole("button")).toHaveText(["e4", "e5"]);
  await moveOne.getByRole("button", { name: "e5", exact: true }).click();
  await expect(currentMove).toHaveText("e5");
  await expect(reopened.locator(".board")).toHaveAttribute(
    "data-fen",
    /4p3\/4P3/,
  );
  await board.hover();
  await page.mouse.wheel(0, 100);
  await expect(currentMove).toHaveText("Nf3");
  await page.mouse.wheel(0, -100);
  await expect(currentMove).toHaveText("e5");
  await page.mouse.wheel(0, -100);
  await expect(currentMove).toHaveText("e4");
  await expect(reopened.locator(".board")).toHaveAttribute(
    "data-fen",
    /4P3\/8\/PPPP1PPP/,
  );
  await page.waitForTimeout(85);
  await board.evaluate((node) => {
    for (let index = 0; index < 5; index++) {
      node.dispatchEvent(
        new WheelEvent("wheel", {
          deltaY: 10,
          cancelable: true,
          bubbles: true,
        }),
      );
    }
  });
  await expect(currentMove).toHaveText("e5");
  assert.equal(
    await board.evaluate((node) =>
      node.dispatchEvent(
        new WheelEvent("wheel", {
          deltaY: 100,
          ctrlKey: true,
          cancelable: true,
          bubbles: true,
        }),
      ),
    ),
    true,
  );
  await expect(currentMove).toHaveText("e5");

  await reopened
    .locator(".board")
    .dispatchEvent("wheel", { deltaY: 100, cancelable: true, bubbles: true });
  await expect(currentMove).toHaveText("Nf3");
  await expect(reopened.locator('[data-piece="f3"]')).toHaveAttribute(
    "data-piece-set",
    "Cburnett",
  );

  await button("Last position").click();
  await expect(currentMove).toHaveText("Rd8#");
  await expect
    .poll(() => moves.evaluate((list) => list.scrollTop))
    .toBeGreaterThan(100);
  assert(
    await moves.evaluate(
      (list) =>
        list.querySelector('[aria-current="step"]').getBoundingClientRect()
          .bottom <=
        list.getBoundingClientRect().bottom + 1,
    ),
  );
  await board.hover();
  await page.mouse.wheel(0, 100);
  await expect(currentMove).toHaveText("Rd8#");
  await button("First position").click();
  await expect(currentMove).toHaveText("Starting position");
  await expect.poll(() => moves.evaluate((list) => list.scrollTop)).toBe(0);

  await button("Move panel left").click();
  const sidebar = page.getByRole("complementary", {
    name: "Board tools and move list",
  });
  assert((await sidebar.boundingBox()).x < (await board.boundingBox()).x);
  await button("Appearance").click();
  await page.getByLabel("Piece set", { exact: true }).selectOption("Neo");
  await button("Close").click();
  await moveOne.getByRole("button", { name: "e4", exact: true }).click();
  await expect(reopened.locator('[data-piece="e4"]')).toHaveAttribute(
    "data-piece-set",
    "Neo",
  );
  await expect(reopened.locator('[data-piece="b8"]')).toHaveAttribute(
    "data-piece-set",
    "Merida",
  );
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: path.join(evidence, "pgn-navigation.png") });
  await button("Marks & effects").click();
  await dragBoard("e4", "e5");
  await page
    .locator(".layer-list summary")
    .filter({ hasText: "arrow e4" })
    .click();
  await page.getByLabel("Mark timing").selectOption("After move");
  await page
    .locator("summary")
    .filter({ hasText: "Fine-tune timing and motion" })
    .click();
  await page.getByLabel("After hold (ms)").fill("0");
  await page
    .getByRole("region", { name: "Move timeline" })
    .getByRole("button", { name: /^After move/ })
    .click();
  await expect(reopened.locator('[data-mark="arrow"]')).toHaveCount(1);
  await button("Stop").click();
  await button("Play this move").click();
  const captureStage = reopened.locator(".capture-stage");
  await expect(captureStage).toHaveAttribute("data-playing", "true");
  await expect(captureStage).toHaveAttribute("data-playing", "false");
  const finishedAt = await captureStage.getAttribute("data-time-ms");
  await page.getByLabel("After hold (ms)").fill("1000");
  await expect(captureStage).toHaveAttribute("data-time-ms", finishedAt);
  await expect(button("Resume playback")).toBeVisible();
  await expect(captureStage).toHaveAttribute("data-playing", "false");
  await button("Stop").click();
  const styleSave = await download("Save project", "style-mix.obsboard.json");
  await page.getByLabel("Open board project file").setInputFiles(styleSave);
  await expect(page.locator(".notice")).toHaveText("Project opened.");
  await expect(board.locator('[data-piece="e4"]')).toHaveAttribute(
    "data-piece-set",
    "Neo",
  );
  await expect(board.locator('[data-piece="b8"]')).toHaveAttribute(
    "data-piece-set",
    "Merida",
  );

  await position("4k3/8/8/8/4N3/8/8/6K1 w - - 0 1");
  await tile("e4").click();
  await tile("f6").click();
  await button("Marks & effects").click();
  await expect(page.getByLabel("New meme style")).toHaveValue("replace");
  await page
    .getByLabel("Add overlay image")
    .setInputFiles(path.join(source, "fork.gif"));
  const captureBoard = reopened.locator(".board");
  const replaceOverlay = captureBoard.locator(
    '[data-overlay-mode="replace"][data-overlay-square="e4"]',
  );
  const sourcePiece = captureBoard.locator('[data-piece="e4"]');
  await expect(replaceOverlay).toBeVisible();
  await expect(sourcePiece).toHaveCSS("opacity", "0");
  await expect(board.locator('[data-piece="e4"]')).toHaveCSS("opacity", "0");
  assert.equal(await replaceOverlay.evaluate((el) => el.style.width), "12.5%");
  await expect(replaceOverlay.locator("img")).toHaveAttribute(
    "src",
    /^data:image\/png/,
  );
  await reopened.screenshot({ path: path.join(evidence, "meme-replace.png") });
  await page
    .locator("summary")
    .filter({ hasText: "Fine-tune timing and motion" })
    .click();
  await expect(page.getByLabel("Before hold (ms)")).toHaveValue("220");
  await page.getByLabel("Before hold (ms)").fill("0");
  await expect(page.getByLabel("Before hold (ms)")).toHaveValue("0");
  await expect(
    page.getByText("Meme extends the total before-move hold to 0.46 s."),
  ).toBeVisible();

  await page.getByLabel("Seek selected move").fill("460");
  await expect(replaceOverlay).toHaveCount(0);
  await expect(sourcePiece).toHaveCSS("opacity", "1");
  await expect(sourcePiece).toHaveClass(/moving-piece/);
  await page.getByLabel("Seek selected move").fill("880");
  await expect(captureBoard.locator('[data-piece="f6"]')).toHaveCSS(
    "opacity",
    "1",
  );

  const originalMeme = page.locator(".layer-list details").filter({
    has: page.locator("summary").filter({ hasText: /^fork\.gif/i }),
  });
  await originalMeme.locator("summary").click();
  await originalMeme
    .getByRole("button", { name: "Remove overlay", exact: true })
    .click();

  const popImage = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 160;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#e56335";
    ctx.strokeStyle = "#17251e";
    ctx.lineWidth = 5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const angle = (i * Math.PI) / 12;
      const r = i % 2 ? 36 : 74;
      ctx.lineTo(80 + r * Math.cos(angle), 80 + r * Math.sin(angle));
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fff3c9";
    ctx.font = "bold 36px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("POP!", 80, 82);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("New meme style").selectOption("spill");
  await page.getByLabel("Add overlay image").setInputFiles({
    name: "burst.png",
    mimeType: "image/png",
    buffer: Buffer.from(popImage, "base64"),
  });
  const spill = captureBoard.locator(
    '[data-overlay-mode="spill"][data-overlay-square="e4"]',
  );
  await expect(spill).toBeVisible();
  await expect(sourcePiece).toHaveCSS("opacity", "1");
  assert.equal(await spill.evaluate((node) => node.style.width), "18.125%");
  const spillOptions = page.locator(".layer-list details").filter({
    has: page.locator("summary").filter({ hasText: /^burst\.png/i }),
  });
  await spillOptions.locator("summary").click();
  await spillOptions.getByLabel("Spill size (% of square)").fill("190");
  await spillOptions.getByLabel("Hide piece during spill").check();
  await expect(sourcePiece).toHaveCSS("opacity", "0");
  const overlayWidth = await spill.boundingBox();
  const sourceWidth = await sourcePiece.boundingBox();
  assert(overlayWidth.width > sourceWidth.width * 1.85);
  await reopened.screenshot({ path: path.join(evidence, "meme-spill.png") });

  await button("Flip board").click();
  await expect(spill).toHaveAttribute("style", /left: 31\.875%/);
  await expect(sourcePiece).toHaveCSS("opacity", "0");
  const memeSave = await download(
    "Save project",
    "meme-placement.obsboard.json",
  );
  const savedMeme = JSON.parse(await readFile(memeSave, "utf8"));
  assert.equal(savedMeme.nodes[1].overlays[0].mode, "spill");
  assert.equal(savedMeme.nodes[1].overlays[0].spillScale, 190);
  assert.equal(savedMeme.nodes[1].overlays[0].hidePiece, true);
  await page.getByLabel("Open board project file").setInputFiles(memeSave);
  await expect(page.locator(".notice")).toHaveText("Project opened.");
  await page.evaluate(() => window.obsChessBoard.renderAt(240));
  await expect(spill).toBeVisible();
  await expect(sourcePiece).toHaveCSS("opacity", "0");
  await page.evaluate(() => window.obsChessBoard.renderAt(700));
  await expect(spill).toHaveCount(0);
  await expect(sourcePiece).toHaveCSS("opacity", "1");

  // Imported nested branches remain editable and the range is relative to the chosen branch.
  await position(
    '[Event "Record a lesson"]\n\n1. e4 (1. d4 d5 (1... Nf6) 2. c4) e5 2. Nf3 *',
  );
  await expect(
    page.getByRole("heading", { name: "Record a lesson" }),
  ).toBeVisible();
  await page
    .locator(".variation-list")
    .getByRole("button", { name: "d4", exact: true })
    .click();
  await expect(
    moves.getByRole("button", { name: "d5", exact: true }),
  ).toBeVisible();
  await page
    .locator(".variation-list")
    .getByRole("button", { name: "Nf6", exact: true })
    .click();
  await expect(
    moves.getByRole("button", { name: "Nf6", exact: true }),
  ).toHaveAttribute("aria-current", "step");
  await button("First position").click();

  await page
    .locator(".variation-list")
    .getByRole("button", { name: "e4", exact: true })
    .click();
  await expect(
    moves.getByRole("button", { name: "e5", exact: true }),
  ).toBeVisible();
  await moves.getByRole("button", { name: "e5", exact: true }).click();
  await button("Record range").click();
  await page.getByLabel("Start move").selectOption({ label: "2. e5" });
  await page.getByLabel("End move").selectOption({ label: "2. e5" });
  await page.getByLabel("Narration cue for e5").fill("Explain the centre pawn");
  await page.getByText("Cue sheet", { exact: true }).click();
  await expect(page.locator(".record-cues")).toContainText("0.00 s");
  await expect(page.locator(".record-cues")).toContainText(
    "Explain the centre pawn",
  );
  await expect(page.getByLabel("Range runtime")).toHaveText("1.16 s");
  await button("Replay range").click();
  await expect(captureStage).toHaveAttribute("data-playing", "true");
  await expect(captureStage).toHaveAttribute("data-playing", "false");
  await expect(captureBoard).toHaveAttribute("data-fen", /4p3\/4P3/);
  const cueFile = await download("Download cue sheet", "review-cues.txt");
  assert.match(
    await readFile(cueFile, "utf8"),
    /0.00 s  Narration  Explain the centre pawn/,
  );
  await button("Stop").click();

  // A 180-frame GIF must remain frozen at the selected frame and restore the manual hold after deletion.
  await button("Marks & effects").click();
  await page.getByRole("link", { name: "Reaction GIFs", exact: true }).click();
  const gifHeader = Buffer.from([
    ...Buffer.from("GIF89a"),
    1,
    0,
    1,
    0,
    0x80,
    0,
    0,
    255,
    30,
    30,
    30,
    255,
    30,
  ]);
  const gifFrames = Array.from({ length: 180 }, (_, i) =>
    Buffer.from([
      0x21,
      0xf9,
      4,
      0,
      4,
      0,
      0,
      0,
      0x2c,
      0,
      0,
      0,
      0,
      1,
      0,
      1,
      0,
      0,
      2,
      2,
      i % 2 ? 0x4c : 0x44,
      1,
      0,
    ]),
  );
  await page.getByLabel("Add overlay image").setInputFiles({
    name: "long-test.gif",
    mimeType: "image/gif",
    buffer: Buffer.concat([gifHeader, ...gifFrames, Buffer.from([0x3b])]),
  });
  const longOverlay = page
    .locator(".layer-list details")
    .filter({ hasText: "long-test.gif" });
  await longOverlay.locator("summary").click();
  await longOverlay.getByLabel("Square style").selectOption("replace");
  await expect(longOverlay.getByLabel("Overlay duration (ms)")).toHaveValue(
    "7200",
  );
  const longImage = captureBoard.locator(".media-overlay img");
  await page.getByLabel("Seek selected move").fill("6030");
  await expect(longImage).toHaveAttribute("src", /^data:image\/png/);
  const currentFrame = await longImage.getAttribute("src");
  await page.waitForTimeout(220);
  await expect(longImage).toHaveAttribute("src", currentFrame);
  await page.getByLabel("Seek selected move").fill("6070");
  await expect.poll(() => longImage.getAttribute("src")).not.toBe(currentFrame);
  const replacedSquare = await captureBoard
    .locator(".media-overlay")
    .getAttribute("data-overlay-square");
  const replacedPiece = captureBoard.locator(
    `[data-piece="${replacedSquare}"]`,
  );
  await expect(replacedPiece).toHaveCSS("opacity", "0");
  await button("Stop").click();
  await expect(longImage).toHaveCount(0);
  await reopened.evaluate(() => {
    const decode = ImageDecoder.prototype.decode;
    const stats = { pending: 0, peak: 0, done: 0 };
    window.slowGif = stats;
    ImageDecoder.prototype.decode = async function (...args) {
      stats.pending++;
      stats.peak = Math.max(stats.pending, stats.peak);
      try {
        if (window.releaseGifFrame)
          await new Promise((resolve) => {
            window.releaseGifFrame = resolve;
          });
        await new Promise((resolve) => setTimeout(resolve, 110));
        return await decode.apply(this, args);
      } finally {
        stats.pending--;
        stats.done++;
      }
    };
    window.releaseGifFrame = () => {};
    window.restoreGifDecoder = () => {
      ImageDecoder.prototype.decode = decode;
    };
  });
  await page.getByLabel("Seek selected move").fill("321");
  await expect
    .poll(() => reopened.evaluate(() => window.slowGif.pending))
    .toBe(1);
  await expect(replacedPiece).toHaveCSS("opacity", "1");
  await expect(longImage).toHaveCount(0);
  await reopened.evaluate(() => {
    const release = window.releaseGifFrame;
    delete window.releaseGifFrame;
    release();
  });
  await expect(longImage).toBeVisible();
  await expect(replacedPiece).toHaveCSS("opacity", "0");
  await button("Play this move").click();
  await expect
    .poll(() => reopened.evaluate(() => window.slowGif.done))
    .toBeGreaterThanOrEqual(4);
  await expect(captureStage).toHaveAttribute("data-playing", "true");
  await expect(longImage).toBeVisible();
  assert.equal(await reopened.evaluate(() => window.slowGif.peak), 1);
  await reopened.evaluate(() => window.restoreGifDecoder());
  await page.getByLabel("Seek selected move").fill("6070");
  await longOverlay.getByLabel("Overlay duration (ms)").fill("150");
  await expect(
    page
      .getByRole("region", { name: "Move timeline" })
      .getByRole("button", { name: /During move/ }),
  ).toContainText("0.22 s");
  await longOverlay
    .getByRole("button", { name: "Remove overlay", exact: true })
    .click();
  assert.equal(
    await page.evaluate(
      () =>
        window.obsChessBoard.getTimeline().moves[1].end -
        window.obsChessBoard.getTimeline().moves[1].start,
    ),
    1160,
  );

  await page.getByLabel("New meme style").selectOption("spill");
  await page.getByLabel("Add overlay image").setInputFiles({
    name: "offset.png",
    mimeType: "image/png",
    buffer: Buffer.from(popImage, "base64"),
  });
  const offsetOptions = page
    .locator(".layer-list details")
    .filter({ hasText: "offset.png" });
  await offsetOptions.locator("summary").click();
  await offsetOptions
    .getByRole("button", { name: "Pick square on board", exact: true })
    .click();
  await expect(tile("e7")).toBeFocused();
  const directionUpTheBoard =
    (await board.locator(".rank").first().innerText()) === "1"
      ? "ArrowUp"
      : "ArrowDown";
  await page.keyboard.press(directionUpTheBoard);
  await page.keyboard.press(directionUpTheBoard);
  await expect(tile("e5")).toBeFocused();
  await page.keyboard.press("Enter");
  const placed = captureBoard.locator('[data-overlay-square="e5"]');
  await expect(placed).toBeVisible();
  const leftBefore = await placed.evaluate((el) => parseFloat(el.style.left));
  await offsetOptions.getByLabel("Horizontal spill offset").fill("45");
  await offsetOptions.getByLabel("Vertical spill offset").fill("-20");
  await expect
    .poll(() => placed.evaluate((el) => parseFloat(el.style.left)))
    .toBe(leftBefore + 45 / 8);
  assert.equal(
    await captureBoard
      .locator(".overlay-anchor-guide,.overlay-spill-guide")
      .count(),
    0,
  );
  await expect(board.locator(".overlay-anchor-guide")).toBeVisible();
  const trim = page.getByRole("button", {
    name: "Trim offset.png",
    exact: true,
  });
  await trim.press("ArrowLeft");
  await expect(offsetOptions.getByLabel("Overlay duration (ms)")).toHaveValue(
    "690",
  );
  await trim.scrollIntoViewIfNeeded();
  const grip = await trim.boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    grip.x + grip.width / 2 - 26,
    grip.y + grip.height / 2,
    { steps: 4 },
  );
  await page.mouse.up();
  await expect(
    offsetOptions.getByLabel("Overlay duration (ms)"),
  ).not.toHaveValue("690");

  await page.setViewportSize({ width: 1024, height: 640 });
  await page.getByRole("link", { name: "Reaction GIFs", exact: true }).click();
  const compactBoard = await board.boundingBox();
  assert(compactBoard.y >= 0 && compactBoard.y + compactBoard.height <= 640);
  await page.screenshot({ path: path.join(evidence, "timeline-compact.png") });
  await page.setViewportSize({ width: 465, height: 900 });
  await page.getByRole("link", { name: "Reaction GIFs", exact: true }).click();
  const phoneBoard = await board.boundingBox();
  assert(phoneBoard.y >= 0 && phoneBoard.y + phoneBoard.height <= 900);
  await page.setViewportSize({ width: 1366, height: 768 });

  await page.screenshot({ path: path.join(evidence, "timeline-and-meme.png") });
  // Reload the editor while the original capture window stays open.
  await button("Moves & puzzle").click();
  await page.getByLabel("Project title").fill("Recovered recording draft");
  await expect(page.locator("[data-draft-state]")).toHaveAttribute(
    "data-draft-state",
    "saved",
  );
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Recovered recording draft" }),
  ).toBeVisible();
  await expect(button("Focus capture view")).toBeVisible();
  await button("Next position").click();
  await expect(captureBoard.locator('[data-piece="f3"]')).toHaveAttribute(
    "data-piece-set",
    "Neo",
  );
  await button("Record range").click();
  await expect(page.getByLabel("Range runtime")).toBeVisible();
  await expect(
    page.getByLabel("Start move").locator("option:checked"),
  ).toHaveText("2. e5");
  await expect(
    page.getByLabel("End move").locator("option:checked"),
  ).toHaveText("2. e5");

  await page.setViewportSize({ width: 465, height: 900 });
  assert((await sidebar.boundingBox()).y > (await board.boundingBox()).y);
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.reload();
  await expect(button("Move panel left")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button("Move panel right").click();
  assert((await sidebar.boundingBox()).x > (await board.boundingBox()).x);

  // A denied OS clipboard opens a safe read-only view rather than the import dialog.
  const beforeCopy = await board.getAttribute("data-fen");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: () =>
          Promise.reject(Error("Clipboard unavailable in this test")),
      },
    });
  });
  await button("Copy FEN").click();
  const copyDialog = page.getByRole("dialog", { name: "Copy position FEN" });
  const copyField = copyDialog.getByLabel("Position FEN");
  await expect(copyField).toHaveValue(beforeCopy);
  await expect(copyField).toHaveAttribute("readonly", "");
  await expect
    .poll(() =>
      copyField.evaluate((field) => field.selectionEnd - field.selectionStart),
    )
    .toBe(beforeCopy.length);
  await copyDialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(board).toHaveAttribute("data-fen", beforeCopy);

  // Step a game with a sizable image and measure the data sent to IndexedDB.
  await position('[Event "Draft payload check"]\n\n1. e4 e5 2. Nf3 *');
  await button("Next position").click();
  await button("Marks & effects").click();
  const largePng = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext("2d");
    const pixels = ctx.createImageData(512, 512);
    let value = 42;
    for (let i = 0; i < pixels.data.length; i += 4) {
      value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
      pixels.data[i] = value & 255;
      pixels.data[i + 1] = (value >>> 8) & 255;
      pixels.data[i + 2] = (value >>> 16) & 255;
      pixels.data[i + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("Add overlay image").setInputFiles({
    name: "draft-payload.png",
    mimeType: "image/png",
    buffer: Buffer.from(largePng, "base64"),
  });
  await expect(
    page.locator(".layer-list").getByText(/draft-payload.png/),
  ).toBeVisible();
  await button("Stop").click();
  await expect(page.locator("[data-draft-state]")).toHaveAttribute(
    "data-draft-state",
    "saved",
  );
  await page.evaluate(() => {
    window.reviewWrites = [];
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      window.reviewWrites.push({
        key,
        bytes: new TextEncoder().encode(JSON.stringify(value)).length,
      });
      return put.call(this, value, key);
    };
  });
  await button("Next position").click();
  await expect
    .poll(() => page.evaluate(() => window.reviewWrites.length))
    .toBeGreaterThan(0);
  const payload = await page.evaluate(() => window.reviewWrites);
  assert.equal(payload.length, 1);
  assert.equal(payload[0].key, "navigation");
  assert(payload[0].bytes < 300);
  console.log(
    `Draft navigation payload with image loaded: ${payload[0].bytes} bytes.`,
  );
  await expect(page.locator("[data-draft-state]")).toHaveAttribute(
    "data-draft-state",
    "saved",
  );
  const currentUrl = page.url();
  await page.goto("about:blank");
  await expect(captureStage).toHaveAttribute(
    "data-connection-state",
    "disconnected",
    { timeout: 12000 },
  );
  await expect(captureBoard).toHaveCount(0);
  await expect(reopened.getByRole("status")).toContainText(
    "Capture disconnected",
  );
  await page.goto(currentUrl);
  await expect(
    page.getByRole("heading", { name: "Draft payload check" }),
  ).toBeVisible();
  await expect(captureStage).toHaveAttribute(
    "data-connection-state",
    "connected",
  );
  await expect(captureBoard).toHaveAttribute("data-fen", /4p3\/4P3/);

  // Recovery accepts the previous release's single-record draft.
  const oldDraft = JSON.parse(await readFile(memeSave, "utf8"));
  oldDraft.title = "Recovered legacy draft";
  await page.evaluate(async (project) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("obs-chess-board");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const transaction = db.transaction("workspace", "readwrite");
      const store = transaction.objectStore("workspace");
      store.clear();
      store.put({ project, dirty: true }, "draft");
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
    });
    db.close();
  }, oldDraft);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Recovered legacy draft" }),
  ).toBeVisible();
  await expect(captureStage).toHaveAttribute(
    "data-connection-state",
    "connected",
  );
  await page.getByLabel("Project title").fill("Migrated draft");
  await expect(page.locator("[data-draft-state]")).toHaveAttribute(
    "data-draft-state",
    "saved",
  );
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Migrated draft" }),
  ).toBeVisible();

  // Configure the three features together across a second PGN.
  await position('[Event "Author a look"]\n\n1. e4 e5 2. Nf3 *');
  await button("Next position").click();
  await button("Marks & effects").click();
  await dragBoard("e2", "e4");
  await page.getByLabel("Main motion").selectOption("Ghost trail");
  await page.getByLabel("Follow-up effect").selectOption("Board ripple");
  await page.getByLabel("Add overlay image").setInputFiles({
    name: "look-burst.png",
    mimeType: "image/png",
    buffer: Buffer.from(popImage, "base64"),
  });
  await page.getByRole("link", { name: "Captions", exact: true }).click();
  await page.getByLabel("Top caption").fill("Find White’s best move");
  await page.getByLabel("Bottom caption").fill("Pause and predict");
  await page.getByLabel("Caption timing").selectOption("before");
  const topCaption = reopened.locator('[data-caption-slot="top"]');
  const bottomCaption = reopened.locator('[data-caption-slot="bottom"]');
  await page
    .getByRole("region", { name: "Move timeline" })
    .getByRole("button", { name: /^Before move/ })
    .click();
  await expect(topCaption).toHaveText("Find White’s best move");
  await expect(bottomCaption).toHaveText("Pause and predict");
  await expect(page.locator('[data-caption-slot="top"]')).toHaveText(
    "Find White’s best move",
  );
  await page
    .getByRole("region", { name: "Move timeline" })
    .getByRole("button", { name: /^During move/ })
    .click();
  await expect(topCaption).toHaveCount(0);
  await page.getByLabel("Caption timing").selectOption("landing");
  await page
    .getByRole("region", { name: "Move timeline" })
    .getByRole("button", { name: /^On landing/ })
    .click();
  await expect(topCaption).toHaveText("Find White’s best move");

  const squareCapture = await captureBoard.boundingBox();
  await page.getByLabel("Capture caption layout").selectOption("bands");
  await expect(reopened.locator(".board-display")).toHaveAttribute(
    "data-caption-layout",
    "bands",
  );
  const withBands = await captureBoard.boundingBox();
  const upper = await topCaption.boundingBox();
  const lower = await bottomCaption.boundingBox();
  assert(withBands.width < squareCapture.width);
  assert(Math.abs(withBands.width - withBands.height) < 1);
  assert(
    upper.y + upper.height <= withBands.y &&
      lower.y >= withBands.y + withBands.height - 1,
  );
  await reopened.screenshot({
    path: path.join(evidence, "capture-captions.png"),
  });
  await page.getByLabel("Capture caption layout").selectOption("inside");
  await expect(reopened.locator(".board-display")).toHaveAttribute(
    "data-caption-layout",
    "inside",
  );
  await button("Stop").click();

  await page.getByText(/^Move Looks$/).click();
  await page.getByLabel("Look name").fill("Tactical launch");
  await button("Save current look").click();
  await expect(
    page.getByLabel("Saved move look").locator("option:checked"),
  ).toHaveText("Tactical launch");
  const lookImage = page
    .locator(".layer-list details")
    .filter({ hasText: /look-burst.png/ });
  await lookImage.locator("summary").click();
  await lookImage
    .getByRole("button", { name: "Remove overlay", exact: true })
    .click();
  const savedLooks = JSON.parse(
    await readFile(
      await download("Save project", "look-source.obsboard.json"),
      "utf8",
    ),
  );
  assert.equal(savedLooks.nodes[1].overlays.length, 0);
  assert.equal(savedLooks.looks[0].overlays.length, 1);
  assert(savedLooks.assets.some((asset) => asset.name === "look-burst.png"));

  await position('[Event "Reuse across games"]\n\n1. d4 d5 2. Nc3 *');
  await button("Next position").click();
  await button("Record range").click();
  await page.getByLabel("End move").selectOption({ label: "2. d5" });
  await page.getByLabel("Narration cue for d4").fill("Take the center");
  await button("Marks & effects").click();
  await page.getByRole("link", { name: "Captions", exact: true }).click();
  await page.getByLabel("Bottom caption").fill("Occupy the center");
  await page.getByText(/^Move Looks · 1$/).click();
  await page
    .getByLabel("Saved move look")
    .selectOption({ label: "Tactical launch" });
  await button("Apply to this move").click();
  await expect(page.getByLabel("Main motion")).toHaveValue("Ghost trail");
  await expect(page.getByLabel("Follow-up effect")).toHaveValue("Board ripple");
  await expect(bottomCaption).toHaveText("Occupy the center");
  await button("Apply to 2 moves in range").click();
  await expect(page.locator(".notice")).toHaveText(
    "Applied move look to 2 moves.",
  );
  const lookResultPath = await download(
    "Save project",
    "look-result.obsboard.json",
  );
  const lookResult = JSON.parse(await readFile(lookResultPath, "utf8"));
  assert.deepEqual(
    lookResult.nodes
      .slice(1, 3)
      .map((step) => [
        step.motion.preset,
        step.marks[0].from,
        step.marks[0].to,
        step.overlays[0].square,
      ]),
    [
      ["Ghost trail", "d2", "d4", "start"],
      ["Ghost trail", "d7", "d5", "start"],
    ],
  );
  assert.equal(lookResult.nodes[1].cue, "Take the center");
  assert.equal(lookResult.nodes[1].captions.bottom, "Occupy the center");
  assert.equal(lookResult.nodes[2].captions, undefined);
  assert.equal(lookResult.nodes[3].motion.preset, "Slide");
  assert.equal(lookResult.assets.length, 1);
  assert.notEqual(
    lookResult.nodes[1].overlays[0].id,
    lookResult.nodes[2].overlays[0].id,
  );

  await button("Moves & puzzle").click();
  await expect(
    page.getByRole("region", { name: "Record range controls" }),
  ).toBeVisible();
  const nativeTimeline = await page.evaluate(() =>
    window.obsChessBoard.getTimeline(),
  );
  await page.getByText("Fit to length", { exact: true }).click();
  await button("30 s").click();
  await expect(page.getByLabel("Range runtime")).toHaveText("30.00 s");
  const fittedThirty = await page.evaluate(() =>
    window.obsChessBoard.getRecordingRange(),
  );
  assert.equal(fittedThirty.duration, 30000);
  await page.getByLabel("Target seconds").fill("2.4");
  await button("Fit range").click();
  await expect(page.getByLabel("Range runtime")).toHaveText("2.40 s");
  const fitted = await page.evaluate(() =>
    window.obsChessBoard.getRecordingRange(),
  );
  assert.equal(fitted.duration, 2400);
  assert.equal(fitted.rate, (fitted.to - fitted.from) / 2400);
  assert.deepEqual(
    await page.evaluate(() => window.obsChessBoard.getTimeline()),
    nativeTimeline,
  );
  await page.getByText("Cue sheet", { exact: true }).click();
  const cueExport = await download("Download cue sheet", "fitted-cues.txt");
  const cueBody = await readFile(cueExport, "utf8");
  assert.match(cueBody, /2.40 s/);
  assert.match(cueBody, /0.00 s  Narration  Take the center/);
  assert(cueBody.includes(`${(1.3 / fitted.rate).toFixed(2)} s  Land  d4`));
  const playStart = performance.now();
  await button("Replay range").click();
  await expect(captureStage).toHaveAttribute("data-playing", "true");
  await expect
    .poll(async () =>
      Number(await captureStage.getAttribute("data-playback-rate")),
    )
    .toBeCloseTo(fitted.rate);
  await expect(captureStage).toHaveAttribute("data-playing", "false", {
    timeout: 6500,
  });
  const wallDuration = performance.now() - playStart;
  assert(wallDuration >= 2050 && wallDuration < 3500);
  await expect(captureBoard).toHaveAttribute("data-fen", /3p4\/3P4/);
  await expect(captureStage).toHaveAttribute("data-time-ms", String(fitted.to));
  await button("Stop").click();

  const finished = await download(
    "Save project",
    "finished-short.obsboard.json",
  );
  await page.getByLabel("Open board project file").setInputFiles(finished);
  await expect(page.locator(".notice")).toHaveText("Project opened.");
  await expect(bottomCaption).toHaveText("Occupy the center");
  await button("Record range").click();
  await expect(page.getByLabel("Range runtime")).toHaveText("2.40 s");
  await page.screenshot({ path: path.join(evidence, "short-production.png") });

  const invalidMedia = JSON.parse(await readFile(finished, "utf8"));
  const original = invalidMedia.assets[0].data.replace(/=+$/, "");
  const base64Size = original.length - original.indexOf(",") - 1;
  invalidMedia.assets[0].data =
    original + "A".repeat((5 - (base64Size % 4)) % 4);
  await page.getByLabel("Open board project file").setInputFiles({
    name: "invalid-media.obsboard.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(invalidMedia)),
  });
  await expect(page.getByRole("alert")).toHaveText(
    "A project asset has invalid image data.",
  );
  await expect(bottomCaption).toHaveText("Occupy the center");

  await position("1. e4 e5 2. Nf3 *");
  await moves.getByRole("button", { name: "e4", exact: true }).click();
  await button("Marks & effects").click();
  await page.evaluate(() => {
    const nativeRead = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function (file) {
      if (file.name !== "slow-upload.gif") return nativeRead.call(this, file);
      window.finishOverlayRead = () => {
        FileReader.prototype.readAsDataURL = nativeRead;
        nativeRead.call(this, file);
      };
    };
  });
  await page.getByLabel("Add overlay image").setInputFiles({
    name: "slow-upload.gif",
    mimeType: "image/gif",
    buffer: await readFile(path.join(source, "fork.gif")),
  });
  await expect
    .poll(() => page.evaluate(() => !!window.finishOverlayRead))
    .toBe(true);
  await button("Next position").click();
  await expect(board).toHaveAttribute("data-fen", /4p3\/4P3/);
  await page.evaluate(() => window.finishOverlayRead());
  await expect(page.getByLabel("Draft recovery status")).toHaveText(
    "Draft saved locally",
  );

  await button("Previous position").click();
  await expect(page.locator(".layer-list summary")).toContainText(
    "slow-upload.gif",
  );
  await button("Next position").click();
  await expect(page.locator(".layer-list summary")).toHaveCount(0);

  const resize = page.getByRole("button", { name: "Trim Slide" });
  await resize.scrollIntoViewIfNeeded();
  const motionBlock = page.locator('.timeline-block[data-kind="motion"]');
  const originalWidth = await motionBlock.evaluate(
    (element) => element.style.width,
  );
  const handle = await resize.boundingBox();
  const x = handle.x + handle.width / 2;
  const y = handle.y + handle.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 40, y);
  await expect
    .poll(() => motionBlock.evaluate((element) => element.style.width))
    .not.toBe(originalWidth);
  await page.mouse.move(x, y);
  await expect
    .poll(() => motionBlock.evaluate((element) => element.style.width))
    .toBe(originalWidth);
  await page.mouse.up();

  await page.getByText("Fine-tune timing and motion", { exact: true }).click();
  await page.getByLabel("Travel duration (ms)").fill("2400");
  await button("Play this move").click();
  await expect(captureStage).toHaveAttribute("data-playing", "true");
  await expect(captureBoard.locator(".moving-piece")).toHaveCount(1);
  for (const windowPage of [page, reopened]) {
    await windowPage.evaluate(() => {
      const original = Date.now;
      Date.now = () => original() + 60 * 60 * 1000;
    });
  }
  await expect(captureStage).toHaveAttribute("data-playing", "true");
  await expect(board.locator(".moving-piece")).toHaveCount(1);
  await button("Pause").click();
  await expect(captureStage).toHaveAttribute("data-playing", "false");
  const testedMove = await page.evaluate(
    () => window.obsChessBoard.getTimeline().moves[1],
  );
  const paused = Number(await captureStage.getAttribute("data-time-ms"));
  assert(paused >= testedMove.start && paused < testedMove.end);

  const longGame = Array.from({ length: 499 }, (_, index) =>
    index % 2 ? `${index + 1}. Ng1 Ng8` : `${index + 1}. Nf3 Nf6`,
  ).join(" ");
  await position(longGame + " 500. Ng1 *");
  await expect
    .poll(() =>
      page.evaluate(() => window.obsChessBoard.getTimeline().moves.length),
    )
    .toBe(999);
  await button("Last position").click();
  await expect(moves.locator('[aria-current="step"]')).toHaveText("Ng1");
  await expect(captureBoard).toHaveAttribute("data-fen", / b KQkq - 999 500$/);
  await reopened.evaluate(() => {
    window.longGameEdit = undefined;
    const measure = (event) => {
      const update = event.data?.update?.project;
      if (
        event.data?.type !== "obs-board-state" ||
        !update ||
        (!update.nodePatches && !update.changes?.nodes)
      )
        return;
      window.removeEventListener("message", measure);
      window.longGameEdit = {
        bytes: new Blob([JSON.stringify(event.data)]).size,
        fullNodes: update.changes?.nodes?.length ?? 0,
        changedIndices: update.nodePatches?.map(([index]) => index),
      };
    };
    window.addEventListener("message", measure);
  });
  await tile("d4").click({ button: "right" });
  await expect(captureBoard.locator('[data-mark="fill"]')).toHaveCount(1);
  const longGameEdit = await reopened.evaluate(() => window.longGameEdit);
  assert.deepEqual(longGameEdit.changedIndices, [999]);
  assert.equal(longGameEdit.fullNodes, 0);
  assert(longGameEdit.bytes < 1500);
  console.log(
    `Single edited move in a 1,000-position game: ${longGameEdit.bytes} capture message bytes.`,
  );

  await position("1. e4 e5 *");
  await moves.getByRole("button", { name: "e4", exact: true }).click();
  await button("Appearance").click();
  await button("Tournament Wood").click();
  await expect(page.getByLabel("Piece set", { exact: true })).toHaveValue(
    "Chessnut",
  );
  await expect(captureBoard).toHaveAttribute("data-board-finish", "Woodgrain");
  await expect(captureBoard.locator('[data-piece="e4"]')).toHaveAttribute(
    "data-piece-set",
    "Chessnut",
  );
  await button("Shorts Studio").click();
  await expect(page.getByLabel("Dark squares")).toHaveValue("#858585");
  await expect(captureBoard).toHaveAttribute("data-board-finish", "Flat");
  await button("Classic Blue").click();
  await page.getByLabel("Board finish").selectOption("Satin");
  await page.getByLabel("Piece set", { exact: true }).selectOption("Fantasy");
  await page
    .getByLabel("Black piece set", { exact: true })
    .selectOption("RhosGFX");
  await page
    .getByRole("heading", { name: "Board appearance" })
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: path.join(evidence, "appearance-presets.png"),
  });
  await button("Close").click();
  await expect(captureBoard).toHaveAttribute("data-board-finish", "Satin");
  for (const [square, set] of [
    ["e4", "Fantasy"],
    ["e8", "RhosGFX"],
  ]) {
    const piece = captureBoard.locator(`[data-piece="${square}"]`);
    await expect(piece).toHaveAttribute("data-piece-set", set);
    await expect
      .poll(() => piece.locator("img").evaluate((img) => img.naturalWidth))
      .toBeGreaterThan(0);
  }

  await tile("e4").click({ button: "right", modifiers: ["Shift"] });
  const fills = captureBoard.locator('[data-mark="fill"]');
  await expect(fills).toHaveAttribute("fill", "#f44343");
  await tile("e4").click({ button: "right", modifiers: ["Control"] });
  await expect(fills).toHaveCount(1);
  await expect(fills).toHaveAttribute("fill", "#248af3");

  await button("Red drawing color").click();
  await dragBoard("e2", "e4", "right", async () => {
    await expect(board.locator("[data-mark-preview] line")).toHaveAttribute(
      "stroke",
      "#f44343",
    );
    await expect(captureBoard.locator('[data-mark="arrow"]')).toHaveCount(0);
  });
  await expect(board.locator("[data-mark-preview]")).toHaveCount(0);
  await expect(
    captureBoard.locator('[data-mark="arrow"] line'),
  ).toHaveAttribute("stroke", "#f44343");

  await page.getByLabel("Right-click square").selectOption("box");
  await tile("h7").click({ button: "right" });
  await expect(captureBoard.locator('[data-mark="box"]')).toHaveAttribute(
    "stroke",
    "#f44343",
  );
  await page.getByLabel("Left button").selectOption("fill");
  await page.getByLabel("Custom drawing color").fill("#40e0d0");
  await dragBoard("c6", "a4", "left");
  await expect(
    captureBoard.locator('[data-mark="fill"][width="3"][height="3"]'),
  ).toHaveAttribute("fill", "#40e0d0");
  await page.getByLabel("Left button").selectOption("box");
  await button("Blue drawing color").click();
  await dragBoard("d5", "g3", "left");
  const box = captureBoard.locator('[data-mark="box"][stroke="#248af3"]');
  await expect(box).toHaveCount(1);
  assert(Number(await box.getAttribute("width")) > 3);
  await dragBoard("g5", "d3", "left");
  await expect(box).toHaveCount(0);
  await button("Undo").click();
  await expect(box).toHaveCount(1);
  await reopened.screenshot({
    path: path.join(evidence, "capture-colored-marks.png"),
  });

  const themedProject = await download(
    "Save project",
    "themed-marks.obsboard.json",
  );
  await page.getByLabel("Open board project file").setInputFiles(themedProject);
  await expect(page.locator(".notice")).toHaveText("Project opened.");
  await expect(box).toHaveCount(1);
  await button("Next position").click();
  await expect(captureBoard.locator("[data-mark]")).toHaveCount(0);
  await expect(captureBoard).toHaveAttribute("data-board-finish", "Satin");

  await dragBoard("d4", "f6", "right", async () => {
    await expect(board.locator("[data-mark-preview]")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(board.locator("[data-mark-preview]")).toHaveCount(0);
  });
  await expect(captureBoard.locator("[data-mark]")).toHaveCount(0);

  await dragBoard("d4", "f6", "right", async () => {
    await expect(board.locator("[data-mark-preview]")).toHaveCount(1);
    await page.keyboard.press("ArrowLeft");
    await expect(moves.locator('[aria-current="step"]')).toHaveText("e4");
    await expect(board.locator("[data-mark-preview]")).toHaveCount(0);
  });
  await expect(captureBoard.locator('[data-mark="arrow"]')).toHaveCount(1);

  await button("Next position").click();
  await page.evaluate(() => {
    const first = window.obsChessBoard.getTimeline().moves[0];
    window.obsChessBoard.renderAt(first.end - 1);
  });
  await expect(captureBoard).toHaveAttribute("data-fen", /4P3\/8\/PPPP1PPP/);
  await page.getByLabel("Right-click square").selectOption("fill");
  await tile("b8").click({ button: "right" });
  await expect(captureBoard).toHaveAttribute("data-fen", /4P3\/8\/PPPP1PPP/);
  await expect(captureBoard.locator('[data-mark="fill"]')).toHaveCount(3);
  await button("Next position").click();
  await expect(captureBoard.locator("[data-mark]")).toHaveCount(0);

  const setArtwork = async (white, black = "") => {
    await button("Appearance").click();
    await page.getByLabel("Piece set", { exact: true }).selectOption(white);
    await page
      .getByLabel("Black piece set", { exact: true })
      .selectOption(black);
    await button("Close").click();
  };
  const depthBoard = (square) =>
    captureBoard.locator(`[data-piece="${square}"] canvas`);
  const seekTime = async (time) => {
    await page.evaluate((value) => window.obsChessBoard.renderAt(value), time);
    await expect(captureStage).toHaveAttribute("data-time-ms", String(time));
  };
  const readCanvas = (locator) =>
    locator.evaluate((canvas) => canvas.toDataURL());

  // Full-board rendering, including every sculpted piece type and both colors.
  await position("1. e4 e5 *");
  await setArtwork("Staunton 3D");
  await expect(captureBoard.locator('canvas[data-depth="3d"]')).toHaveCount(32);
  const painted = await captureBoard
    .locator('canvas[data-depth="3d"]')
    .evaluateAll((canvases) =>
      canvases.every((canvas) => {
        const pixels = canvas
          .getContext("2d")
          .getImageData(0, 0, canvas.width, canvas.height).data;
        return (
          pixels.filter((value, i) => i % 4 === 3 && value === 255).length > 900
        );
      }),
    );
  assert(painted, "Every sculpted piece must contain a readable opaque shape.");

  const fork =
    '[Event "Depth fork"]\n[FEN "4q1k1/5p1p/8/7N/8/8/5PPP/6K1 w - - 0 1"]\n\n1. Nf6+ *';
  await position(fork);
  await button("Next position").click();
  await button("Marks & effects").click();
  await page.getByLabel("Main motion").selectOption("Flip");
  await button("Stop").click();
  await setArtwork("Studio Ink", "Staunton 3D");
  const edited = await download("Save project", "depth-test.obsboard.json");
  const savedDepth = JSON.parse(await readFile(edited));
  const { before, travel } = savedDepth.nodes[1].motion;
  const sideAt = before + Math.round(travel * 0.3264);
  await setArtwork("Staunton 3D");
  await seekTime(sideAt);
  await expect(depthBoard("h5")).toHaveAttribute("data-pose", "90");
  const side3D = await readCanvas(depthBoard("h5"));
  await seekTime(before + travel / 2);
  await expect(depthBoard("h5")).toHaveAttribute("data-pose", "180");
  assert.notEqual(await readCanvas(depthBoard("h5")), side3D);
  await seekTime(before + travel - 1);
  const beforeLanding = await depthBoard("h5").boundingBox();
  await seekTime(before + travel);
  const afterLanding = await depthBoard("f6").boundingBox();
  assert(Math.abs(beforeLanding.width / afterLanding.width - 1) < 0.01);
  await setArtwork("Studio Ink", "Staunton 3D");
  await seekTime(sideAt);
  await expect(depthBoard("h5")).toHaveAttribute("data-depth", "2.5d");
  await expect(depthBoard("h5")).toHaveAttribute("data-pose", "90");
  const thin = await readCanvas(depthBoard("h5"));
  const visibleWidth = (locator) =>
    locator.evaluate((canvas) => {
      const { width, height } = canvas;
      const data = canvas
        .getContext("2d")
        .getImageData(0, 0, width, height).data;
      let left = width,
        right = 0;
      for (let i = 3; i < data.length; i += 4)
        if (data[i]) {
          const x = ((i - 3) / 4) % width;
          left = Math.min(x, left);
          right = Math.max(x, right);
        }
      return right - left + 1;
    });
  const thinWidth = await visibleWidth(depthBoard("h5"));
  assert(thinWidth > 4 && thinWidth < 18);
  await button("Appearance").click();
  await page.getByRole("slider", { name: /Edge thickness/ }).fill("24");
  await expect.poll(() => readCanvas(depthBoard("h5"))).not.toBe(thin);
  assert((await visibleWidth(depthBoard("h5"))) > thinWidth * 1.7);
  await page.getByText("Compare the knight flip in 9:16").click();
  const phone = page.locator(".depth-phone");
  await expect(phone).toBeVisible();
  const previewBox = await phone.boundingBox();
  assert(Math.abs(previewBox.width / previewBox.height - 9 / 16) < 0.02);
  await page.getByRole("button", { name: "3D", exact: true }).click();
  await expect(phone).toHaveAttribute("data-comparison-style", "3D");
  await expect(phone.locator('canvas[data-depth="3d"]')).not.toHaveCount(0);
  await button("Close").click();
  await expect(depthBoard("e8")).toHaveAttribute("data-depth", "3d");
  assert.equal(
    await readCanvas(board.locator('[data-piece="h5"] canvas')),
    await readCanvas(depthBoard("h5")),
  );
  await button("Board only").click();
  assert.equal(
    await readCanvas(board.locator('[data-piece="h5"] canvas')),
    await readCanvas(depthBoard("h5")),
  );
  await page.keyboard.press("Escape");
  await button("Flip board").click();
  const flippedKnight = depthBoard("h5");
  await expect(flippedKnight).toHaveAttribute("data-pose", "90");
  await expect
    .poll(() => readCanvas(flippedKnight))
    .toBe(await readCanvas(board.locator('[data-piece="h5"] canvas')));
  const savedMixed = await download(
    "Save project",
    "depth-mixed.obsboard.json",
  );
  await page.getByLabel("Open board project file").setInputFiles(savedMixed);
  await expect(page.locator(".notice")).toHaveText("Project opened.");
  await expect(depthBoard("f6")).toHaveAttribute("data-depth", "2.5d");
  await expect(depthBoard("e8")).toHaveAttribute("data-depth", "3d");
  await button("Appearance").click();
  await expect(
    page.getByRole("slider", { name: /Edge thickness/ }),
  ).toHaveValue("24");
  await button("Close").click();

  await position(
    '[FEN "r3k2r/pppp1ppp/8/8/8/8/PPPP1PPP/R3K2R w KQkq - 0 1"]\n\n1. O-O *',
  );
  await setArtwork("Staunton 3D");
  await seekTime(400);
  await expect(captureBoard.locator(".moving-piece canvas")).toHaveCount(2);
  await seekTime(900);
  await expect(depthBoard("g1")).toHaveAttribute("data-pose", "0");
  await expect(depthBoard("f1")).toHaveAttribute("data-pose", "0");

  await position('[FEN "4k3/8/8/4q3/8/8/4Q3/4K3 w - - 0 1"]\n\n1. Qxe5+ *');
  await button("Next position").click();
  await button("Marks & effects").click();
  await page.getByLabel("Main motion").selectOption("Flip");
  await button("Stop").click();
  await button("Blue drawing color").click();
  await page.getByLabel("Left button").selectOption("box");
  await dragBoard("d5", "e5", "left");
  await page.getByRole("link", { name: "Captions", exact: true }).click();
  await page.getByLabel("Bottom caption").fill("Queen wins the file");
  await page.getByLabel("Add overlay image").setInputFiles({
    name: "depth-overlay.png",
    mimeType: "image/png",
    buffer: Buffer.from(popImage, "base64"),
  });
  await expect(
    captureBoard.locator('.media-overlay[data-overlay-square="e2"]'),
  ).toHaveCount(1);
  await expect(captureBoard.locator('[data-piece="e2"]')).toHaveCSS(
    "opacity",
    "0",
  );
  await seekTime(
    await page.evaluate(
      () => window.obsChessBoard.getTimeline().duration - 200,
    ),
  );
  await expect(depthBoard("e2")).toHaveCount(0);
  await expect(depthBoard("e5")).toHaveAttribute("data-pose", "0");
  await expect(captureBoard.locator('[data-mark="box"]')).toHaveCount(1);
  await expect(reopened.getByText("Queen wins the file")).toBeVisible();

  await position("1. e4 e5 *");
  await setArtwork("Neo", "Merida");
  await button("Appearance").click();
  await page
    .getByText("Site references · Take Take Take and Chess24", { exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: "View Take Take Take screenshot" }),
  ).toHaveAttribute(
    "href",
    /srikanthamsa\/snse\/blob\/.+\/taketaketake-start\.png$/,
  );
  await expect(
    page.getByRole("link", { name: "View Chess24 community artwork archive" }),
  ).toHaveAttribute("href", /orklann\/chess24\/tree\//);
  await page
    .getByRole("button", { name: /Broadcast Lavender Offline look/ })
    .click();
  await expect(page.getByLabel("Light squares")).toHaveValue("#b6adcb");
  await expect(page.getByLabel("Piece set", { exact: true })).toHaveValue(
    "Cburnett",
  );
  await page
    .getByRole("button", { name: /Archive Walnut Offline look/ })
    .click();
  await expect(page.getByLabel("Piece set", { exact: true })).toHaveValue(
    "Spatial",
  );
  await expect(page.getByLabel("Board finish")).toHaveValue("Woodgrain");
  await expect(page.getByLabel("Black piece set", { exact: true })).toHaveValue(
    "Merida",
  );
  await page
    .getByRole("heading", { name: "Board appearance" })
    .scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(evidence, "site-references.png") });

  const sidePicker = page.getByRole("group", { name: "Apply artwork to" });
  await sidePicker.getByRole("button", { name: "Black", exact: true }).click();
  await page.getByLabel("Artwork source").selectOption("PyChess Variants");
  const blackCards = page.getByRole("group", {
    name: "Black piece set previews",
  });
  await expect(blackCards.getByRole("button")).toHaveCount(1);
  await blackCards.getByRole("button", { name: "Use Firi for Black" }).click();
  await page.getByText("Full set and credits · Firi", { exact: true }).click();
  const credits = page.locator(".artwork-full-set");
  await expect(credits).toContainText("James Faure · CC BY 4.0");
  await expect(credits.locator("img")).toHaveCount(12);
  await expect
    .poll(() =>
      credits
        .locator("img")
        .evaluateAll((images) =>
          images.every((img) => img.complete && img.naturalWidth > 0),
        ),
    )
    .toBe(true);
  await page.screenshot({ path: path.join(evidence, "firi-credits.png") });
  await expect(page.getByLabel("Piece set", { exact: true })).toHaveValue(
    "Spatial",
  );
  await expect(page.getByLabel("Black piece set", { exact: true })).toHaveValue(
    "Firi",
  );
  await expect(captureBoard.locator('[data-piece-set="Spatial"]')).toHaveCount(
    16,
  );
  await expect(captureBoard.locator('[data-piece-set="Firi"]')).toHaveCount(16);
  await button("Tournament Wood").click();
  await expect(page.getByLabel("Black piece set", { exact: true })).toHaveValue(
    "Firi",
  );
  await sidePicker.getByRole("button", { name: "Both", exact: true }).click();
  await page.getByRole("button", { name: "Use Firi for both sides" }).click();
  await expect(page.getByLabel("Black piece set", { exact: true })).toHaveValue(
    "",
  );
  await expect(captureBoard.locator('[data-piece-set="Firi"]')).toHaveCount(32);
  await page
    .getByLabel("Black piece set", { exact: true })
    .selectOption("Spatial");

  const importPack = page.getByLabel("Import local piece pack");
  const makePack = (uppercase) =>
    ["w", "b"].flatMap((color) =>
      ["K", "Q", "R", "B", "N", "P"].map((piece) => {
        const filename = color + piece + ".png";
        return {
          name: uppercase ? filename.toUpperCase() : filename,
          mimeType: "image/png",
          buffer: Buffer.from(popImage, "base64"),
        };
      }),
    );
  await page.evaluate(() => {
    const original = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function (file) {
      if (file.name !== "WK.PNG") return original.call(this, file);
      const reader = this;
      window.finishPackRead = () =>
        new Promise((resolve) => {
          FileReader.prototype.readAsDataURL = original;
          reader.addEventListener("loadend", resolve, { once: true });
          original.call(reader, file);
        });
    };
  });
  await importPack.setInputFiles(makePack(true));
  await expect
    .poll(() => page.evaluate(() => !!window.finishPackRead))
    .toBe(true);
  await importPack.setInputFiles(makePack(false));
  await expect(page.getByLabel("Piece set", { exact: true })).toHaveValue(
    "Custom",
  );
  await page.evaluate(() => window.finishPackRead());
  await expect(page.getByLabel("Black piece set", { exact: true })).toHaveValue(
    "Spatial",
  );
  await button("Close").click();
  const catalogSave = await download(
    "Save project",
    "artwork-catalog.obsboard.json",
  );
  const packProject = JSON.parse(await readFile(catalogSave));
  assert(packProject.assets.some((asset) => asset.name === "wK.png"));
  assert(!packProject.assets.some((asset) => asset.name === "WK.PNG"));
  await page.getByLabel("Open board project file").setInputFiles(catalogSave);
  await expect(page.locator(".notice")).toHaveText("Project opened.");
  await expect(captureBoard.locator('[data-piece-set="Custom"]')).toHaveCount(
    16,
  );
  await expect(captureBoard.locator('[data-piece-set="Spatial"]')).toHaveCount(
    16,
  );

  packProject.title = "Missing local artwork";
  packProject.customPieces = {};
  await page.getByLabel("Open board project file").setInputFiles({
    name: "missing-pack.obsboard.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(packProject)),
  });
  await expect(
    page.getByRole("heading", { name: "Missing local artwork" }),
  ).toBeVisible();
  await button("Appearance").click();
  await expect(page.getByLabel("Piece set", { exact: true })).toHaveValue(
    "Custom",
  );
  await expect(
    page.getByText("Neo artwork fills any missing pieces in the local pack."),
  ).toBeVisible();
  await button("Close").click();
  await setArtwork("Staunton 3D");

  const standardGlaze = await readCanvas(depthBoard("b1"));
  await reopened.setViewportSize({ width: 384, height: 384 });
  await button("Appearance").click();
  const creatorLooks = page.getByRole("region", { name: "Creator looks" });
  await expect(creatorLooks.locator('canvas[data-depth="3d"]')).toHaveCount(2);
  const newLooks = [
    {
      label: "Pixel Arena",
      set: "Pixel Blitz",
      light: "#c8bbec",
      screenshot: "creator-pixel.png",
    },
    {
      label: "Pocket Board",
      set: "Kiwen Suwi",
      light: "#f9ead8",
      screenshot: "creator-pocket.png",
    },
    {
      label: "Neon Tactics",
      set: "Ice & Ember",
      light: "#b6cddc",
      screenshot: "creator-neon.png",
    },
  ];
  for (const look of newLooks) {
    await creatorLooks
      .getByRole("button", { name: new RegExp(look.label) })
      .click();
    await expect(page.getByLabel("Light squares")).toHaveValue(look.light);
    const pieces = captureBoard.locator(`[data-piece-set="${look.set}"]`);
    await expect(pieces).toHaveCount(32);
    if (look.set === "Ice & Ember") {
      await expect(pieces.locator('canvas[data-depth="3d"]')).toHaveCount(32);
      assert.notEqual(await readCanvas(depthBoard("b1")), standardGlaze);
      await expect(
        page.getByRole("slider", { name: /Edge thickness/ }),
      ).toHaveCount(0);
    } else {
      await expect
        .poll(() =>
          pieces
            .locator("img")
            .evaluateAll(
              (images) =>
                images.length === 32 &&
                images.every(
                  (image) => image.complete && image.naturalWidth > 0,
                ),
            ),
        )
        .toBe(true);
    }
    await captureBoard.screenshot({
      path: path.join(evidence, look.screenshot),
    });
  }
  await page
    .getByLabel("Black piece set", { exact: true })
    .selectOption("Kiwen Suwi");
  await creatorLooks.getByRole("button", { name: /Pixel Arena/ }).click();
  await expect(page.getByLabel("Black piece set", { exact: true })).toHaveValue(
    "Kiwen Suwi",
  );
  await button("Close").click();
  const creatorSave = await download(
    "Save project",
    "creator-looks.obsboard.json",
  );
  await page.getByLabel("Open board project file").setInputFiles(creatorSave);
  await expect(page.locator(".notice")).toHaveText("Project opened.");
  await expect(
    captureBoard.locator('[data-piece-set="Pixel Blitz"]'),
  ).toHaveCount(16);
  await expect(
    captureBoard.locator('[data-piece-set="Kiwen Suwi"]'),
  ).toHaveCount(16);
  await setArtwork("Ice & Ember");
  await expect(page.getByLabel("Draft recovery status")).toHaveText(
    "Draft saved locally",
  );

  // The timed example must keep the prompt clear of the pieces and swap it
  // for the solution in the clean capture window at exactly the landing.
  if (await button("First position").isEnabled())
    await button("First position").click();
  await button("Load timed puzzle").click();
  await seekTime(1200);
  await expect(captureBoard.locator("[data-countdown]")).toHaveText("2");
  await expect(captureStage.locator('[data-caption-slot="top"]')).toContainText(
    "Can you win",
  );
  await seekTime(3700);
  await expect(captureStage.locator('[data-caption-slot="top"]')).toContainText(
    "A knight fork",
  );
  await button("Nf6+").click();
  await page.setViewportSize({ width: 320, height: 800 });
  assert(
    await page
      .locator(".shorts-tools button")
      .evaluateAll(
        (buttons) =>
          buttons.length === 4 &&
          buttons.every((b) => b.scrollWidth <= b.clientWidth),
      ),
  );
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByLabel("Open board project file").setInputFiles(creatorSave);
  await expect(page.locator(".notice")).toHaveText("Project opened.");
  await setArtwork("Ice & Ember");
  await expect(page.getByLabel("Draft recovery status")).toHaveText(
    "Draft saved locally",
  );

  // A second editor can navigate the shared draft until another tab saves a content change.
  let other;
  if (desktop) {
    const opening = desktop.waitForEvent("window");
    await desktop.evaluate(({ BrowserWindow }, filename) => {
      const win = new BrowserWindow({ width: 1240, height: 860 });
      void win.loadFile(filename);
    }, standalone);
    other = await opening;
  } else {
    other = await context.newPage();
    await other.goto(pathToFileURL(standalone).href);
  }
  other.on("dialog", (dialog) => dialog.accept());
  try {
    const elsewhere = other.getByLabel("Draft recovery status");
    await expect(elsewhere).toHaveText("Draft saved locally");
    await other
      .getByRole("button", { name: "Next position", exact: true })
      .click();
    await expect(elsewhere).toHaveText("Draft saved locally");
    await page.getByLabel("Project title").fill("Newer draft survives");
    await expect(page.getByLabel("Draft recovery status")).toHaveText(
      "Draft saved locally",
    );
    await other
      .getByRole("button", { name: "Next position", exact: true })
      .click();
    await expect(elsewhere).toContainText("Another tab saved newer edits");
    await other.getByLabel("Project title").fill("Older tab’s local edit");
    await expect(elsewhere).toContainText("Another tab saved newer edits");
    await expect(other.getByLabel("Project title")).toHaveValue(
      "Older tab’s local edit",
    );
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Newer draft survives" }),
    ).toBeVisible();
  } finally {
    await other.close();
  }

  await position('[Event "Retiming a paused preview"]\n\n1. e4 e5 2. Nf3 *');
  await button("Next position").click();
  await button("Marks & effects").click();
  await page.getByText("Fine-tune timing and motion", { exact: true }).click();
  const initialSeek = await page.evaluate(
    () => window.obsChessBoard.getTimeline().moves[1].start + 100,
  );
  await page.evaluate(
    (time) => window.obsChessBoard.renderAt(time),
    initialSeek,
  );
  await expect(captureStage).toHaveAttribute(
    "data-time-ms",
    String(initialSeek),
  );
  const positionBeforeEdit = await captureBoard.getAttribute("data-fen");
  const hold = page.getByLabel("After hold (ms)");
  await hold.fill(String(Number(await hold.inputValue()) + 1000));
  await expect(captureStage).toHaveAttribute(
    "data-time-ms",
    String(initialSeek + 1000),
  );
  await expect(captureStage).toHaveAttribute("data-playing", "false");
  await expect(captureBoard).toHaveAttribute("data-fen", positionBeforeEdit);

  await page.evaluate(() => {
    const read = File.prototype.text;
    File.prototype.text = function () {
      if (this.name !== "older-project.obsboard.json") return read.call(this);
      return new Promise((resolve) => {
        window.releaseOlderProject = async () => {
          const contents = await read.call(this);
          resolve(contents);
        };
      });
    };
  });
  const projectInput = page.getByLabel("Open board project file");
  const raceProject = JSON.parse(await readFile(creatorSave));
  raceProject.title = "Older project selection";
  await projectInput.setInputFiles({
    name: "older-project.obsboard.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(raceProject)),
  });
  await expect
    .poll(() => page.evaluate(() => !!window.releaseOlderProject))
    .toBe(true);
  raceProject.title = "Newest project selection";
  raceProject.style.pieceSet = "Ice & Ember";
  await projectInput.setInputFiles({
    name: "newest-project.obsboard.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(raceProject)),
  });
  const newest = page.getByRole("heading", {
    name: "Newest project selection",
  });
  await expect(newest).toBeVisible();
  await page.evaluate(() => window.releaseOlderProject());
  await expect(newest).toBeVisible();
  await expect(page.getByLabel("Draft recovery status")).toHaveText(
    "Draft saved locally",
  );

  // A browser lacking Canvas still loads the same saved project and shows flat art.
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...options) {
      return kind === "2d" ? null : original.call(this, kind, ...options);
    };
  });
  await page.reload();
  await expect(
    board.locator('img[data-depth-fallback="true"]').first(),
  ).toBeVisible();
  await button("Appearance").click();
  await expect(
    page.getByText("Depth rendering is unavailable.", { exact: false }),
  ).toBeVisible();

  assert.deepEqual(network, []);
  assert.deepEqual(errors, []);
  console.log(
    "PASS: offline editor and capture, Shorts timer, trail, attacks and badges, chess rules and variations, media and captions, bounded slow GIF decoding, replacement readiness, cross-tab draft protection, marks and Undo/Redo, project and PGN export, popup recovery, responsive layouts, 999-ply navigation, compact capture updates, 2D/2.5D/3D rendering, site references and credits, side-specific selection, mixed saves, missing pack fallback, overlapping local imports, creator looks at phone size, project-open race protection, and preserved seek position after retiming.",
  );
} finally {
  await desktop?.close();
  await browser?.close();
  if (temporary) await rm(temporary, { recursive: true, force: true });
}
