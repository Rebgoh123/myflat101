import * as THREE from 'three'
import data from './cloth.json'
import { few } from './files'
/** Cloth shapes: bedding, pillows and hanging clothes. */
const cache = few<THREE.BufferGeometry>(160, g => g.dispose())
type Shape = { nx: number; nz: number; w: number; l: number; d: string }
const DATA = data as Record<string, Shape>
const raw = (k: string) => { const b = atob(DATA[k].d), u = new Uint8Array(b.length); for (let i = 0; i < u.length; i++) u[i] = b.charCodeAt(i); return new Int16Array(u.buffer) }
const finish = (k: string, pos: number[], uv: number[], ix: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); cache.set(k, g); return g }
/**
 * Bedding that was dropped on a bed in a cloth simulation (tools/cloth.mjs). Origin is the middle of the mattress top, foot at +z.
 * The part on top stretches to the bed; the part hanging down keeps its size. `rim` rolls the edge under, so a duvet looks filled.
 */
export function bedding(part: 'Duvet' | 'Fold' | 'Throw', w: number, l: number, rim: number) {
  const k = ['bed', part, w, l].join(); let g = cache.get(k); if (g) return g
  const one = w < 1.2, W0 = one ? .94 : 1.54, D = DATA[(one ? 's' : 'q') + part], q = raw((one ? 's' : 'q') + part), { nx, nz } = D, pos: number[] = [], uv: number[] = [], ix: number[] = [], id = (i: number, j: number) => j * (nx + 1) + i
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const a = id(i, j) * 3, x = q[a] / 20000, m = Math.min(Math.abs(x), W0 / 2); pos.push(Math.sign(x) * (m * w / W0 + Math.abs(x) - m), q[a + 1] / 20000, (q[a + 2] / 20000) * l / 1.98); uv.push((j / nz) * D.l, (i / nx) * D.w) }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = id(i, j), b = a + nx + 1; ix.push(a, b, a + 1, a + 1, b, b + 1) }
  if (rim) {
    const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); t.setIndex(ix); t.computeVertexNormals(); const N = t.attributes.normal
    const loop: [number, number][] = []; for (let i = 0; i < nx; i++) loop.push([i, 0]); for (let j = 0; j < nz; j++) loop.push([nx, j]); for (let i = nx; i > 0; i--) loop.push([i, nz]); for (let j = nz; j > 0; j--) loop.push([0, j])
    const n = loop.length, R = 5; let prev = loop.map(([i, j]) => id(i, j))
    for (let r = 1; r <= R; r++) { const a = (r / R) * Math.PI, now: number[] = []; for (const [i, j] of loop) { const c = id(i, j), e = id(Math.min(nx - 2, Math.max(2, i)), Math.min(nz - 2, Math.max(2, j))), ox = pos[c * 3] - pos[e * 3], oy = pos[c * 3 + 1] - pos[e * 3 + 1], oz = pos[c * 3 + 2] - pos[e * 3 + 2], L = Math.hypot(ox, oy, oz) || 1, h = rim / 2, s = Math.sin(a) * h, d = (1 - Math.cos(a)) * h, m = pos.length / 3
        pos.push(pos[c * 3] + (ox / L) * s - N.getX(c) * d, pos[c * 3 + 1] + (oy / L) * s - N.getY(c) * d, pos[c * 3 + 2] + (oz / L) * s - N.getZ(c) * d); uv.push(uv[c * 2] + a * h * .6, uv[c * 2 + 1]); now.push(m) }
      for (let i = 0; i < n; i++) { const b = (i + 1) % n; ix.push(prev[i], prev[b], now[i], prev[b], now[b], now[i]) } prev = now }
  }
  return finish(k, pos, uv, ix)
}
/** Twisted tassels along the foot edge of the throw. */
export function fringe(w: number, l: number) {
  const k = ['fringe', w, l].join(), hit = cache.get(k); if (hit) return hit
  const p = bedding('Throw', w, l, 0).attributes.position, D = DATA[(w < 1.2 ? 's' : 'q') + 'Throw'], pos: number[] = [], uv: number[] = [], ix: number[] = [], at = (u: number, j: number) => { const i = Math.min(D.nx - 1, Math.floor(u)), f = u - i, a = j * (D.nx + 1) + i; return new THREE.Vector3().fromBufferAttribute(p, a).lerp(new THREE.Vector3().fromBufferAttribute(p, a + 1), f) }
  for (const [j, inn] of [[D.nz, D.nz - 2], [0, 2]]) for (let s = 0; s < D.nx * 1.15; s++) {
    const u = Math.min(D.nx - .01, s / 1.15), a = at(u, j), dir = a.clone().sub(at(u, inn)).normalize().multiplyScalar(.7), side = new THREE.Vector3(Math.sin(s * 2.7) * .3, -.1, Math.cos(s * 1.9) * .25); dir.add(side).normalize()
    const len = .075 + .02 * Math.sin(s * 5.1), o = pos.length / 3, M = 7, N = 5
    for (let m = 0; m <= M; m++) { const v = m / M, c = a.clone().addScaledVector(dir, len * v); c.y += .008 - .035 * v * v; const r = .0042 * (1 + .25 * Math.sin(v * 26 + s)) * (m === M ? .5 : 1); for (let n = 0; n <= N; n++) { const q = (n / N) * Math.PI * 2; pos.push(c.x + Math.cos(q) * r, c.y + Math.sin(q) * r, c.z + Math.cos(q + 1) * r); uv.push(n * .004, v * len) } }
    for (let m = 0; m < M; m++) for (let n = 0; n < N; n++) { const q = o + m * (N + 1) + n, r = q + N + 1; ix.push(q, r, q + 1, q + 1, r, r + 1) }
  } return finish(k, pos, uv, ix)
}
/** Sewn and filled pillow, standing in the xy plane. */
export function plump(w: number, h: number, t: number) {
  const k = ['pl', w.toFixed(3), h.toFixed(3), t].join(); const hit = cache.get(k); if (hit) return hit
  const key = w / h > 1.25 ? 'pillow' : 'cushion', { nx, nz } = DATA[key], q = raw(key), n = (nx + 1) * (nz + 1), m = [0, 0, 0]; for (let i = 0; i < q.length; i++) m[i % 3] = Math.max(m[i % 3], Math.abs(q[i])); const S = [w / 2 / m[0], h / 2 / m[1], t / 2 / m[2]], pos: number[] = [], uv: number[] = [], ix: number[] = []
  for (let i = 0; i < q.length; i++) pos.push(q[i] * S[i % 3]); for (let i = 0; i < 2 * n; i++) uv.push(((i % n) % (nx + 1)) / nx * w, Math.floor((i % n) / (nx + 1)) / nz * h)
  for (const s of [0, 1]) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = s * n + j * (nx + 1) + i, b = a + nx + 1; s ? ix.push(a, b, a + 1, a + 1, b, b + 1) : ix.push(a, a + 1, b, a + 1, b + 1, b) }
  return finish(k, pos, uv, ix)
}
/** A garment on a hanger, seen edge-on. Origin is the hook; it hangs down. */
export function garment(len: number, sleeve: boolean, seed: number) {
  const k = ['g', len, sleeve, seed].join(); let g = cache.get(k); if (g) return g
  const N = 40, M = 44, pos: number[] = [], uv: number[] = [], ix: number[] = []
  for (let j = 0; j <= M; j++) { const v = j / M, y = -.13 - v * len, sh = Math.min(1, v / .13), half = (.07 + .145 * Math.sqrt(sh)) * (1 + .1 * v), th = .022 + .02 * Math.sin(Math.min(1, v * 1.4) * Math.PI / 2) + .008 * v
    for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), f = 1 + v * .55 * Math.sin(a * 7 + seed + v * 2) + v * .25 * Math.sin(a * 13 + seed * 2); pos.push(s * th * f + .006 * v * Math.sin(v * 9 + seed), y, c * half * (1 + .03 * v * Math.sin(a * 9 + seed))); uv.push((i / N) * .9, v * len) } }
  const tube = (z0: number) => { const o = pos.length / 3, n = 14, m = 26; for (let j = 0; j <= m; j++) { const v = j / m, y = -.17 - v * len * .82, z = z0 * (.205 + .035 * Math.sin(v * 1.6)), r = .036 - .012 * v + .003 * Math.sin(v * 40 + seed); for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; pos.push(.012 * Math.sin(v * 3 + seed) + Math.sin(a) * r * .8, y, z + Math.cos(a) * r); uv.push((i / n) * .25, v * len) } } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = o + j * (n + 1) + i, b = a + n + 1; ix.push(a, b, a + 1, a + 1, b, b + 1) } }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; ix.push(a, b, a + 1, a + 1, b, b + 1) }
  if (sleeve) { tube(1); tube(-1) }
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); cache.set(k, g); return g
}
/** One carved fan blade along +x, twisted and tapered like laminated wood. */
export function blade(len: number) {
  const k = 'b' + len; let g = cache.get(k); if (g) return g
  const N = 40, M = 12, pos: number[] = [], uv: number[] = [], ix: number[] = []
  for (const f of [1, -1]) for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const u = i / N, v = (j / M) * 2 - 1, w = .042 + .05 * Math.sin(Math.min(1, u * 2.1) * Math.PI / 2) * (1 - .45 * u) - .02 * u, tip = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, u - .9) / .1, 2))), hw = w * tip, tw = -.34 + .2 * u, z = v * hw + .035 * Math.sin(u * Math.PI), th = .009 * (1 - v * v) * (1 - .5 * u) * (tip * .7 + .3); pos.push(u * len, f * th - Math.sin(tw) * v * hw * .9 + .03 * u * u, z); uv.push(z, u * len) }
  const o = (N + 1) * (M + 1); for (const f of [0, 1]) for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = f * o + i * (M + 1) + j, b = a + M + 1; f ? ix.push(a, b, a + 1, a + 1, b, b + 1) : ix.push(a, a + 1, b, a + 1, b + 1, b) }
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); cache.set(k, g); return g
}
/** Fluted vase, `h` tall, its widest part a third of the way up. */
export function fluted(r: number, h: number, ribs = 28) {
  const k = ['flute', r, h, ribs].join(), hit = cache.get(k); if (hit) return hit; const N = ribs * 6, M = 36, pos: number[] = [], uv: number[] = [], ix: number[] = []
  const prof = (v: number) => v < .02 ? .55 : .55 + .45 * Math.sin(Math.min(1, v / .42) * Math.PI / 2) - (v > .42 ? .62 * Math.pow((v - .42) / .58, 1.7) : 0)
  for (let j = 0; j <= M + 6; j++) { const inn = j > M, v = inn ? 1 - (j - M) * .05 : j / M, R = r * prof(v) - (inn ? .004 : 0); for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, q = R * (1 + (inn || v > .93 ? 0 : .035) * Math.pow(Math.abs(Math.sin(a * ribs / 2)), .7)); pos.push(Math.cos(a) * q, v * h, Math.sin(a) * q); uv.push(i / N, v) } }
  for (let j = 0; j < M + 6; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; ix.push(a, b, a + 1, a + 1, b, b + 1) }
  return finish(k, pos, uv, ix)
}
/** Dried pampas: arching stems with hundreds of fine drooping hairs. Origin is the mouth of the vase. */
export function pampas(h: number, spread: number) {
  const k = ['pampas', h, spread].join(), hit = cache.get(k); if (hit) return hit; let sd = 5; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, pos: number[] = [], uv: number[] = [], ix: number[] = []
  const strip = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, w: number) => { const s = new THREE.Vector3(rnd() - .5, rnd() - .5, rnd() - .5).cross(b.clone().sub(a)).normalize().multiplyScalar(w), o = pos.length / 3; for (const [p, f] of [[a, 1], [b, .8], [c, .15]] as const) { pos.push(p.x - s.x * f, p.y - s.y * f, p.z - s.z * f, p.x + s.x * f, p.y + s.y * f, p.z + s.z * f); uv.push(0, 0, .01, 0) } for (const q of [0, 2]) ix.push(o + q, o + q + 1, o + q + 2, o + q + 1, o + q + 3, o + q + 2) }
  for (let p = 0; p < 9; p++) {
    const a = p * 2.4 + rnd() * .5, out = spread * (.35 + .65 * ((p * 5) % 9) / 9), H = h * (.72 + .28 * rnd()), at = (v: number) => new THREE.Vector3(Math.cos(a) * out * v * v, H * (v - .16 * v * v * v) - .08 * (1 - v), Math.sin(a) * out * v * v)
    for (let i = 0; i < 8; i++) strip(at(i / 8), at((i + .5) / 8), at((i + 1) / 8 + .02), .0013)
    for (let i = 0; i < 230; i++) { const v = .42 + .58 * Math.pow(rnd(), .85), o = at(v), t = at(Math.min(1.02, v + .03)).sub(at(v - .03)).normalize(), q = rnd() * 6.283, sd2 = new THREE.Vector3(Math.cos(q), .1, Math.sin(q)), L = (.032 + .03 * rnd()) * (1.15 - Math.abs(v - .68) * 1.5), d = t.multiplyScalar(.85).addScaledVector(sd2, .55).normalize(), m = o.clone().addScaledVector(d, L * .6), e = o.clone().addScaledVector(d, L); e.y -= L * .28; strip(o, m, e, .0011) }
  } return finish(k, pos, uv, ix)
}

