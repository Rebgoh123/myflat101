// Where people come in. A plan can lose its front door on the way in, and then nothing would stop a cabinet from standing across it.
import { analyse, dist, faceAt, uid, type Face, type Graph, type Level, type Opening, type Rect } from './model'

const sides = (g: Graph, x: number, y: number, ux: number, uy: number, d: number) => [1, -1].map(k => faceAt(g, { x: x - uy * k * d, y: y + ux * k * d }))
/** True when some door or open gap leads out of the home. */
function leadsOut(L: Level, g: Graph) {
  return L.openings.some(o => { if (o.kind !== 'door' && o.kind !== 'gap') return false; const w = L.walls.find(w => w.id === o.wall); if (!w || w.open) return false; const n = dist(w.a, w.b) || 1, ux = (w.b.x - w.a.x) / n, uy = (w.b.y - w.a.y) / n, S = sides(g, w.a.x + ux * o.at, w.a.y + uy * o.at, ux, uy, w.t / 2 + 10); return S.some(f => f) && S.some(f => !f) })
}
/** The front door: where it is and which way leads in. */
export function frontDoor(L: Level, g: Graph): { at: { x: number; y: number }; into: { x: number; y: number }; room: string } | null {
  const all = [...L.openings, ...(m => m ? [{ ...m, kind: 'door' as const }] : [])(missingDoor(L, g))].flatMap(o => {
    if (o.kind !== 'door' && o.kind !== 'gap') return []; const w = L.walls.find(w => w.id === o.wall); if (!w || w.open) return []
    const n = dist(w.a, w.b) || 1, ux = (w.b.x - w.a.x) / n, uy = (w.b.y - w.a.y) / n, at = { x: w.a.x + ux * o.at, y: w.a.y + uy * o.at }, [p, q] = sides(g, at.x, at.y, ux, uy, w.t / 2 + 10), f = p ?? q; if (p && q || !f?.room || /shelter|bomb/i.test(f.room.name)) return []
    const k = p ? 1 : -1; return [{ at, into: { x: -uy * k, y: ux * k }, room: f.room.id, cost: (lived(f) ? 0 : f.room.type === 'kitchen' ? 2 : 4) + (o.kind === 'door' ? 0 : 1) }]
  }).sort((a, b) => a.cost - b.cost)
  return all[0] ?? null
}
const lived = (f?: Face | null) => f?.room?.type === 'living' || f?.room?.type === 'dining'
/** The likeliest place for a front door that is missing: a plain outer wall of the living room, or of the kitchen where the way in passes it, close to the bomb shelter or the kitchen. Null when the home has one, or when there is nothing to go by. */
export function missingDoor(L: Level, g: Graph = analyse(L)): { wall: string; at: number; w: number; r: Rect } | null {
  if (!g.faces.some(lived) || leadsOut(L, g)) return null
  // In an HDB flat the way in passes between the shelter and the kitchen, so both count.
  const by = [g.faces.find(f => /shelter|bomb/i.test(f.room?.name ?? '')), g.faces.find(f => f.room?.type === 'kitchen')].filter(f => !!f); if (!by.length) return null
  // Where the kitchen runs into the living room, the way in is often counted as kitchen.
  const openPlan = g.edges.some(e => e.wall.open && (S => S.some(lived) && S.some(f => f?.room?.type === 'kitchen'))((n => sides(g, (e.a.x + e.b.x) / 2, (e.a.y + e.b.y) / 2, (e.b.x - e.a.x) / n, (e.b.y - e.a.y) / n, 14))(dist(e.a, e.b) || 1)))
  let best: ReturnType<typeof missingDoor> = null, low = Infinity
  for (const e of g.edges) {
    const n = dist(e.a, e.b); if (e.wall.open || n < 90) continue
    const ux = (e.b.x - e.a.x) / n, uy = (e.b.y - e.a.y) / n, x = (e.a.x + e.b.x) / 2, y = (e.a.y + e.b.y) / 2, S = sides(g, x, y, ux, uy, e.wall.t / 2 + 10)
    if (!S.some(f => lived(f) || f?.room?.type === 'kitchen') || !S.some(f => !f) || L.openings.some(o => o.wall === e.wall.id && o.at + o.w / 2 > e.from && o.at - o.w / 2 < e.to)) continue
    const cost = by.reduce((s, f) => s + Math.min(...f.poly.map(p => dist(p, { x, y }))), 0) / by.length + Math.abs(n - 190) * .6 + (e.wall.fixed ? 120 : 0) + (S.some(lived) || openPlan ? 0 : 60); if (cost >= low) continue
    low = cost; const w = Math.min(100, n - 16); best = { wall: e.wall.id, at: (e.from + e.to) / 2, w, r: { x, y, w: Math.min(n, 210), d: 170, rot: Math.atan2(uy, ux) * 180 / Math.PI } }
  }
  return best
}
export const doorFor = (m: NonNullable<ReturnType<typeof missingDoor>>): Opening => ({ id: uid(), wall: m.wall, kind: 'door', at: m.at, w: m.w, h: 210, sill: 0 })
