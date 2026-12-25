import { create } from 'zustand'
import { DEF } from './catalog'
import type { Item } from './model'
import { MINE, pieces, kindOf } from './pieces'
import shops from './shops.json'

/** The furniture library: ready-made looks for the pieces Myflat101 draws, and looks people save themselves. Nothing is downloaded. */
export type Like = Partial<Pick<Item, 'w' | 'd' | 'h' | 'elev' | 'color' | 'color2' | 'color3' | 'fabric' | 'fleck' | 'front' | 'grain' | 'bay' | 'opens' | 'bayW' | 'doors' | 'vanity' | 'floor' | 'make' | 'side' | 'corner' | 'end' | 'curve' | 'bend' | 'slab' | 'slabc'>>
export type Look = { id: string; name: string; room: string; kind: string; like: Like; saved?: number; /** A real product: whose it is, its price when it was looked up, and its page. */ shop?: string; price?: string; url?: string; /** The person's own catalogue it belongs to. */ set?: string; material?: string }
export type Set1 = { id: string; name: string; made: number; looks: Look[] }
export const SAVED = 'Saved by me'
export const ROOMS = ['Living', 'Dining', 'Bedroom', 'Kitchen', 'Bathroom', 'Work', 'Lighting', 'Decor']
const c = (color: string, color2?: string, color3?: string): Like => ({ color, ...(color2 ? { color2 } : {}), ...(color3 ? { color3 } : {}) })
const f = (fabric: string, color: string, color2?: string, color3?: string, fleck?: string): Like => ({ fabric, ...c(color, color2, color3), ...(fleck ? { fleck } : {}) })
/** Painted instead of wood grain. */
const p = (color: string, color2?: string): Like => ({ ...c(color, color2), grain: false })
const s = (w: number, d: number, h: number): Like => ({ w, d, h })
const R: [string, [string, string, Like][]][] = [
  ['Living', [
    ['Ivory boucle 3-seater', 'sofa3', f('boucle', '#efebe2', '#b28d69', '#a4968a')], ['Sage linen 3-seater', 'sofa3', f('linen', '#8f9f86', '#8a5230', '#eceae4')], ['Cognac leather 3-seater', 'sofa3', f('leather', '#93522a', '#2e2a27', '#ddd3c0')], ['Emerald velvet 2-seater', 'sofa2', f('velvet', '#1f5a47', '#b5924f', '#c9b38f')], ['Oat linen 2-seater', 'sofa2', f('linen', '#ddd3c0', '#c39a6b', '#b56f4f')], ['Midnight boucle 2-seater', 'sofa2', f('boucle', '#2d3a4f', '#77502f', '#b9b6b1')],
    ['Cream boucle corner sofa', 'sofaL', f('boucle', '#e2d8c4', '#8a5230', '#9e4f30')], ['Charcoal corner sofa', 'sofaL', f('linen', '#5d646b', '#1b1c1e', '#c4a888')], ['Large taupe corner sofa', 'sofaL', { ...f('linen', '#9c8f86', '#77502f', '#eceae4'), ...s(310, 175, 76) }],
    ['Tan leather armchair', 'armchair', f('leather', '#b27a48')], ['Boucle armchair, pale oak', 'armchair', f('boucle', '#e2d8c4', '#c39a6b')], ['Peacock velvet armchair', 'armchair', f('velvet', '#1f5a6b', '#77502f')], ['Black lounge chair', 'lounge', c('#1d1c1c')],
    ['Pale oak coffee table', 'coffee', c('#d6b48a')], ['Dark oak coffee table', 'coffee', c('#4a3527')], ['White round coffee table', 'coffeeR', c('#efeeeb', '#262626')], ['Small round coffee table, brass', 'coffeeR', { ...c('#d9d2c5', '#a88748'), ...s(65, 65, 42) }], ['Pale oak side table', 'side', c('#d6b48a', '#33343a')],
    ['Oak TV console', 'tvunit', c('#b28d69')], ['Low TV console, 240 cm', 'tvunit', { ...c('#6d4a33'), ...s(240, 42, 42) }], ['65-inch TV', 'tv', s(145, 6, 83)], ['77-inch TV', 'tv', s(172, 6, 99)], ['Pale oak open shelving', 'shelf', c('#d6b48a')], ['Black oak drawer shelf', 'tower', c('#4a3527', '#1b1c1e')],
    ['Cream wool rug', 'rug', f('wool', '#e4ddcf', '#cdbfa8')], ['Charcoal fleck rug', 'rug', { ...f('wool', '#4a4a4c', '#2e2f31', undefined, '#151516'), w: 300, d: 200 }], ['Lichen rug', 'rug', f('wool', '#a3a883', '#e4ddcf', undefined, '#626746')], ['Round oatmeal rug', 'rugR', { ...f('wool', '#cdbfa8', '#e4ddcf', undefined, '#93836b'), w: 220, d: 220 }]]],
  ['Dining', [
    ['Pale oak table for 6', 'table', { ...c('#d6b48a', '#1b1c1e'), ...s(180, 90, 75) }], ['Walnut table for 8', 'table', { ...c('#77502f', '#1b1c1e'), ...s(220, 100, 75) }], ['White table for 4', 'table', { ...p('#efeeeb', '#8d9094'), ...s(130, 80, 75) }], ['Round walnut table for 4', 'tableR', { ...c('#77502f', '#1b1c1e'), ...s(105, 105, 75) }], ['Round oak table for 6', 'tableR', { ...c('#c39a6b', '#efeeeb'), ...s(140, 140, 75) }],
    ['Cream boucle dining chair', 'chair', f('boucle', '#e2d8c4', '#77502f')], ['Black leather dining chair', 'chair', f('leather', '#1d1c1c', '#1b1c1e')], ['Sage dining chair', 'chair', f('linen', '#8f9f86', '#c39a6b')], ['Tan leather bar stool', 'stool', f('leather', '#b27a48', '#1b1c1e')], ['Cream bar stool, brass', 'stool', f('boucle', '#efebe2', '#a88748')], ['Walnut sideboard', 'sideboard', c('#77502f', '#1b1c1e')], ['Long white sideboard', 'sideboard', { ...p('#efeeeb', '#a88748'), ...s(200, 42, 75) }]]],
  ['Bedroom', [
    ['King bed, oat and clay', 'bedK', c('#ddd3c0', '#b56f4f')], ['King bed, sage and cream', 'bedK', c('#8f9f86', '#e4ddcf')], ['Queen bed, white and slate', 'bedQ', c('#eceae4', '#5d646b')], ['Queen bed, fog blue', 'bedQ', c('#a9b4bc', '#2b4560')], ['Single bed, sand', 'bedS', c('#c6b497', '#6b6b47')], ['Single bed, denim', 'bedS', c('#6f8bb0', '#eceae4')],
    ['Walnut bedside table', 'night', c('#77502f', '#a88748')], ['White bedside table', 'night', p('#efeeeb', '#8d9094')], ['White built-in wardrobe', 'builtin', { ...c('#efeeeb', '#c39a6b'), bay: 'none' }], ['Sand wardrobe with open shelf', 'builtin', { ...c('#d9cfbf', '#77502f'), bay: 'left' }], ['Charcoal wardrobe, 3 m', 'builtin', { ...c('#4b4b4d', '#b28d69'), w: 300, bay: 'right' }], ['Oak chest of drawers', 'dresser', c('#c39a6b', '#1b1c1e')], ['Wide walnut chest', 'dresser', { ...c('#77502f', '#a88748'), ...s(150, 46, 78) }]]],
  ['Kitchen', [
    ['White cabinet, dark top', 'base', p('#efeeeb', '#3a3b3e')], ['Sage cabinet, pale top', 'base', p('#7f9478', '#e6e2da')], ['Sage sink cabinet', 'sink', p('#7f9478', '#e6e2da')], ['White sink cabinet, dark top', 'sink', p('#efeeeb', '#3a3b3e')], ['White wall cabinet', 'upper', p('#efeeeb', '#8d9094')], ['Oak wall cabinet', 'upper', c('#c39a6b', '#1b1c1e')], ['White tall cabinet', 'tall', p('#efeeeb', '#8d9094')], ['Walnut island, pale top', 'island', c('#77502f', '#e6e2da')], ['Slim white island', 'island', { ...p('#efeeeb', '#dedcd8'), ...s(140, 65, 90) }]]],
  ['Bathroom', [['White vanity', 'vanity', p('#efeeeb', '#dedcd8')], ['Walnut vanity, dark top', 'vanity', c('#77502f', '#3a3b3e')], ['Slim oak vanity', 'vanity', { ...c('#c39a6b', '#e6e2da'), ...s(60, 42, 85) }], ['Black-framed mirror', 'mirror', c('#1b1c1e')], ['Wide brass mirror', 'mirror', { ...c('#a88748'), w: 110, h: 80 }]]],
  ['Work', [['Oak desk, black legs', 'desk', c('#c39a6b', '#1b1c1e')], ['White desk, 160 cm', 'desk', { ...p('#efeeeb', '#8d9094'), ...s(160, 70, 74) }], ['Compact walnut desk', 'desk', { ...c('#77502f', '#1b1c1e'), ...s(100, 55, 74) }], ['Black office chair', 'task', f('wool', '#4c4e51', '#1b1c1e')], ['Cream office chair', 'task', f('linen', '#eceae4', '#8d9094')], ['Oak low shelving', 'low', c('#c39a6b')]]],
  ['Lighting', [['Black pendant', 'pendant', c('#2a2a2b')], ['Brass-tone pendant', 'pendant', c('#a88748')], ['Black bar light, 160 cm', 'barlight', { w: 160 }], ['Brass bar light', 'barlight', { color2: '#a88748' }], ['White ceiling fan', 'fan', c('#efeeeb', '#efeeeb')], ['Black desk lamp', 'desklamp', c('#2a2a2b')], ['White desk lamp', 'desklamp', c('#e8e5df')]]],
  ['Decor', [['Large plant, white pot', 'plant', c('#e8e5df')], ['Large plant, dark pot', 'plant', c('#3a3b3e')], ['Small plant, sage pot', 'plantS', c('#7f9478')], ['Terracotta vase', 'vase', c('#a8674a')], ['Black tall vase', 'vaseT', c('#2a2a2b')], ['Oat curtains', 'curtain', c('#ddd3c0')], ['Charcoal curtains', 'curtain', c('#4b4b4d')], ['Wood-look blinds', 'blind', c('#b28d69')]]],
]
export const READY: Look[] = R.flatMap(([room, L]) => L.map(([name, kind, like], i) => ({ id: room + i, name, room, kind, like })))
/** Pieces made for this home, such as a shop's sofa, shown first. */
export const own = (): Look[] => pieces().map(p => ({ id: kindOf(p), name: p.name, room: MINE, kind: kindOf(p), like: {} }))

