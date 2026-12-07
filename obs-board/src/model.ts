import { Chess, DEFAULT_POSITION, SQUARES, type Square } from "chess.js";
import { z } from "zod";

export const phases = [
  "Before move",
  "During move",
  "On landing",
  "After move",
] as const;
export const palettes = {
  Green: ["#eeeed2", "#769656"],
  Slate: ["#f1f0ea", "#89918c"],
  Wood: ["#f0d9b5", "#b58863"],
} as const;
const id = z.string().min(1).max(100);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const square = z.enum(SQUARES);
const phase = z.enum(phases);
const ms = z.number().int().min(0).max(12000);
const moveInput = z.object({
  from: square,
  to: square,
  promotion: z.enum(["q", "r", "b", "n"]).optional(),
});
const markSchema = z.object({
  id,
  kind: z.enum(["arrow", "fill", "circle"]),
  from: square,
  to: square,
  color,
  opacity: z.number().min(0.05).max(1),
  width: z.number().min(0.02).max(0.3),
  phase: z.union([z.literal("Position"), phase]),
});
const overlaySchema = z.object({
  id,
  asset: id,
  square: z.union([square, z.literal("board"), z.literal("start")]),
  phase,
  offset: ms,
  duration: ms.min(50),
  fade: ms,
  loop: z.boolean(),
  fit: z.enum(["cover", "contain"]),
});
export const presetNames = [
  "Slide",
  "Soft landing",
  "Flip",
  "Zoom",
  "Capture pulse",
] as const;
const easingNames = [
  "Gentle deceleration",
  "Ease out",
  "Smooth",
  "Linear",
] as const;
export const followNames = ["None", "Pulse", "Target ring", "Flash"] as const;
const motionSchema = z.object({
  preset: z.enum(presetNames),
  before: ms,
  travel: ms.min(50),
  after: ms,
  easing: z.enum(easingNames),
  lift: z.number().min(0).max(2),
  rotation: z.number().min(-720).max(720),
  strength: z.number().min(0).max(1),
  startScale: z.number().min(0.5).max(2),
  peakScale: z.number().min(0.5).max(2),
  endScale: z.number().min(0.5).max(2),
  follow: z.enum(followNames),
  delay: ms,
  followDuration: ms.min(50),
});
export const styleSchema = z.object({
  light: color,
  dark: color,
  orientation: z.enum(["white", "black"]),
  coordinates: z.boolean(),
  pieceSet: z.enum(["Cburnett", "Merida", "Custom"]),
});
const nodeSchema = z.object({
  id,
  parent: id.nullable(),
  fen: z.string().max(150),
  san: z.string().max(20),
  move: moveInput.nullable(),
  marks: z.array(markSchema).max(100),
  overlays: z.array(overlaySchema).max(16),
  motion: motionSchema,
});
const assetSchema = z.object({
  id,
  name: z.string().min(1).max(180),
  data: z
    .string()
    .max(5_600_000)
    .regex(/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/),
});
const pieceKeys = [
  "wK",
  "wQ",
  "wR",
  "wB",
  "wN",
  "wP",
  "bK",
  "bQ",
  "bR",
  "bB",
  "bN",
  "bP",
] as const;
export const projectSchema = z.object({
  version: z.literal(1),
  title: z.string().min(1).max(100),
  selected: id,
  line: id,
  root: id,
  style: styleSchema,
  nodes: z.array(nodeSchema).min(1).max(1000),
  assets: z.array(assetSchema).max(30),
  customPieces: z.partialRecord(z.enum(pieceKeys), id),
  presets: z
    .array(z.object({ name: z.string().min(1).max(60), motion: motionSchema }))
    .max(40),
});
export type Project = z.infer<typeof projectSchema>;
export type Node = z.infer<typeof nodeSchema>;
export type Motion = z.infer<typeof motionSchema>;
export type Mark = z.infer<typeof markSchema>;
export type Overlay = z.infer<typeof overlaySchema>;
export type Asset = z.infer<typeof assetSchema>;
export type Style = z.infer<typeof styleSchema>;
export type Phase = (typeof phases)[number];
export type MoveInput = z.infer<typeof moveInput>;
export type { Square };
export const newId = () => crypto.randomUUID();

export const defaultStyle: Style = {
  light: palettes.Green[0],
  dark: palettes.Green[1],
  orientation: "white",
  coordinates: true,
  pieceSet: "Cburnett",
};

