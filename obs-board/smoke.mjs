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
async function rightArrow(start, end) {
  await board.scrollIntoViewIfNeeded();
  const from = await tile(start).boundingBox();
  const to = await tile(end).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2);
  await page.mouse.up({ button: "right" });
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
  await rightArrow("h5", "f6");
  await expect(popup.locator('[data-mark="arrow"]')).toHaveCount(1);
  await page.getByLabel("Seek selected move").fill("300");
  await expect(popup.locator('[data-mark="arrow"]')).toHaveCount(1);
  await button("Stop").click();
  await rightArrow("h5", "f6");
  await expect(popup.locator('[data-mark="arrow"]')).toHaveCount(0);

  await rightArrow("f6", "e8");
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
  assert.equal(authoredMove.motion.before, 700);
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
  await expect(page.getByRole("status")).toHaveText("Project opened.");
  const landingMs =
    authoredMove.motion.before + authoredMove.motion.travel + 160;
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
  await rightArrow("e4", "e5");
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
  await expect(page.getByRole("status")).toHaveText("Project opened.");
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
  await expect(page.getByLabel("Before hold (ms)")).toHaveValue("460");
  await page.getByLabel("Before hold (ms)").fill("0");
  await expect(page.getByLabel("Before hold (ms)")).toHaveValue("460");

  await page.getByLabel("Seek selected move").fill("460");
  await expect(replaceOverlay).toHaveCount(0);
  await expect(sourcePiece).toHaveCSS("opacity", "1");
  await expect(sourcePiece).toHaveClass(/moving-piece/);
  await page.getByLabel("Seek selected move").fill("880");
  await expect(captureBoard.locator('[data-piece="f6"]')).toHaveCSS(
    "opacity",
    "1",
  );

  const originalMeme = page
    .locator(".layer-list details")
    .filter({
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
  const spillOptions = page
    .locator(".layer-list details")
    .filter({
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
  await expect(page.getByRole("status")).toHaveText("Project opened.");
  await page.evaluate(() => window.obsChessBoard.renderAt(240));
  await expect(spill).toBeVisible();
  await expect(sourcePiece).toHaveCSS("opacity", "0");
  await page.evaluate(() => window.obsChessBoard.renderAt(700));
  await expect(spill).toHaveCount(0);
  await expect(sourcePiece).toHaveCSS("opacity", "1");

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

  assert.deepEqual(network, []);
  assert.deepEqual(errors, []);
  console.log(
    "PASS: standalone file offline, legal moves, castling, en passant, promotion and variations, animated GIF seek, mark Undo/Redo, project and PGN export, popup playback and reattach, bundled reactions and deterministic follow-ups, PGN wheel and rail navigation, Neo and mixed sets, square replacement and spillover, responsive layouts.",
  );
} finally {
  await desktop?.close();
  await browser?.close();
  if (temporary) await rm(temporary, { recursive: true, force: true });
}
