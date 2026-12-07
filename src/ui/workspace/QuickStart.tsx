import { useLayoutEffect, useRef } from "react";

export function QuickStart({
  hasMoves,
  importGame,
  sample,
  tip,
  captions,
  animate,
  close,
}: {
  hasMoves: boolean;
  importGame: () => void;
  sample: () => void;
  tip: () => void;
  captions: () => void;
  animate: () => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const panel = dialog.current;
    if (!panel) return;
    panel.showModal();
    return () => panel.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="quick-start-dialog"
      aria-labelledby="quick-start-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <header>
        <h2 id="quick-start-title">Make your first video</h2>
        <button onClick={close}>Close quick start</button>
      </header>
      <section className="quick-start-tip">
        <h3>Make a short chess tip</h3>
        <p>
          Build a portrait lesson from a position or move, with space for
          captions or your OBS facecam.
        </p>
        <button className="primary" onClick={tip}>
          Make a chess tip
        </button>
      </section>
      <ol>
        <li>
          <h3>Start with a game</h3>
          <p>
            Import a PGN, paste a position, or open a sample. Use Full Game for
            moves in game order. Use Storyboard to assemble selected shots.
          </p>
          <div className="button-row">
            <button onClick={importGame}>Import PGN or FEN</button>
            <button onClick={sample}>Open Opera Game sample</button>
          </div>
        </li>
        <li>
          <h3>Add your text</h3>
          <p>
            Choose where a caption goes, or enter lyrics and generate captions
            from their timing.
          </p>
          <button onClick={captions}>Open caption tools</button>
        </li>
        <li>
          <h3>Try a move animation</h3>
          <p>
            Select a move in Full Game. Try a preset on the board, then apply it
            or fine-tune its effects.
          </p>
          <button disabled={!hasMoves} onClick={animate}>
            Browse move animations
          </button>
        </li>
        <li>
          <h3>Check the final frame</h3>
          <p>
            Choose your output format, then open <strong>Export MP4</strong> to
            preview what the video will show.
          </p>
        </li>
      </ol>
      <p className="hint">
        Space plays or pauses. Ctrl/Cmd+Z undoes an edit. Ctrl/Cmd+S saves the
        composition.
      </p>
    </dialog>
  );
}
