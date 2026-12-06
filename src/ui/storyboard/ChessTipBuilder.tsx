import { useLayoutEffect, useRef, useState } from "react";
import {
  createChessTip,
  tipDurations,
  type TipDuration,
  type TipLayout,
} from "../../core/chessTips";
import type { Project } from "../../core/project";

export function ChessTipBuilder({
  project,
  selected,
  apply,
  close,
}: {
  project: Project;
  selected: number;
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
  const hasStory = project.storyboard.shots.length > 0;

  useLayoutEffect(() => {
    const modal = dialog.current;
    if (!modal) return;
    modal.showModal();
    return () => modal.close();
  }, []);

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
      <p>
        Start with three editable shots and a portrait layout for a narrated
        chess lesson.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          try {
            apply(
              createChessTip(project, {
                moveId: moveId || undefined,
                duration,
                layout: { title, lowerPanel },
                hook,
                explanation,
                takeaway,
              }),
            );
          } catch (cause) {
            setError((cause as Error).message);
          }
        }}
      >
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
        <label>
          Lower panel
          <select
            value={lowerPanel}
            onChange={(event) =>
              setLowerPanel(event.target.value as TipLayout["lowerPanel"])
            }
          >
            <option value="lesson">Show lesson text</option>
            <option value="facecam">Leave room for an OBS facecam</option>
          </select>
        </label>
        <div className="chess-tip-fields">
          <label>
            Hook{" "}
            <textarea
              rows={2}
              maxLength={140}
              value={hook}
              onChange={(event) => setHook(event.target.value)}
              placeholder="What should viewers spot?"
            />
          </label>
          <label>
            Explanation{" "}
            <textarea
              rows={2}
              maxLength={140}
              value={explanation}
              onChange={(event) => setExplanation(event.target.value)}
              placeholder="Why does the move work?"
            />
          </label>
          <label>
            Takeaway{" "}
            <textarea
              rows={2}
              maxLength={140}
              value={takeaway}
              onChange={(event) => setTakeaway(event.target.value)}
              placeholder="What should viewers remember?"
            />
          </label>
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