/** Cut olive branches: a few bending stems with narrow leaves set along them in pairs. Origin is the mouth of the jar. */
export function branches(h: number, spread: number) {
  const k = ['branches', h, spread].join(), W = cache.get(k + 'w'), F = cache.get(k + 'l'); if (W && F) return { wood: W, leaf: F }
  let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, V = THREE.Vector3, wp: number[] = [], wu: number[] = [], wi: number[] = [], lp: number[] = [], lu: number[] = [], li: number[] = []
  const stem = (P: THREE.Vector3[], r: number) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 14, r, 5), o = wp.length / 3, p = g.attributes.position; for (let i = 0; i < p.count; i++) { wp.push(p.getX(i), p.getY(i), p.getZ(i)); wu.push(0, 0) } for (const i of g.index!.array) wi.push(o + i) }
  const leaf = (at: THREE.Vector3, d: THREE.Vector3, L: number) => { const s = new V(rnd() - .5, rnd() * .4, rnd() - .5).cross(d).normalize().multiplyScalar(L * .15), up = d.clone().cross(s).normalize().multiplyScalar(L * .05), o = lp.length / 3; for (const [t, w, c] of [[0, 0, 0], [.3, .85, 1], [.62, .8, 1], [1, 0, -1]] as const) for (const e of w ? [-1, 1] : [0]) { const q = at.clone().addScaledVector(d, L * t).addScaledVector(s, e * w).addScaledVector(up, c); lp.push(q.x, q.y, q.z); lu.push(e * .01, t * .05) } li.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o + 3, o + 5, o + 4) }
  for (let p = 0; p < 7; p++) {
    const a = p * 2.4 + rnd() * .6, out = spread * (.35 + .65 * ((p * 4) % 7) / 6), H = h * (.68 + .32 * rnd()), P = Array.from({ length: 6 }, (_, i) => { const v = i / 5; return new V(Math.cos(a + v * .5) * out * v ** 1.5 + (rnd() - .5) * .03 * v, H * (v - .12 * v ** 3) - .05 * (1 - v), Math.sin(a + v * .5) * out * v ** 1.5 + (rnd() - .5) * .03 * v) }), C = new THREE.CatmullRomCurve3(P); stem(P, .0042)
    const dress = (c: THREE.Curve<THREE.Vector3>, n: number, from: number) => { for (let i = 0; i < n; i++) { const v = from + (1 - from) * i / (n - 1), at = c.getPoint(v), t = c.getTangent(v), q = i * 1.9 + rnd(), side = new V(Math.cos(q), .15, Math.sin(q)); for (const e of [1, -1]) leaf(at, t.clone().multiplyScalar(.75).addScaledVector(side, e).normalize(), .05 + .025 * rnd()) } }
    dress(C, 16, .35); for (let j = 0; j < 4; j++) { const v = .4 + j * .14, at = C.getPoint(v), q = a + (j % 2 ? 1.3 : -1.3) + rnd() * .5, l = h * (.24 - .035 * j), T = [at, at.clone().add(new V(Math.cos(q) * l * .5, l * .42, Math.sin(q) * l * .5)), at.clone().add(new V(Math.cos(q) * l * .9, l * .62, Math.sin(q) * l * .9))]; for (const t of T) { const R = Math.hypot(t.x, t.z); if (R > spread) { t.x *= spread / R; t.z *= spread / R } } stem(T, .0022); dress(new THREE.CatmullRomCurve3(T), 9, .2) }
  } return { wood: finish(k + 'w', wp, wu, wi), leaf: finish(k + 'l', lp, lu, li) }
}
/** A blanket laid over a seat and down its front, `d` deep and hanging `h`. The top is at `h`. */
export function draped(w: number, d: number, h: number) {
  const k = ['draped', w, d, h].join(), hit = cache.get(k); if (hit) return hit; const N = 36, M = 60, r = .05, top = d - r, bend = r * Math.PI / 2, all = top + bend + h - r, pos: number[] = [], uv: number[] = [], ix: number[] = []
  for (let j = 0; j <= M; j++) { const s = all * j / M, hang = Math.max(0, (s - top) / (all - top)), b = Math.min(1, Math.max(0, (s - top) / bend)) * Math.PI / 2, y = h - r + Math.cos(b) * r - Math.max(0, s - top - bend), z = -d / 2 + Math.min(s, top) + Math.sin(b) * r; for (let i = 0; i <= N; i++) { const u = i / N, x = (u - .5) * w, f = Math.sin(u * 15 + s * 3) * .006 * (.35 + hang * 1.3) + Math.sin(u * 7 - s * 5) * .004, lift = .008 + Math.abs(f); pos.push(x + Math.sin(s * 8 + u) * .006, y + Math.cos(b) * lift, z + Math.sin(b) * lift); uv.push(x, s) } }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; ix.push(a, b, a + 1, a + 1, b, b + 1) }
  return finish(k, pos, uv, ix)
}
