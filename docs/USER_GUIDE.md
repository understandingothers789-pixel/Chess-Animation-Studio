# User guide

## Edit a vertical short

1. Select a move in **Full Game**, then choose **Make a Short from this move**. This appends an opening position, the move, and a final hold to the storyboard and sets the output to 9:16.
2. Open **Presets**, choose a preset, and check the components you want to apply. The library lists the changed settings for the previewed move. Pause on a frame and toggle between the original and preset to compare it.
3. Expand **Move frames → Effect timing**. Choose an event and a music hit. **Pin to hit** adjusts the selected event, while the time readout shows how far it is from the hit in milliseconds and output frames. Check the readout again after editing the music or earlier moves.
4. In the opening inspector, use **Source in-point and crop** to scrub through the original clip and drag its square crop. Apply the trim, then select **Play entire opening** to check the video and player reveal in the composition. Collect the project if you need to move its original video with it.
5. Use **Export MP4** to check the output, track render progress, and reveal the finished file. Use **Files → Browse recovery checkpoints** to find unsaved edits by project.

Historical screenshots and validation reports are in the GitHub repository.

Extract the portable ZIP and open Chess Animation Studio.exe. The application works locally. Configure FFmpeg in Files before exporting; Stockfish is optional. Online opening lookups are optional and can fail without preventing editing or export.

## Make a chess tip with the OBS-style layout

1. Import a PGN or FEN and click **Make a chess tip** beside the editing modes. Choose **30 seconds**, **10 seconds**, or **5 seconds**. Use the starting position for a static explanation or select a move to demonstrate.
2. Write a hook, explanation and takeaway and check them in the portrait preview. The 30-second preset gives them 5, 17 and 8 seconds. After creating the draft, click a shot below the large preview to edit its text. Use **Board framing** for the full board (1×), a quarter board (2×), or tight detail (4×). Click a region on the focus grid or fine-tune with the sliders. Studio eases between shot crops over up to 450 ms.
3. In **Video layout**, use **Lesson text** for the lower panel or **OBS facecam** to move the lesson text above the board. Click **Present for OBS** and select **Chess Animation Studio — Presentation** as a Window Capture source. In a 1080 × 1920 scene, the panel starts at X 164, Y 1209 and is 752 × 423. Play and scrub from the editor. OBS handles the mic and facecam.
4. For a Studio-rendered video, use **Import narration or music**. Open **Captions & transcript** to add timed captions beneath the lower panel, then preview the storyboard in **Export MP4**.

Use **Edit move animation** from the demonstration shot to open its source move and preset library. Open **Full storyboard tools** for shot timing, music beats, transitions, and additional text layers. Projects with an existing storyboard require confirmation before replacing it. Undo restores its shots, output beat markers and timed transcript.

### Record a Studio tip in the V5.67 OBS collection

1. In the **Aitum Vertical** canvas, duplicate **01 | Shorts - Board + Facecam** so you have a scene for the Studio layout and a scene for the live browser board.
2. In Studio's **Make a chess tip** dialog, choose the duration and select **OBS facecam**. Choose **Present for OBS** to play a take live, or export the storyboard as an MP4 for a take you can replay.
3. In the duplicate scene, add a new **Window Capture** for the clean Studio presentation window or a **Media Source** for the exported MP4. Fit the new source to the entire 1080 × 1920 vertical canvas and place it beneath the facecam. Hide the browser board and artwork in the duplicate scene since Studio supplies the board, frames, and series title. The existing facecam fits Studio's lower panel at X 164, Y 1209, W 752, H 423. Keep the OBS mic for live narration, or mute it while playing an MP4 that already includes narration.
4. Use the V5.67 or V5.68 Lua zoom controller for the original browser capture scenes. They both target the same browser capture and crop filter, so keep one zoom controller active in OBS. For the Studio source, set the crop in each shot's **Chess tip framing** controls and fit the complete portrait source in OBS.

## Find caption and animation tools

Open **Quick start** for a guided path from importing a game to checking export. It links directly to the game importer, caption tools, and move animations.

Open **Captions & transcript** beside the preview in Full Game or Storyboard. Choose **On the board**, **Above the board**, or **Below the board** to add text at the playhead and open its inspector. **Existing captions & text** searches the current timeline by text or shot name. Choose a result to jump to its time and edit it. For timed lyrics or narration, use **Lyrics & timed captions** and scrub the playhead or click a phrase in **Phrase preview** before generating captions. Importing or saving lyrics opens **Review and generate captions**. Use the **Review & generate** button to jump back there.

