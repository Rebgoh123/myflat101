import { clamp, corners, dist, faceAt, overlap, uid, unit, type Cut, type Graph, type Item, type Leaf, type Level, type Pt } from './model'
import { runs, type Run } from './faces'
import { DEF } from './catalog'

/** Openings of a box-up, kept inside it. Centimetres from its bottom left, seen from the front. */
export function cutsOf(it: Pick<Item, 'w' | 'h' | 'cuts'>): Cut[] {
  if (!Array.isArray(it.cuts)) return []
  return it.cuts.filter(c => c && [c.x, c.y, c.w, c.h].every(Number.isFinite)).map(c => { const w = clamp(c.w, 5, it.w), h = clamp(c.h, 5, it.h); return { ...c, w, h, x: clamp(c.x, 0, it.w - w), y: clamp(c.y, 0, it.h - h) } })
}
export type Cell = { x0: number; x1: number; y0: number; y1: number }
/** What is left of a W by H front once the openings are taken out, as upright blocks. */
export function cells(W: number, H: number, cuts: Cell[]): Cell[] {
  const X = [...new Set([0, W, ...cuts.flatMap(c => [c.x0, c.x1])])].sort((a, b) => a - b).filter((x, i, A) => !i || x - A[i - 1] > 1e-4), out: Cell[] = []; let was: Cell[] = []
  for (let i = 1; i < X.length; i++) {
    const m = (X[i] + X[i - 1]) / 2, now: Cell[] = []; let y = 0
    for (const c of cuts.filter(c => c.x0 < m && c.x1 > m).sort((a, b) => a.y0 - b.y0)) { if (c.y0 > y + 1e-4) now.push({ x0: X[i - 1], x1: X[i], y0: y, y1: c.y0 }); y = Math.max(y, c.y1) }
    if (y < H - 1e-4) now.push({ x0: X[i - 1], x1: X[i], y0: y, y1: H })
    was = now.map(c => { const k = was.find(w => Math.abs(w.y0 - c.y0) + Math.abs(w.y1 - c.y1) < 1e-4); if (k) { k.x1 = c.x1; return k } out.push(c); return c })
  }
  return out
}
export const clash = (cuts: Cut[], c: Cut) => cuts.some(k => k.id !== c.id && k.x < c.x + c.w - .1 && c.x < k.x + k.w - .1 && k.y < c.y + c.h - .1 && c.y < k.y + k.h - .1)

