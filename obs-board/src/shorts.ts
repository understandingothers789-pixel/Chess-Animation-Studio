import { Chess, type Square } from "chess.js";
import { countdownMs, revealDuration, type Node } from "./model";

export const shortsColor = "#ffce55";
export type Line = { from: Square; to: Square };

// Recompute on the destination position, including when a look is reused.
// Geometric attacks explain a position without grading the move.
export function attackLines(fen: string, to: Square): Line[] {
  const game = new Chess(fen);
  const mover = game.get(to);
  if (!mover) return [];
  const lines: Line[] = [];
  const enemies = game
    .board()
    .flat()
    .filter((p) => p && p.color !== mover.color);
  for (const type of "kqrbnp") {
    for (const enemy of enemies) {
      if (enemy?.type !== type) continue;
      for (const from of game.attackers(enemy.square, mover.color)) {
        // Include discovered and double checks, even from a stationary piece.
        if (from !== to && type !== "k") continue;
        lines.push({ from, to: enemy.square });
        if (lines.length === 2) return lines;
      }
    }
  }
  return lines;
}

export function shortsCues(node: Node, departure: number, landing: number) {
  const fx = node.motion.shorts;
  if (!fx) return [];
  const cues: { at: number; duration: number; text: string }[] = [];
  if (fx.countdown)
    cues.push({ at: 0, duration: countdownMs(node), text: "Puzzle countdown" });
  if (fx.comet)
    cues.push({
      at: departure,
      duration: node.motion.travel,
      text: "Comet trail",
    });
  const labels = [];
  if (fx.lines && node.move)
    labels.push(
      attackLines(node.fen, node.move.to).length
        ? "Attack lines"
        : "Move trace",
    );
  if (fx.badge) labels.push("Badge " + fx.badge);
  if (labels.length)
    cues.push({
      at: landing,
      duration: revealDuration(fx),
      text: labels.join(" · "),
    });
  return cues;
}
