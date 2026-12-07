import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  createChessTip,
  tipDurations,
  tipLengths,
  type TipDuration,
  type TipLayout,
} from "../../core/chessTips";
import type { Project } from "../../core/project";
import type { ThumbnailPort } from "./thumbnails";
import { TipPanelChoice } from "./ChessTipEditor";

const phases = ["Hook", "Explanation", "Takeaway"] as const;

export function ChessTipBuilder({
  project,
  selected,
  thumbnailPort,
  apply,
  close,
}: {
  project: Project;
  selected: number;
  thumbnailPort: ThumbnailPort;
  apply: (tip: ReturnType<typeof createChessTip>) => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [moveId, setMoveId] = useState(project.moves[selected]?.id ?? "");
  const [duration, setDuration] = useState<TipDuration>(30);
  const [lowerPanel, setLowerPanel] =
    useState<TipLayout["lowerPanel"]>("lesson");
  const [title, setTitle] = useState("");
  const [hook, setHook] = useState("");
  const [explanation, setExplanation] = useState("");
  const [takeaway, setTakeaway] = useState("");
  const [replace, setReplace] = useState(false);
  const [error, setError] = useState("");
  const [phase, setPhase] = useState(0);
  const [preview, setPreview] = useState<string | null>(null);
  const hasStory = project.storyboard.shots.length > 0;
  const lengths = tipLengths[duration];
  const build = useMemo(
    () => ({
      moveId: moveId || undefined,
      duration,
      layout: { title, lowerPanel },
      hook,
      explanation,
      takeaway,
    }),
    [moveId, duration, title, lowerPanel, hook, explanation, takeaway],
  );

  useLayoutEffect(() => {
    const modal = dialog.current;
    if (!modal) return;
    modal.showModal();
    return () => modal.close();
  }, []);
  useEffect(() => {
    const delay = setTimeout(() => {
      try {
        const tip = createChessTip(project, build);
        const shot = tip.shots[phase];
        const start = lengths
          .slice(0, phase)
          .reduce((sum, seconds) => sum + seconds, 0);
        const local =
          shot.kind === "move-range"
            ? shot.duration - shot.postHold + 0.12
            : 0.5;
        const draft: Project = {
          ...project,
          format: "vertical",
          shorts: { ...project.shorts, enabled: false },
          chessTips: tip.layout,
          storyboard: { shots: tip.shots, beats: [] },
        };
        setPreview(
          thumbnailPort.current?.(
            draft,
            start + Math.min(local, shot.duration - 0.02),
            270,
            480,
            "storyboard",
          ) ?? null,
        );
      } catch {
        setPreview(null);
      }
    }, 160);
    return () => clearTimeout(delay);
  }, [project, build, lengths, phase, thumbnailPort]);

  return (
    <dialog
      ref={dialog}
      className="quick-start-dialog chess-tip-dialog"
      aria-labelledby="chess-tip-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <header>
        <h2 id="chess-tip-title">Make a chess tip</h2>
        <button onClick={close}>Cancel</button>
      </header>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          try {
            apply(createChessTip(project, build));
          } catch (cause) {
            setError((cause as Error).message);
          }
        }}
      >
        <div className="tip-builder-body">
          <div className="tip-builder-inputs">
            <div className="chess-tip-fields">
              <label>
                Video length
                <select
                  value={duration}
                  onChange={(event) =>
                    setDuration(Number(event.target.value) as TipDuration)
                  }
                >
                  {tipDurations.map((seconds) => (
                    <option key={seconds} value={seconds}>
                      {seconds} seconds
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Position or move
                <select
                  value={moveId}
                  onChange={(event) => setMoveId(event.target.value)}
                >
                  <option value="">Starting position</option>
                  {project.moves.map((move, index) => (
                    <option value={move.id} key={move.id}>
                      {index + 1}. {move.san}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Series title
              <input
                value={title}
                maxLength={60}
                placeholder={`${duration}-SECOND CHESS TIPS`}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>
            <TipPanelChoice value={lowerPanel} change={setLowerPanel} />
            <div className="tip-builder-captions">
              <label>
                <span>
                  Hook <small>{lengths[0]}s</small>
                </span>
                <textarea
                  aria-label="Hook"
                  rows={2}
                  maxLength={140}
                  value={hook}
                  onFocus={() => setPhase(0)}
                  onChange={(event) => setHook(event.target.value)}
                  placeholder="What should viewers spot?"
                />
              </label>
              <label>
                <span>
                  Explanation <small>{lengths[1]}s</small>
                </span>
                <textarea
                  aria-label="Explanation"
                  rows={2}
                  maxLength={140}
                  value={explanation}
                  onFocus={() => setPhase(1)}
                  onChange={(event) => setExplanation(event.target.value)}
                  placeholder="Why does the move work?"
                />
              </label>
              <label>
                <span>
                  Takeaway <small>{lengths[2]}s</small>
                </span>
                <textarea
                  aria-label="Takeaway"
                  rows={2}
                  maxLength={140}
                  value={takeaway}
                  onFocus={() => setPhase(2)}
                  onChange={(event) => setTakeaway(event.target.value)}
                  placeholder="What should viewers remember?"
                />
              </label>
            </div>
          </div>
          <section
            className="tip-builder-preview"
            aria-label="Chess tip preview"
          >
            {preview ? (
              <img src={preview} alt={`${phases[phase]} portrait preview`} />
            ) : (
              <div className="tip-preview-placeholder" role="status">
                Preparing portrait preview…
              </div>
            )}
            <div
              className="tip-choice"
              role="group"
              aria-label="Preview lesson shot"
            >
              {phases.map((name, index) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={index === phase}
                  onClick={() => setPhase(index)}
                >
                  {name}
                </button>
              ))}
            </div>
          </section>
        </div>
        {hasStory && (
          <label className="tip-replace">
            <input
              type="checkbox"
              checked={replace}
              onChange={(event) => setReplace(event.target.checked)}
            />
            Replace the current storyboard and its timed captions. Undo restores
            the previous storyboard.
          </label>
        )}
        {error && (
          <p role="alert" className="danger">
            {error}
          </p>
        )}
        <button className="primary" disabled={hasStory && !replace}>
          Create {duration}-second tip
        </button>
      </form>
    </dialog>
  );
}
