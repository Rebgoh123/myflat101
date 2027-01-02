// The fixed steps for each room. Every step tries each place that fits, marks it against the same rules, and takes the best, so one plan always gives one answer.
import { DEF } from './catalog'
import { dist, extent, faceAt, inside, overlap, project, type Face, type Graph, type Item, type Level, type Pt, type Rect } from './model'
import { seen, sight, type Sight } from './sight'

export type Side = { a: Pt; b: Pt; L: number; n: Pt; u: Pt; rot: number; open: boolean; T: number; win: boolean; door: boolean }
/** What a recipe may use from the room it furnishes. */
export type Kit = {
  level: Level; g: Graph; face: Face; sides: Side[]; doors: Rect[]; /** Would an opening door hit it? */ swept: (r: Rect) => boolean; wins: Rect[]; /** The air in front of each window, kept free of anything tall. */ views: Rect[]; real: Rect[]; out: Item[]; missed: string[]; H: number; area: number
  solids: () => Item[]; inRoom: (r: Rect) => boolean; ok: (r: Rect, clear?: number, tall?: boolean) => boolean; bare: (r: Rect) => boolean
  along: (s: Side, t: number, w: number, d: number) => Rect; local: (r: Rect, x: number, y: number) => Pt; put: (kind: string, r: Partial<Rect> & Pt, o?: Partial<Item>) => Item
  wall: (kind: string, o?: { w?: number; clear?: number; score?: (s: Side, t: number, r: Rect) => number; extra?: Partial<Item>; test?: (r: Rect, s: Side) => boolean; quiet?: boolean }) => Item | null
}
type Run = { s: Side; i: number; from: number; to: number }
/** The end of an L where two rows meet. Its front is closed, because the other row stands there. */
export const CORNER = 'Corner cupboard'
/** Where a single sliding panel goes when it opens: along the wall beside its opening. Null when there is no clear stretch for it. */
export function slideTo(L: Level, o: Level['openings'][number]): Rect | null {
  const w = L.walls.find(w => w.id === o.wall); if (!w) return null; const l = dist(w.a, w.b) || 1, u = { x: (w.b.x - w.a.x) / l, y: (w.b.y - w.a.y) / l }
  for (const e of [1, -1]) { const at = o.at + e * o.w, lo = at - o.w / 2, hi = at + o.w / 2; if (lo < -2 || hi > l + 2 || L.openings.some(q => q !== o && q.wall === o.wall && q.at + q.w / 2 > lo + 2 && q.at - q.w / 2 < hi - 2)) continue; return { x: w.a.x + u.x * at, y: w.a.y + u.y * at, w: o.w, d: w.t + 26, rot: Math.atan2(u.y, u.x) * 180 / Math.PI } }
  return null
}
const DEEP = 60, STEP = 5
export const ahead = (r: Rect, d: number): Rect => { const a = (r.rot * Math.PI) / 180, k = (d + 0) / 2; return { ...r, x: r.x - Math.sin(a) * k, y: r.y + Math.cos(a) * k, d: r.d + d } }

