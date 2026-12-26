// Reads the room names printed on a floor plan by comparing word shapes, with no AI and nothing sent anywhere.
import { comps, readDigit, type Comp, type Ink } from './dims'
import type { Pt } from './model'

export type Word = Pt & { /** What it says, in capitals. */ t: string; /** A number printed after it, as in BEDROOM 2. */ n?: string }
/** Every word that says what a room is, or that must not be mistaken for one that does. */
const WORDS = 'BEDROOM BEDRM KITCHEN KITCHEN/ SUGGESTED LIVING LIVING/ DINING LIVING/DINING BATH BATH/ BATHROOM BATH/WC WC W.C. TOILET SHOWER MAIN MASTER SERVICE YARD UTILITY HOUSEHOLD HOUSE HOUSE- HOLD SHELTER STORE STUDY BALCONY ROOM AIR-CON AIR CON AIRCON LEDGE AREA FOYER ENTRANCE HALL VOID LIFT CORRIDOR PASSAGE STAIRS PLANTER FLOOR WARDROBE LAUNDRY'.split(' ')
const GH = 14, PER = 9
/** A word squeezed to a fixed height and `n` columns, softened and evened out, so two of them can be compared. */
function print(p: Ink, x0: number, y0: number, x1: number, y1: number, n: number) {
  const g = new Float32Array(n * GH), w = x1 - x0 + 1, h = y1 - y0 + 1
  for (let j = 0; j < GH; j++) for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let v = 0; v < 3; v++) for (let u = 0; u < 3; u++) { const x = Math.min(p.w - 1, x0 + Math.floor(((i + (u + .5) / 3) / n) * w)), y = Math.min(p.h - 1, y0 + Math.floor(((j + (v + .5) / 3) / GH) * h)); s += p.d[y * p.w + x]; c++ } g[j * n + i] = s / c / 255 }
  const o = new Float32Array(g.length); let m = 0
  for (let j = 0; j < GH; j++) for (let i = 0; i < n; i++) { let s = 0, t = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const a = i + u, b = j + v; if (a < 0 || b < 0 || a >= n || b >= GH) continue; const q = u || v ? .5 : 1; s += g[b * n + a] * q; t += q } o[j * n + i] = s / t; m += s / t }
  m /= o.length; let e = 0; for (let k = 0; k < o.length; k++) { o[k] -= m; e += o[k] ** 2 } e = Math.sqrt(e) || 1; for (let k = 0; k < o.length; k++) o[k] /= e; return o
}
type Tpl = { t: string; r: number; n: number; g: Float32Array }
let bank: Tpl[] | undefined
const templates = () => bank ??= (() => {
  const out: Tpl[] = [], c = document.createElement('canvas'); c.width = 700; c.height = 80; const x = c.getContext('2d', { willReadFrequently: true })!
  for (const f of ['bold 40px Arial', '40px Arial', '40px "Arial Narrow"', '300 40px "Helvetica Neue"', '40px "Times New Roman"', '40px "Courier New"', '40px Verdana']) for (const t of WORDS) for (const s of /[a-z]/i.test(t) && t.length > 3 ? [t, t[0] + t.slice(1).toLowerCase()] : [t]) {
    x.fillStyle = '#fff'; x.fillRect(0, 0, 700, 80); x.fillStyle = '#000'; x.font = f; x.fillText(s, 10, 55); const d = x.getImageData(0, 0, 700, 80).data, p: Ink = { w: 700, h: 80, d: new Uint8Array(56000) }; let x0 = 700, y0 = 80, x1 = 0, y1 = 0
    for (let i = 0; i < 56000; i++) { p.d[i] = 255 - d[i * 4]; if (p.d[i] > 110) { const a = i % 700, b = (i / 700) | 0; x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b) } }
    const n = t.length * PER; out.push({ t, r: (x1 - x0 + 1) / (y1 - y0 + 1), n, g: print(p, x0, y0, x1, y1, n) })
  }
  return out
})()
/** The words found on a drawing, with their middles in pixels of `p`. */
export function readWords(p: Ink): Word[] {
  const all = comps(p, Math.max(p.w, p.h) * .035).filter(c => c.y1 - c.y0 >= 7), out: (Word & { x1: number; h: number; y0: number })[] = []; if (all.length > 9000) return []
  all.sort((a, b) => a.x0 - b.x0); const used = new Set<Comp>(), lines: Comp[][] = []
  for (const c0 of all) {
    if (used.has(c0)) continue; const g = [c0]
    for (;;) { const l = g[g.length - 1], X = Math.max(...g.map(c => c.x1)), y0 = Math.min(...g.map(c => c.y0)), y1 = Math.max(...g.map(c => c.y1)), h = y1 - y0 + 1, n = all.find(c => !used.has(c) && !g.includes(c) && c.x0 >= l.x0 && c.x0 - X < h * .3 && c.x0 - X > -h * .5 && Math.min(c.y1, y1) - Math.max(c.y0, y0) > .55 * Math.min(h, c.y1 - c.y0 + 1) && Math.max(c.y1, y1) - Math.min(c.y0, y0) < h * 1.45); if (!n) break; g.push(n) }
    g.forEach(c => used.add(c)); lines.push(g)
  }
  const box = (g: Comp[]) => ({ x0: Math.min(...g.map(c => c.x0)), x1: Math.max(...g.map(c => c.x1)), y0: Math.min(...g.map(c => c.y0)), y1: Math.max(...g.map(c => c.y1)) }), rest: Comp[][] = []
  for (const g of lines) {
    const b = box(g), r = (b.x1 - b.x0 + 1) / (b.y1 - b.y0 + 1); if (r < 1 || g.length > 18) { rest.push(g); continue }
    let best = '', s = 0; const cache = new Map<number, Float32Array>()
    for (const t of templates()) { if (r < t.r * .78 || r > t.r * 1.28) continue; let q = cache.get(t.n); if (!q) cache.set(t.n, q = print(p, b.x0, b.y0, b.x1, b.y1, t.n)); let k = 0; for (let i = 0; i < q.length; i++) k += q[i] * t.g[i]; if (k > s) { s = k; best = t.t } }
    if (s > .62) out.push({ t: best, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, x1: b.x1, h: b.y1 - b.y0 + 1, y0: b.y0 }); else rest.push(g)
  }
  for (const g of rest) if (g.length === 1) { const c = g[0], w = out.find(w => c.x0 > w.x1 && c.x0 - w.x1 < w.h * .9 && Math.abs(c.y0 - w.y0) < w.h * .25 && Math.abs(c.y1 - c.y0 + 1 - w.h) < w.h * .25); if (w) { const [ch, s] = readDigit(p, c); if (s > .6 && ch !== '0') w.n = ch } }
  return out.map(({ t, x, y, n }) => ({ t: t === 'LIVING/' ? 'LIVING/DINING' : t.replace(/\/$/, ''), x, y, ...(n ? { n } : {}) }))
}
