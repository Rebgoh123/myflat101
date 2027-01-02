// Things kept in this browser. Each kind has a store of its own, so an older Myflat101 tab that is still open cannot block a newer one.
// The names are older than the app's name. They must stay, or people would lose what they saved.
type Ask = <T>(m: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => Promise<T>
/** One store. A change counts only once the browser says it is really kept. */
export function box(db: string, store: string, key = 'id'): Ask {
  const open = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open(db, 1); r.onupgradeneeded = () => r.result.createObjectStore(store, { keyPath: key }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
  return async (m, f) => { const d = await open(); try { return await new Promise((ok, no) => { const t = d.transaction(store, m), r = f(t.objectStore(store)); t.oncomplete = () => ok(r.result); t.onabort = t.onerror = () => no(t.error ?? r.error) }) } finally { d.close() } }
}
