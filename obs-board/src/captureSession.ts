import type { Node, Project } from "./model";

const storageKey = "obs-board-capture-token";
export const heartbeatMs = 1000;
export const missedHeartbeatLimit = 6;

type ProjectDelta = {
  changes: Partial<Project>;
  nodePatches?: Array<[index: number, node: Node]>;
};
export type CaptureProjectUpdate = { snapshot: Project } | ProjectDelta;

export function diffCaptureProject(
  project: Project,
  previous: Project,
  canPatchNodes: boolean,
): ProjectDelta {
  const keys = new Set([
    ...Object.keys(previous),
    ...Object.keys(project),
  ] as Array<keyof Project>);
  const changes: Partial<Project> = Object.fromEntries(
    [...keys]
      .filter((key) => project[key] !== previous[key])
      .map((key) => [key, project[key]]),
  );
  if (
    !canPatchNodes ||
    !changes.nodes ||
    changes.nodes.length !== previous.nodes.length
  )
    return { changes };

  const nodePatches: NonNullable<ProjectDelta["nodePatches"]> = [];
  const limit = Math.min(32, Math.floor(changes.nodes.length / 2));
  for (const [index, node] of changes.nodes.entries()) {
    if (node === previous.nodes[index]) continue;
    if (nodePatches.length >= limit) return { changes };
    nodePatches.push([index, node]);
  }
  delete changes.nodes;
  return nodePatches.length ? { changes, nodePatches } : { changes };
}

export function applyCaptureProject(
  previous: Project | undefined,
  update: CaptureProjectUpdate,
) {
  if ("snapshot" in update) return update.snapshot;
  if (!previous) return;
  if (!update.nodePatches && !Object.keys(update.changes).length)
    return previous;
  const next = { ...previous, ...update.changes };
  if (update.nodePatches) {
    next.nodes = next.nodes.slice();
    for (const [index, node] of update.nodePatches) next.nodes[index] = node;
  }
  return next;
}
export function rememberedCapture() {
  try {
    return sessionStorage.getItem(storageKey);
  } catch {
    return null;
  }
}
export function rememberCapture(token: string | null) {
  try {
    if (token) sessionStorage.setItem(storageKey, token);
    else sessionStorage.removeItem(storageKey);
  } catch {
    // Capture still works until reload when session storage is disabled.
  }
}
