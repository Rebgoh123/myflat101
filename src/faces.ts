// One wall as you see it from inside a room, and the sections you have given it.
import { analyse, clearSides, dist, faceAt, inside, uid, type Face, type Graph, type Level, type Pt } from './model'
import { paintOf } from './paints'
/** A section, as fractions of the wall from the left end and up from the floor. Without a look it keeps the room's paint. */
export type Part = { id: string; x0: number; x1: number; y0: number; y1: number; look?: string; color?: string }
/** `c` is a point on the wall and `n` the way it faces, so the design finds its wall again after walls are moved or joined. */
export type WallFace = { id: string; room: string; c: Pt; n: Pt; parts: Part[]; /** The look a theme gave it. Once somebody changes the wall it no longer matches, and the wall is theirs. */ auto?: string }
export type Hole = { x0: number; x1: number; y0: number; y1: number; kind: string; /** A door drawn closed. */ shut?: boolean }
/** `a` is the left end and `b` the right, looking at the wall from the room. */
export type Run = { a: Pt; b: Pt; r: Pt; n: Pt; len: number; holes: Hole[]; room: string }

const seen = new WeakMap<Face, { o: unknown; h: number; runs: Run[] }>()
export function runs(L: Pick<Level, 'openings' | 'height'>, g: Graph, f: Face): Run[] {
  const hit = seen.get(f); if (hit && hit.o === L.openings && hit.h === L.height) return hit.runs; const out: Run[] = []
  for (const s of clearSides(g, f).sides) {
    if (s.len < 12) continue; const m = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 }; let r = { x: (s.b.x - s.a.x) / s.len, y: (s.b.y - s.a.y) / s.len }, n = { x: -r.y, y: r.x }, a = s.a, b = s.b
    if (!inside({ x: m.x + n.x * 2, y: m.y + n.y * 2 }, f.poly)) n = { x: -n.x, y: -n.y }
    if (r.x * n.y - r.y * n.x < 0) { r = { x: -r.x, y: -r.y }; a = s.b; b = s.a }
    const holes: Hole[] = [], on = g.edges.filter(e => { const l = dist(e.a, e.b) || 1, q = { x: (e.a.x + e.b.x) / 2 - a.x, y: (e.a.y + e.b.y) / 2 - a.y }, d = -(q.x * n.x + q.y * n.y), x = q.x * r.x + q.y * r.y; return Math.abs(((e.b.x - e.a.x) * n.x + (e.b.y - e.a.y) * n.y) / l) < .05 && d > -1 && d < e.wall.t / 2 + 12 && x > -l / 2 && x < s.len + l / 2 })
    const at = (p: Pt) => (p.x - a.x) * r.x + (p.y - a.y) * r.y; let solid = 0
    for (const e of on) if (e.wall.open) { const x = [at(e.a), at(e.b)].sort((p, q) => p - q); holes.push({ x0: Math.max(0, x[0]), x1: Math.min(s.len, x[1]), y0: 0, y1: L.height, kind: 'open' }) } else solid++
    if (!solid) continue
    for (const id of new Set(on.filter(e => !e.wall.open).map(e => e.wall.id))) { const w = on.find(e => e.wall.id === id)!.wall, l = dist(w.a, w.b) || 1; for (const o of L.openings) if (o.wall === id) { const x = at({ x: w.a.x + (w.b.x - w.a.x) * o.at / l, y: w.a.y + (w.b.y - w.a.y) * o.at / l }); if (x + o.w / 2 > 1 && x - o.w / 2 < s.len - 1) holes.push({ x0: Math.max(0, x - o.w / 2), x1: Math.min(s.len, x + o.w / 2), y0: o.sill, y1: o.kind === 'half' ? L.height : Math.min(L.height, o.sill + o.h), kind: o.kind, ...(o.shut ? { shut: true } : {}) }) } }
    out.push({ a, b, r, n, len: s.len, holes, room: f.room?.id ?? '' })
  }
  seen.set(f, { o: L.openings, h: L.height, runs: out }); return out
}
const off = (r: Run, p: Pt) => { const x = (p.x - r.a.x) * r.r.x + (p.y - r.a.y) * r.r.y, d = Math.abs((p.x - r.a.x) * r.n.x + (p.y - r.a.y) * r.n.y); return Math.hypot(d, Math.max(0, -x, x - r.len)) }
/** The wall a design belongs to now. */
export function runOf(L: Pick<Level, 'openings' | 'height'>, g: Graph, w: WallFace) {
  const f = g.faces.find(f => f.room?.id === w.room) ?? faceAt(g, { x: w.c.x + w.n.x * 15, y: w.c.y + w.n.y * 15 }); if (!f) return undefined
  let best: Run | undefined, d = 160; for (const r of runs(L, g, f)) if (r.n.x * w.n.x + r.n.y * w.n.y > .97) { const q = off(r, w.c); if (q < d) { d = q; best = r } } return best
}
const same = (a: Run, b: Run) => a.room === b.room && dist(a.a, b.a) < 2 && dist(a.b, b.b) < 2
export const faceOf = (L: Level, g: Graph, r: Run) => L.faces?.find(w => { const q = runOf(L, g, w); return q && same(q, r) })
/** The wall behind a click: which wall, how far along, and which side of it. */
export function runAt(L: Level, g: Graph, wall: string, at: number, side?: number): Run | undefined {
  const e = g.edges.find(e => e.wall.id === wall && at >= e.from - .5 && at <= e.to + .5 && !e.wall.open); if (!e) return undefined
  const l = dist(e.a, e.b) || 1, u = { x: (e.b.x - e.a.x) / l, y: (e.b.y - e.a.y) / l }, p = { x: e.a.x + u.x * (at - e.from), y: e.a.y + u.y * (at - e.from) }
  for (const s of side ? [side, -side] : [1, -1]) { const n = { x: -u.y * s, y: u.x * s }, f = faceAt(g, { x: p.x + n.x * (e.wall.t / 2 + 3), y: p.y + n.y * (e.wall.t / 2 + 3) }); if (!f) continue; const q = runs(L, g, f).filter(r => r.n.x * n.x + r.n.y * n.y > .97).sort((a, b) => off(a, p) - off(b, p))[0]; if (q && off(q, p) < e.wall.t + 20) return q }
  return undefined
}
export const whole = (): Part => ({ id: uid(), x0: 0, x1: 1, y0: 0, y1: 1 })
/** Finds or starts the design for a wall. Used while editing. */
export function openFace(L: Level, r: Run, id?: string): WallFace {
  L.faces ??= []; let w = L.faces.find(w => w.id === id); if (!w) { w = { id: uid(), room: r.room, c: { x: (r.a.x + r.b.x) / 2, y: (r.a.y + r.b.y) / 2 }, n: { ...r.n }, parts: [whole()] }; L.faces.push(w) } return w
}
/** After walls change: follow each design to where its wall went, and drop those whose wall is gone. */
export function followFaces(L: Level) {
  if (!L.faces?.length) return; const g = analyse(L), keep: WallFace[] = []
  for (const w of L.faces) {
    const r = runOf(L, g, w); if (!r || keep.some(k => same(runOf(L, g, k)!, r))) continue; const c = { x: (r.a.x + r.b.x) / 2, y: (r.a.y + r.b.y) / 2 }
    if (w.room !== r.room) w.room = r.room; if (dist(w.c, c) > .5) w.c = c; if (Math.abs(w.n.x - r.n.x) + Math.abs(w.n.y - r.n.y) > .001) w.n = { ...r.n }; keep.push(w)
  }
  if (keep.length !== L.faces.length) L.faces = keep
}
type R4 = [number, number, number, number]
/** Ready-made ways to split a wall. The first section is the one to decorate. */
export const LAYOUTS: { id: string; name: string; make: (r: Run, H: number) => R4[] }[] = [
  { id: 'whole', name: 'Whole wall', make: () => [[0, 1, 0, 1]] },
  { id: 'lower', name: 'Lower half', make: (_, H) => [[0, 1, 0, 110 / H], [0, 1, 110 / H, 1]] },
  { id: 'middle', name: 'Middle', make: () => [[.25, .75, 0, 1], [0, .25, 0, 1], [.75, 1, 0, 1]] },
  { id: 'left', name: 'Left side', make: () => [[0, .38, 0, 1], [.38, 1, 0, 1]] },
  { id: 'right', name: 'Right side', make: () => [[.62, 1, 0, 1], [0, .62, 0, 1]] },
  { id: 'columns', name: 'Three panels', make: () => [[1 / 3, 2 / 3, 0, 1], [0, 1 / 3, 0, 1], [2 / 3, 1, 0, 1]] },
  { id: 'band', name: 'Band', make: (_, H) => [[0, 1, 90 / H, 150 / H], [0, 1, 0, 90 / H], [0, 1, 150 / H, 1]] },
  { id: 'arch', name: 'Two-tone', make: () => [[0, .5, 0, 1], [.5, 1, 0, 1]] },
]
/** Lines you can drag between sections. */
export function lines(P: Part[]) {
  const out: { x?: number; y?: number; from: number; to: number }[] = [], eq = (a: number, b: number) => Math.abs(a - b) < .002
  for (const [k, a, b, c, d] of [['x', 'x0', 'x1', 'y0', 'y1'], ['y', 'y0', 'y1', 'x0', 'x1']] as const) for (const v of P.map(p => p[a]).filter((v, i, A) => v > .002 && A.findIndex(q => eq(q, v)) === i)) { const T = P.filter(p => eq(p[a], v) || eq(p[b], v)); out.push({ [k]: v, from: Math.min(...T.map(p => p[c])), to: Math.max(...T.map(p => p[d])) }) }
  return out
}
export function slide(P: Part[], k: 'x' | 'y', was: number, to: number, min: number) {
  const a = k === 'x' ? 'x0' : 'y0', b = k === 'x' ? 'x1' : 'y1', L = P.filter(p => Math.abs(p[b] - was) < .002), R = P.filter(p => Math.abs(p[a] - was) < .002), v = Math.max(Math.max(...L.map(p => p[a])) + min, Math.min(Math.min(...R.map(p => p[b])) - min, to))
  for (const p of L) p[b] = v; for (const p of R) p[a] = v; return v
}