Use **Enter lyrics** at the top of the dialog to put in your own words. In **Video preview**, switch between **Current captions** and **Draft captions** to check the text and word highlighting on the actual composition. Click a phrase or drag the preview playhead to see the corresponding frame. Use **Generate karaoke captions** or **Generate short captions** when the draft is ready.

In Full Game, select a move and click **Animate move** beside the preview. Choose a preset to preview it on the board, then apply it or open **Apply & fine-tune**. **Tune current move** opens the move inspector. **Composition effects** opens controls for effects across the video.

## Fit a full game and add board captions

Right-click any move in **Full Game** and choose **Select all moves** or **Fit game to duration…**. Pick **30 seconds**, **60 seconds**, or enter a custom duration. The intro and outro count toward the total. Each move gets an equal clip length, including its holds and effects. Board marks travel with their moves. Music and text keep their timeline positions, and move beat pins are cleared. Use **Undo** to restore the prior timing.

When the timeline extends past the window, use the **Scroll timeline** slider or its arrow buttons. **Fit timeline** changes the view zoom only.

In **Captions & transcript**, choose **Above the board** or **Below the board** to add text at the playhead. These buttons reserve room in the current output format. Edit the text and duration in the inspector. **Tools → Room for captions** controls the extra space.

## Storyboard ideas

- Open **Story templates → Puzzle Challenge**, choose a countdown length, and preview the three shots. The countdown holds the position until the move plays. Edit the numbers and answer caption in the shot's text layers.
- Choose **Story templates → Cold Open Replay** to open on the result of your first selected source move. The template circles the piece to watch in the setup, shows the move at normal speed and then at 0.6×, and returns to the opening position and headline for a loop. A starting-square meme plays on the first pass. The replay skips the pre-move wait and trims extra idle hold while keeping the move effect and its follow-up. Preview the five shots before applying, then edit their captions, framing, and timing.
- Choose **Tactical Breakdown** to spotlight a move and show its route. The final shot also marks a checked king and its attackers, or the rook's path when castling. Edit the arrows, rings, and caption in the shot inspector.
- Select a move shot in **Storyboard**, set **Replay speed**, and click **Add slow-motion replay**. The replay appears immediately after that shot and plays at the chosen fraction of its speed. You can trim it and edit its captions, effects, and camera independently.

- Choose **What If They Took?** on a move with a played reply and a different saved variation or a Stockfish sacrifice continuation. Choose **Alternative reply** and preview the two lines. Both start from the same board with fixed framing. Applying a Stockfish continuation saves it as an editable variation.
- After **Preview template**, use **Open live preview** to play the draft with its soundtrack and captions. Use the checkpoints to jump to a shot or a move landing. The draft plays at its final placement, including the soundtrack offset when you append to an existing sequence.

## Align a storyboard to music

Open **Storyboard → Beat planner** after adding move shots. Choose the priority shot and cue, then set the maximum shift and click **Find beat matches**. The planner favors stronger music hits for the priority cue and uses landings on surrounding shots. Enable **Include detected soundtrack hits** to use the waveform analysis alongside authored output markers. Existing pins, disabled output hits, timing locks, trims, and shot boundaries are respected.

Uncheck any suggestion, then choose **Preview beat plan** to hear the result. **Apply selected matches** saves the checked pins in one undoable edit.

## Edit dark-square music flashes

In **Music → Dark-square beat pulse**, enable **Pulse dark squares** and choose a sensitivity. **Lenient** uses every enabled beat in range. **Balanced** keeps stronger hits and accents. **Accents only** uses all marked accents. **Strict** keeps the strongest accents and spaces automatic flashes at least 0.4 seconds apart.

Open **Edit individual flashes** to seek to and adjust any marker. The list follows the playhead until you browse to another page. Filter to beats that will flash or to manually edited beats. You can also right-click a beat on the Full Game timeline and choose **Dark-square flash**. **Skip** suppresses the flash, **Always flash** overrides sensitivity, and **Auto** follows the current sensitivity. The beat stays available for timing. In Storyboard, these controls use output markers under **Soundtrack & output beats**. You can also select a beat on the storyboard waveform and edit its flash there.

## First composition

