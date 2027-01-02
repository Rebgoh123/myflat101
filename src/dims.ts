/** Finds printed dimensions (a number over a line with end marks) and reads the numbers by comparing shapes, no AI. */
export type Ink = { w: number; h: number; d: Uint8Array } // darkness, 0 to 255
export type Dim = { hor: boolean; c: number; a: number; b: number; text: string; value: number; box: [number, number, number, number]; ok: boolean; dot?: number }
export type Comp = { x0: number; y0: number; x1: number; y1: number; n: number }
const GW = 14, GH = 20, DARK = 110
/** Quarter turn clockwise, so text that reads bottom to top becomes level. */
export const turn = (p: Ink): Ink => { const d = new Uint8Array(p.w * p.h), w = p.h; for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) d[x * w + (w - 1 - y)] = p.d[y * p.w + x]; return { w, h: p.w, d } }
export function comps(p: Ink, maxH: number): Comp[] {
  const seen = new Uint8Array(p.w * p.h), out: Comp[] = [], st: number[] = []
  for (let i = 0; i < p.d.length; i++) {
    if (seen[i] || p.d[i] < DARK) continue; const c = { x0: 1e9, y0: 1e9, x1: -1, y1: -1, n: 0 }; st.push(i); seen[i] = 1
    while (st.length) { const k = st.pop()!, x = k % p.w, y = (k / p.w) | 0; c.n++; if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const a = x + u, b = y + v; if (a < 0 || b < 0 || a >= p.w || b >= p.h) continue; const q = b * p.w + a; if (!seen[q] && p.d[q] >= DARK) { seen[q] = 1; st.push(q) } } }
    if (c.y1 - c.y0 < maxH && c.x1 - c.x0 < maxH * 1.3 && c.n > 3) out.push(c)
  }
  return out
}
/** Softens a small picture of a letter or word and evens it out, so two of them can be compared. */
export function even(g: Float32Array, W: number, H: number) {
  const o = new Float32Array(g.length); let m = 0
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let s = 0, t = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const a = i + u, b = j + v; if (a < 0 || b < 0 || a >= W || b >= H) continue; const q = u || v ? .5 : 1; s += g[b * W + a] * q; t += q } o[j * W + i] = s / t; m += s / t }
  m /= o.length; let e = 0; for (let k = 0; k < o.length; k++) { o[k] -= m; e += o[k] * o[k] } e = Math.sqrt(e) || 1; for (let k = 0; k < o.length; k++) o[k] /= e; return o
}
const grid = (p: Ink, c: Comp) => { const g = new Float32Array(GW * GH), n = new Float32Array(GW * GH), w = c.x1 - c.x0 + 1, h = c.y1 - c.y0 + 1; for (let j = 0; j < GH * 3; j++) for (let i = 0; i < GW * 3; i++) { const x = c.x0 + Math.min(w - 1, ((i + .5) / (GW * 3) * w) | 0), y = c.y0 + Math.min(h - 1, ((j + .5) / (GH * 3) * h) | 0), k = ((j / 3) | 0) * GW + ((i / 3) | 0); g[k] += p.d[y * p.w + x] / 255; n[k]++ }
  for (let k = 0; k < g.length; k++) g[k] /= n[k]; return even(g, GW, GH) }
