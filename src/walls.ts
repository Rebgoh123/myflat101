import { rim, type Graph, analyse, clamp, dist, extent, inside, OPENING, overlap, project, uid, type Face, type Item, type Level, type Opening, type OpeningKind, type Pt, type Wall } from './model'
import { DEF } from './catalog'

/** Smallest useful width of each kind, in cm. */
export const LEAST: Record<OpeningKind, number> = { door: 60, sliding: 100, gap: 60, half: 30, window: 40 }
export const along = (w: Wall, t: number): Pt => { const n = dist(w.a, w.b) || 1; return { x: w.a.x + ((w.b.x - w.a.x) * t) / n, y: w.a.y + ((w.b.y - w.a.y) * t) / n } }
const find = (L: Level, id: string) => L.walls.find(w => w.id === id)

/** Where other walls meet this one: [from, to, middle] along it. */
function joints(L: Level, w: Wall) {
  const n = dist(w.a, w.b), out: [number, number, number][] = []
  for (const v of L.walls) {
    if (v.id === w.id || v.open) continue
    const m = dist(v.a, v.b) || 1, cross = Math.abs((v.b.x - v.a.x) * (w.b.y - w.a.y) - (v.b.y - v.a.y) * (w.b.x - w.a.x)) / (m * n || 1), pad = (v.t / 2) * cross, N = Math.ceil(m / 4); let lo = Infinity, hi = -Infinity
    for (let i = 0; i <= N; i++) { const h = project(along(v, (m * i) / N), w.a, w.b); if (h.d <= (w.t + v.t) / 2 + 1) { lo = Math.min(lo, h.t * n); hi = Math.max(hi, h.t * n) } }
    if (hi >= lo) out.push([lo - pad, hi + pad, (lo + hi) / 2])
  }
  return out
}
const free = (n: number, cuts: [number, number][]) => { const r: [number, number][] = []; let x = 0; for (const [a, b] of [...cuts].sort((p, q) => p[0] - q[0])) { if (a - x > 1) r.push([x, a]); x = Math.max(x, b) } if (n - x > 1) r.push([x, n]); return r }
/** Free lengths of a wall, between corners, joining walls and other openings. */
export function runs(L: Level, id: string, skip?: string): [number, number][] {
  const w = find(L, id); if (!w) return []
  return free(dist(w.a, w.b), [...joints(L, w).map(j => [j[0], j[1]] as [number, number]), ...L.openings.filter(o => o.wall === id && o.id !== skip).map(o => [o.at - o.w / 2, o.at + o.w / 2] as [number, number])])
}
const away = ([a, b]: [number, number], t: number) => Math.max(a - t, t - b, 0)
/** The free length at `at`, or the closest one with at least `least` cm. */
export const runAt = (L: Level, id: string, at: number, least = 1, skip?: string) => runs(L, id, skip).filter(r => r[1] - r[0] >= least).sort((p, q) => away(p, at) - away(q, at))[0] ?? null
/** Fits an opening near `at`. Null when nothing useful fits within reach. */
export function fit(L: Level, id: string, at: number, kind: OpeningKind, want = OPENING[kind].w, skip?: string) {
  if (find(L, id)?.open) return null; const r = runAt(L, id, at, LEAST[kind], skip); if (!r || away(r, at) > 60) return null
  const w = Math.min(want, r[1] - r[0]); return { at: clamp(at, r[0] + w / 2, r[1] - w / 2), w }
}
/** Sets a new width, growing towards whichever side has room. */
export function widen(L: Level, o: Opening, want: number) { const r = runAt(L, o.wall, o.at, 1, o.id); if (!r || away(r, o.at) > 0) return; const w = clamp(want, Math.min(LEAST[o.kind], r[1] - r[0]), r[1] - r[0]); o.w = w; o.at = clamp(o.at, r[0] + w / 2, r[1] - w / 2) }
export const shape = (L: Level, o: Opening, kind: OpeningKind) => { o.kind = kind; o.sill = OPENING[kind].sill; o.h = kind === 'half' ? L.height - o.sill : Math.min(OPENING[kind].h, L.height - o.sill); if (kind !== 'window') delete o.panels; if (kind !== 'half') delete o.glass }