Open **Opera Game with original music**. Space plays/pauses, the transport slider seeks, and the timeline selects moves. Click a move in Game to edit its effect. Selecting a move seeks to its departure; play or scrub through it to inspect the animation.

The Presets tab applies presets to the selected move, checked moves or all moves. Slow sway makes one broad lean each way over 2.2 seconds by default. Spin exposes a real 0.036-square-thick edge. The reverse is the mirrored physical back of the illustration. Intensity changes movement/growth effects; exact settings are in the Move inspector.

Use Camera for per-format framing. Route includes the endpoints, Follow tracks the moving piece, Manual gives explicit pan/zoom, and Full returns to the board. Effects controls highlights, ribbon trails and badges. Keys uses normalized 0–1 move time; positions are board-square units, rotations degrees, scale a multiplier. A key overrides its channel's preset evaluation. At the move's end the legal position, size and upright orientation are restored.

Give a refined effect a preset name in Move, then save it. Copy/Paste transfers the settings category you choose between moves. Undo/redo covers project edits. Changing overall move duration preserves normalized key times and shifts subsequent moves. Music offsets remain fixed unless edited.

## Sync a game to music

Under **Music → Land moves on beats**, choose which markers to use and how much each move may change duration. **25%** keeps timing close to the current pace. **Wide** uses the full automatic range. The planner compares several consecutive landings before choosing beats and gives saved pins priority.

Use **Preview timing arrangement → Review proposed landings** to compare the old and proposed times. Check any **Pin conflict** rows for saved assignments that are out of reach. **Apply timing** commits the arrangement in one undoable edit.

## Polish move motion

Built-in presets and new games use the **Polished** motion profile. Slides build speed briefly before slowing into the square. Hops and flips ease through their lift and touchdown, while trails, capture effects, and beat zooms have smoother transitions.

Use **Move → Movement → Motion profile** to switch between **Polished** and **Classic**. For an existing game, open **Presets**, choose **All moves** under **Apply animation to**, expand **Advanced apply options**, and click **Polish motion for target moves**. This applies the profile to the current line and keeps move timing, beat assignments, and custom keys. Undo restores the previous profiles in one step.

## Tune a move

Select a move and open **Browse and preview presets**. Click a card to audition the move. The comparison bar above the board offers **Departure**, **Mid-move**, **Landing**, and **Settled** checkpoints. **View original at this frame** compares the same part of the move even when the preset changes its speed. Use **Play original** or **Play preset** for a moving comparison. Apply to the active move, checked moves, or all moves using the buttons above the preset cards. The default applies movement while keeping timing, camera, effects, and existing keys. **Replace all settings** also applies the preset's timing and look. Timing locks still protect locked moves.

For **Piece flip**, use **Hop height**, **Flip direction**, and **Flip turn span** to adjust the somersault. Choose an enabled marker in **Landing beat** to retime the active move. The inspector reports the landing time and the shift to subsequent moves. Under **Effects → Beat spotlight**, choose **Lead into landing** to bring the zoom in around the same cue. The smooth rhythm exposes zoom amount and ease times. Open **Advanced spotlight settings** for lighting, color, shake, and particles.

The selected move's departure, landing, and spotlight cues appear on the timeline. The playhead snaps to frame-independent cue times, including enabled beats. Frame stepping follows the rate in the export dialog. Under **Keys**, the dashed curve shows the preset. **Key current value at playhead** creates an editable curve sampled from the preset on first use. The key list shows move-relative seconds and the output frame number.

Save a tuned move under **Preset name**. In Presets, select a saved preset to update it from the active move, or download it as JSON and import it in another project. Use the **Effects** workspace if you need more room for the preview.

## Feints, curved moves, and board ripples

Choose **Feint & strike** or **Sidewind glide** in Presets to see a live preview before applying them. Feint & strike steps slightly forward, pulls back, then commits. **Move frames** includes the feint peak and commit point. Adjust **Feint distance** under Advanced movement. Sidewind glide uses **Curved path** to control how far the piece sweeps to each side.

**Move → After effect → Board ripple** adds a traveling tint that starts on the destination square after the piece settles. Set its radius, color, strength, delay, and duration. Use **View after-effect peak** to inspect the wave. In Full Game you can pin **After-effect start** from the effect timing controls. In Storyboard, select an output beat and pin the shot's **After-effect start**.

## Impact streaks and Target lock

