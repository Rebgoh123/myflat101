import { analyse, clamp, dist, faceAt, project, uid, type Graph, type Level, type Opening, type Pt, type Wall } from './model'
import { fit } from './walls'

/** Moving, stretching and straightening one wall. Everything works from a picture of the walls taken before the change. */
export type Shot = { walls: Wall[]; openings: Opening[] }
const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v))
export const shotOf = (L: Level): Shot => copy({ walls: L.walls, openings: L.openings })
const unit = (w: Wall) => { const n = dist(w.a, w.b) || 1; return { x: (w.b.x - w.a.x) / n, y: (w.b.y - w.a.y) / n } }
export const normal = (w: Wall): Pt => { const u = unit(w); return { x: -u.y, y: u.x } }
const same = (v: Wall, w: Wall) => { const p = unit(v), q = unit(w); return Math.abs(p.x * q.y - p.y * q.x) < .03 }
const holds = (S: Shot, p: Pt, but: string[]) => S.walls.some(w => !w.open && !but.includes(w.id) && project(p, w.a, w.b).d < 3)
/** The first wall met from a point, going one way. */
function ahead(S: Shot, p: Pt, u: Pt, but: string[]) {
  let best: { p: Pt; d: number; t: number } | null = null
  for (const w of S.walls) { if (w.open || but.includes(w.id)) continue
    const v = { x: w.b.x - w.a.x, y: w.b.y - w.a.y }, n = Math.hypot(v.x, v.y) || 1, den = u.x * v.y - u.y * v.x; if (Math.abs(den) < n * .05) continue
    const e = { x: w.a.x - p.x, y: w.a.y - p.y }, t = (e.x * v.y - e.y * v.x) / den, s = ((e.x * u.y - e.y * u.x) / den) * n
    if (t > 1 && s > -w.t / 2 - 1 && s < n + w.t / 2 + 1 && (!best || t < best.d)) best = { d: t, t: w.t, p: { x: p.x + u.x * t, y: p.y + u.y * t } } }
  return best
}
/** Moves one end. Doors and windows stay where they are in the room. */
function end(S: Shot, w: Wall, k: 'a' | 'b', to: Pt) {
  if (k === 'a') { const u = unit(w), s = (to.x - w.a.x) * u.x + (to.y - w.a.y) * u.y; for (const o of S.openings) if (o.wall === w.id) o.at -= s }
  w[k] = { ...to }
}
const sound = (S: Shot) => S.openings.every(o => { const w = S.walls.find(w => w.id === o.wall); return !w || o.at - o.w / 2 > -1 && o.at + o.w / 2 < dist(w.a, w.b) + 1 })
const faces = (S: Shot) => analyse({ walls: S.walls, rooms: [] }).faces.map(f => f.area)

