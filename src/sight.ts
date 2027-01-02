// What you look at from a doorway or from the end of a bed, worked out on the walls: walls stop the view, open doors do not.
import { dist, faceAt, type Graph, type Level, type Opening, type Pt, type Rect } from './model'
type Gate = { o: Opening; x: number; y: number; u: Pt; n: Pt; t: number; pass: boolean; bath: boolean; out: boolean }
export type Line = { a: Pt; b: Pt; gate: Gate }
export type Sight = { gates: Gate[]; lines: Line[]; cast: (p: Pt, d: Pt, far?: number) => number; /** The openings met going straight on from a point, nearest first. */ meets: (p: Pt, d: Pt) => { gate: Gate; at: number }[] }

export function sight(L: Level, g: Graph): Sight {
  const gates: Gate[] = L.openings.flatMap(o => { const w = L.walls.find(w => w.id === o.wall); if (!w) return []; const l = dist(w.a, w.b) || 1, u = { x: (w.b.x - w.a.x) / l, y: (w.b.y - w.a.y) / l }, n = { x: -u.y, y: u.x }, x = w.a.x + u.x * o.at, y = w.a.y + u.y * o.at, S = [1, -1].map(k => faceAt(g, { x: x + n.x * k * (w.t / 2 + 10), y: y + n.y * k * (w.t / 2 + 10) })); return [{ o, x, y, u, n, t: w.t, pass: !o.shut && o.kind !== 'window' && o.kind !== 'half', bath: S.some(f => f?.room?.type === 'bath'), out: S.some(f => !f) }] })
  const solid = L.walls.filter(w => !w.open).flatMap(w => {
    const l = dist(w.a, w.b); if (l < 1) return []; const at = (t: number) => ({ x: w.a.x + (w.b.x - w.a.x) * t / l, y: w.a.y + (w.b.y - w.a.y) * t / l }), out: [Pt, Pt][] = []; let t = 0
    for (const o of gates.filter(q => q.pass && q.o.wall === w.id).sort((a, b) => a.o.at - b.o.at)) { if (o.o.at - o.o.w / 2 > t) out.push([at(t), at(o.o.at - o.o.w / 2)]); t = Math.max(t, o.o.at + o.o.w / 2) } if (t < l) out.push([at(t), w.b]); return out
  })
  const cast = (p: Pt, d: Pt, far = 800) => { for (const [a, b] of solid) { const ex = b.x - a.x, ey = b.y - a.y, q = d.x * ey - d.y * ex; if (Math.abs(q) < 1e-6) continue; const wx = a.x - p.x, wy = a.y - p.y, t = (wx * ey - wy * ex) / q, m = (wx * d.y - wy * d.x) / q; if (t > 0 && t < far && m >= 0 && m <= 1) far = t } return far }
  const meets = (p: Pt, d: Pt) => { const far = cast(p, d); return gates.filter(q => !q.o.shut && q.o.kind !== 'half').flatMap(gate => { const { x, y, u, o } = gate, q = d.x * u.y - d.y * u.x; if (Math.abs(q) < 1e-6) return []; const wx = x - p.x, wy = y - p.y, at = (wx * u.y - wy * u.x) / q, m = (wx * d.y - wy * d.x) / q; return at > 0 && at <= far + 2 && Math.abs(m) <= o.w / 2 ? [{ gate, at }] : [] }).sort((a, b) => a.at - b.at) }
  const lines = gates.filter(q => q.pass).flatMap(gate => [1, -1].flatMap(k => [-.45, -.22, 0, .22, .45].map(f => { const d = { x: gate.n.x * k, y: gate.n.y * k }, a = { x: gate.x + gate.u.x * gate.o.w * f + d.x * (gate.t / 2 + 2), y: gate.y + gate.u.y * gate.o.w * f + d.y * (gate.t / 2 + 2) }, l = cast(a, d); return { a, b: { x: a.x + d.x * l, y: a.y + d.y * l }, gate } })))
  return { gates, lines, cast, meets }
}
/** Does a straight line pass over a piece? */
export function over(r: Rect, a: Pt, b: Pt) {
  const q = (r.rot * Math.PI) / 180, c = Math.cos(q), s = Math.sin(q), to = (p: Pt) => { const x = p.x - r.x, y = p.y - r.y; return [x * c + y * s, -x * s + y * c] }, [ax, ay] = to(a), [bx, by] = to(b); let lo = 0, hi = 1
  for (const [p, d, h] of [[ax, bx - ax, r.w / 2], [ay, by - ay, r.d / 2]]) { if (Math.abs(d) < 1e-9) { if (Math.abs(p) > h) return false; continue } const t = [(-h - p) / d, (h - p) / d].sort((m, n) => m - n); lo = Math.max(lo, t[0]); hi = Math.min(hi, t[1]) }
  return lo < hi
}
/** How many of the five lines out of each door pass over a piece, worst first. */
export const seen = (S: Sight, r: Rect, which: (g: Gate) => boolean) => { const n = new Map<Gate, number>(); for (const l of S.lines) if (which(l.gate) && over(r, l.a, l.b)) n.set(l.gate, (n.get(l.gate) ?? 0) + 1); return [...n].map(([gate, n]) => ({ gate, n })).sort((a, b) => b.n - a.n) }
