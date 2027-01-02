// A few ways to live in the same home. Each one is worked out from the walls that are there: nothing structural is ever touched.
import { furnishRoom, joined } from './furnish'
import { slideTo } from './recipes'
import { analyse, clamp, dist, extent, faceAt, inside, OPENING, overlap, project, syncRooms, uid, type Edge, type Face, type Graph, type Item, type Level, type Pt, type Wall } from './model'
import { call } from './rooms'
import { hack, isOuter, runs } from './walls'

export type Plan = Pick<Level, 'walls' | 'openings' | 'rooms'>
export type Layout = { id: string; name: string; note: string; /** Walls put up. */ up: Pt[][]; /** Walls taken down. */ down: Pt[][]; /** Sofas and beds against other walls. */ turned: boolean; plan: Plan; items: Item[]; /** The room that was opened up, when the dining table has to go there. */ join?: Pt[] }

export const walkIn = (r?: { name: string }) => !!r && /walk-in/i.test(r.name)
export const usable = (f: Face) => !!f.room && (f.room.type !== 'other' || walkIn(f.room))
const copy = (L: Level): Level => { const { underlay: _, ...rest } = L; return JSON.parse(JSON.stringify(rest)) }
const kept = (i: Item) => !!i.lock || ((i.kind === 'boxup' || i.kind === 'made') && !i.auto)
const planOf = ({ walls, openings, rooms }: Plan): Plan => JSON.parse(JSON.stringify({ walls, openings, rooms }))
/** Are these the same walls and doors, give or take a little tidying? */
export function samePlan(a: Plan, b: Plan) {
  const W = (p: Plan) => p.walls.filter(w => !w.open && dist(w.a, w.b) > 5), A = W(a), B = W(b), near = (p: Pt, q: Pt) => dist(p, q) < 4
  return A.length === B.length && a.openings.length === b.openings.length && A.every(w => { const v = B.find(v => v.id === w.id); return !!v && (near(v.a, w.a) && near(v.b, w.b) || near(v.a, w.b) && near(v.b, w.a)) }) && a.openings.every(o => b.openings.some(q => q.id === o.id && q.wall === o.wall && q.kind === o.kind && Math.abs(q.at - o.at) < 4 && Math.abs(q.w - o.w) < 4))
}
/** The home on the given walls, with the colours and the names its rooms have now. */
export const onWalls = (L: Level, p: Plan): Level => { const q = planOf(p); return { ...L, ...q, rooms: q.rooms.map(r => { const c = L.rooms.find(c => c.id === r.id), n = L.first?.now.rooms.find(c => c.id === r.id); return c ? { ...c, x: r.x, y: r.y, type: r.type, want: r.want, name: n && n.name !== c.name ? c.name : r.name } : r }) } }
/** Where ideas for a layout start: the walls the last layout was made from, unless somebody changed walls since. */
export const startOf = (L: Level): Level => L.first && samePlan(L.first.now, L) ? onWalls(L, L.first.base) : { ...L }
/** Remembers the walls a layout started from. */
export const remember = (L: Level, base: Plan, now: Plan) => ({ own: L.first?.own ?? planOf(base), base: planOf(base), now: planOf(now) })
/** Furnishes a room, or, when `turned`, finds the best way that is clearly different from the usual one. */
export function arrange(L: Level, f: Face, mine: Item[], turn: boolean) {
  const type = f.room?.type ?? '', turned = turn && ['living', 'dining', 'bedroom'].includes(type)
  // Another theme on the same walls puts everything in the same places, so that is worked out only once.
  const key = JSON.stringify([type === 'living' || type === 'dining' ? joined.room : null, f.room?.id, turned, L.height, L.walls, L.openings, L.rooms.map(({ style: _s, wall: _w, floor: _f, floorKind: _k, ...r }) => r), mine.map(i => [i.kind, i.x, i.y, i.w, i.d, i.h, i.elev, i.rot])]), had = known.get(key)
  const r = had ?? work(L, f, mine, turned); known.delete(key); known.set(key, r); if (known.size > 400) known.delete(known.keys().next().value!)
  return { items: r.items.map(i => ({ ...structuredClone(i), id: uid() })), missed: [...r.missed], cost: r.cost }
}
type Room = { items: Item[]; missed: string[]; cost: number }
const known = new Map<string, Room>()
/** Rooms worked out in the background are handed to the page, so choosing a layout does not work them out a second time. */
export const learnt = (seen: Set<string>) => { const n = [...known].filter(([k]) => !seen.has(k)); for (const [k] of n) seen.add(k); return n }
export const learn = (n: [string, Room][]) => { for (const [k, r] of n) known.set(k, r) }
function work(L: Level, f: Face, mine: Item[], turned: boolean) { const a = furnishRoom(L, f, mine); if (!turned || !f.room || !['living', 'dining', 'bedroom'].includes(f.room.type)) return a; const b = furnishRoom(L, f, mine, a.items); /* A bed that can only turn by breaking the rules stays where it was. */ return b.missed.length > a.missed.length || f.room.type === 'bedroom' && b.cost > a.cost + 130 ? a : b }
function fill(L: Level, turned = false) { const g = analyse(L), own = L.items.filter(kept), items = [...own], missed: string[] = []; for (const f of g.faces) if (usable(f)) { const r = arrange({ ...L, items: own }, f, own.filter(i => faceAt(g, i) === f), turned); items.push(...r.items); missed.push(...r.missed) } return { items, missed } }

