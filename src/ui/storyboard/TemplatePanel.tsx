import { useEffect, useMemo, useRef, useState } from "react";
import type { Project, StoryboardShot } from "../../core/project";
import type { Edit } from "../state";
import type { AudioPlayer } from "../audio";
import { compileStoryboard } from "../../core/storyboard";
import { StoryDraftPreview } from "./StoryDraftPreview";
import {
  storyTemplates,
  whatIfTheyTook,
  alternativeReplies,
  createReplyComparison,
  createStoryTemplate,
  countdownLengths,
  type CountdownLength,
  type StoryTemplate,
} from "../../core/storyTemplates";
import { ShotThumbnail } from "./ShotThumbnail";
import type { StoryThumbnails } from "./thumbnails";
export function TemplatePanel({
  p,
  sourceIds,
  edit,
  select,
  close,
  report,
  thumbnails,
  graphicsRevision,
  playing,
  assets,
  audio,
  fps,
}: {
  p: Project;
  sourceIds: string[];
  edit: Edit;
  select: (id: string) => void;
  close: () => void;
  report: (s: string) => void;
  thumbnails?: StoryThumbnails;
  graphicsRevision: number;
  playing: boolean;
  assets: Record<string, string>;
  audio: AudioPlayer | null;
  fps: number;
}) {
  const [kind, setKind] = useState<StoryTemplate | typeof whatIfTheyTook>(
      "Puzzle Challenge",
    ),
    [countdown, setCountdown] = useState<CountdownLength>(3),
    [draft, setDraft] = useState<{
      project: Project;
      sourceKey: string;
      shots: StoryboardShot[];
      addedLine?: Project["lines"][number];
    }>(),
    [reply, setReply] = useState(""),
    [live, setLive] = useState(false),
    [replace, setReplace] = useState(false),
    [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  const firstMoveOnly =
    kind === "Puzzle Challenge" ||
    kind === "Tactical Breakdown" ||
    kind === "Cold Open Replay" ||
    kind === whatIfTheyTook;
  const sourceKey = JSON.stringify(sourceIds);
  const resolved =
    draft?.project === p && draft.sourceKey === sourceKey ? draft : undefined;
  const candidate = resolved?.shots;
  const choices = useMemo(
    () =>
      kind === whatIfTheyTook && sourceIds[0]
        ? alternativeReplies(p, sourceIds[0])
        : [],
    [kind, p, sourceKey],
  );
  const chosen = choices.find((choice) => choice.id === reply) ?? choices[0];
  const preview = useMemo(
    () =>
      candidate && {
        ...p,
        lines: resolved.addedLine ? [...p.lines, resolved.addedLine] : p.lines,
        storyboard: {
          ...p.storyboard,
          shots: replace ? candidate : [...p.storyboard.shots, ...candidate],
        },
      },
    [p, resolved, candidate, replace],
  );
  const previewStart = replace ? 0 : compileStoryboard(p).duration;
  return (
    <dialog
      ref={dialog}
      className="template-panel"
      aria-labelledby="story-template-heading"
      onClose={close}
    >
      <h2 id="story-template-heading">Story templates</h2>
      <div className="button-row">
        <label>
          Story structure
          <select
            aria-label="Story template"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as StoryTemplate | typeof whatIfTheyTook);
              setReply("");
              setLive(false);
              setDraft(undefined);
              setError("");
            }}
          >
            {[...storyTemplates, whatIfTheyTook].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        {kind === "Puzzle Challenge" && (
          <label>
            Countdown length
            <select
              value={countdown}
              onChange={(e) => {
                setCountdown(Number(e.target.value) as CountdownLength);
                setLive(false);
                setDraft(undefined);
                setError("");
              }}
            >
              {countdownLengths.map((seconds) => (
                <option key={seconds} value={seconds}>
                  {seconds} seconds
                </option>
              ))}
            </select>
          </label>
        )}
        {kind === whatIfTheyTook && !!choices.length && (
          <label>
            Alternative reply
            <select
              value={chosen?.id ?? ""}
              onChange={(e) => {
                setReply(e.target.value);
                setDraft(undefined);
                setLive(false);
              }}
            >
              {choices.map((choice) => (
                <option key={choice.id} value={choice.id}>
                  {choice.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          disabled={kind === whatIfTheyTook && !chosen}
          onClick={() => {
            try {
              const generated =
                kind === whatIfTheyTook
                  ? createReplyComparison(p, sourceIds[0], chosen!.id)
                  : {
                      shots: createStoryTemplate(p, kind, sourceIds, countdown),
                    };
              setLive(false);
              setDraft({
                project: p,
                sourceKey,
                ...generated,
              });
              setError("");
            } catch (e) {
              setDraft(undefined);
              setError((e as Error).message);
            }
          }}
        >
          Preview template
        </button>
        <button onClick={() => dialog.current?.close()}>Close templates</button>
      </div>
      <p className="hint">
        {firstMoveOnly
          ? "Uses the first selected source move."
          : `Uses ${sourceIds.length} selected source moves.`}{" "}
        You can edit the generated shots and annotations after applying.
      </p>
      {kind === whatIfTheyTook && !chosen && (
        <p className="hint">
          Select a move with a played reply and a different saved variation or
          Stockfish continuation.
        </p>
      )}
      {kind === "Cold Open Replay" && (
        <p className="hint">
          Lead with the result, rewind to the setup, then play the move and a
          slow replay before returning to the opening.
        </p>
      )}
      {error && (
        <p role="alert" className="danger">
          {error}
        </p>
      )}
      {candidate && preview && (
        <>
          <button aria-pressed={live} onClick={() => setLive(!live)}>
            {live ? "Show shot thumbnails" : "Open live preview"}
          </button>
          {live && (
            <StoryDraftPreview
              key={candidate[0].id + String(replace)}
              p={preview}
              start={previewStart}
              assets={assets}
              audio={audio}
              fps={fps}
            />
          )}
          {!live && (
            <ol className="template-shots">
              {candidate.map((s, i) => (
                <li key={s.id}>
                  <ShotThumbnail
                    p={preview}
                    shot={s}
                    service={thumbnails}
                    graphicsRevision={graphicsRevision}
                    playing={playing}
                  />
                  <strong>
                    {i + 1}. {s.name}
                  </strong>
                  <span>
                    {s.kind} · {s.duration.toFixed(2)}s
                  </span>
                </li>
              ))}
            </ol>
          )}
          <p>
            {candidate.length} editable shots ·{" "}
            {candidate.reduce((a, s) => a + s.duration, 0).toFixed(2)}s ·
            preview only
          </p>
          <label>
            <input
              type="checkbox"
              aria-label="Replace existing storyboard"
              checked={replace}
              onChange={(e) => setReplace(e.target.checked)}
            />{" "}
            Replace existing storyboard
          </label>
          <button
            className="primary"
            disabled={
              candidate.length + (replace ? 0 : p.storyboard.shots.length) > 200
            }
            title={
              candidate.length + (replace ? 0 : p.storyboard.shots.length) > 200
                ? "A storyboard supports up to 200 shots"
                : undefined
            }
            onClick={() => {
              edit.begin();
              try {
                edit("Apply story template", (d) => {
                  if (resolved.addedLine)
                    d.lines.push(structuredClone(resolved.addedLine));
                  if (replace) d.storyboard.shots = structuredClone(candidate);
                  else d.storyboard.shots.push(...structuredClone(candidate));
                });
              } finally {
                edit.end();
              }
              select(candidate[0].id);
              report(
                `${kind}: ${candidate.length} editable shots added. Undo is available.`,
              );
              dialog.current?.close();
            }}
          >
            Apply template
          </button>
        </>
      )}
    </dialog>
  );
}