export function newMotion(preset: Motion["preset"] = "Slide"): Motion {
  const motion: Motion = {
    preset,
    before: 220,
    travel: 420,
    after: 520,
    easing: "Gentle deceleration",
    lift: 0,
    rotation: 0,
    strength: 0.65,
    startScale: 1,
    peakScale: 1,
    endScale: 1,
    follow: "None",
    delay: 0,
    followDuration: 380,
  };
  if (preset === "Soft landing")
    Object.assign(motion, {
      travel: 560,
      easing: "Ease out",
      lift: 0.23,
      peakScale: 1.12,
    });
  if (preset === "Flip")
    Object.assign(motion, {
      travel: 680,
      easing: "Smooth",
      rotation: 360,
      lift: 0.29,
      peakScale: 1.17,
    });
  if (preset === "Zoom")
    Object.assign(motion, { travel: 620, peakScale: 1.13 });
  if (preset === "Capture pulse") motion.follow = "Pulse";
  return motion;
}

export function position(fen: string) {
  const game = new Chess(fen.trim());
  const turn = game.turn();
  const waitingKing = game.findPiece({
    type: "k",
    color: turn === "w" ? "b" : "w",
  })[0];
  if (game.isAttacked(waitingKing, turn))
    throw Error("The king of the side waiting to move is in check.");
  const rights = game.fen().split(" ")[2];
  for (const [right, king, rook, side] of [
    ["K", "e1", "h1", "w"],
    ["Q", "e1", "a1", "w"],
    ["k", "e8", "h8", "b"],
    ["q", "e8", "a8", "b"],
  ] as const) {
    if (
      rights.includes(right) &&
      (game.get(king)?.type !== "k" ||
        game.get(king)?.color !== side ||
        game.get(rook)?.type !== "r" ||
        game.get(rook)?.color !== side)
    )
      throw Error(
        "Castling rights require the king and rook on their starting squares.",
      );
  }
  return game;
}

export function newProject(
  fen = DEFAULT_POSITION,
  title = "Untitled board",
): Project {
  const root = newId();
  return {
    version: 1,
    title,
    root,
    line: root,
    selected: root,
    style: { ...defaultStyle },
    presets: [],
    assets: [],
    customPieces: {},
    nodes: [
      {
        id: root,
        parent: null,
        fen: position(fen).fen(),
        san: "",
        move: null,
        marks: [],
        overlays: [],
        motion: newMotion(),
      },
    ],
  };
}

export function newFromPgn(pgn: string) {
  const game = new Chess();
  game.loadPgn(pgn);
  const history = game.history({ verbose: true });
  const headers = game.getHeaders();
  const project = newProject(
    history[0]?.before ?? game.fen(),
    (headers.Event && headers.Event !== "?"
      ? headers.Event
      : "Imported game"
    ).slice(0, 100),
  );
  if (history.length > 999) throw Error("Import up to 999 half-moves.");
  for (const move of history) {
    appendMove(project, project.line, moveInput.parse(move));
  }
  project.selected = project.root;
  return project;
}

export function appendMove(p: Project, parent: string, input: MoveInput) {
  const from = p.nodes.find((node) => node.id === parent);
  if (!from) throw Error("Select a position before moving.");
  const game = new Chess(from.fen);
  const played = game.move(input);
  const existing = p.nodes.find(
    (node) => node.parent === parent && node.san === played.san,
  );
  if (existing) return existing;
  if (p.nodes.length >= 1000)
    throw Error("This project has reached its 1,000-position limit.");
  const node: Node = {
    id: newId(),
    parent,
    fen: game.fen(),
    san: played.san,
    move: moveInput.parse(played),
    marks: [],
    overlays: [],
    motion: newMotion(),
  };
  p.nodes.push(node);
  p.line = node.id;
  return node;
}

export function pathTo(p: Project, leaf = p.line) {
  const lookup = new Map(p.nodes.map((node) => [node.id, node]));
  const result: Node[] = [];
  for (
    let node = lookup.get(leaf);
    node;
    node = node.parent ? lookup.get(node.parent) : undefined
  )
    result.unshift(node);
  return result;
}

export function continuation(p: Project, nodeId: string) {
  const nextByParent = new Map<string, string>();
  for (const node of p.nodes)
    if (node.parent && !nextByParent.has(node.parent))
      nextByParent.set(node.parent, node.id);
  let leaf = nodeId;
  for (let next = nextByParent.get(leaf); next; next = nextByParent.get(leaf))
    leaf = next;
  return leaf;
}

