import React, { useEffect, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import { pointSquare } from "./Board";
import { position } from "./model";

const glyphs = ["♔", "♕", "♖", "♗", "♘", "♙", "♚", "♛", "♜", "♝", "♞", "♟"];
const codes = "KQRBNPkqrbnp";

export function PositionEditor({
  fen,
  apply,
  close,
}: {
  fen: string;
  apply: (fen: string) => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const [squares, setSquares] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      new Chess(fen)
        .board()
        .flat()
        .flatMap((piece) =>
          piece
            ? [
                [
                  piece.square,
                  piece.color === "w" ? piece.type.toUpperCase() : piece.type,
                ],
              ]
            : [],
        ),
    ),
  );
  const [brush, setBrush] = useState("P");
  const [turn, setTurn] = useState(fen.split(" ")[1]);
  const [rights, setRights] = useState(fen.split(" ")[2]);
  const [error, setError] = useState("");
  function submit() {
    try {
      const ranks: string[] = [];
      for (let y = 0; y < 8; y++) {
        let empty = 0,
          rank = "";
        for (let x = 0; x < 8; x++) {
          const code = squares[pointSquare(x, y, false)];
          if (!code) empty++;
          else {
            rank += (empty || "") + code;
            empty = 0;
          }
        }
        ranks.push(rank + (empty || ""));
      }
      const next = position(
        `${ranks.join("/")} ${turn} ${rights || "-"} - 0 1`,
      ).fen();
      apply(next);
    } catch (cause) {
      setError((cause as Error).message);
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-label="Position editor"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <header>
        <h2>Set up a position</h2>
        <button onClick={close}>Close</button>
      </header>
      <div className="setup-layout">
        <div className="setup-board" aria-label="Position setup board">
          {Array.from({ length: 64 }, (_, i) => {
            const x = i % 8,
              y = Math.floor(i / 8),
              square = pointSquare(x, y, false);
            return (
              <button
                key={square}
                aria-label={`Place on ${square}`}
                className={(x + y) % 2 ? "dark" : "light"}
                onClick={() => setSquares({ ...squares, [square]: brush })}
              >
                {glyphs[codes.indexOf(squares[square] ?? "-")] ?? ""}
              </button>
            );
          })}
        </div>
        <div className="setup-options">
          <div className="piece-brush" aria-label="Piece to place">
            {[...codes].map((code, i) => (
              <button
                key={code}
                title={`Place ${code}`}
                aria-pressed={brush === code}
                onClick={() => setBrush(code)}
              >
                {glyphs[i]}
              </button>
            ))}
            <button aria-pressed={!brush} onClick={() => setBrush("")}>
              Eraser
            </button>
            <button
              onClick={() => {
                setSquares({});
                setRights("");
              }}
            >
              Clear board
            </button>
          </div>
          <label>
            Side to move
            <select value={turn} onChange={(e) => setTurn(e.target.value)}>
              <option value="w">White</option>
              <option value="b">Black</option>
            </select>
          </label>
          <fieldset>
            <legend>Castling rights</legend>
            {(["K", "Q", "k", "q"] as const).map((right, i) => (
              <label key={right}>
                <input
                  type="checkbox"
                  checked={rights.includes(right)}
                  onChange={(e) => {
                    const next =
                      rights.replace(/-/g, "").replace(right, "") +
                      (e.target.checked ? right : "");
                    setRights(
                      [..."KQkq"]
                        .filter((char) => next.includes(char))
                        .join(""),
                    );
                  }}
                />{" "}
                {["White O-O", "White O-O-O", "Black O-O", "Black O-O-O"][i]}
              </label>
            ))}
          </fieldset>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button className="primary" onClick={submit}>
            Use this position
          </button>
        </div>
      </div>
    </dialog>
  );
}