Select the payoff move, then choose **Add animation or effect → Impact streaks** or **Target lock**. Both are also available under **Move → After effect**. Impact streaks burst out from the destination at landing. Target lock frames the destination with corner brackets and dims the surroundings once the piece settles. The follow-up is independent of the main movement preset.

Adjust **Accent color**, **Accent spread**, **Strength**, **Delay**, and **Duration**. Click **View after-effect peak** to inspect the result. Leave the streak delay at zero to fire on the landing beat, or use **After-effect start** to align the burst to a later hit. Target lock starts when the move finishes and can be pinned to a later hit the same way.

## Threat Reveal and Piece Afterimages

Use **Add animation or effect → Threat Reveal** to draw newly opened attack lines and outline the targets of a fork. Under **Move → After effect**, check the squares to show and adjust color, strength, duration, and delay. Zero delay starts the reveal at landing. Use **After-effect start** to place it on a soundtrack hit. A move without a new attack or fork shows a message in the inspector.

Choose **Add animation or effect → Piece Afterimages** for fading silhouettes that follow the piece’s position, turn, and size. In **Effects → Piece Afterimages**, adjust count, spacing, opacity, fade, and color, then use **View afterimages in preview** to inspect the motion. The silhouettes fade before the landing and can be used alongside a follow-up.

## Draw board marks

Seek to the lyric or soundtrack cue, then click **Board draw** above the preview. Drag an **Arrow** between two squares or click its endpoints. Click a square with **Square** or **Circle** selected to outline it. Press **Escape** to leave drawing mode.

Each mark gets a clip in the shared **Board marks** track at the bottom. Move labels divide the track into segments. New marks start at the playhead and end with the current move by default. Drag the clip to move it or use its end handles to change when it appears and disappears. Gold ticks show soundtrack beats. Clip edges snap to nearby beats while dragging. Hold **Alt** for free timing. In Storyboard, the marks belong to their shots and follow them when reordered.

## Contextual editing and hover menus

Right-click a move, camera clip, effect clip, annotation, or music/beat lane for commands that apply to that object. Hover a submenu arrow for a side-opening flyout; the parent stays highlighted. Click also opens it. Arrow keys navigate, Right opens a child, Left returns, Enter chooses, and Escape closes. Shift+F10 opens the focused clip's menu. On constrained layouts, Back returns to the previous level.

Copy/Paste separates Movement, Camera, Effects, Timing and Everything. Right-clicking a member of a multi-selection keeps the group; Edit labels and the inspector show the selected count. Exact duration opens and focuses the Duration input. Timing-locked moves retain their timing, including during presets and bulk edits.

Choose **Bulk edit from [move]…** to review the source move, category, chess group, affected count and locked count. Nothing changes until Apply; one Undo restores the whole operation. Quick **Apply [move]’s settings to…** flyouts offer the same chess groups. Camera configuration uses the active output format; Everything includes all formats.

The selection bar keeps Preview, Preset, Edit and More actions available without right-click. Music menus link directly to dark-square pulses and knight horse sound controls. Right-click a visible preview annotation to edit it, a board square to create annotations, or empty preview space for fit, zoom/pan reset, guides, FEN, PNG and fullscreen. Full preview opens portrait compositions enlarged. Choose **Fit** to see the full frame. Opening a menu keeps playback running; annotation edits pause when chosen. FEN is the position after the last landed move. PNG feedback confirms download initiation; the browser or operating system handles final placement.

