import { create } from 'zustand'
import { ensure, unpackDoc } from './pieces'
import { dropTour } from './tours'
import { current, produce, setAutoFreeze } from 'immer'
import { analyse, clamp, corners, dist, emptyLevel, extent, faceAt, inside, OPENING, overlap, project, roomFloor, syncRooms, uid, type Doc, type Item, type Level, type OpeningKind, type Pt, type Rect , roomPalette } from './model'
import { isOuter, fit, hack, join, joinAll, merge, settleAll, shape, split, straighten, untangle, widen } from './walls'
import { STYLES } from './styles'
import { dressed, hold, recolour, themeOf, type Before, type Theme } from './themes'
import { DEF, nameOf } from './catalog'
import { cleanWants } from './wants'
import { followFaces, type Run } from './faces'
import { onWall, openWall, stick } from './carpentry'
import { shelterDoor } from './conceal'
import { cover, hides, looks, shoes, tvWall } from './builtins'
import { clearSpot, joined as opened } from './furnish'
import { finish, themed } from './finish'
import { arrange, remember, startOf, type Plan } from './layouts'
setAutoFreeze(false)
/** `at` is where along a wall it was clicked, in cm. */
export type Sel = { type: 'wall' | 'opening' | 'item' | 'room' | 'underlay'; id: string; at?: number; /** Which face of the wall was clicked, and whether its paint and finishes are open. */ side?: number; design?: boolean; /** Which part of a cabinet front, in cm across and up. */ leaf?: [number, number] } | null
export type Preview = { wall: string; at: number; w: number; kind: OpeningKind | 'hack' } | null
export const ADDED: Record<OpeningKind, string> = { door: 'Door', sliding: 'Sliding doors', gap: 'Open doorway', half: 'Half wall', window: 'Window' }
export type Tool = 'select' | 'room' | 'wall' | 'door' | 'window' | 'sliding' | 'gap' | 'half' | 'scale' | 'measure'
export type View = 'plan' | 'split' | '3d' | 'walk'
type S = {
  doc: Doc | null; level: number; past: Doc[]; future: Doc[]; sel: Sel; tool: Tool; view: View; panel: 'do' | 'plan' | 'furniture' | 'style' | 'rooms' | null; /** Where a newly uploaded plan is on its way to a finished home. */ stage: 'reading' | 'scale' | 'none' | 'check' | 'names' | null
  hour: number; sunDir: number; cutaway: boolean; saved: boolean; toast: string; oops: boolean; preview: Preview; /** The one room on show, or null for the whole home. */ focus: string | null; /** One-room view without walls. */ bare: boolean; dims: boolean; notes: Record<string, string[]>
  set(p: Partial<S>): void; open(d: Doc): void; close(): void; edit(f: (l: Level, d: Doc) => void, o?: { live?: boolean; sync?: boolean }): void; begin(): void; undo(): void; redo(): void; say(t: string, undo?: boolean): void; put(kind: OpeningKind, wall: string, at: number): void; tidy(): void; divide(room: string): void; unite(line: string): void; patch(room: string): void; boxUp(opening: string): void
  addItem(kind: string, p?: Pt, like?: Partial<Item>): boolean; /** Builds carpentry on a wall, fitted between its corners and doors. */ boxOn(run: Run, x: number, like?: Partial<Item>): boolean; remove(): void; duplicate(): void; furnish(ids: string[], theme?: { t: Theme; was: Before; shell: boolean; /** Bring carpentry along too. */ built?: boolean; room: string | null; /** Walls and rooms of the chosen layout, and whether furniture is turned around. */ lay?: { plan: Plan | null; turned: boolean; join?: Pt[]; /** The walls it was made from. */ base?: Plan } }, /** Sets out some rooms another way, starting from how the home was. */ redo?: { start: Level; plan: Plan; turned: boolean }): void
}
let hush = 0
/** Loose pieces standing on `on`: a lamp on a bedside table, a tray on a coffee table. */
const riders = (items: Item[], on: Item) => items.filter(i => { const d = DEF[i.kind]; if (i === on || i.lock || d.mount || d.lamp === 1 || i.elev < 20 || Math.abs(i.elev - on.elev - on.h) > 3) return false; const a = (on.rot * Math.PI) / 180, x = i.x - on.x, y = i.y - on.y; return Math.abs(x * Math.cos(a) + y * Math.sin(a)) < on.w / 2 && Math.abs(y * Math.cos(a) - x * Math.sin(a)) < on.d / 2 })
/** When a piece moves or turns, whatever stands on it goes along. */
const carry = (was: Item[], now: Item[]) => { if (was === now) return; const old = new Map(was.map(i => [i.id, i])), moved = now.filter(i => { const o = old.get(i.id); return o && (o.x !== i.x || o.y !== i.y || o.rot !== i.rot) }), ids = new Set(moved.map(i => i.id)); for (const m of moved) { const o = old.get(m.id)!, a = ((m.rot - o.rot) * Math.PI) / 180; for (const r of riders(was, o)) { const t = now.find(i => i.id === r.id); if (!t || ids.has(t.id)) continue; const x = r.x - o.x, y = r.y - o.y; t.x = m.x + x * Math.cos(a) - y * Math.sin(a); t.y = m.y + x * Math.sin(a) + y * Math.cos(a); t.rot = (((r.rot + m.rot - o.rot) % 360) + 360) % 360 } } }
/** Walls that continue one another always meet as one flat face. */
const square = (d: Doc): Doc => { const c = JSON.parse(JSON.stringify(d)) as Doc; for (const l of c.levels) straighten(l); return c }
/** Undo keeps a piece of furniture selected while it still exists, so its choices stay on screen. */
const still = <T extends { type: string; id: string } | null>(d: Doc, n: number, sel: T): T | null => sel?.type === 'item' && d.levels[n].items.some(i => i.id === sel.id) || sel?.type === 'wall' && (sel as { design?: boolean }).design && d.levels[n].walls.some(w => w.id === sel.id) ? sel : null
/** Lines up walls after an edit. Works on a plain copy, which is many times faster than on the tracked one. */
function tidied(l: Level) {
  const { underlay: _, ...rest } = current(l) as Level, c = JSON.parse(JSON.stringify(rest)) as Level; straighten(c); settleAll(c)
  for (const k of ['walls', 'openings', 'items', 'rooms', 'faces'] as const) { const a = rest[k] as unknown[] | undefined, b = c[k] as unknown[] | undefined; if (!a || !b) { if (b) (l as any)[k] = b; continue }
    if (a.length !== b.length) (l as any)[k] = b; else b.forEach((v, i) => { if (JSON.stringify(v) !== JSON.stringify(a[i])) (l as any)[k][i] = v }) }
}
export const useStore = create<S>((set, get) => ({
  doc: null, level: 0, past: [], future: [], sel: null, tool: 'select', view: 'split', panel: 'plan', stage: null, hour: 15, sunDir: 215, cutaway: true, saved: true, toast: '', oops: false, preview: null, focus: null, bare: false, dims: false, notes: {},
  set: p => set(p),
  open: d => { const doc = ensure(square(d)); seen.set(d.id, d.updated); set({ doc, level: 0, past: [], future: [], sel: null, preview: null, focus: null, tool: 'select', saved: true, notes: {}, stage: null, view: doc.levels[0].walls.length ? '3d' : 'plan', panel: doc.levels[0].walls.length ? 'do' : 'plan' }) },
  close: () => set({ doc: null, sel: null }),
  begin: () => { const { doc, past } = get(); if (joined) { set({ toast: '' }); return } if (doc) set({ toast: '', past: [...past.slice(-79), doc], future: [] }) },
  edit: (f, o = {}) => { const { doc, level } = get(); if (!doc) return; if (!o.live) get().begin(); let next = produce(doc, d => { const was = doc.levels[level].items; f(d.levels[level], d); d.updated = Date.now(); /* This floor itself was removed. */ if (d.levels[level]?.id !== doc.levels[level].id) return; if (d.levels[level].items.length === was.length) carry(was, d.levels[level].items); if (!o.live && d.levels[level].walls !== doc.levels[level].walls) { tidied(d.levels[level]) } if (o.sync) syncRooms(d.levels[level]) }); const l = next.levels[level]; if (l?.id === doc.levels[level].id && l.faces?.length && (l.walls !== doc.levels[level].walls || l.rooms !== doc.levels[level].rooms)) next = produce(next, d => followFaces(d.levels[level])); set({ doc: next, saved: false, level: Math.min(level, next.levels.length - 1) }) },
  undo: () => { const { past, doc, future, level } = get(); if (past.length && doc) { const p = past[past.length - 1]; set({ toast: '', doc: p, past: past.slice(0, -1), future: [doc, ...future], sel: still(p, Math.min(level, p.levels.length - 1), get().sel), saved: false, level: Math.min(level, p.levels.length - 1) }) } },
  redo: () => { const { past, doc, future, level } = get(); if (future.length && doc) set({ toast: '', doc: future[0], past: [...past, doc], future: future.slice(1), sel: still(future[0], Math.min(level, future[0].levels.length - 1), get().sel), saved: false, level: Math.min(level, future[0].levels.length - 1) }) },
  say: (t, undo = false) => { set({ toast: t, oops: undo }); clearTimeout(hush); hush = window.setTimeout(() => set({ toast: '' }), undo ? 8000 : 5200) },
  /** Puts something in a wall, always fitted into free space. Clicking an existing opening swaps it instead. */
  put: (kind, wall, at) => {
    const { doc, level, say, edit } = get(); if (!doc) return; const L = doc.levels[level], w = L.walls.find(w => w.id === wall); if (!w) return
    if (w.fixed) { say('That wall holds up the building, so it cannot be cut. Choose a thinner wall inside the flat.'); return }
    // Drawing the floor plan may put doors and windows anywhere. Designing may not touch the outside of the building.
    const rimmed = (t: number) => get().panel !== 'plan' && isOuter(L, analyse(L), wall, t); if (rimmed(at)) { say(OUTSIDE); return }
    const on = L.openings.find(o => o.wall === wall && Math.abs(o.at - at) < o.w / 2)
    if (on) { if (on.kind === kind) { set({ sel: { type: 'opening', id: on.id }, tool: 'select', preview: null }); return } edit(l => { const o = l.openings.find(o => o.id === on.id)!; shape(l, o, kind); widen(l, o, Math.max(o.w, OPENING[kind].w)); join(l, o.id) }); set({ sel: { type: 'opening', id: on.id }, tool: 'select', preview: null }); say(`Changed to ${ADDED[kind].toLowerCase()}.`, true); return }
    const f = fit(L, wall, at, kind); if (!f) { say(`There is not enough free wall here for ${kind === 'sliding' ? 'sliding doors' : kind === 'gap' ? 'an open doorway' : 'a ' + ADDED[kind].toLowerCase()}. Try another part of the wall.`); return }
    if (rimmed(f.at)) { say(OUTSIDE); return }
    const id = uid(); edit(l => { const o = { id, wall, ...f, kind, h: 0, sill: 0 }; shape(l, o, kind); l.openings.push(o); join(l, id) }); set({ sel: { type: 'opening', id }, tool: 'select', preview: null }); say(`${ADDED[kind]} added.`, true)
  },
  tidy: () => { get().edit(l => { untangle(l); joinAll(l); straighten(l) }); set({ sel: null }); get().say('Fixed.', true) },
  /** One room becomes two areas, with no wall between them. */
  divide: id => {
    const { doc, level, say, edit } = get(); if (!doc) return; const L = doc.levels[level], old = analyse(L).faces.find(f => f.room?.id === id), was = old?.room; if (!old || !was) return
    const T = JSON.parse(JSON.stringify(L)) as Level, line = split(T, old); if (!line) { say('This room is too small to split into two areas.'); return }
    edit(l => { l.walls = T.walls; const g = analyse({ walls: T.walls, rooms: [] }), two = g.faces.filter(f => inside(f.label, old.poly)), living = was.type === 'living' || was.type === 'dining'
      const score = (f: (typeof two)[number]) => L.items.reduce((s, i) => s + (inside(i, f.poly) ? /sofa|^tv|coffee/.test(i.kind) ? 3 : /table$|tableR|tableS|^chair/.test(i.kind) ? -2 : 0 : 0), 0) + L.openings.filter(o => { const w = L.walls.find(w => w.id === o.wall); if (o.kind !== 'window' || !w) return false; const n = dist(w.a, w.b), p = { x: w.a.x + ((w.b.x - w.a.x) * o.at) / n, y: w.a.y + ((w.b.y - w.a.y) * o.at) / n }; return f.poly.some((a, i) => project(p, a, f.poly[(i + 1) % f.poly.length]).d < 3) }).length
      two.sort((a, b) => living ? score(b) - score(a) : b.area - a.area); const { x: _x, y: _y, ...rest } = was
      const add = two.map((f, i) => ({ ...rest, id: i ? uid() : was.id, x: f.label.x, y: f.label.y, ...(living ? i ? { name: 'Dining', type: 'dining' as const } : { name: 'Living', type: 'living' as const } : i ? { name: was.name + ', second area' } : {}) })); l.rooms = l.rooms.filter(r => r.id !== id).concat(add) }, { sync: true })
    set({ sel: { type: 'wall', id: line }, focus: null, preview: null }); say(was.type === 'living' ? 'Split into Living and Dining. No wall was added.' : 'Split into two areas. No wall was added.', true)
  },
  unite: id => {
    const { doc, level, edit, say, set: put } = get(); if (!doc) return; const g = analyse(doc.levels[level]), w = doc.levels[level].walls.find(w => w.id === id); if (!w) return
    const m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, n = dist(w.a, w.b) || 1, u = { x: (-(w.b.y - w.a.y) / n) * 6, y: ((w.b.x - w.a.x) / n) * 6 }, R = [1, -1].map(k => faceAt(g, { x: m.x + u.x * k, y: m.y + u.y * k })?.room).filter(r => !!r), keep = R.find(r => r!.type === 'living') ?? R.find(r => !r!.name.endsWith(', second area')) ?? R[0], gone = R.find(r => r !== keep)
    edit(l => { merge(l, id); if (keep && gone) { l.rooms = l.rooms.filter(r => r.id !== gone.id); if (keep.name === 'Living' && gone.name === 'Dining') l.rooms.find(r => r.id === keep.id)!.name = 'Living and dining' } }, { sync: true }); put({ sel: null, focus: null }); say('One room again.', true)
  },
  /** Custom carpentry over a door or opening, floor to ceiling, fitted between whatever is on either side. */
  boxUp: id => {
    const { doc, level, edit, say } = get(); if (!doc) return; const L = doc.levels[level], o = L.openings.find(o => o.id === id), w = o && L.walls.find(w => w.id === o.wall); if (!o || !w) return
    const g = analyse(L), n = dist(w.a, w.b) || 1, u = { x: (w.b.x - w.a.x) / n, y: (w.b.y - w.a.y) / n }, p = { x: w.a.x + u.x * o.at, y: w.a.y + u.y * o.at }, had = L.items.find(i => i.kind === 'boxup' && dist(i, p) < w.t / 2 + i.d / 2 + 12); if (had) { set({ sel: { type: 'item', id: had.id } }); return }
    const S = [1, -1].map(k => { const v = { x: -u.y * k, y: u.x * k }; return { v, f: faceAt(g, { x: p.x + v.x * (w.t / 2 + 8), y: p.y + v.y * (w.t / 2 + 8) }) } }).filter(q => q.f).sort((a, b) => b.f!.area - a.f!.area)[0]; if (!S) { say('There is no room in front of this to build in.'); return }
    const real = g.edges.filter(e => !e.wall.open && e.wall.id !== w.id), hits = (r: Rect) => corners(r, -1).some(c => !inside(c, S.f!.poly)) || real.some(e => overlap(r, { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2, w: dist(e.a, e.b), d: e.wall.t, rot: (Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x) * 180) / Math.PI }))
    const rot = (Math.round((Math.atan2(-S.v.x, S.v.y) * 180) / Math.PI) + 360) % 360, at = (a: number, b: number, d: number): Rect => { const m = (b - a) / 2; return { x: p.x + u.x * m + S.v.x * (w.t / 2 + d / 2 + .3), y: p.y + u.y * m + S.v.y * (w.t / 2 + d / 2 + .3), w: a + b, d, rot } }
    // As deep as useful storage if there is space, otherwise a slim panel. Each side reaches past the frame as far as it can.
    let best: Rect | null = null; for (const d of [40, 25, 10]) { const h = o.w / 2; if (hits(at(h, h, d))) continue; let a = h, b = h; for (let k = 0; k < 10; k++) { if (!hits(at(a + 2, b, d))) a += 2; if (!hits(at(a, b + 2, d))) b += 2 } best = at(a, b, d); break }
    if (!best) { say('There is not enough space in front of this to build in.'); return }
    const it: Item = { id: uid(), kind: 'boxup', ...best, h: L.height, elev: 0, front: o.kind === 'door' ? 'doors' : 'panel' }, room = L.items.filter(i => !i.lock && !DEF[i.kind].flat && DEF[i.kind].lamp !== 1 && overlap(i, best!)).map(i => i.id)
    edit(l => { if (o.kind === 'door') l.openings.find(q => q.id === id)!.shut = true; l.items = l.items.filter(i => !room.includes(i.id)); l.items.push(it) }); set({ sel: { type: 'item', id: it.id }, preview: null }); say(room.length ? 'Boxed up. Furniture standing there was taken away.' : 'Boxed up.', true)
  },
  /** Lays a different floor on part of a room. */
  patch: id => {
    const { doc, level, edit } = get(); if (!doc) return; const g = analyse(doc.levels[level]), f = g.faces.find(f => f.room?.id === id); if (!f) return
    const e = extent(f.poly), wood = ['vinyl', 'wood', 'herringbone'].includes(roomFloor(doc, f.room).kind), side = (n: number) => Math.max(80, Math.min(240, Math.round((n * .5) / 10) * 10)), it: Item = { id: uid(), kind: 'patch', x: f.label.x, y: f.label.y, rot: 0, w: side(e.x1 - e.x0), d: side(e.y1 - e.y0), h: .6, elev: 0, floor: wood ? 'polished' : 'vinyl', color: wood ? '#f0eeea' : '#d2b48e' }
    edit(l => { l.items.push(it) }); set({ sel: { type: 'item', id: it.id }, tool: 'select' })
  },
  addItem: (kind, p, like) => {
    const { doc, level, sel } = get(); if (!doc) return false; const L = doc.levels[level], g = analyse(L), d = DEF[kind]
    const only = g.faces.find(f => f.room && f.room.id === get().focus), f = only ? only : sel?.type === 'room' ? g.faces.find(f => f.room?.id === sel.id) : sel?.type === 'item' ? faceAt(g, L.items.find(i => i.id === sel.id) ?? { x: 0, y: 0 }) : [...g.faces].sort((a, b) => b.area - a.area)[0]
    const q = p ?? f?.label ?? { x: 300, y: 300 }, it: Item = { id: uid(), kind, x: q.x, y: q.y, rot: 0, w: d.w, d: d.d, h: Math.min(d.h, L.height - (d.lamp === 1 ? 0 : d.elev ?? 0)), elev: d.lamp === 1 ? L.height - d.h : d.elev ?? 0 }
    if (like) { Object.assign(it, like); if (!like.want) it.h = Math.min(it.h, L.height - (d.lamp === 1 ? 0 : it.elev)); if (d.lamp === 1) it.elev = L.height - it.h }
    if (kind === 'boxup') { it.front ??= 'doors'; it.w = like?.w ?? 160; const v = p ? stick(L, g, it, p) : openWall(L, g, q, it.w, it.d); if (v) Object.assign(it, v) }
    // Nobody pointed at a place, so it goes where there is room: the room being looked at, or else one meant for it.
    let clear = true
    if (!p && kind !== 'boxup' && !d.flat && d.lamp !== 1) {
      const use = ({ Living: 'living', Dining: 'living', Bedroom: 'bedroom', Kitchen: 'kitchen', Bathroom: 'bath' } as Record<string, string>)[d.cat], picked = only ?? (sel?.type === 'room' || sel?.type === 'item' ? f : undefined), F = picked ? [picked] : [...g.faces].filter(f => f.room).sort((a, b) => +(b.room!.type === use) - +(a.room!.type === use) || b.area - a.area)
      let spot = null; for (const f of F) if ((spot = clearSpot(L, f, it))) break; clear = !!spot; if (spot) { it.x = spot.x; it.y = spot.y; it.rot = spot.rot }
    }
    get().edit(l => { l.items.push(it) }); set({ sel: { type: 'item', id: it.id }, tool: 'select' }); return clear
  },
  boxOn: (run, x, like) => {
    const { doc, level, edit, say } = get(); if (!doc) return false; const L = doc.levels[level], it: Item = { id: uid(), kind: 'boxup', d: 40, h: L.height, elev: 0, ...(like ?? { front: 'doors' }), ...onWall(L, analyse(L), run, x, like?.w ?? 200, like?.d ?? 40) }, w = it.w
    if (like && w < 40) { say('That bit of wall is too narrow. Click a longer one.'); return false }
    // Loose furniture standing where the carpentry goes makes way for it.
    const gone = like ? L.items.filter(i => !i.lock && (!['boxup', 'made', 'builtin'].includes(i.kind) || Math.abs((((i.rot - it.rot) % 360) + 540) % 360 - 180) < 5) && !DEF[i.kind].flat && DEF[i.kind].lamp !== 1 && i.elev < it.elev + it.h && i.elev + i.h > it.elev && i.kind !== 'curtain' && i.kind !== 'blind' && overlap(i, it, -2)) : []
    // One wrong press should never take a kitchen or a toilet away.
    const fix = gone.find(i => FIXTURES.has(i.kind)); if (fix) { say(`Your ${nameOf(fix).toLowerCase()} is here. Click another wall, or take that away first.`); return false }
    edit(l => { l.items = l.items.filter(i => !gone.some(g => g.id === i.id)); l.items.push(it) }); set({ sel: { type: 'item', id: it.id }, tool: 'select', preview: null }); say(like && shades(L, it) ? 'Built, but it covers a window. Undo and pick another wall, or drag it along.' : gone.length ? `Built. Taken away to make room: ${[...new Set(gone.map(g => nameOf(g).toLowerCase()))].join(', ')}.` : 'Built on this wall. Now make it yours.', true); return true
  },
  remove: () => {
    const { sel } = get(); if (!sel) return; if (sel.type === 'room') return
    const w = sel.type === 'wall' && get().doc!.levels[get().level].walls.find(w => w.id === sel.id)
    if (w && w.open) { get().unite(w.id); return }
    if (w && w.fixed) { get().say('This wall is structural, so it cannot be removed. If that is wrong, choose “The plan was read wrongly” first.'); return }
    if (get().panel !== 'plan' && (w || sel.type === 'opening')) { const L = get().doc!.levels[get().level], o = sel.type === 'opening' ? L.openings.find(o => o.id === sel.id) : undefined, g = analyse(L); if (w ? isOuter(L, g, w.id, sel.type === 'wall' ? sel.at : undefined) : o && isOuter(L, g, o.wall, o.at)) { get().say(OUTSIDE); return } }
    if (sel.type === 'item' && get().doc!.levels[get().level].items.find(i => i.id === sel.id)?.lock) { get().say('This piece is fixed in place. Untick “Fixed in place” to remove it.'); return }
    get().edit(l => { if (sel.type === 'item') { const it = l.items.find(i => i.id === sel.id), on = it ? new Set(riders(l.items, it).map(i => i.id)) : new Set(); l.items = l.items.filter(i => i.id !== sel.id && !on.has(i.id)) } if (sel.type === 'opening') l.openings = l.openings.filter(i => i.id !== sel.id); if (sel.type === 'wall') sel.at === undefined ? l.walls = l.walls.filter(i => i.id !== sel.id) : hack(l, sel.id, sel.at); if (sel.type === 'underlay') delete l.underlay }, { sync: sel.type === 'wall' })
    set({ sel: null, preview: null }); get().say(sel.type === 'wall' ? 'Wall removed.' : sel.type === 'opening' ? 'Removed. The wall is closed up again.' : 'Removed.', true)
  },
  duplicate: () => { const { sel, doc, level } = get(); if (sel?.type !== 'item') return; const it = doc!.levels[level].items.find(i => i.id === sel.id)!, c = { ...it, lock: undefined, want: undefined, id: uid(), x: it.x + 25, y: it.y + 25 }; if (it.kind === 'boxup' && !it.loose) { const L = doc!.levels[level], a = (it.rot * Math.PI) / 180, g = analyse(L); Object.assign(c, [1, -1].map(k => stick(L, g, { ...c, x: it.x, y: it.y }, { x: it.x + Math.cos(a) * it.w * k, y: it.y + Math.sin(a) * it.w * k })).sort((p, q) => dist(q, it) - dist(p, it))[0]) } get().edit(l => { l.items.push(c) }); set({ sel: { type: 'item', id: c.id } }) },
  furnish: (ids, th, redo) => {
    const { doc, level } = get(); if (!doc) return; const own = redo?.start ?? doc.levels[level], plan = th?.lay?.plan ?? redo?.plan, L = plan ? { ...own, ...(JSON.parse(JSON.stringify(plan)) as Plan) } : own, g = analyse(L), g0 = plan ? analyse(own) : g, notes = { ...get().notes }, add: Item[] = []; const faces = g.faces.filter(f => f.room && ids.includes(f.room.id))
    // Built pieces stay. Only the ones an earlier theme brought along make way for the next theme's.
    const swap = (i: Item) => !!i.auto && faces.some(f => f === faceAt(g, i)), built = (i: Item) => !!i.lock || ((i.kind === 'boxup' || i.kind === 'made') && !swap(i)), base = { ...L, items: L.items.filter(built) }, look = (f: (typeof faces)[number]) => th?.t.pal ?? roomPalette(doc, f.room!), live = faces.find(f => f.room!.type === 'living') ?? faces[0], t0 = th?.t ?? (live && themeOf(look(live))), carp = th ? !!th.built : !!redo && own.items.some(i => (i.kind === 'boxup' || i.kind === 'made') && swap(i)), hid = carp ? cover(base, g, faces, look, t0) : null
    opened.room = th?.lay?.join ?? null; try { for (const f of faces) { const mine = base.items.filter(i => f === faceAt(g, i)); if (hid?.face === f) mine.push(hid.it); const r = arrange({ ...base, items: mine }, f, mine, !!(th?.lay ?? redo)?.turned), t = th?.t ?? themeOf(roomPalette(doc, f.room!)); let made = r.items; const bare = { ...base, items: mine }
      if (carp && (f.room!.type === 'living' || f.room!.type === 'dining')) { made = tvWall(bare, f, made, look(f), t); if (!made.some(i => i.make?.name === 'Shoe cabinet')) { const s = shoes(bare, g, f, made, look(f), t); if (s) made = [...made, s] } }
      made = made.map(i => i.make?.name === 'Shoe cabinet' ? { ...i, ...looks(look(f), t) } : i)
      add.push(...dressed(made, t, L.height)); if (hid?.face === f) add.push(hid.it); notes[f.room!.id] = r.missed } } finally { opened.room = null }
    const kept = plan ? remember(doc.levels[level], th?.lay?.base ?? startOf(redo?.start.first ? redo.start : own), plan) : undefined, lost = L.items.some(i => swap(i) && hides(i)) && !hid ? shelterDoor(L)?.door : undefined
    get().edit((l, d) => { if (redo) l.items = JSON.parse(JSON.stringify(own.items)); if (plan) { l.walls = L.walls; l.openings = L.openings; l.rooms = L.rooms; l.first = kept } if (th) { if (!th.shell) for (const i of l.items) { const f = faceAt(g, i); if (built(i) && (!th.room || f?.room?.id === th.room)) hold(i, roomPalette(doc, f?.room)) } recolour(d, th.was, th.t, th.shell, th.room) } l.items = l.items.filter(i => built(i) || i.kind === 'patch' || !faces.some(f => f === faceAt(g, i)) && !ids.includes(faceAt(g0, i)?.room?.id ?? '')).concat(add); for (const o of l.openings) { if (o.id === hid?.door) o.shut = true; if (o.id === lost) delete o.shut }; if (th || l.faces?.some(themed)) finish(l, g, faces.map(f => f.room!.id), th ? th.shell ? th.t : undefined : t0) }); set({ notes, sel: null })
    const m = faces.flatMap(f => notes[f.room!.id].map(k => `${k} (${f.room!.name})`)); get().say(m.length ? `Furnished. Did not fit: ${m.join(', ')}.` : faces.length > 1 ? 'Rooms furnished.' : 'Room furnished.')
  },
}))
/** Whether a piece stands in front of a window. */
const shades = (L: Level, it: Item) => L.openings.some(o => { const w = o.kind === 'window' && L.walls.find(w => w.id === o.wall); if (!w || it.elev + it.h <= o.sill + 10 || it.elev >= o.sill + o.h) return false; const l = dist(w.a, w.b) || 1, r = it.rot * Math.PI / 180, x = w.a.x + (w.b.x - w.a.x) * o.at / l - it.x, y = w.a.y + (w.b.y - w.a.y) * o.at / l - it.y; return Math.abs(x * Math.cos(r) + y * Math.sin(r)) < (it.w + o.w) / 2 - 10 && Math.abs(y * Math.cos(r) - x * Math.sin(r)) < it.d / 2 + w.t + 10 })
const FIXTURES = new Set(['fridge', 'sink', 'hob', 'toilet', 'vanity', 'vanityS', 'shower', 'bath', 'bathS', 'washer'])
const OUTSIDE = 'That is an outside wall of the building, so it stays. Walls between your rooms can be changed.'
export const newDoc = (name: string): Doc => ({ v: 1, id: uid(), name, updated: Date.now(), style: STYLES[0], myStyles: [], levels: [emptyLevel('Level 1')] })

