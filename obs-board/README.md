# OBS Chess Board

Save [obs-chess-board.html](obs-chess-board.html) to your computer and double-click it in Chrome or Edge. From GitHub’s file view, use **Download raw file**. The single HTML file includes the chess rules, artwork and example. You can open it offline.

## Try a nine-second puzzle

Go to **First position** and click **Load timed puzzle** below the board. Press **Play sequence** to see the question, the knight fork and the queen capture. Select **Nf6+** to change the question, animation and answer. Save your current work before loading the example.

### Shorts effects

Choose a move in **Moves & puzzle**. The **Shorts effects** panel appears below the move list and at the top of **Marks & effects**. Click a button to apply and preview an effect. Click it again to turn it off. A star in the move list identifies moves with these effects.

| Control | What viewers see |
| --- | --- |
| **Countdown** | A one- to five-second timer on an empty square and a shrinking border. The timer runs before the move’s hint, hold and meme. Enter a question in **Top caption until landing**. In **Captions**, set the answer to **On landing**. Choose outside captions to leave every square visible. |
| **Comet** | A tapering trail follows the piece through its actual slide, jump or flip and disappears on landing. |
| **Attacks** | Animated arrows and brackets pick out up to two attacked pieces, prioritizing the king and queen. Discovered checks start at the checking piece. With no targets, **Move trace** shows the path just played. The lines describe attacks, including attacks by pinned pieces. They do not predict the best reply. |
| **Badge** | A symbol pops onto the upper right of the destination. Both move squares take its color. Pick `!!`, `!`, `!?`, `?!`, `?` or `??` yourself. The board does not score the move. |

**Accent** sets the timer, trail and arrow color. **Reveal** sets how long the lines and badge stay up. A longer reveal extends short moves without changing the saved after hold. **Replay move** includes the full countdown. When you change a trail, line or badge, playback skips straight to the motion. Click the **Shorts** timeline row to inspect a frame. The effects are saved in projects and Move Looks. Attack lines update to match each new position.

For a quiet lesson, try **Countdown** and **Attacks** alone. For a fast capture, try **Comet** with a short badge reveal. When fitting a recording range to a target length, the countdown scales with the rest of the sequence.

## Make a short

1. The editable knight fork opens on first launch. Later launches recover the last local draft. Stepping through moves saves the position separately so embedded media is only written when that media changes. Try **Reveal hint**, then **Reveal solution**. For your own puzzle, choose **Paste FEN or PGN**, paste a position and play the solution on the board. You can also open **Position editor** to place pieces yourself.
2. Click a move and use the drawing toolbar below the board. Right-drag between squares to draw an arrow or right-click a square to mark it. Open **Marks & effects** to fine-tune its color, opacity, and timing. For a meme before the move, choose **Starting square** and **Before move**.
3. Choose a motion and an optional follow-up. Open **Marks & effects** to keep the preview visible while scrolling the inspector. Use **Play this move**, click a track to preview its cue, or drag the playhead to inspect a frame. **Fine-tune timing and motion** includes the before and after holds for leaving room to narrate. A mark assigned to **On landing** or **After move** gets a brief display window even when the after hold is zero.
4. Click **Open capture view**, then step or play from the editor. The capture window follows the editor, including appearance, hints, playback and pauses. If the browser blocks the popup, use **Board only** in a regular browser window and press Esc to return to editing.
5. **Save project** stores all authored variations and visuals, including the local media. PGN import keeps main lines and nested variations. To revisit a branch, select its parent position and choose the continuation under **Variations**.

After you paste a PGN, click any move in the numbered White and Black columns. The current move stays visible as you navigate. Scroll down over the board to advance a move and scroll up to go back. The wheel works in the editor and the capture window. Use Left or Right outside the board to step through the active line. Tab onto the board, then use the arrow keys to move square focus and Enter to select. **Pick square on board** focuses the current anchor so you can reposition it with the keyboard. On wide screens, use **Move panel** to place the tools and moves on either side. Space plays or pauses. Ctrl+Z undoes edits and Ctrl+Shift+Z redoes them. The board accepts clicks and drags for moves.

