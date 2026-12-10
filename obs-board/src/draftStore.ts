import { validateProject, type Project } from "./model";

type Draft = { project: Project; dirty: boolean };
type DraftCore = Omit<Project, "assets" | "selected" | "line">;
type Navigation = {
  selected: string;
  line: string;
  dirty: boolean;
  revision: string;
  contentRevision?: string;
};
export type DraftWriteState = "saving" | "saved" | "unavailable" | "conflict";

class DraftConflict extends Error {}

let database: Promise<IDBDatabase> | undefined;
let pending: Draft | undefined;
let committed: { project: Project; contentRevision: string } | undefined;
let saving = false;

function connect() {
  if (database) return database;
  database = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("obs-chess-board", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("workspace");
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close();
        database = undefined;
      };
      resolve(request.result);
    };
    request.onerror = () =>
      reject(request.error ?? Error("Draft storage is unavailable."));
  });
  // Storage can become available later. An unsuccessful open should be retryable.
  void database.catch(() => {
    database = undefined;
  });
  return database;
}

export async function restoreDraft(): Promise<Draft | undefined> {
  const db = await connect();
  const result = await new Promise<
    { draft: Draft; contentRevision?: string } | undefined
  >((resolve, reject) => {
    const transaction = db.transaction("workspace");
    const store = transaction.objectStore("workspace");
    const navigation = store.get("navigation");
    transaction.onabort = () => reject(transaction.error);
    navigation.onsuccess = () => {
      const meta = navigation.result as Navigation | undefined;
      if (!meta) {
        const legacy = store.get("draft");
        transaction.oncomplete = () =>
          resolve(
            legacy.result ? { draft: legacy.result as Draft } : undefined,
          );
        return;
      }
      const content = store.get("content");
      const assets = store.get("assets");
      transaction.oncomplete = () => {
        if (!content.result || !assets.result) {
          reject(Error("The local draft is incomplete."));
          return;
        }
        const project: Project = {
          ...(content.result as DraftCore),
          assets: assets.result as Project["assets"],
          selected: meta.selected,
          line: meta.line,
        };
        resolve({
          draft: { project, dirty: meta.dirty },
          contentRevision: meta.contentRevision ?? meta.revision,
        });
      };
    };
  });
  if (!result) return;
  const draft = {
    project: validateProject(result.draft.project),
    dirty: result.draft.dirty === true,
  };
  if (result.contentRevision)
    committed = {
      project: draft.project,
      contentRevision: result.contentRevision,
    };
  return draft;
}

function writeDraft(db: IDBDatabase, snapshot: Draft) {
  const { assets, selected, line, ...content } = snapshot.project;
  const revision = crypto.randomUUID();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction("workspace", "readwrite");
    const store = transaction.objectStore("workspace");
    const earlier = store.get("navigation");
    let contentRevision: string = revision;
    let conflict = false;
    transaction.oncomplete = () => {
      committed = { project: snapshot.project, contentRevision };
      resolve();
    };
    transaction.onabort = () =>
      reject(conflict ? new DraftConflict() : transaction.error);
    earlier.onsuccess = () => {
      const meta = earlier.result as Navigation | undefined;
      const latest = meta?.contentRevision ?? meta?.revision;
      if (latest && latest !== committed?.contentRevision) {
        conflict = true;
        transaction.abort();
        return;
      }
      const previous = latest ? committed?.project : undefined;
      const assetsChanged = !previous || previous.assets !== assets;
      const contentChanged =
        !previous ||
        Object.entries(content).some(
          ([key, value]) => value !== previous[key as keyof DraftCore],
        ) ||
        Object.keys(previous).some(
          (key) =>
            key !== "assets" &&
            key !== "selected" &&
            key !== "line" &&
            !(key in content),
        );
      if (assetsChanged) store.put(assets, "assets");
      if (contentChanged) store.put(content, "content");
      if (!assetsChanged && !contentChanged && latest) contentRevision = latest;
      store.put(
        {
          selected,
          line,
          dirty: snapshot.dirty,
          revision,
          contentRevision,
        } satisfies Navigation,
        "navigation",
      );
      if (!meta) store.delete("draft");
    };
  });
}

// At most one write is in flight. Rapid changes replace the pending snapshot.
export async function saveDraft(
  draft: Draft,
  report: (state: DraftWriteState) => void,
) {
  pending = draft;
  if (saving) return;
  saving = true;
  report("saving");
  try {
    const db = await connect();
    while (pending) {
      const snapshot = pending;
      pending = undefined;
      await writeDraft(db, snapshot);
    }
    report("saved");
  } catch (error) {
    pending = undefined;
    report(error instanceof DraftConflict ? "conflict" : "unavailable");
  } finally {
    saving = false;
  }
}
