import { dist, uid, type Opening, type Pt, type Wall } from './model'
import { comps, dotted, labels, readDims, type Dim, type Ink } from './dims'
/** Loads a picture. `decode()` would stall while the tab is in the background. */
export const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = src })
/** Reads a floor plan picture without any AI: finds solid bars and pairs of parallel lines, then joins them into walls. */
/** One page of an uploaded file. A PDF may have more, which can be turned to. */
export type Page = { src: string; w: number; h: number; file?: File; page?: number; pages?: number }
/** Why a file did not open, in words that help. */
export const whyNot = (f: File, e: unknown, home = false) => (e as Error)?.name === 'PasswordException' ? 'That PDF has a password. Save a copy without one, then upload that.' : /\.hei[cf]$/i.test(f.name) ? 'This browser cannot open iPhone HEIC photos. Save the photo as JPG first, or upload a screenshot of it.' : home && /\.json$/i.test(f.name) ? 'That is not a Myflat101 project file, or it is damaged.' : `That file could not be opened. Use a PDF, JPG${home ? ', PNG or a Myflat101 project file' : ' or PNG'}.`
export async function loadPlan(file: File, at = 1): Promise<Page> {
  let pages = 1, cv = document.createElement('canvas')
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    const [pdf, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.mjs' as string)])
    ;(globalThis as any).pdfjsWorker = worker
    const job = pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }), doc = await job.promise, page = await doc.getPage(Math.min(at, doc.numPages)), v0 = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: 4800 / Math.max(v0.width, v0.height) })
    cv.width = v.width; cv.height = v.height; await page.render({ canvas: cv, canvasContext: cv.getContext('2d')!, viewport: v, intent: 'print' }).promise; pages = doc.numPages; job.destroy().catch(() => {})
  } else {
    const im = await createImageBitmap(file), k = Math.min(1, 3000 / Math.max(im.width, im.height)); cv.width = im.width * k; cv.height = im.height * k
    const c = cv.getContext('2d')!; c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.drawImage(im, 0, 0, cv.width, cv.height)
  }
  cv = paper(cv); return { src: cv.toDataURL('image/png'), w: cv.width, h: cv.height, file, page: at, pages }
}
/** A phone screenshot has dark bars around the page: keep only the page itself. */
function paper(cv: HTMLCanvasElement) {
  const k = Math.min(1, 600 / Math.max(cv.width, cv.height)), s = document.createElement('canvas'); s.width = Math.max(1, Math.round(cv.width * k)); s.height = Math.max(1, Math.round(cv.height * k)); const x = s.getContext('2d')!; x.drawImage(cv, 0, 0, s.width, s.height); const d = x.getImageData(0, 0, s.width, s.height).data
  const light = (i: number, j: number) => d[(j * s.width + i) * 4] + d[(j * s.width + i) * 4 + 1] + d[(j * s.width + i) * 4 + 2] > 540
  const band = (n: number, m: number, at: (a: number, b: number) => boolean) => { let best = [0, 0], from = -1, gap = 0; for (let a = 0; a <= n; a++) { let c = 0; if (a < n) for (let b = 0; b < m; b++) if (at(a, b)) c++; if (a < n && c > m * .5) { if (from < 0) from = a; gap = 0 } else if (from >= 0 && (++gap > n * .02 || a === n)) { const to = a - gap + 1; if (to - from > best[1] - best[0]) best = [from, to]; from = -1; gap = 0 } } return best }
  const [y0, y1] = band(s.height, s.width, (a, b) => light(b, a)), [x0, x1] = band(s.width, y1 - y0, (a, b) => light(a, y0 + b)), w = x1 - x0, h = y1 - y0; if (w < s.width * .3 || h < s.height * .2 || (w > s.width * .97 && h > s.height * .97)) return cv
  const o = document.createElement('canvas'); o.width = Math.round(w / k) - 4; o.height = Math.round(h / k) - 4; o.getContext('2d')!.drawImage(cv, -Math.round(x0 / k) - 2, -Math.round(y0 / k) - 2); return o
}
export async function crop(src: string, r: { x: number; y: number; w: number; h: number }) {
  const im = await loadImage(src); const c = document.createElement('canvas'); c.width = Math.round(r.w); c.height = Math.round(r.h)
  c.getContext('2d')!.drawImage(im, -r.x, -r.y); return { src: c.toDataURL('image/png'), w: c.width, h: c.height }
}
/** Pictures already turned into ink, by name. Resized copies live only here, so they never have to be packed as a file and unpacked again. */
const inks = new Map<string, Ink>()
let made = 0
export const hold = (p: Ink, name = 'ink:' + ++made) => { inks.set(name, p); return name }
export const letGo = () => inks.clear()
/** The size of a picture. */
export const sizeOf = async (src: string) => { const p = inks.get(src); if (p) return { width: p.w, height: p.h }; const im = await loadImage(src); return { width: im.width, height: im.height } }
/** The ink of a picture at its own size. */
export async function inkOf(src: string): Promise<Ink> {
  const had = inks.get(src); if (had) return { ...had, d: had.d.slice() }
  const im = await loadImage(src), c = document.createElement('canvas'); c.width = im.width; c.height = im.height
  const x = c.getContext('2d', { willReadFrequently: true })!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0)
  const d = x.getImageData(0, 0, c.width, c.height).data, o = new Uint8Array(c.width * c.height); for (let i = 0; i < o.length; i++) o[i] = 255 - (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3; return { w: c.width, h: c.height, d: o }
}
/** Resizes with sums of our own: browsers each do it their own way, and thin walls then come out differently on a phone than on a computer. */
export function resize({ w, h, d }: Ink, W: number, H: number): Ink {
  if (W === w && H === h) return { w, h, d }
  // Which old pixels make up each new one, and how much of each: a smooth curve when enlarging, a plain share when shrinking.
  const plan = (n: number, N: number) => { const r = n / N, from = new Int32Array(N), m = r > 1 ? Math.ceil(r) + 1 : 4, k = new Float32Array(N * m); for (let i = 0; i < N; i++) { if (r > 1) { const a = i * r, b = a + r; from[i] = Math.floor(a); for (let j = 0; j < m; j++) { const q = from[i] + j; k[i * m + j] = Math.max(0, Math.min(b, q + 1) - Math.max(a, q)) / r } } else { const c = (i + .5) * r - .5, f = Math.floor(c); from[i] = f - 1; for (let j = 0; j < 4; j++) { const x = Math.abs(c - f + 1 - j); k[i * m + j] = x < 1 ? (7 * x ** 3 - 12 * x ** 2 + 16 / 3) / 6 : x < 2 ? (-7 / 3 * x ** 3 + 12 * x ** 2 - 20 * x + 32 / 3) / 6 : 0 } } } return { from, m, k } }
  const X = plan(w, W), Y = plan(h, H), t = new Float32Array(W * h), o = new Uint8Array(W * H), at = (i: number, n: number) => i < 0 ? 0 : i >= n ? n - 1 : i
  for (let i = 0; i < W; i++) for (let j = 0; j < X.m; j++) { const q = X.k[i * X.m + j]; if (!q) continue; const a = at(X.from[i] + j, w); for (let y = 0; y < h; y++) t[y * W + i] += q * d[y * w + a] }
  const row = new Float32Array(W); for (let y = 0; y < H; y++) { row.fill(0); for (let j = 0; j < Y.m; j++) { const q = Y.k[y * Y.m + j]; if (!q) continue; const a = at(Y.from[y] + j, h) * W; for (let i = 0; i < W; i++) row[i] += q * t[a + i] } for (let i = 0; i < W; i++) o[y * W + i] = Math.max(0, Math.min(255, row[i] + .5)) } return { w: W, h: H, d: o }
}
export async function readInk(src: string, up = 1): Promise<Ink> { const p = await inkOf(src), k = Math.min(up, 4200 / Math.max(p.w, p.h)); return k === 1 ? p : resize(p, Math.round(p.w * k), Math.round(p.h * k)) }
/** The picture at another width, with its lines made crisp again. */
export async function sized(src: string, W: number, crisp = .8) {
  const s = await inkOf(src), p = resize(s, W, Math.round((s.h * W) / s.w)), { w, h, d } = p, o = new Uint8ClampedArray(w * h)
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) { const n = y * w + i, l = i ? n - 1 : n, r = i < w - 1 ? n + 1 : n, u = y ? -w : 0, v = y < h - 1 ? w : 0, soft = (d[l + u] + d[r + u] + d[l + v] + d[r + v] + 2 * (d[l] + d[r] + d[n + u] + d[n + v]) + 4 * d[n]) / 16, g = 255 - Math.max(0, Math.min(255, d[n] + (d[n] - soft) * crisp * 2)); o[n] = g }
  return hold({ w, h, d: new Uint8Array(o.map(v => 255 - v).buffer) })
}
/** How much darker a pale drawing must be made for its pen lines to read clearly. More than that fattens every line into a wall. */
export function penGain({ w, h, d }: Ink) {
  const v: number[] = []
  for (const hor of [true, false]) { const N = hor ? h : w, M = hor ? w : h, at = (m: number, n: number) => hor ? d[n * w + m] : d[m * w + n]
    for (let n = 3; n < N - 3; n++) for (let m = 0; m < M - 12; m += 12) { let ok = true, s = 0; for (let k = m; k < m + 12 && ok; k++) { const c = at(k, n); ok = c > 20 && c >= at(k, n - 1) && c >= at(k, n + 1) && at(k, n - 3) < c * .4 && at(k, n + 3) < c * .4; s += c } if (ok) v.push(s / 12) } }
  if (v.length < 60) return 3; return Math.max(1, Math.min(3, 190 / v.sort((a, b) => a - b)[v.length >> 2]))
}
/** The same picture with its ink made darker, for drawings whose lines are one pale pixel wide. Only for reading, never shown. */
export async function darker(src: string, gain: number) {
  const { w, h, d } = await inkOf(src), o = new Uint8ClampedArray(d.length); for (let i = 0; i < d.length; i++) o[i] = 255 - Math.min(255, d[i] < 14 ? 0 : d[i] * gain)
  return hold({ w, h, d: new Uint8Array(o.map(v => 255 - v).buffer) })
}
type Line = { c: number; a: number; b: number; th: number; wt: number }
type Bar = { c: number; a: number; b: number; t: number; fixed: boolean; win: { a: number; b: number; panels: number }[] }
/** Wipes dimension lines, their end marks and their numbers, leaving any wall they cross untouched. */
function eraseAll(p: Ink, read: Dim[], K: number, plain?: Ink) {
  const all = dotted(p, K), { dots } = all; if (all.dims.length < 3) return eraseDims(p, read)
  // Two such lines side by side, as far apart as a wall is thick and just as long, are the frame of the front door.
  const near = (a: number, b: number, d: number) => Math.abs(a - b) < d / K, dims = all.dims.filter(q => near(q.a, q.b, 85) || !near(q.a, q.b, 175) || !all.dims.some(o => o.hor === q.hor && !near(o.c, q.c, 18) && near(o.c, q.c, 40) && near(o.a, q.a, 6) && near(o.b, q.b, 6)))
  // Figures beside such a line are its length, readable or not.
  const extra: number[] = []; for (const { hor, box: [x0, y0, x1, y1] } of [...labels(p), ...(plain ? labels(plain) : [])]) { const h = hor ? y1 - y0 : x1 - x0, m = hor ? (x0 + x1) / 2 : (y0 + y1) / 2, near = (c: number) => hor ? Math.min(Math.abs(c - y0), Math.abs(c - y1)) : Math.min(Math.abs(c - x0), Math.abs(c - x1)); if (dims.some(q => q.hor === hor && m > q.a && m < q.b && near(q.c) < h * .9 && Math.abs(m - (q.a + q.b) / 2) < Math.max(h * 3, (q.b - q.a) * .2))) for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) extra.push(y * p.w + x) }
  // This drawing ends its measurement lines in dots, so a line without one beside a number is a wall.
  const at = (q: Dim, m: number) => dots.some(o => Math.abs((q.hor ? o.x : o.y) - m) < 8 / K && Math.abs((q.hor ? o.y : o.x) - q.c) < 5 / K), known = read.map(q => at(q, q.a) || at(q, q.b) ? q : { ...q, off: true })
  // Black walls stay whole whatever crosses or touches them.
  const keep = solids(p, Math.round(8 / K)), was = p.d.slice(); let out = eraseDims(p, dims.map(q => ({ ...q, first: true }))); for (const i of out) if (keep[i]) p.d[i] = was[i]
  out = out.concat(eraseDims(p, [...known, ...dims], K)); for (const i of out) if (keep[i]) p.d[i] = was[i]
  for (const i of extra) if (i >= 0 && i < p.d.length && !keep[i]) { p.d[i] = 0; out.push(i) }
  return out.filter(i => !keep[i])
}
function eraseDims(p: Ink, dims: (Dim & { off?: boolean; first?: boolean })[], K = 0) {
  const wipe: number[] = []
  for (const q of dims) {
    const at = (m: number, n: number) => q.hor ? n * p.w + m : m * p.w + n, N = q.hor ? p.h : p.w, M = q.hor ? p.w : p.h, on = (m: number, n: number) => m >= 0 && n >= 0 && m < M && n < N && p.d[at(m, n)] > 60
    const [x0, y0, x1, y1] = q.box, dh = q.hor ? y1 - y0 : x1 - x0, R = q.dot ? q.dot / 2 + 2 : Math.max(3, dh * .42), c = Math.round(q.c)
    if (!q.dot) for (let y = y0 - 2; y <= y1 + 2; y++) for (let x = x0 - 2; x <= x1 + 2; x++) if (x >= 0 && y >= 0 && x < p.w && y < p.h && Math.abs((q.hor ? y : x) - c) > 2) wipe.push(y * p.w + x)
    if (q.off) continue
    for (let m = Math.floor(q.a - R); m <= q.b + R; m++) { if (m < 0 || m >= M) continue; let u = c, v = c; while (on(m, u - 1) && c - u < R * 3) u--; while (on(m, v + 1) && v - c < R * 3) v++; if (v - u <= R * 2 + 2) for (let n = u - 1; n <= v + 1; n++) if (n >= 0 && n < N) wipe.push(at(m, n)) }
    if (q.first) continue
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
      for (const mark of marks) {
        // Where a helper line runs on along the face of a wall, the wall's other face follows it at a steady distance.
        let run = mark.run; if (K) {
          const v = (m: number, n: number) => m < 0 || n < 0 || m >= M || n >= N ? 0 : p.d[at(m, n)], bad = new Set<number>()
          for (const z of [-1, 1]) for (let from = 0, last = -1, i = 0; i <= run.length; i++) { let o = -1; if (i < run.length) for (let g = Math.round(5 / K); g < 40 / K; g++) if (v(Math.round(e) + z * g, run[i]) > 90) { o = g; break } if (o < 0 || Math.abs(o - last) > 2) { if (last > 0 && i - from > 16 / K) for (let j = from; j < i; j++) bad.add(run[j]); from = i } last = o }
          run = run.filter(n => !bad.has(n))
        }
        for (const r of run) for (let z = -5; z <= 5; z++) { const m = Math.round(e) + z; if (m >= 0 && m < M) wipe.push(at(m, r)) }
      }
      if (both === 2) for (let n = Math.floor(c - R - 2); n <= c + R + 2; n++) for (let z = -5; z <= 5; z++) { const m = Math.round(e) + z; if (m >= 0 && m < M && n >= 0 && n < N) wipe.push(at(m, n)) }
    }
  }
  for (const i of wipe) p.d[i] = 0
  return wipe
}
/** Marks every pixel that has ink darker than `v` within `r` of it, so asking is one look and not dozens. */
export function spread({ w, h, d }: Ink, r: number, v: number) {
  const a = new Uint8Array(w * h), o = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0, last = -1e9; x < w + r; x++) { if (x < w && d[y * w + x] > v) last = x; if (x - r >= 0 && x - r < w && last >= x - 2 * r) a[y * w + x - r] = 1 }
  const last = new Int32Array(w).fill(-1e9); for (let y = 0; y < h + r; y++) for (let x = 0; x < w; x++) { if (y < h && a[y * w + x]) last[x] = y; if (y - r >= 0 && last[x] >= y - 2 * r) o[(y - r) * w + x] = 1 }
  return o
}
/** Solid black areas: whatever survives shaving `r` off every side. */
function solids(p: Ink, r: number) {
  const { w, h } = p, box = (src: Uint8Array, min: boolean) => { let a = src; for (const hor of [true, false]) { const o = new Uint8Array(w * h), N = hor ? h : w, M = hor ? w : h; for (let n = 0; n < N; n++) { let s = 0; const g = (m: number) => m < 0 || m >= M ? 0 : a[hor ? n * w + m : m * w + n]; for (let m = -r; m < r; m++) s += g(m); for (let m = 0; m < M; m++) { s += g(m + r); o[hor ? n * w + m : m * w + n] = min ? +(s === 2 * r + 1) : +(s > 0); s -= g(m - r) } } a = o } return a }
  const on = new Uint8Array(w * h); for (let i = 0; i < on.length; i++) on[i] = +(p.d[i] > 128); return box(box(on, true), false)
}
function scan(on: (x: number, y: number) => boolean, w: number, h: number, hor: boolean, min: number, slack: number, lines = false): Line[] {
  const N = hor ? h : w, M = hor ? w : h; type R = { a: number; b: number; n0: number; n1: number }; let live: R[] = []; const done: R[] = []
  for (let n = 0; n < N; n++) {
    const runs: [number, number][] = []; let s = -1, gap = 0
    for (let m = 0; m <= M; m++) { if (m < M && (hor ? on(m, n) : on(n, m))) { if (s < 0) s = m; gap = 0 } else if (s >= 0 && (++gap > 2 || m === M)) { if (m - gap - s >= min) runs.push([s, m - gap + 1]); s = -1; gap = 0 } }
    const next: R[] = []; for (const [a, b] of runs) { const t = live.find(l => l.n1 >= n - 1 && (!lines || Math.min(l.b - l.a, b - a) > .4 * Math.max(l.b - l.a, b - a)) && Math.min(l.b, b) - Math.max(l.a, a) > .7 * Math.min(l.b - l.a, b - a) && Math.abs(l.b - l.a - (b - a)) < slack); if (t) { t.n1 = n; t.a = Math.min(t.a, a); t.b = Math.max(t.b, b); if (!next.includes(t)) next.push(t) } else next.push({ a, b, n0: n, n1: n }) }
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
export async function traceWalls(src: string, cmPerImagePx: number, dims?: Dim[], neo = false, pale = false): Promise<{ walls: Wall[]; openings: Opening[]; neat?: boolean }> {
  // Small pictures are enlarged first so thin walls keep both their lines.
  const im = await sizeOf(src), up = Math.max(1, Math.min(3, cmPerImagePx / .62)), p = await readInk(src, up), K = cmPerImagePx * im.width / p.w, cm = (n: number) => n / K, raw = p.d.slice()
  dims ??= readDims(p).dims; if (neo) eraseAll(p, dims, K); else eraseDims(p, dims);
  for (const c of comps(p, cm(60))) if (c.x1 - c.x0 < cm(60) && c.y1 - c.y0 < cm(60) && (c.n < (neo ? .8 : .5) * (c.x1 - c.x0 + 1) * (c.y1 - c.y0 + 1) || Math.min(c.x1 - c.x0, c.y1 - c.y0) < cm(6))) for (let y = c.y0 - 1; y <= c.y1 + 1; y++) for (let x = c.x0 - 1; x <= c.x1 + 1; x++) if (x >= 0 && y >= 0 && x < p.w && y < p.h && c.x1 - c.x0 + c.y1 - c.y0 < cm(75)) p.d[y * p.w + x] = 0
  const { w: W, h: H } = p, sol = solids(p, Math.max(2, Math.round(cm(8) / 2))), near = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (sol[y * W + x]) for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const a = x + u, b = y + v; if (a >= 0 && b >= 0 && a < W && b < H) near[b * W + a] = 1 }
  const D = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || near[y * W + x] ? 0 : p.d[y * W + x], R = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H ? 0 : raw[y * W + x]
  const runs = (hor: boolean) => scan((x, y) => D(x, y) > 70, W, H, hor, Math.max(6, cm(6)), cm(400), neo).filter(l => l.th < Math.max(8, cm(6))).map(l => { const c = Math.round(l.c), k = Math.ceil(l.th / 2) + 2, w: number[] = []; for (let m = l.a; m < l.b; m++) { let s = 0; for (let n = c - k; n <= c + k; n++) s += hor ? D(m, n) : D(n, m); w.push(s / 255) } return { l, w } })
  const rh = runs(true), rv = runs(false), thr = pale ? 0 : weightSplit([...rh, ...rv].flatMap(r => r.w.filter((_, i) => i % 6 === 0)))
  // Everything drawn with one pen, walls included: read again with rules that go by shape instead of line weight.
  if (!neo && !thr && dotted({ ...p, d: raw }, K).dims.length >= 3) return traceWalls(src, cmPerImagePx, dims, true)
  // Cut each run where its weight changes, so a wall line that becomes a window line is seen as two.
  const cut = (rs: typeof rh): Line[] => rs.flatMap(({ l, w }) => {
    const f = w.map((_, i) => { const z = w.slice(Math.max(0, i - 4), i + 5).sort((a, b) => a - b); return z[z.length >> 1] }), out: Line[] = []; let s = 0
    for (let i = 1; i <= f.length; i++) if (i === f.length || (f[i] > thr) !== (f[s] > thr)) { const z = f.slice(s, i).sort((a, b) => a - b); if (i - s >= cm(5)) out.push({ ...l, a: l.a + s, b: l.a + i, wt: z[z.length >> 1] }); s = i } return out
  })
  const ov = (p: { a: number; b: number }, q: { a: number; b: number }) => Math.min(p.b, q.b) - Math.max(p.a, q.a), len = (o: { a: number; b: number }) => o.b - o.a
  const solidBars = (hor: boolean): Bar[] => scan((x, y) => !!sol[y * W + x], W, H, hor, cm(9), cm(25)).filter(l => l.th > cm(8) && l.th < cm(60) && len(l) > l.th * 1.1).map(l => ({ c: l.c, a: l.a, b: l.b, t: l.th, fixed: true, win: [] }))
  // Simple drawings fill thin walls in as one stroke: too thick for a pen line, too thin for a structural wall.
  const thinBars = (hor: boolean): Bar[] => { const at = (x: number, y: number) => y * W + x, on = (x: number, y: number) => { const i = at(x, y); return p.d[i] > 128 && !near[i] }; return scan(on, W, H, hor, cm(35), cm(25)).filter(l => l.th >= Math.max(4, cm(4)) && l.th < cm(12) && len(l) > l.th * 4).map(l => ({ c: l.c, a: l.a, b: l.b, t: l.th, fixed: false, win: [] })) }
  const sh = solidBars(true), sv = solidBars(false), th = pale ? [] : thinBars(true), tv = pale ? [] : thinBars(false), filled = th.length + tv.length > 2
  // Darkening lets close window lines run together: far thinner than the real black walls, they are not structure.
  if (pale) { const all = [...sh, ...sv], ts = all.filter(b => len(b) > cm(90)).map(b => b.t).sort((a, b) => a - b), mid = ts[ts.length >> 1] ?? 0; for (const bs of [sh, sv]) for (const b of bs) if (b.t < mid * .6 && len(b) > cm(30) && !bs.some(o => o.t > mid * .6 && Math.abs(o.c - b.c) < (o.t + b.t) / 2 + cm(3) && ov(o, b) > cm(8))) b.fixed = false }
  if (filled) {
    // A wall that runs on from the side of another shows up as two thin slices, one on top of the other.
    for (const [hor, thin, thick] of [[true, th, sh], [false, tv, sv]] as const) {
      const cuts = scan((x, y) => !!sol[y * W + x], W, H, hor, cm(35), cm(25)).filter(l => l.th > cm(1) && l.th <= cm(8))
      cuts.forEach((p, i) => { for (const q of cuts.slice(i + 1)) { const a = Math.max(p.a, q.a), b = Math.min(p.b, q.b), t = p.th + q.th, c = (Math.min(p.c - p.th / 2, q.c - q.th / 2) + Math.max(p.c + p.th / 2, q.c + q.th / 2)) / 2; if (Math.abs(Math.abs(p.c - q.c) - t / 2) < 2 && t >= cm(4) && t < cm(12) && b - a > t * 4 && ![...thin, ...thick].some(o => Math.abs(o.c - c) < (o.t + t) / 2 && Math.min(o.b, b) - Math.max(o.a, a) > .5 * (b - a))) thin.push({ c, a, b, t, fixed: false, win: [] }) } })
    }
    // Among walls all filled black, only the clearly thicker ones are structural.
    const ts = [...th, ...tv].map(b => b.t).sort((a, b) => a - b), mid = ts[ts.length >> 1]; for (const b of [...sh, ...sv]) if (b.t < mid * 2.3) b.fixed = false
  }
  const maxT = cm(Math.max(32, ...[...sh, ...sv].map(b => b.t * K))) * 1.05
  const bars = (ls: Line[], hor: boolean): Bar[] => {
    ls.sort((p, q) => p.c - q.c); const heavy = ls.filter(l => l.wt > thr), out: Bar[] = [], mids = new Set<Line>()
    // Glass: covered on both sides by lines the same distance away.
    const cover = (c0: number, c1: number, m: Line) => { const z = ls.filter(l => l !== m && l.c > c0 && l.c < c1 && ov(l, m) > 0); let best: { c: number; n: number } | null = null; for (const l of z) { const n = z.filter(k => Math.abs(k.c - l.c) < 2.5).reduce((s, k) => s + ov(k, m), 0); if (n > .7 * len(m) && (!best || Math.abs(l.c - m.c) < Math.abs(best.c - m.c))) best = { c: l.c, n } } return best }
    for (const m of ls) {
      if (len(m) < cm(35)) continue; const u = cover(m.c - cm(16), m.c - cm(3), m), v = cover(m.c + cm(3), m.c + cm(16), m); if (!u || !v || Math.abs(u.c + v.c - 2 * m.c) > cm(2.5)) continue
      let n = 0, on = false; for (let x = Math.round(m.a + cm(6)); x < m.b - cm(6); x++) { let k = 0, t = 0; for (let y = Math.round(u.c + 3); y < v.c - 2; y++) { if (Math.abs(y - m.c) < 4) continue; t++; if ((hor ? D(x, y) : D(y, x)) > 50) k++ } const h = k > .8 * t; if (h && !on) n++; on = h }
      mids.add(m); out.push({ c: m.c, a: m.a, b: m.b, t: v.c - u.c, fixed: false, win: [{ a: m.a, b: m.b, panels: n + 1 }] })
    }
    const prs: [Line, Line][] = [], use = heavy.filter(l => !mids.has(l)); use.forEach((p, i) => { for (const q of use.slice(i + 1)) { if (q.c - p.c > maxT) break; if (q.c - p.c >= cm(4) && ov(p, q) >= cm(5)) prs.push([p, q]) } }); prs.sort((x, y) => (!neo ? 0 : ov(y[0], y[1]) - ov(x[0], x[1])) || x[1].c - x[0].c - (y[1].c - y[0].c))
    const glassBars = out.slice()
    for (const [p, q] of prs) { let parts = [[Math.max(p.a, q.a), Math.min(p.b, q.b)]]; for (const g of glassBars) if (Math.abs(g.c - (p.c + q.c) / 2) < (g.t + q.c - p.c) / 2 - 1) parts = parts.flatMap(([a, b]) => g.b <= a || g.a >= b ? [[a, b]] : [[a, g.a], [g.b, b]].filter(z => z[1] - z[0] >= cm(5))); for (const [pa, pb] of parts) { const n: Bar = { c: (p.c + q.c) / 2, a: pa, b: pb, t: q.c - p.c, fixed: false, win: [] }; if (neo && n.t > cm(22) && !(hor ? sh : sv).some(o => Math.abs(o.c - n.c) < cm(5) && Math.abs(o.t - n.t) < cm(8) && ov(o, n) > -cm(45))) continue; if (n.t > cm(12) && len(n) < n.t * .5) continue; if (out.some(o => Math.abs(o.c - n.c) < (o.t + n.t) / 2 - 1 && ov(o, n) > .3 * Math.min(len(n), len(o)))) continue; out.push(n) } }
    // Casings drawn inside a thicker wall: keep the outer faces only.
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) { const p = out[i], q = out[j], lo = Math.min(p.c - p.t / 2, q.c - q.t / 2), hi = Math.max(p.c + p.t / 2, q.c + q.t / 2); if (p.win.length || q.win.length || hi - lo > maxT || ov(p, q) < .75 * Math.max(len(p), len(q)) || Math.abs(p.c - q.c) < 2) continue; out[i] = { ...p, c: (lo + hi) / 2, t: hi - lo, a: Math.min(p.a, q.a), b: Math.max(p.b, q.b) }; out.splice(j, 1); i = -1; break }
    return out
  }
  // On these plans every line has one weight, so a short pair with no wall in line is a basin, a toilet or a frame.
  const real = (bs: Bar[], solid: Bar[]) => !neo ? bs : bs.filter(b => len(b) >= cm(70) || [...bs, ...solid].some(o => o !== b && Math.abs(o.c - b.c) < cm(4) && Math.abs(o.t - b.t) < cm(8) && ov(o, b) > -cm(130) && len(o) + len(b) > cm(70) && len(o) > cm(35)))
  const more = (bs: Bar[], thin: Bar[]) => [...bs, ...thin.filter(t => !bs.some(b => Math.abs(b.c - t.c) < (b.t + t.t) / 2 && ov(b, t) > .5 * len(t)))]
  // Two open door leaves, one on each side of a wall, are not the outline of a thicker window.
  const leaves = (bs: Bar[]) => !neo ? bs : bs.filter(b => b.fixed || b.t < cm(16) || !bs.some(o => o !== b && !o.fixed && Math.abs(o.c - b.c) < cm(3) && b.t - o.t > cm(7) && ov(o, b) > .75 * len(b) && len(b) < cm(130) && Math.max(b.a - o.a, o.b - b.b) > cm(25)))
  const hb = [...more(real(leaves(bars(cut(rh), true)), sh), th), ...sh], vb = [...more(real(leaves(bars(cut(rv), false)), sv), tv), ...sv]
  type Seg = Bar & { hor: boolean; only?: boolean; ops: { a: number; b: number; kind: 'door' | 'gap' | 'window'; flip?: boolean; hinge?: boolean; panels?: number; vent?: boolean }[] }
  /** What fills a break in a wall: a door swing, a dashed high window, or nothing. */
  const fat = spread({ w: W, h: H, d: raw }, 3, 70); let score = 0; const dash = neo ? .5 : .6, sets = !neo ? [0] : [0, cm(4), cm(8)]
  const fill = (hor: boolean, c: number, t: number, a: number, b: number, least = .6): Seg['ops'][number] => {
    const g = b - a, hit = (m: number, n: number) => { const x = Math.round(hor ? m : n), y = Math.round(hor ? n : m); return x >= 0 && y >= 0 && x < W && y < H && fat[y * W + x] === 1 }
    let s = 0, op: Seg['ops'][number] = { a, b, kind: 'gap' }
    for (const set of sets) for (const far of [false, true]) for (const side of [-1, 1]) for (const face of [-t / 2, 0, t / 2]) for (let r = g * least; r <= g * 1.06; r += g * .02) { const d = far ? -1 : 1, m0 = (far ? b : a) + d * set; let k = 0; for (let i = 2; i < 24; i++) { const th = (i / 25) * Math.PI / 2; if (hit(m0 + d * Math.cos(th) * r, c + face + side * Math.sin(th) * r)) k++ } if (neo && k / 22 > s) for (let i = 4; i < 22; i++) { const th = (i / 25) * Math.PI / 2; if (hit(m0 + d * Math.cos(th) * r * .85, c + face + side * Math.sin(th) * r * .85)) k -= .7 } if (k / 22 > s) { s = k / 22; op = { a, b, kind: 'door', ...(far ? { hinge: true } : {}), ...((side < 0) === hor ? { flip: true } : {}) } } }
    score = s; let k = 0, z = 0; for (let m = a + 3; m < b - 3; m += 2) { z++; if (hit(m, c)) k++ } return k > .55 * z && g > cm(30) && g < cm(100) ? { a, b, kind: 'window', vent: true } : s > dash && g > cm(50) ? op : { a, b, kind: 'gap' }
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
  const held = new Map<Seg, 'a' | 'b'>()
  if (neo) {
    const all = (hor: boolean) => (hor ? rh : rv).map(o => o.l), spans = (hor: boolean, lo: number, hi: number, a: number, b: number) => all(hor).some(l => l.c > lo && l.c < hi && Math.min(l.b, b) - Math.max(l.a, a) > .85 * (b - a))
    // A folding door between a black wall and a thin one in line with it: its closed panel is a line across the break.
    for (const s of segs.filter(s => !s.fixed && !s.only)) for (const o of segs) {
      if (o === s || !o.fixed || o.hor !== s.hor || Math.abs(o.c - s.c) > cm(9)) continue
      for (const [lo, hi, e] of [[o.b, s.a, 'a'], [s.b, o.a, 'b']] as const) { const g = hi - lo; if (g < cm(55) || g > cm(115) || segs.some(k => k !== s && k !== o && k.hor === s.hor && Math.abs(k.c - s.c) < cm(15) && ov(k, { a: lo, b: hi }) > cm(10)) || !spans(s.hor, s.c - o.t / 2 - cm(4), s.c + o.t / 2 + cm(4), lo + cm(10), hi - cm(10))) continue; s.ops.push({ a: lo, b: hi, kind: 'door' }); s[e] = e === 'a' ? lo : hi; held.set(s, e) }
    }
    // The front door: two frame lines as far apart as the wall is thick, with a door swing on either side.
    // Between two black walls the frame itself looks like a stretch of thick wall.
    const block = (k: Seg, p: Line, q: Line) => !k.fixed && !k.win.length && !k.ops.length && Math.abs(k.c - (p.c + q.c) / 2) < cm(4) && Math.abs(k.t - (q.c - p.c)) < cm(6) && k.a > Math.min(p.a, q.a) - cm(30) && k.b < Math.max(p.b, q.b) + cm(30)
    for (const hor of [true, false]) { const ls = all(hor).filter(l => len(l) > cm(85) && len(l) < cm(175)); let done = false
      for (const p of ls) for (const q of ls) { const t = q.c - p.c, a = Math.max(p.a, q.a), b = Math.min(p.b, q.b); if (done || t < cm(18) || t > cm(40) || b - a < cm(85) || Math.abs(p.a - q.a) > cm(12) || Math.abs(p.b - q.b) > cm(12) || segs.some(k => k.hor === hor && !block(k, p, q) && Math.abs(k.c - (p.c + q.c) / 2) < cm(20) && ov(k, { a, b }) > cm(30))) continue
        const c = (p.c + q.c) / 2, op = fill(hor, c, t, a, b); if (op.kind !== 'door' || score < .7) continue; done = true
        // The frame is the door, and an open leaf that ends in mid-air is not a wall.
        segs = segs.filter(k => !block(k, p, q) && (k.fixed || k.hor === hor || k.ops.length || k.win.length || len(k) > (b - a) * 1.1 || Math.min(Math.abs(k.c - a), Math.abs(k.c - b)) > cm(22) || (() => { const up = k.b < c + cm(26), down = k.a > c - cm(26), end = up ? k.a : k.b; return !up && !down || Math.min(Math.abs(k.a - c), Math.abs(k.b - c)) > cm(30) || segs.some(o => o.hor === hor && Math.abs(o.c - end) < cm(16) && o.a < k.c + cm(16) && o.b > k.c - cm(16)) })()))
        const n: Seg = { c, a, b, t: Math.min(t, cm(20)), fixed: false, win: [], hor, ops: [op] }
        for (const e of ['a', 'b'] as const) { const d = e === 'a' ? -1 : 1, near = (m: number) => (m - n[e]) * d
          const wall = segs.filter(k => k.hor !== hor && near(k.c) > -cm(5) && near(k.c) < cm(36) && k.a < c + cm(30) && k.b > c - cm(30)).sort((x, y) => near(x.c) - near(y.c))[0]; if (wall) { n[e] = wall.c; if (wall.a > c) wall.a = c; if (wall.b < c) wall.b = c; if (!wall.fixed) for (const l of all(!hor)) if (Math.abs(l.c - wall.c) < wall.t / 2 + cm(3) && ov(l, wall) > .6 * len(wall)) { wall.a = Math.min(wall.a, l.a); wall.b = Math.max(wall.b, l.b) } continue }
          // A black wall in line with the door carries it.
          const line = segs.find(k => k.fixed && k.hor === hor && Math.abs(k.c - c) < k.t / 2 && Math.abs((e === 'a' ? k.b : k.a) - n[e]) < cm(36)); if (line) { n[e] = e === 'a' ? line.b : line.a; continue }
          // No whole wall beside it: follow the face that runs on from the frame.
          const face = all(!hor).filter(l => near(l.c) > cm(3) && near(l.c) < cm(50) && l.a < c + cm(30) && l.b > c - cm(30) && len(l) > cm(60)).sort((x, y) => len(y) - len(x))[0]; if (!face) continue
          const up = c - face.a > face.b - c, w: Seg = { c: face.c, a: up ? face.a : c, b: up ? c : face.b, t: cm(10), fixed: false, win: [], hor: !hor, ops: [] }; n[e] = face.c; segs.push(w) }
        segs.push(n) } }
    // A large window drawn as a narrow pane inside the thickness of the wall.
    for (const s of segs) if (!s.fixed && !s.win.length && !s.ops.length && s.t > cm(16)) { const inn = all(s.hor).filter(l => Math.abs(l.c - s.c) < s.t / 2 - cm(3) && ov(l, s) > .6 * len(s) && len(l) > cm(80)); if (inn.length === 2 && Math.abs(inn[0].c + inn[1].c - 2 * s.c) < cm(5)) s.win.push({ a: Math.max(inn[0].a, inn[1].a), b: Math.min(inn[0].b, inn[1].b), panels: Math.max(1, Math.round(len(inn[0]) / cm(75))) }) }
  }
  // Small thin black marks beside the real structure are fittings.
  if (neo) { const ts = segs.filter(s => s.fixed && len(s) > cm(90)).map(s => s.t).sort((a, b) => a - b), mid = ts[ts.length >> 1] ?? 0; segs = segs.filter(s => !s.fixed || s.ops.length || s.t > mid * .6 || len(s) > cm(70)) }
  // Join ends to the walls they meet; a wider break that a door or a face line spans becomes an opening.
  const reach = (s: Seg, end: 'a' | 'b') => {
    const d = end === 'a' ? -1 : 1, e = s[end], hits = segs.filter(o => o.hor !== s.hor && s.c > o.a - s.t / 2 - cm(8) && s.c < o.b + s.t / 2 + cm(8)).map(o => ({ o, g: (o.c - e) * d - o.t / 2 })).filter(h => h.g > -h.o.t - cm(12) && h.g < cm(135) && (!neo || !s.fixed || h.o.fixed || h.g > 0)).sort((x, y) => Math.abs(x.g) - Math.abs(y.g)); const h = hits[0]; if (!h) return false
    // Only one face reaches the next wall: the other was drawn as a frame.
    if (neo && !s.fixed && h.g > cm(10) && h.g < cm(40)) { const lo = d < 0 ? h.o.c + h.o.t / 2 : e, hi = d < 0 ? e : h.o.c - h.o.t / 2; if ([-s.t / 2, s.t / 2].some(z => { let k = 0, t = 0; for (let m = lo + 2; m < hi - 2; m++) { t++; if ([-2, -1, 0, 1, 2].some(q => (s.hor ? D(Math.round(m), Math.round(s.c + z) + q) : D(Math.round(s.c + z) + q, Math.round(m))) > 70)) k++ } return t && k > .8 * t })) { s[end] = h.o.c; return true } }
    if (h.g > cm(10)) { if (h.g < cm(50) || s.fixed || s.only) return false; const lo = d < 0 ? h.o.c + h.o.t / 2 : e, hi = d < 0 ? e : h.o.c - h.o.t / 2; if (segs.some(o => o !== s && o.hor === s.hor && Math.abs(o.c - s.c) < (o.t + s.t) / 2 && ov(o, { a: lo, b: hi }) > .7 * (hi - lo))) { s[end] = h.o.c; return true } const f = fill(s.hor, s.c, s.t, lo, hi); const faces = neo && !s.fixed ? [-s.t / 2, s.t / 2].map(z => { let k = 0, t = 0; for (let m = lo + 3; m < hi - 3; m++) { t++; if ([-2, -1, 0, 1, 2].some(q => (s.hor ? D(Math.round(m), Math.round(s.c + z) + q) : D(Math.round(s.c + z) + q, Math.round(m))) > 70)) k++ } return k / (t || 1) }).sort((x, y) => x - y) : [0, 0]
      // Both faces run on: plain wall. A folding door shows its closed panel as one line only.
      if (faces[1] > .9 && faces[0] > (score < .7 ? .3 : .9)) { s[end] = h.o.c; return true } if (f.kind !== 'door') { const face = [-s.t / 2, s.t / 2].some(z => { let k = 0, t = 0; for (let m = lo + 4; m < hi - 4; m += 2) { t++; if ([-2, -1, 0, 1, 2].some(q => (s.hor ? D(Math.round(m), Math.round(s.c + z) + q) : D(Math.round(s.c + z) + q, Math.round(m))) > 70)) k++ } return k > .8 * t }); const capped = neo && h.g > cm(60) && h.g < cm(125) && [0, 1, 2, 3, 4, 5, 6].some(i => { let k = 0, t = 0; for (let n = s.c - s.t / 2; n <= s.c + s.t / 2; n++) { t++; if ((s.hor ? R(Math.round(e - d * (i - 3)), Math.round(n)) : R(Math.round(n), Math.round(e - d * (i - 3)))) > 70) k++ } return k > .85 * t }); if (!face && !capped) return false } s.ops.push(f) }
    s[end] = h.o.c; return true
  }
  const tied = new Map<Seg, Set<string>>(); for (const s of segs) { const t = new Set<string>(); tied.set(s, t); for (const e of ['a', 'b'] as const) if (held.get(s) === e || reach(s, e)) t.add(e) }
  // Meeting end to end with a sideways step: add the short return between them.
  const jogs: Seg[] = []; for (const s of segs) for (const o of segs) if (o !== s && o.hor === s.hor && Math.abs(o.a - s.b) < cm(26) && Math.abs(o.c - s.c) < (o.t + s.t) / 2 + 2 && !(tied.get(s)!.has('b') && tied.get(o)!.has('a'))) { const at = tied.get(s)!.has('b') ? s.b : tied.get(o)!.has('a') ? o.a : (s.b + o.a) / 2; s.b = o.a = at; tied.get(s)!.add('b'); tied.get(o)!.add('a'); if (Math.abs(o.c - s.c) > 1) jogs.push({ c: at, a: Math.min(s.c, o.c), b: Math.max(s.c, o.c), t: Math.min(s.t, o.t), fixed: false, win: [], hor: !s.hor, ops: [] }) }
  if (neo) {
    // Black runs on where two blocks meet, whatever shapes they were cut into: join them through it.
    const black = (hor: boolean, c: number, a: number, b: number) => { let k = 0, t = 0; for (let m = Math.min(a, b); m <= Math.max(a, b); m++) { t++; if ((hor ? R(Math.round(m), Math.round(c)) : R(Math.round(c), Math.round(m))) > 128) k++ } return !t || k > .9 * t }
    const jog = (hor: boolean, c: number, a: number, b: number, t: number) => jogs.push({ c, a: Math.min(a, b), b: Math.max(a, b), t, fixed: false, win: [], hor, ops: [] }), on = (s: Seg, e: 'a' | 'b') => [...segs, ...jogs].some(o => o !== s && o.hor !== s.hor && Math.abs(o.c - s[e]) < 2 && s.c > o.a - 2 && s.c < o.b + 2)
    for (const s of segs) for (const e of ['a', 'b'] as const) {
      // A stub of window frame is not something a wall can end on.
      const g = cm(4), stub = (o: Seg) => s.win.length > 0 && !o.fixed && len(o) < cm(60); if ([...segs, ...jogs].some(o => o !== s && o.hor !== s.hor && !stub(o) && Math.abs(o.c - s[e]) < 2 && s.c > o.a - 2 && s.c < o.b + 2)) continue; const over = segs.filter(o => o !== s && o.fixed && o.hor !== s.hor && s.c > o.a - g && s.c < o.b + g && Math.abs(o.c - s[e]) < o.t / 2 + cm(s.fixed ? 40 : 4) && (Math.abs(o.c - s[e]) < o.t / 2 + g || black(s.hor, s.c, s[e], o.c))).sort((x, y) => Math.abs(x.c - s[e]) - Math.abs(y.c - s[e]))[0]
      if (over) { s[e] = over.c; tied.get(s)!.add(e); continue }
      // A frame post hides the last few centimetres before a black wall: no home has a slit there.
      const d = e === 'a' ? -1 : 1, post = s.fixed || !s.win.length && len(s) < cm(60) ? undefined : segs.filter(o => o !== s && o.fixed && o.hor !== s.hor && s.c > o.a - g && s.c < o.b + g && (o.c - s[e]) * d > 0 && (o.c - s[e]) * d < o.t / 2 + cm(18)).sort((x, y) => (x.c - y.c) * d)[0]; if (post) { s[e] = post.c; tied.get(s)!.add(e); continue }
      const line = segs.find(o => o !== s && o.fixed && o.hor === s.hor && Math.abs(o.c - s.c) < o.t / 2 + g && s[e] > o.a - cm(28) && s[e] < o.b + cm(28) && black(s.hor, o.c, s[e], Math.max(o.a, Math.min(o.b, s[e])))); if (!line) continue
      s[e] = Math.max(line.a, Math.min(line.b, s[e])); tied.get(s)!.add(e); if (Math.abs(line.c - s.c) > 1) jog(!s.hor, s[e], s.c, line.c, cm(12))
    }
    segs.forEach((s, i) => { for (const o of segs.slice(i + 1)) if (s.fixed && o.fixed && s.hor === o.hor && (Math.min(len(s), len(o)) < cm(60) || Math.min(s.t, o.t) < .6 * Math.max(s.t, o.t) && Math.min(len(s), len(o)) < cm(150)) && Math.abs(Math.abs(s.c - o.c) - (s.t + o.t) / 2) < cm(5) && ov(s, o) > cm(8)) { const m = (Math.max(s.a, o.a) + Math.min(s.b, o.b)) / 2; if (black(!s.hor, m, s.c, o.c)) jog(!s.hor, m, s.c, o.c, cm(12)) } })
    segs = segs.filter(s => s.fixed || s.ops.length || s.win.length || len(s) > cm(40) || s.t < cm(16) || (on(s, 'a') && on(s, 'b')))
    // Rails and ledges drawn just outside a window are not walls.
    segs = segs.filter(s => s.fixed || s.win.length || s.ops.length || !segs.some(o => o !== s && !o.fixed && o.win.length && o.hor === s.hor && Math.abs(o.c - s.c) < cm(50) && ov(o, s) > .6 * len(s)))
    // A frame drawn against a wall is part of that wall.
    segs = segs.filter(s => s.fixed || s.ops.some(o => o.kind !== 'gap') || s.win.length || !segs.some(o => o !== s && o.hor === s.hor && len(o) > len(s) && Math.abs(o.c - s.c) < (o.t + s.t) / 2 + cm(5) && ov(o, s) > .6 * len(s)))
    // A door drawn in a wall whose faces run on unbroken: look between the frame lines.
    for (const s of segs) {
      if (s.fixed || s.win.length) continue; const at: number[] = []
      for (let m = Math.round(s.a); m <= s.b; m++) { let k = 0, t = 0; for (let n = Math.round(s.c - s.t / 2) + 3; n < s.c + s.t / 2 - 2; n++) { t++; if ((s.hor ? R(m, n) : R(n, m)) > 70) k++ } if (t && k > .85 * t && (!at.length || m - at[at.length - 1] > cm(5))) at.push(m) }
      for (let i = 1; i < at.length; i++) if (at[i] - at[i - 1] > cm(60) && at[i] - at[i - 1] < cm(150) && !s.ops.some(o => ov(o, { a: at[i - 1], b: at[i] }) > 0)) { const f = fill(s.hor, s.c, s.t, at[i - 1], at[i]); if (f.kind === 'door' && score > .8) s.ops.push(f) }
    }
    // A door across a passage, hung between two walls that face each other.
    for (const p of segs.slice()) for (const o of segs.slice()) {
      const lo = p.c + p.t / 2, hi = o.c - o.t / 2, g = hi - lo, from = Math.max(p.a, o.a), to = Math.min(p.b, o.b); if (p.hor !== o.hor || g < cm(70) || g > cm(125) || to - from < cm(10)) continue
      let best = 0, at = 0, op: Seg['ops'][number] | undefined; for (let m = from; m <= to; m += 3) { const f = fill(!p.hor, m, cm(6), lo, hi, .8); if (f.kind === 'door' && score > best) { best = score; at = m; op = f } }
      // One swing is one door: skip it when a wall beside the passage already has that door.
      // Another wall may have claimed this swing as its own door: the better fit keeps it.
      const rivals = !op || best < .85 ? [] : segs.filter(k => !k.fixed && !k.win.length && k.hor !== p.hor && Math.abs(k.c - at) < cm(130) && k.ops.some(z => z.kind !== 'window' && ov(z, { a: lo, b: hi }) > .5 * g) && (fill(k.hor, k.c, cm(6), lo, hi, .8), score < best - .1))
      for (const k of rivals) { k.ops = k.ops.filter(z => ov(z, { a: lo, b: hi }) <= 0); if (k.a < lo - cm(20)) { k.b = p.c; tied.get(k)?.add('b') } else if (k.b > hi + cm(20)) { k.a = o.c; tied.get(k)?.add('a') } else segs = segs.filter(s => s !== k) }
      const mid = op && { m: at, n: (lo + hi) / 2 }; if (mid && segs.some(k => k.hor === p.hor && k.ops.some(z => z.kind === 'door' && Math.abs(k.c - mid.n) < g * .5 + cm(25) && z.a - cm(14) < mid.m && z.b + cm(14) > mid.m && score < 2 && Math.abs(k.c - (Math.abs(k.c - lo) < Math.abs(k.c - hi) ? lo : hi)) < cm(25) && z.b - z.a > .6 * g))) continue
      if (!op || best < .75 || segs.some(k => k.hor !== p.hor && k.c > at - cm(60) && k.c < at + cm(60) && ov(k, { a: lo, b: hi }) > .5 * g)) continue
      const n: Seg = { c: at, a: p.c, b: o.c, t: Math.min(p.t, o.t, cm(12)), fixed: false, win: [], hor: !p.hor, ops: [op] }; segs.push(n); tied.set(n, new Set(['a', 'b']))
    }
  }
  const met = (s: Seg, e: 'a' | 'b') => tied.get(s)!.has(e) || segs.some(o => o !== s && o.hor !== s.hor && (Math.abs(o.a - s.c) < 3 || Math.abs(o.b - s.c) < 3) && Math.abs(o.c - s[e]) < 3)
  for (let i = 0; i < 3; i++) segs = segs.filter(s => { const n = +met(s, 'a') + +met(s, 'b'); if (n === 2 || s.ops.length) return true; if (neo && !s.fixed && segs.some(o => o !== s && o.hor === s.hor && Math.abs(o.c - s.c) < cm(65) && len(o) >= len(s) && ov(o, s) > .85 * len(s) && met(o, 'a') && met(o, 'b'))) return false; if (s.only) return n > 0 && segs.some(o => o !== s && !o.only && o.hor === s.hor && Math.abs(o.c - s.c) < (o.t + s.t) / 2 && (Math.abs(o.a - s.b) < 4 || Math.abs(o.b - s.a) < 4)); if (n === 0) return s.fixed && len(s) > cm(30) || len(s) > cm(150); return s.fixed || len(s) > cm(neo ? 120 : 50) || neo && len(s) > cm(40) && segs.some(o => o.fixed && o.hor === s.hor && Math.abs(o.c - s.c) < cm(6) && Math.abs(o.t - s.t) < cm(8) && ov(o, s) > -cm(40)) })
  // Keep the home itself and drop anything not connected to it, such as page titles.
  const grp = new Map<Seg, number>(), size: number[] = [], touch = (p: Seg, q: Seg) => p.hor !== q.hor ? q.c > p.a - 4 - q.t / 2 && q.c < p.b + 4 + q.t / 2 && p.c > q.a - 4 - p.t / 2 && p.c < q.b + 4 + p.t / 2 : Math.abs(p.c - q.c) < (p.t + q.t) / 2 && ov(p, q) > -cm(26)
  for (const s of segs) if (!grp.has(s)) { const id = size.length; size.push(0); const st = [s]; grp.set(s, id); while (st.length) { const k = st.pop()!; size[id] += len(k); for (const o of segs) if (!grp.has(o) && touch(k, o)) { grp.set(o, id); st.push(o) } } }
  const top = Math.max(...size), home = segs.filter(s => size[grp.get(s)!] > .35 * top), box = (hor: boolean) => { const z = home.flatMap(s => s.hor === hor ? [s.a, s.b] : [s.c]); return [Math.min(...z) - cm(100), Math.max(...z) + cm(100)] }, bx = box(true), by = box(false)
  // Black walls standing among the rest belong to the home even when nothing drawn reaches them.
  const within = (s: Seg) => { const [u, v] = s.hor ? [bx, by] : [by, bx]; return s.a > u[0] && s.b < u[1] && s.c > v[0] && s.c < v[1] }, extra = new Set(segs.filter(s => neo && s.fixed && within(s)).map(s => grp.get(s)))
  segs = segs.filter(s => size[grp.get(s)!] > .35 * top || extra.has(grp.get(s)))
  // A door hangs between two things. Where the wall ends in mid-air just past it, the line of a printed length or a toilet was taken for a door.
  const ends = (s: Seg, e: 'a' | 'b') => segs.some(o => o !== s && (o.hor !== s.hor ? Math.abs(o.c - s[e]) < o.t / 2 + cm(8) && s.c > o.a - cm(12) && s.c < o.b + cm(12) : Math.abs(o.c - s.c) < (o.t + s.t) / 2 && Math.min(Math.abs(o.a - s[e]), Math.abs(o.b - s[e])) < cm(12)))
  segs = segs.filter(s => s.fixed || s.win.length || !s.ops.some(g => g.kind === 'door' && (g.a - s.a < cm(40) && !ends(s, 'a') || s.b - g.b < cm(40) && !ends(s, 'b'))))
  if (neo) {
    // An open door leaf: it ends in mid-air, and the swing starts from that end.
    segs = segs.filter(s => { if (s.fixed || len(s) < cm(60) || len(s) > cm(125) || s.ops.some(o => o.kind === 'door')) return true; const fa = ends(s, 'a'), fb = ends(s, 'b'); if (fa === fb) return true
      const c = fa ? s.a : s.b, d = fa ? 1 : -1; let best = 0; for (const z of [-s.t / 2, 0, s.t / 2]) for (let q = -cm(18); q <= cm(18); q += cm(2)) for (const side of [-1, 1]) for (let r = len(s) * .75; r <= len(s) * 1.1; r += len(s) * .025) { let k = 0; for (let i = 4; i < 23; i++) { const th = (i / 25) * Math.PI / 2, m = Math.round(c + q + d * Math.sin(th) * r), n = Math.round(s.c + z + side * Math.cos(th) * r); let on = false; for (let v = -2; v <= 2 && !on; v++) for (let u = -2; u <= 2 && !on; u++) on = (s.hor ? R(m + u, n + v) : R(n + v, m + u)) > 70; if (on) k++ } best = Math.max(best, k / 19) } return best < .85 })
    // The door leaf hides a little of its own opening: door and sliver are one opening.
    for (const s of segs) for (const d of s.ops.filter(o => o.kind === 'door')) for (const g of s.ops.filter(o => o.kind === 'gap')) if (g.b - g.a < cm(35) && Math.min(Math.abs(g.b - d.a), Math.abs(d.b - g.a)) < cm(14) && Math.max(g.b, d.b) - Math.min(g.a, d.a) < cm(125)) { d.a = Math.min(g.a, d.a); d.b = Math.max(g.b, d.b); s.ops = s.ops.filter(o => o !== g) }
  }
  const walls: Wall[] = [], openings: Opening[] = [], q = (n: number) => +(n * K).toFixed(1)
  for (const s of [...segs, ...jogs.filter(j => segs.some(o => touch(j, o)))]) {
    const P = (m: number): Pt => s.hor ? { x: q(m), y: q(s.c) } : { x: q(s.c), y: q(m) }, w: Wall = { id: uid(), a: P(s.a), b: P(s.b), t: Math.max(6, Math.round(s.t * K)), ...(s.fixed ? { fixed: true } : {}) }; if (dist(w.a, w.b) < 1) continue; walls.push(w)
    if (neo) s.ops = s.ops.flatMap(g => { let { a, b } = g; for (const v of s.win) if (ov({ a, b }, v) > 0) { if (v.a <= a) a = Math.max(a, v.b); else b = Math.min(b, v.a) } return b - a < cm(20) ? [] : [{ ...g, a, b }] })
    const add = (a: number, b: number, o: Partial<Opening>) => openings.push({ id: uid(), wall: w.id, kind: 'window', at: q((a + b) / 2 - s.a), w: Math.round((b - a) * K), h: 130, sill: 90, ...o })
    for (const g of s.ops) if (g.kind === 'window') add(g.a, g.b, { h: 60, sill: 150 }); else add(g.a, g.b, { kind: g.kind, h: 210, sill: 0, ...(g.flip ? { flip: true } : {}), ...(g.hinge ? { hinge: true } : {}) })
    for (const g of s.win) add(g.a, g.b, { panels: g.panels })
  }
  return { walls, openings, neat: neo }
}
