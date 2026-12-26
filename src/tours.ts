import type { Tour } from './tour'
// The 360° tours kept in this browser, one for each home.
const db = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('myflat101-tours', 1); r.onupgradeneeded = () => r.result.createObjectStore('tours', { keyPath: 'doc' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
const run = async <T>(m: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => { const d = await db(); try { return await new Promise<T>((ok, no) => { const t = d.transaction('tours', m), r = f(t.objectStore('tours')); t.oncomplete = () => ok(r.result); t.onabort = t.onerror = () => no(t.error ?? r.error) }) } finally { d.close() } }
export const keepTour = (t: Tour) => run('readwrite', s => s.put(t))
export const findTour = (doc: string) => run<Tour | undefined>('readonly', s => s.get(doc)).catch(() => undefined)
export const dropTour = (doc: string) => run('readwrite', s => s.delete(doc))
