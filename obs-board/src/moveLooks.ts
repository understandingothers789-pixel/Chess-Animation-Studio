import {
  newId,
  validateMemeHold,
  type MoveLook,
  type Node,
  type Project,
  type Square,
} from "./model";

export function saveMoveLook(project: Project, step: Node, label: string) {
  if (!step.move) throw Error("Select a move to save a look.");
  const name = label.trim();
  if (!name || name.length > 60)
    throw Error("Enter a name of up to 60 characters.");
  const existing = project.looks?.find(
    (look) => look.name.toLowerCase() === name.toLowerCase(),
  );
  const look = structuredClone({
    id: existing?.id ?? newId(),
    name,
    source: step.move,
    motion: step.motion,
    marks: step.marks,
    overlays: step.overlays,
  });
  const library = project.looks ?? (project.looks = []);
  if (!existing && library.length >= 24)
    throw Error("This project can hold 24 move looks.");
  const unused = existing?.overlays.map((overlay) => overlay.asset) ?? [];
  if (existing) library[library.indexOf(existing)] = look;
  else library.push(look);
  pruneLookMedia(project, unused);
  return look.id;
}

export function applyMoveLook(step: Node, look: MoveLook) {
  const move = step.move;
  if (!move) return step;
  const remap = (square: Square) =>
    square === look.source.from
      ? move.from
      : square === look.source.to
        ? move.to
        : square;
  const updated = {
    ...step,
    motion: { ...look.motion },
    marks: look.marks.map((mark) => ({
      ...mark,
      id: newId(),
      from: remap(mark.from),
      to: remap(mark.to),
    })),
    overlays: look.overlays.map((overlay) => ({ ...overlay, id: newId() })),
  };
  validateMemeHold(updated);
  return updated;
}

export function lookUsesAsset(project: Project, asset: string) {
  return (
    project.looks?.some((look) =>
      look.overlays.some((overlay) => overlay.asset === asset),
    ) ?? false
  );
}

export function pruneLookMedia(project: Project, candidates: Iterable<string>) {
  const removed = new Set(candidates);
  if (!removed.size) return;
  for (const asset of Object.values(project.customPieces))
    removed.delete(asset);
  for (const step of project.nodes)
    for (const overlay of step.overlays) removed.delete(overlay.asset);
  for (const look of project.looks ?? [])
    for (const overlay of look.overlays) removed.delete(overlay.asset);
  project.assets = project.assets.filter((asset) => !removed.has(asset.id));
}

/** Carry the look library and its source images into a new game. */
export function carryMoveLooks(current: Project, next: Project) {
  next.presets = structuredClone(current.presets);
  next.looks = current.looks ? structuredClone(current.looks) : undefined;
  next.customPieces = { ...current.customPieces };
  const needed = new Set(Object.values(next.customPieces));
  for (const look of next.looks ?? [])
    for (const overlay of look.overlays) needed.add(overlay.asset);

  const renamed = new Map<string, string>();
  for (const asset of current.assets) {
    if (!needed.has(asset.id)) continue;
    const present = next.assets.find((candidate) => candidate.id === asset.id);
    if (present?.data === asset.data) continue;
    if (present) {
      const id = newId();
      renamed.set(asset.id, id);
      next.assets.push({ ...asset, id });
    } else next.assets.push(asset);
  }
  for (const look of next.looks ?? [])
    for (const overlay of look.overlays)
      overlay.asset = renamed.get(overlay.asset) ?? overlay.asset;
  for (const key of Object.keys(next.customPieces) as Array<
    keyof Project["customPieces"]
  >) {
    const asset = next.customPieces[key];
    if (asset && renamed.has(asset))
      next.customPieces[key] = renamed.get(asset);
  }
  if (
    next.assets.length > 30 ||
    next.assets.reduce((n, asset) => n + asset.data.length, 0) > 20_000_000
  )
    throw Error(
      "The new game and saved looks would exceed the media limit. Remove an unused look first.",
    );
}
