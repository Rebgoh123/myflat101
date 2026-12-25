import { plan, STARTS, type Make } from './make'
import { analyse, corners, dist, faceAt, inside, overlap, type Item, type Level, type Pt, type Rect } from './model'
import { blockers } from './walls'

/** The front of a bomb shelter door: where a piece hiding it goes, and how much wall there is on each side. */
export type Spot = { door: string; doorW: number; p: Pt; /** Out of the wall, and to the right as seen from the front. */ out: Pt; right: Pt; rot: number; left: number; rightward: number; d: number }
/** Extra width a hidden door needs, so the thick steel door behind it can still swing open fully. */
export const CLEAR = 16
export function shelterDoor(L: Level): Spot | null {
  const g = analyse(L), room = L.rooms.find(r => /shelter|bomb/i.test(r.name)), face = room && g.faces.find(f => f.room?.id === room.id); if (!face) return null
  for (const o of L.openings) {
    const w = L.walls.find(w => w.id === o.wall); if (o.kind !== 'door' || !w) continue
    const n = dist(w.a, w.b) || 1, u = { x: (w.b.x - w.a.x) / n, y: (w.b.y - w.a.y) / n }, c = { x: w.a.x + u.x * o.at, y: w.a.y + u.y * o.at }, S = [1, -1].map(k => { const v = { x: -u.y * k, y: u.x * k }; return { v, f: faceAt(g, { x: c.x + v.x * (w.t / 2 + 8), y: c.y + v.y * (w.t / 2 + 8) }) } }), out = S.find(q => q.f && q.f !== face); if (!out || !S.some(q => q.f === face)) continue
    const v = out.v, rot = (Math.round(Math.atan2(-v.x, v.y) * 180 / Math.PI) + 360) % 360, a = rot * Math.PI / 180, right = { x: Math.cos(a), y: Math.sin(a) }, p = { x: c.x + v.x * (w.t / 2 + .3), y: c.y + v.y * (w.t / 2 + .3) }, poly = out.f!.poly
    const box = (l: number, r: number, d: number): Rect => ({ x: p.x + right.x * (r - l) / 2 + v.x * d / 2, y: p.y + right.y * (r - l) / 2 + v.y * d / 2, w: l + r, d, rot }), real = g.edges.filter(e => !e.wall.open && e.wall.id !== w.id)
    const bad = (l: number, r: number, d: number) => { const R = box(l, r, d); return corners(R, -1).some(c => !inside(c, poly)) || real.some(e => overlap(R, { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2, w: dist(e.a, e.b), d: e.wall.t, rot: Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x) * 180 / Math.PI })) || L.openings.some(q => q.id !== o.id && q.kind !== 'window' && blockers({ ...L, items: [{ id: 'try', kind: 'made', h: 200, elev: 0, ...R } as Item] }, q).length > 0) }
    // From one end of the shelter's wall to the other, and no further.
    const ends = [w.a, w.b].map(e => (e.x - c.x) * right.x + (e.y - c.y) * right.y), maxR = Math.min(200, Math.max(...ends) + w.t / 2), maxL = Math.min(200, -Math.min(...ends) + w.t / 2)
    const least = (o.w + CLEAR) / 2; for (const d of [40, 34, 28]) { if (bad(least, least, d)) continue; let l = least, r = least; for (let k = 0; k < 400; k++) { if (l + .5 <= maxL && !bad(l + .5, r, d)) l += .5; if (r + .5 <= maxR && !bad(l, r + .5, d)) r += .5 } return { door: o.id, doorW: o.w, p, out: v, right, rot, left: l, rightward: r, d } }
  }
  return null
}
/** Flush doors across the wall, with the one in front of the shelter hidden among them. */
export function concealing(s: Spot, height: number): { w: number; d: number; h: number; make: Make } {
  const half = (s.doorW + CLEAR) / 2, side = (n: number) => n - half >= 22 ? n - half : 0, l = side(s.left), r = side(s.rightward), door = (w: number) => ({ w, cells: [{ h: 1, is: 'door' as const, n: Math.max(1, Math.round(w / 55)) }] })
  return { w: l + half * 2 + r, d: s.d, h: height, make: { ...structuredClone(STARTS.find(q => q.id === 'conceal')!.make), ajar: false, cols: [...(l ? [door(l)] : []), { w: half * 2, cells: [{ h: 1, is: 'hidden' as const, n: 1 }] }, ...(r ? [door(r)] : [])] } }
}
/** Where the piece stands so that its hidden door is right in front of the shelter's, whatever its size is now. */
export function lineUp(s: Spot, q: { w: number; d: number; h: number; make: Make }) { const b = plan(q.make, q).boxes.find(b => b.is === 'hidden'), k = b ? q.w / 2 - (b.x0 + b.x1) / 2 : 0; return { x: s.p.x + s.right.x * k + s.out.x * q.d / 2, y: s.p.y + s.right.y * k + s.out.y * q.d / 2, rot: s.rot } }
