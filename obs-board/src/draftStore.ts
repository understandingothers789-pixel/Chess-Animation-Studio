import { validateProject, type Project } from "./model";

type Draft = { project: Project; dirty: boolean };
type DraftCore = Omit<Project, "assets" | "selected" | "line">;
type Navigation = {
  selected: string;
  line: string;
  dirty: boolean;
  revision: string;
};

let database: Promise<IDBDatabase> | undefined;
let pending: Draft | undefined;
let committed: { project: Project; revision: string } | undefined;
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
    { draft: Draft; revision?: string } | undefined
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
          revision: meta.revision,
        });
      };
    };
  });
  if (!result) return;
  const draft = {
    project: validateProject(result.draft.project),
    dirty: result.draft.dirty === true,
  };
  if (result.revision)
    committed = { project: draft.project, revision: result.revision };
  return draft;
}

function writeDraft(db: IDBDatabase, snapshot: Draft) {
  const { assets, selected, line, ...content } = snapshot.project;
  const revision = crypto.randomUUID();
  const navigation = {
    selected,
    line,
    dirty: snapshot.dirty,
    revision,
  } satisfies Navigation;
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction("workspace", "readwrite");
    const store = transaction.objectStore("workspace");
    const earlier = store.get("navigation");
    transaction.oncomplete = () => {
      committed = { project: snapshot.project, revision };
      resolve();
    };
    transaction.onabort = () => reject(transaction.error);
    earlier.onsuccess = () => {
      // Another tab may have committed its own project after this one last wrote.
      const previous =
        (earlier.result as Navigation | undefined)?.revision ===
        committed?.revision
          ? committed?.project
          : undefined;
      if (!previous || previous.assets !== assets) store.put(assets, "assets");
      if (
        !previous ||
        Object.entries(content).some(
          ([key, value]) => value !== previous[key as keyof DraftCore],
        )
      )
        store.put(content, "content");
      store.put(navigation, "navigation");
      if (!earlier.result) store.delete("draft");
    };
  });
}

// At most one write is in flight. Rapid changes replace the pending snapshot.
export async function saveDraft(
  draft: Draft,
  report: (state: "saving" | "saved" | "unavailable") => void,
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
  } catch {
    pending = undefined;
    report("unavailable");
  } finally {
    saving = false;
  }
}
