import type { Make } from './make'
// The whole home is plain data, in centimetres. Every view reads and edits this.
export type Pt = { x: number; y: number }
export type Wall = { id: string; a: Pt; b: Pt; t: number; fixed?: boolean; /** Not a wall at all: a line that divides one space into two areas. Holds the id of the main line. */ open?: string; /** Put in by the person, not read from the floor plan. */ added?: boolean }
export type OpeningKind = 'door' | 'window' | 'sliding' | 'gap' | 'half'
export type Opening = { id: string; wall: string; kind: OpeningKind; at: number; w: number; h: number; sill: number; flip?: boolean; hinge?: boolean; /** A smooth painted door, without wood grain. */ smooth?: boolean; /** A door closed for good, so things may stand in front of it. */ shut?: boolean; /** A door that is only pulled to, and still used. */ closed?: boolean; panels?: number; /** Height of a row of small panes along the top of a window. */ vent?: number; /** Angled glass blades instead of a pane. */ louvre?: boolean; /** A door in its own colour. */ color?: string; /** Glass from the top of a half wall up to the ceiling. */ glass?: boolean }
export type RoomType = 'living' | 'bedroom' | 'kitchen' | 'bath' | 'study' | 'dining' | 'utility' | 'balcony' | 'other'
export type FloorKind = 'wood' | 'herringbone' | 'tile' | 'marble' | 'terrazzo' | 'concrete' | 'slab' | 'vinyl' | 'polished' | `own_${string}`
export type Palette = {
  id: string; name: string; note: string
  wall: string; floor: string; floorKind: FloorKind; wet: string; wetKind: FloorKind
  wood: string; fabric: string; accent: string; stone: string; metal: string; door: string; /** Skirting along the floor, when it is not white. */ skirt?: string; /** The furniture theme last chosen, used again when a room is furnished. */ theme?: string
}
export type Room = { id: string; x: number; y: number; name: string; type: RoomType; style?: Palette; wall?: string; floor?: string; floorKind?: FloorKind; ceiling?: Ceiling; /** What a bedroom needs besides a bed and a wardrobe. */ want?: 'desk' | 'twin' }
/** A lowered ceiling. `drop` is how far it hangs down in cm; `side` is the wall a strip runs along, counted round the room. */
export type Ceiling = { kind: 'flat' | 'cove' | 'side' | 'box'; drop: number; wide?: number; side?: number }
/** A floor picture someone brought in. `w` is how wide one picture is in real life, in cm. */
export type Pattern = { id: string; name: string; src: string; w: number; h: number; /** Its average colour, for the plan. */ color: string }
/** An opening in a box-up, in centimetres from its bottom left. */
/** What one part of a cabinet front is. `x` and `y` are its middle as a share of the piece, so it finds its place again when the size changes. */
export type Leaf = { x: number; y: number; is?: 'door' | 'drawer' | 'open' | 'fixed'; /** The side it hinges on; the handle is on the other. */ hinge?: 'left' | 'right'; /** Drawers stacked. */ n?: number; /** A hanging rail inside instead of shelves. */ rail?: boolean; /** Shelves in an open part. Without it a tall part gets some and a hole gets none. */ racks?: number; /** Nothing inside and no back: the door opens onto the wall, or a real door, behind. */ bare?: boolean }
export type Cut = { id: string; x: number; y: number; w: number; h: number; shape?: 'soft' | 'arch' | 'round'; /** No back: you see, or walk, right through. */ through?: boolean; light?: boolean; shelves?: number; tone?: 'wood' | 'dark' }
export type Front = 'panel' | 'doors' | 'slats' | 'shelves'
/** What a worktop is made of. */
export type Slab = 'sintered' | 'quartz' | 'marble' | 'granite' | 'wood'
export type Item = { /** Carpentry that came with a suggested theme, so another theme may replace it. */ auto?: boolean; /** The top of a counter or low cabinet. */ slab?: Slab; slabc?: string; id: string; kind: string; x: number; y: number; rot: number; w: number; d: number; h: number; elev: number; color?: string; color2?: string; /** A newer shape for the same piece, chosen by the theme: see modern.ts. */ form?: string; /** What a floor area is made of. */ floor?: FloorKind; /** Custom box-up: what the front looks like, and wood grain instead of paint. */ front?: Front; grain?: boolean; cuts?: Cut[]; /** Stands on its own instead of on a wall. */ loose?: boolean; /** Which ends have a rounded front corner, and its radius in cm. */ curve?: 'left' | 'right' | 'both'; bend?: number; /** Doors without handles, and how tall the separate row of doors along the top is. */ plain?: boolean; top?: number; /** Where one door ends and the next begins, in cm from the left. */ seams?: number[]; /** Cabinet fronts: what each part is, the handles, and whether everything is shown open. */ leaves?: Leaf[]; /** The curved end may be wider than the piece is deep. */ oval?: boolean; /** The width `seams` were set at, so they keep their proportions, and level lines that split one door into two: `x` as a share of the width, `y` in cm. */ span?: number; rows?: { x: number; y: number }[]; pull?: 'knob'; ajar?: boolean; /** Built-in wardrobe: the open shelf is a dressing table with a mirror. */ vanity?: boolean; /** Upholstery cloth, a second thread colour, and cushions. */ fabric?: string; fleck?: string; color3?: string; /** Built-in wardrobe: which end has the open shelf, where it opens to, how wide it is, and the number of doors. */ bay?: 'left' | 'right' | 'none'; opens?: 'front' | 'side' | 'both'; bayW?: number; doors?: number; /** Built-in wardrobe: doors that slide past each other, for where there is no room to swing one open. */ sliding?: boolean; /** Stays put: furnishing works around it. */ lock?: boolean; /** Sofas, as seen from the front: the side a corner sofa turns to, a backrest along that side too, and an end with no arm or back. */ side?: 'left' | 'right'; corner?: boolean; end?: 'left' | 'right'; /** Built by the person from sections. */ make?: Make; /** Its own name, such as the shop's, and the line of the buying list it belongs to. */ title?: string; want?: string }
type Underlay = { src: string; x: number; y: number; w: number; h: number; opacity: number; visible: boolean; scaled?: boolean; /** Words printed on it, placed as shares of its width and height. */ words?: import('./words').Word[] }
export type Level = { id: string; name: string; height: number; walls: Wall[]; openings: Opening[]; rooms: Room[]; items: Item[]; underlay?: Underlay; /** Walls with their own paint or finishes. */ faces?: import('./faces').WallFace[]; /** Once a layout is chosen: the walls before any layout, the walls this one was made from, and what it made. */ first?: Record<'own' | 'base' | 'now', { walls: Wall[]; openings: Opening[]; rooms: Room[] }> }
export type Doc = { v: 1; id: string; name: string; updated: number; style: Palette; myStyles: Palette[]; levels: Level[]; /** Shop pieces that came with this project. */ looks?: unknown[]; patterns?: Pattern[]; /** Furniture the person is thinking of buying. */ wants?: import('./wants').Want[] }

