import { validateProject, type Project } from "./model";

type Draft = { project: Project; dirty: boolean };
let database: Promise<IDBDatabase> | undefined;
let pending: Draft | undefined;
let saving = false;

function connect() {
  return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("obs-chess-board", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("workspace");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? Error("Draft storage is unavailable."));
    request.onblocked = () =>
      reject(Error("Another window is preventing draft storage."));
  }));
}

export async function restoreDraft(): Promise<Draft | undefined> {
  const db = await connect();
  const result = await new Promise<Draft | undefined>((resolve, reject) => {
    const request = db
      .transaction("workspace")
      .objectStore("workspace")
      .get("draft");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return result
    ? { project: validateProject(result.project), dirty: result.dirty === true }
    : undefined;
}

// At most one full write is in flight. Rapid slider edits replace the pending snapshot.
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
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction("workspace", "readwrite");
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error);
        transaction.objectStore("workspace").put(snapshot, "draft");
      });
    }
    report("saved");
  } catch {
    pending = undefined;
    report("unavailable");
  } finally {
    saving = false;
  }
}
