/**
 * What you see out of the window: neighbouring blocks of flats, trees and a hazy skyline, seen from about the tenth floor.
 * Drawn in code into a copy of the sky picture and kept a little soft, the way a camera set to the room shows it. The light on the home does not change.
 * Runs in the background, so nothing on the page waits for it.
 */

const F = new Float32Array(1), U = new Uint32Array(F.buffer), to = (v: number) => { F[0] = v; const b = U[0], e = ((b >>> 23) & 255) - 112; return e <= 0 ? 0 : e >= 31 ? 31743 : (e << 10) | ((b >>> 13) & 1023) }
export const W = 3072, H = 1536
function draw(src: { data: Float32Array; width: number; height: number }) {
  let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, c = new OffscreenCanvas(W, H), x = c.getContext('2d', { willReadFrequently: true })!
  // Degrees to picture points: all the way round is the full width, straight up is the top.
  const X = (a: number) => a / 360 * W, Y = (e: number) => (90 - e) / 180 * H, box = (a: number, e: number, w: number, h: number, col: string) => { for (const o of [0, -W]) { x.fillStyle = col; x.fillRect(X(a) + o, Y(e), w / 360 * W + .5, h / 180 * H + .5) } }
  const mix = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join()})`, HAZE = [186, 196, 204]
  // Ground, then far blocks, then nearer ones, each layer less hazy.
  const g = x.createLinearGradient(0, Y(1.5), 0, Y(-90)); g.addColorStop(0, 'rgba(200,212,220,0)'); g.addColorStop(.012, 'rgb(188,201,205)'); g.addColorStop(.08, 'rgb(120,132,114)'); g.addColorStop(.3, 'rgb(86,98,78)'); g.addColorStop(1, 'rgb(76,86,70)'); x.fillStyle = g; x.fillRect(0, Y(1.5), W, H)
  const WALL = [[186, 181, 172], [176, 171, 163], [190, 187, 182], [170, 163, 154]], TRIM = [[158, 138, 126], [138, 146, 150], [154, 148, 138], [164, 150, 132]]
  for (const [far, n, haze] of [[420, 34, .82], [260, 21, .62], [150, 12, .34]]) for (let i = 0; i < n; i++) {
    const a = (i + .15 + rnd() * .5) / n * 360, floors = Math.round(10 + rnd() * (far > 300 ? 34 : far > 200 ? 16 : 5)), wide = 40 + rnd() * 60, deg = 180 / Math.PI, aw = wide / far * deg, el = (m: number) => Math.atan(m / far) * deg, eye = 29, top = el(floors * 2.8 - eye + 3), k = Math.floor(rnd() * 4), wall = WALL[k], trim = TRIM[Math.floor(rnd() * 4)]
    box(a, top, aw, top - el(-eye), mix(wall, HAZE, haze)); box(a + aw * .985, top, aw * .1, top - el(-eye), mix(wall.map(v => v * .74), HAZE, haze)); box(a + aw * .3, top + 1.2 * 82 / far * 1.4, aw * .22, 2, mix(wall.map(v => v * .9), HAZE, haze))
    const bays = Math.max(4, Math.round(wide / 3.6)), bw = aw / bays
    for (let f = 1; f < floors; f++) { const e0 = el(f * 2.8 - eye + 2.35), h = e0 - el(f * 2.8 - eye + .9)
      box(a, el(f * 2.8 - eye + .3), aw, (h * .22), mix(wall.map(v => v * .84), HAZE, haze))
      for (let b = 0; b < bays; b++) { const lift = b % 6 === 3, t = rnd(); box(a + bw * (b + .16), e0, bw * (lift ? .8 : .58), h * (.8 + .2 * rnd()), mix(lift ? trim : t < .2 ? [176, 172, 162] : t < .45 ? [128, 134, 137] : [96, 104, 110], HAZE, haze)) } }
    for (let b = 0; b <= bays; b += 6) box(a + bw * b, top, bw * .14, top - el(-eye), mix(trim, HAZE, haze))
  }
  // Tree tops at the foot of the blocks.
  for (const [far, n, haze, size] of [[260, 620, .5, 6], [150, 620, .26, 6], [80, 560, .06, 5]] as const) for (let i = 0; i < n; i++) { const deg = 180 / Math.PI, a = rnd() * 360, e = Math.atan((-29 + 5 + rnd() * 6) / far) * deg, q = (size * (.55 + rnd() * .7)) / far * deg, v = .75 + rnd() * .5
    for (let j = 0; j < 9; j++) { x.fillStyle = mix([62 * v + j * 4, 78 * v + j * 4, 50 * v + j * 3], HAZE, haze); x.beginPath(); x.ellipse(X(a + (rnd() - .5) * q * 1.5), Y(e + (j / 9 - .5) * q), X(q * .42), X(q * .34), 0, 0, 7); x.fill() } }
  const soft = new OffscreenCanvas(W, H), y = soft.getContext('2d', { willReadFrequently: true })!; y.filter = 'blur(2.2px)'; y.drawImage(c, 0, 0)
  const y0 = Math.floor(Y(24)), P = y.getImageData(0, y0, W, H - y0).data, out = new Uint16Array(W * H * 4), one = to(1), lin = new Float32Array(256).map((_, i) => Math.pow(i / 255, 2.2) * 1.05), sw = src.width, sh = src.height
  // Row 0 of the sky picture is the top.
  const px = (i: number, j: number, k: number) => src.data[(Math.min(sh - 1, Math.max(0, j)) * sw + ((i % sw) + sw) % sw) * 4 + k]
  for (let j = 0; j < H; j++) for (let i = 0, o = j * W * 4; i < W; i++, o += 4) {
    const p = j < y0 ? 0 : ((j - y0) * W + i) * 4, a = j < y0 ? 0 : P[p + 3] / 255
    if (a > .996) { out[o] = to(lin[P[p]]); out[o + 1] = to(lin[P[p + 1]]); out[o + 2] = to(lin[P[p + 2]]) }
    else { const u = i / W * sw - .5, v = Math.min(.505, j / H) * sh - .5, iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv; for (let k = 0; k < 3; k++) { const S = (px(iu, iv, k) * (1 - fu) + px(iu + 1, iv, k) * fu) * (1 - fv) + (px(iu, iv + 1, k) * (1 - fu) + px(iu + 1, iv + 1, k) * fu) * fv; out[o + k] = to(Math.min(60000, a ? S * (1 - a) + lin[P[p + k]] * a : S)) } }
    out[o + 3] = one
  }
  return out
}
/** Half as wide and high, for phones. It is already soft, so every second point is enough. */
const half = (o: Uint16Array) => { const a = new Uint32Array(o.buffer), w = W / 2, b = new Uint32Array(w * H); for (let j = 0, i = 0; j < H; j += 2) for (let x = 0; x < W; x += 2, i += 2) { const k = (j * W + x) * 2; b[i] = a[k]; b[i + 1] = a[k + 1] } return new Uint16Array(b.buffer) }
onmessage = e => { const d = draw(e.data), o = e.data.small ? half(d) : d; (postMessage as (m: unknown, t: Transferable[]) => void)(o, [o.buffer]) }
