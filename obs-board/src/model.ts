import {
  Chess,
  DEFAULT_POSITION,
  SQUARES,
  type Move,
  type Square,
} from "chess.js";
import { parse as parsePgn } from "chess.js/src/pgn.js";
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
  "Classic Blue": ["#dee3e6", "#788a94"],
  "Ocean Blue": ["#d9e0e6", "#315991"],
  "Broadcast Gray": ["#f6f6f6", "#858585"],
  Lavender: ["#e5daf0", "#957ab0"],
  Maple: ["#e8ceab", "#bc7944"],
  Midnight: ["#bccadb", "#344058"],
  "Broadcast Lavender": ["#b6adcb", "#8878a8"],
  "Archive Walnut": ["#b79577", "#694939"],
  "Arcade Violet": ["#c8bbec", "#645494"],
  "Peach Milk": ["#f9ead8", "#d88f8d"],
  "Neon Slate": ["#b6cddc", "#405b72"],
} as const;
export const markColors = {
  Gold: "#ffd77c",
  Red: "#f44343",
  Blue: "#248af3",
  Green: "#26b57b",
  Purple: "#a967eb",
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
  kind: z.enum(["arrow", "fill", "box", "circle"]),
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
  square: z.union([square, z.enum(["board", "start", "end"])]),
  phase,
  offset: ms,
  duration: ms.min(50),
  fade: ms,
  loop: z.boolean(),
  fit: z.enum(["cover", "contain"]),
  mode: z.enum(["layer", "replace", "spill"]).optional(),
  spillScale: z.number().int().min(100).max(225).optional(),
  hidePiece: z.boolean().optional(),
  shiftX: z.number().int().min(-100).max(100).optional(),
  shiftY: z.number().int().min(-100).max(100).optional(),
});
export const presetNames = [
  "Slide",
  "Soft landing",
  "Flip",
  "Zoom",
  "Capture pulse",
  "Ghost trail",
] as const;
const easingNames = [
  "Gentle deceleration",
  "Ease out",
  "Smooth",
  "Linear",
] as const;
export const accentEffects = {
  "Board ripple": {
    color: "#58dccb",
    duration: 720,
    description: "A teal wave that lights squares outward from the landing.",
  },
  "Impact streaks": {
    color: "#ffd07a",
    duration: 430,
    description: "Quick gold lines burst from the landing square.",
  },
  "Target lock": {
    color: "#65e5e5",
    duration: 670,
    description: "A reticle closes around the destination square.",
  },
  "Capture sparks": {
    color: "#ffb55e",
    duration: 650,
    description: "Glowing sparks scatter from the landing.",
  },
  Spotlight: {
    color: "#fff1bc",
    duration: 900,
    description: "Soft light picks out the piece as surrounding squares dim.",
  },
  Confetti: {
    color: "#9cf5c4",
    duration: 850,
    description: "A colorful burst for a win or clever finish.",
  },
} as const;
export type AccentName = keyof typeof accentEffects;
export const followNames = [
  "None",
  "Pulse",
  "Target ring",
  "Flash",
  ...(Object.keys(accentEffects) as AccentName[]),
] as const;

export function isAccentEffect(name: string): name is AccentName {
  return Object.hasOwn(accentEffects, name);
}
export const badgeColors = {
  "!!": "#008eae",
  "!": "#19804f",
  "!?": "#5466c7",
  "?!": "#b67100",
  "?": "#d05b05",
  "??": "#d52f43",
} as const;
export type Badge = keyof typeof badgeColors;
const shortsSchema = z.object({
  question: z.string().max(80).optional(),
  countdown: z.number().int().min(1).max(5).optional(),
  comet: z.boolean().optional(),
  lines: z.boolean().optional(),
  badge: z.enum(Object.keys(badgeColors) as [Badge, ...Badge[]]).optional(),
  color: color.optional(),
  revealMs: ms.min(400).max(4000).optional(),
});
export type Shorts = z.infer<typeof shortsSchema>;
export function revealDuration(fx?: Shorts) {
  return fx?.lines || fx?.badge ? (fx.revealMs ?? 1250) : 0;
}
export function countdownMs(node: Node) {
  return (node.motion.shorts?.countdown ?? 0) * 1000;
}

const motionSchema = z.object({
  preset: z.enum(presetNames),
  shorts: shortsSchema.optional(),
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
  accentColor: color.optional(),
  accentSpread: z.number().min(0.5).max(2).optional(),
});
export const fullDepthSets = ["Staunton 3D", "Ice & Ember"] as const;
export const depthSets = [
  "Studio Ink",
  "Tactics Rim",
  ...fullDepthSets,
] as const;
export const defaultEdge = 12;
export const pieceSets = [
  "Neo",
  "Cburnett",
  "Merida",
  "Chessnut",
  "Fantasy",
  "RhosGFX",
  "Spatial",
  "Firi",
  "Kiwen Suwi",
  "Pixel Blitz",
  ...depthSets,
  "Custom",
] as const;
const pieceSet = z.enum(pieceSets);
export const boardFinishes = ["Flat", "Satin", "Woodgrain"] as const;

