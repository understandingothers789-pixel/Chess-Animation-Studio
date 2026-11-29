import { applyOperaReview } from "./operaReview";
import { Chess } from "chess.js";
import { blank, effect, uid, type Project, type Move } from "./project";
export type Piece = { id: string; type: string; color: string; square: string };
export type Step = {
  move: Move;
  before: Piece[];
  after: Piece[];
  from: string;
  to: string;
  pieceId: string;
  capturedId?: string;
  rook?: { id: string; from: string; to: string };
  promotion?: string;
  fen: string;
  uci: string;
};
export type Game = { initial: Piece[]; steps: Step[]; end: string };
export function xy(s: string): [number, number] {
  return [s.charCodeAt(0) - 97 - 3.5, Number(s[1]) - 1 - 3.5];
}
function hash(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(16);
}
type LegalGame = Omit<Game, "steps"> & { steps: Omit<Step, "move">[] };
const legalGames = new Map<string, LegalGame>();

export function buildGame(p: Project): Game {
  const key = JSON.stringify([p.fen, p.moves.map((move) => move.san)]);
  let legal = legalGames.get(key);
  if (legal) legalGames.delete(key);
  else legal = buildLegalGame(p);
  legalGames.set(key, legal);
  if (legalGames.size > 6) legalGames.delete(legalGames.keys().next().value!);
  return {
    ...legal,
    steps: legal.steps.map((step, index) => ({
      ...step,
      move: p.moves[index],
    })),
  };
}

function buildLegalGame(p: Project): LegalGame {
  const chess = new Chess(p.fen),
    initial: Piece[] = chess.board().flatMap((row) =>
      row.flatMap((v) =>
        v
          ? [
              {
                id: `${hash(p.fen)}-${v.square}`,
                type: v.type,
                color: v.color,
                square: v.square,
              },
            ]
          : [],
      ),
    );
  let pieces = structuredClone(initial);
  const steps: LegalGame["steps"] = [];
  for (const move of p.moves) {
    const before = structuredClone(pieces),
      fen = chess.fen(),
      m = chess.move(move.san);
    if (!m) throw Error(`Illegal move ${move.san}`);
    const subject = pieces.find((x) => x.square === m.from)!;
    const capturedSquare = m.isEnPassant() ? m.to[0] + m.from[1] : m.to;
    const captured = pieces.find(
      (x) => x.square === capturedSquare && x.id !== subject.id,
    );
    if (captured) pieces = pieces.filter((x) => x.id !== captured.id);
    subject.square = m.to;
    subject.type = m.promotion ?? subject.type;
    let rook: Step["rook"];
    if (m.isKingsideCastle() || m.isQueensideCastle()) {
      const rank = m.from[1],
        from = (m.isKingsideCastle() ? "h" : "a") + rank,
        to = (m.isKingsideCastle() ? "f" : "d") + rank;
      const r = pieces.find((x) => x.square === from)!;
      rook = { id: r.id, from, to };
      r.square = to;
    }
    steps.push({
      before,
      after: structuredClone(pieces),
      from: m.from,
      to: m.to,
      pieceId: subject.id,
      capturedId: captured?.id,
      rook,
      promotion: m.promotion,
      fen,
      uci: m.from + m.to + (m.promotion ?? ""),
    });
  }
  return { initial, steps, end: chess.fen() };
}
function defaultMove(
  p: Project,
  index: number,
  last: number,
  capture: boolean,
): Pick<Project["moves"][number], "effect" | "autoPreset"> {
  if (index === last || capture) {
    const preset = index === last ? "finale" : "flip";
    const motion = { ...effect(preset), motionStyle: p.defaults.motionStyle };
    if (motion.motionStyle === "polished" && capture) {
      motion.capture.impact = motion.landing;
      motion.capture.exitAt = motion.landing;
    }
    return { effect: motion, autoPreset: preset };
  }
  return {
    effect:
      index === 0 && p.defaults.preset === "slide"
        ? { ...effect("sway"), motionStyle: p.defaults.motionStyle }
        : structuredClone(p.defaults),
  };
}
export function setLine(
  p: Project,
  sans: string[],
  fen = p.fen,
  raw = p.pgn,
  preserve = true,
): Project {
  const chess = new Chess(fen),
    old = new Map(p.moves.map((m) => [m.id, m]));
  let prefix = fen,
    matchingPrefix = true;
  const moves = sans.map((token, index) => {
    const m = chess.move(token);
    if (!m) throw Error(`Illegal move: ${token}`);
    prefix += " " + m.san;
    const id = hash(prefix),
      match = preserve
        ? (old.get(id) ??
          (fen === p.fen && matchingPrefix && p.moves[index]?.san === m.san
            ? p.moves[index]
            : undefined))
        : undefined;
    matchingPrefix = matchingPrefix && p.moves[index]?.san === m.san;
    const automatic = defaultMove(
      p,
      index,
      sans.length - 1,
      !!m.captured || m.isEnPassant(),
    );
    if (match) {
      const kept = structuredClone(match);
      if (kept.autoPreset && kept.effect.preset === kept.autoPreset) {
        kept.effect = automatic.effect;
        kept.autoPreset = automatic.autoPreset;
      }
      return kept;
    }
    return { id, san: m.san, ...automatic, analysis: {} };
  });
  return { ...structuredClone(p), fen, pgn: raw, moves };
}
export function importFen(p: Project, fen: string): Project {
  new Chess(fen);
  return {
    ...setLine(p, [], fen, "", false),
    lines: [{ name: "Position", sans: [] }],
    line: 0,
  };
}
export function importPgn(p: Project, text: string, preserve = true): Project {
  if (text.length > 2e6) throw Error("PGN exceeds the 2 MB limit.");
  const fen = text.match(/\[FEN\s+"([^"]+)"\]/i)?.[1] ?? blank().fen;
  const body = text
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\{[^}]*\}/g, "")
    .replace(/;[^\n]*/g, "")
    .replace(/\$\d+/g, "");
  const tokens =
    body.replace(/(\d+)\.(?:\.\.)?/g, " ").match(/\(|\)|[^\s()]+/g) ?? [];
  let line: string[] = [];
  const stack: string[][] = [],
    branches: string[][] = [];
  for (let t of tokens) {
    if (t === "(") {
      stack.push([...line]);
      line = line.slice(0, -1);
    } else if (t === ")") {
      if (!stack.length) throw Error("Unbalanced PGN variation.");
      branches.push(line);
      line = stack.pop()!;
    } else if (!/^(1-0|0-1|1\/2-1\/2|\*|\.{1,3}|e\.p\.)$/.test(t)) {
      t = t.replace(/[!?]+$/, "");
      if (t) line.push(t);
    }
  }
  if (stack.length) throw Error("Unclosed PGN variation.");
  if (!line.length) throw Error("No legal game moves found.");
  const lines = [line, ...branches].map((sans, i) => {
    const test = new Chess(fen);
    return {
      name: i ? "Variation " + i : "Main line",
      sans: sans.map((s) => test.move(s).san),
    };
  });
  return {
    ...setLine(p, lines[0].sans, fen, text, preserve),
    lines,
    line: 0,
    title: text.match(/\[Event\s+"([^"]+)"\]/i)?.[1] ?? p.title,
  };
}
function saveActiveLine(next: Project, current: Project) {
  next.lines[current.line] = {
    ...current.lines[current.line],
    sans: current.moves.map((move) => move.san),
    moves: structuredClone(current.moves),
  };
}