/** Slides a wall sideways, with every wall that ends on it. Its own ends stay on the walls they touch. Null when a room or a door would be lost. */
export function slide(was: Shot, id: string, by: number, lock: (w: Wall) => boolean): Shot | null {
  const S = copy(was), w = S.walls.find(v => v.id === id); if (!w) return null; if (Math.abs(by) < .05) return S
  const n = normal(w), group = [w], old = faces(was)
  for (const g of group) for (const v of S.walls) if (!group.includes(v) && !v.open && !lock(v) && same(v, w) && [v.a, v.b].some(p => dist(p, g.a) < 3 || dist(p, g.b) < 3)) group.push(v)
  const ids = group.map(g => g.id), orig = copy(group), held = orig.map(g => [holds(was, g.a, ids), holds(was, g.b, ids)])
  for (const v of S.walls) { if (ids.includes(v.id) || lock(v) && !v.open || same(v, w)) continue; for (const k of ['a', 'b'] as const) if (orig.some(g => project(v[k], g.a, g.b).d < 3)) end(S, v, k, { x: v[k].x + n.x * by, y: v[k].y + n.y * by }) }
  for (const g of group) { g.a = { x: g.a.x + n.x * by, y: g.a.y + n.y * by }; g.b = { x: g.b.x + n.x * by, y: g.b.y + n.y * by } }
  group.forEach((g, i) => { for (const k of ['a', 'b'] as const) { if (!held[i][k === 'a' ? 0 : 1] || holds(S, g[k], [g.id])) continue
    const u = unit(g), m = { x: (g.a.x + g.b.x) / 2, y: (g.a.y + g.b.y) / 2 }, h = ahead(S, m, k === 'b' ? u : { x: -u.x, y: -u.y }, ids); if (h) end(S, g, k, h.p) } })
  if (S.walls.some((v, i) => dist(v.a, v.b) < 8 && dist(was.walls[i].a, was.walls[i].b) >= 8) || !sound(S)) return null
  const now = faces(S); return now.length < old.length || Math.min(...now) < Math.min(6000, ...old) - 1 ? null : S
}
/** A sideways move that comes to rest in line with other walls, or on whole 5 cm. */
export function magnet(was: Shot, id: string, by: number) {
  const w = was.walls.find(v => v.id === id); if (!w) return by; const n = normal(w), c = w.a.x * n.x + w.a.y * n.y
  const T = was.walls.filter(v => v.id !== id && !v.open && same(v, w)).flatMap(v => { const d = v.a.x * n.x + v.a.y * n.y - c, e = (v.t - w.t) / 2; return [d, d - e, d + e] }).filter(d => Math.abs(d - by) < 6).sort((a, b) => Math.abs(a - by) - Math.abs(b - by))
  return T[0] ?? Math.round(by / 5) * 5
}
/** Clear space on each side of a wall, up to the next one, with the room it belongs to. */
export function gaps(L: Level, g: Graph, id: string) {
  const w = L.walls.find(v => v.id === id); if (!w) return []; const n = normal(w), m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }
  return ([1, -1] as const).map(side => { const u = { x: n.x * side, y: n.y * side }, h = ahead(L, m, u, [id]), z = w.t / 2 + 4; return h && { side, d: h.d - (w.t + h.t) / 2, room: faceAt(g, { x: m.x + u.x * z, y: m.y + u.y * z })?.room?.name } }).filter(q => !!q)
}
/** How far one end can go before it meets another wall. */
export function reachOf(L: Level, id: string, k: 'a' | 'b') { const w = L.walls.find(v => v.id === id)!, u = unit(w), f = k === 'b' ? w.a : w.b, h = ahead(L, k === 'b' ? { x: w.a.x + u.x * 12, y: w.a.y + u.y * 12 } : { x: w.b.x - u.x * 12, y: w.b.y - u.y * 12 }, k === 'b' ? u : { x: -u.x, y: -u.y }, [id]); return h ? dist(f, h.p) : 1500 }
/** Makes a wall longer or shorter from one end. It stops at the next wall, and never cuts through a door or window. */
export function stretch(was: Shot, id: string, k: 'a' | 'b', len: number): Shot {
  const S = copy(was), w = S.walls.find(v => v.id === id)!, n = dist(w.a, w.b), u = unit(w), O = S.openings.filter(o => o.wall === id), least = Math.max(10, ...O.map(o => (k === 'b' ? o.at : n - o.at) + o.w / 2 + 5)), l = Math.max(least, len)
  end(S, w, k, k === 'b' ? { x: w.a.x + u.x * l, y: w.a.y + u.y * l } : { x: w.b.x - u.x * l, y: w.b.y - u.y * l }); return S
}
/** Ends that touch no other wall. */
export const loose = (L: Level, w: Wall) => (['a', 'b'] as const).filter(k => !holds(L, w[k], [w.id]))
/** The end to move: the free one, or the one nearest to where the wall was clicked. */
export const nearEnd = (L: Level, w: Wall, at?: number): 'a' | 'b' => { const f = loose(L, w); return f.length === 1 ? f[0] : (at ?? 1e9) < dist(w.a, w.b) / 2 ? 'a' : 'b' }
export const slanted = (w: Wall) => Math.min(Math.abs(w.a.x - w.b.x), Math.abs(w.a.y - w.b.y)) > 1.5