export const uid = () => Math.random().toString(36).slice(2, 10)
export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
export const ROOM_TYPES: [RoomType, string][] = [['living', 'Living'], ['dining', 'Dining'], ['bedroom', 'Bedroom'], ['kitchen', 'Kitchen'], ['bath', 'Bathroom'], ['study', 'Study'], ['utility', 'Utility'], ['balcony', 'Balcony'], ['other', 'Other']]
export const isWet = (t: RoomType) => t === 'bath' || t === 'kitchen' || t === 'utility' || t === 'balcony'
export const OPENING: Record<OpeningKind, { name: string; w: number; h: number; sill: number }> = {
  half: { name: 'Half wall', w: 120, h: 160, sill: 100 },
  door: { name: 'Door', w: 85, h: 210, sill: 0 }, window: { name: 'Window', w: 150, h: 130, sill: 90 },
  sliding: { name: 'Sliding door', w: 240, h: 220, sill: 0 }, gap: { name: 'Open doorway', w: 100, h: 220, sill: 0 },
}
/** Makes a whole floor `f` times as big, because its size was read or typed wrongly. Furniture and fittings are real things, so they keep their size and stay against the wall they stood at. */
export function resize(l: Level, f: number) {
  const at = (p: Pt) => { p.x *= f; p.y *= f }, plan = (q: Pick<Level, 'walls' | 'openings' | 'rooms'>) => { for (const w of q.walls) { at(w.a); at(w.b); if (!w.open) w.t = Math.min(60, Math.max(5, w.t * f)) } for (const o of q.openings) { o.at *= f; o.w *= f } q.rooms.forEach(at) }
  const by = l.items.map(i => l.walls.flatMap((w, k) => { if (w.open) return []; const q = project(i, w.a, w.b); return q.d > .5 && q.d < Math.max(i.w, i.d) / 2 + w.t / 2 + 12 ? [{ k, d: q.d - w.t / 2, x: i.x - q.q.x, y: i.y - q.q.y }] : [] }).sort((a, b) => a.d - b.d))
  plan(l); if (l.first) Object.values(l.first).forEach(plan); if (l.underlay) { const u = l.underlay; u.scaled = true; at(u); u.w *= f; u.h *= f } for (const w of l.faces ?? []) at(w.c)
  l.items.forEach((i, n) => { at(i); if (i.kind === 'boxup' || i.kind === 'made') i.w *= f; const got: { x: number; y: number }[] = []
    for (const b of by[n]) { const r = Math.hypot(b.x, b.y), u = { x: b.x / r, y: b.y / r }; if (got.length > 1 || got.some(g => Math.abs(g.x * u.x + g.y * u.y) > .3)) continue; const w = l.walls[b.k], q = project(i, w.a, w.b), now = (i.x - q.q.x) * u.x + (i.y - q.q.y) * u.y, go = b.d + w.t / 2 - now; i.x += u.x * go; i.y += u.y * go; got.push(u) } })
}
export const emptyLevel = (name: string): Level => ({ id: uid(), name, height: 260, walls: [], openings: [], rooms: [], items: [] })