/** Read another variation without moving the editor or copying the entire project. */
export function viewLine(p: Project, index: number): Project {
  if (index === p.line) return p;
  const target = p.lines[index];
  if (!target) return p;
  return target.moves
    ? { ...p, moves: target.moves, line: index }
    : { ...setLine(p, target.sans), line: index };
}

export function selectLine(p: Project, index: number): Project {
  const target = p.lines[index];
  if (!target) throw Error("Missing variation.");
  if (index === p.line) return p;

  // Older projects kept only SAN for inactive variations. Reconstruct those
  // lines once, carrying over matching move settings from the active line.
  const next = target.moves ? structuredClone(p) : setLine(p, target.sans);
  saveActiveLine(next, p);
  if (target.moves) next.moves = next.lines[index].moves!;
  delete next.lines[index].moves;
  next.line = index;
  return next;
}

export function appendMove(
  p: Project,
  at: number,
  from: string,
  to: string,
  promotion = "q",
): Project {
  const g = buildGame(p);
  const chess = new Chess(at < 0 ? p.fen : (g.steps[at]?.fen ?? p.fen));
  if (at >= 0) chess.move(p.moves[at].san);
  const m = chess.move({ from, to, promotion });
  if (p.moves[at + 1]?.san === m.san) return p;

  const sans = p.moves
    .slice(0, at + 1)
    .map((move) => move.san)
    .concat(m.san);
  if (sans.length > 3000)
    throw Error("A game line can contain up to 3,000 moves.");
  const existing = p.lines.findIndex(
    (line, index) =>
      index !== p.line &&
      line.sans.length >= sans.length &&
      sans.every((san, ply) => line.sans[ply] === san),
  );
  if (existing >= 0) return selectLine(p, existing);

  const extendsDraft =
    !p.moves.length ||
    (at === p.moves.length - 1 && p.lines[p.line].boardEdited);
  if (!extendsDraft && p.lines.length >= 200)
    throw Error("This composition already has 200 game lines.");
  const next = setLine(p, sans);
  if (extendsDraft) {
    next.lines[p.line] = {
      name: p.lines[p.line].name,
      sans,
      boardEdited: true,
    };
  } else {
    saveActiveLine(next, p);
    const replaced = p.moves[at + 1]?.san;
    const suffix = replaced ? `${replaced} → ${m.san}` : `+${m.san}`;
    next.line = next.lines.length;
    next.lines.push({
      name: `Board variation ${next.line} · ${suffix}`,
      sans,
      boardEdited: true,
    });
  }
  return next;
}

export function legalMoves(p: Project, at: number, square: string) {
  const g = buildGame(p),
    chess = new Chess(at < 0 ? p.fen : g.steps[at].fen);
  if (at >= 0) chess.move(p.moves[at].san);
  return chess
    .moves({ square: square as never, verbose: true })
    .map((m) => m.to);
}
export function sample(): Project {
  let p = importPgn(
    blank(),
    '[Event "The Opera Game"]\n1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8#',
  );
  p.title = "The Opera Game";
  p.moves[2].effect = effect("sway");
  p.moves[4].effect = effect("spin");
  p.moves[6].effect = effect("capture");
  p.moves[12].effect = effect("dramatic");
  p.moves[18].effect = effect("hop");
  for (const i of [2, 4, 6, 12, 18]) delete p.moves[i].autoPreset;
  p.moves[0].effect.highlight.trail = true;
  for (const move of p.moves) move.effect.motionStyle = "polished";
  applyOperaReview(p);
  return p;
}