/** How a finish is built: flat, or with real depth. */
export type Shape = 'paint' | 'paper' | 'sheet' | 'boards' | 'flute' | 'slat' | 'mould'
export type Look = { id: string; name: string; group: string; shape: Shape; tones: [string, string][] }
const OAKS: [string, string][] = [['Natural oak', '#c39a6b'], ['Pale oak', '#d8bf9c'], ['Honey oak', '#b98a55'], ['Amber oak', '#a8693d'], ['Smoked oak', '#6f5a48'], ['Walnut', '#7d4e2d'], ['Grey oak', '#a49d93'], ['Black oak', '#35322f']]
const SOFT: [string, string][] = [['White', '#f1efea'], ['Cream', '#e6dcc9'], ['Sage', '#a9b4a0'], ['Deep green', '#3f5a50'], ['Blue grey', '#6f8794'], ['Navy', '#2c3950'], ['Clay', '#b98d78'], ['Black', '#2b2b2d']]
export const GROUPS = ['Paint', 'Wood', 'Stone', 'Tiles', 'Concrete', 'Fabric'] as const
export const LOOKS: Look[] = [
  { id: 'paint', name: 'Paint', group: 'Paint', shape: 'paint', tones: [] },
  { id: 'panelling', name: 'Panelling', group: 'Paint', shape: 'mould', tones: SOFT },
  { id: 'boards', name: 'Wood panels', group: 'Wood', shape: 'boards', tones: OAKS },
  { id: 'slats', name: 'Wood slats', group: 'Wood', shape: 'slat', tones: OAKS },
  { id: 'fluted', name: 'Fluted wood', group: 'Wood', shape: 'flute', tones: OAKS },
  { id: 'grain', name: 'Painted wood', group: 'Wood', shape: 'boards', tones: SOFT },
  { id: 'marble', name: 'Marble', group: 'Stone', shape: 'sheet', tones: [['White', '#f0eeea'], ['White with gold', '#f3efe8'], ['Cream', '#e8dcc8'], ['Grey', '#b9b8b6'], ['Charcoal', '#53575b'], ['Black', '#26262a'], ['Green', '#38504a'], ['Blue with gold', '#a8c3c8']] },
  { id: 'travertine', name: 'Travertine', group: 'Stone', shape: 'sheet', tones: [['Ivory', '#e4dac8'], ['Sand', '#d3c1a5'], ['Silver', '#bdb8b0'], ['Walnut', '#96785c']] },
  { id: 'slate', name: 'Slate', group: 'Stone', shape: 'sheet', tones: [['Blue grey', '#5f6c72'], ['Grey green', '#6d7873'], ['Charcoal', '#43474a'], ['Warm grey', '#8b857d']] },
  { id: 'veinslab', name: 'Veined slab', group: 'Stone', shape: 'sheet', tones: [['Stone grey', '#5d5651'], ['Graphite', '#4a4745'], ['Light grey', '#b5b1ab'], ['Beige', '#cbbfae']] },
  { id: 'chips', name: 'Terrazzo', group: 'Stone', shape: 'sheet', tones: [['White', '#e6e4de'], ['Grey', '#bdbdbb'], ['Mint', '#cfe0d6'], ['Pink', '#e3c7bd']] },
  { id: 'big', name: 'Large tiles', group: 'Tiles', shape: 'sheet', tones: [['White', '#eceae6'], ['Sand', '#d9ccb8'], ['Stone grey', '#bdbab4'], ['Charcoal', '#5d5f61']] },
  { id: 'marbletile', name: 'Marble tiles', group: 'Tiles', shape: 'sheet', tones: [['White', '#f0eeea'], ['Cream', '#e8dcc8'], ['Grey', '#b9b8b6'], ['Black', '#26262a']] },
  { id: 'layered', name: 'Layered stone tiles', group: 'Tiles', shape: 'sheet', tones: [['Light grey', '#bdb9b3'], ['Mid grey', '#97938d'], ['Beige', '#cdc1ae'], ['Charcoal', '#5c5a58']] },
  { id: 'grit', name: 'Fine stone tiles', group: 'Tiles', shape: 'sheet', tones: [['Grey', '#8c867f'], ['Light grey', '#bfbab4'], ['Sand', '#c4b7a4'], ['Charcoal', '#5b5856']] },
  { id: 'veintile', name: 'Veined dark tiles', group: 'Tiles', shape: 'sheet', tones: [['Black brown', '#3a3531'], ['Graphite', '#54534f'], ['Deep green', '#3b4a43'], ['Grey', '#8a8680']] },
  { id: 'square', name: 'Small squares', group: 'Tiles', shape: 'sheet', tones: [['White', '#f0efeb'], ['Sage', '#a6b39e'], ['Sea green', '#5f8c84'], ['Sky', '#a9c0cc'], ['Terracotta', '#b5694a'], ['Pink', '#dcb7ab']] },
  { id: 'subway', name: 'Brick tiles', group: 'Tiles', shape: 'sheet', tones: [['White', '#f0efeb'], ['Sage', '#a6b39e'], ['Deep green', '#2f4f45'], ['Navy', '#2f4059'], ['Black', '#2c2d2f']] },
  { id: 'kitkat', name: 'Finger tiles', group: 'Tiles', shape: 'sheet', tones: [['White', '#efeeea'], ['Sage', '#a6b39e'], ['Deep green', '#3b5b50'], ['Clay', '#b98a72'], ['Blue', '#5d7f96']] },
  { id: 'cement', name: 'Concrete', group: 'Concrete', shape: 'sheet', tones: [['Light', '#c4c2be'], ['Mid', '#96938e'], ['Dark', '#5b5c5f']] },
  { id: 'lime', name: 'Limewash', group: 'Concrete', shape: 'paper', tones: [['Chalk', '#ebe7de'], ['Sand', '#d8cab4'], ['Clay', '#c2a08a'], ['Mist', '#b9c2be'], ['Olive', '#8d8f76'], ['Charcoal', '#5a5b5c']] },
  { id: 'weave', name: 'Linen', group: 'Fabric', shape: 'paper', tones: [['Cream', '#e9e0d0'], ['Sage', '#b5bfa2'], ['Teal', '#7fa09a'], ['Navy', '#40566b'], ['Taupe', '#a89a86'], ['Brown', '#6f5f53']] },
  { id: 'emboss', name: 'Embossed stripe', group: 'Fabric', shape: 'paper', tones: [['White', '#f0eee9'], ['Peach', '#e8d0bb'], ['Beige', '#cdb798'], ['Grey', '#8f9594']] },
  { id: 'gold', name: 'Brushed gold', group: 'Fabric', shape: 'paper', tones: [['Gold', '#b98f45'], ['Champagne', '#cdb78d'], ['Bronze', '#7d5f38']] },
]
export const LOOK = Object.fromEntries(LOOKS.map(l => [l.id, l])) as Record<string, Look>
/** What a section is called in lists: Nippon colours keep their code. */
export const lookName = (look: string | undefined, color?: string) => { if (!look || !color) return "Room's wall colour"; const l = LOOK[look]; if (look === 'paint') { const p = paintOf(color); return p ? `Paint, ${p[0]} (Nippon ${p[1]})` : `Paint, ${color}` } const p = paintOf(color); return `${l.name}, ${l.tones.find(t => t[1] === color)?.[0] ?? (p ? `${p[0]} (Nippon ${p[1]})` : color)}` }
export type Cell = { a: number; b: number; lo: number; hi: number }
/** The free areas of x0..x1 × y0..y1 once the holes are taken out, as tall strips. */
export function cells(x0: number, x1: number, y0: number, y1: number, holes: Hole[]): Cell[] {
  const xs = [...new Set([x0, x1, ...holes.flatMap(h => [h.x0, h.x1]).filter(x => x > x0 && x < x1)])].sort((a, b) => a - b), out: Cell[] = []
  for (let i = 0; i + 1 < xs.length; i++) { const a = xs[i], b = xs[i + 1]; if (b - a < .3) continue; let at = y0; for (const h of holes.filter(h => h.x0 < b - .1 && h.x1 > a + .1).sort((p, q) => p.y0 - q.y0)) { if (h.y0 > at + .3) out.push({ a, b, lo: at, hi: Math.min(h.y0, y1) }); at = Math.max(at, h.y1); if (at >= y1) break } if (at < y1 - .3) out.push({ a, b, lo: at, hi: y1 }) }
  return out.filter(c => c.hi - c.lo > .3)
}
/** Area of a section in m², without its doors and windows. */
export const partArea = (p: Part, r: Run, H: number) => cells(p.x0 * r.len, p.x1 * r.len, p.y0 * H, p.y1 * H, r.holes).reduce((s, c) => s + (c.b - c.a) * (c.hi - c.lo), 0) / 1e4
