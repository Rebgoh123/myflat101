import { create } from 'zustand'
import { CATALOG, DEF, type Def } from './catalog'
import type { Doc } from './model'
import helper from '../helper/helper.py?raw'
import render from '../helper/render.py?raw'
import setup from '../helper/setup.sh?raw'

/** Furniture made from the person's own photos. It stays in this browser and in project files they export. */
export type Finish = 'boucle' | 'linen' | 'velvet' | 'wool' | 'leather' | 'oak' | 'walnut' | 'travertine' | 'metal'
export type Piece = { id: string; name: string; w: number; d: number; h: number; color: string; finish?: Finish; /** Colour of a second part, such as a table top or legs, when there is one. */ color2?: string; finish2?: Finish; turn?: number; made: number; glb: ArrayBuffer }
export const FINISHES: [Finish | undefined, string][] = [[undefined, 'As in photo'], ['boucle', 'Boucle'], ['linen', 'Fabric'], ['velvet', 'Velvet'], ['wool', 'Wool'], ['leather', 'Leather'], ['walnut', 'Wood'], ['travertine', 'Stone'], ['metal', 'Metal']]
export const MINE = 'My pieces'
const files = new Map<string, string>(), all = new Map<string, Piece>()
export const pieceUrl = (model: string) => files.get(model)
export const kindOf = (p: { id: string }) => 'my_' + p.id
export const pieces = () => [...all.values()].sort((a, b) => b.made - a.made)

let changed = (_: string) => {}
export const whenChanged = (f: (k: string) => void) => { changed = f }
/** Adds a piece to the furniture list, or updates it. */
export function register(p: Piece) {
  const kind = kindOf(p), def: Def = { kind, name: p.name, cat: MINE, w: p.w, d: p.d, h: p.h, main: 'fabric', second: 'wood', model: kind, turn: p.turn, mine: true, finish: p.finish, finish2: p.finish2, own: p.color, own2: p.color2 }
  if (!files.has(kind)) files.set(kind, URL.createObjectURL(new Blob([p.glb], { type: 'model/gltf-binary' })))
  const i = CATALOG.findIndex(c => c.kind === kind); i < 0 ? CATALOG.unshift(def) : CATALOG[i] = def; DEF[kind] = def; all.set(p.id, p); changed(kind); return kind
}
/** A project can name a piece this browser does not have; it is drawn as a plain block of the same size. */
export function ensure(d: Doc) { for (const l of d.levels) for (const i of l.items) if (!DEF[i.kind]) DEF[i.kind] = { kind: i.kind, name: 'Missing piece', cat: '', w: i.w, d: i.d, h: i.h, main: 'stone', second: 'stone', missing: true }; return d }

// A database of its own, so an older Myflat101 tab that is still open cannot block it.
const db = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('myflat101-pieces', 1); r.onupgradeneeded = () => r.result.createObjectStore('pieces', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
const run = async <T>(m: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => { const d = await db(); try { return await new Promise<T>((ok, no) => { const r = f(d.transaction('pieces', m).objectStore('pieces')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) }) } finally { d.close() } }
export const loadPieces = () => run<Piece[]>('readonly', s => s.getAll()).then(l => l.forEach(register)).catch(() => {})
export const savePiece = (p: Piece) => run('readwrite', s => s.put(p))
export const removePiece = async (id: string) => { await run('readwrite', s => s.delete(id)); const k = 'my_' + id, i = CATALOG.findIndex(c => c.kind === k); if (i >= 0) CATALOG.splice(i, 1); all.delete(id) } // rooms that use it keep it until the app is closed

// ---------- project files carry the pieces they use
type Packed = Omit<Piece, 'glb'> & { glb: string }
const b64 = (b: ArrayBuffer) => { const u = new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s) }
export const packDoc = (d: Doc) => { const used = new Set(d.levels.flatMap(l => l.items.map(i => i.kind))), p = pieces().filter(p => used.has(kindOf(p))).map(p => ({ ...p, glb: b64(p.glb) })); return JSON.stringify(p.length ? { ...d, pieces: p } : d) }
export function unpackDoc(d: Doc & { pieces?: Packed[] }): Doc {
  if (Array.isArray(d.pieces)) for (const p of d.pieces) try { if (!/^[\w-]{1,40}$/.test(p.id) || all.has(p.id)) continue; const s = atob(p.glb), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); const q = { ...p, glb: u.buffer }; register(q); savePiece(q).catch(() => {}) } catch { /* drawn as a plain block */ }
  delete d.pieces; return ensure(d)
}