/** The piece of wall that was clicked: from one joining wall to the next. */
export function part(L: Level, id: string, at: number): [number, number] | null {
  const w = find(L, id); if (!w) return null; const n = dist(w.a, w.b), J = joints(L, w)
  const r = free(n, J.map(j => [j[0], j[1]])).sort((p, q) => away(p, at) - away(q, at))[0]; if (!r) return null
  return [r[0] < 1 ? 0 : r[0], r[1] > n - 1 ? n : r[1]]
}
/** Would hacking here open up the outside of the building? Judged on the whole piece that would go, since the tip of an outside wall often touches a second room. Without a spot: is any of the wall outside? */
export function isOuter(L: Level, g: Graph, id: string, at?: number) { const P = at === undefined ? [0, 1e6] : part(L, id, at) ?? [at - 1, at + 1], long = rim(g).filter(e => e.wall.id === id).reduce((s, e) => s + Math.max(0, Math.min(e.to, P[1]) - Math.max(e.from, P[0])), 0); return long > Math.min(15, (P[1] - P[0]) / 2) }
/** Takes away just that piece. What is left keeps its doors and windows; pictures and shelves hung on the piece go too. */
export function hack(L: Level, id: string, at: number) {
  const w = find(L, id), p = w && part(L, id, at); if (!w || !p) return
  const n = dist(w.a, w.b), J = joints(L, w), mid = (x: number) => clamp(J.filter(j => x >= j[0] - 1 && x <= j[1] + 1).map(j => j[2])[0] ?? x, 0, n), A = p[0] > 0 ? mid(p[0]) : 0, B = p[1] < n ? mid(p[1]) : n
  L.items = L.items.filter(i => { if (i.lock || !DEF[i.kind].mount) return true; const h = project(i, w.a, w.b), t = h.t * n; return !(h.d < w.t / 2 + i.d / 2 + 6 && t > p[0] && t < p[1]) })
  const put: Wall[] = [], q = { a: along(w, A), b: along(w, B) }; let first = false
  if (A > 8) { put.push({ ...w, a: { ...w.a }, b: q.a }); first = true }
  if (n - B > 8) { const k = { ...w, id: first ? uid() : w.id, a: q.b, b: { ...w.b } }; put.push(k); for (const o of L.openings) if (o.wall === w.id && o.at > p[1] - 1) { o.wall = '>' + k.id; o.at -= B } }
  L.openings = L.openings.filter(o => o.wall !== w.id || (first && o.at < p[0] + 1)); for (const o of L.openings) if (o.wall[0] === '>') o.wall = o.wall.slice(1)
  L.walls = L.walls.filter(k => k.id !== w.id).concat(put)
}

