import { dist, uid, type Opening, type Pt, type Wall } from './model'
import { comps, readDims, type Dim, type Ink } from './dims'
/** Loads a picture. `decode()` would stall while the tab is in the background. */
export const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = src })
/** Reads a floor plan picture without any AI: finds solid bars and pairs of parallel lines, then joins them into walls. */
export async function loadPlan(file: File): Promise<{ src: string; w: number; h: number }> {
  let cv = document.createElement('canvas')
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    const [pdf, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.mjs' as string)])
    ;(globalThis as any).pdfjsWorker = worker
    const doc = await pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise, page = await doc.getPage(1), v0 = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: 4800 / Math.max(v0.width, v0.height) })
    cv.width = v.width; cv.height = v.height; await page.render({ canvas: cv, canvasContext: cv.getContext('2d')!, viewport: v, intent: 'print' }).promise
  } else {
    const im = await createImageBitmap(file), k = Math.min(1, 3000 / Math.max(im.width, im.height)); cv.width = im.width * k; cv.height = im.height * k
    const c = cv.getContext('2d')!; c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.drawImage(im, 0, 0, cv.width, cv.height)
  }
  return { src: cv.toDataURL('image/png'), w: cv.width, h: cv.height }
}
export async function crop(src: string, r: { x: number; y: number; w: number; h: number }) {
  const im = await loadImage(src); const c = document.createElement('canvas'); c.width = Math.round(r.w); c.height = Math.round(r.h)
  c.getContext('2d')!.drawImage(im, -r.x, -r.y); return { src: c.toDataURL('image/png'), w: c.width, h: c.height }
}
export async function readInk(src: string, up = 1): Promise<Ink> {
  const im = await loadImage(src); const c = document.createElement('canvas'), k = Math.min(up, 4200 / Math.max(im.width, im.height)); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k)
  const x = c.getContext('2d', { willReadFrequently: true })!; x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height)
  const d = x.getImageData(0, 0, c.width, c.height).data, o = new Uint8Array(c.width * c.height); for (let i = 0; i < o.length; i++) o[i] = 255 - (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3; return { w: c.width, h: c.height, d: o }
}
type Line = { c: number; a: number; b: number; th: number; wt: number }
type Bar = { c: number; a: number; b: number; t: number; fixed: boolean; win: { a: number; b: number; panels: number }[] }
/** Wipes dimension lines, their end marks and their numbers, leaving any wall they cross untouched. */
function eraseDims(p: Ink, dims: Dim[]) {
  const wipe: number[] = []
  for (const q of dims) {
    const at = (m: number, n: number) => q.hor ? n * p.w + m : m * p.w + n, N = q.hor ? p.h : p.w, M = q.hor ? p.w : p.h, on = (m: number, n: number) => m >= 0 && n >= 0 && m < M && n < N && p.d[at(m, n)] > 60
    const [x0, y0, x1, y1] = q.box, dh = q.hor ? y1 - y0 : x1 - x0, R = Math.max(3, dh * .42), c = Math.round(q.c)
    for (let y = y0 - 2; y <= y1 + 2; y++) for (let x = x0 - 2; x <= x1 + 2; x++) if (x >= 0 && y >= 0 && x < p.w && y < p.h && Math.abs((q.hor ? y : x) - c) > 2) wipe.push(y * p.w + x)
    for (let m = Math.floor(q.a - R); m <= q.b + R; m++) { if (m < 0 || m >= M) continue; let u = c, v = c; while (on(m, u - 1) && c - u < R * 3) u--; while (on(m, v + 1) && v - c < R * 3) v++; if (v - u <= R * 2 + 2) for (let n = u - 1; n <= v + 1; n++) if (n >= 0 && n < N) wipe.push(at(m, n)) }
    // End marks: follow each one outwards and wipe it only if it stops in free space or at something solid.
    const own: number[] = []; for (let i = 1; i < 20; i++) { const m = Math.round(q.a + ((q.b - q.a) * i) / 20); let s = 0; for (let n = c - 5; n <= c + 5; n++) if (n >= 0 && n < N) s += p.d[at(m, n)]; own.push(s / 255) } const lw = own.sort((a, b) => a - b)[9]
    for (const e of [q.a, q.b]) {
      let both = 0; const marks: { run: number[]; end: string }[] = []
      for (const dir of [-1, 1]) {
        const v0 = (m: number, n: number) => m < 0 || n < 0 || m >= M || n >= N ? 0 : p.d[at(m, n)]
        const wide = (n: number) => { const k = [0, 1, -1, 2, -2, 3, -3].find(z => on(Math.round(e) + z, n)); if (k === undefined) return 0; let u = Math.round(e) + k, v = u, s = v0(u, n); while (on(u - 1, n) && e - u < 60) s += v0(--u, n); while (on(v + 1, n) && v - e < 60) s += v0(++v, n); return s / 255 }
        const run: number[] = [], ws: number[] = []; let n = c + dir * Math.ceil(R + 1), end = 'free', ref = 0, thin = 0
        for (; n >= 0 && n < N; n += dir) { const w = wide(n); if (!w) break; if (!ref && ws.length > 4) ref = ws.slice().sort((a, b) => a - b)[ws.length >> 1]; if (ref && w > ref * 3 + 4) { end = 'solid'; break } thin = ref && w < ref * .75 ? thin + 1 : 0; if (thin > 3) { end = 'wall'; break } run.push(n); ws.push(w) }
        if (end === 'wall' || (ref || ws[0] || lw) < lw * .7) continue; both++; marks.push({ run, end })
      }
      if (marks.length === 2 && marks.every(m => m.end === 'solid')) continue
      for (const { run } of marks) {
        for (const r of run) for (let z = -5; z <= 5; z++) { const m = Math.round(e) + z; if (m >= 0 && m < M) wipe.push(at(m, r)) }
      }
      if (both === 2) for (let n = Math.floor(c - R - 2); n <= c + R + 2; n++) for (let z = -5; z <= 5; z++) { const m = Math.round(e) + z; if (m >= 0 && m < M && n >= 0 && n < N) wipe.push(at(m, n)) }
    }
  }
  for (const i of wipe) p.d[i] = 0
  return wipe
}
/** The drawing without its measurement lines and numbers, for showing behind the walls. */
export async function cleanDrawing(src: string, ink?: Ink, dims?: Dim[]) {
  const p = ink ?? await readInk(src), all = dims ?? readDims(p).dims; if (!all.length) return ''
  const im = await loadImage(src), c = document.createElement('canvas'); c.width = p.w; c.height = p.h; const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, p.w, p.h); x.drawImage(im, 0, 0, p.w, p.h)
  const wipe = eraseDims({ ...p, d: p.d.slice() }, all), I = x.getImageData(0, 0, p.w, p.h), gone = new Uint8Array(p.w * p.h); for (const i of wipe) gone[i] = 1
  // The soft edge of a wiped line goes too, but never the solid ink beside it.
  for (const i of wipe) for (const o of [0, 1, -1, p.w, -p.w]) { const j = i + o; if (j >= 0 && j < gone.length && (gone[j] || p.d[j] < 150)) I.data.fill(255, j * 4, j * 4 + 4) }
  x.putImageData(I, 0, 0); return c.toDataURL('image/png')
}
/** Solid black areas: whatever survives shaving `r` off every side. */
function solids(p: Ink, r: number) {
  const { w, h } = p, box = (src: Uint8Array, min: boolean) => { let a = src; for (const hor of [true, false]) { const o = new Uint8Array(w * h), N = hor ? h : w, M = hor ? w : h; for (let n = 0; n < N; n++) { let s = 0; const g = (m: number) => m < 0 || m >= M ? 0 : a[hor ? n * w + m : m * w + n]; for (let m = -r; m < r; m++) s += g(m); for (let m = 0; m < M; m++) { s += g(m + r); o[hor ? n * w + m : m * w + n] = min ? +(s === 2 * r + 1) : +(s > 0); s -= g(m - r) } } a = o } return a }
  const on = new Uint8Array(w * h); for (let i = 0; i < on.length; i++) on[i] = +(p.d[i] > 128); return box(box(on, true), false)
}
function scan(on: (x: number, y: number) => boolean, w: number, h: number, hor: boolean, min: number, slack: number): Line[] {
  const N = hor ? h : w, M = hor ? w : h; type R = { a: number; b: number; n0: number; n1: number }; let live: R[] = []; const done: R[] = []
  for (let n = 0; n < N; n++) {
    const runs: [number, number][] = []; let s = -1, gap = 0
    for (let m = 0; m <= M; m++) { if (m < M && (hor ? on(m, n) : on(n, m))) { if (s < 0) s = m; gap = 0 } else if (s >= 0 && (++gap > 2 || m === M)) { if (m - gap - s >= min) runs.push([s, m - gap + 1]); s = -1; gap = 0 } }
    const next: R[] = []; for (const [a, b] of runs) { const t = live.find(l => l.n1 >= n - 1 && Math.min(l.b, b) - Math.max(l.a, a) > .7 * Math.min(l.b - l.a, b - a) && Math.abs(l.b - l.a - (b - a)) < slack); if (t) { t.n1 = n; t.a = Math.min(t.a, a); t.b = Math.max(t.b, b); if (!next.includes(t)) next.push(t) } else next.push({ a, b, n0: n, n1: n }) }
    for (const l of live) if (!next.includes(l)) { if (l.n1 >= n - 1) next.push(l); else done.push(l) } live = next
  }
  return [...done, ...live].map(r => ({ c: (r.n0 + r.n1) / 2, a: r.a, b: r.b, th: r.n1 - r.n0 + 1, wt: 0 }))
}
/** Line weight that separates walls from faint outlines (ledges, fittings, door swings), or 0 if the drawing uses one weight. */
function weightSplit(ws: number[]) {
  if (ws.length < 50) return 0; const lg = ws.filter(w => w > .3).map(w => Math.log(w)).sort((a, b) => a - b), n = lg.length, cdf = (v: number) => { let a = 0, b = n; while (a < b) { const m = (a + b) >> 1; lg[m] < v ? a = m + 1 : b = m } return a / n }
  let best = 0, bs = .06; for (let v = lg[(n * .08) | 0]; v < lg[(n * .85) | 0]; v += .03) { const lo = cdf(v), d = cdf(v + .14) - cdf(v - .14); if (lo > .1 && lo < .75 && d < bs) { bs = d; best = Math.exp(v) } }
  return best
}
/**
 * Reads walls from a drawing. Solid black is structural; two parallel wall-weight lines are a partition;
 * a line running midway between two others is glass, and the cross lines divide it into panels.
 */
