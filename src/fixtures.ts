import type { Ink } from './dims'
import { DEF } from './catalog'
import { uid, type Item, type Opening, type Wall } from './model'
/**
 * Finds toilets on a drawing. A bowl is a closed oval of a known size; the wall it stands against is
 * the one about half a metre from its middle, with the cistern drawn in between.
 */
export function findToilets(p: Ink, K: number, walls: Wall[]): Item[] {
  const { w: W, h: H, d } = p, cm = (n: number) => n / K, on = (x: number, y: number) => d[y * W + x] > 60, seen = new Uint8Array(W * H), st: number[] = [], hit: { x: number; y: number; s: number; /** Which way its square end points, towards the wall. */ back?: number }[] = []
  for (let i = 0; i < seen.length; i++) {
    if (seen[i] || d[i] > 60) continue; let x0 = W, y0 = H, x1 = 0, y1 = 0, n = 0; const all: number[] = []; st.push(i); seen[i] = 1
    while (st.length) { const k = st.pop()!, x = k % W, y = (k / W) | 0; n++; if (all.length < 40000) all.push(k); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y
      if (x > 0 && !seen[k - 1] && d[k - 1] <= 60) { seen[k - 1] = 1; st.push(k - 1) } if (x < W - 1 && !seen[k + 1] && d[k + 1] <= 60) { seen[k + 1] = 1; st.push(k + 1) }
      if (y > 0 && !seen[k - W] && d[k - W] <= 60) { seen[k - W] = 1; st.push(k - W) } if (y < H - 1 && !seen[k + W] && d[k + W] <= 60) { seen[k + W] = 1; st.push(k + W) } }
    const w = (x1 - x0 + 1) * K, h = (y1 - y0 + 1) * K, full = (n * K * K) / (w * h), r = w / h
    // Others are drawn as a D: one end round, the end by the wall square. Basins have four corners alike.
    if (Math.min(w, h) > 17 && Math.min(w, h) < 33 && Math.max(w, h) > 32 && Math.max(w, h) < 54 && Math.max(w, h) > Math.min(w, h) * 1.4 && full > .85 && full < .985) {
      const q = Math.max(2, Math.round(.22 * Math.min(x1 - x0 + 1, y1 - y0 + 1))), N = [0, 0, 0, 0]; for (const k of all) { const x = k % W, y = (k / W) | 0, l = x < x0 + q, r = x > x1 - q, t = y < y0 + q, b = y > y1 - q; if (t && l) N[0]++; if (t && r) N[1]++; if (b && r) N[2]++; if (b && l) N[3]++ }
      const round = N.map(n => n < q * q * .6), firm = N.map(n => n > q * q * .75), back = w > h ? (round[0] && round[3] && firm[1] && firm[2] ? 90 : round[1] && round[2] && firm[0] && firm[3] ? 270 : -1) : round[0] && round[1] && firm[2] && firm[3] ? 180 : round[2] && round[3] && firm[0] && firm[1] ? 0 : -1
      if (back >= 0) hit.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, s: Math.max(w, h), back }); continue
    }
    if (Math.min(w, h) < 16 || Math.max(w, h) > 52 || r < .6 || r > 1.65 || full < .7 || full > .86) continue
    // Basins are notched and corners are square, so compare with a true oval of the same size.
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0 + 1) / 2, ry = (y1 - y0 + 1) / 2; let inn = 0; for (const k of all) if (((k % W - cx) / rx) ** 2 + (((k / W | 0) - cy) / ry) ** 2 <= 1) inn++
    if (all.length >= 40000 || inn / (Math.PI * rx * ry + n - inn) < .9) continue
    hit.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, s: Math.max(w, h) })
  }
  const out: Item[] = []
  for (const c of hit.sort((a, b) => b.s - a.s)) {
    // One toilet to a bathroom: a smaller shape nearby with no wall between is a basin with a round front.
    const X = c.x * K, Y = c.y * K, side = (p: { x: number; y: number }, q: { x: number; y: number }, x: number, y: number) => (q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x), apart = (x: number, y: number) => walls.some(w => side(w.a, w.b, X, Y) * side(w.a, w.b, x, y) < 0 && side({ x: X, y: Y }, { x, y }, w.a.x, w.a.y) * side({ x: X, y: Y }, { x, y }, w.b.x, w.b.y) < 0)
    if (out.some(o => { const g = Math.hypot(o.x - X, o.y - Y); return g < 45 || g < 220 && !apart(o.x, o.y) })) continue
    let best: { q: number; rot: number; gap: number } | null = null
    search: for (const [dx, dy, rot] of [[0, -1, 0], [1, 0, 90], [0, 1, 180], [-1, 0, 270]]) if (c.back === undefined || c.back === rot) for (const w of walls) {
      const hor = Math.abs(w.a.y - w.b.y) < 1, ver = Math.abs(w.a.x - w.b.x) < 1; if (dx ? !ver : !hor) continue
      const s = dx ? Y : X, lo = dx ? Math.min(w.a.y, w.b.y) : Math.min(w.a.x, w.b.x), hi = dx ? Math.max(w.a.y, w.b.y) : Math.max(w.a.x, w.b.x); if (s < lo || s > hi) continue
      const gap = (dx ? (w.a.x - X) * dx : (w.a.y - Y) * dy) - w.t / 2; if (gap > 0 && gap < 28) { best = null; break search } if (gap < 28 || gap > 75) continue // nearer than this is a basin
      // Cistern and seat hinge: lines both across and along, right up to the wall. Text has none that close.
      let k = 0, n = 0, near = 0, m = 0; for (let a = 18; a < gap - 1; a += K) for (let b = -21; b <= 21; b += K) { const x = Math.round(cm(X + dx * a - dy * b)), y = Math.round(cm(Y + dy * a + dx * b)); if (x < 0 || y < 0 || x >= W || y >= H) continue; const v = on(x, y); n++; if (v) k++; if (a > gap - 14) { m++; if (v) near++ } }
      const q = k / Math.max(1, n); if (q > .02 && near / Math.max(1, m) > .008 && (!best || q > best.q)) best = { q, rot, gap }
    }
    if (!best) continue; const D = DEF.toilet, a = (best.rot * Math.PI) / 180, back = best.gap - D.d / 2 - 1
    // The back of a piece at angle 0 faces up the page.
    out.push({ id: uid(), kind: 'toilet', w: D.w, d: D.d, h: D.h, elev: 0, rot: best.rot, lock: true, x: X + Math.sin(a) * back, y: Y - Math.cos(a) * back })
  }
  return out
}