// ---------- looks people save, kept in this browser and used in every project
const db = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('myflat101-library', 1); r.onupgradeneeded = () => r.result.createObjectStore('looks', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
const run = async <T>(m: IDBTransactionMode, g: (s: IDBObjectStore) => IDBRequest<T>) => { const d = await db(); try { return await new Promise<T>((ok, no) => { const r = g(d.transaction('looks', m).objectStore('looks')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) }) } finally { d.close() } }
export const useLibrary = create<{ open: boolean; saved: Look[]; shop: Look[]; sets: Set1[] }>(() => ({ open: false, saved: [], shop: [], sets: [] }))
/** Shop pieces travel inside a project file. Anything that does not look right is left out. */
export const shopLooks = (l: unknown) => (Array.isArray(l) ? l : []).filter((q): q is Look => q && typeof q.id === 'string' && typeof q.name === 'string' && typeof q.shop === 'string' && !!DEF[q.kind] && typeof q.like === 'object' && (!q.url || /^https:\/\//.test(q.url)))
/** Example catalogues that come with the app: names, sizes, prices and links, with none of the shops' own pictures. */
export const SHOPS = shopLooks(shops)
// ---------- catalogues people add, kept in a store of their own so removing one never touches saved pieces
const sdb = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('myflat101-catalogues', 1); r.onupgradeneeded = () => r.result.createObjectStore('sets', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
const srun = async <T>(m: IDBTransactionMode, g: (s: IDBObjectStore) => IDBRequest<T>) => { const d = await sdb(); try { return await new Promise<T>((ok, no) => { const r = g(d.transaction('sets', m).objectStore('sets')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) }) } finally { d.close() } }
export const loadSets = () => srun<Set1[]>('readonly', s => s.getAll()).then(l => useLibrary.setState({ sets: l.map(q => ({ ...q, looks: shopLooks(q.looks) })).sort((a, b) => b.made - a.made) })).catch(() => {})
export async function saveSet(q: Set1) { await srun('readwrite', s => s.put(q)); useLibrary.setState(s => ({ sets: [q, ...s.sets.filter(k => k.id !== q.id)] })) }
export async function dropSet(id: string) { await srun('readwrite', s => s.delete(id)); useLibrary.setState(s => ({ sets: s.sets.filter(k => k.id !== id) })) }
export const loadLooks = () => run<Look[]>('readonly', s => s.getAll()).then(l => useLibrary.setState({ saved: l.sort((a, b) => (b.saved ?? 0) - (a.saved ?? 0)) })).catch(() => {})
const KEYS = ['w', 'd', 'h', 'color', 'color2', 'color3', 'fabric', 'fleck', 'front', 'grain', 'bay', 'opens', 'bayW', 'doors', 'vanity', 'floor', 'make', 'side', 'corner', 'end', 'curve', 'bend', 'slab', 'slabc'] as const
const LEFT = (it: Item): Like => Object.fromEntries(KEYS.filter(k => it[k] !== undefined).map(k => [k, it[k]]))
export async function saveLook(it: Item, name: string) { const look: Look = { id: Math.random().toString(36).slice(2, 10) + Date.now().toString(36), name, room: SAVED, kind: it.kind, like: LEFT(it), saved: Date.now() }; await run('readwrite', s => s.put(look)); useLibrary.setState(s => ({ saved: [look, ...s.saved] })) }
export async function nameLook(id: string, name: string) { const l = useLibrary.getState().saved.find(l => l.id === id); if (!l || !name.trim()) return; const q = { ...l, name: name.trim() }; await run('readwrite', s => s.put(q)); useLibrary.setState(s => ({ saved: s.saved.map(k => k.id === id ? q : k) })) }
export async function dropLook(id: string) { await run('readwrite', s => s.delete(id)); useLibrary.setState(s => ({ saved: s.saved.filter(k => k.id !== id) })) }
/** What the look is really like: its own sizes, or the usual ones. */
export const sized = (l: Look) => { const d = DEF[l.kind]; return { w: l.like.w ?? d.w, d: l.like.d ?? d.d, h: l.like.h ?? d.h } }
