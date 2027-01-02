/**
 * Furniture people build themselves: columns from left to right, each split into sections from top to bottom.
 * Widths and heights are shares, so a design keeps its proportions when the whole piece is resized.
 */
export type Fill = 'open' | 'door' | 'glass' | 'drawer' | 'rail' | 'gap' | 'tv' | 'hidden'
export type Cell = { h: number; is: Fill; /** Shelves inside, doors across, or drawers stacked. */ n?: number; /** A single door with its hinge on the other side. */ flip?: boolean; /** A hidden light along the top of an open section. */ lit?: boolean }
export type Make = { name?: string; cols: { w: number; cells: Cell[] }[]; base: 'legs' | 'plinth' | 'floor'; lift: number; pull: 'line' | 'bar' | 'knob' | 'none'; /** The television hangs on a flat panel against the wall, and what is under it stands free of it. */ flat?: boolean; /** Doors and drawers in a finish of their own; the colour is the piece's third one. */ front?: 'paint' | 'wood'; /** Open sections have no back. */ airy?: boolean; /** Hidden doors are drawn open. */ ajar?: boolean; /** A single hidden door hinges on the right. */ flip?: boolean }
export const FILLS: Fill[] = ['open', 'door', 'glass', 'drawer', 'rail', 'tv', 'hidden', 'gap'], MOST = 8
export const SHUT = (f: Fill) => f === 'door' || f === 'glass' || f === 'drawer' || f === 'hidden'
type Size = { w: number; d: number; h: number }
const num = (v: unknown, lo: number, hi: number, or: number) => { const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN; return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : or }
/** Makes any design safe to draw, whoever wrote it. */
export function sane(m: any): Make {
  const cols = (Array.isArray(m?.cols) ? m.cols : []).slice(0, MOST).map((c: any) => ({ w: num(c?.w, 1, 1200, 40), cells: (Array.isArray(c?.cells) ? c.cells : []).slice(0, MOST).map((k: any) => ({ h: num(k?.h, 1, 1200, 30), is: FILLS.includes(k?.is) ? k.is as Fill : 'open' as Fill, ...(k?.n === undefined || k.n === null ? {} : { n: Math.round(num(k.n, 0, 10, 1)) }), ...(k?.flip ? { flip: true } : {}), ...(k?.lit ? { lit: true } : {}) })) })).filter((c: any) => c.cells.length)
  return { ...(typeof m?.name === 'string' && m.name.trim() ? { name: m.name.trim().slice(0, 60) } : {}), cols: cols.length ? cols : [{ w: 1, cells: [{ h: 1, is: 'open', n: 1 }] }], base: ['legs', 'plinth', 'floor'].includes(m?.base) ? m.base : 'floor', lift: num(m?.lift, 0, 80, 10), pull: ['line', 'bar', 'knob', 'none'].includes(m?.pull) ? m.pull : 'bar', ...(m?.front === 'paint' || m?.front === 'wood' ? { front: m.front } : {}), ...(m?.flat ? { flat: true } : {}), ...(m?.airy ? { airy: true } : {}), ...(m?.ajar ? { ajar: true } : {}), ...(m?.flip ? { flip: true } : {}) }
}
export type Box = { c: number; k: number; x0: number; x1: number; y0: number; y1: number; is: Fill; n: number; flip?: boolean; lit?: boolean }
export const BOARD = 1.8
/** How many shelves, doors or drawers a section has when nobody said. */
export const usual = (is: Fill, w: number, h: number) => is === 'door' || is === 'glass' ? Math.max(1, Math.min(6, Math.round(w / 50))) : is === 'drawer' ? Math.max(1, Math.min(10, Math.round(h / 22))) : is === 'hidden' ? (w > 115 ? 2 : 1) : is === 'open' ? Math.max(0, Math.min(10, Math.round(h / 35) - 1)) : 0
/** Every section in cm from the bottom left of the front. */
export function plan(m: Make, s: Size) {
  const lift = m.base === 'floor' ? 0 : Math.min(m.lift, s.h * .7), allGap = m.cols.every(c => c.cells.every(k => k.is === 'gap')), top = Math.min(allGap ? 3 : BOARD, s.h * .3), y1 = s.h - top, sw = m.cols.reduce((a, c) => a + c.w, 0), xs = [0], boxes: Box[] = [], foot: number[] = []
  m.cols.forEach((c, i) => { const x0 = xs[i], x1 = x0 + s.w * c.w / sw, sh = c.cells.reduce((a, k) => a + k.h, 0); xs.push(x1); let y = y1, low = y1
    c.cells.forEach((k, j) => { const h = (y1 - lift) * k.h / sh, b = { c: i, k: j, x0, x1, y0: y - h, y1: y, is: k.is, n: k.n ?? usual(k.is, x1 - x0, h), flip: k.flip, lit: k.lit }; if (k.is !== 'gap') low = b.y0; if (SHUT(k.is)) b.n = Math.max(1, b.n); boxes.push(b); y -= h }); foot.push(c.cells[c.cells.length - 1].is === 'hidden' ? 0 : low) })
  return { lift, top, y1, xs, boxes, foot }
}
/** Where upright boards stand: at each column edge, wherever a section beside it needs a side. */
export function uprights(m: Make, s: Size) {
  const P = plan(m, s), out: { x: number; y0: number; y1: number }[] = []
  P.xs.forEach((x, i) => { const iv = P.boxes.filter(b => b.is !== 'gap' && !(m.flat && b.is === 'tv') && (b.c === i || b.c === i - 1)).map(b => [b.y0, b.y1]).sort((a, b) => a[0] - b[0]), J: number[][] = []; for (const [a, b] of iv) { const l = J[J.length - 1]; if (l && a <= l[1] + .01) l[1] = Math.max(l[1], b); else J.push([a, b]) } for (const [y0, y1] of J) out.push({ x: i === 0 ? BOARD / 2 : i === P.xs.length - 1 ? s.w - BOARD / 2 : x, y0, y1 }) })
  return out
}
/** What it stands on: runs of columns that start at the same height, and whether each end needs a leg. */
export function stands(m: Make, s: Size) {
  const P = plan(m, s), R: { x0: number; x1: number; foot: number; left: boolean; right: boolean }[] = []
  P.foot.forEach((f, i) => { const l = R[R.length - 1]; if (l && Math.abs(l.foot - f) < .01) l.x1 = P.xs[i + 1]; else R.push({ x0: P.xs[i], x1: P.xs[i + 1], foot: f, left: true, right: true }) })
  R.forEach(r => { const low = r.foot <= P.lift + .01; r.left = low || r.x0 < .01; r.right = low || r.x1 > s.w - .01 }); return { P, runs: R }
}
/** How far each front corner is rounded, in cm. A curve stops before a television or a hidden door, which must stay flat. */
export function arcs(it: Size & { curve?: 'left' | 'right' | 'both'; bend?: number }, m: Make): [number, number] {
  if (!it.curve) return [0, 0]; const P = plan(m, it), flat = (c: number) => m.cols[c].cells.some(k => k.is === 'tv' || k.is === 'hidden'), n = m.cols.length; let a = 0, z = n - 1; while (a < n && !flat(a)) a++; while (z >= 0 && !flat(z)) z--
  const want = Math.min(it.bend ?? Math.min(36, it.d - 4), it.d, it.w / (it.curve === 'both' ? 2 : 1)), r = (room: number) => { const v = Math.min(want, room); return v < 3 ? 0 : v }
  return [it.curve !== 'right' ? r(P.xs[a]) : 0, it.curve !== 'left' ? r(it.w - P.xs[z + 1]) : 0]
}
/** A deeper or shallower piece keeps its back where it was, so it never grows into the wall. */
export const deepen = (i: { x: number; y: number; rot: number; d: number }, d: number) => { const a = i.rot * Math.PI / 180, k = (d - i.d) / 2; i.x -= Math.sin(a) * k; i.y += Math.cos(a) * k; i.d = d }
const c = (w: number, ...cells: [number, Fill, number?, boolean?][]) => ({ w, cells: cells.map(([h, is, n, lit]) => ({ h, is, ...(n === undefined ? {} : { n }), ...(lit ? { lit } : {}) })) })
type Start = { id: string; name: string; size: Size; make: Make; color?: string; color2?: string; color3?: string; grain?: false }
export const STARTS: Start[] = [
  { id: 'tvwall', name: 'TV wall', size: { w: 300, d: 40, h: 250 }, make: { cols: [c(300, [186, 'tv'], [16, 'gap'], [30, 'door', 3], [18, 'gap'])], base: 'floor', lift: 0, pull: 'none', front: 'paint', flat: true }, color: '#b39b7f', color2: '#3b3733', color3: '#d8d1c5', grain: false },
  { id: 'tvstore', name: 'TV wall with storage', size: { w: 340, d: 40, h: 250 }, make: { cols: [c(90, [1, 'door', 2]), c(250, [186, 'tv'], [16, 'gap'], [30, 'door', 3], [18, 'gap'])], base: 'plinth', lift: 6, pull: 'none', front: 'paint', flat: true }, color: '#b39b7f', color2: '#3b3733', color3: '#d8d1c5', grain: false },
  { id: 'wardrobe', name: 'Wardrobe', size: { w: 200, d: 60, h: 250 }, make: { cols: [c(100, [1, 'door', 2]), c(100, [1, 'door', 2])], base: 'plinth', lift: 6, pull: 'line', front: 'paint' }, color: '#b39b7f', color2: '#3b3733', color3: '#d8d1c5', grain: false },
  { id: 'hall', name: 'Tall cabinet', size: { w: 160, d: 38, h: 250 }, make: { cols: [c(80, [112, 'door', 2], [34, 'open', 0, true], [94, 'door', 2]), c(80, [1, 'door', 2])], base: 'plinth', lift: 6, pull: 'none', front: 'paint' }, color: '#b39b7f', color2: '#3b3733', color3: '#d8d1c5', grain: false },
  { id: 'tv', name: 'TV console', size: { w: 200, d: 40, h: 48 }, make: { cols: [c(1, [30, 'door', 3], [18, 'gap'])], base: 'floor', lift: 0, pull: 'none', front: 'paint' }, color: '#b39b7f', color2: '#3b3733', color3: '#d8d1c5', grain: false },
  { id: 'chest', name: 'Chest of drawers', size: { w: 100, d: 45, h: 82 }, make: { cols: [c(1, [1, 'drawer', 3])], base: 'plinth', lift: 6, pull: 'line', front: 'paint' }, color: '#b39b7f', color2: '#3b3733', color3: '#d8d1c5', grain: false },
  { id: 'desk', name: 'Desk', size: { w: 140, d: 60, h: 74 }, make: { cols: [c(95, [1, 'gap']), c(45, [1, 'drawer', 2])], base: 'floor', lift: 0, pull: 'line', front: 'paint' }, color: '#b39b7f', color2: '#3b3733', color3: '#d8d1c5', grain: false },
  { id: 'table', name: 'Table', size: { w: 160, d: 85, h: 75 }, make: { cols: [c(1, [1, 'gap'])], base: 'legs', lift: 10, pull: 'none' }, color: '#b39b7f', color2: '#b39b7f', grain: false },
  { id: 'display', name: 'Glass cabinet', size: { w: 100, d: 38, h: 200 }, make: { cols: [c(1, [150, 'glass', 2], [50, 'drawer', 1])], base: 'plinth', lift: 6, pull: 'none' }, color: '#6d5f52', color2: '#3b3733', grain: false },
  { id: 'shelf', name: 'Bookshelf', size: { w: 120, d: 32, h: 200 }, make: { cols: [c(1, [130, 'open', 3], [70, 'door', 2])], base: 'plinth', lift: 6, pull: 'none', front: 'paint' }, color: '#b39b7f', color2: '#3b3733', color3: '#d8d1c5', grain: false },
  { id: 'conceal', name: 'Hide the bomb shelter', size: { w: 230, d: 40, h: 250 }, make: { cols: [c(70, [1, 'door', 1]), c(90, [1, 'hidden', 1]), c(70, [1, 'door', 1])], base: 'floor', lift: 8, pull: 'none', front: 'paint', ajar: true }, color: '#b39b7f', color2: '#3b3733', color3: '#d8d1c5', grain: false },
  { id: 'blank', name: 'Empty box', size: { w: 100, d: 40, h: 80 }, make: { cols: [c(1, [1, 'open', 0])], base: 'floor', lift: 10, pull: 'line' }, color: '#b39b7f', color2: '#3b3733', color3: '#d8d1c5', grain: false },
]
