import { panels, passes } from './carpentry'
import { plan, sane, SHUT } from './make'
import { overlap, type Doc, type Item, type Level, type Opening } from './model'

/** Ready pieces with doors or drawers that really open. */
const READY = ['builtin', 'wardrobe', 'dresser', 'night', 'sideboard', 'console', 'base', 'sink', 'hob', 'gas', 'island', 'upper', 'tall', 'vanity']
export const opens = (i: Item) => i.kind === 'boxup' ? i.front === 'doors' && panels(i).some(p => p.is === 'door' || p.is === 'drawer') : i.kind === 'made' ? plan(sane(i.make), i).boxes.some(b => SHUT(b.is)) : READY.includes(i.kind)
/** Where a door is, along the front of a box-up. */
const reachOf = (i: Item, p: { x: number; y: number }, w: number): [number, number] => { const a = i.rot * Math.PI / 180, x = (p.x - i.x) * Math.cos(a) + (p.y - i.y) * Math.sin(a) + i.w / 2; return [x - w / 2, x + w / 2] }
/** A real door closed for good behind carpentry, such as a hidden bomb shelter's. */
const hidden = (l: Level, o: Opening) => { const w = l.walls.find(w => w.id === o.wall); if (!w) return true; const n = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1, u = { x: (w.b.x - w.a.x) / n, y: (w.b.y - w.a.y) / n }, R = { x: w.a.x + u.x * o.at, y: w.a.y + u.y * o.at, w: Math.max(10, o.w - 12), d: w.t + 10, rot: Math.atan2(u.y, u.x) * 180 / Math.PI }; return !!o.shut && l.items.some(i => (i.kind === 'boxup' || i.kind === 'made') && i.h > 150 && overlap(R, i) && !(i.kind === 'boxup' && passes(i, ...reachOf(i, R, o.w)))) }
export type Which = 'cupboards' | 'rooms'
const cupboards = (l: Level) => l.items.filter(opens), rooms = (l: Level) => l.openings.filter(o => o.kind === 'door' && !hidden(l, o))
const isHide = (i: Item) => i.kind === 'made' && !!i.make?.cols.some(c => c.cells.some(k => k.is === 'hidden'))
/** How many there are, and how many stand open. */
export function doorsOf(l: Level) { const C = cupboards(l), R = rooms(l); return { cupboards: { all: C.length, open: C.filter(i => i.ajar || isHide(i) && i.make!.ajar).length }, rooms: { all: R.length, open: R.filter(o => !o.shut && !o.closed).length } } }
export function setDoors(d: Doc, n: number, which: Which[], open: boolean) {
  const l = d.levels[n]
  if (which.includes('cupboards')) for (const i of cupboards(l)) { if (open) i.ajar = true; else delete i.ajar; if (isHide(i)) { if (open) i.make!.ajar = true; else delete i.make!.ajar } }
  if (which.includes('rooms')) for (const o of rooms(l)) { if (open) { delete o.shut; delete o.closed } else o.closed = true }
}