let joined = false
/** Makes a change that belongs to the one before it, such as the next colour while dragging in a colour picker, so Undo takes them back together. `h` remembers the run and is emptied when it ends. */
export function oneStep(h: { past: Doc[] | null }, f: () => void) { joined = !!h.past && useStore.getState().past === h.past; try { f() } finally { joined = false } h.past = useStore.getState().past }

// ---------- storage: everything stays in this browser
const db = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('myflat101', 1); r.onupgradeneeded = () => r.result.createObjectStore('docs', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
const run = async <T>(m: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => { const d = await db(); try { return await new Promise<T>((ok, no) => { const t = d.transaction('docs', m), r = f(t.objectStore('docs')); t.oncomplete = () => ok(r.result); t.onabort = t.onerror = () => no(t.error ?? r.error) }) } finally { d.close() } }
/** A stored home that cannot be opened. It is still shown, so its file can be saved. */
export type Broken = { id: string; name: string; raw: string }
/** Every stored home, as it is after any saving that is still going on. */
export const readAll = async () => {
  await line; await caughtUp().catch(console.error); const docs: Doc[] = [], bad: Broken[] = []
  for (const d of await run<Doc[]>('readonly', s => s.getAll())) { const raw = d as unknown as { id: string; name?: unknown }; try { docs.push(ensure(mend(structuredClone(d)))) } catch (e) { console.error(e); bad.push({ id: raw.id, name: typeof raw.name === 'string' && raw.name ? raw.name : 'Home without a name', raw: JSON.stringify(d) }) } }
  return { docs: docs.sort((a, b) => b.updated - a.updated), bad }
}
export const listDocs = () => readAll().then(r => r.docs)
/** When this tab last read or wrote each home, to notice another tab changing it. */
const seen = new Map<string, number>(); let line: Promise<unknown> = Promise.resolve()
const queue = <T>(f: () => Promise<T>) => { const p = line.then(f, f); line = p.catch(() => {}); return p }
const write = async (d: Doc) => { await run('readwrite', s => s.put(d)).catch(e => { if ((e as Error).name !== 'DataCloneError') throw e; return run('readwrite', s => s.put(JSON.parse(JSON.stringify(d)))) }); seen.set(d.id, d.updated) }
export const saveDoc = (d: Doc) => queue(() => write(d))
/** Saves the open home. If another tab changed the same one, this version becomes a copy, so neither is lost. */
const keep = (d: Doc) => queue(async () => {
  const was = await run<Doc | undefined>('readonly', s => s.get(d.id)), mine = seen.get(d.id); if (!was || mine === undefined || was.updated === mine) return write(d)
  const id = uid(), as = (q: Doc): Doc => q.id === d.id ? { ...q, id, name: q.name + ' (copy)' } : q; await write(as(d)); useStore.setState(s => ({ doc: s.doc && as(s.doc), past: s.past.map(as), future: s.future.map(as), saved: s.doc === d }))
  useStore.getState().say('This home was also changed in another tab. Yours is now kept as a copy.')
})
const FULL = 'This browser could not save. Use Share, then Project file, to keep your work.'
export { FULL, keep }
export const deleteDoc = async (id: string) => { await queue(() => run('readwrite', s => s.delete(id))); if (late()?.doc.id === id) unlate(); await dropTour(id).catch(console.error) }
let timer = 0
useStore.subscribe((s, p) => { if (s.doc && s.doc !== p.doc && !s.saved) { clearTimeout(timer); timer = window.setTimeout(() => { const d = useStore.getState().doc; if (d) keep(d).then(() => { if (useStore.getState().doc === d) useStore.setState({ saved: true }) }).catch(() => s.say(FULL)) }, 500) } })
/** Save now, for the Save button and ⌘S. Changes are also kept by themselves half a second after they are made. */
export async function saveNow() { const { doc, say } = useStore.getState(); if (!doc) return; clearTimeout(timer); try { await keep(doc); if (useStore.getState().doc === doc) useStore.setState({ saved: true }); say('Saved in this browser. To keep a copy, use Share.') } catch { say(FULL) } }
// A page that is closing may not get to finish saving. So the newest changes, without the pictures, are also put where that is instant, and picked up next time.
const LATE = 'myflat101-late', bare = (d: Doc): Doc => ({ ...d, levels: d.levels.map(l => l.underlay ? { ...l, underlay: { ...l.underlay, src: '' } } : l), patterns: d.patterns?.map(p => ({ ...p, src: '' })) })
type Late = { doc: Doc; /** The stored version it was made from. */ from?: number }
function late(): Late | null { try { return JSON.parse(localStorage.getItem(LATE) ?? 'null') } catch { return null } }
function unlate() { try { localStorage.removeItem(LATE) } catch { /* private window */ } }
async function caughtUp() {
  const q = late(); if (!q) return; const was = await run<Doc | undefined>('readonly', s => s.get(q.doc.id)); unlate()
  // Only when nothing else was saved since, and every picture is still there to put back.
  if (!was || was.updated !== q.from || q.doc.updated <= was.updated) return; let whole = true
  for (const l of q.doc.levels) if (l.underlay) { const p = was.levels.find(o => o.id === l.id)?.underlay?.src; if (p) l.underlay.src = p; else whole = false }
  for (const p of q.doc.patterns ?? []) { const o = was.patterns?.find(o => o.id === p.id)?.src; if (o) p.src = o; else whole = false }
  if (whole) await write(q.doc)
}
addEventListener('pagehide', () => { const { doc, saved } = useStore.getState(); if (!doc || saved) return; try { localStorage.setItem(LATE, JSON.stringify({ doc: bare(doc), from: seen.get(doc.id) } satisfies Late)) } catch { /* full, or a private window */ } keep(doc).catch(() => {}) })
export function readDoc(t: string): Doc { const d = JSON.parse(t); if (d?.v !== 1 || !Array.isArray(d.levels) || !d.levels.length || !d.style) throw new Error('Not a Myflat101 project file'); return unpackDoc(mend(d)) }
/** Repairs what a damaged or hand-edited file can get wrong, so one bad number cannot break the page. */
function mend(d: Doc): Doc {
  const num = (v: unknown, or: number, lo = -1e5, hi = 1e5) => typeof v === 'number' && isFinite(v) ? clamp(v, lo, hi) : or, ok = (...v: unknown[]) => v.every(n => typeof n === 'number' && isFinite(n) && Math.abs(n) < 1e5), list = <T,>(v: T[] | undefined) => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object')
  // Pictures must be in the file itself. One from the internet would tell its owner that this home was opened.
  const inside = (v: unknown) => typeof v === 'string' && (!v || /^data:image\//i.test(v)); if (d.patterns) d.patterns = list(d.patterns).filter(p => typeof p.id === 'string' && inside(p.src))
  if (typeof d.id !== 'string') d.id = uid(); d.name = String(d.name ?? 'My home'); d.updated = num(d.updated, Date.now(), 0, 1e15); d.style = { ...STYLES[0], ...d.style }; d.myStyles = list(d.myStyles); const wants = cleanWants(d.wants); if (wants) d.wants = wants; else delete d.wants; d.levels = list(d.levels); if (!d.levels.length) throw new Error('No levels')
  d.levels.forEach((l, i) => {
    l.id ??= uid(); l.name = String(l.name ?? 'Level ' + (i + 1)); l.height = num(l.height, 260, 150, 1000)
    l.walls = list(l.walls).filter(w => w.id && w.a && w.b && ok(w.a.x, w.a.y, w.b.x, w.b.y) && dist(w.a, w.b) > .5); for (const w of l.walls) if (!ok(w.t)) w.t = 10
    const W = new Set(l.walls.map(w => w.id)); l.openings = list(l.openings).filter(o => o.id && W.has(o.wall) && ok(o.at, o.w) && o.w > 0); for (const o of l.openings) { o.h = num(o.h, 212, 1); o.sill = num(o.sill, 0, 0) }
    l.rooms = list(l.rooms).filter(r => r.id && ok(r.x, r.y)); l.items = list(l.items).filter(t => t.id && typeof t.kind === 'string' && ok(t.x, t.y))
    for (const t of l.items) { const D = DEF[t.kind]; t.w = num(t.w, D?.w ?? 60, .1, 3000) || 60; t.d = num(t.d, D?.d ?? 60, .1, 3000); t.h = num(t.h, D?.h ?? 60, .1, 1000); t.rot = num(t.rot, 0); t.elev = num(t.elev, 0, 0, 1000); if (t.title !== undefined) { if (typeof t.title === 'string' && t.title) t.title = t.title.slice(0, 60); else delete t.title } if (t.want !== undefined && typeof t.want !== 'string') delete t.want }
    if (l.underlay && !(inside(l.underlay.src) && ok(l.underlay.x, l.underlay.y, l.underlay.w, l.underlay.h) && l.underlay.w > 0 && l.underlay.h > 0)) delete l.underlay; if (l.underlay && l.walls.length) { const U = l.underlay as Record<string, unknown>; U.visible = false; delete U.clean; delete U.wiped; delete U.marks } if (l.faces) l.faces = list(l.faces)
  }); return d
}

if (import.meta.env?.DEV) Object.assign(window, { S: useStore, readDoc })
