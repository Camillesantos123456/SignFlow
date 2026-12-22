import type { Doc } from '../types';

// Os documentos levam o PDF inteiro junto, então não cabem no localStorage (cerca de 5 MB).
const DB = 'signflow', STORE = 'data', KEY = 'docs', OLD_KEY = 'sf-docs';

let connection: Promise<IDBDatabase> | undefined;

function open() {
  return connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore(STORE) };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}

/** Lê os documentos salvos. Na primeira vez, traz o que estava no localStorage. */
export async function loadDocs(): Promise<Doc[] | null> {
  const saved = await run<Doc[] | undefined>('readonly', s => s.get(KEY));
  if (saved) return saved;
  try { return JSON.parse(localStorage.getItem(OLD_KEY) || 'null') } catch { return null }
}

export async function saveDocs(docs: Doc[]) {
  await run('readwrite', s => s.put(docs, KEY));
  // Só apaga a cópia antiga depois que a nova foi gravada.
  localStorage.removeItem(OLD_KEY);
}