/** Straight lines from one point to another: one line where that works, otherwise two with a square corner. */
export function square(S: Shot, a: Pt, b: Pt): Pt[] {
  const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y); if (Math.min(dx, dy) < .5) return [a, b]
  const W = S.walls.filter(w => !w.open), on = (p: Pt) => W.some(w => project(p, w.a, w.b).d < w.t / 2 + 1), along = (p: Pt, q: Pt) => [.25, .5, .75].filter(t => W.some(w => project({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }, w.a, w.b).d < 4 && same({ ...w, a: p, b: q }, w))).length > 1
  const flat = dx > dy, one = flat ? { x: b.x, y: a.y } : { x: a.x, y: b.y }, two = flat ? { x: a.x, y: b.y } : { x: b.x, y: a.y }
  // A small difference: go straight across and meet the other wall a little to the side.
  if (Math.min(dx, dy) < 4) return [a, one]
  if (Math.min(dx, dy) <= 80) { if (on(one) && !along(a, one)) return [a, one]; if (on(two) && !along(two, b)) return [two, b] }
  const runsOn = (c: Pt, e: Pt) => W.some(w => (dist(w.a, e) < 3 || dist(w.b, e) < 3) && same({ ...w, a: c, b: e }, w)), score = (c: Pt) => +along(a, c) * -4 + +along(c, b) * -4 + +runsOn(c, b) + +runsOn(c, a)
  return score(two) > score(one) ? [a, two, b] : [a, one, b]
}
/** The part of a new wall that no wall already covers. */
function bare(W: Wall[], w: Wall): Wall[] {
  const n = dist(w.a, w.b); if (n < 3) return []; const u = unit(w), flat = W.filter(v => !v.open && same(v, w)); let lo = 0, hi = n
  for (let ch = true; ch;) { ch = false
    for (const v of flat) { const at = (p: Pt) => (p.x - w.a.x) * u.x + (p.y - w.a.y) * u.y, off = Math.abs((v.a.x - w.a.x) * -u.y + (v.a.y - w.a.y) * u.x), x = Math.min(at(v.a), at(v.b)), y = Math.max(at(v.a), at(v.b)); if (off > Math.max(3, v.t / 2)) continue; if (x <= lo + 1 && y > lo + 1) { lo = y; ch = true } if (y >= hi - 1 && x < hi - 1) { hi = x; ch = true } }
    if (hi - lo < 3) return [] }
  return [{ ...w, a: { x: w.a.x + u.x * lo, y: w.a.y + u.y * lo }, b: { x: w.a.x + u.x * hi, y: w.a.y + u.y * hi } }]
}
/** Puts new walls along a path. Returns the longest. */
export function build(L: Level, path: Pt[], t = 10): string | null {
  // Where a wall already stands on the same line, the new one starts at its end instead of doubling it.
  const W = L.walls.filter(w => !w.open).map(w => ({ ...w })), add = path.slice(1).flatMap((q, i) => bare(W, { id: uid(), a: { ...path[i] }, b: { ...q }, t, added: true })); L.walls.push(...add)
  // A line that only divided the room is no longer needed when the wall leaves a sliver beside it.
  for (const o of L.walls.filter(w => w.open === w.id)) { const legs = L.walls.filter(w => w.open === o.id); if (analyse({ walls: L.walls, rooms: [] }).faces.some(f => f.area < 15000 && legs.some(l => [.3, .5, .7].some(k => { const p = { x: l.a.x + (l.b.x - l.a.x) * k, y: l.a.y + (l.b.y - l.a.y) * k }; return f.poly.some((q, i) => project(p, q, f.poly[(i + 1) % f.poly.length]).d < 3) })))) L.walls = L.walls.filter(w => w.open !== o.id) }
  return [...add].sort((p, q) => dist(q.a, q.b) - dist(p.a, p.b))[0]?.id ?? null
}
/** Replaces a slanted wall with a straight one. Returns how many doors or windows no longer fit. */
export function square1(L: Level, id: string) {
  const w = L.walls.find(v => v.id === id); if (!w) return 0; const n = dist(w.a, w.b), P = square({ walls: L.walls.filter(v => v.id !== id), openings: [] }, w.a, w.b), legs = P.slice(1).flatMap((q, i) => bare(L.walls.filter(v => v.id !== id), { ...w, a: P[i], b: q })).filter(l => dist(l.a, l.b) > 3).sort((p, q) => dist(q.a, q.b) - dist(p.a, p.b)), O = L.openings.filter(o => o.wall === id)
  L.openings = L.openings.filter(o => o.wall !== id); if (!legs.length) { L.walls = L.walls.filter(v => v.id !== id); return O.length }
  w.a = { ...legs[0].a }; w.b = { ...legs[0].b }; for (const l of legs.slice(1)) L.walls.push({ ...w, id: uid(), a: { ...l.a }, b: { ...l.b } })
  let lost = 0; for (const o of O) { const f = fit(L, id, clamp((o.at / n) * dist(w.a, w.b), 0, dist(w.a, w.b)), o.kind, o.w); if (f) L.openings.push({ ...o, ...f }); else lost++ } return lost
}