/** Openings that run across each other, which old projects may still contain. */
export function clash(L: Level): Opening | null {
  for (const a of L.openings) for (const b of L.openings) if (a.id !== b.id && a.wall === b.wall && a.w >= b.w && Math.abs(a.at - b.at) < (a.w + b.w) / 2 - 1) return a
  return null
}
/** Shortens the larger of two crossing openings to the widest free length it already covers, or removes it if none is left. */
export function untangle(L: Level) {
  for (let i = 0; i < 40; i++) {
    const o = clash(L); if (!o) return
    const lo = o.at - o.w / 2, hi = o.at + o.w / 2, r = runs(L, o.wall, o.id).map(([a, b]) => [Math.max(a, lo), Math.min(b, hi)]).filter(r => r[1] - r[0] >= LEAST[o.kind]).sort((p, q) => q[1] - q[0] - p[1] + p[0])[0]
    if (r) { o.w = r[1] - r[0]; o.at = (r[0] + r[1]) / 2 } else L.openings = L.openings.filter(k => k.id !== o.id)
  }
}
/** Furniture standing in front of an opening. */
export function blockers(L: Level, o: Opening): Item[] {
  const w = find(L, o.wall); if (!w) return []
  const p = along(w, o.at), rot = (Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI, pass = o.kind === 'door' || o.kind === 'gap' || o.kind === 'sliding', R = { ...p, rot, w: Math.max(10, o.w - 12), d: w.t + (pass ? 60 : 24) }
  return L.items.filter(i => { const d = DEF[i.kind]; return i.kind !== 'boxup' && !i.make?.cols.some(c => c.cells.some(k => k.is === 'hidden')) && !d.flat && !d.lamp && !['curtain', 'blind', 'chair', 'stool'].includes(i.kind) && i.elev < o.sill + o.h && i.elev + i.h > o.sill + 12 && !(i.elev > 0 && !d.mount) && overlap(i, R) })
}

/** Sliding panels are all the same width, close to 95 cm each unless a number was chosen. */
export const panes = (o: Opening) => o.kind === 'sliding' ? clamp(o.panels ?? Math.round(o.w / 95), 2, Math.max(2, Math.floor(o.w / 45))) : o.panels ?? Math.max(1, Math.round(o.w / 60))
const touch = (a: Opening, b: Opening) => a.id !== b.id && a.wall === b.wall && a.kind === b.kind && Math.abs(a.at - b.at) < (a.w + b.w) / 2 + 6
/** Two sliding doors side by side, which should be one set. */
export const pair = (L: Level) => L.openings.find(a => a.kind === 'sliding' && L.openings.some(b => touch(a, b))) ?? null
/** Makes one opening of `id` and any of the same kind that touch it. */
export function join(L: Level, id: string) {
  for (;;) { const a = L.openings.find(o => o.id === id), b = a && L.openings.find(o => touch(a, o)); if (!a || !b) return; const lo = Math.min(a.at - a.w / 2, b.at - b.w / 2), hi = Math.max(a.at + a.w / 2, b.at + b.w / 2); a.at = (lo + hi) / 2; a.w = hi - lo; delete a.panels; L.openings = L.openings.filter(o => o !== b && o.id !== b.id) }
}
export const joinAll = (L: Level) => { for (let i = 0; i < 40; i++) { const o = pair(L); if (!o) return; join(L, o.id) } }

/** Moves a corner and every ordinary wall that ends there. Doors and windows keep their place in the room. */
function shift(L: Level, from: Pt, to: Pt) {
  const p = { ...from }
  for (const w of L.walls) if (!w.fixed) for (const k of ['a', 'b'] as const) if (dist(w[k], p) < 3) {
    const n = dist(w.a, w.b) || 1, u = { x: (w.b.x - w.a.x) / n, y: (w.b.y - w.a.y) / n }
    if (k === 'a') { const s = (to.x - w.a.x) * u.x + (to.y - w.a.y) * u.y; for (const o of L.openings) if (o.wall === w.id) o.at -= s }
    w[k] = { ...to }
  }
}
const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v))
const axis = (w: Wall): 'x' | 'y' | null => { const x = Math.abs(w.a.x - w.b.x), y = Math.abs(w.a.y - w.b.y), n = Math.hypot(x, y); return n < 12 ? null : x < n * .08 ? 'x' : y < n * .08 ? 'y' : null }
const span = (w: Wall, q: 'x' | 'y') => [Math.min(w.a[q], w.b[q]), Math.max(w.a[q], w.b[q])]
/** Structural walls running the same way that this wall continues. */
function beside(L: Level, w: Wall, any = false) {
  const k = axis(w); if (!k) return []; const q = k === 'x' ? 'y' : 'x', s = span(w, q), c = (w.a[k] + w.b[k]) / 2
  const n = dist(w.a, w.b), leads = (f: Wall) => f.fixed || any && !f.open && (f.t > w.t + 3 || Math.abs(f.t - w.t) <= 3 && dist(f.a, f.b) > n)
  return L.walls.filter(f => leads(f) && f.id !== w.id && axis(f) === k).filter(f => { const r = span(f, q), gap = Math.max(r[0] - s[1], s[0] - r[1]); return gap < 20 && gap > -20 && Math.abs((f.a[k] + f.b[k]) / 2 - c) < f.t / 2 + 4 })
}
/** Walls in one straight line, almost equally thick, get the same thickness, so no ledge shows where they meet. Structural walls decide, then the longer one. */
function level(L: Level) {
  for (let n = 0, ch = true; ch && n < 6; n++) { ch = false
    for (const w of L.walls) { const k = axis(w); if (!k || w.open || w.fixed) continue; const q = k === 'x' ? 'y' : 'x', s = span(w, q), c = (w.a[k] + w.b[k]) / 2, len = s[1] - s[0]
      const f = L.walls.filter(f => { if (f === w || f.open || axis(f) !== k || Math.abs(f.t - w.t) > 8 || Math.abs(f.t - w.t) < .05 || Math.abs((f.a[k] + f.b[k]) / 2 - c) > 2.5) return false; const r = span(f, q), gap = Math.max(r[0] - s[1], s[0] - r[1]); return gap < 5 && gap > -5 && (f.fixed || r[1] - r[0] > len) }).sort((a, b) => +!!b.fixed - +!!a.fixed || dist(b.a, b.b) - dist(a.a, a.b))[0]
      if (f) { w.t = f.t; ch = true } } }
}
/** Squares up walls that lean slightly, and sets a wall flush with the structural wall it continues. Structural walls never move. */
export function straighten(L: Level, only?: string) {
  level(L); const rooms = analyse(L).faces.length, done = new Set<string>()
  const aim = (w: Wall, k: 'x' | 'y') => { const c = (w.a[k] + w.b[k]) / 2, T = beside(L, w, true).flatMap(f => { const m = (f.a[k] + f.b[k]) / 2, e = (f.t - w.t) / 2; return [m, m - e, m + e] }).filter(v => Math.abs(v - c) < 5).sort((a, b) => Math.abs(a - c) - Math.abs(b - c)); return T[0] }
  const todo = L.walls.filter(w => !w.fixed && !w.open && (!only || w.id === only) && axis(w)).map(w => ({ w, k: axis(w)! })).sort((a, b) => Math.abs(b.w.t - a.w.t) > 3 ? b.w.t - a.w.t : dist(b.w.a, b.w.b) - dist(a.w.a, a.w.b))
  for (const { w, k } of todo) {
    const to = aim(w, k) as number | undefined
    // A crossing structural wall still meets this one after a nudge of up to 2.5 cm.
    const c = to ?? (w.a[k] + w.b[k]) / 2, held = L.walls.filter(f => f.id !== w.id && (f.fixed || done.has(f.id) && axis(f) === k)).flatMap(f => [f.a, f.b]).filter(p => dist(p, w.a) < 3 || dist(p, w.b) < 3).map(p => ({ p, v: p[k] })).filter(h => to === undefined || Math.abs(h.v - c) > 2.5 || L.walls.some(f => f.id !== w.id && axis(f) === k && (f.fixed || done.has(f.id)) && (dist(f.a, h.p) < .01 || dist(f.b, h.p) < .01))).map(h => h.v)
    if (held.length && Math.max(...held) - Math.min(...held) > .1) continue
    const t = held[0] ?? to ?? (w.a[k] + w.b[k]) / 2; done.add(w.id); if (Math.abs(w.a[k] - t) < .05 && Math.abs(w.b[k] - t) < .05) continue
    const mid = L.walls.filter(v => !v.fixed && v.id !== w.id && axis(v) !== k).flatMap(v => [v.a, v.b]).filter(p => project(p, w.a, w.b).d < 3 && dist(p, w.a) >= 3 && dist(p, w.b) >= 3).map(p => ({ ...p }))
    // If moving this one would open up a room, only this one stays as it was.
    const was = copy({ w: L.walls.map(v => ({ id: v.id, a: v.a, b: v.b })), o: L.openings.map(o => ({ id: o.id, at: o.at })) })
    for (const p of [{ ...w.a }, { ...w.b }, ...mid]) shift(L, p, { ...p, [k]: t })
    if (analyse(L).faces.length < rooms) { for (const q of was.w) Object.assign(find(L, q.id)!, q); for (const q of was.o) L.openings.find(o => o.id === q.id)!.at = q.at }
  }
}
/** The wall most visibly out of line, if any. */
export function crooked(L: Level): Wall | null {
  const c = copy({ walls: L.walls, openings: L.openings, rooms: L.rooms }) as Level; straighten(c); let best: Wall | null = null, m = .6
  L.walls.forEach((w, i) => { const v = c.walls[i], d = Math.max(dist(w.a, v.a), dist(w.b, v.b)); if (axis(w) && d > m) { m = d; best = w } }); return best
}
/** The thicker structural wall this one could grow to match. */
export const thicker = (L: Level, id: string) => { const w = find(L, id); return w && !w.fixed && !w.open ? beside(L, w).find(f => f.t > w.t + 1) ?? null : null }
/** Builds a thin wall out to the full thickness of the structural wall it continues, so both faces run straight through. */
export function match(L: Level, id: string) {
  const w = find(L, id), f = thicker(L, id), k = w && axis(w); if (!w || !f || !k) return
  const q = k === 'x' ? 'y' : 'x', c = (f.a[k] + f.b[k]) / 2, s = span(w, q)
  for (const i of L.items) { if (i.lock || DEF[i.kind].flat || DEF[i.kind].lamp) continue
    const r = (i.rot * Math.PI) / 180, C = Math.abs(Math.cos(r)), S = Math.abs(Math.sin(r)), ex = (i.w * C + i.d * S) / 2, ey = (i.w * S + i.d * C) / 2, h = k === 'x' ? ex : ey, l = k === 'x' ? ey : ex, side = i[k] > (w.a[k] + w.b[k]) / 2 ? 1 : -1
    if (i[q] + l > s[0] && i[q] - l < s[1] && (i[k] - c) * side < f.t / 2 + h) i[k] = c + side * (f.t / 2 + h) }
  for (const p of [{ ...w.a }, { ...w.b }]) shift(L, p, { ...p, [k]: c })
  w.t = f.t; L.walls = L.walls.filter(v => dist(v.a, v.b) > 4 || L.openings.some(o => o.wall === v.id))
  for (const o of L.openings) { const r = runAt(L, o.wall, o.at, 1, o.id); if (r && !find(L, o.wall)?.fixed && (o.at - o.w / 2 < r[0] - .5 || o.at + o.w / 2 > r[1] + .5) && away(r, o.at) < 30) { o.w = Math.min(o.w, r[1] - r[0]); o.at = clamp(o.at, r[0] + o.w / 2, r[1] - o.w / 2) } }
}