const spot = (L: Level, o: Level['openings'][number]) => { const w = L.walls.find(w => w.id === o.wall)!, n = dist(w.a, w.b) || 1; return { x: w.a.x + (w.b.x - w.a.x) * o.at / n, y: w.a.y + (w.b.y - w.a.y) * o.at / n } }
const onEdge = (p: Pt, f: Face) => f.poly.some((a, i) => project(p, a, f.poly[(i + 1) % f.poly.length]).d < 4)
type Cut = { a: Pt; b: Pt; small: Face; rest: Face; L: Level }
/** Every straight wall that could divide a room, with the area each side would get. */
function cuts(L: Level, face: Face, size: [number, number], least: number, narrow: number): Cut[] {
  const P = face.poly, e = extent(P), out: Cut[] = [], own = L.items.filter(kept), doors = L.openings.filter(o => o.kind !== 'window').map(o => ({ ...spot(L, o), w: o.w })).filter(p => onEdge(p, face)), all = L.openings.map(o => ({ ...spot(L, o), w: o.w })).filter(p => onEdge(p, face))
  for (const up of [true, false]) for (let c = (up ? e.x0 : e.y0) + 100; c < (up ? e.x1 : e.y1) - 90; c += 10) {
    const hit: number[] = []; P.forEach((a, i) => { const b = P[(i + 1) % P.length], [p, q, r, s] = up ? [a.x, a.y, b.x, b.y] : [a.y, a.x, b.y, b.x]; if ((p < c) !== (r < c)) hit.push(q + (s - q) * (c - p) / (r - p)) }); hit.sort((a, b) => a - b)
    for (let i = 0; i + 1 < hit.length; i += 2) { const len = hit[i + 1] - hit[i]; if (len < 130 || len > 480) continue
      const a = up ? { x: c, y: hit[i] } : { x: hit[i], y: c }, b = up ? { x: c, y: hit[i + 1] } : { x: hit[i + 1], y: c }, mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      // Clear of windows and doors, of the room to walk through a door, and of anything built.
      if (all.some(o => project(o, a, b).d < o.w / 2 + 8 && [a, b].some(q => dist(q, o) < o.w / 2 + 14)) || doors.some(o => project(o, a, b).d < 85) || own.some(i => overlap({ ...mid, w: up ? 14 : len, d: up ? len : 14, rot: 0 }, i))) continue
      const w: Wall = { id: uid(), a, b, t: 10, added: true }, T = { ...L, walls: [...L.walls, w] }, F = analyse({ walls: T.walls, rooms: [] }).faces.filter(f => inside(f.label, P)); if (F.length !== 2) continue
      const [small, rest] = F[0].area < F[1].area ? F : [F[1], F[0]], z = extent(small.poly); if (small.area < size[0] * 1e4 || small.area > size[1] * 1e4 || rest.area < least * 1e4 || Math.min(z.x1 - z.x0, z.y1 - z.y0) < narrow || small.area < .85 * (z.x1 - z.x0) * (z.y1 - z.y0)) continue
      // What is left must not become a passage nobody can use.
      const n = up ? { x: 1, y: 0 } : { x: 0, y: 1 }, side = inside({ x: mid.x + n.x * 20, y: mid.y + n.y * 20 }, rest.poly) ? 1 : -1; let tight = false
      for (let t = 15; t < len - 10; t += 15) { const p = up ? { x: c, y: hit[i] + t } : { x: hit[i] + t, y: c }; for (let d = 15; d < 115; d += 10) if (!inside({ x: p.x + n.x * side * d, y: p.y + n.y * side * d }, rest.poly)) tight = true } if (tight) continue
      out.push({ a, b, small, rest, L: T }) } }
  return out
}
const adds = (c: Cut) => c.L.walls[c.L.walls.length - 1]
/** Builds the wall for good, with a way through, and names the new room. */
function build(L: Level, c: Cut, was: string, kind: 'gap' | 'door' | 'sliding', w: number, name: string, type: 'study' | 'other', at: number): Level {
  const T = copy(L), wall = adds(c); T.walls.push({ ...wall }); T.openings.push({ id: uid(), wall: wall.id, kind, at, w, h: Math.min(OPENING[kind].h, T.height - 5), sill: 0 })
  const r = T.rooms.find(r => r.id === was)!; T.rooms = T.rooms.filter(q => q !== r); syncRooms(T); const g = analyse(T), S = g.faces.find(f => inside(c.small.label, f.poly))!, B = g.faces.find(f => inside(c.rest.label, f.poly))!
  T.rooms = T.rooms.map(q => q.id === B.room!.id ? { ...r, x: q.x, y: q.y } : q.id === S.room!.id ? { ...q, name: 'Room', type } : q); if (type === 'study') call(T, S.room!.id, 'study'); else T.rooms.find(q => q.id === S.room!.id)!.name = name
  return T
}
const holes = (L: Level, f: Face, window: boolean) => L.openings.filter(o => (o.kind === 'window') === window && onEdge(spot(L, o), f))
/** Lets the page breathe between two tries. */
const pause = () => new Promise(r => setTimeout(r, 0))
/** Nothing that people need every day got lost: a sofa and a place to eat. */
const lives = (r: { items: Item[] }) => r.items.some(i => i.kind.startsWith('sofa')) && r.items.some(i => i.kind.startsWith('table') && i.kind !== 'tablelamp')
const best = <T,>(list: T[], score: (t: T) => number) => list.map(t => ({ t, s: score(t) })).filter(q => q.s > -1e6).sort((a, b) => b.s - a.s).map(q => q.t)