/** Rounded front corners, as a radius for each end. */
export function bends(it: Pick<Item, 'w' | 'd' | 'curve' | 'bend' | 'oval'>): [number, number] { if (it.bend === 0) return [0, 0]; const r = clamp(it.bend ?? 18, 2, it.oval ? Math.max(2, it.curve === 'both' ? it.w / 2 : it.w - 2) : Math.min(it.d, it.w / 2)); return [it.curve === 'left' || it.curve === 'both' ? r : 0, it.curve === 'right' || it.curve === 'both' ? r : 0] }
/** One part of a cabinet front, in cm from the bottom left. `part` is the block it belongs to, `curve` the rounded end it follows, `tiny` a filler too small to open. */
export type Panel = { x0: number; x1: number; y0: number; y1: number; part: number; curve: -1 | 0 | 1; tiny: boolean; is: 'door' | 'drawer' | 'open' | 'fixed'; hinge: 'left' | 'right'; n: number; rail: boolean; racks?: number; bare?: boolean; /** Where the drawers of a tall part stop. A door closes the rest. */ deck: number }
type Front = Pick<Item, 'w' | 'h' | 'd' | 'cuts' | 'curve' | 'bend' | 'top' | 'seams' | 'doors' | 'leaves' | 'span' | 'rows' | 'oval'>
/** Every part of a box-up with cabinet doors: what opens, and from which side. */
export function panels(it: Front): Panel[] {
  const W = it.w, H = it.h, [bl, br] = bends(it), top = H - (it.top ?? 0), seams = (Array.isArray(it.seams) ? it.seams : []).filter(Number.isFinite).map(x => it.span ? x * W / it.span : x), out: Panel[] = []
  const parts = cells(W, H, cutsOf(it).map(c => ({ x0: c.x, x1: c.x + c.w, y0: c.y, y1: c.y + c.h })))
    .flatMap(e => { const X = [e.x0, ...[bl, W - br].filter(x => x > e.x0 + .1 && x < e.x1 - .1), e.x1]; return X.slice(1).map((x, i) => ({ ...e, x0: X[i], x1: x })) })
    .flatMap(e => it.top && e.y0 < 5 && e.y0 < top - 15 && e.y1 > top + 10 ? [{ ...e, y1: top }, { ...e, y0: top }] : [e])
    .flatMap(e => { const X = [e.x0, ...seams.filter(x => x > e.x0 + 2 && x < e.x1 - 2).sort((a, b) => a - b), e.x1]; return X.slice(1).map((x, i) => ({ ...e, x0: X[i], x1: x })) })
  parts.forEach((e, part) => {
    const w = e.x1 - e.x0, m = (e.x0 + e.x1) / 2, curve = m < bl ? -1 : m > W - br ? 1 : 0, tiny = w <= 16 || e.y1 - e.y0 <= 16 || !!curve && w < 12, n = curve ? 1 : Math.max(1, Math.round(seams.length ? 1 : it.doors ? it.doors * w / W : w / 50))
    for (let i = 0; i < n; i++) out.push({ ...e, x0: e.x0 + w * i / n, x1: e.x0 + w * (i + 1) / n, part, curve, tiny, is: curve || tiny ? 'fixed' : 'door', hinge: curve > 0 || !curve && !(i % 2) ? 'left' : 'right', n: 3, rail: false, deck: e.y1 })
  })
  let part = parts.length; for (const r of Array.isArray(it.rows) ? it.rows : []) { const k = r ? out.findIndex(p => !p.tiny && r.x * W > p.x0 && r.x * W < p.x1 && r.y > p.y0 + LEAST - .5 && r.y < p.y1 - LEAST + .5) : -1; if (k < 0) continue; const p = out[k]; out.splice(k, 1, { ...p, y1: r.y, deck: r.y, part: part++ }, { ...p, y0: r.y, part: part++ }) }
  for (const l of Array.isArray(it.leaves) ? it.leaves : []) { const p = l && out.find(p => !p.tiny && holds(p, l.x * W, l.y * H)); if (!p) continue
    if (l.is && !(p.curve && l.is === 'drawer')) p.is = l.is; if (l.hinge === 'left' || l.hinge === 'right') p.hinge = l.hinge; p.n = clamp(Math.round(l.n ?? 3) || 3, 1, 8); p.rail = !!l.rail; p.bare = !!l.bare && p.is === 'door' && !p.curve; if (p.bare) p.rail = false; if (Number.isFinite(l.racks)) p.racks = clamp(Math.round(l.racks!), 0, 9); const h = p.y1 - p.y0; if (p.is === 'drawer' && h > 150) p.deck = p.y0 + Math.min(p.n * 24 + 8, h * .6) }
  // A hole between two parts stays a hole, however big it gets.
  const level = (p: Panel, y: number) => it.rows!.some(r => r && Math.abs(r.y - y) < .2 && r.x * W > p.x0 && r.x * W < p.x1); if (Array.isArray(it.rows)) for (const p of out) if (p.is === 'open' && p.racks === undefined && level(p, p.y0) && level(p, p.y1)) p.racks = 0
  return out
}
const holds = (p: Panel, x: number, y: number) => x >= p.x0 && x <= p.x1 && y >= p.y0 && y <= p.y1
/** The part at a point on the front, in cm. In front of the piece, it is the open door that reaches out there. */
export function panelAt(it: Front & { ajar?: boolean }, x: number, y: number, out = 0): Panel | null {
  const P = panels(it).filter(p => !p.tiny); if (it.ajar && out > 3) { const D = P.filter(p => p.is === 'door' && y >= p.y0 && y <= p.y1).map(p => ({ p, d: Math.abs(x - (p.hinge === 'left' ? p.x0 : p.x1)) + ((p.hinge === 'left' ? x < p.x0 : x > p.x1) ? 1 : 0) })).sort((a, b) => a.d - b.d)[0]; if (D && D.d < 12) return D.p }
  return P.find(p => holds(p, clamp(x, .1, it.w - .1), clamp(y, .1, it.h - .1))) ?? null
}
/** The smallest door someone can make, in cm. */
export const LEAST = 17
const near = (a: number, b: number) => Math.abs(a - b) < .2
/** The upright lines between doors that can be moved, in cm from the left. Ends, curves and openings stay where they are. */
export function lines(it: Front): number[] { const [bl, br] = bends(it), stay = [0, it.w, ...(bl ? [bl] : []), ...(br ? [it.w - br] : []), ...cutsOf(it).flatMap(c => [c.x, c.x + c.w])], out: number[] = []; for (const x of panels(it).filter(p => !p.curve).flatMap(p => [p.x0, p.x1]).sort((a, b) => a - b)) if (!stay.some(s => near(s, x)) && !out.some(o => near(o, x))) out.push(x); return out }
const edges = (it: Front) => { const out: number[] = []; for (const x of panels(it).flatMap(p => [p.x0, p.x1]).sort((a, b) => a - b)) if (!out.some(o => near(o, x))) out.push(x); return out }
type Look = Pick<Panel, 'is' | 'hinge' | 'n' | 'rail' | 'racks' | 'bare'>
/** Where to remember a part, as a share of the width. A curved end keeps its size when the piece grows, so it is held by its outer edge. */
const spot = (it: Front, x0: number, x1: number) => { const [l, r] = bends(it), m = (x0 + x1) / 2; return l && m < l ? .001 : r && m > it.w - r ? .999 : m / it.w }
/** Writes down what every part is, so nothing changes its mind when the sizes do. */
const keep = (it: Item, of: (p: Panel, i: number) => Look) => { it.leaves = []; it.leaves = panels(it).flatMap((p, i) => { if (p.tiny) return []; const q = of(p, i); return [{ x: spot(it, p.x0, p.x1), y: (p.y0 + p.y1) / 2 / it.h, is: q.is, hinge: q.hinge, n: q.n, ...(q.rail ? { rail: true } : {}), ...(q.racks === undefined ? {} : { racks: q.racks }), ...(q.bare ? { bare: true } : {}) }] }) }
const under = (P: Panel[], p: Panel) => { const x = (p.x0 + p.x1) / 2, y = (p.y0 + p.y1) / 2; return P.find(q => holds(q, x, y)) ?? p }
const seam = (it: Item, X: number[]) => { X = X.sort((a, b) => a - b); if (X.length) { it.seams = X; it.span = it.w } else { delete it.seams; delete it.span; it.doors = 1 } }
/** Which two upright lines each level line sits between. */
const between = (it: Item, E: number[]) => (it.rows ?? []).map(r => E.findIndex((q, i) => r.x * it.w > q && r.x * it.w < E[i + 1]))
/** After upright lines moved: level lines stay between the same two (`Z` is where those are now), and every door stays what it was. */
const follow = (it: Item, P: Panel[], at: number[], Z: number[] | null) => { if (it.rows && Z) it.rows = it.rows.map((r, i) => at[i] < 0 ? r : { ...r, x: spot(it, Z[at[i]], Z[at[i] + 1]) }); it.leaves = []; const same = panels(it).length === P.length; keep(it, (p, i) => same ? P[i] : under(P, p)) }
/** Moves the upright line at `from` to `to`: one door gets bigger and its neighbour smaller. */
export function moveLine(it: Item, from: number, to: number) {
  const P = panels(it), X = lines(it), E = edges(it), k = X.findIndex(x => near(x, from)), e = E.findIndex(x => near(x, from)); if (k < 0 || e < 1) return
  const lo = E[e - 1] + LEAST, hi = E[e + 1] - LEAST; if (hi < lo) return; const x = clamp(to, lo, hi), at = between(it, E)
  seam(it, X.map((q, i) => i === k ? x : q)); follow(it, P, at, E.map((q, i) => i === e ? x : q))
}
/** How wide a part can be, and the line that moves to make it so. */
export function widths(it: Front, p: Panel) { const X = lines(it), E = edges(it), r = X.find(x => near(x, p.x1)), l = X.find(x => near(x, p.x0)), line = r ?? l; if (line === undefined || p.curve) return null; const e = E.findIndex(x => near(x, line)), max = r !== undefined ? E[e + 1] - LEAST - p.x0 : p.x1 - E[e - 1] - LEAST; return { line, right: r !== undefined, max } }
export function setWidth(it: Item, p: Panel, w: number) { const q = widths(it, p); if (q) moveLine(it, q.line, q.right ? p.x0 + w : p.x1 - w) }
/** Two doors side by side in the place of one, opening like a pair. */
export function splitSide(it: Item, p: Panel) {
  const P = panels(it), m = (p.x0 + p.x1) / 2, X = lines(it), W = it.w; seam(it, [...X, m]); if (it.rows) it.rows = it.rows.flatMap(r => r.x * W > p.x0 && r.x * W < p.x1 ? [{ ...r, x: (p.x0 + m) / 2 / W }, { ...r, x: (m + p.x1) / 2 / W }] : [r])
  keep(it, q => ({ ...under(P, q), ...(near(q.x1, m) ? { hinge: 'left' as const } : near(q.x0, m) ? { hinge: 'right' as const } : {}) }))
}
/** A smaller door above, a bigger one below. */
export function splitUp(it: Item, p: Panel) { const P = panels(it); seam(it, lines(it)); it.rows = [...(it.rows ?? []), { x: spot(it, p.x0, p.x1), y: Math.round(clamp(p.y0 + (p.y1 - p.y0) * .68, p.y0 + LEAST, p.y1 - LEAST)) }]; keep(it, q => under(P, q)) }
const rowAt = (it: Item, p: Panel, y: number) => (it.rows ?? []).findIndex(r => near(r.y, y) && r.x * it.w > p.x0 && r.x * it.w < p.x1)
/** The level line above or below a part, if there is one to move. */
export function heights(it: Item, p: Panel) { const a = rowAt(it, p, p.y1), b = rowAt(it, p, p.y0), k = a >= 0 ? a : b; if (k < 0) return null; const up = a >= 0, next = panels(it).find(q => near(q.x0, p.x0) && near(q.x1, p.x1) && (up ? near(q.y0, p.y1) : near(q.y1, p.y0))); return { k, up, max: p.y1 - p.y0 + (next ? next.y1 - next.y0 - LEAST : 0) } }
export function moveRow(it: Item, k: number, y: number) {
  const P = panels(it), r = it.rows![k], a = P.find(q => near(q.y1, r.y) && r.x * it.w > q.x0 && r.x * it.w < q.x1), b = P.find(q => near(q.y0, r.y) && r.x * it.w > q.x0 && r.x * it.w < q.x1); if (!a || !b) return
  it.rows = it.rows!.map((q, i) => i === k ? { ...q, y: clamp(y, a.y0 + LEAST, b.y1 - LEAST) } : q); it.leaves = []; const same = panels(it).length === P.length; keep(it, (p, i) => same ? P[i] : under(P, p))
}
export function setHeight(it: Item, p: Panel, h: number) { const q = heights(it, p); if (q) moveRow(it, q.k, q.up ? p.y0 + h : p.y1 - h) }
/** Makes one big door out of this one and the one beside it, or above or below it. */
export function join(it: Item, p: Panel, way: 'side' | 'up') {
  const P = panels(it), like = (q: Panel): Look => q.x0 < p.x0 + .3 && q.x1 > p.x1 - .3 && q.y0 < p.y0 + .3 && q.y1 > p.y1 - .3 ? p : under(P, q)
  if (way === 'up') { const q = heights(it, p); if (!q) return; it.rows = it.rows!.filter((_, i) => i !== q.k); keep(it, like); return }
  const q = widths(it, p); if (!q) return; const E = edges(it), e = E.findIndex(x => near(x, q.line)), [a, b] = q.right ? [E[e], E[e + 1]] : [E[e - 1], E[e]]
  if (it.rows) it.rows = it.rows.filter(r => !(r.x * it.w > a && r.x * it.w < b)); seam(it, lines(it).filter(x => !near(x, q.line))); keep(it, like)
}
/** Takes one door away. The smaller door beside it, or the one above or below, stays as it is and fills the space. Returns a point on that door. */
export function dropPart(it: Item, p: Panel): [number, number] | null {
  const P = panels(it), E = edges(it), X = lines(it), h = heights(it, p); let to: Panel | undefined
  if (h) { to = P.find(q => near(q.x0, p.x0) && near(q.x1, p.x1) && (h.up ? near(q.y0, p.y1) : near(q.y1, p.y0))); if (!to) return null; it.rows = it.rows!.filter((_, i) => i !== h.k); keep(it, q => holds(q, (p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2) ? to! : under(P, q)); return [(to.x0 + to.x1) / 2, (to.y0 + to.y1) / 2] }
  if (p.curve) return null
  const side = [p.x0, p.x1].flatMap((x, right) => { const line = X.find(q => near(q, x)), e = E.findIndex(q => near(q, x)); return line === undefined ? [] : [{ line, a: right ? E[e] : E[e - 1], b: right ? E[e + 1] : E[e] }] }).sort((a, b) => a.b - a.a - b.b + b.a)[0]; if (!side) return null
  const mid = (side.a + side.b) / 2, lo = Math.min(p.x0, side.a), hi = Math.max(p.x1, side.b); it.rows = it.rows?.map(r => r.x * it.w > side.a && r.x * it.w < side.b ? { ...r, x: (lo + hi) / 2 / it.w } : r); seam(it, X.filter(x => x !== side.line))
  keep(it, q => { const m = (q.x0 + q.x1) / 2; return m > lo && m < hi ? P.find(k => holds(k, mid, (q.y0 + q.y1) / 2)) ?? under(P, q) : under(P, q) }); return [(lo + hi) / 2, (p.y0 + p.y1) / 2]
}
/** Everything the size of a part is made of. */
export const SIZES = ['seams', 'span', 'rows', 'leaves', 'doors', 'bend', 'oval', 'curve'] as const
/** Puts the sizes of one version of a piece onto another. */
export const resize = (to: Item, from: Pick<Item, typeof SIZES[number]>) => { for (const k of SIZES) if (from[k] === undefined) delete to[k]; else (to as any)[k] = structuredClone(from[k]) }
/** How wide a curved end can be before the door beside it gets too small. */
export function curveMax(it: Front) { const [l, r] = bends(it), now = Math.max(l, r), N = panels(it).filter(p => !p.curve && (l && near(p.x0, l) || r && near(p.x1, it.w - r))), room = N.map(p => (p.x1 - p.x0 - LEAST) / (l && r && near(p.x0, l) && near(p.x1, it.w - r) ? 2 : 1)); return Math.max(now, now + (room.length ? Math.min(...room) : 0)) }
/** Makes the curved end wider or narrower. Only the door beside it changes with it. */
export function moveCurve(it: Item, to: number) {
  const P = panels(it), X = lines(it), E = edges(it), w = clamp(to, 2, curveMax(it)), at = between(it, E)
  seam(it, X); it.bend = w; if (w > Math.min(it.d, it.w / 2)) it.oval = true; else delete it.oval
  const Z = edges(it); follow(it, P, at, Z.length === E.length ? Z : null)
}
/** Turns a curved end into an ordinary straight part with a door. */
export function squareEnd(it: Item, side: -1 | 1) {
  const P = panels(it), [l, r] = bends(it), x = side < 0 ? l : it.w - r, X = lines(it), n = it.rows; if (it.curve === 'both') it.curve = side < 0 ? 'right' : 'left'; else delete it.curve
  seam(it, [...X, x]); it.rows = n?.map(q => (side < 0 ? q.x * it.w < l : q.x * it.w > it.w - r) ? { ...q, x: (side < 0 ? l / 2 : it.w - r / 2) / it.w } : q); if (!it.rows) delete it.rows
  keep(it, q => { const o = under(P, q); return o.curve && o.is === 'fixed' ? { ...o, is: 'door', hinge: side < 0 ? 'left' : 'right' } : o })
}
/** Whether a part is an open hole with something above and below it. */
export const isHole = (it: Item, p: Panel) => p.is === 'open' && rowAt(it, p, p.y1) >= 0 && rowAt(it, p, p.y0) >= 0
export const canHole = (p: Panel) => p.y1 - p.y0 >= LEAST * 3 + 1
/** An open hole through the middle of a part, for display, with the part going on above and below it. */
export function makeHole(it: Item, p: Panel): [number, number] | null {
  if (!canHole(p)) return null; const P = panels(it), h = p.y1 - p.y0, gap = Math.round(clamp(h * .18, LEAST, 45)), lo = clamp(Math.round(p.y0 + h * .48 - gap / 2), p.y0 + LEAST, p.y1 - LEAST - gap), x = spot(it, p.x0, p.x1), mine = (q: Panel) => holds(p, (q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2)
  seam(it, lines(it)); it.rows = [...(it.rows ?? []), { x, y: lo }, { x, y: lo + gap }]
  keep(it, q => { const m = (q.y0 + q.y1) / 2, o = under(P, q); if (!mine(q)) return o; return { ...p, is: m > lo && m < lo + gap ? 'open' : p.is === 'open' ? p.curve ? 'fixed' : 'door' : p.is === 'drawer' && m > lo ? 'door' : p.is, racks: m > lo && m < lo + gap ? 0 : undefined } }); return [(p.x0 + p.x1) / 2, lo + gap / 2]
}
/** Closes a hole again, so the part is whole. */
export function fillHole(it: Item, p: Panel): [number, number] | null {
  const a = rowAt(it, p, p.y1), b = rowAt(it, p, p.y0); if (a < 0 || b < 0) return null; const P = panels(it), low = P.find(q => near(q.y1, p.y0) && near(q.x0, p.x0)) ?? p, hi = P.find(q => near(q.y0, p.y1) && near(q.x0, p.x0)) ?? low
  it.rows = it.rows!.filter((_, i) => i !== a && i !== b); const m = (p.x0 + p.x1) / 2, y = (p.y0 + p.y1) / 2; keep(it, q => holds(q, m, y) ? low : under(P, q)); return [m, (low.y0 + hi.y1) / 2]
}
/** Slides a hole up or down without changing its size. */
export function slide(it: Item, p: Panel, y: number) { const a = rowAt(it, p, p.y1), b = rowAt(it, p, p.y0), h = p.y1 - p.y0; if (a < 0 || b < 0) return; const room = slides(it, p), to = clamp(y, room[0], room[1]); if (to > p.y0) { moveRow(it, a, to + h); moveRow(it, b, to) } else { moveRow(it, b, to); moveRow(it, a, to + h) } }
export function slides(it: Item, p: Panel): [number, number] { const P = panels(it).filter(q => near(q.x0, p.x0)), low = P.find(q => near(q.y1, p.y0)), hi = P.find(q => near(q.y0, p.y1)); return [(low?.y0 ?? p.y0 - LEAST) + LEAST, (hi?.y1 ?? p.y1 + LEAST) - LEAST - p.y1 + p.y0] }
/** Changes one part and keeps what was chosen for it before. */
export function setLeaf(it: Item, p: Panel, to: Partial<Leaf>) {
  const mine = (l: Leaf) => holds(p, l.x * it.w, l.y * it.h), had = (it.leaves ?? []).filter(mine).pop()
  it.leaves = [...(it.leaves ?? []).filter(l => !mine(l)), { ...had, ...to, x: spot(it, p.x0, p.x1), y: (p.y0 + p.y1) / 2 / it.h }]
}
type Make = (W: number, H: number) => Omit<Cut, 'id'>[]
const r5 = (n: number) => Math.round(n / 5) * 5, mid = (W: number, w: number) => (W - w) / 2
/** Ready shapes, sized to the box-up they are used on. */
export const SHAPES: { id: string; name: string; make: Make; /** Also changes the box-up itself. */ dress?: Partial<Item> }[] = [
  { id: 'plain', name: 'Plain', make: () => [] },
  // Plain wood with a display gap at eye level that opens round its curved end.
  { id: 'curve', name: 'Curved display', make: (W, H) => { const w = r5(clamp(W * .4, 40, 110)), y = r5(H * .4); return [{ x: W - w, y, w, h: r5(H * .19) }] }, dress: { front: 'panel', grain: true, color: '#7c4632', curve: 'right', bend: 18 } },
  { id: 'niche', name: 'Niche', make: (W, H) => { const w = r5(W * .6), h = r5(H * .2); return [{ x: mid(W, w), y: r5(H * .42), w, h, light: true }] } },
  { id: 'tv', name: 'TV wall', make: (W, H) => { const w = r5(Math.min(190, W * .72)), h = r5(Math.min(115, H * .45)); return [{ x: mid(W, w), y: r5(H * .22), w, h, light: true, tone: 'wood' }] } },
  { id: 'display', name: 'Display', make: (W, H) => { const w = r5(Math.max(25, Math.min(60, W * .3))); return [{ x: W - w - Math.min(10, W * .05), y: r5(H * .15), w, h: r5(H * .7), shelves: 3, light: true, tone: 'wood' }] } },
  { id: 'arch', name: 'Arch', make: (W, H) => { const w = r5(Math.min(90, W * .6)); return [{ x: mid(W, w), y: r5(H * .3), w, h: r5(H * .5), shape: 'arch', light: true, shelves: 2 }] } },
  { id: 'desk', name: 'Desk', make: (W, H) => { const w = r5(Math.min(140, W * .7)), k = Math.min(73, H * .3); return [{ x: mid(W, w), y: 0, w, h: k }, { x: mid(W, w), y: k + 3, w, h: r5(H * .25), light: true, tone: 'wood' }] } },
  { id: 'l', name: 'L shape', make: (W, H) => { const w = r5(W * .5), y = r5(H * .35); return [{ x: W - w, y, w, h: H - y, through: true }] } },
  { id: 'door', name: 'Walk through', make: (W, H) => { const w = Math.min(90, W * .7); return [{ x: mid(W, w), y: 0, w, h: Math.min(210, H * .85), through: true }] } },
]
/** Uses a ready shape. One made for the end of a wall goes on the end that is free. */
export function shapeUp(i: Item, id: string, left = false) {
  const s = SHAPES.find(s => s.id === id)!; i.cuts = s.make(i.w, i.h).map(c => ({ ...c, id: uid(), ...(left && s.dress?.curve ? { x: i.w - c.x - c.w } : {}) }))
  if (s.dress) { Object.assign(i, s.dress); if (left && s.dress.curve) i.curve = 'left' }
}
/** The first free place for one more opening. */
export function another(it: Item, through?: boolean): Cut | null {
  const cuts = cutsOf(it)
  for (const [a, b] of [[60, 40], [40, 30], [25, 25], [12, 12]]) { const w = Math.min(a, it.w), h = Math.min(b, it.h), S: Cut[] = []; for (let y = 0; y <= it.h - h; y += 5) for (let x = 0; x <= it.w - w; x += 5) S.push({ id: uid(), x, y, w, h, ...(through ? { through } : {}) }); const ok = S.filter(c => !clash(cuts, c) && (cuts.length === 0 || !clash(cuts, { ...c, x: c.x - 3, y: c.y - 3, w: w + 6, h: h + 6 }))).sort((p, q) => Math.hypot(p.x + w / 2 - it.w / 2, p.y + h / 2 - it.h * .52) - Math.hypot(q.x + w / 2 - it.w / 2, q.y + h / 2 - it.h * .52)); if (ok[0]) return ok[0] }
  return null
}

type Wide = Run & { /** Ends with nothing beside them, where a wall simply stops. */ free: [boolean, boolean] }
const wide = new WeakMap<Run, Wide>()
/** A wall face to where the wall itself really stops. A line that only divides a room into areas does not shorten it. */
export function reach(L: Level, g: Graph, r: Run): Wide {
  const had = wide.get(r); if (had) return had
  const W = L.walls.filter(w => !w.open).map(w => { const l = dist(w.a, w.b) || 1, u = unit(w), end = (p: Pt) => Math.max(0, ...L.walls.filter(k => k !== w && !k.open && (dist(k.a, p) < 3 || dist(k.b, p) < 3) && Math.abs(((k.b.x - k.a.x) * u.x + (k.b.y - k.a.y) * u.y) / (dist(k.a, k.b) || 1)) < .3).map(k => k.t / 2)); return { w, l, u, a: end(w.a), b: end(w.b) } })
  const solid = (p: Pt) => W.some(({ w, l, u, a, b }) => { const x = p.x - w.a.x, y = p.y - w.a.y, s = x * u.x + y * u.y; return s > -a - .01 && s < l + b + .01 && Math.abs(-x * u.y + y * u.x) < w.t / 2 })
  const at = (o: Pt, s: number, k: number, n: number) => ({ x: o.x + r.r.x * s * k + r.n.x * n, y: o.y + r.r.y * s * k + r.n.y * n }), go = (o: Pt, s: number) => { let k = 0; while (k < 1500 && solid(at(o, s, k + .5, -1)) && !solid(at(o, s, k + .5, 2))) k += .5; return k }
  const p = go(r.a, -1), q = go(r.b, 1), a = at(r.a, -1, p, 0), b = at(r.b, 1, q, 0)
  const out: Wide = { ...r, a, b, len: r.len + p + q, holes: [], free: [!solid(at(a, -1, 3, 4)), !solid(at(b, 1, 3, 4))] }
  // Doors and windows along all of it, including the stretches that belong to the next area.
  for (const f of g.faces) for (const k of runs(L, g, f)) if (k.n.x * r.n.x + k.n.y * r.n.y > .99 && Math.abs((k.a.x - a.x) * r.n.x + (k.a.y - a.y) * r.n.y) < 3) { const o = along(out, k.a); if (o < out.len - 1 && o + k.len > 1) for (const h of k.holes) if (h.kind !== 'open' && !out.holes.some(q => q.kind === h.kind && Math.abs(q.x0 - h.x0 - o) < 3)) out.holes.push({ ...h, x0: Math.max(0, h.x0 + o), x1: Math.min(out.len, h.x1 + o) }) }
  wide.set(r, out); return out
}
const walls = (L: Level, g: Graph, f: Parameters<typeof runs>[2]) => runs(L, g, f).map(r => reach(L, g, r))
const DOORS = ['door', 'sliding', 'open']
const angle = (r: Run) => (Math.round((Math.atan2(-r.n.x, r.n.y) * 18000) / Math.PI) / 100 + 360) % 360
const along = (r: Run, p: Pt) => (p.x - r.a.x) * r.r.x + (p.y - r.a.y) * r.r.y
const place = (r: Run, x: number, w: number, d: number) => ({ x: r.a.x + r.r.x * x + r.n.x * (d / 2 + .2), y: r.a.y + r.r.y * x + r.n.y * (d / 2 + .2), rot: angle(r), w })
const turned = (it: Pick<Item, 'rot'>, r: Run) => Math.abs(((it.rot - angle(r) + 540) % 360) - 180) < 2
/** The wall a box-up stands against, and where along it. */
export function wallOf(L: Level, g: Graph, it: Item): { run: Wide; at: number } | null {
  if (it.loose) return null; const own = faceAt(g, it)
  const q = [...g.faces].sort((a, b) => +(b === own) - +(a === own)).flatMap(f => walls(L, g, f)).filter(r => turned(it, r)).map(r => ({ run: r, at: along(r, it), off: Math.abs((it.x - r.a.x) * r.n.x + (it.y - r.a.y) * r.n.y - it.d / 2) })).filter(q => q.off < 4 && q.at > -2 && q.at < q.run.len + 2).sort((a, b) => a.off - b.off)[0]
  return q ?? null
}
/** Puts a box-up flat on the nearest wall, facing the room. It slides along, clicks into corners, and is never wider than the wall. */
export function stick(L: Level, g: Graph, it: Item, p: Pt = it): Pick<Item, 'x' | 'y' | 'rot' | 'w'> {
  const f = faceAt(g, p) ?? faceAt(g, it), same = { x: p.x, y: p.y, rot: it.rot, w: it.w }; if (it.loose || !f) return same
  const far = (r: Run) => { const x = clamp(along(r, p), 0, r.len), q = { x: r.a.x + r.r.x * x, y: r.a.y + r.r.y * x }; return dist(p, q) - (turned(it, r) ? 15 : 0) }
  const r = walls(L, g, f).filter(r => r.len >= 20 && !r.holes.some(h => h.kind === 'open' && h.x1 - h.x0 > r.len - 20)).sort((a, b) => far(a) - far(b))[0]; if (!r) return same
  const w = Math.min(it.w, r.len), marks = [0, r.len, ...r.holes.flatMap(h => [h.x0, h.x1])]
  for (const i of L.items) if (i.id !== it.id && i.h > 60 && !DEF[i.kind].flat && !DEF[i.kind].lamp && i.elev < it.elev + it.h) { const C = corners(i), n = C.map(c => (c.x - r.a.x) * r.n.x + (c.y - r.a.y) * r.n.y), x = C.map(c => along(r, c)); if (Math.min(...n) < 12 && Math.max(...n) > 2) marks.push(Math.min(...x), Math.max(...x)) }
  let x = clamp(along(r, p), w / 2, r.len - w / 2), best = 9, to = x
  for (const m of marks) for (const s of [-1, 1]) { const q = m + (s * w) / 2, d = Math.abs(q - x); if (d < best && q >= w / 2 - .1 && q <= r.len - w / 2 + .1) { best = d; to = q } }
  return place(r, to, w, it.d)
}
/** The clear stretch of wall round a point: from corner to corner, or up to a doorway. */
export function stretch(r: Run, x: number, w = 0): [number, number] {
  let a = 0, b = r.len; for (const h of r.holes) if (DOORS.includes(h.kind) && !h.shut && !(w && h.x1 > x - w / 2 + 5 && h.x0 < x + w / 2 - 5)) { if (h.x1 <= x + .5) a = Math.max(a, h.x1); else if (h.x0 >= x - .5) b = Math.min(b, h.x0); else return [0, r.len] } return [a, b]
}
/** Where a piece of this size lands when someone points at a wall. */
export function onWall(L: Level, g: Graph, run: Run, x: number, w: number, d: number) { const had = run; run = reach(L, g, run); x += dist(run.a, had.a); const [a, b] = stretch(run, clamp(x, 0, run.len)), W = Math.min(w, b - a), at = clamp(x, a + W / 2, b - W / 2); return place(run, at, W, d) }
/** A place for a new box-up: the longest clear stretch of wall in a room. */
export function openWall(L: Level, g: Graph, p: Pt, w: number, d: number) {
  const f = faceAt(g, p); if (!f) return null; let best: { s: number; v: ReturnType<typeof place> } | null = null
  for (const r of walls(L, g, f)) { const e = [0, r.len, ...r.holes.filter(h => DOORS.includes(h.kind)).flatMap(h => [h.x0, h.x1])].sort((a, b) => a - b)
    for (let i = 1; i < e.length; i++) { const m = (e[i] + e[i - 1]) / 2, n = e[i] - e[i - 1]; if (n < 40 || r.holes.some(h => DOORS.includes(h.kind) && h.x0 < m && h.x1 > m)) continue; const k = Math.min(w, n), glazed = r.holes.some(h => h.kind === 'window' && h.x0 < e[i] && h.x1 > e[i - 1])
      for (const x of [m, e[i - 1] + k / 2, e[i] - k / 2]) { const v = place(r, x, k, d), hit = L.items.filter(i => !DEF[i.kind].flat && !DEF[i.kind].lamp && overlap({ ...v, d }, i)), s = Math.min(n, 400) - hit.length * 160 - (hit.some(i => i.lock || i.kind === 'boxup') ? 2000 : 0) - (glazed ? 300 : 0) - (x === m ? 0 : 5); if (!best || s > best.s) best = { s, v } } } }
  return best?.v ?? null
}
export const onRun = place
/** An empty part that a real door behind it can be reached through. In cm from the left of the piece. */
export const passes = (it: Item, x0: number, x1: number) => it.front === 'doors' && !!it.leaves?.some(l => l?.bare) && panels(it).some(p => p.bare && p.y0 + it.elev < 5 && p.y1 > 150 && p.x0 < x0 + 6 && p.x1 > x1 - 6)
/** The real doors in the wall behind a box-up, in cm from its left. */
export function doorsBehind(L: Level, g: Graph, it: Item): [number, number][] { const w = wallOf(L, g, it); return w ? w.run.holes.filter(h => h.kind !== 'window' && h.kind !== 'half' && h.kind !== 'open').map(h => [h.x0 - w.at + it.w / 2, h.x1 - w.at + it.w / 2] as [number, number]).filter(([a, b]) => b > 5 && a < it.w - 5) : [] }
/** Makes a part wide enough, and in the right place, for the door behind it. */
export function lineUpDoor(it: Item, [a, b]: [number, number]) {
  const at = () => panels(it).find(q => q.bare && q.x1 > a && q.x0 < b) ?? panels(it).filter(q => q.bare).sort((u, v) => Math.abs(u.x0 + u.x1 - a - b) - Math.abs(v.x0 + v.x1 - a - b))[0]
  for (let k = 0; k < 8; k++) { const q = at(); if (!q) return; const left = q.x0 > a - 3, right = q.x1 < b + 3; if (!left && !right) return
    const [l, r] = bends(it), X = lines(it); if (right && r && near(q.x1, it.w - r)) moveCurve(it, it.w - b - 3); else if (right && X.some(x => near(x, q.x1))) moveLine(it, q.x1, b + 3)
    const n = at(); if (n && n.x0 > a - 3) { if (l && near(n.x0, l)) moveCurve(it, a - 3); else if (X.some(x => near(x, n.x0))) moveLine(it, n.x0, a - 3) }
    const z = at(); if (!z || z.x0 <= a - 2.9 && z.x1 >= b + 2.9) return
    // A door in the way that is already as narrow as it can be makes room.
    const by = panels(it).filter(e => !e.curve && !e.bare && !e.tiny && e.x1 - e.x0 < LEAST + .3 && (z.x0 > a - 2.9 && near(e.x1, z.x0) || z.x1 < b + 2.9 && near(e.x0, z.x1)))[0]; if (!by) return; const S = lines(it), out = near(by.x1, z.x0) ? z.x0 : z.x1, P = panels(it); seam(it, S.filter(x => !near(x, out))); keep(it, e => e.x0 < z.x1 - 1 && e.x1 > z.x0 + 1 ? z : under(P, e)) }
}
/** Doors and windows this box-up hides and has no opening for. */
export function hides(it: Item, run: Run, at: number): Cut | null {
  const cuts = cutsOf(it), x = at - it.w / 2
  for (const h of run.holes) { if (h.kind === 'open' || h.kind === 'half' || h.shut || h.kind !== 'window' && passes(it, h.x0 - x, h.x1 - x)) continue; const c: Cut = { id: uid(), x: Math.max(0, h.x0 - x), y: Math.max(0, h.y0 - it.elev), w: 0, h: 0, through: true }; c.w = Math.min(it.w, h.x1 - x) - c.x; c.h = Math.min(it.h, h.y1 - it.elev) - c.y; if (c.w > 10 && c.h > 10 && !clash(cuts, c)) return c }
  return null
}
/** Whether you can walk through a box-up here. */
export const gapAt = (it: Item, x: number, pad: number) => cutsOf(it).some(c => c.through && c.y + it.elev < 5 && c.h > 180 && x > c.x - it.w / 2 + pad && x < c.x + c.w - it.w / 2 - pad) || !!it.ajar && it.front === 'doors' && !!it.leaves?.some(l => l?.bare) && panels(it).some(p => p.bare && p.y0 + it.elev < 5 && p.y1 > 180 && x > p.x0 - it.w / 2 + pad && x < p.x1 - it.w / 2 - pad)
