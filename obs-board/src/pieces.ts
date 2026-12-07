import type { Project, Style } from "./model";

declare const BUILTIN_PIECES: Record<string, Record<string, string>>;

export type PieceSet = Style["pieceSet"];

export function pieceSetFor(style: Style, color: "w" | "b"): PieceSet {
  return color === "b"
    ? (style.blackPieceSet ?? style.pieceSet)
    : style.pieceSet;
}

export function pieceImage(project: Project, key: string, set: PieceSet) {
  if (set === "Custom") {
    const assetId = project.customPieces[key as keyof Project["customPieces"]];
    const asset = project.assets.find((item) => item.id === assetId);
    if (asset) return asset.data;
  }
  return (BUILTIN_PIECES[set] ?? BUILTIN_PIECES.Neo)[key];
}

export function pieceSetLabel(set: PieceSet) {
  return set === "Custom" ? "Local piece pack" : set;
}