/**
 * Finds the DB box: a shallow cupboard drawn against a thick wall close to a door. Lines close it at
 * both ends, while a door leaf beside it is not joined to the wall by a line. Ink lengths use `K` cm per pixel.
 */
export function findDB(ink: Ink, K: number, walls: Wall[], openings: Opening[]): Item[] {
  const px = (n: number) => n / K, on = (x: number, y: number) => { x = Math.round(x); y = Math.round(y); for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const a = x + u, b = y + v; if (a >= 0 && b >= 0 && a < ink.w && b < ink.h && ink.d[b * ink.w + a] > 60) return true } return false }
  const doors = openings.filter(o => o.kind === 'door').flatMap(o => { const w = walls.find(w => w.id === o.wall); if (!w) return []; const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y); return [{ x: w.a.x + ((w.b.x - w.a.x) * o.at) / L, y: w.a.y + ((w.b.y - w.a.y) * o.at) / L }] })
  const best: { it: Item; far: number }[] = []
  for (const w of walls) {
    const main = openings.some(o => o.kind === 'door' && o.w >= 115 && (q => Math.min(Math.hypot(q.x - w.a.x, q.y - w.a.y), Math.hypot(q.x - w.b.x, q.y - w.b.y)) < 130)(doors[openings.filter(z => z.kind === 'door').indexOf(o)] ?? { x: 1e9, y: 1e9 })); if (!w.fixed && !main) continue; const hor = Math.abs(w.a.y - w.b.y) < 1, lo = hor ? Math.min(w.a.x, w.b.x) : Math.min(w.a.y, w.b.y), hi = hor ? Math.max(w.a.x, w.b.x) : Math.max(w.a.y, w.b.y), c = hor ? w.a.y : w.a.x
    for (const side of [-1, 1]) {
      const P = (m: number, d: number) => { const n = c + side * (w.t / 2 + d); return hor ? { x: m, y: n } : { x: n, y: m } }, hit = (m: number, d: number) => { const p = P(m, d); return on(px(p.x), px(p.y)) }
      // 2: a line joins it to the wall. 1: the line stops at a recess behind it. 0: open, as a door leaf is.
      const shut = (m: number, d: number) => { let r = 0; for (let o = -4; o <= 4; o += K) { let k = 0, n = 0, f = 0, z = 0; for (let e = 2; e < d; e += K) { const h = hit(m + o, e); n++; if (h) k++; if (e > d * .55) { z++; if (h) f++ } } if (k > .94 * n) return 2; if (f > .94 * z) r = 1 } return r }
      look: for (let d = 45; d >= 16; d -= K) for (let m = lo - 20, s = NaN, gap = 0; m <= hi + 20; m += K) {
        if (hit(m, d)) { if (Number.isNaN(s)) s = m; gap = 0; continue }
        if (Number.isNaN(s) || ++gap < 3) continue
        const e = m - gap * K, len = e - s, s0 = s; s = NaN; gap = 0; if (len < 55 || len > 135 || !shut(s0 + 1, d) || !shut(e - 1, d) || shut(s0 + 1, d) + shut(e - 1, d) < 3) continue
        const p = P((s0 + e) / 2, d / 2), far = Math.min(...doors.map(q => Math.hypot(q.x - p.x, q.y - p.y))); if (!(far < 170)) continue
        best.push({ far, it: { id: uid(), kind: 'db', w: Math.round(len), d: Math.round(d), h: 210, elev: 0, rot: hor ? (side > 0 ? 0 : 180) : side > 0 ? 270 : 90, lock: true, x: p.x, y: p.y } }); break look
      }
    }
  }
  return best.sort((a, b) => a.far - b.far).slice(0, 1).map(b => b.it)
}
/** Partitions read from the outline of a cupboard, which are not walls. */
export function insideOf(it: Item, walls: Wall[]) {
  const q = it.rot % 180 ? { x: it.d / 2, y: it.w / 2 } : { x: it.w / 2, y: it.d / 2 }, near = 20
  return walls.filter(w => { if (w.fixed) return false; let k = 0; for (let i = 0; i <= 20; i++) { const x = w.a.x + ((w.b.x - w.a.x) * i) / 20, y = w.a.y + ((w.b.y - w.a.y) * i) / 20; if (Math.abs(x - it.x) < q.x + near && Math.abs(y - it.y) < q.y + near) k++ } return k > 19 }).map(w => w.id)
}