export function project(p: Pt, a: Pt, b: Pt) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / l2, 0, 1)
  const q = { x: a.x + dx * t, y: a.y + dy * t }
  return { t, q, d: dist(p, q) }
}
export function inside(p: Pt, poly: Pt[]) {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c
  }
  return c
}
export const signedArea = (p: Pt[]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a.x * b.y - b.x * a.y }, 0) / 2
export function simplify(poly: Pt[]) {
  let p = poly.slice(), changed = true
  while (changed && p.length > 3) {
    changed = false
    for (let i = 0; i < p.length; i++) {
      const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length]
      const cr = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
      if (Math.abs(cr) < 0.5 * (dist(a, b) + dist(b, c))) { p.splice(i, 1); changed = true; break }
    }
  }
  return p
}
function innerPoint(poly: Pt[]): Pt {
  const xs = poly.map(p => p.x), ys = poly.map(p => p.y)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  let best = poly[0], bd = -1
  const N = 18
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) {
    const p = { x: x0 + ((x1 - x0) * i) / N, y: y0 + ((y1 - y0) * j) / N }
    if (!inside(p, poly)) continue
    const d = Math.min(...poly.map((a, k) => project(p, a, poly[(k + 1) % poly.length]).d))
    if (d > bd + 0.01) { bd = d; best = p }
  }
  return best
}

export type Edge = { wall: Wall; from: number; to: number; a: Pt; b: Pt; ka: string; kb: string; extA: number; extB: number }
export type Face = { poly: Pt[]; area: number; room?: Room; label: Pt }
export type Graph = { edges: Edge[]; faces: Face[] }

