// Carpentry that comes with a suggested theme: a cover for the bomb shelter, a TV wall and a shoe cabinet.
import { DEF } from './catalog'
import { CLEAR, concealing, lineUp, shelterDoor } from './conceal'
import { clearSpot } from './furnish'
import { STARTS, type Make } from './make'
import { corners, dist, faceAt, inside, overlap, uid, type Face, type Graph, type Item, type Level, type Palette, type Rect } from './model'
import type { Theme } from './themes'

const solid = (i: Item) => !DEF[i.kind].flat && DEF[i.kind].lamp !== 1
const start = (id: string) => STARTS.find(s => s.id === id)!
export const hides = (i: Item) => !!i.make?.cols.some(c => c.cells.some(k => k.is === 'hidden'))
/** Colours that go with the theme's own cabinets. */
export const looks = (p: Palette, t?: Theme) => { const front = t?.dress.builtin?.color ?? '#d8d1c5', body = t?.dress.tvunit?.color ?? p.wood; return { color: deeper(quiet(body), front), color2: '#3b3733', color3: front, grain: false as const } }
/** Wood colours turn orange or red on a large plain panel, so they are calmed down. */
const quiet = (c: string) => { const A = [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)); if (A.some(isNaN)) return c; const g = A[0] * .3 + A[1] * .59 + A[2] * .11; return '#' + A.map(v => Math.round(g + (v - g) * .55).toString(16).padStart(2, '0')).join('') }
/** Two tones that can be told apart: a panel too close to the doors beside it goes a shade deeper. */
function deeper(c: string, by: string) { const rgb = (h: string) => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16)), A = rgb(c), B = rgb(by); if (A.some(isNaN) || B.some(isNaN)) return c; const gap = A.reduce((s, v, k) => s + Math.abs(v - B[k]), 0) / 3; if (gap > 38) return c; const dark = B[0] + B[1] + B[2] < 330, to = dark ? [196, 180, 158] : [92, 74, 58], k = .5; return '#' + A.map((v, n) => Math.round(v + (to[n] - v) * k).toString(16).padStart(2, '0')).join('') }
const front = (r: Rect, d: number): Rect => { const a = r.rot * Math.PI / 180; return { ...r, w: r.w - 4, x: r.x - Math.sin(a) * (r.d / 2 + d / 2 + 1), y: r.y + Math.cos(a) * (r.d / 2 + d / 2 + 1), d } }
const roomBefore = (L: Level, f: Face, r: Rect, d: number) => { const q = front(r, d); return corners(q, -1).every(p => inside(p, f.poly)) && !L.items.some(i => solid(i) && i.elev < 100 && overlap(i, q)) }

/** Flush doors in front of the bomb shelter, unless something is built there already. */
export function cover(L: Level, g: Graph, faces: Face[], p: (f: Face) => Palette, t?: Theme): { it: Item; door: string; face: Face } | null {
  const s = shelterDoor(L); if (!s) return null
  // Something fixed beside the door, such as the DB box, stays free: the cover ends before it.
  const least = (s.doorW + CLEAR) / 2, hit = (l: number, r: number) => L.items.some(i => solid(i) && i.lock && overlap(i, { x: s.p.x + s.right.x * (r - l) / 2 + s.out.x * s.d / 2, y: s.p.y + s.right.y * (r - l) / 2 + s.out.y * s.d / 2, w: l + r, d: s.d, rot: s.rot })); if (hit(least, least)) return null
  if (hit(s.left, least)) { s.left = least; while (!hit(s.left + 1, least)) s.left++ } if (hit(least, s.rightward)) { s.rightward = least; while (!hit(least, s.rightward + 1)) s.rightward++ }
  const q = concealing(s, L.height), it = { id: uid(), kind: 'made', elev: 0, ...q, make: { ...q.make, name: 'Bomb shelter cover' }, ...lineUp(s, q), auto: true } as Item, f = faceAt(g, it)
  if (!f || !faces.includes(f) || L.items.some(i => solid(i) && (i.lock || i.kind === 'boxup' || i.kind === 'made') && overlap(i, it, -2))) return null
  return { it: { ...it, ...looks(p(f), t) }, door: s.door, face: f }
}
/** Turns a loose TV console into a TV wall where the wall behind it is long enough. */
export function tvWall(L: Level, f: Face, items: Item[], p: Palette, t?: Theme): Item[] {
  const tv = items.find(i => i.kind === 'tvunit'); if (!tv) return items
  const on = (i: Item) => i !== tv && (i.kind === 'tv' || i.elev > 5 && i.elev <= tv.h + 2) && overlap(i, tv), rest = items.filter(i => i !== tv && !on(i)), S = start('tvwall'), T = { ...L, items: [...L.items, ...rest] }
  for (let w = 320; w >= 230; w -= 10) {
    const size = { w, d: 40, h: L.height - 1 }, r = clearSpot(T, f, { x: 0, y: 0, rot: 0, elev: 0, kind: 'made', ...size }, r => r.rot === tv.rot && dist(r, tv) < 60 && roomBefore(T, f, r, 60) ? dist(r, tv) : Infinity); if (!r) continue
    const make: Make = structuredClone(S.make); make.name = 'TV wall'
    return [...rest, { id: uid(), kind: 'made', elev: 0, ...size, ...r, make, ...looks(p, t), auto: true } as Item]
  }
  return items
}
/** A slim shoe cabinet close to the front door. */
export function shoes(L: Level, g: Graph, f: Face, items: Item[], p: Palette, t?: Theme): Item | null {
  const T = { ...L, items: [...L.items, ...items] }, lines = g.edges.filter(e => e.wall.open).map(e => ({ x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2, w: dist(e.a, e.b), d: 4, rot: (Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x) * 180) / Math.PI }))
  for (const o of L.openings) {
    const w = L.walls.find(w => w.id === o.wall); if (o.kind !== 'door' || !w) continue; const n = dist(w.a, w.b) || 1, u = { x: (w.b.x - w.a.x) / n, y: (w.b.y - w.a.y) / n }, c = { x: w.a.x + u.x * o.at, y: w.a.y + u.y * o.at }, S = [1, -1].map(k => faceAt(g, { x: c.x - u.y * k * (w.t / 2 + 8), y: c.y + u.x * k * (w.t / 2 + 8) }))
    if (!S.includes(f) || !S.some(q => !q)) continue
    for (const W of [120, 100, 80, 60]) { const size = { w: W, d: 34, h: 110 }, r = clearSpot(T, f, { x: 0, y: 0, rot: 0, elev: 0, kind: 'made', ...size }, r => !lines.some(l => overlap({ ...r, ...size, d: 60 }, l)) && dist(r, c) < 260 && roomBefore(T, f, r, 80) ? dist(r, c) : Infinity); if (r) return { id: uid(), kind: 'made', elev: 0, ...size, ...r, make: { name: 'Shoe cabinet', cols: [{ w: 1, cells: [{ h: 1, is: 'door', n: Math.max(1, Math.round(W / 45)) }] }], base: 'plinth', lift: 8, pull: 'none' }, ...looks(p, t), auto: true } as Item }
  }
  return null
}