See the [0.2.29 report and screenshot gallery](https://github.com/understandingothers789-pixel/Chess-Animation-Studio/blob/studio-v0.2.54/docs/context-menu-029/REPORT.md).

## Import and legal input

Paste PGN or FEN in Game, or choose a local file. Variations remain separate selectable lines; raw PGN is retained. Matching legal prefixes retain effects when that option is enabled. Switching variations preserves each line’s saved move settings. Older SAN-only lines inherit matching settings when first opened. Imports are validated in a worker and do not replace the project on error.

At a displayed chess position, click a movable piece and then a legal destination. The status bar lists its legal destinations. Legal input creates a new variation. Use the promotion selector before entering a promotion. Before the first move, the starting position is editable; during a move, legal input uses the preceding completed position.

## Audio and beats

Import a music file in Music and wait for decoding. Pause/restart playback after changing soundtrack, cue or timing settings so queued audio is rescheduled. **Analyze waveform & likely beats** analyzes both channels and ranks likely hits by strength. Review the markers against the music when you need an exact downbeat. Drag beat markers on the waveform or edit their numeric times, accents and enabled state. Double-click empty space in the music lane to add a marker; arrow keys move a focused marker by 0.01 seconds.

Source-timed markers follow source trim and project offset edits. Corrections update their source-time anchor. Preview timing arrangement shows how many moves can land on usable markers while respecting locks and 0.5–5 second duration limits. Apply is one undoable edit; Cancel preserves the project. A move may also choose a specific enabled landing marker. If it is unreachable within the limits, it is left unmatched.

Import local sound effects, select one, preview it, and assign it to a move landing. Cue offsets are relative to that landing; volume and sound bus remain adjustable. Music, chess sounds and effect sounds have separate volume controls. Automatic chess cues use original synthesized sounds.

## Rap karaoke captions

Open **Captions & transcript** and import word-timed lyrics or transcribe locally with Whisper. For a dense mix, click **Import vocal guide** and choose a vocal-only file with the same starting point as the soundtrack. The guide supplies timestamps while the original song stays in the mix.

Choose **Rap karaoke · word highlight** and then **Generate karaoke captions**. The default is three words per phrase, with a bright active word and a dark, rounded background in the vertical safe area. Change the active word color or phrase size before generating. Seek by clicking words in the transcript. SRT and WebVTT highlights use estimated timing within each cue. Use word-timed JSON or correct the individual timestamps for precise lyric hits.

Use **Enter lyrics manually** to write the lyrics without transcription. Set a start and end for the line or verse, then save it. Studio spaces the words evenly as a first pass. Click any word to refine its text and exact timestamps. To repair a transcript where Whisper missed or added words, save your corrected line over the affected time range. **Replace entire transcript** starts the transcript over with your wording. Generate karaoke captions after editing.

**Correct with written lyrics** replaces words while retaining their timestamps when the lyric sheet has one word for each timed word in the same order. If recognition skipped or added a word, import a verified word-timed file for that passage before generating.

## Formats and atmosphere

Choose Landscape, Vertical, Square or Square in vertical. Camera settings and composition layout are stored per format, while moves and music remain shared. Square in vertical uses a square viewport within the vertical canvas. Layout Y moves it up or down. Background images retain their aspect ratio through cropping. Light/dark square colors remain independent, and beat pulses affect only dark squares.

## Analysis and assets

Choose Stockfish in Files before engine analysis. Analyze the selected, checked, or all moves. Book suggestions require enough Masters games and configured frequency; a service failure is labeled unavailable rather than not-found. Some deployments of Masters require a bearer token; enter it locally if needed. Windows credential encryption protects it; it is never part of the project.

Rated moves display a colored badge at the top-right of their destination square. Play the move or choose **Move frames → Settled** to inspect it. The bundled **Opera Game with original music** includes a Stockfish 17.1 review and starter-book markings, so it shows notation offline. Manual badges override suggestions without deleting the book or engine data. Built-in badge art is original. Import a local image or version-1 badge manifest for alternate artwork; source and guidance are preserved. See BADGE_PACK.md.

Missing files are shown in Files and in the status bar. Relink replaces references across music, sounds, badges and layouts. Removed or changed files invalidate preview/audio caches. Collect assets into portable project writes a new project folder with copied assets and relative paths.

## Saving, recovery and presentation

Save/Save as writes a versioned .castudio file using a flushed temporary file and rename. Autosave writes recovery checkpoints after a short idle period and at close. Use **Files → Browse recovery checkpoints** to find unsaved edits or earlier checkpoints by project.

Present opens a clean companion window controlled by the editor. F11 toggles fullscreen and Escape exits fullscreen. In OBS add a Window Capture source, choose the presentation window and set your canvas to the same aspect ratio. Practical OBS capture and Resolve import still require validation on your machine.

## Export

Choose Export MP4, select a range and output path, then render. Frames are evaluated at exact timestamps at 60 FPS; the last frame count rounds upward for a partial frame. FFmpeg writes H.264 yuv420p with AAC audio. Auto encoding probes actual hardware encoder execution and falls back to libx264. Cancellation stops the worker and encoder, removes temporary files, and preserves the project and any previous destination file. A hard process kill can leave a temporary export folder beside the destination.

## Local data location

The fresh implementation uses `%APPDATA%\ChessAnimationStudio-Fresh` on Windows. Settings, one recovery snapshot, encrypted optional credentials, caches and rotating logs are stored there. It does not reuse or overwrite the older implementation's recovery/settings directory. Project files remain wherever you save them.

## Updates in 0.2.4

Half sway is a one-sided lean and smooth return to upright; Slow sway still leans both ways. Set Sway cycles to 0.5 for the one-sided form. Click moves normally to select one, Ctrl-click to toggle, Shift-click for a contiguous range, or Ctrl+Shift-click to extend the selection. The move list and timeline support the same modifiers. Checked moves are the batch selection used in Styles.

After refining an action, open Styles and choose **Apply selected action to all moves & default** to use it throughout the composition and as the default on subsequent imports/board input. The separate import-default action leaves existing moves alone. Both edits are undoable.

In Scene → Snow & atmosphere, enable Ambient particles, then adjust **Particle size**, **Particle speed**, and **Particle opacity** (lower means more transparent). Count, drift, direction, softness, color, depth and over/behind layering are also editable. Existing saved projects retain their values; increase size/opacity if a saved project's snow is too subtle.

Scene → Board & pieces → Piece artwork includes **Neo**. It uses a smoothed contour reconstruction from the actual 140px Neo reference PNGs. This produces sharper scalable edges but does not recover missing original detail or guarantee pixel-identical high-resolution replicas.

## Board atmosphere and intro (0.2.5)

Open **Scene → Board atmosphere & intro**. Board effects is the master switch. Lighting shimmer changes brightness gently without blackouts; adjust its amount, speed and tint. Breathing rim light, traveling light sweep and vignette breathing each have independent strength, speed and color controls. Zero strength disables an individual effect.

Enable Zoom-and-turn intro to animate from a smaller, rotated board into the normal framing before the first move. Intro lead-in sets when moves begin; Intro duration sets the animation length, extending the lead-in if needed. Starting size and turn degrees set the initial framing (default 55% and 45°). A longer lead-in than duration holds the completed framing.

Enable Dark-square tempo pulses to pulse dark squares with a configurable BPM, color, strength and decay. This is a regular tempo clock; the existing Music marker pulses can still follow corrected soundtrack markers. Match the BPM to your track or use the marker controls for irregular timing.

New games use Slow sway for the first move when the project motion default is Clean slide. Existing edited moves and custom project defaults are preserved. Intro and atmosphere are evaluated at the exact playhead time in preview, presentation and export.

Five additional board-effect ideas were considered: breathing rim light, traveling light sweep, vignette breathing, destination ripples and corner-light accents. The first three are included in 0.2.5; the latter two are ideas for later versions.

## Intro clip and selection editing (0.2.6)

Click **Intro** at the beginning of the MOVES track, before e4. The right inspector offers **Zoom & turn**, **Gentle zoom**, **Board turn** and **Still board**. Edit the clip length, animation length, initial size and turn there. A longer clip than animation holds the completed framing. The clip shifts the start of the game; it is not a chess move.

Ctrl-click toggles individual moves; Shift-click selects a range; Ctrl+Shift extends it. The inspector shows the selection count. Changing **Move preset**, duration, sway or other Motion settings applies to every selected move. Camera and Look field edits and Paste also apply to the selection. Unchanged settings stay individual to each move. Editing individual keyframe points uses the active move; Clear keys applies to the selection.

## Snow controls (0.2.6)

Open **Scene**: **Snow particles · amount & appearance** is now the first section. **Particle count** controls how many flakes appear (0–400). Adjust size, speed, opacity (lower is more transparent), drift and color there. **Inside board only** is on by default, including for older projects; turn it off for snow across the surrounding scene. The board mask clips the full flake, including its soft edges, and follows the board during intro, rotation and camera motion. Flake size follows the board zoom. Layer controls remain available; flakes behind an opaque board can be hidden by it.

## Free funk track for music testing

Try **“Funkorama” by Kevin MacLeod**, a 3:21 funk groove listed at **101 BPM** in the creator’s catalog.

- [Official track page and license](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100474).
- [Download the MP3 from the creator](https://incompetech.com/music/royalty-free/mp3-royaltyfree/Funkorama.mp3).

The creator offers it under **Creative Commons Attribution 4.0**. It is free with credit, including commercial use; include this credit in your video description and note edits such as trimming:

> “Funkorama” Kevin MacLeod (incompetech.com)
> Licensed under Creative Commons: By Attribution 4.0 License
> https://creativecommons.org/licenses/by/4.0/

Download the MP3, then open **Music → + Import music → Analyze waveform & likely beats**. Play it, review/correct the suggested beat markers, and use the timing preview before applying alignment. For regular board color pulses, set **Scene → Board atmosphere & intro → Pulse BPM** to 101. The BPM clock starts at project time zero; music-marker pulses are preferable when you need the pulses to follow the track’s exact beat phase. No third-party track is bundled or automatically downloaded by the app.

## Resetting effects (0.2.7)

Use **Reset** beside an effect section’s heading to restore that group. Snow has a group Reset plus **↺** buttons beside each numeric setting, so you can restore particle size or count without changing the rest. Board-effect and move-motion numeric sliders also have individual reset buttons. Hover a reset button for its description.

Movement and timing restore the defaults for each selected move’s current preset. For example, Half sway resets to its own 1.6-second duration rather than changing to Clean slide. Resets apply to all selected moves and preserve settings in other groups. Camera reset affects the current output format; other formats keep their cameras. Use **Undo** to reverse a reset.

Reset is also available for the opener, capture impact, highlights/trails, badges, keyframes, board/piece appearance, composition, board atmosphere, dark-square pulses and music/audio settings. Music reset keeps the imported track; sound reset keeps the sound library. These controls change the project, not the source files.

The app’s new cyan-frame/coral-play logo replaces the knight in the header, favicon and running window icon. The official runtime executable is still copied unchanged; its embedded executable metadata is not resource-patched.

## Default board palette and tooltips (0.2.8)

The owner-specified brown/beige palette is now the app default: **dark squares #B88762** and **light squares #EDD6B0**. New compositions and **Scene → Board & pieces → Reset** use these exact base colors. Existing saved projects keep their own colors; you can enter the two colors individually to keep other style choices. Shimmer and beat pulses can temporarily tint the base colors during playback.

Hover a setting label or its input to read an explanation. Numeric controls also show their allowed range; the same help is supplied as an accessible description for assistive technology. Help covers all settings panels, the move inspector, keyframes, intro, timeline and export settings. Reset buttons have their own restoration tooltip.

## 0.2.9: cropped Shorts view

Choose **Output format → 9:16 Shorts · cropped board**, or enable **Scene → Shorts framing → Shorts crop**. It uses the vertical 1080×1920 output with a taller-than-square board window: enlarged pieces and cropped outer files, with clean bars above and below. It does not squeeze the full board into the portrait frame.

Adjust **Visible board width** (smaller means closer), **Shorts board height** (fraction of the portrait frame), **Shorts board position**, and **Shorts bar color**. **Follow action in Shorts** uses the existing smooth move-camera transitions; **Shorts tracking strength** controls how strongly they steer the crop. Turn following off for a centered crop. Layout X/Y and zoom still provide framing offsets; the camera is bounded to retain board content. Move camera zoom, tilt, roll and the chosen intro still apply.

Reset restores the Shorts group defaults. These controls have explanatory tooltips. Older saved projects load with Shorts disabled. The same crop renderer serves preview, presentation and export, and clicking in the surrounding bars does not enter board moves. Background images remain available in the other views; Shorts uses its dedicated bar color.

Reference: four user-uploaded sheets, each with a top and bottom frame (eight reference frames total), showing an enlarged partial board in a portrait video. This implements the board framing rather than the video's social-media overlays. Included in version **0.2.9**.

## 0.2.9: captured pieces crumble into dust

New move presets use **Crumble into dust** as the default captured-piece exit, including captures made with Clean slide, Half sway and other movement presets. The victim erodes in small patches while fragments sampled from its silhouette and artwork colors drift outward/downward and fade. The dust sits behind the capturing piece and can remain briefly after the move ends. En passant dust originates on the captured pawn’s actual square.

Select a capture and open **Motion → Capture impact → Captured piece exit**. The section opens automatically for capture moves. Choose **Crumble into dust**, then adjust **Dust duration**, **Dust amount**, **Dust spread** and **Dust fragment size**. These settings support tooltips, individual resets, the capture-group reset and editing multiple selected moves. Impact particles are the separate optional capture-preset burst; dust comes from the selected exit mode.

Existing saved moves that explicitly use Fade, Shrink or Drop keep their choices. Select **Crumble into dust** or use the capture-group Reset to apply the new default to those moves. The bundled Opera sample now uses the new default. Included in version 0.2.9.

## 0.2.9: move light and flicker

Select one or more moves, then open **Look → Move light & flicker → Apply red flicker**. This adds a red wash over the board and pieces during those moves, with restrained brightness variation. **Match move highlights** temporarily makes their square highlights match the light color while keeping the saved highlight colors intact. Badges draw above the wash; Shorts and square-in-vertical surrounding bars retain their normal colors.

Edit light color, strength, flicker depth/speed, fade-in time, post-move hold and fade-out time. Zero flicker makes the wash steady. The board remains visible at every flicker level. Each numeric setting has a reset; the group Reset turns the effect off and restores its defaults. Edits apply to the selected moves and support Undo. The effect is optional and disabled on older projects and new moves until chosen.

Changing a built-in movement preset preserves the move’s light settings. A saved full custom style includes its light settings. The effect uses exact project time for preview, presentation and export, including the fade after a move. Included in version 0.2.9.

## 0.2.9: beat spotlight transition

Select a move (for example the knight move), then choose **Look → Beat spotlight transition → Apply beat spotlight**. After the move finishes, the camera focuses on that piece and alternates close and wider views on successive beats. **Beat zoom rhythm** can instead punch in on every beat and relax between hits. Rocking, small camera jolts, an expanding halo/ring, sparkles, color accents, a short radial zoom blur and a brightness lift create the energetic look in the reference sheets. The default cyan/gold colors alternate after four beats. Existing move badges are preserved; use Badge hold after move if you want a chosen badge to remain through the whole spotlight.

The enabled transition automatically reserves at least **Spotlight duration** seconds of hold after that move. It does not overwrite the ordinary Hold after move value. Disabling or resetting it removes that automatic extra hold. Later moves shift, while music keeps its project timing; review any landing alignment after applying it. Combining this transition with an existing spin or sway gives motion before the held spotlight. Built-in motion-preset changes preserve spotlight settings.

**Music markers, else BPM** uses at least two enabled corrected music markers inside the spotlight window; otherwise it uses the fallback tempo. **BPM grid** forces the chosen tempo. Set the BPM to your song and adjust **Spotlight beat offset** for its phase; offset affects the BPM grid, while music markers retain their exact project times. The default 140 BPM is a starting value, not a tempo inferred from the screenshots.

Adjust duration, zoom punch, camera rock/focus/shake, primary/secondary colors, beats per color, color strength, glow, sparkle amount, zoom blur, light flash, desaturation and vignette. Zero disables an individual visual component. All controls have tooltips and numeric resets; the group Reset turns the transition off. These edits work across selected moves and support Undo. Normal playback, presentation, backward seeks and export evaluate the same project time. Shorts framing focuses on the selected piece during this effect and keeps its surrounding bars unchanged.

The zoom blur uses five samples of the freshly rendered frame rather than previous-frame history, so seeking does not leave stale trails. Included in version 0.2.9.

## Version 0.2.38 editing workflow

Select a move, then choose **Add animation or effect**. **Flip + smooth beat zoom** applies editable movement and spotlight settings. The scope count describes the selected moves. Timing locks protect timing changes. Expand **Active effects** for editing, removal, resets and beat-zoom/light switches. Custom-curve notices identify channels that override presets and offer a channel-specific restore action.

The wider animation library docks beside the canvas. Select a card to preview its settings on the board. Choose the settings category and whether to keep custom curves before Apply. **Replace all settings** replaces curves too. Built-in cards show illustrative movement icons; the main board previews the actual settings. Loop, playback speed and Original/Edited comparison are beside playback. Speed changes audio pitch along with playback rate and affects preview only.

Under Move, expand **Align landing** to propose a nearest, previous or next reachable music beat. Adjust the offset in seconds, review the proposed landing and downstream shift, then Apply. A nonzero offset stores the resulting duration without claiming an exact beat assignment. Existing beat assignments that drift after earlier edits appear beside playback for review.

Save a preset with its settings category, or choose an existing preset to update from the active move. In the library, save a selected preset to **Personal preset library** and load those copies into other projects on this computer. Download JSON for transfer or backup. Project-contained presets keep their settings when shared.

New curves use a reduced sample set within a tolerance at the sampled times. Existing curves stay intact. Key times show seconds, with frame numbers and channel units. Clearing keys edits the active move. Storyboard labels show inherited versus local animation and camera settings. **Open source move** opens detailed effects; **Return to storyboard shot** returns to the selected shot. Source changes affect shots inheriting that move.