// ---------- areas without a wall between them
/** The first real wall met from a point, and how far away it is. */
function reach(L: Level, p: Pt, u: Pt): { p: Pt; d: number } | null {
  let best: { p: Pt; d: number } | null = null
  for (const w of L.walls) { if (w.open) continue
    const v = { x: w.b.x - w.a.x, y: w.b.y - w.a.y }, den = u.x * v.y - u.y * v.x, n = Math.hypot(v.x, v.y); if (Math.abs(den) < n * 1e-3) continue
    const e = { x: w.a.x - p.x, y: w.a.y - p.y }, t = (e.x * v.y - e.y * v.x) / den, s = (e.x * u.y - e.y * u.x) / den
    if (t > 1 && s * n > -2 && s * n < n + 2 && (!best || t < best.d)) best = { d: t, p: { x: p.x + u.x * t, y: p.y + u.y * t } } }
  return best
}
const held = (L: Level, p: Pt) => L.walls.some(w => !w.open && project(p, w.a, w.b).d < 2.5)
/** Runs a dividing line on to the nearest walls, so the two areas always stay closed. */
export function settle(L: Level, id: string) {
  const w = find(L, id); if (!w) return; L.walls = L.walls.filter(v => v.open !== id || v.id === id)
  for (const k of ['a', 'b'] as const) { if (held(L, w[k])) continue
    const o = w[k === 'a' ? 'b' : 'a'], n = dist(w.a, w.b) || 1, u = { x: (w[k].x - o.x) / n, y: (w[k].y - o.y) / n }, on = reach(L, w[k], u), side = [{ x: -u.y, y: u.x }, { x: u.y, y: -u.x }].map(q => reach(L, w[k], q)).filter(q => !!q).sort((a, b) => a!.d - b!.d)[0]
    if (on && (on.d < 60 || !side)) w[k] = on.p; else if (side) L.walls.push({ id: uid(), a: { ...w[k] }, b: side.p, t: 1, open: id }) }
}
export const settleAll = (L: Level) => { for (const w of L.walls.filter(w => w.open === w.id)) if (find(L, w.id)) { const legs = L.walls.filter(v => v.open === w.id && v.id !== w.id); if ([w.a, w.b].some(p => !held(L, p) && !legs.some(v => dist(v.a, p) < 3 || dist(v.b, p) < 3)) || legs.some(v => ![v.a, v.b].some(p => held(L, p)))) settle(L, w.id) } }
export const merge = (L: Level, id: string) => { const w = find(L, id); if (w?.open) L.walls = L.walls.filter(v => v.open !== w.open) }
/** Divides a room at its narrowest sensible place, keeping clear of furniture and doors. */
export function split(L: Level, face: Face, /** Two places that must end up in different areas: the kitchen, then the living room. */ apart?: [Pt, Pt]): string | null {
  const P = face.poly, n = P.length, S = P.reduce((s, p, i) => { const q = P[(i + 1) % n]; return s + p.x * q.y - q.x * p.y }, 0) > 0 ? 1 : -1, V = P.filter((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n]; return ((p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x)) * S < -1 })
  const C: Pt[][] = [], U = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]
  for (const p of V) { for (const q of V) if (p !== q) C.push(Math.abs(p.x - q.x) < 2 || Math.abs(p.y - q.y) < 2 ? [p, q] : [p, { x: q.x, y: p.y }, q]); for (const u of U) { const r = reach(L, { x: p.x + u.x * 3, y: p.y + u.y * 3 }, u); if (r) C.push([p, r.p]) } }
  for (const f of [.4, .5, .6]) { const e = extent(P), m = { x: e.x0 + (e.x1 - e.x0) * f, y: e.y0 + (e.y1 - e.y0) * f }; for (const [q, u, v] of [[{ x: m.x, y: face.label.y }, U[2], U[3]], [{ x: face.label.x, y: m.y }, U[0], U[1]]] as const) { const a = inside(q, P) && reach(L, q, u), b = a && reach(L, q, v); if (a && b) C.push([a.p, b.p]) } }
  const before = analyse(L).faces.length; let best: Wall[] | null = null, low = Infinity
  for (const c of C) {
    let len = 0, clear = true, hit = 0; const seen = new Set<string>()
    for (let i = 0; i + 1 < c.length; i++) { const l = dist(c[i], c[i + 1]); len += l; for (let t = 5; t < l - 4; t += 8) { const p = { x: c[i].x + ((c[i + 1].x - c[i].x) * t) / l, y: c[i].y + ((c[i + 1].y - c[i].y) * t) / l }; if (!inside(p, P)) { clear = false; break } for (const o of L.items) if (!DEF[o.kind].flat && !DEF[o.kind].lamp && o.elev < 60 && !seen.has(o.id) && overlap({ ...p, w: 4, d: 4, rot: 0 }, o)) { seen.add(o.id); hit++ } } }
    if (!clear || len < 60) continue
    for (const p of [c[0], c[c.length - 1]]) for (const o of L.openings) { const w = find(L, o.wall); if (w && dist(along(w, o.at), p) < o.w / 2 + 5) hit += 2 }
    const segs = c.slice(1).map((q, i) => ({ id: uid(), a: { ...c[i] }, b: { ...q }, t: 1, open: '' } as Wall)).filter(w => dist(w.a, w.b) > 4), main = [...segs].sort((a, b) => dist(b.a, b.b) - dist(a.a, a.b))[0]; if (!main) continue; for (const w of segs) w.open = main.id
    const g = analyse({ walls: [...L.walls, ...segs], rooms: [] }), F = g.faces.filter(f => inside(f.label, P)).map(f => f.area); if (g.faces.length !== before + 1 || F.length !== 2 || Math.min(...F) < Math.max(25000, apart ? 0 : face.area * .2)) continue; if (apart && g.faces.some(f => inside(apart[0], f.poly) && inside(apart[1], f.poly))) continue
    const cook = apart ? g.faces.find(f => inside(apart[0], f.poly))?.area ?? 0 : 0, s = len + (apart ? Math.max(0, cook / 1e4 - 16) * 40 : 250 * Math.abs(F[0] - F[1]) / face.area) + 90 * hit + 40 * (c.length - 2); if (s < low) { low = s; best = segs }
  }
  if (!best) return null; L.walls.push(...best); return best[0].open!
}
/** After a dividing line moves: keeps it inside its room and each area's name with its area. False when the new place is impossible. */
export function moved(L: Level, id: string, was: Wall[]): boolean {
  settle(L, id); const w = find(L, id), v = was.find(q => q.id === id); if (!w || !v) return false
  const mid = (q: Wall) => ({ x: (q.a.x + q.b.x) / 2, y: (q.a.y + q.b.y) / 2 }), home = analyse({ walls: L.walls.filter(q => !q.open), rooms: [] }).faces.find(f => inside(mid(v), f.poly)); if (!home || !inside(mid(w), home.poly)) return false
  const old = analyse({ walls: was, rooms: L.rooms }), now = analyse({ walls: L.walls, rooms: [] }); if (now.faces.length < old.faces.length) return false
  const mine = now.faces.filter(f => inside(f.label, home.poly)); if (mine.some(f => f.area < 15000)) return false
  const e = extent(home.poly), pts: Pt[] = []; for (let x = e.x0 + 7; x < e.x1; x += 15) for (let y = e.y0 + 7; y < e.y1; y += 15) if (inside({ x, y }, home.poly)) pts.push({ x, y })
  const pairs = mine.flatMap(f => old.faces.filter(o => o.room && inside(o.label, home.poly)).map(o => ({ f, o, n: pts.filter(p => inside(p, f.poly) && inside(p, o.poly)).length }))).sort((a, b) => b.n - a.n), F = new Set<Face>(), R = new Set<string>()
  for (const { f, o } of pairs) if (!F.has(f) && !R.has(o.room!.id)) { F.add(f); R.add(o.room!.id); const r = L.rooms.find(r => r.id === o.room!.id)!; r.x = f.label.x; r.y = f.label.y }
  return true
}