/** A small sheet to draw letters on, also away from the page. */
export function sheet(w: number, h: number) { const c = typeof document === 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }); return c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D }
type Tpl = { ch: string; g: Float32Array; r: number }
let bank: Tpl[] | undefined
const templates = (): Tpl[] => bank ??= (() => {
  const out: Tpl[] = [], x = sheet(90, 110)
  for (const f of ['Arial', 'bold 60px Arial', '300 60px "Helvetica Neue"', '"Arial Narrow"', '"Courier New"', '"Times New Roman"', 'Verdana', '"Arial Rounded MT Bold"', 'Menlo']) for (const ch of '0123456789') {
    x.fillStyle = '#fff'; x.fillRect(0, 0, 90, 110); x.fillStyle = '#000'; x.font = /px/.test(f) ? f : '60px ' + f; x.fillText(ch, 20, 80); const d = x.getImageData(0, 0, 90, 110).data, p: Ink = { w: 90, h: 110, d: new Uint8Array(9900) }; for (let i = 0; i < 9900; i++) p.d[i] = 255 - d[i * 4]
    const b = comps(p, 100).sort((a, b) => b.n - a.n)[0]; if (b) out.push({ ch, g: grid(p, b), r: (b.x1 - b.x0 + 1) / (b.y1 - b.y0 + 1) })
  }
  return out
})()
export const readDigit = (p: Ink, c: Comp): [string, number] => { const r = (c.x1 - c.x0 + 1) / (c.y1 - c.y0 + 1); if (r < .3) return ['1', .8]; const g = grid(p, c); let best = '', s = -1; for (const t of templates()) { if (t.ch === '1' ? r > t.r * 1.5 : r > t.r * 1.7 || r < t.r * .45) continue; let k = 0; for (let i = 0; i < g.length; i++) k += g[i] * t.g[i]; if (k > s) { s = k; best = t.ch } } return [best, s] }
type Text = { text: string; score: number; x0: number; x1: number; y0: number; y1: number; parts: Comp[] }
function strings(p: Ink): Text[] {
  const all = comps(p, Math.max(p.w, p.h) * .035), big = all.filter(c => c.y1 - c.y0 >= 8 && c.y1 - c.y0 > (c.x1 - c.x0) * .75).sort((a, b) => a.x0 - b.x0), used = new Set<Comp>(), out: Text[] = []; if (big.length > 4000) return out // a photo or dense pattern, not lettering
  for (const c0 of big) {
    if (used.has(c0)) continue; const g = [c0], h = c0.y1 - c0.y0 + 1
    for (;;) { const l = g[g.length - 1], n = big.find(c => !used.has(c) && !g.includes(c) && c.x0 > l.x0 && c.x0 - l.x1 < h * .75 && c.x0 - l.x1 > -2 && Math.abs(c.y0 - c0.y0) < h * .16 && Math.abs(c.y1 - c0.y1) < h * .16); if (!n) break; g.push(n) }
    if (g.length < 2) continue; g.forEach(c => used.add(c)); let text = '', score = 1; const x1 = g[g.length - 1].x1
    g.forEach((c, i) => { const [ch, s] = readDigit(p, c); text += ch; score = Math.min(score, s); const n = g[i + 1]; if (n && all.some(q => q.y1 - q.y0 < h * .3 && q.x0 > c.x1 - 2 && q.x1 < n.x0 + 2 && q.y1 > c0.y1 - h * .2 && q.y0 > c0.y1 - h * .4 && g.length - i !== 4)) text += '.' })
    out.push({ text, score, x0: c0.x0, x1, y0: Math.min(...g.map(c => c.y0)), y1: Math.max(...g.map(c => c.y1)), parts: g })
  }
  return out
}
type Cand = { t: Text; c: number; a: number; b: number; len: number; v: number; mid: boolean }
/** Candidate line stretches centred under or over each number. */
function candidates(p: Ink, ts: Text[]): Cand[] {
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < p.w && y < p.h && p.d[y * p.w + x] >= DARK, out: Cand[] = []
  for (const t of ts) {
    if (t.score < .55 || !/^\d{1,3}\.\d{1,3}$|^\d{2,5}$/.test(t.text)) continue; const h = t.y1 - t.y0 + 1, cx = (t.x0 + t.x1) / 2, seen = new Set<string>()
    for (const [from, dir] of [[t.y1 + 1, 1], [t.y0 - 1, -1]] as const) for (let k = 0; k < h * 1.3; k++) {
      const y = Math.round(from + dir * k), m = Math.round(cx); if (!on(m, y)) continue; let a = m, b = m, g = 0
      for (let x = m; x < p.w && g < 3; x++) if (on(x, y) || on(x, y + dir)) { b = x; g = 0 } else g++; g = 0; for (let x = m; x >= 0 && g < 3; x--) if (on(x, y) || on(x, y + dir)) { a = x; g = 0 } else g++
      if (b - a < (t.x1 - t.x0) * .9 || b - a < h * 1.2) continue
      let y1 = y; while (on(m, y1 + dir) && Math.abs(y1 - y) < h) y1 += dir; const c = (y + y1) / 2, th = Math.abs(y1 - y) + 1; if (th > h * .4) break
      const ext = (x: number) => { let u = 0, v = 0; while (on(x, Math.round(c - th / 2 - 1 - u)) && u < h) u++; while (on(x, Math.round(c + th / 2 + 1 + v)) && v < h) v++; return u + v }
      const ticks: number[] = []; let s = -1; for (let x = a; x <= b + 1; x++) { const e = x <= b && ext(x) >= Math.max(4, h * .18); if (e && s < 0) s = x; if (!e && s >= 0) { if (x - s < h * 1.2) ticks.push((s + x - 1) / 2); s = -1 } }
      if (!ticks.length || ticks[0] > a + h * .6) ticks.unshift(a); if (ticks[ticks.length - 1] < b - h * .6) ticks.push(b)
      for (const l of ticks) for (const r of ticks) if (l < t.x0 + h * .3 && r > t.x1 - h * .3 ) { const key = l + ',' + r; if (!seen.has(key)) { seen.add(key); out.push({ t, c, a: l, b: r, len: r - l, v: parseFloat(t.text) * (t.text.includes('.') ? 1000 : 1), mid: Math.abs((l + r) / 2 - cx) < h * .7 }) } }
      break
    }
  }
  return out
}
/** Reads every printed length and settles on the scale that most of them agree with. */
export function readDims(ink: Ink): { cmPerPx: number | null; dims: Dim[]; read: number } {
  const T = turn(ink), hs = candidates(ink, strings(ink)), vs = candidates(T, strings(T)), every = [...hs.map(c => ({ c, hor: true })), ...vs.map(c => ({ c, hor: false }))], all = every.filter(o => o.c.mid)
  let best: typeof all = [], ratio = 0
  for (const s of all) { const r = s.c.v / s.c.len, near = all.filter(o => Math.abs(o.c.v / (r * o.c.len) - 1) < .02 + 1.5 / o.c.len), off = (o: (typeof all)[number]) => Math.abs(o.c.v / (r * o.c.len) - 1), by = new Map(near.sort((a, b) => off(b) - off(a)).map(o => [o.c.t, o])), g = [...by.values()], sum = (z: typeof all) => new Set(z.map(o => o.c.v)).size * 1000 + z.reduce((n, o) => n + o.c.len, 0) / 100; if (sum(g) > sum(best)) { best = g; ratio = r } }
  const texts = new Set(all.map(o => o.c.t)), distinct = new Set(best.map(o => o.c.v)).size
  if (distinct < 2) return { cmPerPx: null, dims: [], read: texts.size }
  const rs = best.map(o => ({ r: o.c.v / o.c.len, n: o.c.len })).sort((a, b) => a.r - b.r), half = rs.reduce((n, o) => n + o.n, 0) / 2; let acc = 0; ratio = rs.find(o => (acc += o.n) >= half)!.r
  // Numbers nudged off centre to avoid a label are accepted once the scale is known.
  best = best.map(o => all.filter(q => q.c.t === o.c.t).sort((a, b) => Math.abs(a.c.v / a.c.len / ratio - 1) - Math.abs(b.c.v / b.c.len / ratio - 1))[0])
  const got = new Set(best.map(o => o.c.t)); for (const o of every.slice().sort((a, b) => Math.abs(a.c.v / a.c.len / ratio - 1) - Math.abs(b.c.v / b.c.len / ratio - 1))) if (!got.has(o.c.t) && o.c.len * ratio > 0 && Math.abs(o.c.v / (ratio * o.c.len) - 1) < .015) { got.add(o.c.t); best.push(o) }
  // Millimetres are usual; plans in centimetres or metres show up as an implausibly small home.
  const span = Math.max(...best.map(o => o.c.v)), unit = span < 60 ? 100 : span < 1600 && !best.some(o => o.c.v >= 1600) ? 1 : .1
  const mk = ({ c, hor }: (typeof all)[number], ok: boolean): Dim => { const b: Dim['box'] = [c.t.x0, c.t.y0, c.t.x1, c.t.y1], f = (y: number) => ink.h - 1 - y; return hor ? { hor, c: c.c, a: c.a, b: c.b, text: c.t.text, value: c.v * unit, box: b, ok } : { hor, c: c.c, a: f(c.b), b: f(c.a), text: c.t.text, value: c.v * unit, box: [b[1], f(b[2]), b[3], f(b[0])], ok } }
  return { cmPerPx: ratio * unit, dims: best.map(o => mk(o, true)), read: texts.size }
}
/** Reads the lengths, and looks again with more contrast when a drawing is faint. What every look agrees on is put together. */
export function readLengths(ink: Ink): ReturnType<typeof readDims> & { /** The drawing is faint: its lines need darkening before walls are read. */ faint?: boolean } {
  const first = readDims(ink); if (first.dims.length >= 8) return first
  const looks = [first, ...[1.7, 2.5, 3.5].map(g => readDims({ ...ink, d: ink.d.map(v => Math.min(255, v * g)) }))], best = looks.reduce((a, b) => b.dims.length > a.dims.length ? b : a); if (!best.cmPerPx) return first
  const dims = [...best.dims], over = (a: Dim['box'], b: Dim['box']) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]
  for (const l of looks) if (l !== best && l.cmPerPx && Math.abs(l.cmPerPx / best.cmPerPx - 1) < .02) for (const q of l.dims) if (!dims.some(o => over(o.box, q.box))) dims.push(q)
  return { ...best, dims, faint: best !== first && best.dims.length > first.dims.length + 2 }
}
/** Places of short groups of letters or figures, lying and standing. */
export function labels(ink: Ink): { hor: boolean; box: Dim['box'] }[] {
  const T = turn(ink), f = (y: number) => ink.h - 1 - y, ok = (t: Text) => t.parts.length >= 3
  return [...strings(ink).filter(ok).map(t => ({ hor: true, box: [t.x0, t.y0, t.x1, t.y1] as Dim['box'] })), ...strings(T).filter(ok).map(t => ({ hor: false, box: [t.y0, f(t.x1), t.y1, f(t.x0)] as Dim['box'] }))]
}
/** Measurement lines that end in round dots, found by their shape alone, so a number that could not be read still counts. */
export function dotted(p: Ink, K: number): { dims: Dim[]; dots: { x: number; y: number; d: number }[] } {
  const { w, h } = p, cm = (n: number) => n / K, r = Math.max(2, Math.round(cm(6) / 2)), on = new Uint8Array(w * h), out: Dim[] = []
  // Round, solid and small: shave the sides off everything and keep what is left standing.
  for (let y = r; y < h - r; y++) for (let x = r; x < w - r; x++) if (p.d[y * w + x] > 128) { let ok = true; for (let k = -r; k <= r && ok; k++) ok = p.d[y * w + x + k] > 128 && p.d[(y + k) * w + x] > 128; if (ok) on[y * w + x] = 255 }
  const run = (x: number, y: number, dx: number, dy: number) => { let n = 0; while (n < cm(40) && x >= 0 && y >= 0 && x < w && y < h && p.d[y * w + x] > 128) { x += dx; y += dy; n++ } return n }
  const dots: { x: number; y: number; d: number }[] = []
  for (const c of comps({ w, h, d: on }, cm(40))) {
    // Two dots that touch, one on each face of a wall, are taken apart.
    const cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1, k = Math.min(cw, ch) / 2, at = cw > ch * 1.35 ? [[c.x0 + k, c.y0 + ch / 2], [c.x1 - k, c.y0 + ch / 2]] : ch > cw * 1.35 ? [[c.x0 + cw / 2, c.y0 + k], [c.x0 + cw / 2, c.y1 - k]] : [[c.x0 + cw / 2, c.y0 + ch / 2]]
    if (Math.min(cw, ch) > cm(17) || Math.max(cw, ch) > cm(30)) continue
    for (const [fx, fy] of at) { const x = Math.round(fx), y = Math.round(fy), diag = [run(x, y, 1, 1) + run(x, y, -1, -1) - 1, run(x, y, 1, -1) + run(x, y, -1, 1) - 1].map(n => n * 1.414); if (Math.min(...diag) > cm(5) && Math.max(...diag) < cm(24)) dots.push({ x, y, d: Math.min(...diag) }) }
  }
  for (const hor of [true, false]) {
    const m = (o: { x: number; y: number }) => hor ? o.x : o.y, n = (o: { x: number; y: number }) => hor ? o.y : o.x, D = (a: number, b: number) => p.d[hor ? b * w + a : a * w + b] ?? 0
    for (const s of dots) {
      const e = dots.filter(o => m(o) - m(s) > cm(15) && Math.abs(n(o) - n(s)) <= Math.max(2, cm(2))).sort((a, b) => m(a) - m(b))[0]; if (!e) continue
      const c = Math.round((n(s) + n(e)) / 2), from = m(s) + s.d, to = m(e) - e.d; let all = 0, ink = 0, lone = 0, fat = 0, wall = false
      for (let a = Math.round(from); a < to; a += 2) { all++; let k = 0; for (let z = -2; z <= 2; z++) k = Math.max(k, D(a, c + z)); if (k > 60) ink++; let f = 0; for (let z = -Math.round(cm(15)); z <= cm(15); z++) if (D(a, c + z) > 128) f++; fat = f > cm(9) ? fat + 2 : 0; if (fat > cm(7)) wall = true; let u = 0; for (const q of [-1, 1]) for (let z = Math.ceil(cm(5)); z < cm(16); z++) if (D(a, c + q * z) > 60) { u++; break } if (!u) lone++ }
      if (!wall && all && ink > .95 * all && lone > .2 * all) out.push({ hor, c, a: m(s), b: m(e), text: '', value: 0, box: [0, 0, 0, 0], ok: false, dot: (s.d + e.d) / 2 })
    }
    // A line whose other dot is swallowed by a black wall ends at that wall.
    for (const s of dots) for (const dir of [-1, 1]) {
      if (out.some(o => o.hor === hor && Math.abs(o.c - n(s)) < cm(3) && Math.abs((dir > 0 ? o.a : o.b) - m(s)) < cm(3))) continue
      const c = Math.round(n(s)); let a = Math.round(m(s) + dir * s.d), all = 0, lone = 0, miss = 0, fat = 0, end = false
      for (; a > 0 && a < (hor ? w : h) && miss < 3; a += dir) { let k = 0, u = 0; for (let z = -2; z <= 2; z++) k = Math.max(k, D(a, c + z)); miss = k > 60 ? 0 : miss + 1; for (let z = -Math.round(cm(15)); z <= cm(15); z++) if (D(a, c + z) > 128) u++; fat = u > cm(9) ? fat + 1 : 0; if (fat > cm(7)) { a -= dir * fat; end = true; break } all++; let q = false; for (const g of [-1, 1]) for (let z = Math.ceil(cm(5)); z < cm(16) && !q; z++) q = D(a, c + g * z) > 60; if (!q) lone++ }
      if (end && all > cm(60) && lone > .2 * all) out.push({ hor, c, a: dir > 0 ? m(s) : a, b: dir > 0 ? a : m(s), text: '', value: 0, box: [0, 0, 0, 0], ok: false, dot: s.d })
    }
  }
  return { dims: out, dots }
}