### Board appearance and drawing

**Appearance** includes square palettes, three finishes, custom colors, and ready-made board looks. In **Piece library**, filter by source and pick **White**, **Black**, or **Both** before choosing an artwork card. Open **Full set and credits** to inspect all twelve pieces, see the artist, and follow the source link. Neo comes from Chess.com. The Lichess sets include Cburnett, Merida, Chessnut, Fantasy, RhosGFX, Spatial, and Kiwen Suwi. Firi comes from PyChess Variants. New PGNs keep your current appearance. [Neo artwork notice](NEO-ARTWORK-NOTICE.txt) · [Additional artwork credits](PIECE-ARTWORK-NOTICE.txt)

Under **Creator looks**, **Pixel Arena** pairs original mint-and-berry pixel pieces with a violet board. **Pocket Board** pairs neverRare’s minimalist Kiwen Suwi artwork with a peach board. **Neon Tactics** pairs a slate board with the icy blue and copper **Ice & Ember** finish on the original 3D Staunton pieces. Each piece set and palette can also be chosen separately. The Lichess catalog includes a pixel-art set and Kiwen Suwi. [Lichess Pixel set](https://github.com/lichess-org/lila/tree/63b61af64fcb1e58e0f35c0c742b242ed22d58f3/public/piece/pixel) · [Kiwen Suwi source](https://github.com/neverRare/kiwen-suwi/tree/7e8f3e473f43474baeebed01e76f054cb06c0100)

Open **Site references** to see the Take Take Take iOS screenshot and the Chess24 community artwork archive. Try **Broadcast Lavender** with Cburnett or **Archive Walnut** with Spatial for offline looks based on those board references. The cards show the bundled artwork used by the offline looks. The links open the source artwork and screenshots in your browser. [Take Take Take screenshot](https://github.com/srikanthamsa/snse/blob/aa777cbd4535779c35f96cbe7a846473cc2ccc0a/Resources/Fixtures/taketaketake-start.png) · [Chess24 community archive](https://github.com/orklann/chess24/tree/e16ff38bfa26042d3e7c5733e973434c35b4a59e)

**Import local piece pack** takes twelve local PNG, JPEG, WebP, or GIF files named `wK`, `wQ`, `wR`, `wB`, `wN`, `wP` and their Black counterparts, with image extensions. Import applies the pack to White and respects any explicit Black choice. The set cards or **Black piece set** can then apply the pack to Black.

Classic Blue, Ocean Blue, Lavender, and Maple use colors from Lichess’s published board theme definitions. [Lichess palette reference](https://github.com/lichess-org/lila/blob/63b61af64fcb1e58e0f35c0c742b242ed22d58f3/ui/lib/css/theme/board/_boards.scss)

In **Appearance → Piece artwork**, **Studio Ink** is a clean 2.5D set for lessons and **Tactics Rim** adds a warmer face and a bolder edge for featured tactics. **Edge thickness** changes the depth of both 2.5D sets. **Staunton 3D** uses six sculpted models, with a fixed orthographic camera and distinct light and dark finishes. White and Black can use different sets, and earlier projects keep their saved artwork. Open **Compare the knight flip in 9:16** to replay the same move with flat, illustrated depth, and sculpted pieces.

With depth pieces selected, **Flip** turns the piece to show its side and back. A partial turn eases back to the resting pose, and **Soft landing** gives the piece a small sway. For a short, mark the starting square **Before move** and choose one follow-up for the destination, such as **Target ring**. Preview it in the capture window at phone size to check whether the tactic reads with the sound off.

Pick a swatch or custom color in the drawing toolbar. Right-drag to draw an arrow. Right-click to fill or outline one square, depending on **Right-click square**. Hold **Shift** for red or **Ctrl** / **⌘** for blue. To cover several squares, choose **Fill squares** or **Draw boxes** under **Left button**, then drag between opposite corners. Press **Esc** to cancel a drag. Repeat a mark in the same color to remove it or in a different color to recolor it. Marks belong to the visible position, including when you draw on a paused preview, and appear in the OBS capture window.

## Reaction GIFs and effects

Choose a move, open **Marks & effects**, then click **Reaction GIFs → Browse reaction GIFs**. The eight built-in reactions include **Oh no, my queen**, **Brilliant !!**, **Holy hell**, **Facepalm**, **Find the move**, **Good game**, **Checkmate** and **Flagged**. Hover a tile for a quick look and click it to place and preview the GIF. The queen and puzzle prompts fill the starting square and lengthen short before-move holds to 0.7 seconds. The others start on landing. Expand the overlay to adjust placement, phase, delay, length and fade. Use **Add overlay image** for your own GIFs and still images.

### Choose how a meme sits on a square

Select a move and open **Marks & effects → Reaction GIFs**. Choose **New meme style** before adding a local image or GIF. Open an existing overlay to change its **Square style**.

- **Replace piece** clips the artwork to one square and hides the piece once that overlay is ready to display. The piece returns when the overlay ends. During playback, GIFs keep showing completed frames while the decoder catches up.
- **Spill past square** extends the artwork into neighboring squares. Adjust **Spill size**, **Horizontal spill offset**, and **Vertical spill offset**. Use **Hide piece during spill** if you want the graphic to replace the piece. The editor outlines the anchor square, artwork, and capture boundary while you pause on the overlay. Transparent GIFs and PNGs let the board show through around the artwork.
- **Layer on top** keeps the original square overlay behavior. Existing saved overlays still open with their original placement.

New GIF uploads play one cycle by default, up to 12 seconds. A before-move square meme extends the effective hold if it needs more time to finish. Trimming or deleting it removes the extra time while preserving the authored **Before hold**. Older projects keep their previously saved hold values. Click **Play this move** to watch the whole sequence. The board’s outer edge crops any spillover. GIFs have no audio, so use OBS for sound effects.

Use **Pick square on board** in the overlay to place it directly on a square. The visual timeline has rows for motion, memes, and the follow-up effect. Drag a meme or follow-up to adjust its phase offset, or drag the handle at the right edge to trim it. The handle also accepts Left and Right arrows in 10 ms steps. **Preview size** adjusts the workspace preview. The separate capture window shows the board at its own size.

**Ghost trail** is a main motion that leaves fading copies of the travelling piece. **Board ripple**, **Impact streaks**, **Target lock**, **Capture sparks**, **Spotlight** and **Confetti** are follow-ups that you can combine with any motion. Choose one to preview it on the board. Adjust color, spread, intensity, delay and duration under **Fine-tune timing and motion**.

The reaction art is original. The queen and en passant ideas draw on public community examples, and the set includes general chess reactions. [Queen blunder reference](https://github.com/gvkunchev/BotezGambitDetector) · [En passant reference](https://github.com/Minimal-Alexi/Chess-Engine-API/issues/8)

## Add capture captions

Select a move or the starting position, then open **Marks & effects → Captions**. Enter a **Top caption**, a **Bottom caption**, or both. Choose **Whole move**, **Before move**, or **On landing** for timed playback. A narration cue can be copied into the bottom caption with one click.

**Inside board edges** fits an existing square capture. **Bands above and below board** reserves two stable text areas and makes the square board smaller within the capture window. Choose the layout before framing the source in OBS. Keep captions short for easier reading on a phone.

## Reuse a Move Look

In **Marks & effects → Move animation → Move Looks**, name and save a move’s motion, marks, follow-up effect, and memes. Select the saved look to apply it to one move or an explicitly selected recording range. Marks tied to the source move’s start and landing squares follow the new move. Fixed overlay squares stay fixed. The action can be undone, and the destination move keeps its captions and narration cue.

The library and any images it needs are embedded in **Save project**. Pasting another PGN or FEN carries the current look library into the new game.

## Record with the V5.67 OBS scene

1. In OBS, duplicate **01 | Shorts - Board + Facecam** and keep its **1080 × 1920** portrait canvas.
2. Open the board’s capture window. In the duplicate scene, add a **Window Capture** source and select **OBS Chess Board — Capture**. Resize the browser window toward a square, then crop away browser borders and any black margins. Reset or recalibrate the previous website source’s crop and zoom for this window.
3. In **Edit Transform**, fit the cropped board to **752 × 752** at **X 164, Y 334**. Keep the facecam at **752 × 423**, **X 164, Y 1209**, and keep the existing mic and camera sources.
4. Start recording in OBS. Step through the puzzle in the editor, click **Play sequence**, or open **Moves & puzzle → Record range** to set inclusive start and end moves. Check the runtime, add optional narration notes, and use **Replay range**. The downloadable cue sheet lists times relative to the start of the range. The capture window reconnects to the editor after a refresh. When it loses contact, it shows a disconnected message instead of continuing to display a frozen position. Use **Reconnect capture** in the editor to reattach.

In **Record range → Fit to length**, choose 15, 30, or 60 seconds, or enter a custom target from 1 to 600 seconds. **Replay range** scales playback and the cue sheet together while preserving the authored timeline. **Use original timing** clears the target.

| Source | X | Y | Width | Height |
| --- | ---: | ---: | ---: | ---: |
| Board | 164 | 334 | 752 | 752 |
| Facecam | 164 | 1209 | 752 | 423 |

## Transfer chess data to Chess Animation Studio

**Copy FEN** takes the visible position. If the clipboard is unavailable, the board opens a read-only copy dialog with the FEN selected. **Export PGN** saves the active line and includes setup tags for custom starting positions. PGN import keeps nested variations. PGN export uses the line you selected. Use the saved `.obsboard.json` project for alternate lines, marks, motion, overlays and custom artwork. Chess Animation Studio can use the FEN and PGN through its existing import workflow. A future Studio frame adapter can use the following browser API.

- `window.obsChessBoard.getTimeline()` returns the active line’s duration in milliseconds and the `id`, `san`, `start` and `end` of each move.
- `window.obsChessBoard.getRecordingRange()` returns the authored start and end, fitted duration, and playback speed for the current range.
- `window.obsChessBoard.renderAt(ms)` pauses at a clamped time in the active line. Allow the browser to paint the next frame before taking a screenshot. When seeking into an image overlay for the first time, allow its image to load and the GIF frames to decode. The capture popup receives the same seek.
- GIF frame seeking uses the browser’s `ImageDecoder` to load frames on demand. Browsers without that decoder show a still preview. Current Chrome or Edge supports frame-accurate playback. Local images are limited to 4 MiB each and projects to 20 million characters of embedded image data.

## Build and verify

Run from the repository root.

```sh
npm ci
node obs-board/build.mjs
npx vitest run obs-board/shorts.test.ts
npx tsc -p obs-board/tsconfig.json
npx playwright install chromium
node obs-board/smoke.mjs
```

The smoke test opens the generated file via `file://` with networking disabled. It also runs with `OBS_BOARD_TEST_ELECTRON=1` on a graphical desktop using the repository’s Electron Chromium. The HTML includes the artwork and dependency notices. To regenerate the original sticker art, run `python obs-board/reactions/generate.py` with Pillow and DejaVu Sans installed.

## Desktop implementation

The browser build uses the shared project model and playback clock. Draft storage, capture-session bookkeeping, and GIF decoding live in dedicated modules. A future Electron package can reuse the renderer and project files, provide native draft storage, and host the clean capture view in a dedicated window. The current release opens as a self-contained HTML file.

The preview and capture window follow the browser’s animation frames. The editor clock and timeline cursor refresh ten times per second during playback. Small move edits send just the changed positions to the capture window. System clock corrections leave an active recording’s timing intact. An overlay upload stays attached to the move selected when the file was chosen, so you can keep navigating during the import.

If another editor tab saves a newer draft, the older tab shows a draft conflict. **Save project** exports that tab’s own edits as a file. Reloading after saving the file opens the newest browser draft.

When you choose project files in quick succession, the newest selection takes precedence. Changing the duration of an earlier move preserves the frame of your paused preview as the move shifts on the timeline.

The three depth sets are original meshes bundled in the HTML. The shared Canvas renderer uses depth testing and caches orthographic poses. It runs offline without WebGL. If Canvas depth rendering is unavailable, the editor shows a message and both windows use their flat fallback artwork.