/** A thin wall that touches no room is not part of the home: a ledge, a planter or a stray line. Black walls always stay, and nothing goes unless every door and window is on a room, as a room that was not closed would lose its walls. */
export function offHome(L: Pick<Level, 'walls' | 'openings' | 'rooms'>) {
  const F = analyse(L).faces, W = new Map(L.walls.map(w => [w.id, w])); if (F.length < 3) return
  const near = (w: Wall, m: number) => { const n = dist(w.a, w.b) || 1, x = (w.b.x - w.a.x) / n, y = (w.b.y - w.a.y) / n, o = w.t / 2 + 4; return [1, -1].some(z => { const p = { x: w.a.x + x * m - y * o * z, y: w.a.y + y * m + x * o * z }; return F.some(f => inside(p, f.poly)) }) }
  if (!L.openings.every(o => W.has(o.wall) && near(W.get(o.wall)!, o.at))) return
  L.walls = L.walls.filter(w => {
    if (w.fixed || w.open || L.openings.some(o => o.wall === w.id)) return true
    const n = dist(w.a, w.b), at: number[] = []; for (let m = 2; m < n; m += 4) if (near(w, m)) at.push(m); if (!at.length) return n < 25
    const from = at[0], to = at[at.length - 1], a = { ...w.a }, on = (m: number) => ({ x: a.x + ((w.b.x - a.x) * m) / n, y: a.y + ((w.b.y - a.y) * m) / n }), B = on(to + 2), A = on(from - 2)
    if (n - to > 27) w.b = B; if (from > 27) w.a = A; return true
  })
}
