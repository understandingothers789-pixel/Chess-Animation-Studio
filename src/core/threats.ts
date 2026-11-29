import { Chess, type Square } from "chess.js";
import type { Step } from "./chess";

export const maxThreatTargets = 4;
export type Threat = {
  from: Square;
  to: Square;
  kind: "discovered" | "fork" | "attack";
};
const cache = new WeakMap<Step["before"], Threat[]>();
const value: Record<string, number> = { k: 10, q: 9, r: 5, b: 3, n: 3, p: 1 };

export function moveThreats(step: Step) {
  const old = cache.get(step.before);
  if (old) return old;
  const before = new Chess(step.fen);
  const color = before.turn();
  const after = new Chess(step.fen);
  const move = after.move(step.move.san);
  const discovered: Threat[] = [],
    direct: Threat[] = [];
  const targets = step.after
    .filter((piece) => piece.color !== color)
    .sort((a, b) => value[b.type] - value[a.type]);
  for (const target of targets) {
    const to = target.square as Square;
    const previous = before.attackers(to, color);
    const now = after.attackers(to, color);
    for (const from of now) {
      const attacker = after.get(from);
      if (from === move.to) direct.push({ from, to, kind: "attack" });
      else if (
        attacker &&
        ["b", "r", "q"].includes(attacker.type) &&
        !previous.includes(from) &&
        from !== step.rook?.to
      )
        discovered.push({ from, to, kind: "discovered" });
    }
  }
  const fork = direct.length >= 2;
  const king = after.findPiece({ type: "k", color: after.turn() })[0];
  const threats = [
    ...discovered,
    ...direct
      .filter(
        ({ to }) =>
          fork ||
          to === king ||
          !before.attackers(to, color).includes(move.from),
      )
      .map((threat): Threat => ({ ...threat, kind: fork ? "fork" : "attack" })),
  ];
  const picked = new Map<Square, Threat>();
  for (const threat of threats)
    if (!picked.has(threat.to)) picked.set(threat.to, threat);
  const result = [...picked.values()];
  cache.set(step.before, result);
  return result;
}