/** Splits walls wherever they meet, then walks the resulting graph to find every enclosed room. */
export function analyse(level: Pick<Level, 'walls' | 'rooms'>): Graph {
  const nodes: Pt[] = []
  const node = (p: Pt) => { let i = nodes.findIndex(n => dist(n, p) < 3); if (i < 0) { nodes.push({ ...p }); i = nodes.length - 1 } return i }
  const walls = level.walls.filter(w => dist(w.a, w.b) > 4)
  const edges: (Edge & { i: number; j: number })[] = [], seen = new Set<string>()
  walls.forEach(w => { node(w.a); node(w.b) })
  for (const w of walls) {
    const L = dist(w.a, w.b), ts = [0, 1]
    for (const o of walls) {
      if (o === w) continue
      for (const p of [o.a, o.b]) { const r = project(p, w.a, w.b); if (r.d < 3) ts.push(r.t) }
      const d1 = { x: w.b.x - w.a.x, y: w.b.y - w.a.y }, d2 = { x: o.b.x - o.a.x, y: o.b.y - o.a.y }
      const den = d1.x * d2.y - d1.y * d2.x
      if (Math.abs(den) > 1e-6) {
        const e = { x: o.a.x - w.a.x, y: o.a.y - w.a.y }
        const t = (e.x * d2.y - e.y * d2.x) / den, u = (e.x * d1.y - e.y * d1.x) / den
        if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t)
      }
    }
    ts.sort((a, b) => a - b)
    const u = ts.filter((t, i) => !i || (t - ts[i - 1]) * L > 3)
    if (u[u.length - 1] < 1) u[u.length - 1] = 1
    for (let k = 0; k + 1 < u.length; k++) {
      const at = (t: number) => ({ x: w.a.x + (w.b.x - w.a.x) * t, y: w.a.y + (w.b.y - w.a.y) * t })
      const i = node(at(u[k])), j = node(at(u[k + 1])), key = i < j ? i + '_' + j : j + '_' + i
      if (i === j || seen.has(key)) continue
      seen.add(key)
      edges.push({ wall: w, from: u[k] * L, to: u[k + 1] * L, a: nodes[i], b: nodes[j], ka: '' + i, kb: '' + j, extA: 0, extB: 0, i, j })
    }
  }
  const out = new Map<number, { to: number; ang: number; e: number }[]>()
  edges.forEach((e, k) => {
    const ang = Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x)
    out.set(e.i, [...(out.get(e.i) ?? []), { to: e.j, ang, e: k }])
    out.set(e.j, [...(out.get(e.j) ?? []), { to: e.i, ang: Math.atan2(e.a.y - e.b.y, e.a.x - e.b.x), e: k }])
  })
  out.forEach(l => l.sort((a, b) => a.ang - b.ang))
  // Corner fill: extend a wall by half its thickness only where it turns a corner.
  edges.forEach((e, k) => {
    for (const [n, end] of [[e.i, 'extA'], [e.j, 'extB']] as const) {
      const l = out.get(n)!.filter(q => !edges[q.e].wall.open); if (l.length < 2) continue
      const opp = l.some(p => l.some(q => p !== q && Math.abs(Math.cos(p.ang - q.ang) + 1) < 0.02))
      if (!opp) e[end] = Math.max(...l.filter(q => q.e !== k).map(q => edges[q.e].wall.t)) / 2
    }
  })
  const used = new Set<string>(), faces: Face[] = []
  for (const [s, l] of out) for (const first of l) {
    if (used.has(s + '>' + first.to)) continue
    const poly: Pt[] = []; let i = s, j = first.to, guard = 0
    while (!used.has(i + '>' + j) && guard++ < 5000) {
      used.add(i + '>' + j); poly.push(nodes[i])
      const o = out.get(j)!, back = o.findIndex(q => q.to === i)
      const nx = o[(back + o.length - 1) % o.length]
      i = j; j = nx.to
    }
    const ar = signedArea(poly)
    if (ar > 4000) { const p = simplify(poly); faces.push({ poly: p, area: ar, label: innerPoint(p) }) }
  }
  for (const r of level.rooms) { const f = faces.find(f => !f.room && inside(r, f.poly)); if (f) f.room = r }
  return { edges, faces }
}
const buried = (g: Graph, f: Face) => { const p = clearSides(g, f).poly, e = extent(p); return signedArea(p) * signedArea(f.poly) <= 0 || Math.min(e.x1 - e.x0, e.y1 - e.y0) < 5 }
/** Keeps room names attached to rooms after walls change. Mutates (used inside immer). */
export function syncRooms(level: Level) {
  const g = analyse(level), keep: Room[] = []
  let n = level.rooms.length
  for (const f of g.faces) {
    if (f.room) { const r = level.rooms.find(r => r.id === f.room!.id)!; r.x = f.label.x; r.y = f.label.y; keep.push(r) }
    // A gap that lies wholly inside the thickness of its walls is no room.
    else if (!buried(g, f)) keep.push({ id: uid(), x: f.label.x, y: f.label.y, name: 'Room ' + ++n, type: 'other' })
  }
  level.rooms = keep
  level.openings = level.openings.filter(o => level.walls.some(w => w.id === o.wall))
}
export const faceAt = (g: Graph, p: Pt) => g.faces.find(f => inside(p, f.poly))

