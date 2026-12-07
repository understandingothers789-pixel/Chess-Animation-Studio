import type { QuickCaptionPosition } from "../../core/captions/safeAreas";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Project, PlaybackMode } from "../../core/project";
import type { Settings } from "../../bridge";
import type { Edit } from "../state";
import type { Transcript, TimedWord } from "../../core/transcriptModel";
import { timedWordSchema } from "../../core/transcriptModel";
import {
  parseTranscript,
  captionPhrases,
  replaceTranscript,
  generateTranscriptCaptions,
  alignNarrationTranscript,
  correctLyrics,
  addManualLyrics,
  type TranscriptCaptionStyle,
} from "../../core/transcripts";
import { presentationDuration } from "../../core/storyboard";
import { CaptionLayerList } from "./CaptionLayerList";
import { CaptionFramePreview } from "./CaptionFramePreview";
import type { ThumbnailPort } from "../storyboard/thumbnails";
import "./transcript.css";
const stamp = (n: number) =>
  `${Math.floor(Math.max(0, n) / 60)}:${(Math.max(0, n) % 60).toFixed(2).padStart(5, "0")}`;
export function TranscriptPanel({
  p,
  mode,
  time,
  playing,
  edit,
  settings,
  setSettings,
  seek,
  toggle,
  addCaption,
  editCaption,
  importAudio,
  thumbnailPort,
  graphicsRevision,
  close,
}: {
  p: Project;
  mode: PlaybackMode;
  time: number;
  playing: boolean;
  edit: Edit;
  settings: Settings;
  setSettings: (s: Settings) => void;
  seek: (n: number) => void;
  toggle: () => void;
  addCaption: (position?: QuickCaptionPosition) => void;
  editCaption: (id: string, time: number) => void;
  importAudio: () => Promise<void>;
  thumbnailPort: ThumbnailPort;
  graphicsRevision: number;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    wordEditor = useRef<HTMLDivElement>(null),
    review = useRef<HTMLElement>(null),
    manualEditor = useRef<HTMLDetailsElement>(null),
    alive = useRef(true),
    inFlight = useRef(false);
  const [paste, setPaste] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [reviewRequested, setReviewRequested] = useState(false),
    [busy, setBusy] = useState(false),
    [task, setTask] = useState(""),
    [size, setSize] = useState(5),
    [style, setStyle] = useState<TranscriptCaptionStyle>("standard"),
    [highlight, setHighlight] = useState("#FFD26A"),
    [lyrics, setLyrics] = useState(""),
    [manual, setManual] = useState(""),
    [manualStart, setManualStart] = useState(() => String(time)),
    [manualEnd, setManualEnd] = useState(() =>
      String(Math.min(time + 2, presentationDuration(p, mode))),
    ),
    [replaceAllLyrics, setReplaceAllLyrics] = useState(false),
    [guide, setGuide] = useState(""),
    [query, setQuery] = useState(""),
    [page, setPage] = useState(0),
    [follow, setFollow] = useState(true),
    [draft, setDraft] = useState<TimedWord | null>(null);
  const t = p.transcripts?.find((t) => t.mode === mode),
    end = presentationDuration(p, mode);
  const [showDraft, setShowDraft] = useState(Boolean(t));
  const transcriptionAudio = p.assets.find(
    (a) => a.kind === "audio" && a.id === (guide || p.music.asset),
  );
  useEffect(() => {
    alive.current = true;
    dialog.current?.showModal();
    return () => {
      alive.current = false;
      if (inFlight.current) void window.studio.cancelTranscription();
    };
  }, []);
  const perform = (fn: () => void | Promise<void>) => {
    setError("");
    setNotice("");
    Promise.resolve()
      .then(fn)
      .catch((e) => {
        if (alive.current)
          setError(
            (e.issues?.[0]?.message ?? (e as Error).message).slice(0, 600),
          );
      });
  };
  const openReview = () => {
    setShowDraft(true);
    review.current?.scrollIntoView({ block: "start" });
    review.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (t && reviewRequested) {
      openReview();
      setReviewRequested(false);
    }
  }, [t, reviewRequested]);
  const importText = (text: string, name: string) =>
    perform(() => {
      const imported = parseTranscript(text, name, mode);
      edit("Import transcript", (d) => replaceTranscript(d, imported));
      setPage(0);
      setDraft(null);
      setNotice(`Imported ${imported.words.length} timed words.`);
      setReviewRequested(true);
    });
  const filtered = useMemo(
    () =>
      t?.words.filter(
        (w) =>
          !query ||
          w.text.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
      ) ?? [],
    [t?.words, query],
  );
  let active = -1;
  if (t) {
    let lo = 0,
      hi = t.words.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (t.words[mid].start + t.offset <= time) lo = mid + 1;
      else hi = mid;
    }
    active = lo - 1;
  }
  useEffect(() => {
    if (follow && !query && active >= 0) setPage(Math.floor(active / 250));
  }, [active, follow, query]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / 250)),
    currentPage = Math.min(page, pageCount - 1),
    visible = filtered.slice(currentPage * 250, (currentPage + 1) * 250);
  const phraseResult = useMemo(() => {
    try {
      return { phrases: t ? captionPhrases(t, size, style) : [], error: "" };
    } catch (e) {
      return { phrases: [], error: (e as Error).message };
    }
  }, [t, size, style]);
  const phrases = phraseResult.phrases;
  const previewPhrases = useMemo(
    () => phrases.filter((phrase) => phrase.end > 0 && phrase.start < end),
    [phrases, end],
  );
  const draftProject = useMemo(() => {
    if (!showDraft || !t || !previewPhrases.length) return null;
    try {
      const project = structuredClone(p);
      generateTranscriptCaptions(project, t, size, style, highlight);
      return project;
    } catch {
      return null;
    }
  }, [p, t, size, style, highlight, showDraft, previewPhrases]);
  const previewIndex = previewPhrases.findIndex((phrase) => phrase.end > time);
  const previewStart = Math.max(
    0,
    previewIndex < 0 ? previewPhrases.length - 3 : previewIndex,
  );
  const cues = t?.words.some((w) => w.timing === "cue"),
    outside =
      t?.words.filter((w) => w.end + t.offset <= 0 || w.start + t.offset >= end)
        .length ?? 0;
  const dismiss = () => {
    if (inFlight.current) void window.studio.cancelTranscription();
    close();
  };
  const options = (
    <>
      <section className="caption-start" aria-labelledby="caption-start-title">
        <h3 id="caption-start-title">Add a caption</h3>
        <p>Adds text at the playhead and opens it for editing.</p>
        <div className="caption-placement-options">
          {(
            [
              [undefined, "Add caption at playhead", "On the board"],
              ["above", "Caption above board", "Above the board"],
              ["below", "Caption below board", "Below the board"],
            ] as const
          ).map(([position, label, visibleLabel]) => (
            <button
              key={label}
              aria-label={label}
              disabled={busy || end < 0.05}
              onClick={() => {
                addCaption(position);
                close();
              }}
            >
              <span
                className="caption-placement-icon"
                data-placement={position ?? "on"}
                aria-hidden="true"
              >
                <span />
              </span>
              {visibleLabel}
            </button>
          ))}
        </div>
      </section>
      <CaptionLayerList project={p} mode={mode} editCaption={editCaption} />
      <section aria-labelledby="transcript-heading">
        <h3 id="transcript-heading">Lyrics & timed captions</h3>
        <div className="transcript-actions">
          <button
            disabled={busy}
            onClick={() =>
              perform(async () => {
                const file = await window.studio.chooseTranscript();
                if (file) await importText(file.text, file.name);
              })
            }
          >
            Import transcript
          </button>
        </div>
      </section>
      <details ref={manualEditor} key={t?.id ?? "new-lyrics"}>
        <summary>Enter lyrics manually</summary>
        <p className="hint">
          Type or paste the exact lyrics. Choose the time range for a line or
          verse. Words are spaced evenly to start, and you can fine-tune their
          timestamps below.
        </p>
        <textarea
          aria-label="Manual lyrics"
          value={manual}
          rows={4}
          onChange={(e) => setManual(e.target.value)}
        />
        <div className="transcript-actions">
          <label>
            Start (seconds)
            <input
              type="number"
              aria-label="Manual lyric start"
              step="0.01"
              min="0"
              value={manualStart}
              onChange={(e) => setManualStart(e.target.value)}
            />
          </label>
          <button onClick={() => setManualStart(String(time))}>
            Start at playhead
          </button>
          <label>
            End (seconds)
            <input
              type="number"
              aria-label="Manual lyric end"
              step="0.01"
              min="0"
              value={manualEnd}
              onChange={(e) => setManualEnd(e.target.value)}
            />
          </label>
          <button onClick={() => setManualEnd(String(time))}>
            End at playhead
          </button>
        </div>
        {t && (
          <label>
            <input
              type="checkbox"
              checked={replaceAllLyrics}
              onChange={(e) => setReplaceAllLyrics(e.target.checked)}
            />{" "}
            Replace entire transcript
          </label>
        )}
        <button
          disabled={
            busy || !manual.trim() || manualStart === "" || manualEnd === ""
          }
          onClick={() =>
            perform(() => {
              const next = addManualLyrics(
                replaceAllLyrics ? undefined : t,
                mode,
                manual,
                Number(manualStart),
                Number(manualEnd),
                end,
              );
              edit("Enter manual lyrics", (draft) =>
                replaceTranscript(draft, next),
              );
              setManual("");
              setReplaceAllLyrics(false);
              setDraft(null);
              setQuery("");
              setFollow(true);
              setPage(0);
              setStyle("karaoke");
              setSize(3);
              setNotice(
                "Manual lyrics saved. Review the timing, then generate karaoke captions.",
              );
              setReviewRequested(true);
            })
          }
        >
          Save manual lyrics
        </button>
        {t && (
          <p className="hint">
            Saving replaces words that overlap the selected time range. Generate
            captions to apply the edited lyrics.
          </p>
        )}
      </details>
      <details>
        <summary>
          Paste timed transcript · SRT, WebVTT or word-timed JSON
        </summary>
        <textarea
          aria-label="Timed transcript text"
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
          placeholder={
            "1\n00:00:00,000 --> 00:00:02,000\nFind the winning move"
          }
        />
        <button
          disabled={busy || !paste.trim()}
          onClick={() => importText(paste, "Pasted transcript")}
        >
          Use pasted transcript
        </button>
      </details>
      <details>
        <summary>Automatic transcription · local Whisper (optional)</summary>
        <p>
          On Windows x64, one-time setup downloads the small English model and
          executable (about 80 MB) from GitHub, verifies their hashes, and keeps
          recognition offline afterward.
        </p>
        <button
          className="primary"
          disabled={busy}
          onClick={() =>
            perform(async () => {
              setBusy(true);
              setTask(
                "Downloading and verifying local Whisper… one-time setup is about 80 MB.",
              );
              inFlight.current = true;
              try {
                const configured = await window.studio.whisperInstall();
                if (alive.current) {
                  setSettings(configured);
                  setNotice(
                    "Local transcription is ready. Import narration and click Transcribe soundtrack locally.",
                  );
                }
              } finally {
                inFlight.current = false;
                if (alive.current) setBusy(false);
              }
            })
          }
        >
          Set up local transcription
        </button>

        <p>
          Or use an existing installation: choose a{" "}
          <strong>whisper.cpp whisper-cli</strong> executable and a GGML model
          once. A Python whisper command is a different program. No audio is
          uploaded.
        </p>
        <div className="transcript-actions">
          <button
            disabled={busy}
            onClick={() =>
              perform(async () =>
                setSettings(await window.studio.whisperTool("binary")),
              )
            }
          >
            Choose Whisper executable
          </button>
          <button
            disabled={busy}
            onClick={() =>
              perform(async () =>
                setSettings(await window.studio.whisperTool("model")),
              )
            }
          >
            Choose Whisper model
          </button>
          <button onClick={() => perform(() => window.studio.whisperSetup())}>
            Whisper setup on GitHub
          </button>
        </div>
        <p className="hint">
          {settings.whisper ? "Executable selected" : "No executable selected"}{" "}
          · {settings.whisperModel ? "Model selected" : "No model selected"}
        </p>
        <p>
          Use a soundtrack containing narration. Importing narration here
          replaces the current soundtrack. Recognition uses its current trims;
          transcribe again after changing them. After moving the soundtrack,
          adjust the transcript offset and regenerate captions.
        </p>
        <div className="transcript-actions">
          <label>
            Transcription audio
            <select
              aria-label="Transcription audio"
              value={guide}
              disabled={busy}
              onChange={(event) => setGuide(event.target.value)}
            >
              <option value="">Current soundtrack</option>
              {p.assets
                .filter(
                  (asset) =>
                    asset.kind === "audio" && asset.id !== p.music.asset,
                )
                .map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.name}
                  </option>
                ))}
            </select>
          </label>
          <button
            disabled={busy}
            onClick={() =>
              perform(async () => {
                const asset = await window.studio.importAsset("audio");
                if (!asset || !alive.current) return;
                if (p.assets.length >= 150)
                  throw Error("This project already has 150 local assets.");
                edit("Import vocal guide", (draft) => {
                  draft.assets.push(asset);
                });
                setGuide(asset.id);
              })
            }
          >
            Import vocal guide
          </button>
        </div>
        <p className="hint">
          For rap, use a vocal-only recording that starts at the same point as
          the song. Studio applies the soundtrack trim and offset to its
          transcript.
        </p>
        <div className="transcript-actions">
          <button disabled={busy} onClick={() => perform(importAudio)}>
            Import narration soundtrack
          </button>
          <button
            disabled={
              busy ||
              !settings.whisper ||
              !settings.whisperModel ||
              !transcriptionAudio
            }
            onClick={() =>
              perform(async () => {
                const asset = transcriptionAudio;
                if (!asset)
                  throw Error("Relink the narration soundtrack first.");
                setBusy(true);
                setTask(
                  "Transcribing locally… long recordings can take several minutes.",
                );
                inFlight.current = true;
                try {
                  const imported = alignNarrationTranscript(
                    await window.studio.transcribe(asset, mode),
                    p.music,
                  );
                  if (!alive.current) return;
                  edit("Transcribe soundtrack", (d) =>
                    replaceTranscript(d, imported),
                  );
                  setPage(0);
                  setNotice(
                    "Transcription ready. Review the words, then generate captions.",
                  );
                  setReviewRequested(true);
                } finally {
                  inFlight.current = false;
                  if (alive.current) setBusy(false);
                }
              })
            }
          >
            Transcribe soundtrack locally
          </button>
          {busy && (
            <button
              onClick={() => perform(() => window.studio.cancelTranscription())}
            >
              Cancel transcription
            </button>
          )}
        </div>
        {busy && <p role="status">{task}</p>}
      </details>
      {t && (
        <section
          className="caption-generate"
          aria-labelledby="caption-generate-title"
          ref={review}
          tabIndex={-1}
        >
          <h3 id="caption-generate-title">Review and generate captions</h3>
          <div className="transcript-actions">
            <strong>
              {t.name} · {t.words.length} words
            </strong>
            <label>
              Transcript offset (seconds)
              <input
                type="number"
                aria-label="Transcript offset"
                step="0.05"
                min="-86400"
                max="86400"
                value={t.offset}
                onChange={(e) => {
                  const n = +e.target.value;
                  if (Number.isFinite(n) && Math.abs(n) <= 86400)
                    edit("Align transcript", (d) => {
                      const target = d.transcripts?.find((v) => v.id === t.id);
                      if (target) target.offset = n;
                    });
                }}
              />
            </label>
            <label>
              Caption style
              <select
                aria-label="Transcript caption style"
                value={style}
                onChange={(event) => {
                  const next = event.target.value as TranscriptCaptionStyle;
                  setStyle(next);
                  setSize(next === "karaoke" ? 3 : 5);
                }}
              >
                <option value="standard">Short captions</option>
                <option value="karaoke">Rap karaoke · word highlight</option>
              </select>
            </label>
            {style === "karaoke" && (
              <label>
                Active word color
                <input
                  type="color"
                  aria-label="Active word color"
                  value={highlight}
                  onChange={(event) => setHighlight(event.target.value)}
                />
              </label>
            )}
            <label>
              Words per caption
              <select
                aria-label="Words per caption"
                value={size}
                onChange={(e) => setSize(+e.target.value)}
              >
                {[3, 4, 5, 6, 8].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="primary"
              disabled={busy || !!phraseResult.error || !previewPhrases.length}
              onClick={() =>
                perform(() => {
                  let count = 0;
                  edit.begin();
                  try {
                    edit("Generate transcript captions", (d) => {
                      count = generateTranscriptCaptions(
                        d,
                        t,
                        size,
                        style,
                        highlight,
                      ).count;
                    });
                  } finally {
                    edit.end();
                  }
                  setNotice(
                    `Generated ${count} captions. Undo restores the previous caption set.`,
                  );
                })
              }
            >
              {style === "karaoke"
                ? "Generate karaoke captions"
                : "Generate short captions"}
            </button>
          </div>
          <p className="hint">
            Generating again replaces captions from this transcript, including
            edits made to them in the inspector.
          </p>
          {!!previewPhrases.length && (
            <div className="caption-phrase-preview" aria-label="Phrase preview">
              <h4>Phrase preview</h4>
              <p>
                Click a phrase to seek. A phrase can span more than one shot.
              </p>
              {previewPhrases
                .slice(previewStart, previewStart + 3)
                .map((phrase, i) => (
                  <button
                    key={previewStart + i}
                    onClick={() => seek(Math.max(0, phrase.start))}
                  >
                    <span>{stamp(phrase.start)}</span>
                    <strong>{phrase.text}</strong>
                  </button>
                ))}
            </div>
          )}
          <details>
            <summary>Correct with written lyrics</summary>
            <p className="hint">
              Paste lyrics in recording order with one word for each timestamp.
              Use this to fix spelling or chess terms when the word count
              matches.
            </p>
            <textarea
              aria-label="Written lyrics"
              value={lyrics}
              onChange={(event) => setLyrics(event.target.value)}
              rows={4}
            />
            <button
              disabled={!lyrics.trim() || busy}
              onClick={() =>
                perform(() => {
                  const corrected = correctLyrics(t, lyrics);
                  edit("Correct transcript lyrics", (draft) =>
                    replaceTranscript(draft, corrected),
                  );
                  setNotice(
                    "Lyrics corrected. Generate captions to apply the changes.",
                  );
                })
              }
            >
              Replace words and keep timing
            </button>
          </details>
          {phraseResult.error && (
            <p role="alert" className="danger">
              {phraseResult.error}
            </p>
          )}
          {cues && (
            <p className="transcript-warning">
              Some words have cue-level timing (SRT/VTT). Clicking them seeks to
              the cue start; short phrase timing within a cue is estimated.
              Import word-timed JSON or use Whisper for individual word timing.
            </p>
          )}
          {outside > 0 && (
            <p className="transcript-warning">
              {outside} words are outside this timeline. Adjust the offset or
              video length. Generated captions are clipped to the output.
            </p>
          )}
          <h4>Review word timing</h4>
          <p className="hint">Click a word to jump to its time and edit it.</p>
          <div className="transcript-actions">
            <label>
              Find words
              <input
                type="search"
                aria-label="Find transcript words"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(0);
                }}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={follow}
                onChange={(e) => setFollow(e.target.checked)}
              />
              Follow playhead
            </label>
            <button
              disabled={currentPage === 0}
              onClick={() => {
                setFollow(false);
                setPage(currentPage - 1);
              }}
            >
              Previous words
            </button>
            <span>
              Page {currentPage + 1} / {pageCount}
            </span>
            <button
              disabled={currentPage + 1 >= pageCount}
              onClick={() => {
                setFollow(false);
                setPage(currentPage + 1);
              }}
            >
              Next words
            </button>
          </div>
          <div className="transcript-words" aria-label="Clickable transcript">
            {visible.map((w) => {
              const at = w.start + t.offset,
                inRange = at >= 0 && at < end;
              return (
                <button
                  key={w.id}
                  className={
                    time >= at && time < w.end + t.offset ? "word-active" : ""
                  }
                  aria-current={
                    time >= at && time < w.end + t.offset ? "true" : undefined
                  }
                  title={`${stamp(at)}–${stamp(w.end + t.offset)}${w.timing === "cue" ? " · cue timing" : ""}`}
                  aria-label={`Seek word ${w.text} at ${at.toFixed(2)} seconds`}
                  disabled={!inRange}
                  onClick={() => {
                    seek(at);
                    setDraft({ ...w });
                    requestAnimationFrame(() =>
                      wordEditor.current?.scrollIntoView({
                        block: "nearest",
                      }),
                    );
                  }}
                >
                  {w.text}
                </button>
              );
            })}
          </div>
          {draft && (
            <div className="transcript-word-editor" ref={wordEditor}>
              <h3>Edit selected word</h3>
              <label>
                Word
                <input
                  aria-label="Transcript word text"
                  value={draft.text}
                  maxLength={500}
                  onChange={(e) => setDraft({ ...draft, text: e.target.value })}
                />
              </label>
              <label>
                Start
                <input
                  aria-label="Transcript word start"
                  type="number"
                  step="0.01"
                  value={draft.start}
                  onChange={(e) =>
                    setDraft({ ...draft, start: +e.target.value })
                  }
                />
              </label>
              <label>
                End
                <input
                  aria-label="Transcript word end"
                  type="number"
                  step="0.01"
                  value={draft.end}
                  onChange={(e) => setDraft({ ...draft, end: +e.target.value })}
                />
              </label>
              <button
                onClick={() =>
                  perform(() => {
                    const value = timedWordSchema.parse({
                      ...draft,
                      text: draft.text.trim(),
                    });
                    edit("Edit transcript word", (d) => {
                      const target = d.transcripts?.find((v) => v.id === t.id);
                      if (target) {
                        target.words = target.words
                          .map((w) => (w.id === value.id ? value : w))
                          .sort((a, b) => a.start - b.start);
                      }
                    });
                    setNotice(
                      "Transcript updated. Regenerate captions to use the change.",
                    );
                  })
                }
              >
                Save word edit
              </button>
            </div>
          )}
        </section>
      )}
    </>
  );
  return (
    <dialog
      ref={dialog}
      className="transcript-dialog"
      aria-label="Captions and transcript"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header className="transcript-heading">
        <div>
          <h2>Captions & transcript</h2>
          <p>
            {mode === "storyboard" ? "Storyboard output" : "Full Game source"}{" "}
            timeline · {stamp(time)} / {stamp(end)}
          </p>
        </div>
        <div className="transcript-header-actions">
          <button
            onClick={() => {
              const editor = manualEditor.current;
              if (!editor) return;
              editor.open = true;
              editor.scrollIntoView({ block: "start" });
              editor.querySelector("textarea")?.focus({ preventScroll: true });
            }}
          >
            Enter lyrics
          </button>
          {t && <button onClick={openReview}>Review &amp; generate</button>}
          <button onClick={dismiss}>Close captions</button>
        </div>
      </header>
      <div className="transcript-workspace">
        <div className="transcript-options">{options}</div>
        <aside
          className="transcript-preview"
          aria-label="Caption video preview"
        >
          <div className="caption-preview-heading">
            <h3>Video preview</h3>
            <button
              disabled={end <= 0}
              onClick={toggle}
              aria-label={
                playing
                  ? "Pause transcript playback"
                  : "Play transcript playback"
              }
            >
              {playing ? "Pause" : "Play"}
            </button>
          </div>
          {t && (
            <div
              className="button-row caption-preview-versions"
              role="group"
              aria-label="Preview caption version"
            >
              <button
                aria-pressed={!showDraft}
                aria-label="Current captions"
                onClick={() => setShowDraft(false)}
              >
                Current
              </button>
              <button
                aria-pressed={showDraft}
                aria-label="Draft captions"
                onClick={() => setShowDraft(true)}
              >
                Draft
              </button>
            </div>
          )}
          <CaptionFramePreview
            key={draftProject ? "draft" : "current"}
            project={draftProject ?? p}
            mode={mode}
            time={time}
            playing={playing}
            port={thumbnailPort}
            revision={graphicsRevision}
          />
          {showDraft && t && !draftProject && (
            <p className="hint">
              Showing the current timeline. Check the draft timing and caption
              length.
            </p>
          )}
          {end > 0 && (
            <label className="caption-playhead">
              <span className="sr-only">Playhead</span>
              <input
                type="range"
                aria-label="Caption playhead"
                aria-valuetext={stamp(time)}
                min={0}
                max={end}
                step="any"
                value={Math.min(time, end)}
                onChange={(event) => seek(event.target.valueAsNumber)}
              />
              <span>{stamp(time)}</span>
            </label>
          )}
          {error && (
            <p className="danger" role="alert">
              {error}
            </p>
          )}
          {notice && <p role="status">{notice}</p>}
        </aside>
      </div>
    </dialog>
  );
}
