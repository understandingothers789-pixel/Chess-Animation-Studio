import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { gameDurationLimits } from "../../core/fitGameDuration";
import type { Project } from "../../core/project";

export function FitGameDialog({
  project,
  apply,
  close,
}: {
  project: Project;
  apply: (seconds: number, includeLocked: boolean) => void;
  close: () => void;
}) {
  const [seconds, setSeconds] = useState("30");
  const [includeLocked, setIncludeLocked] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const { min, max } = gameDurationLimits(project);
  const count = project.moves.length;
  const locked = project.moves.filter((move) => move.effect.locked).length;
  const slot = (Number(seconds) - project.lead - project.tail) / count;
  useLayoutEffect(() => {
    const modal = dialog.current;
    if (!modal) return;
    modal.showModal();
    return () => modal.close();
  }, []);

  return createPortal(
    <dialog
      className="fit-game-dialog"
      aria-labelledby="fit-game-title"
      ref={dialog}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          try {
            apply(Number(seconds), includeLocked);
            close();
          } catch (cause) {
            setError((cause as Error).message);
          }
        }}
      >
        <h2 id="fit-game-title">Fit game to duration</h2>
        <div className="button-row">
          {[30, 60].map((preset) => (
            <button
              type="button"
              aria-pressed={Number(seconds) === preset}
              onClick={() => {
                setSeconds(String(preset));
                setError("");
              }}
              key={preset}
            >
              {preset} seconds
            </button>
          ))}
        </div>
        <label>
          Total duration (seconds)
          <input
            type="number"
            required
            step="any"
            min="0"
            value={seconds}
            onChange={(event) => {
              setSeconds(event.target.value);
              setError("");
            }}
          />
        </label>
        <p>
          {count} moves
          {slot > 0 && Number(seconds) >= min && Number(seconds) <= max
            ? ` · ${slot.toFixed(3)} seconds per move`
            : ` · ${min.toFixed(2)}–${max.toFixed(2)} second range`}
        </p>
        <p>
          The total includes the existing intro and outro. Board marks follow
          their moves. Music and captions keep their timing. Move beat pins are
          cleared.
        </p>
        {!!locked && (
          <label className="fit-game-locked">
            <input
              type="checkbox"
              checked={includeLocked}
              onChange={(event) => {
                setIncludeLocked(event.target.checked);
                setError("");
              }}
            />
            Include {locked} timing-locked {locked === 1 ? "move" : "moves"}
          </label>
        )}
        {error && (
          <p className="danger" role="alert">
            {error}
          </p>
        )}
        <div className="button-row">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" type="submit">
            Fit game
          </button>
        </div>
      </form>
    </dialog>,
    document.body,
  );
}