/** Every stretch of wall where a row of cupboards can stand, with room in front to open them. */
export function rows(K: Kit, deep: number, clear: number, tall: boolean) {
  // A wall with a shallow recess in it is still one wall for a row of cupboards: the row runs straight past.
  const list = [...K.sides]; for (const p of K.sides) for (const q of K.sides) { if (p === q || p.open || q.open || p.n.x * q.n.x + p.n.y * q.n.y < .99) continue; const along = (q.a.x - p.b.x) * p.u.x + (q.a.y - p.b.y) * p.u.y, off = Math.abs((q.a.x - p.b.x) * p.n.x + (q.a.y - p.b.y) * p.n.y); if (off < 4 && along > 5 && along < 200) list.push({ ...p, b: q.b, L: dist(p.a, q.b), T: Math.max(p.T, q.T), win: p.win || q.win, door: p.door || q.door }) }
  // A wall that steps in or out by less than a hand is one wall too: the cupboards stand in line with the part that sticks out most.
  for (const p of K.sides) for (const q of K.sides) { if (p === q || p.open || q.open || p.n.x * q.n.x + p.n.y * q.n.y < .99) continue; const on = (s: Side) => (s.a.x - p.a.x) * p.n.x + (s.a.y - p.a.y) * p.n.y, pos = (c: Pt) => (c.x - p.a.x) * p.u.x + (c.y - p.a.y) * p.u.y, end = pos(q.b); if (pos(q.a) < p.L - 5) continue
    const mid = K.sides.filter(s => !s.open && s.n.x * p.n.x + s.n.y * p.n.y > .99 && pos(s.a) > -5 && pos(s.b) < end + 5 && Math.abs(on(s)) < 60), face = mid.map(s => on(s) + s.T / 2), most = Math.max(...face), off = on(q); if (Math.abs(off) < 4 && mid.length < 3 || most - Math.min(...face) > 26 || mid.reduce((n, s) => n + s.L, 0) < end - 12) continue
    const k = most - p.T / 2; list.push({ ...p, a: { x: p.a.x + p.n.x * k, y: p.a.y + p.n.y * k }, b: { x: p.a.x + p.u.x * end + p.n.x * k, y: p.a.y + p.u.y * end + p.n.y * k }, L: end, win: mid.some(s => s.win), door: mid.some(s => s.door) }) }
  const gaps = openLines(K).map(l => ({ x: l.x, y: l.y, w: l.L - 4, d: 6, rot: Math.atan2(l.u.y, l.u.x) * 180 / Math.PI })), across = (r: Rect, s: Side) => { const k = s.T + 8, back = { ...r, w: 4, x: r.x - s.n.x * (r.d / 2 + k / 2), y: r.y - s.n.y * (r.d / 2 + k / 2), d: k }; return gaps.some(g => overlap(back, g)) }
  const cells = list.map(s => { const C: { t: number; r: Rect; q: Rect }[] = []; if (!s.open) for (let t = s.T / 2 + 3; t <= s.L - 3; t += STEP) { const r = K.along(s, t, 6, deep); if (K.inRoom(r) && K.inRoom(ahead(r, clear)) && !K.doors.some(d => overlap(r, d)) && !K.swept(r) && !(tall && K.views.some(w => overlap(r, w))) && !K.bare({ ...r, w: 12 }) && !across(r, s)) C.push({ t, r: ahead(r, clear), q: r }) } return C })
  return (least = 80, /** Places the cupboards themselves must leave free, such as the floor at the foot of a bed. */ off: Rect[] = [], by: Rect[] = K.solids()): Run[] => cells.flatMap((C, i) => { const R: Run[] = []; let from = 0, last = -99; const end = () => { if (last > 0 && last + 3 - from >= least) R.push({ s: list[i], i, from, to: last + 3 }) }; for (const c of C) { if (by.some(q => overlap(c.r, q)) || off.some(q => overlap(c.q, q))) continue; if (c.t - last > STEP + .1) { end(); from = c.t - 3 } last = c.t } end(); return R })
}
/** Pairs of stretches that meet in an inner corner, where an L-shape can go. */
const bends = (K: Kit, R: Run[]) => R.flatMap(a => { if (a.to < a.s.L - 30) return []; return R.filter(b => dist(a.s.b, b.s.a) < 4 && a.s.n.x * b.s.u.x + a.s.n.y * b.s.u.y > .9 && a.to >= a.s.L - b.s.T / 2 - 9 && b.from <= a.s.T / 2 + 9).map(b => ({ a, b })) })
const doorsOf = (w: number) => Math.max(1, Math.round(w / 44))
export type Plan = { items: { r: Rect; o: Partial<Item> }[]; long: number }
/** Wardrobes from corner to corner: one straight row, or an L where that gives clearly more. */
export function wardrobes(K: Kit, R: Run[], cap: number, /** Can somebody walk up to it? The longest row that passes is taken. */ open: (p: Plan) => boolean = () => true): Plan | null {
  const shut = (w: number, o: Partial<Item> = {}): Partial<Item> => ({ h: K.H - 2, bay: 'none', plain: true, doors: doorsOf(w), ...o }), T: Plan[] = []
  for (const r of R) { const w = Math.min(cap, r.to - r.from - 2), atEnd = r.to > r.s.L - r.s.T / 2 - 20, t = atEnd ? r.to - 1 - w / 2 : r.from + 1 + w / 2; T.push({ items: [{ r: K.along(r.s, t, w, DEEP), o: shut(w) }], long: w }) }
  for (const { a, b } of bends(K, R)) { const c = 62, left = a.to - a.from - c, right = b.to - b.from - c; if (left < 60 || right < 60) continue; const wa = Math.min(left, cap - 60), wb = Math.min(right, cap - wa)
    T.push({ long: (wa + wb) * .94, items: [{ r: K.along(a.s, a.to - 1 - c / 2, c, DEEP), o: shut(c, { doors: 1, title: CORNER }) }, { r: K.along(a.s, a.to - 1 - c - wa / 2, wa, DEEP), o: shut(wa) }, { r: K.along(b.s, b.from + 1 + c + wb / 2, wb, DEEP), o: shut(wb) }] }) }
  return T.filter(p => p.items.every(q => K.ok(q.r, 0, true))).sort((a, b) => b.long - a.long).find(open) ?? null
}
/** Where this room simply runs on into the next, with no wall between. */
const openLines = (K: Kit) => K.g.edges.filter(e => e.wall.open && dist(e.a, e.b) > 70).flatMap(e => { const l = dist(e.a, e.b), x = (e.a.x + e.b.x) / 2, y = (e.a.y + e.b.y) / 2, u = { x: (e.b.x - e.a.x) / l, y: (e.b.y - e.a.y) / l }; return [1, -1].flatMap(k => { const n = { x: -u.y * k, y: u.x * k }; return inside({ x: x + n.x * 14, y: y + n.y * 14 }, K.face.poly) ? [{ x, y, n, u, a: e.a, b: e.b, L: l }] : [] }) })
/** Can every door of the room still be reached? Counts the ones that cannot. */
export function ways(K: Kit, body = 66) {
  const q = 10, e = extent(K.face.poly), nx = Math.ceil((e.x1 - e.x0) / q) + 1, ny = Math.ceil((e.y1 - e.y0) / q) + 1, free = new Uint8Array(nx * ny), R = body / 2 - 2, lines = openLines(K)
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = { x: e.x0 + i * q, y: e.y0 + j * q }; if (inside(p, K.face.poly) && K.sides.every(s => s.open || project(p, s.a, s.b).d >= s.T / 2 + R || lines.some(l => project(p, l.a, l.b).d < s.T / 2 + R + 1 && Math.abs((p.x - l.x) * l.u.x + (p.y - l.y) * l.u.y) < l.L / 2 - R)) && !K.real.some(w => overlap({ ...p, w: R * 1.6, d: R * 1.6, rot: 0 }, w))) free[j * nx + i] = 1 }
  const gates: Pt[] = []
  for (const o of K.level.openings) { if (o.shut || o.kind === 'window' || o.kind === 'half') continue; const w = K.level.walls.find(w => w.id === o.wall); if (!w) continue; const l = dist(w.a, w.b) || 1, u = { x: (w.b.x - w.a.x) / l, y: (w.b.y - w.a.y) / l }; for (const k of [1, -1]) { const p = { x: w.a.x + u.x * o.at - u.y * k * (w.t / 2 + 36), y: w.a.y + u.y * o.at + u.x * k * (w.t / 2 + 36) }; if (inside(p, K.face.poly)) gates.push(p) } }
  for (const l of openLines(K)) gates.push({ x: l.x + l.n.x * (R + 4), y: l.y + l.n.y * (R + 4) })
  return (by: Rect[], /** Other places somebody has to be able to walk to, such as the front of a wardrobe. */ also: Pt[] = []) => {
    if (gates.length + also.length < 2) return 0
    const f = free.slice(); for (const r of by) { const a = (r.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), m = Math.hypot(r.w, r.d) / 2 + R; for (let j = Math.max(0, Math.floor((r.y - m - e.y0) / q)); j < ny && e.y0 + j * q <= r.y + m; j++) for (let i = Math.max(0, Math.floor((r.x - m - e.x0) / q)); i < nx && e.x0 + i * q <= r.x + m; i++) { const x = e.x0 + i * q - r.x, y = e.y0 + j * q - r.y; if (Math.hypot(Math.max(0, Math.abs(x * c + y * s) - r.w / 2), Math.max(0, Math.abs(-x * s + y * c) - r.d / 2)) < R) f[j * nx + i] = 0 } }
    const near = (p: Pt) => { let b = -1, bd = 52; for (let j = Math.max(0, Math.floor((p.y - 50 - e.y0) / q)); j < ny && e.y0 + j * q < p.y + 50; j++) for (let i = Math.max(0, Math.floor((p.x - 50 - e.x0) / q)); i < nx && e.x0 + i * q < p.x + 50; i++) if (f[j * nx + i]) { const d = Math.hypot(e.x0 + i * q - p.x, e.y0 + j * q - p.y); if (d < bd) { bd = d; b = j * nx + i } } return b }
    const G = [...gates, ...also].map(near), got = new Uint8Array(nx * ny); let most = 0
    for (const g0 of G) { if (g0 < 0 || got[g0]) continue; const st = [g0]; got[g0] = 1; const mine = new Set<number>([g0]); while (st.length) { const k = st.pop()!, x = k % nx; for (const n of [x ? k - 1 : -1, x < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (n >= 0 && n < f.length && f[n] && !got[n]) { got[n] = 1; mine.add(n); st.push(n) } } most = Math.max(most, G.filter(k => mine.has(k)).length) }
    return G.length - most
  }
}
/** How much a wardrobe of this length is worth: every door counts until there is enough for two people, or for one in a smaller room. */
const worth = (long: number, main: boolean) => { const enough = main ? 240 : 170; return Math.min(long, enough) * (main ? .62 : .78) + Math.min(Math.max(0, long - enough), 120) * .18 - Math.max(0, 130 - long) * .5 }
const isBed = (i: Item) => i.kind.startsWith('bed')
/** What is wrong with a bed here: what it points at, what looks at it, and how tight it is to get in. */
function bedFaults(K: Kit, S: Sight, b: Rect, s: Side) {
  const P = (x: number, y: number) => K.local(b, x, y), n = s.n, back = { x: -n.x, y: -n.y }; let bad = 0
  // Nothing may line up with a toilet: not its door looking at the bed, and not the foot or the head of whoever sleeps there.
  for (const { gate, n: k } of seen(S, b, () => true)) bad += gate.bath ? k > 1 ? 130 : 90 : k > 1 ? 60 : 12
  const foot = [-.4, -.2, 0, .2, .4].flatMap(f => S.meets(P(b.w * f, b.d / 2 + 3), n)), head = [-.4, -.2, 0, .2, .4].flatMap(f => S.meets(P(b.w * f, -b.d / 2 + 2), back))
  if (foot.some(q => q.gate.bath && q.gate.pass)) bad += 160; if (foot.some(q => !q.gate.bath && q.gate.pass)) bad += 80; if (foot.some(q => q.gate.o.kind === 'window')) bad += 100
  if (head.some(q => q.gate.bath && q.gate.pass)) bad += 160; if (head.some(q => q.at < 60)) bad += 300
  const behind = faceAt(K.g, { x: s.a.x + s.u.x * project(b, s.a, s.b).t * s.L - n.x * (s.T / 2 + 14), y: s.a.y + s.u.y * project(b, s.a, s.b).t * s.L - n.y * (s.T / 2 + 14) }); if (behind?.room?.type === 'bath') bad += 35
  const room = (x: number) => { let g = 0; for (; g < 75; g += 5) { const r = { ...P(x * (b.w / 2 + g + 2.5), b.d * .1), w: 5, d: b.d * .5, rot: b.rot }; if (!K.inRoom(r)) break } return g }, L = room(-1), R = room(1), few = Math.min(L, R)
  if (Math.max(L, R) < 60) bad += 200; if (b.w >= 140) bad += few < 30 ? 34 : few < 60 ? 42 : few < 75 ? 10 : 0
  let g = 0; for (; g < 75; g += 5) if (!K.inRoom({ ...P(0, b.d / 2 + g + 2.5), w: b.w * .8, d: 5, rot: b.rot })) break
  return bad + (g < 60 ? 420 : g < 75 ? 20 : 0)
}
/** A bedroom: the bed first, then wardrobes from corner to corner in what is left. */
export function bedroom(K: Kit, oldBed?: number): { bed: Item | null; cost: number } {
  const { level, g, face, area, out, missed } = K, want = face.room?.want, main = /main|master/i.test(face.room?.name ?? ''), dressing = main && level.rooms.some(r => /walk-in/i.test(r.name)), S = sight(level, g), free = rows(K, DEEP, 72, true), tight = rows(K, DEEP, 60, true), reach = ways(K), slip = ways(K, 54)
  const kinds = want === 'twin' || want === 'desk' && area < 10 ? ['bedS'] : want ? ['bedQ', 'bedS'] : area > 13.5 ? ['bedK', 'bedQ', 'bedS'] : area > 7.5 ? ['bedQ', 'bedS'] : ['bedS'], less: Record<string, number> = { bedK: 0, bedQ: kinds[0] === 'bedK' ? 16 : 0, bedS: kinds[0] === 'bedS' ? 0 : main ? 420 : 60 }
  const fronts = (I: Rect[]) => I.map(i => K.local(i, 0, i.d / 2 + 30)), near = (p: Plan) => !(main ? reach : slip)([...K.solids(), ...p.items.map(i => i.r)], fronts(p.items.filter(i => i.o.title !== CORNER).map(i => i.r)))
  const all: { k: string; r: Rect; s: Side; bad: number }[] = []
  for (const k of kinds) for (const s of K.sides) { if (s.open) continue; const d = DEF[k], top = new Map<number, (typeof all)[number]>()
    const long = k === 'bedS' && area < 10 ? 200 : d.d, lo = d.w / 2 + 4, hi = s.L - d.w / 2 - 4, T: number[] = []; for (let t = lo; t <= hi + .01; t += Math.max(4, Math.min(10, (hi - lo) / 2 || 10))) T.push(t); /* Also as close to each corner as the wall there allows. */ for (const e of [1, -1]) for (let q = 0; q <= 24 && lo + q <= hi; q += 2) { const t = e > 0 ? lo + q : hi - q; if (K.inRoom(K.along(s, t, d.w, long))) { T.push(t); break } }
    for (const t of T) { const r = K.along(s, t, d.w, long); if (!K.ok(r, 0) || K.bare(r)) continue
      const bad = bedFaults(K, S, r, s) + less[k] + (s.win ? 12 : 0) + (k === 'bedS' ? Math.min(t, s.L - t) - d.w / 2 : Math.abs(t - s.L / 2)) * .12 + (oldBed === s.rot ? 260 : 0), q = Math.round(t / 20), had = top.get(q); if (!had || bad < had.bad) top.set(q, { k, r, s, bad }) }
    all.push(...top.values()) }
  let best = 1e9, plan: Item[] = [], bed: Item | null = null
  for (const c of all.sort((a, b) => a.bad - b.bad).slice(0, 60)) { if (c.bad - 165 > best) break; out.length = 0
    const b = K.put(c.k, c.r); let more = 0
    if (want === 'twin') { const two = K.wall('bedS', { clear: 45, quiet: true, score: (s, t, r) => (s === c.s ? 60 : 0) - Math.min(t - r.w / 2, s.L - t - r.w / 2) }); if (!two) more += 300 }
    if (want === 'desk') { const dk = [150, 130, 110].reduce<Item | null>((q, w) => q ?? K.wall('desk', { w, clear: 75, quiet: true, score: (s, t, r) => -Math.min(t - r.w / 2, s.L - t - r.w / 2) + (s.win ? 30 : 0) }), null); if (!dk) more += 300 }
    const side = [-1, 1].map(x => ({ ...K.local(b, x * (b.w / 2 + 30), 0), w: 58, d: b.d - 10, rot: b.rot })).filter(r => K.inRoom(r)), off = [ahead(c.r, 64), ...(side.length > 1 && !main ? side.slice(0, 1) : side)]
    const other = side.length > 1 && !main ? [ahead(c.r, 64), side[1]] : off, w = dressing ? undefined : [free, tight].flatMap(R => [off, other].map(o => wardrobes(K, R(80, R === tight ? [ahead(c.r, 60), ...o.slice(1)] : o), main ? 420 : 300, near))).filter(q => !!q).sort((p, q) => q!.long - p!.long)[0]; if (w) for (const q of w.items) K.put('builtin', q.r, q.o)
    // One short row is not enough for two people, so a second free wall is used as well.
    if (w && main && w.long < 250) { const second = free(100, [...off, ...w.items.map(i => ahead(i.r, 64))]), cut = (d: number, e: number) => second.map(r => e ? { ...r, to: r.to - d } : { ...r, from: r.from + d }).filter(r => r.to - r.from >= 90); /* Cut shorter when the whole length would leave too little room to walk past. */ let w2: Plan | null = null; for (const d of [0, 15, 30, 45, 60]) for (const e of d ? [1, 0] : [1]) w2 ??= wardrobes(K, cut(d, e), 250, near); if (w2) { for (const q of w2.items) K.put('builtin', q.r, q.o); w.long += w2.long * .85 } }
    // A tall wardrobe between a doorway and the bed hides one from the other, so those lines no longer count.
    const sc = c.bad + more - (w ? worth(w.long, main) : dressing ? 0 : -140) + reach(K.solids()) * 200 + slip(K.solids(), fronts(out.filter(i => i.kind === 'builtin' && i.title !== CORNER))) * 200; if (sc < best) { best = sc; plan = [...out]; bed = b }
  }
  out.length = 0; out.push(...plan); if (!bed) missed.push('bed'); else if (!dressing && !plan.some(i => i.kind === 'builtin')) { if (!K.wall('wardrobe', { w: 95, clear: 60, quiet: true })) missed.push('wardrobe') }
  if (bed && want && !plan.some(i => want === 'desk' ? i.kind === 'desk' : isBed(i) && i !== bed)) missed.push(want === 'desk' ? 'desk' : 'second bed')
  // Where the floor in front is too short to swing a door open and step back, the doors slide.
  for (const i of out) if (i.kind === 'builtin' && i.title !== CORNER && i.w >= 90) { const room = (d: number) => { const f = ahead({ ...i, ...K.local(i, 0, i.d / 2), d: 0 }, d); return K.inRoom({ ...f, w: f.w - 4 }) && !K.solids().some(q => q !== i && q.kind !== 'builtin' && overlap(f, q)) }; if (!room(i.w / doorsOf(i.w) + 32)) { i.sliding = true; i.doors = Math.max(2, Math.round(i.w / 85)) } }
  return { bed, cost: best }
}
/** A room for clothes: closed wardrobes along the longest wall, then a desk by the window or a second row facing it. */
export function walkIn(K: Kit) {
  const { out, missed } = K, study = /study|work/i.test(K.face.room?.name ?? ''), free = rows(K, DEEP, 85, true), lay = (cap: number) => { const w = wardrobes(K, free(), cap); if (w) for (const q of w.items) K.put('builtin', q.r, q.o); return w }
  const first = study ? (() => { const R = free().sort((a, b) => b.to - b.from - (a.to - a.from)), w = R.length ? wardrobes(K, [R[0]], 420) : null; if (w) for (const q of w.items) K.put('builtin', q.r, q.o); return w })() : lay(480)
  if (!first) { missed.push('wardrobe'); return { cost: 400 } }
  let desk: Item | null = null; if (study) { for (const w of [160, 140, 120, 100]) if ((desk = K.wall('desk', { w, clear: 85, quiet: true, test: r => !out.some(i => i.kind === 'builtin' && i.title !== CORNER && overlap(ahead(i, 80), r)), score: (s, t, r) => (s.win ? 40 : 0) - Math.min(...K.wins.map(q => dist(q, r)), 400) * .2 - Math.min(t - w / 2, s.L - t - w / 2) * .2 }))) break; if (!desk) missed.push('desk') } else lay(420)
  return { cost: -out.reduce((n, i) => n + (i.kind === 'builtin' ? i.w : 60), 0) / 4 + (study && !desk ? 200 : 0), desk }
}

type Unit = [kind: string, w: number, title?: string]
/** A kitchen in the order people work: sink at the service yard end, worktop, stove, worktop, and the fridge last. Straight, in an L, or on two walls. */
export function kitchen(K: Kit): boolean {
  const { level, g, face, out, H } = K, S = sight(level, g), R = rows(K, 62, 90, false)(95), P = face.poly
  const yards = g.faces.filter(f => f.room?.type === 'utility' || f.room?.type === 'balcony'), yard = yards.map(f => f.label), toYard = (q: { x: number; y: number; n: Pt; t: number }) => [1, -1].some(k => yards.some(f => inside({ x: q.x + q.n.x * k * (q.t / 2 + 12), y: q.y + q.n.y * k * (q.t / 2 + 12) }, f.poly))), sunny = S.gates.filter(q => q.o.kind === 'window' && P.some((a, i) => project(q, a, P[(i + 1) % P.length]).d < 4)), tap = (p: Pt) => yard.length ? Math.min(...yard.map(y => dist(p, y))) : sunny.length ? Math.min(...sunny.map(w => dist(p, w))) * .5 : 0
  const entry = [...openLines(K).map(l => ({ x: l.x, y: l.y })), ...S.gates.filter(q => q.pass && !toYard(q) && P.some((a, i) => project(q, a, P[(i + 1) % P.length]).d < 4))], inward = (p: Pt) => entry.length ? Math.min(...entry.map(e => dist(p, e))) : 0
  const reach = ways(K, 72), was = reach(K.solids())
  type Try = { list: { k: string; r: Rect; t?: string }[]; score: number }; const tries: Try[] = []
  const line = (r: Run, U: Unit[], from: number, back: boolean) => { let t = from; return U.filter(u => u[1] >= 14).map(([k, w, title]) => { const q = K.along(r.s, back ? t - w / 2 : t + w / 2, w, DEF[k].d); t += back ? -w : w; return { k, r: q, t: title } }) }
  // Extra length goes to the worktop first, then to a tall cupboard beside the fridge, then to more worktop beside the sink.
  const share = (x: number, between: number, end: number) => { const a = Math.min(x, between); x -= a; const b = Math.min(x, end); x -= b; const tall = x >= 55 ? 55 : 0; x -= tall; return { a, b, tall, rest: x } }
  const consider = (list: Try['list'], extra: number) => {
    if (!list.every((u, i) => K.ok(u.r, 0, u.k === 'fridge' || u.k === 'tall') && !list.some((v, j) => j > i && overlap(u.r, v.r, -1.5)))) return
    const sink = list.find(u => u.k === 'sink')!, hob = list.find(u => u.k === 'hob')!; let sc = extra
    const facing = Math.cos(((sink.r.rot - hob.r.rot) * Math.PI) / 180); if (facing < -.5) { const q = K.local(hob.r, 0, 0), a = (hob.r.rot * Math.PI) / 180, across = Math.abs((sink.r.x - q.x) * Math.cos(a) + (sink.r.y - q.y) * Math.sin(a)); sc -= across < (sink.r.w + hob.r.w) / 2 ? 200 : 40 }
    for (const q of seen(S, hob.r, q => q.pass && (q.bath || q.out && q.o.kind === 'door'))) sc -= q.n > 1 ? 70 : 30
    if (K.wins.some(w => overlap(hob.r, w))) sc -= 30
    // Two rows that face each other need room to stand and cook between them.
    for (const u of list) for (const v of list) if (u !== v && v.t !== CORNER && u.t !== CORNER && overlap(ahead(u.r, 89), v.r, -2) && Math.cos(((u.r.rot - v.r.rot) * Math.PI) / 180) < -.5) return
    sc += Math.min(330, list.reduce((n, u) => n + (u.k === 'base' || u.k === 'sink' ? u.r.w : 0), 0)) * .22 - tap(sink.r) * (yard.length ? .3 : .16) + Math.min(inward(sink.r), 320) * (yard.length ? .06 : .22); tries.push({ list, score: sc })
  }
  for (const r of R) { const L = Math.min(r.to - r.from - 2, 480); for (const back of [false, true]) { const at = back ? r.to - 1 : r.from + 1
    // Stopping the row a little short can be what keeps the way past the fridge open.
    for (const M of [L, L - 25, L - 50, L - 80]) if (M >= 226) { const s = M >= 285 ? [80, 30, 75, 30, 70] : M >= 262 ? [65, 30, 70, 27, 70] : [60, 25, 60, 15, 66], { a, b, tall, rest } = share(M - s.reduce((n, v) => n + v, 0), 90, 35); consider(line(r, [['base', rest], ['sink', s[0] + (rest < 14 ? rest : 0)], ['base', s[1] + a], ['hob', s[2]], ['base', s[3] + b], ['tall', tall], ['fridge', s[4]]], at, back), 20) }
    if (L >= 165) for (const q of R) { if (q.i === r.i || q.s.rot === r.s.rot && Math.abs((q.s.a.x - r.s.a.x) * r.s.n.x + (q.s.a.y - r.s.a.y) * r.s.n.y) < 60) continue; const M = Math.min(q.to - q.from - 2, 240); if (M < 70) continue; const U: Unit[] = [['sink', 70], ['base', L - 145], ['hob', 75]]; for (const b2 of [false, true]) { const t = M >= 155 ? 55 : 0; consider([...line(r, U, at, back), ...line(q, [['fridge', 70], ['tall', t], ['base', M - 70 - t]], b2 ? q.to - 1 : q.from + 1, b2)], -22) } } } }
  for (const { a, b } of bends(K, R)) { const c = 62, A = Math.min(a.to - a.from - c - 1, 330), B = Math.min(b.to - b.from - c - 1, 330), ca: Unit = ['base', c, CORNER]
    // Both ways round, and with the stove on either arm of the L. A sink and a stove at a right angle are fine.
    const arms = (x: Unit[], y: Unit[], flip: boolean) => flip ? [...line(b, [['base', c, CORNER], ...x], b.from + 1, false), ...line(a, y, a.to - 1 - c, true)] : [...line(a, [ca, ...x], a.to - 1, true), ...line(b, y, b.from + 1 + c, false)]
    for (const flip of [false, true]) { const [X, Y] = flip ? [B, A] : [A, B]
      if (X >= 170 && Y >= 97) { const t = Y >= 155 ? 55 : 0; for (const U of [[['base', Math.max(0, X - 255)], ['hob', 75], ['base', Math.min(X - 145, 110)], ['sink', 70]], [['base', Math.max(0, X - 255)], ['sink', 70], ['base', Math.min(X - 145, 110)], ['hob', 75]]] as Unit[][]) consider(arms(U, [['base', Y - 70 - t], ['tall', t], ['fridge', 70]], flip), 32) }
      if (X >= 97 && Y >= 172) { const t = Y >= 255 ? 55 : 0; consider(arms([['base', X - 70], ['sink', 70]], [['hob', 75], ['base', Y - 145 - t], ['tall', t], ['fridge', 70]], flip), 30) } } }
  // Whatever it scores, a kitchen nobody can walk into is no kitchen.
  const best = tries.sort((a, b) => b.score - a.score).find(t => reach([...K.solids(), ...t.list.map(u => u.r)]) <= was); if (!best) return false
  for (const u of best.list) { K.put(u.k, u.r, { ...(u.t ? { title: u.t, doors: 1 } : {}), ...(u.k === 'tall' ? { h: H - 2 } : {}) }); if (u.k === 'fridge' || u.k === 'tall') continue; const d = DEF[u.k].d, up: Rect = { ...K.local(u.r, 0, -d / 2 + 17.5), w: u.r.w, d: 35, rot: u.r.rot }; if (!K.wins.some(q => overlap(up, q))) K.put('upper', up, { elev: 155, h: H - 157, ...(u.t ? { title: u.t, doors: 1 } : {}) }) }
  return true
}
/** A long empty wall across from the cooking row becomes a counter with cupboards, when two people can still pass and open everything. */
export function counter(K: Kit) {
  const reach = ways(K, 80), was = reach(K.solids()), cooks = K.out.filter(i => i.kind === 'hob' || i.kind === 'sink')
  for (const r of rows(K, 62, 92, false)(80, K.out.filter(i => /^(hob|sink|base|fridge|tall)$/.test(i.kind)).map(i => ahead(i, 92))).filter(r => cooks.some(c => Math.abs(((c.rot - r.s.rot + 540) % 360) - 180) > 170)).flatMap(r => [[0, 0], [0, 30], [30, 0], [0, 60], [60, 0], [45, 45], [0, 90], [90, 0]].map(([p, q]) => ({ ...r, from: r.from + p, to: r.to - q })).filter(r => r.to - r.from >= 122)).sort((a, b) => b.to - b.from - (a.to - a.from))) {
    const w = Math.min(r.to - r.from - 2, 300), near = cooks.length && dist(cooks[0], K.along(r.s, r.from, 1, 1)) < dist(cooks[0], K.along(r.s, r.to, 1, 1)), t = near ? r.from + 1 + w / 2 : r.to - 1 - w / 2, all = K.along(r.s, t, w, 60); if (!K.ok(all) || K.doors.some(d => overlap(ahead(all, 20), d)) || reach([...K.solids(), all]) > was) continue
    const n = Math.max(1, Math.round(w / 90)); for (let i = 0; i < n; i++) { const c = t - w / 2 + (i + .5) * w / n, q = K.along(r.s, c, w / n, 60), up = K.along(r.s, c, w / n, 35); K.put('base', q); if (!K.wins.some(v => overlap(up, v))) K.put('upper', up, { elev: 155, h: K.H - 157 }) }
    return true
  }
  return false
}
/** An island with one end against a wall, only where the kitchen is open to the living room and people can still walk round it. */
export function halfIsland(K: Kit) {
  const lines = openLines(K); if (!lines.length) return null; const reach = ways(K, 88), was = reach(K.solids()); let best: Rect | null = null, top = -1e9
  for (const s of K.sides) if (!s.open) for (let t = 35 + s.T / 2; t < s.L - 35; t += 10) for (const w of [200, 180, 160, 140, 120]) {
    const r: Rect = { x: s.a.x + s.u.x * t + s.n.x * (s.T / 2 + w / 2 + 1), y: s.a.y + s.u.y * t + s.n.y * (s.T / 2 + w / 2 + 1), w, d: 65, rot: (s.rot + 90) % 360 }, by = Math.min(...lines.map(l => project(r, l.a, l.b).d)); if (by > 130 || !K.ok(r)) continue
    const sc = w * .3 - by; if (sc <= top || K.solids().some(i => overlap({ ...r, d: r.d + 200, w: w + 200 }, i)) || reach([...K.solids(), r]) > was) continue
    // Seats and the view are on the living side, drawers towards the cooking row.
    const row = K.out.find(i => i.kind === 'hob' || i.kind === 'sink'), a = (r.rot * Math.PI) / 180, to = row ? -(row.x - r.x) * Math.sin(a) + (row.y - r.y) * Math.cos(a) : 1; top = sc; best = to < 0 ? { ...r, rot: (r.rot + 180) % 360 } : r }
  return best ? K.put('island', best, { w: best.w, d: best.d }) : null
}
/** A toilet: basin near the door, bowl after it, shower at the far end. Pieces that are fixed stay where they are. */
export function bath(K: Kit, kept: Item[]) {
  const { out, area, level, missed } = K, P = K.face.poly, door: Pt = sight(level, K.g).gates.find(q => q.pass && P.some((a, i) => project(q, a, P[(i + 1) % P.length]).d < 4)) ?? K.face.label, hasT = kept.find(i => i.kind === 'toilet'), hasV = kept.find(i => i.kind === 'vanity'), S = K.sides, E = extent(K.face.poly), far = Math.hypot(E.x1 - E.x0, E.y1 - E.y0)
  const spots = (k: string, W: number[], clear: number, ends = false) => W.flatMap((w, n) => S.flatMap(s => { const q: { r: Rect; c: number }[] = []; if (s.open) return q; const lo = w / 2 + s.T / 2 + 1, hi = s.L - w / 2 - s.T / 2 - 1; const at = (t: number) => { const r = K.along(s, t, w, k === 'shower' ? w : DEF[k].d); return K.ok(r, clear, DEF[k].h > 110) && !!q.push({ r, c: n * 14 }) }
    // A shower stands in a corner. The wall round that corner can be thicker than this one, so it slides in until it fits.
    if (ends) { for (let t = lo; t <= Math.min(hi, lo + 40) + .01; t += 2) if (at(t)) break; for (let t = hi; t >= Math.max(lo, hi - 40) - .01; t -= 2) if (at(t)) break } else for (let t = lo; t <= hi + .01; t += Math.max(3, Math.min(8, (hi - lo) / 3 || 9))) at(t); return q }))
  const SH = spots('shower', [90, 80, 72], 0, true), TO = hasT ? [{ r: hasT as Rect, c: 0 }] : spots('toilet', [38], 45), VA = hasV ? [{ r: hasV as Rect, c: 0 }] : spots('vanity', area > 4 ? [80, 60, 50] : [60, 50], 45), d = (r: Rect) => dist(r, door) / far * 100, clash = (a: Rect, b: Rect, f: number) => overlap(a, b) || overlap(ahead(a, f), b) || overlap(a, ahead(b, f)), reach = ways(K, 50)
  let best = -1e9, pick: [Rect | null, Rect | null, Rect | null] = [null, null, null]
  for (const t of TO.length ? TO : [null]) for (const v of VA.length ? VA : [null]) { if (t && v && clash(t.r, v.r, 48)) continue; for (const s of SH.length ? SH : [null]) { if (s && (t && (overlap(s.r, t.r) || overlap(s.r, ahead(t.r, 45))) || v && (overlap(s.r, v.r) || overlap(s.r, ahead(v.r, 45))))) continue
    const sc = (s ? d(s.r) * 1.5 - s.c : -150) + (v ? -d(v.r) - v.c : -150) - (t && v && d(t.r) < d(v.r) ? 15 : 0) - (s && t && d(s.r) < d(t.r) ? 25 : 0); if (sc > best && (kept.length || !reach([s, t, v].filter(q => q).map(q => q!.r)))) { best = sc; pick = [s?.r ?? null, t?.r ?? null, v?.r ?? null] } } }
  if (pick[0]) K.put('shower', pick[0]); else missed.push('shower screen'); if (!hasT) { if (pick[1]) K.put('toilet', pick[1]); else missed.push('toilet') } if (!hasV && !pick[2]) missed.push('vanity basin')
  return hasV ?? (pick[2] ? K.put('vanity', pick[2]) : null) ?? (out.length ? null : null)
}
/** A shoe cabinet on the wall beside the front door. */
export function shoes(K: Kit, at: Pt, reach: (r: Rect[]) => number, widths = [150, 120, 100, 80, 60]): Item | null {
  const was = reach(K.solids()); for (const w of widths) for (const deep of [35, 30]) { let best: Rect | null = null, top = 230; for (const s of K.sides) if (!s.open) for (let t = w / 2 + s.T / 2; t <= s.L - w / 2 - s.T / 2 + .01; t += 5) { const r = K.along(s, t, w, deep), q = dist(r, at); if (q < top && K.ok(r, 75, true) && !K.bare({ ...r, d: 60 })) { top = q; best = r } }
    if (best && reach([...K.solids(), best]) <= was) return K.put('made', best, { h: Math.min(K.H - 2, 240), make: { name: 'Shoe cabinet', cols: [{ w: 1, cells: [{ h: 1, is: 'door', n: Math.max(1, Math.round(w / 45)) }] }], base: 'plinth', lift: 8, pull: 'none' }, auto: true } as Partial<Item>) }
  return null
}