// ---------- the helper on this computer
const SITE = 'https://rebgoh123.github.io', BASE = 'http://127.0.0.1:47821', KNOWN = 'myflat101-3d-seen', KEY = 'myflat101-3d-key'
/** On a website the browser asks before a page may reach the photo tool, so that only happens after someone presses Connect. */
export const HOSTED = location.protocol === 'https:'
let linked = false, pass = ''
export const ask = (path: string, o: RequestInit = {}, wait = 2500) => fetch(BASE + path, { ...o, headers: { 'X-Myflat101': '1', ...(HOSTED || !(pass ||= had(KEY) ?? '') ? {} : { 'X-Myflat101-Key': pass }), ...(o.body ? { 'Content-Type': typeof o.body === 'string' ? 'application/json' : 'application/octet-stream' } : {}) }, signal: AbortSignal.timeout(path === '/status' ? wait : path === '/pair' ? 75000 : path === '/render' ? 120000 : 30000) })
const keep = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private window */ } }
const had = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
export const setupFile = () => new Blob([setup.replace('@@HELPER@@', () => helper.trimEnd()).replace('@@RENDER@@', () => render.trimEnd()).replace('@@SITE@@', () => HOSTED ? location.origin : SITE)], { type: 'text/plain' })
/** Making tours and 4K pictures on this computer is for whoever makes them: after connecting the photo tool once, or by opening the site with #studio at the end. */
export const maker = () => { if (location.hash === '#studio') keep('pf-studio', '1'); return !!import.meta.env?.DEV || installed() || !!had('pf-studio') }
export const installed = () => !!had(KNOWN) || !!document.getElementById('has-3d')

type Maker = { open: boolean; link: 'checking' | 'off' | /** It is there, but this file has not been allowed to use it yet. */ 'ask' | 'on'; /** Blender is there, for 4K pictures, tours and cutaways. */ pro: boolean; made?: Piece; error?: string; set(p: Partial<Maker>): void }
export const useMaker = create<Maker>(set => ({ open: false, link: 'checking', pro: false, set: p => set(p) }))
const M = useMaker.getState, put = (p: Partial<Maker>) => useMaker.setState(p)
/** Looks for the photo tool. `first` is a person pressing Connect, who may need time to answer the browser's question. */
export async function check(first = false) {
  if (HOSTED && !first && !linked && !had(KNOWN)) { put({ link: 'off', pro: false }); return false }
  try {
    let a = await ask('/status', {}, first ? 60000 : 2500)
    if (a.status === 401) { pass = ''; if (!first) { put({ link: 'ask', pro: false }); return false } const k = await ask('/pair', { method: 'POST' }); if (!k.ok) { put({ link: 'ask', pro: false }); return false } pass = (await k.json()).key; keep(KEY, pass); a = await ask('/status') }
    const r = await a.json(), on = r.app === 'myflat101-3d' && !!r.blender; if (on) { linked = true; keep(KNOWN, '1') } put({ link: on ? 'on' : 'off', pro: on }); return on } catch { put({ link: 'off', pro: false }); return false }
}
export function change(p: Piece, c: Partial<Piece>) { const q = { ...p, ...c }; register(q); savePiece(q).catch(() => {}); if (M().made?.id === p.id) put({ made: q }); return q }