/** A quiet room taken out of the living room, behind glass sliding doors. */
async function study(L: Level, g: Graph, only?: string) {
  for (const f of g.faces.filter(f => f.room && (!only || f.room.id === only) && (f.room.type === 'living' || f.room.type === 'dining') && f.area > 2.2e5).sort((a, b) => b.area - a.area)) {
    const lines = L.walls.filter(w => w.open), C = cuts(L, f, [4.4, 9], 13, 190).filter(c => !holes(L, c.small, false).length && !lines.some(w => onEdge({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, c.small)))
    for (const c of best(C, c => -Math.abs(c.small.area / 1e4 - 6.5) * 12 + (holes(L, c.small, true).length ? 15 : 0) - (holes(L, c.rest, true).length ? 0 : 30) - dist(c.a, c.b) / 40).slice(0, 10)) {
      const len = dist(c.a, c.b), w = clamp(len - 70, 90, 180), T = build(L, c, f.room!.id, len > 190 ? 'sliding' : 'door', len > 190 ? w : 80, 'Study', 'study', len / 2), r = fill(T); await pause(); if (!lives(r) || !r.items.some(i => i.kind === 'desk' && inside(i, c.small.poly))) continue
      return { T, r, up: [[c.a, c.b]] } } }
  return null
}
/** Glass sliding doors in a wall: two panels that pass each other, so no free wall is needed beside them. */
const glass = (wall: string, at: number, w: number, H: number) => ({ id: uid(), wall, kind: 'sliding' as const, at, w, h: Math.min(220, H - 5), sill: 0, panels: 2 })
/** How well some rooms can be furnished on these walls; null when a bed or a wardrobe is missing. */
function rate(T: Level, ids: string[]) {
  const g = analyse(T), own = T.items.filter(kept); let cost = 0
  for (const id of ids) { const f = g.faces.find(f => f.room?.id === id); if (!f) return null; const r = arrange({ ...T, items: own }, f, own.filter(i => faceAt(g, i) === f), false); if (r.missed.some(m => m === 'bed' || m === 'wardrobe')) return null
    // A walk-in is only worth it with a proper row of wardrobes, and never at the price of a double bed.
    if (walkIn(f.room) ? r.items.reduce((n, i) => n + (i.kind === 'builtin' ? i.w : 0), 0) < 190 : r.items.some(i => i.kind === 'bedS') && /main|master/i.test(f.room!.name)) return null; cost += r.cost }
  return cost
}
/** Wardrobes in a small room of their own beside the bed, behind glass sliding doors. Every wall that could make it is tried and the best one kept. */
async function dresser(L: Level, g: Graph, only?: string) {
  const B = g.faces.filter(f => f.room?.type === 'bedroom' && (!only || f.room.id === only)).sort((a, b) => +/main|master/i.test(b.room!.name) - +/main|master/i.test(a.room!.name) || b.area - a.area)
  for (const f of B.slice(0, 2)) {
    const C = cuts(L, f, [3, 7.8], 8, 150).filter(c => holes(L, c.rest, true).length > 0); let top = null as { T: Level; c: Cut; cost: number } | null
    for (const c of best(C, c => -Math.abs(c.small.area / 1e4 - 4.8) * 10 - holes(L, c.small, true).length * 25 - dist(c.a, c.b) / 50).slice(0, 6)) { for (const end of [0, 1]) {
      const len = dist(c.a, c.b), w = len >= 190 ? 150 : 90, T = build(L, c, f.room!.id, w > 100 ? 'sliding' : 'gap', w, 'Walk-in wardrobe', 'other', end ? len - w / 2 - 14 : w / 2 + 14), o = T.openings[T.openings.length - 1]; if (o.kind === 'sliding') o.panels = 2
      const small = T.rooms.find(r => r.name === 'Walk-in wardrobe'), cost = small ? rate(T, [f.room!.id, small.id]) : null; if (cost !== null && cost < (top?.cost ?? 1e9)) top = { T, c, cost } } await pause() }
    if (top) return { T: top.T, r: fill(top.T), up: [[top.c.a, top.c.b]], room: f.room!.name } }
  return null
}
/** The bedroom next door becomes a walk-in wardrobe with a desk, reached from the main bedroom through glass sliding doors. */
async function suite(L: Level, g: Graph) {
  const beds = g.faces.filter(f => f.room?.type === 'bedroom').sort((a, b) => +/main|master/i.test(b.room!.name) - +/main|master/i.test(a.room!.name) || b.area - a.area), main = beds[0]; if (beds.length < 3) return null
  let top = null as { T: Level; at: Pt[]; cost: number; room: string } | null
  for (const f of beds.slice(1)) for (const e of g.edges) {
    const n = dist(e.a, e.b); if (e.wall.open || e.wall.fixed || n < 105) continue; const m = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }, v = { x: -(e.b.y - e.a.y) / n * (e.wall.t / 2 + 8), y: (e.b.x - e.a.x) / n * (e.wall.t / 2 + 8) }, S = [1, -1].map(k => faceAt(g, { x: m.x + v.x * k, y: m.y + v.y * k })); if (!S.includes(f) || !S.includes(main)) continue
    for (const w of [160, 120, 90]) { if (n < w + (w > 90 ? 30 : 14)) continue
      const gap = w > 90 ? 15 : 7; for (let at = e.from + w / 2 + gap; at <= e.to - w / 2 - gap + .1; at += Math.max(15, (e.to - e.from - w - gap * 2) / 5)) {
        if (L.openings.some(o => o.wall === e.wall.id && Math.abs(o.at - at) < (o.w + w) / 2 + 8)) continue
        const T = copy(L), r = T.rooms.find(r => r.id === f.room!.id)!, W = T.walls.find(w => w.id === e.wall.id)!; r.type = 'other'; r.name = 'Walk-in wardrobe and study'; delete r.want; T.openings.push(w > 90 ? glass(e.wall.id, at, w, T.height) : { ...glass(e.wall.id, at, w, T.height), panels: 1 })
        // With no clear wall to slide along, it is a door that swings into the walk-in.
        const o1 = T.openings[T.openings.length - 1]; let swings = false; if (w === 90 && !slideTo(T, o1)) { swings = true; const l = dist(W.a, W.b) || 1, q = { x: m.x - (W.b.y - W.a.y) / l * (W.t / 2 + 8), y: m.y + (W.b.x - W.a.x) / l * (W.t / 2 + 8) }; o1.kind = 'door'; delete o1.panels; o1.w = 80; o1.h = Math.min(210, T.height - 5); if (!inside(q, f.poly)) o1.flip = true; if (at > l / 2) o1.hinge = true }
        // The old door stays in the wall, locked. That is cheap and easy to undo.
        for (const o of T.openings) if (o !== o1 && o.kind === 'door') { const q = spot(T, o); if (onEdge(q, f) && !onEdge(q, main)) o.shut = true }
        const l = dist(W.a, W.b), P = (t: number) => ({ x: W.a.x + (W.b.x - W.a.x) * t / l, y: W.a.y + (W.b.y - W.a.y) * t / l }), blocked = T.openings.some(o => { const q = spot(T, o); return o !== o1 && o.kind === 'door' && !o.shut && dist(q, P(at)) < (o.w + w) / 2 + 20 }), base = rate(T, [main.room!.id, r.id]), cost = base === null ? null : base + (blocked ? 90 : 0) + (swings ? 40 : 0); if (cost !== null && cost + (w < 160 ? 15 : 0) < (top?.cost ?? 1e9)) top = { T, at: [P(at - w / 2), P(at + w / 2)], cost: cost + (w < 160 ? 15 : 0), room: f.room!.name } } await pause() } }
  return top && { T: top.T, r: fill(top.T), down: [top.at], room: top.room }
}
/** Takes down what stands between two rooms, as far as it may come down. */
function opened(L: Level, g: Graph, f: Face, to: Face, line: boolean) {
  const E = g.edges.filter(e => !e.wall.open && !e.wall.fixed && dist(e.a, e.b) > 30 && !isOuter(L, g, e.wall.id, (e.from + e.to) / 2)).filter(e => { const m = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }, n = dist(e.a, e.b), u = { x: -(e.b.y - e.a.y) / n * 12, y: (e.b.x - e.a.x) / n * 12 }, S = [1, -1].map(k => faceAt(g, { x: m.x + u.x * k, y: m.y + u.y * k })); return S.includes(f) && S.includes(to) })
  if (!E.length || E.reduce((s, e) => s + dist(e.a, e.b), 0) < 120) return null; const T = copy(L), down: Pt[][] = []
  const at = (e: Edge) => { const m = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }; return T.walls.map(w => ({ w, q: project(m, w.a, w.b) })).filter(o => !o.w.open && o.q.d < 1).map(o => ({ id: o.w.id, at: o.q.t * dist(o.w.a, o.w.b) }))[0] }
  for (const e of E) { const h = at(e); if (!h) continue; hack(T, h.id, h.at); down.push([e.a, e.b]); if (line) { const id = uid(); T.walls.push({ id, a: { ...e.a }, b: { ...e.b }, t: 1, open: id }) } }
  if (!line) T.rooms = T.rooms.filter(r => r.id !== f.room!.id); syncRooms(T); return { T, down }
}
/** The kitchen joins the living room, or a bedroom next to it does. */
function kitchen(L: Level, g: Graph) {
  const k = g.faces.find(f => f.room?.type === 'kitchen'); if (!k) return null
  for (const l of g.faces.filter(f => f.room && (f.room.type === 'living' || f.room.type === 'dining'))) { const o = opened(L, g, k, l, true); if (o && analyse(o.T).faces.length === g.faces.length) { const r = fill(o.T); if (r.items.some(i => i.kind === 'hob') && r.items.some(i => i.kind === 'sink')) return { ...o, r } } }
  return null
}
const total = (o: { down: Pt[][] } | null) => o ? o.down.reduce((s, p) => s + dist(p[0], p[1]), 0) : 0
function larger(L: Level, g: Graph) {
  const beds = g.faces.filter(f => f.room?.type === 'bedroom'), live = g.faces.filter(f => f.room?.type === 'living').sort((a, b) => b.area - a.area)[0]; if (beds.length < 2 || !live) return null
  for (const f of beds.filter(b => !/main|master/i.test(b.room!.name)).map(f => ({ f, o: opened(L, g, f, live, false) })).sort((a, b) => total(b.o) - total(a.o))) { const { f: F, o } = f; if (!o || analyse(o.T).faces.length !== g.faces.length - 1) continue
    let r = fill(o.T), join: Pt[] | undefined; if (!lives(r)) continue
    // The opened room must be lived in: with neither the sofa nor the table in it, the table moves there.
    if (!r.items.some(i => /^(sofa|table[R]?$)/.test(i.kind) && inside(i, F.poly))) { joined.room = F.poly; try { const q = fill(o.T); if (lives(q)) { r = q; join = F.poly } } finally { joined.room = null } }
    return { ...o, r, join, room: F.room!.name } }
  return null
}
/** Puts a wall with glass doors where the kitchen is open to the living room. */
function closed(L: Level, g: Graph) {
  const k = g.faces.find(f => f.room?.type === 'kitchen'); if (!k) return null
  const lived = (f?: Face) => f?.room?.type === 'living' || f?.room?.type === 'dining', between = (a: Pt, b: Pt) => { const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, n = dist(a, b) || 1, S = [1, -1].map(q => faceAt(g, { x: m.x - (b.y - a.y) / n * 14 * q, y: m.y + (b.x - a.x) / n * 14 * q })); return S.includes(k) && S.some(lived) }
  const lines = new Set(g.edges.filter(e => e.wall.open && between(e.a, e.b)).map(e => e.wall.open)), T = copy(L), up: Pt[][] = [], group = T.walls.filter(w => w.open && lines.has(w.open)).sort((a, b) => dist(b.a, b.b) - dist(a.a, a.b))
  if (group.length) { group.forEach((w, i) => { delete w.open; w.t = 10; w.added = true; up.push([{ ...w.a }, { ...w.b }]); const n = dist(w.a, w.b); if (!i) { const glass = n >= 190; T.openings.push({ id: uid(), wall: w.id, kind: glass ? 'sliding' : 'door', at: n / 2, w: glass ? clamp(n - 60, 130, 240) : Math.min(80, n - 20), h: Math.min(210, T.height - 5), sill: 0, ...(glass ? { panels: 2 } : {}) }) } }); if (dist(group[0].a, group[0].b) < 90) return null }
  else { const o = T.openings.filter(o => o.kind === 'gap' && o.w >= 100).find(o => { const w = T.walls.find(w => w.id === o.wall)!, p = spot(T, o), n = dist(w.a, w.b) || 1, u = { x: (w.b.x - w.a.x) / n, y: (w.b.y - w.a.y) / n }; return between({ x: p.x - u.x * 10, y: p.y - u.y * 10 }, { x: p.x + u.x * 10, y: p.y + u.y * 10 }) }); if (!o) return null; o.kind = 'sliding'; o.h = Math.min(o.h, 210); const w = T.walls.find(w => w.id === o.wall)!, n = dist(w.a, w.b) || 1, at = (t: number) => ({ x: w.a.x + (w.b.x - w.a.x) * t / n, y: w.a.y + (w.b.y - w.a.y) * t / n }); up.push([at(o.at - o.w / 2), at(o.at + o.w / 2)]) }
  syncRooms(T); if (analyse(T).faces.length !== g.faces.length) return null; const r = fill(T); return r.items.some(i => i.kind === 'hob') && r.items.some(i => i.kind === 'sink') ? { T, r, up } : null
}
/** A low wall with glass above between the kitchen and the living room, and an open way through beside it. */
function halfOpen(L: Level, g: Graph) {
  const k = g.faces.find(f => f.room?.type === 'kitchen'); if (!k) return null
  const E = g.edges.filter(e => { const m = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }, n = dist(e.a, e.b) || 1, S = [1, -1].map(q => faceAt(g, { x: m.x - (e.b.y - e.a.y) / n * 14 * q, y: m.y + (e.b.x - e.a.x) / n * 14 * q })); return S.includes(k) && S.some(f => f?.room?.type === 'living' || f?.room?.type === 'dining') })
  const good = (T: Level) => { if (analyse(T).faces.length !== g.faces.length) return null; const r = fill(T); return r.items.some(i => i.kind === 'hob') && r.items.some(i => i.kind === 'sink') ? r : null }, low = (T: Level, wall: string, at: number, w: number) => { T.openings.push({ id: uid(), wall, kind: 'half', at, w, sill: 100, h: T.height - 100, glass: true }) }
  const line = E.filter(e => e.wall.open).map(e => L.walls.find(w => w.id === e.wall.id)!).filter(Boolean).sort((a, b) => dist(b.a, b.b) - dist(a.a, a.b))[0]
  if (line) { const n = dist(line.a, line.b); if (n < 200) return null
    // The way through may not end up behind a bit of another wall, so it moves along until it is clear.
    const way = 100, real = L.walls.filter(w => !w.open && w.id !== line.id && dist(w.a, w.b) > 20 && Math.abs((w.b.x - w.a.x) * (line.b.x - line.a.x) + (w.b.y - w.a.y) * (line.b.y - line.a.y)) > .9 * n * dist(w.a, w.b)), blocked = (m: number) => { const p = { x: line.a.x + (line.b.x - line.a.x) * m / n, y: line.a.y + (line.b.y - line.a.y) * m / n }, rot = Math.atan2(line.b.y - line.a.y, line.b.x - line.a.x) * 180 / Math.PI; return real.some(w => overlap({ ...p, w: way, d: 60, rot }, { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2, w: dist(w.a, w.b), d: w.t, rot: Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180 / Math.PI }, 1)) }
    for (const end of [0, 1]) { let skip = 0; while (skip < n - 200 && blocked(end ? n - 8 - skip - way / 2 : 8 + skip + way / 2)) skip += 5; if (blocked(end ? n - 8 - skip - way / 2 : 8 + skip + way / 2)) continue
      const T = copy(L), w = T.walls.find(w => w.id === line.id)!, mid = end ? n - 8 - skip - way / 2 : 8 + skip + way / 2; delete w.open; w.t = 10; w.added = true; T.openings.push({ id: uid(), wall: w.id, kind: 'gap', at: mid, w: way, sill: 0, h: Math.min(OPENING.gap.h, T.height) }); const from = end ? 8 : 16 + skip + way, to = end ? n - 16 - skip - way : n - 8; low(T, w.id, (from + to) / 2, to - from); syncRooms(T); const r = good(T); if (r) return { T, r, up: [[{ ...w.a }, { ...w.b }]], down: [] as Pt[][] } }
    return null }
  // A wide doorway already there: part of it is filled in, unless something was built in it.
  const wide = L.openings.filter(o => o.kind === 'gap' && o.w >= 200).find(o => { const p = spot(L, o); return E.some(e => e.wall.id === o.wall && project(p, e.a, e.b).d < 3) && !L.items.some(i => kept(i) && dist(i, p) < i.w / 2 + 30 && i.elev < 100) })
  if (wide) for (const end of [0, 1]) { const T = copy(L), o = T.openings.find(o => o.id === wide.id)!, w = T.walls.find(w => w.id === o.wall)!, n = dist(w.a, w.b) || 1, a = o.at - o.w / 2, b = o.at + o.w / 2, at = (t: number) => ({ x: w.a.x + (w.b.x - w.a.x) * t / n, y: w.a.y + (w.b.y - w.a.y) * t / n }), from = end ? a : a + 105, to = end ? b - 105 : b; o.w = 95; o.at = end ? b - 47.5 : a + 47.5; low(T, w.id, (from + to) / 2, to - from); const r = good(T); if (r) return { T, r, up: [[at(from), at(to)]], down: [] as Pt[][] } }
  const free = E.filter(e => !e.wall.fixed && !isOuter(L, g, e.wall.id, (e.from + e.to) / 2)).flatMap(e => runs(L, e.wall.id).map(q => ({ e, a: Math.max(q[0], e.from) + 6, b: Math.min(q[1], e.to) - 6 }))).filter(q => q.b - q.a >= 90).sort((p, q) => q.b - q.a - (p.b - p.a))[0]; if (!free) return null
  const T = copy(L), w = T.walls.find(w => w.id === free.e.wall.id)!, n = dist(w.a, w.b) || 1, at = (t: number) => ({ x: w.a.x + (w.b.x - w.a.x) * t / n, y: w.a.y + (w.b.y - w.a.y) * t / n }); low(T, w.id, (free.a + free.b) / 2, free.b - free.a); const r = good(T); return r ? { T, r, up: [] as Pt[][], down: [[at(free.a), at(free.b)]] } : null
}
/** The living room in the middle and bedrooms on both sides: one bedroom is opened up and built again at the far end. */
async function dumbbell(L: Level, g: Graph, wide = false) {
  const beds = g.faces.filter(f => f.room?.type === 'bedroom'), live = g.faces.filter(f => f.room?.type === 'living').sort((a, b) => b.area - a.area)[0]; if (beds.length < (wide ? 3 : 2) || !live) return null
  const C = cuts(L, live, [7, 14], 6, 185).filter(c => !holes(L, c.small, false).length && holes(L, c.small, true).length > 0)
  for (const f of beds.filter(f => !/main|master/i.test(f.room!.name))) for (const c of best(C, c => {
    // Going from the new bedroom past the one that opens up, every other bedroom must come after it.
    const n = c.small.label, d = dist(n, f.label) || 1, t = (p: Pt) => ((p.x - n.x) * (f.label.x - n.x) + (p.y - n.y) * (f.label.y - n.y)) / d; return beds.every(b => b === f || t(b.label) > d) ? -Math.abs(c.small.area / 1e4 - 10) * 6 : -1e7 }).slice(0, 8)) for (const end of [0, 1]) {
    const len = dist(c.a, c.b), B = build(L, c, live.room!.id, 'door', 80, f.room!.name, 'other', end ? len - 65 : 65), q = B.rooms.find(r => inside(r, c.small.poly)); if (!q) continue; q.type = 'bedroom'
    const G = analyse(B), old = G.faces.find(z => z.room?.id === f.room!.id), rest = G.faces.find(z => z.room?.id === live.room!.id), o = old && rest && opened(B, G, old, rest, false); if (!o) continue; let T = o.T; const down = [...o.down], gone = [f.room!.name]; if (analyse(T).faces.length !== g.faces.length) continue
    // The big one: the next bedroom opens up as well, so the middle of the home is one wide room with a bedroom at each end.
    if (wide) { const H = analyse(T), mid = H.faces.find(z => z.room?.id === live.room!.id), more = mid && beds.filter(b => b !== f && !/main|master/i.test(b.room!.name)).map(b => { const z = H.faces.find(z => z.room?.id === b.room!.id); return { b, o: z ? opened(T, H, z, mid, false) : null } }).filter(x => x.o && analyse(x.o.T).faces.length === g.faces.length - 1).sort((p, q) => total(q.o) - total(p.o))[0]; if (!more?.o) continue; T = more.o.T; down.push(...more.o.down); gone.push(more.b.room!.name) }
    const r = fill(T); await pause(); if (!lives(r) || !r.items.some(i => i.kind.startsWith('bed') && inside(i, c.small.poly)) || !r.items.some(i => (i.kind === 'builtin' || i.kind === 'wardrobe') && inside(i, c.small.poly))) continue; return { T, r, up: [[c.a, c.b]], down, room: wide ? gone.join(' and ') : f.room!.name } }
  return null
}
const where = (L: Level, items: Item[]) => { const g = analyse(L); return new Set(items.filter(i => /^(sofa|bed|tvunit)/.test(i.kind)).map(i => faceAt(g, i)?.room?.id + i.kind.slice(0, 3) + i.rot)) }
/** The ideas that work in this home, one at a time so that the page stays quick. */
/** For checking: how many places a wall could go in each room. */
export const chances = (L: Level) => { const g = analyse(L); return g.faces.filter(f => f.room).map(f => [f.room!.name, +(f.area / 1e4).toFixed(1), cuts(L, f, [3, 14], 8, 150).map(c => [Math.round(c.a.x), Math.round(c.a.y), Math.round(c.b.x), Math.round(c.b.y), +(c.small.area / 1e4).toFixed(1), holes(L, c.small, true).length, holes(L, c.small, false).length].join('/'))]) }
export async function* layouts(start: Level): AsyncGenerator<Layout> {
  const L = copy(start), g = analyse(L), plan = ({ walls, openings, rooms }: Level): Plan => ({ walls, openings, rooms }), base = fill(L)
  yield { id: 'plain', name: 'As it is', note: 'All your walls stay', up: [], down: [], turned: false, plan: plan(L), items: base.items }; await pause()
  // A big living room comes first: a middle bedroom that can be hacked joins it. The small dumbbell is only offered when the big one cannot be built.
  const b = larger(L, g); if (b) yield { id: 'larger', name: 'Bigger living room', note: `${b.room} becomes part of it`, up: [], down: b.down, turned: false, plan: plan(b.T), items: b.r.items, join: b.join }; await pause()
  const w = await dumbbell(L, g, true); if (w) yield { id: 'wide', name: 'Big dumbbell', note: `${w.room} open up into one big living room, with a bedroom at each end`, up: w.up, down: w.down, turned: false, plan: plan(w.T), items: w.r.items }; await pause()
  const m = w ? null : await dumbbell(L, g); if (m) yield { id: 'dumbbell', name: 'Dumbbell', note: `Living room in the middle, ${m.room} moves to the other side`, up: m.up, down: m.down, turned: false, plan: plan(m.T), items: m.r.items }; await pause()
  const t = fill(L, true), was = where(L, base.items); if ([...where(L, t.items)].some(k => !was.has(k))) yield { id: 'turned', name: 'Turned around', note: [...where(L, t.items)].some(k => !was.has(k) && !/bed[-\d.]*$/.test(k)) ? 'Same walls, sofa and beds in other places' : 'Same walls, beds in other places', up: [], down: [], turned: true, plan: plan(L), items: t.items }; await pause()
  const s = await study(L, g); if (s) yield { id: 'study', name: 'With a study', note: 'A new wall and glass doors make a room to work in', up: s.up, down: [], turned: false, plan: plan(s.T), items: s.r.items }; await pause()
  const d = await dresser(L, g); if (d) yield { id: 'dresser', name: 'Walk-in wardrobe', note: `A new wall with glass doors in ${d.room}`, up: d.up, down: [], turned: false, plan: plan(d.T), items: d.r.items }; await pause()
  const u = await suite(L, g); if (u) yield { id: 'suite', name: 'Walk-in wardrobe and study', note: `${u.room} joins the main bedroom through glass doors`, up: [], down: u.down, turned: false, plan: plan(u.T), items: u.r.items }; await pause()
  const k = kitchen(L, g); if (k) yield { id: 'kitchen', name: 'Open kitchen', note: 'Kitchen wall taken down', up: [], down: k.down, turned: false, plan: plan(k.T), items: k.r.items }; await pause()
  const h = halfOpen(L, g); if (h) yield { id: 'half', name: 'Half-open kitchen', note: 'A low wall with glass above, so you can see through', up: h.up, down: h.down, turned: false, plan: plan(h.T), items: h.r.items }; await pause()
  const c = closed(L, g); if (c) yield { id: 'closed', name: 'Closed kitchen', note: 'Glass doors keep smoke and smell out of the living room', up: c.up, down: [], turned: false, plan: plan(c.T), items: c.r.items }; await pause()
}
