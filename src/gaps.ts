import { DEF, nameOf } from './catalog'
import { corners, dist, faceAt, inside, overlap, type Graph, type Item, type Level, type Pt, type Rect } from './model'

type Dir = 'front' | 'back' | 'left' | 'right'
/** One free stretch beside a piece: from its edge to the first thing in the way. Left and right are as you face the piece. */
export type Room = { dir: Dir; cm: number; a: Pt; b: Pt; to: string; item?: Item }
/** An edge of a piece in its own directions: `u` runs along it and `v` is how far out it is. */
type Edge = { dir: Dir; u0: number; u1: number; v: number }
type Shape = Pick<Item, 'kind' | 'w' | 'd'> & Partial<Item>

/** The floor a piece really covers. A corner sofa leaves its inner corner free. */
export function covers(i: Shape): [number, number, number, number][] {
  const X = i.w / 2, Y = i.d / 2, real = i.kind === 'sofaC'; if (i.kind !== 'sofaL' && !real) return [[-X, -Y, X, Y]]
  const b = real ? i.d * .315 : i.corner ? Math.min(98, i.d * .48, i.w * .48) : Math.min(95, i.d * .58), c = real ? i.w * .392 : i.corner ? b : (i.w - 30) / 3 + 15, l = i.side === 'left'
  return [[-X, -Y, X, -Y + b], l ? [-X, -Y + b, -X + c, Y] : [X - c, -Y + b, X, Y]]
}
function edges(i: Shape): Edge[] {
  const X = i.w / 2, Y = i.d / 2, [a, b] = covers(i); if (!b) return [{ dir: 'front', u0: -X, u1: X, v: Y }, { dir: 'back', u0: -X, u1: X, v: Y }, { dir: 'left', u0: -Y, u1: Y, v: X }, { dir: 'right', u0: -Y, u1: Y, v: X }]
  const l = i.side === 'left', far = { u0: -Y, u1: Y, v: X }, near = { u0: -Y, u1: a[3], v: X }
  return [{ dir: 'front', u0: b[0], u1: b[2], v: Y }, { dir: 'front', u0: l ? b[2] : -X, u1: l ? X : b[0], v: a[3] }, { dir: 'back', u0: -X, u1: X, v: Y }, { dir: 'left', ...(l ? far : near) }, { dir: 'right', ...(l ? near : far) }]
}
const turn = (i: { rot: number }) => { const a = (i.rot * Math.PI) / 180; return { c: Math.cos(a), s: Math.sin(a) } }
const world = (i: Rect, x: number, y: number): Pt => { const { c, s } = turn(i); return { x: i.x + x * c - y * s, y: i.y + x * s + y * c } }
/** The parts of a piece as turned rectangles on the plan. */
export const footprint = (i: Shape & Rect): Rect[] => covers(i).map(([x0, y0, x1, y1]) => ({ ...world(i, (x0 + x1) / 2, (y0 + y1) / 2), w: x1 - x0, d: y1 - y0, rot: i.rot }))
const wallRect = (w: Level['walls'][number]): Rect => ({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2, w: dist(w.a, w.b), d: w.t, rot: (Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI })
/** Things standing on the floor. Rugs, lights, curtains and whatever stands on a table are not in the way. */
const stands = (i: Item) => { const d = DEF[i.kind]; return !!d && i.kind !== 'patch' && !d.flat && d.lamp !== 1 && !d.mount && i.elev < 20 && i.kind !== 'curtain' && i.kind !== 'blind' }

/** Free space on every side of a piece, straight out to the nearest wall or furniture. */
export function around(L: Level, it: Item): Room[] {
  const { c, s } = turn(it), local = (p: Pt) => { const x = p.x - it.x, y = p.y - it.y; return { x: x * c + y * s, y: -x * s + y * c } }
  const solid = [...L.walls.filter(w => !w.open).map(w => ({ p: corners(wallRect(w)).map(local), to: 'the wall', item: undefined as Item | undefined })), ...L.items.filter(i => i.id !== it.id && stands(i)).flatMap(i => footprint(i).map(r => ({ p: corners(r).map(local), to: 'the ' + nameOf(i).toLowerCase(), item: i as Item | undefined })))]
  const out: Room[] = []
  for (const e of edges(it)) {
    const uv = (p: Pt) => e.dir === 'front' ? [p.x, p.y] : e.dir === 'back' ? [p.x, -p.y] : e.dir === 'right' ? [p.y, p.x] : [p.y, -p.x], u0 = e.u0 + 1, u1 = e.u1 - 1; let best = { cm: 1e9, u: 0, to: '', item: undefined as Item | undefined }
    for (const o of solid) {
      // The part of this shape straight out from the edge, and its nearest point.
      const q = o.p.map(uv); let near = 1e9, far = -1e9, lo = 1e9, hi = -1e9
      const take = (u: number, v: number) => { near = Math.min(near, v); far = Math.max(far, v); lo = Math.min(lo, u); hi = Math.max(hi, u) }
      q.forEach(([u, v], k) => { const [x, y] = q[(k + 1) % q.length]; if (u >= u0 && u <= u1) take(u, v); for (const t of [u0, u1]) if ((u - t) * (x - t) < 0) take(t, v + (y - v) * (t - u) / (x - u)) })
      if (hi - lo < 1 || far <= e.v + 1 || near < e.v - 2) continue; const cm = Math.max(0, near - e.v); if (cm < best.cm - .01) best = { cm, u: (lo + hi) / 2, to: o.to, item: o.item }
    }
    if (best.cm > 2000) continue; const at = (v: number) => e.dir === 'front' ? world(it, best.u, v) : e.dir === 'back' ? world(it, best.u, -v) : e.dir === 'right' ? world(it, v, best.u) : world(it, -v, best.u)
    out.push({ dir: e.dir, cm: best.cm, a: at(e.v), b: at(e.v + best.cm), to: best.to, item: best.item })
  }
  return out
}

/** Whether a door can still open: the floor its leaf sweeps over. */
function doors(L: Level, parts: Rect[]) {
  const hit: ('swing' | 'way')[] = []
  for (const o of L.openings) {
    if (o.kind !== 'door' && o.kind !== 'sliding' && o.kind !== 'gap' || o.closed) continue; const w = L.walls.find(w => w.id === o.wall); if (!w) continue
    const n = dist(w.a, w.b) || 1, r = { x: (w.b.x - w.a.x) / n, y: (w.b.y - w.a.y) / n }, m = { x: w.a.x + r.x * o.at, y: w.a.y + r.y * o.at }, on = (x: number, y: number) => ({ x: m.x + r.x * x - r.y * y, y: m.y + r.y * x + r.x * y }), rot = (Math.atan2(r.y, r.x) * 180) / Math.PI
    if (o.kind === 'door') { const f = o.flip ? -1 : 1, h = o.hinge ? 1 : -1; let bad = false; for (let a = 5; a < o.w - 2 && !bad; a += 5) for (let b = 5; b < o.w - 2 && !bad; b += 5) if (a * a + b * b < (o.w - 3) ** 2) { const p = on(h * (o.w / 2 - a), f * (w.t / 2 + b)); bad = parts.some(q => { const { c, s } = turn(q), x = p.x - q.x, y = p.y - q.y; return Math.abs(x * c + y * s) < q.w / 2 - 1 && Math.abs(y * c - x * s) < q.d / 2 - 1 }) } if (bad) { hit.push('swing'); continue } }
    for (const k of [1, -1]) { const p = on(0, k * (w.t / 2 + 25)); if (parts.some(q => overlap({ ...p, w: o.w - 16, d: 50, rot }, q, -1))) { hit.push('way'); break } }
  }
  return hit
}

export type Verdict = { state: 'ok' | 'tight' | 'no'; /** The reasons, most important first. */ why: string[]; tips: string[]; rooms: Room[] }
const cm = (n: number) => Math.round(n) + ' cm', cap = (t: string) => t[0].toUpperCase() + t.slice(1)
/** Room to walk past, or to sit down at a table. A coffee table belongs close to a sofa. */
const CLOSE = ['coffee', 'coffeeR', 'coffeeW', 'coffeeT', 'drum', 'side', 'sideR', 'sideA', 'ottoman', 'tray'], TABLE = ['table', 'tableR', 'tableS', 'tableC', 'tableF'], SEAT = ['chair', 'chairR', 'chairW', 'chairD', 'chairY', 'bench', 'stool', 'task', 'taskC', 'swivel']
/** A chair pushed in under its table. */
const tucked = (a: Item, b: Item) => SEAT.includes(a.kind) && (TABLE.includes(b.kind) || b.kind === 'desk' || b.kind === 'deskW')
export function judge(L: Level, g: Graph, it: Item): Verdict {
  const parts = footprint(it), flat = !!DEF[it.kind]?.flat, rooms = flat ? [] : around(L, it), no: string[] = [], tight: string[] = [], tips: string[] = [], f = faceAt(g, it)
  if (!f && !parts.some(r => faceAt(g, r))) return { state: 'no', why: ['It is outside your home. Drag it into a room.'], tips, rooms: [] }
  if (L.walls.some(w => !w.open && parts.some(r => overlap(r, wallRect(w), -1.5))) || !parts.every(r => corners(r, -2).every(p => g.faces.some(f => inside(p, f.poly))))) no.push('It goes into a wall.')
  if (it.elev + it.h > L.height + .5) no.push(`It is taller than your ceiling (${cm(L.height)}).`)
  if (!flat) {
    const hit = L.items.filter(i => i.id !== it.id && stands(i) && i.elev < it.elev + it.h && it.elev < i.elev + i.h && !tucked(it, i) && !tucked(i, it) && footprint(i).some(a => parts.some(b => overlap(a, b, -1.5))))
    if (hit.length) no.push(`It overlaps ${[...new Set(hit.map(i => 'the ' + nameOf(i).toLowerCase()))].slice(0, 3).join(' and ')}.`)
    const d = doors(L, parts); if (d.includes('swing')) no.push('A door cannot open all the way.'); else if (d.length) no.push('It stands in front of a doorway.')
    if (TABLE.includes(it.kind)) { const t = rooms.filter(r => r.cm > 3 && r.cm < 75 && !(r.item && SEAT.includes(r.item.kind))); if (t.length) tight.push(`${cm(Math.min(...t.map(r => r.cm)))} on one side. Chairs need about 75 cm.`) }
    else if (!CLOSE.includes(it.kind)) { const t = rooms.filter(r => r.dir === 'front' && r.cm < (r.item && CLOSE.includes(r.item.kind) ? 30 : 60)).sort((a, b) => a.cm - b.cm)[0]; if (t && !no.some(n => /overlaps/.test(n))) tight.push(`${cm(t.cm)} in front, to ${t.to}. About ${t.item && CLOSE.includes(t.item.kind) ? 30 : 60} cm is comfortable.`) }
    if (it.kind.startsWith('bed') && it.w > 125) { const s = rooms.filter(r => r.dir === 'left' || r.dir === 'right'); if (s.length && Math.max(...s.map(r => r.cm)) < 60) tight.push('Less than 60 cm on both sides of the bed.') }
    const win = L.openings.find(o => { if (o.kind !== 'window' || it.elev + it.h <= (o.sill ?? 90) + 2) return false; const w = L.walls.find(w => w.id === o.wall); if (!w) return false; const n = dist(w.a, w.b) || 1, x = w.a.x + (w.b.x - w.a.x) * o.at / n, y = w.a.y + (w.b.y - w.a.y) * o.at / n; return parts.some(r => overlap({ x, y, w: o.w, d: w.t + 24, rot: wallRect(w).rot }, r)) }); if (win) tips.push('It is taller than the window sill, so it covers part of the window.')
  }
  return { state: no.length ? 'no' : tight.length ? 'tight' : 'ok', why: [...no, ...tight].map(cap), tips, rooms }
}
