// The feature walls that come with a theme: one behind the TV and one behind the bed.
import { uid, type Graph, type Level } from './model'
import { faceOf, runs, type WallFace } from './faces'
import type { Theme } from './themes'

const sign = (look?: string, color?: string) => `${look}|${color}`
/** Is this wall still just as a theme left it? */
export const themed = (w: WallFace) => !!w.auto && w.parts.length === 1 && w.auto === sign(w.parts[0].look, w.parts[0].color)
/** Takes an earlier theme's feature walls out of these rooms and, given a theme, puts its own in. Walls somebody designed are never touched. */
export function finish(L: Level, g: Graph, ids: string[], t?: Theme) {
  if (L.faces?.some(w => ids.includes(w.room) && themed(w))) L.faces = L.faces.filter(w => !(ids.includes(w.room) && themed(w)))
  if (!t?.walls) return
  for (const f of g.faces) {
    const room = f.room; if (!room || !ids.includes(room.id)) continue; const bed = room.type === 'bedroom', mine = L.items.filter(i => bed ? /^bed/.test(i.kind) : i.kind === 'tv' || i.kind === 'made' && i.make?.name === 'TV wall'), all = mine.length ? runs(L, g, f) : []
    for (const i of mine) {
      const a = i.rot * Math.PI / 180, n = { x: -Math.sin(a), y: Math.cos(a) }, back = { x: i.x - n.x * i.d / 2, y: i.y - n.y * i.d / 2 }
      const r = all.find(r => { const q = { x: back.x - r.a.x, y: back.y - r.a.y }, x = q.x * r.r.x + q.y * r.r.y; return r.n.x * n.x + r.n.y * n.y > .97 && Math.abs(q.x * r.n.x + q.y * r.n.y) < 25 && x > 0 && x < r.len }); if (!r || faceOf(L, g, r)) continue
      const [look, color] = bed ? t.walls.bed : t.walls.tv; (L.faces ??= []).push({ id: uid(), room: room.id, c: { x: (r.a.x + r.b.x) / 2, y: (r.a.y + r.b.y) / 2 }, n: { ...r.n }, parts: [{ id: uid(), x0: 0, x1: 1, y0: 0, y1: 1, look, color }], auto: sign(look, color) }); break
    }
  }
}