export async function traceWalls(src: string, cmPerImagePx: number, dims?: Dim[]): Promise<{ walls: Wall[]; openings: Opening[] }> {
  // Small pictures are enlarged first so thin walls keep both their lines.
  const im = await loadImage(src), up = Math.max(1, Math.min(3, cmPerImagePx / .62)), p = await readInk(src, up), K = cmPerImagePx * im.width / p.w, cm = (n: number) => n / K, raw = p.d.slice()
  dims ??= readDims(p).dims; eraseDims(p, dims)
  for (const c of comps(p, cm(60))) if (c.x1 - c.x0 < cm(60) && c.y1 - c.y0 < cm(60) && (c.n < .5 * (c.x1 - c.x0 + 1) * (c.y1 - c.y0 + 1) || Math.min(c.x1 - c.x0, c.y1 - c.y0) < cm(6))) for (let y = c.y0 - 1; y <= c.y1 + 1; y++) for (let x = c.x0 - 1; x <= c.x1 + 1; x++) if (x >= 0 && y >= 0 && x < p.w && y < p.h && c.x1 - c.x0 + c.y1 - c.y0 < cm(75)) p.d[y * p.w + x] = 0
  const { w: W, h: H } = p, sol = solids(p, Math.max(2, Math.round(cm(8) / 2))), near = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (sol[y * W + x]) for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const a = x + u, b = y + v; if (a >= 0 && b >= 0 && a < W && b < H) near[b * W + a] = 1 }
  const D = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || near[y * W + x] ? 0 : p.d[y * W + x], R = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H ? 0 : raw[y * W + x]
  const runs = (hor: boolean) => scan((x, y) => D(x, y) > 70, W, H, hor, Math.max(6, cm(6)), cm(400)).filter(l => l.th < Math.max(8, cm(6))).map(l => { const c = Math.round(l.c), k = Math.ceil(l.th / 2) + 2, w: number[] = []; for (let m = l.a; m < l.b; m++) { let s = 0; for (let n = c - k; n <= c + k; n++) s += hor ? D(m, n) : D(n, m); w.push(s / 255) } return { l, w } })
  const rh = runs(true), rv = runs(false), thr = weightSplit([...rh, ...rv].flatMap(r => r.w.filter((_, i) => i % 6 === 0)))
  // Cut each run where its weight changes, so a wall line that becomes a window line is seen as two.
  const cut = (rs: typeof rh): Line[] => rs.flatMap(({ l, w }) => {
    const f = w.map((_, i) => { const z = w.slice(Math.max(0, i - 4), i + 5).sort((a, b) => a - b); return z[z.length >> 1] }), out: Line[] = []; let s = 0
    for (let i = 1; i <= f.length; i++) if (i === f.length || (f[i] > thr) !== (f[s] > thr)) { const z = f.slice(s, i).sort((a, b) => a - b); if (i - s >= cm(5)) out.push({ ...l, a: l.a + s, b: l.a + i, wt: z[z.length >> 1] }); s = i } return out
  })
  const ov = (p: { a: number; b: number }, q: { a: number; b: number }) => Math.min(p.b, q.b) - Math.max(p.a, q.a), len = (o: { a: number; b: number }) => o.b - o.a
  const solidBars = (hor: boolean): Bar[] => scan((x, y) => !!sol[y * W + x], W, H, hor, cm(9), cm(25)).filter(l => l.th > cm(8) && l.th < cm(60) && len(l) > l.th * 1.1).map(l => ({ c: l.c, a: l.a, b: l.b, t: l.th, fixed: true, win: [] }))
  const sh = solidBars(true), sv = solidBars(false), maxT = cm(Math.max(32, ...[...sh, ...sv].map(b => b.t * K))) * 1.05
  const bars = (ls: Line[], hor: boolean): Bar[] => {
    ls.sort((p, q) => p.c - q.c); const heavy = ls.filter(l => l.wt > thr), out: Bar[] = [], mids = new Set<Line>()
    // Glass: covered on both sides by lines the same distance away.
    const cover = (c0: number, c1: number, m: Line) => { const z = ls.filter(l => l !== m && l.c > c0 && l.c < c1 && ov(l, m) > 0); let best: { c: number; n: number } | null = null; for (const l of z) { const n = z.filter(k => Math.abs(k.c - l.c) < 2.5).reduce((s, k) => s + ov(k, m), 0); if (n > .7 * len(m) && (!best || Math.abs(l.c - m.c) < Math.abs(best.c - m.c))) best = { c: l.c, n } } return best }
    for (const m of ls) {
      if (len(m) < cm(35)) continue; const u = cover(m.c - cm(16), m.c - cm(3), m), v = cover(m.c + cm(3), m.c + cm(16), m); if (!u || !v || Math.abs(u.c + v.c - 2 * m.c) > cm(2.5)) continue
      let n = 0, on = false; for (let x = Math.round(m.a + cm(6)); x < m.b - cm(6); x++) { let k = 0, t = 0; for (let y = Math.round(u.c + 3); y < v.c - 2; y++) { if (Math.abs(y - m.c) < 4) continue; t++; if ((hor ? D(x, y) : D(y, x)) > 50) k++ } const h = k > .8 * t; if (h && !on) n++; on = h }
      mids.add(m); out.push({ c: m.c, a: m.a, b: m.b, t: v.c - u.c, fixed: false, win: [{ a: m.a, b: m.b, panels: n + 1 }] })
    }
    const prs: [Line, Line][] = [], use = heavy.filter(l => !mids.has(l)); use.forEach((p, i) => { for (const q of use.slice(i + 1)) { if (q.c - p.c > maxT) break; if (q.c - p.c >= cm(4) && ov(p, q) >= cm(5)) prs.push([p, q]) } }); prs.sort((x, y) => x[1].c - x[0].c - (y[1].c - y[0].c))
    const glassBars = out.slice()
    for (const [p, q] of prs) { let parts = [[Math.max(p.a, q.a), Math.min(p.b, q.b)]]; for (const g of glassBars) if (Math.abs(g.c - (p.c + q.c) / 2) < (g.t + q.c - p.c) / 2 - 1) parts = parts.flatMap(([a, b]) => g.b <= a || g.a >= b ? [[a, b]] : [[a, g.a], [g.b, b]].filter(z => z[1] - z[0] >= cm(5))); for (const [pa, pb] of parts) { const n: Bar = { c: (p.c + q.c) / 2, a: pa, b: pb, t: q.c - p.c, fixed: false, win: [] }; if (n.t > cm(12) && len(n) < n.t * .5) continue; if (out.some(o => Math.abs(o.c - n.c) < (o.t + n.t) / 2 - 1 && ov(o, n) > .3 * Math.min(len(n), len(o)))) continue; out.push(n) } }
    // Casings drawn inside a thicker wall: keep the outer faces only.
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) { const p = out[i], q = out[j], lo = Math.min(p.c - p.t / 2, q.c - q.t / 2), hi = Math.max(p.c + p.t / 2, q.c + q.t / 2); if (p.win.length || q.win.length || hi - lo > maxT || ov(p, q) < .75 * Math.max(len(p), len(q)) || Math.abs(p.c - q.c) < 2) continue; out[i] = { ...p, c: (lo + hi) / 2, t: hi - lo, a: Math.min(p.a, q.a), b: Math.max(p.b, q.b) }; out.splice(j, 1); i = -1; break }
    return out
  }
  const hb = [...bars(cut(rh), true), ...sh], vb = [...bars(cut(rv), false), ...sv]
  type Seg = Bar & { hor: boolean; only?: boolean; ops: { a: number; b: number; kind: 'door' | 'gap' | 'window'; flip?: boolean; hinge?: boolean; panels?: number; vent?: boolean }[] }
  /** What fills a break in a wall: a door swing, a dashed high window, or nothing. */
  const fill = (hor: boolean, c: number, t: number, a: number, b: number): Seg['ops'][number] => {
    const g = b - a, hit = (m: number, n: number) => { for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) if ((hor ? R(Math.round(m) + u, Math.round(n) + v) : R(Math.round(n) + v, Math.round(m) + u)) > 70) return true; return false }
    let s = 0, op: Seg['ops'][number] = { a, b, kind: 'gap' }
    for (const far of [false, true]) for (const side of [-1, 1]) for (const face of [-t / 2, 0, t / 2]) for (let r = g * .6; r <= g * 1.06; r += g * .02) { const m0 = far ? b : a, d = far ? -1 : 1; let k = 0; for (let i = 2; i < 24; i++) { const th = (i / 25) * Math.PI / 2; if (hit(m0 + d * Math.cos(th) * r, c + face + side * Math.sin(th) * r)) k++ } if (k / 22 > s) { s = k / 22; op = { a, b, kind: 'door', ...(far ? { hinge: true } : {}), ...((side < 0) === hor ? { flip: true } : {}) } } }
    let k = 0, z = 0; for (let m = a + 3; m < b - 3; m += 2) { z++; if (hit(m, c)) k++ } return k > .55 * z && g > cm(30) && g < cm(100) ? { a, b, kind: 'window', vent: true } : s > .6 && g > cm(50) ? op : { a, b, kind: 'gap' }
  }
  const chain = (B: Bar[], hor: boolean, cross: Bar[]): Seg[] => {
    B.sort((p, q) => p.a - q.a); const used = new Set<Bar>(), out: Seg[] = []
    for (const b0 of B) {
      if (used.has(b0)) continue; used.add(b0); const s: Seg = { ...b0, win: [...b0.win], hor, ops: [] }; let wt = len(b0), only = b0.win.length > 0
      for (;;) {
        const n = B.filter(o => !used.has(o) && o.fixed === s.fixed && Math.abs(o.c - s.c) < cm(3.5) && Math.abs(o.t - s.t) < cm(7) && o.a - s.b < cm(140) && o.b > s.b).sort((p, q) => p.a - q.a)[0]; if (!n) break
        if (cross.some(k => k.c > s.b + cm(6) && k.c < n.a - cm(6) && k.a < s.c && k.b > s.c)) break
        if (n.a - s.b > cm(20) && (s.fixed || !B.some(o => o !== n && Math.abs(o.c - s.c) < (o.t + s.t) / 2 && ov(o, { a: s.b, b: n.a }) > .7 * (n.a - s.b)))) s.ops.push(fill(hor, s.c, s.t, s.b, n.a)); used.add(n); if (!n.win.length && (only || len(n) > wt)) { s.c = n.c; s.t = n.t; wt = len(n); only = false } s.b = Math.max(s.b, n.b); s.win.push(...n.win)
      }
      s.only = only; out.push(s)
    }
    return out
  }
  let segs = [...chain(hb, true, vb), ...chain(vb, false, hb)]
  segs = segs.filter(s => s.fixed || !segs.some(o => o.fixed && o.hor === s.hor && Math.abs(o.c - s.c) < o.t / 2 && s.a > o.a - cm(4) && s.b < o.b + cm(4)))
  // A window drawn inside a thicker wall belongs to that wall.
  segs = segs.filter(s => { if (!s.only) return true; const o = segs.find(o => o !== s && !o.only && o.hor === s.hor && Math.abs(o.c - s.c) < (o.t + s.t) / 2 && ov(o, s) > .9 * len(s)); if (o) o.win.push(...s.win); return !o })
  // Join ends to the walls they meet; a wider break that a door or a face line spans becomes an opening.
  const reach = (s: Seg, end: 'a' | 'b') => {
    const d = end === 'a' ? -1 : 1, e = s[end], hits = segs.filter(o => o.hor !== s.hor && s.c > o.a - s.t / 2 - cm(8) && s.c < o.b + s.t / 2 + cm(8)).map(o => ({ o, g: (o.c - e) * d - o.t / 2 })).filter(h => h.g > -h.o.t - cm(12) && h.g < cm(135)).sort((x, y) => Math.abs(x.g) - Math.abs(y.g)); const h = hits[0]; if (!h) return false
    if (h.g > cm(10)) { if (h.g < cm(50) || s.fixed || s.only) return false; const lo = d < 0 ? h.o.c + h.o.t / 2 : e, hi = d < 0 ? e : h.o.c - h.o.t / 2; if (segs.some(o => o !== s && o.hor === s.hor && Math.abs(o.c - s.c) < (o.t + s.t) / 2 && ov(o, { a: lo, b: hi }) > .7 * (hi - lo))) { s[end] = h.o.c; return true } const f = fill(s.hor, s.c, s.t, lo, hi); if (f.kind !== 'door') { const face = [-s.t / 2, s.t / 2].some(z => { let k = 0, t = 0; for (let m = lo + 4; m < hi - 4; m += 2) { t++; if ([-2, -1, 0, 1, 2].some(q => (s.hor ? D(Math.round(m), Math.round(s.c + z) + q) : D(Math.round(s.c + z) + q, Math.round(m))) > 70)) k++ } return k > .8 * t }); if (!face) return false } s.ops.push(f) }
    s[end] = h.o.c; return true
  }
  const tied = new Map<Seg, Set<string>>(); for (const s of segs) { const t = new Set<string>(); tied.set(s, t); for (const e of ['a', 'b'] as const) if (reach(s, e)) t.add(e) }
  // Meeting end to end with a sideways step: add the short return between them.
  const jogs: Seg[] = []; for (const s of segs) for (const o of segs) if (o !== s && o.hor === s.hor && Math.abs(o.a - s.b) < cm(26) && Math.abs(o.c - s.c) < (o.t + s.t) / 2 + 2 && !(tied.get(s)!.has('b') && tied.get(o)!.has('a'))) { const at = tied.get(s)!.has('b') ? s.b : tied.get(o)!.has('a') ? o.a : (s.b + o.a) / 2; s.b = o.a = at; tied.get(s)!.add('b'); tied.get(o)!.add('a'); if (Math.abs(o.c - s.c) > 1) jogs.push({ c: at, a: Math.min(s.c, o.c), b: Math.max(s.c, o.c), t: Math.min(s.t, o.t), fixed: false, win: [], hor: !s.hor, ops: [] }) }
  const met = (s: Seg, e: 'a' | 'b') => tied.get(s)!.has(e) || segs.some(o => o !== s && o.hor !== s.hor && (Math.abs(o.a - s.c) < 3 || Math.abs(o.b - s.c) < 3) && Math.abs(o.c - s[e]) < 3)
  for (let i = 0; i < 3; i++) segs = segs.filter(s => { const n = +met(s, 'a') + +met(s, 'b'); if (n === 2 || s.ops.length) return true; if (s.only) return n > 0 && segs.some(o => o !== s && !o.only && o.hor === s.hor && Math.abs(o.c - s.c) < (o.t + s.t) / 2 && (Math.abs(o.a - s.b) < 4 || Math.abs(o.b - s.a) < 4)); if (n === 0) return s.fixed && len(s) > cm(30) || len(s) > cm(150); return s.fixed || len(s) > cm(50) })
  // Keep the home itself and drop anything not connected to it, such as page titles.
  const grp = new Map<Seg, number>(), size: number[] = [], touch = (p: Seg, q: Seg) => p.hor !== q.hor ? q.c > p.a - 4 - q.t / 2 && q.c < p.b + 4 + q.t / 2 && p.c > q.a - 4 - p.t / 2 && p.c < q.b + 4 + p.t / 2 : Math.abs(p.c - q.c) < (p.t + q.t) / 2 && ov(p, q) > -cm(26)
  for (const s of segs) if (!grp.has(s)) { const id = size.length; size.push(0); const st = [s]; grp.set(s, id); while (st.length) { const k = st.pop()!; size[id] += len(k); for (const o of segs) if (!grp.has(o) && touch(k, o)) { grp.set(o, id); st.push(o) } } }
  segs = segs.filter(s => size[grp.get(s)!] > .35 * Math.max(...size))
  const walls: Wall[] = [], openings: Opening[] = [], q = (n: number) => +(n * K).toFixed(1)
  for (const s of [...segs, ...jogs.filter(j => segs.some(o => touch(j, o)))]) {
    const P = (m: number): Pt => s.hor ? { x: q(m), y: q(s.c) } : { x: q(s.c), y: q(m) }, w: Wall = { id: uid(), a: P(s.a), b: P(s.b), t: Math.max(6, Math.round(s.t * K)), ...(s.fixed ? { fixed: true } : {}) }; if (dist(w.a, w.b) < 1) continue; walls.push(w)
    const add = (a: number, b: number, o: Partial<Opening>) => openings.push({ id: uid(), wall: w.id, kind: 'window', at: q((a + b) / 2 - s.a), w: Math.round((b - a) * K), h: 130, sill: 90, ...o })
    for (const g of s.ops) if (g.kind === 'window') add(g.a, g.b, { h: 60, sill: 150 }); else add(g.a, g.b, { kind: g.kind, h: 210, sill: 0, ...(g.flip ? { flip: true } : {}), ...(g.hinge ? { hinge: true } : {}) })
    for (const g of s.win) add(g.a, g.b, { panels: g.panels })
  }
  return { walls, openings }
}