// ---------- where things are on a wall
type Ends = { a: Pt; b: Pt }
/** Which way a wall runs, as a step of 1 cm. */
export const unit = (w: Ends): Pt => { const n = dist(w.a, w.b) || 1; return { x: (w.b.x - w.a.x) / n, y: (w.b.y - w.a.y) / n } }
/** The place `t` cm along a wall. */
export const along = (w: Ends, t: number): Pt => { const n = dist(w.a, w.b) || 1; return { x: w.a.x + ((w.b.x - w.a.x) * t) / n, y: w.a.y + ((w.b.y - w.a.y) * t) / n } }
/** An opening's wall, the way that wall runs, and the middle of the opening. */
export const placed = (L: { walls: Wall[] }, o: { wall: string; at: number }) => { const w = L.walls.find(w => w.id === o.wall); return w ? { w, u: unit(w), c: along(w, o.at) } : null }
/** What is on the two sides of a place on a wall, `off` cm away from its middle line. */
export const bothSides = (g: Graph, p: Pt, u: Pt, off: number) => [1, -1].map(k => faceAt(g, { x: p.x - u.y * k * off, y: p.y + u.x * k * off }))
/** A wall, or one side of a room, as a block `d` cm thick. */
export const asRect = (w: Ends, d: number): Rect => ({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2, w: dist(w.a, w.b), d, rot: (Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI })
export const roomPalette = (doc: Doc, room?: Room) => room?.style ?? doc.style
export const roomFloor = (doc: Doc, room?: Room) => {
  const p = roomPalette(doc, room), wet = room && isWet(room.type)
  return { color: room?.floor ?? (wet ? p.wet : p.floor), kind: room?.floorKind ?? (wet ? p.wetKind : p.floorKind) }
}

export type Rect = { x: number; y: number; w: number; d: number; rot: number }
export function corners(r: Rect, pad = 0): Pt[] {
  const c = Math.cos((r.rot * Math.PI) / 180), s = Math.sin((r.rot * Math.PI) / 180), w = r.w / 2 + pad, d = r.d / 2 + pad
  return [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, y]) => ({ x: r.x + x * c - y * s, y: r.y + x * s + y * c }))
}
/** Do two turned rectangles overlap by more than half a centimetre? Asked hundreds of thousands of times while a home is furnished, so it makes no lists. */
export function overlap(a: Rect, b: Rect, pad = 0) {
  const x = b.x - a.x, y = b.y - a.y, aw = Math.abs(a.w / 2 + pad), ad = Math.abs(a.d / 2 + pad), bw = Math.abs(b.w / 2), bd = Math.abs(b.d / 2)
  // Most pairs are far apart, which the circles around them already tell.
  const far = aw + ad + bw + bd; if (x > far || x < -far || y > far || y < -far || x * x + y * y > (Math.hypot(aw, ad) + Math.hypot(bw, bd)) ** 2 || !aw || !ad || !bw || !bd) return false
  const p = (a.rot * Math.PI) / 180, q = (b.rot * Math.PI) / 180, ac = Math.cos(p), as = Math.sin(p), bc = Math.cos(q), bs = Math.sin(q), c = Math.abs(ac * bc + as * bs), s = Math.abs(ac * bs - as * bc)
  return Math.abs(x * ac + y * as) < aw + bw * c + bd * s - .5 && Math.abs(y * ac - x * as) < ad + bw * s + bd * c - .5 && Math.abs(x * bc + y * bs) < bw + aw * c + ad * s - .5 && Math.abs(y * bc - x * bs) < bd + aw * s + ad * c - .5
}
/** Pulls an item flush to nearby walls. Items made for walls also turn to face the room. */
export function snapToWalls(g: Graph, it: Rect, turn: boolean, T = 10, reach = 18): Rect {
  const f = faceAt(g, it); if (!f) return it
  let r = { ...it }
  const E = f.poly.map((a, i) => {
    const b = f.poly[(i + 1) % f.poly.length], L = dist(a, b)
    return { a, b, n: { x: -(b.y - a.y) / L, y: (b.x - a.x) / L } }
  })
  const ext = (n: Pt) => { const c = corners(r).map(p => (p.x - r.x) * n.x + (p.y - r.y) * n.y); return Math.max(...c) }
  const near = E.map(e => ({ e, p: project(r, e.a, e.b) })).sort((a, b) => a.p.d - b.p.d)
  if (turn && near[0] && near[0].p.d < r.d / 2 + T / 2 + reach + 12) {
    const n = near[0].e.n; r.rot = (Math.round((Math.atan2(-n.x, n.y) * 180) / Math.PI) + 360) % 360
  }
  for (const { e, p } of near.slice(0, 4)) {
    if (p.t <= 0 || p.t >= 1) continue
    const d = (r.x - e.a.x) * e.n.x + (r.y - e.a.y) * e.n.y, want = ext(e.n) + T / 2 + 0.5
    if (Math.abs(d - want) < reach || (d < want && d > 0)) { r.x += e.n.x * (want - d); r.y += e.n.y * (want - d) }
  }
  return r
}
export function bounds(level: Level) {
  const p = level.walls.flatMap(w => { const L = dist(w.a, w.b) || 1, x = (Math.abs(w.b.y - w.a.y) / L) * w.t / 2, y = (Math.abs(w.b.x - w.a.x) / L) * w.t / 2; return [w.a, w.b].flatMap(q => [{ x: q.x - x, y: q.y - y }, { x: q.x + x, y: q.y + y }]) })
  if (level.underlay && !p.length) { const u = level.underlay; p.push({ x: u.x, y: u.y }, { x: u.x + u.w, y: u.y + u.h }) }
  if (!p.length) return { x0: 0, y0: 0, x1: 900, y1: 650 }
  return extent(p)
}