export const styleSchema = z.object({
  light: color,
  dark: color,
  orientation: z.enum(["white", "black"]),
  coordinates: z.boolean(),
  pieceSet,
  blackPieceSet: pieceSet.optional(),
  pieceEdge: z.number().int().min(6).max(26).optional(),
  boardFinish: z.enum(boardFinishes).optional(),
  captionLayout: z.enum(["inside", "bands"]).optional(),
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
  cue: z.string().max(250).optional(),
  captions: z
    .object({
      top: z.string().max(160),
      bottom: z.string().max(160),
      timing: z.enum(["whole", "before", "landing"]),
    })
    .optional(),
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
  range: z
    .object({
      start: id,
      end: id,
      targetMs: z.number().int().min(1000).max(600000).optional(),
    })
    .optional(),
  looks: z
    .array(
      z.object({
        id,
        name: z.string().min(1).max(60),
        source: moveInput,
        motion: motionSchema,
        marks: z.array(markSchema).max(100),
        overlays: z.array(overlaySchema).max(16),
      }),
    )
    .max(24)
    .optional(),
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
export type MoveLook = NonNullable<Project["looks"]>[number];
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
  pieceSet: "Neo",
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
  if (preset === "Ghost trail")
    Object.assign(motion, {
      travel: 600,
      easing: "Ease out",
      lift: 0.11,
      peakScale: 1.09,
    });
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
  // chess.js publishes the same grammar it uses in loadPgn, including the RAV tree.
  const { headers, root } = parsePgn(pgn);
  const fen = Object.entries(headers).find(
    ([key]) => key.toLowerCase() === "fen",
  )?.[1];
  const project = newProject(
    fen,
    (headers.Event && headers.Event !== "?"
      ? headers.Event
      : "Imported game"
    ).slice(0, 100),
  );
  const game = new Chess(project.nodes[0].fen);
  const addLine = (branch: typeof root, parent: string, main: boolean) => {
    for (const [index, next] of branch.variations.entries()) {
      const onMainLine = main && index === 0;
      if (!next.move) {
        addLine(next, parent, onMainLine);
        continue;
      }
      if (project.nodes.length >= 1000)
        throw Error("Import up to 999 half-moves across all PGN variations.");
      const played = game.move(next.move);
      const node = moveNode(parent, played);
      project.nodes.push(node);
      if (onMainLine) project.line = node.id;
      addLine(next, node.id, onMainLine);
      game.undo();
    }
  };
  addLine(root, project.root, true);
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
  const node = moveNode(parent, played);
  p.nodes.push(node);
  p.line = node.id;
  return node;
}

function moveNode(parent: string, move: Move): Node {
  return {
    id: newId(),
    parent,
    fen: move.after,
    san: move.san,
    move: moveInput.parse(move),
    marks: [],
    overlays: [],
    motion: newMotion(),
  };
}

export function pathTo(p: Pick<Project, "nodes" | "line">, leaf = p.line) {
  const lookup = new Map(p.nodes.map((node) => [node.id, node]));
  const result: Node[] = [];
  for (
    let node = lookup.get(leaf);
    node;
    node = node.parent ? lookup.get(node.parent) : undefined
  )
    result.push(node);
  return result.reverse();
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

export function beforeHold(node: Node) {
  return (
    countdownMs(node) + Math.max(node.motion.before, minimumMemeHold(node))
  );
}

export function phaseStart(node: Node, phase: Phase) {
  if (phase === "Before move") return countdownMs(node);
  const before = beforeHold(node);
  if (phase === "During move") return before;
  return before + node.motion.travel + (phase === "After move" ? 100 : 0);
}

export function clipDuration(node: Node) {
  const before = beforeHold(node);
  const landing = before + node.motion.travel;
  const starts: Record<Phase, number> = {
    "Before move": countdownMs(node),
    "During move": before,
    "On landing": landing,
    "After move": landing + 100,
  };
  let end =
    landing + Math.max(node.motion.after, revealDuration(node.motion.shorts));
  if (node.motion.follow !== "None")
    end = Math.max(
      end,
      landing + node.motion.delay + node.motion.followDuration,
    );
  for (const mark of node.marks) {
    if (mark.phase === "On landing" || mark.phase === "After move")
      end = Math.max(end, starts[mark.phase] + 100);
  }
  for (const overlay of node.overlays)
    end = Math.max(
      end,
      starts[overlay.phase] + overlay.offset + overlay.duration,
    );
  return end;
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
  return validateProject(JSON.parse(text));
}

export function validateProject(data: unknown): Project {
  const project = projectSchema.parse(data);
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
    const comma = asset.data.indexOf(",");
    const length = asset.data.length - comma - 1;
    const padded = asset.data.endsWith("=");
    if (length % 4 === 1 || (padded && length % 4 !== 0))
      throw Error("A project asset has invalid image data.");
    const header = atob(asset.data.slice(comma + 1, comma + 33));
    if (imageType(header) !== asset.data.slice(5, comma - 7))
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
    validateMemeHold(node);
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
  const lookIds = new Set<string>();
  for (const look of project.looks ?? []) {
    if (lookIds.has(look.id)) throw Error("Duplicate move look IDs.");
    if (look.overlays.some((overlay) => !assets.has(overlay.asset)))
      throw Error("A move look is missing its local image.");
    lookIds.add(look.id);
  }
  if (
    project.range &&
    (!known.has(project.range.start) || !known.has(project.range.end))
  )
    delete project.range;
  return project;
}

function imageType(header: string) {
  if (header.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (header.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (/^GIF8[79]a/.test(header)) return "image/gif";
  if (header.startsWith("RIFF") && header.slice(8, 12) === "WEBP")
    return "image/webp";
}

export async function readAsset(file: File): Promise<Asset> {
  if (file.size > 4 * 1024 ** 2) throw Error("Choose an image up to 4 MiB.");
  const header = String.fromCharCode(
    ...new Uint8Array(await file.slice(0, 16).arrayBuffer()),
  );
  const mime = imageType(header);
  if (!mime)
    throw Error("Choose a PNG, JPEG, WebP, or GIF image with a valid header.");
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      resolve(`data:${mime};base64,${url.slice(url.indexOf(",") + 1)}`);
    };
    reader.onerror = () => reject(Error("Could not read the local image."));
    reader.readAsDataURL(file);
  });
  return assetSchema.parse({
    id: newId(),
    name: file.name.slice(0, 180),
    data,
  });
}

export const overlayModeLabels = {
  layer: "Layer on top",
  replace: "Replace piece",
  spill: "Spill past square",
} as const;
export const defaultSpillScale = 145;

export function minimumMemeHold(node: Node) {
  let minimum = 0;
  for (const overlay of node.overlays) {
    if (
      overlay.square !== "board" &&
      overlay.phase === "Before move" &&
      (overlay.mode === "replace" || overlay.mode === "spill")
    )
      minimum = Math.max(minimum, overlay.offset + overlay.duration);
  }
  return minimum;
}

export function validateMemeHold(node: Node) {
  const minimum = minimumMemeHold(node);
  if (minimum > 12000)
    throw Error(
      "A before-move meme must finish within 12 seconds. Shorten its offset or duration.",
    );
}

export function overlayPlacementLabel(square: Overlay["square"]) {
  if (square === "start") return "Starting square";
  if (square === "end") return "Landing square";
  if (square === "board") return "Whole board";
  return square;
}

export function addOverlay(
  step: Node,
  project: Project,
  asset: Asset,
  options: Omit<Overlay, "id" | "asset">,
) {
  const present = project.assets.find((item) => item.id === asset.id);
  if (present && present.data !== asset.data)
    throw Error("An existing image already has this asset ID.");
  if (
    step.overlays.length >= 16 ||
    (!present &&
      (project.assets.length >= 30 ||
        project.assets.reduce(
          (size, item) => size + item.data.length,
          asset.data.length,
        ) > 20_000_000))
  )
    throw Error("This project has reached its overlay or media limit.");
  if (!present) project.assets.push(asset);
  step.overlays.push({ id: newId(), asset: asset.id, ...options });
}

export function makeMark(
  kind: Mark["kind"],
  from: Square,
  to = from,
  color: string = markColors.Gold,
  id: string = newId(),
): Mark {
  return {
    id,
    kind,
    from,
    to,
    color,
    opacity: kind === "fill" ? 0.55 : 0.8,
    width: 0.12,
    phase: "Position",
  };
}

export function markCorners(from: Square, to: Square): [Square, Square] {
  return [
    (String.fromCharCode(Math.min(from.charCodeAt(0), to.charCodeAt(0))) +
      Math.min(+from[1], +to[1])) as Square,
    (String.fromCharCode(Math.max(from.charCodeAt(0), to.charCodeAt(0))) +
      Math.max(+from[1], +to[1])) as Square,
  ];
}