export function exportPgn(p: Project) {
  const [root, ...line] = pathTo(p);
  const game = new Chess(root.fen);
  game.setHeader("Event", p.title.replace(/[\r\n"\\]/g, " "));
  for (const node of line) if (node.move) game.move(node.move);
  return game.pgn({ maxWidth: 80, newline: "\n" });
}

export function phaseStart(motion: Motion, phase: Phase) {
  if (phase === "Before move") return 0;
  if (phase === "During move") return motion.before;
  return motion.before + motion.travel + (phase === "After move" ? 100 : 0);
}

export function clipDuration(node: Node) {
  const landing = phaseStart(node.motion, "On landing");
  return Math.max(
    landing + node.motion.after,
    node.motion.follow === "None"
      ? 0
      : landing + node.motion.delay + node.motion.followDuration,
    ...node.overlays.map(
      (overlay) =>
        phaseStart(node.motion, overlay.phase) +
        overlay.offset +
        overlay.duration,
    ),
  );
}

export function timeline(line: Node[]) {
  let start = 0;
  return line.slice(1).map((node, index) => {
    const duration = clipDuration(node);
    const clip = { node, parent: line[index], start, end: start + duration };
    start = clip.end;
    return clip;
  });
}

export function openProject(text: string): Project {
  if (text.length > 24_000_000)
    throw Error("Choose a project file under 24 MB.");
  const project = projectSchema.parse(JSON.parse(text));
  if (
    project.assets.reduce((total, asset) => total + asset.data.length, 0) >
    20_000_000
  )
    throw Error("Project media exceeds the size limit.");
  const known = new Map<string, Node>();
  const assets = new Set(project.assets.map((asset) => asset.id));
  if (assets.size !== project.assets.length)
    throw Error("Duplicate media IDs.");
  for (const asset of project.assets) {
    const [header, encoded] = asset.data.split(",", 2);
    if (
      !encoded ||
      !validImage(header.slice(5, -7), atob(encoded.slice(0, 32)))
    )
      throw Error("A project asset has an invalid image header.");
  }
  for (const node of project.nodes) {
    if (known.has(node.id)) throw Error("Duplicate position IDs.");
    const parent = node.parent && known.get(node.parent);
    if (!node.parent) {
      if (known.size || node.id !== project.root || node.move)
        throw Error("Project must have a single starting position.");
      node.fen = position(node.fen).fen();
    } else {
      if (!parent || !node.move)
        throw Error("A move has no earlier parent position.");
      const game = new Chess(parent.fen);
      node.san = game.move(node.move).san;
      node.fen = game.fen();
    }
    if (node.overlays.some((overlay) => !assets.has(overlay.asset)))
      throw Error("An overlay is missing its local image.");
    known.set(node.id, node);
  }
  if (
    !known.has(project.line) ||
    !pathTo(project).some((node) => node.id === project.selected)
  )
    throw Error("The selected position must be on the active line.");
  for (const asset of Object.values(project.customPieces))
    if (!assets.has(asset))
      throw Error("The piece pack refers to a missing image.");
  return project;
}

function validImage(type: string, header: string) {
  if (type === "image/png") return header.startsWith("\x89PNG\r\n\x1a\n");
  if (type === "image/jpeg") return header.startsWith("\xff\xd8\xff");
  if (type === "image/gif") return /^GIF8[79]a/.test(header);
  if (type === "image/webp")
    return header.startsWith("RIFF") && header.slice(8, 12) === "WEBP";
  return false;
}

export async function readAsset(file: File): Promise<Asset> {
  if (file.size > 4 * 1024 ** 2) throw Error("Choose an image up to 4 MiB.");
  const header = String.fromCharCode(
    ...new Uint8Array(await file.slice(0, 16).arrayBuffer()),
  );
  if (!validImage(file.type, header))
    throw Error("Choose a PNG, JPEG, WebP, or GIF image with a valid header.");
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error("Could not read the local image."));
    reader.readAsDataURL(file);
  });
  return assetSchema.parse({
    id: newId(),
    name: file.name.slice(0, 180),
    data,
  });
}

export function makeMark(kind: Mark["kind"], from: Square, to = from): Mark {
  return {
    id: newId(),
    kind,
    from,
    to,
    color: "#ffd77c",
    opacity: 0.8,
    width: 0.12,
    phase: "Position",
  };
}