/** Where each line crosses the one before it. */
const meets = (L: { u: Pt; p: Pt }[]): Pt[] => L.map((l, i) => { const k = L[(i + L.length - 1) % L.length], c = k.u.x * l.u.y - k.u.y * l.u.x; if (Math.abs(c) < 1e-3) return l.p; const t = ((l.p.x - k.p.x) * l.u.y - (l.p.y - k.p.y) * l.u.x) / c; return { x: k.p.x + k.u.x * t, y: k.p.y + k.u.y * t } })
/** The floor a room really has, wall face to wall face, with each side's length. */
export function clearSides(g: Graph, f: Face): { poly: Pt[]; sides: { a: Pt; b: Pt; len: number }[] } {
  const P = simplify(f.poly), n = P.length, sg = signedArea(P) > 0 ? 1 : -1, wt = (a: Pt, b: Pt) => { const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, L = dist(a, b) || 1; return Math.max(0, ...g.edges.filter(e => { const l = dist(e.a, e.b) || 1; return Math.abs((e.b.x - e.a.x) * (b.y - a.y) - (e.b.y - e.a.y) * (b.x - a.x)) / (l * L) < .05 && [.15, .5, .85].some(t => project({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, e.a, e.b).d < 3) || project(m, e.a, e.b).d < 1 }).map(e => e.wall.t / 2)) }
  const lines = P.map((a, i) => { const b = P[(i + 1) % n], L = dist(a, b) || 1, u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L }, t = wt(a, b); return { u, p: { x: a.x - u.y * t * sg, y: a.y + u.x * t * sg } } })
  const poly = meets(lines)
  return { poly, sides: poly.map((a, i) => ({ a, b: poly[(i + 1) % n], len: dist(a, poly[(i + 1) % n]) })) }
}
export const extent = (p: Pt[]) => ({ x0: Math.min(...p.map(q => q.x)), y0: Math.min(...p.map(q => q.y)), x1: Math.max(...p.map(q => q.x)), y1: Math.max(...p.map(q => q.y)) })
/** The open shelf and doors of a built-in wardrobe, in cm. Small ones have no shelf unless asked. */
export function wardrobe(it: Pick<Item, 'w' | 'bay' | 'opens' | 'bayW' | 'doors' | 'sliding'>) { const at = it.bay ?? (it.w > 115 ? 'left' : 'none'), bay = at === 'none' ? 0 : clamp(it.bayW ?? 46, 30, Math.max(30, it.w - 40)), dw = it.w - bay, most = Math.max(1, Math.floor(dw / 25)); return { at, bay, dw, most, doors: it.sliding ? clamp(it.doors ?? Math.round(dw / 85), 2, Math.max(2, Math.floor(dw / 45))) : clamp(it.doors ?? Math.max(1, Math.round(dw / 47)), 1, most), opens: it.opens ?? 'front' } }
export const metres = (cm: number) => (cm / 100).toFixed(2) + ' m'
/** Overall width and length of the clear floor, in words. */
export const roomSize = (g: Graph, f: Face) => { const p = clearSides(g, f).poly, e = extent(p), full = Math.abs(signedArea(p)) > .85 * (e.x1 - e.x0) * (e.y1 - e.y0); return `${full ? '' : 'Up to '}${metres(e.x1 - e.x0)} wide, ${metres(e.y1 - e.y0)} long` }
/** The main straight measure across a room and down it, wall to wall. A big L-shaped room has a second one for its other half. It may be drawn anywhere from `lo` to `hi`. */
export type Span = { across: boolean; from: number; to: number; lo: number; hi: number }
export function spans(P: Pt[]): Span[] {
  const big = Math.abs(signedArea(P)) > 2e5
  return [true, false].flatMap(across => {
    const Q = P.map(p => across ? [p.x, p.y] : [p.y, p.x]), cut = [...new Set(Q.map(q => Math.round(q[1])))].sort((a, b) => a - b), all: Span[] = []
    for (let i = 1; i < cut.length; i++) { const lo = cut[i - 1], hi = cut[i], m = (lo + hi) / 2; if (hi - lo < 8) continue; const x = Q.flatMap((a, k) => { const b = Q[(k + 1) % Q.length]; return (a[1] - m) * (b[1] - m) < 0 ? [a[0] + (b[0] - a[0]) * (m - a[1]) / (b[1] - a[1])] : [] }).sort((a, b) => a - b)
      for (let k = 1; k < x.length; k += 2) { const last = all.find(s => s.hi >= lo - 8 && s.hi <= lo && Math.abs(s.from - x[k - 1]) < 2 && Math.abs(s.to - x[k]) < 2); if (last) last.hi = hi; else all.push({ across, from: x[k - 1], to: x[k], lo, hi }) } }
    // A narrow nook does not count while there is a proper stretch to measure.
    const wide = all.filter(s => s.hi - s.lo >= 60), size = (s: Span) => (s.hi - s.lo) * (s.to - s.from), r = (wide.length ? wide : all).sort((a, b) => size(b) - size(a)), r0 = r[0]; if (!r0) return []
    const lo = Math.min(...Q.map(q => q[0])), hi = Math.max(...Q.map(q => q[0])); if (Math.abs(r0.from - lo) < 2) r0.from = lo; if (Math.abs(r0.to - hi) < 2) r0.to = hi
    const more = r.slice(1).find(s => big && size(s) >= size(r0) / 2 && Math.abs(r0.to - r0.from - (s.to - s.from)) > 25); return more ? [r0, more] : [r0]
  })
}
/** A room's outline moved in by `d` cm on every side, or nothing when it is too narrow for that. */
export function inset(P: Pt[], d: number): Pt[] | null {
  const n = P.length, sg = signedArea(P) > 0 ? 1 : -1, L = P.map((a, i) => { const b = P[(i + 1) % n], l = dist(a, b) || 1, u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l }; return { u, p: { x: a.x - u.y * d * sg, y: a.y + u.x * d * sg } } })
  const Q = meets(L)
  return Q.every((q, i) => { const r = Q[(i + 1) % n]; return inside(q, P) && (r.x - q.x) * L[i].u.x + (r.y - q.y) * L[i].u.y > 20 }) ? Q : null
}
/** The biggest straight-sided area inside a room, so a corridor or corner left over never spoils the design. */
export function mainArea(P: Pt[]): Pt[] | null {
  const n = P.length, e = P.map((a, i) => ({ a, b: P[(i + 1) % n] })).sort((x, y) => dist(y.a, y.b) - dist(x.a, x.b))[0]; if (!e) return null
  const t = Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x), c = Math.cos(t), s = Math.sin(t), Q = P.map(p => ({ x: p.x * c + p.y * s, y: -p.x * s + p.y * c })), uniq = (v: number[]) => [...new Set(v.map(q => Math.round(q)))].sort((a, b) => a - b), X = uniq(Q.map(q => q.x)), Y = uniq(Q.map(q => q.y)); let best = 0, R: number[] | null = null
  const cut = (x0: number, y0: number, x1: number, y1: number) => Q.some((a, i) => { const b = Q[(i + 1) % n]; let u = 0, v = 1; for (const [p, d, lo, hi] of [[a.x, b.x - a.x, x0, x1], [a.y, b.y - a.y, y0, y1]]) { if (Math.abs(d) < 1e-6) { if (p <= lo || p >= hi) return false } else { const k = [(lo - p) / d, (hi - p) / d].sort((g, h) => g - h); u = Math.max(u, k[0]); v = Math.min(v, k[1]) } } return v - u > 1e-3 })
  for (let i = 0; i < X.length; i++) for (let k = X.length - 1; k > i; k--) for (let j = 0; j < Y.length; j++) for (let l = Y.length - 1; l > j; l--) { const w = X[k] - X[i], h = Y[l] - Y[j], A = w * h * Math.min(1, Math.min(w, h) / 150); if (A <= best || !inside({ x: (X[i] + X[k]) / 2, y: (Y[j] + Y[l]) / 2 }, Q) || cut(X[i] + 2, Y[j] + 2, X[k] - 2, Y[l] - 2)) continue; best = A; R = [X[i], Y[j], X[k], Y[l]] }
  return R && [[R[0], R[1]], [R[2], R[1]], [R[2], R[3]], [R[0], R[3]]].map(([x, y]) => ({ x: x * c - y * s, y: x * s + y * c }))
}
type Lowered = { drop: number; full: boolean; areas: { out: Pt[]; hole?: Pt[] }[]; lights: { a: Pt; b: Pt; n: Pt }[]; /** How many walls a strip can run along. */ walls: number }
const known = new WeakMap<Face, { c: Ceiling; H: number; v: Lowered }>()
/** The lowered parts of a room's ceiling in cm: solid areas, and the lines where hidden lights shine in. */
export function lowered(g: Graph, f: Face, H: number): Lowered | null {
  const c = f.room?.ceiling; if (!c) return null; const was = known.get(f); if (was && was.c === c && was.H === H) return was.v
  const v = lower(g, f, H, c); known.set(f, { c, H, v }); return v
}
function lower(g: Graph, f: Face, H: number, c: Ceiling): Lowered {
  const P = clearSides(g, f).poly.filter((p, i, A) => dist(p, A[(i + 1) % A.length]) > 1), drop = clamp(c.drop, 4, Math.max(5, H - 200)), all: Lowered = { drop, full: true, areas: [{ out: P }], lights: [], walls: 0 }, M = c.kind === 'flat' ? null : mainArea(P)
  const nor = (a: Pt, b: Pt, sg: number) => { const l = dist(a, b) || 1; return { x: -(b.y - a.y) / l * sg, y: (b.x - a.x) / l * sg } }
  if (c.kind === 'flat') return all
  if (c.kind === 'cove') { const w = M && [c.wide ?? 45, 40, 30, 22].find(w => w <= (c.wide ?? 45) && Math.min(dist(M[0], M[1]), dist(M[1], M[2])) - 2 * w > 60), Q = w && inset(M, w); if (!Q) return all; return { ...all, full: false, areas: [{ out: P, hole: Q }], lights: Q.map((a, i) => { const b = Q[(i + 1) % 4], n = nor(a, b, signedArea(Q) > 0 ? 1 : -1); return { a, b, n: { x: -n.x, y: -n.y } } }) } }
  // Walls of the main area first, longest first, then every other wall.
  const edges = (A: Pt[]) => A.map((a, i) => ({ a, b: A[(i + 1) % A.length], n: nor(a, A[(i + 1) % A.length], signedArea(A) > 0 ? 1 : -1) })), W = edges(P), onWall = (e: { a: Pt; b: Pt }) => [.1, .3, .5, .7, .9].filter(t => W.some(w => project({ x: e.a.x + (e.b.x - e.a.x) * t, y: e.a.y + (e.b.y - e.a.y) * t }, w.a, w.b).d < 4)).length >= 3, long = (x: { a: Pt; b: Pt }, y: { a: Pt; b: Pt }) => dist(y.a, y.b) - dist(x.a, x.b)
  const own = M ? edges(M).filter(onWall).sort(long) : [], rest = W.filter(w => dist(w.a, w.b) > 60 && !own.some(o => [.25, .75].every(t => project({ x: w.a.x + (w.b.x - w.a.x) * t, y: w.a.y + (w.b.y - w.a.y) * t }, o.a, o.b).d < 5))).sort(long), S = [...own, ...rest], s = S[(c.side ?? 0) % Math.max(1, S.length)]; if (!s) return all
  const w = c.wide ?? (c.kind === 'box' ? 30 : 50), a = { x: s.a.x + s.n.x * w, y: s.a.y + s.n.y * w }, b = { x: s.b.x + s.n.x * w, y: s.b.y + s.n.y * w }
  return { drop, full: false, areas: [{ out: [s.a, s.b, b, a] }], lights: c.kind === 'side' ? [{ a, b, n: { x: -s.n.x, y: -s.n.y } }] : [], walls: S.length }
}
/** How far the ceiling hangs down above a point, in cm. */
export const dropAt = (g: Graph, p: Pt, H: number) => { const f = faceAt(g, p), z = f && lowered(g, f, H); return z && z.areas.some(a => inside(p, a.out) && !(a.hole && inside(p, a.hole))) ? z.drop : 0 }
/** The part of a floor area that lies inside its room, in the item's own coordinates. */
export function clipped(it: Rect, room?: Pt[]): Pt[] {
  const a = (it.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), W = it.w / 2, D = it.d / 2; if (!room) return [{ x: -W, y: -D }, { x: W, y: -D }, { x: W, y: D }, { x: -W, y: D }]
  let P = room.map(p => ({ x: (p.x - it.x) * c + (p.y - it.y) * s, y: -(p.x - it.x) * s + (p.y - it.y) * c }))
  for (const [k, m, g] of [['x', W, 1], ['x', -W, -1], ['y', D, 1], ['y', -D, -1]] as const) { const Q: Pt[] = [], ok = (p: Pt) => (p[k] - m) * g <= 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; if (ok(p)) Q.push(p); if (ok(p) !== ok(q)) { const t = (m - p[k]) / (q[k] - p[k]); Q.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }) } }); P = Q }
  return P
}

// ---------- the outside of the building
const rims = new WeakMap<Graph, Edge[]>()
/** Stretches of wall with a room on one side only: the outside of the flat, which its owner cannot hack. */
export function rim(g: Graph): Edge[] {
  let r = rims.get(g); if (r) return r
  r = g.edges.filter(e => {
    if (e.wall.open) return false; const l = dist(e.a, e.b) || 1, n = { x: -(e.b.y - e.a.y) / l, y: (e.b.x - e.a.x) / l }; let one = 0
    for (const t of [.2, .5, .8]) { const p = { x: e.a.x + (e.b.x - e.a.x) * t, y: e.a.y + (e.b.y - e.a.y) * t }, [u, v] = [1, -1].map(k => !!faceAt(g, { x: p.x + n.x * k * 5, y: p.y + n.y * k * 5 })); if (u !== v) one++ }
    return one > 1
  }); rims.set(g, r); return r
}
