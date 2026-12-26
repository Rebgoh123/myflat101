// Draws printed stone. It takes about half a second, so it is done away from the page (stone.worker.ts).
/** Printed stone porcelain: every tile is a different piece of the same stone. Matt, with thin joints. `t` is one tile and `s` one repeat, in metres. */
export const STONE: Record<string, { t?: [number, number]; s: [number, number]; rough: number }> = { layered: { t: [.6, .3], s: [2.4, 1.2], rough: .5 }, grit: { t: [.6, .3], s: [2.4, 1.2], rough: .78 }, veintile: { t: [.6, .6], s: [2.4, 1.2], rough: .42 }, veinslab: { s: [3.2, 1.6], rough: .55 } }
export const SW = 2048, SH = 1024
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
/** Fills `x` with the stone in this colour, and `y` with its surface. */
export function drawStone(id: string, rgb: number[], x: Ctx, y: Ctx) {
  const { t, s } = STONE[id], W = SW, H = SH, px = W / s[0]; let seed = 11
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, P = Float32Array.from({ length: 65536 }, rnd), mod = (a: number, n: number) => ((a % n) + n) % n
  // Smooth noise that repeats every nx by ny cells, so the picture has no seam.
  const noise = (u: number, v: number, nx: number, ny: number, k: number) => { const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), at = (p: number, r: number) => P[(mod(p, nx) + mod(r, ny) * 211 + k * 7919) & 65535]; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b }
  const cloud = (u: number, v: number, n: number, k: number, o = 5) => { let r = 0, a = .5, m = n; for (let i = 0; i < o; i++) { r += a * noise(u * m * 2, v * m, m * 2, m, k + i); a *= .5; m *= 2 } return r * (32 / 31) }
  const base = rgb, D = x.createImageData(W, H), N = y.createImageData(W, H), h = new Float32Array(W * H), tw = t ? t[0] * px : W, th = t ? t[1] * px : H, moves = Array.from({ length: 64 }, () => [rnd(), rnd(), rnd() - .5])
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const e = t ? Math.floor(i / tw) + Math.floor(j / th) * 8 : 0, mv = t ? moves[e % 64] : [0, 0, 0], u = mod(i / W + mv[0], 1), v = mod(j / H + mv[1], 1), fine = P[(i * 31 + j * 1777) & 65535] - .5; let l = 0
    // Layered stone: long slanted streaks, a few of them opening into a pale or dark edge.
    if (id === 'layered') { const w = (cloud(u, v, 3, 1) - .5) * .16, a = v + u + w, st = (n: number, k: number, m: number) => noise(u * m, a * n, m, n, k) - .5, hold = Math.max(0, cloud(u, v, 4, 21, 3) - .42) * 3.2, e = st(26, 14, 3), edge = Math.max(0, 1 - Math.abs(e) * 9); l = (cloud(u, v, 3, 8) - .5) * .09 + st(9, 3, 2) * .07 + st(22, 6, 4) * .055 + st(64, 9, 6) * .04 + edge * hold * (st(5, 17, 4) > 0 ? .1 : -.13) + fine * .035 }
    else if (id === 'grit') { const b = cloud(u, v, 4, 2) - .5, st = cloud(mod(u, 1), mod(v * 6, 1), 4, 5) - .5, sp = noise(u * 512, v * 256, 512, 256, 4); l = b * .24 + st * .14 + fine * .11 + (sp > .82 ? -.24 * (sp - .82) / .18 : 0) + (sp < .1 ? .08 : 0) }
    else { const b = cloud(u, v, 4, 6) - .5; l = b * (id === 'veintile' ? .34 : .14) + (cloud(u, v, 32, 8, 3) - .5) * .11 + fine * .035 }
    h[j * W + i] = l; const m = 1 + l * (id === 'veintile' ? 1.3 : 1.15) + mv[2] * .045, o = (j * W + i) * 4; for (let k = 0; k < 3; k++) D.data[o + k] = base[k] * m; D.data[o + 3] = 255
  }
  x.putImageData(D, 0, 0)
  if (id === 'veintile' || id === 'veinslab') { const slab = id === 'veinslab', n = slab ? 13 : 40; x.lineCap = 'round'; for (let i = 0; i < n; i++) { let a = (slab ? .62 : [.75, 1.35, 2.3, .3][i % 4]) + (rnd() - .5) * .3, X = rnd() * W, Y = rnd() * H, g = 40 + rnd() * (slab ? 90 : 60), al = (slab ? .62 : .6) * (.35 + rnd() * .65), w = slab ? 1.7 : 1.5; const pts: number[][] = [[X, Y]]; while (g-- > 0) { a += (rnd() - .5) * (slab ? .12 : .5); X += Math.cos(a) * 11; Y += Math.sin(a) * 11; pts.push([X, Y]) }
    for (const [dx, dy] of [[0, 0], [-W, 0], [0, -H], [-W, -H], [W, 0]]) for (let k = 1; k < pts.length; k++) { const f = Math.sin((k / pts.length) * Math.PI); x.strokeStyle = `rgba(226,220,212,${(al * f * (.55 + P[(k * 7 + i * 131) & 65535] * .6)).toFixed(3)})`; x.lineWidth = w * (.6 + P[(k + i * 77) & 65535] * 1.3); x.beginPath(); x.moveTo(pts[k - 1][0] + dx, pts[k - 1][1] + dy); x.lineTo(pts[k][0] + dx, pts[k][1] + dy); x.stroke() } } }
  if (t) { const dk = base.reduce((a, b) => a + b) < 330; x.fillStyle = dk ? 'rgba(20,18,17,.85)' : `rgba(${base.map(v => Math.round(v * .72)).join()},.9)`; for (let i = 0; i < W - 1; i += tw) x.fillRect(i, 0, 2, H); for (let j = 0; j < H - 1; j += th) x.fillRect(0, j, W, 2) }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = (j * W + i) * 4, gx = h[j * W + ((i + 1) % W)] - h[j * W + i], gy = h[((j + 1) % H) * W + i] - h[j * W + i], e = t && (i % tw < 2.2 || j % th < 2.2); N.data[o] = 128 - gx * 300 + (t && i % tw < 1.2 ? 60 : 0); N.data[o + 1] = 128 + gy * 300; N.data[o + 2] = e ? 215 : 252; N.data[o + 3] = 255 } y.putImageData(N, 0, 0)
}
