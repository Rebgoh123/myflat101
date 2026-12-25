// Drops cloth on a bed and inflates pillows, once, and saves the settled shapes. Run: node tools/cloth.mjs
import { writeFileSync } from 'node:fs'
let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647) - .5
const hash = (P, n, c) => { const m = new Map(); for (let i = 0; i < n; i++) { const k = `${Math.floor(P[i * 3] / c)},${Math.floor(P[i * 3 + 1] / c)},${Math.floor(P[i * 3 + 2] / c)}`; (m.get(k) ?? m.set(k, []).get(k)).push(i) } return m }
const normals = (P, nx, nz) => { const N = new Float32Array(P.length), at = (i, j) => (Math.max(0, Math.min(nz, j)) * (nx + 1) + Math.max(0, Math.min(nx, i))) * 3; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1), ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[c], vy = P[d + 1] - P[c + 1], vz = P[d + 2] - P[c + 2]; let x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux; const l = Math.hypot(x, y, z) || 1, k = at(i, j); N[k] = x / l; N[k + 1] = y / l; N[k + 2] = z / l } return N }
/** Sheet of w × l (rest size) starting over `at`, falling on a box and on earlier sheets. */
function sheet({ w, l, step, init, box, on = [], steps, bend, loft, self, pull, hold = 0 }) {
  const nx = Math.round(w / step), nz = Math.round(l / step), n = (nx + 1) * (nz + 1), P = new Float32Array(n * 3), O = new Float32Array(n * 3), id = (i, j) => j * (nx + 1) + i
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) P.set(init(i / nx, j / nz), id(i, j) * 3); O.set(P); const I = P.slice()
  const C = []; const con = (a, b, r, k) => C.push([a, b, r, k]); const dx = w / nx, dz = l / nz, dg = Math.hypot(dx, dz)
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { if (i < nx) con(id(i, j), id(i + 1, j), dx, 1); if (j < nz) con(id(i, j), id(i, j + 1), dz, 1); if (i < nx && j < nz) { con(id(i, j), id(i + 1, j + 1), dg, .35); con(id(i + 1, j), id(i, j + 1), dg, .35) } if (i < nx - 1) con(id(i, j), id(i + 2, j), 2 * dx, bend); if (j < nz - 1) con(id(i, j), id(i, j + 2), 2 * dz, bend) }
  const A = Int32Array.from(C.flatMap(c => [c[0] * 3, c[1] * 3])), R = Float32Array.from(C.map(c => c[2])), K = Float32Array.from(C.map(c => c[3])), order = [...C.keys()].sort(() => rnd()), bases = on.map(o => ({ ...o, N: normals(o.P, o.nx, o.nz), h: hash(o.P, o.P.length / 3, .05) }))
  const LO = new Float32Array(n); for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const e = Math.min(i * dx, (nx - i) * dx, j * dz, (nz - j) * dz); LO[id(i, j)] = loft * (.25 + .75 * Math.min(1, e / .14)) * (.8 + (loft > .04 ? .75 : .35) * Math.sin(i * dx * 9.1 + 1.9 * Math.sin(j * dz * 6.3)) * Math.sin(j * dz * 7.3 + 1 + 1.4 * Math.sin(i * dx * 5))) }
  for (let s = 0; s < steps; s++) {
    const calm = s / steps, damp = calm > .75 ? .9 : .975
    for (let k = 0; k < n * 3; k++) { const v = (P[k] - O[k]) * damp; O[k] = P[k]; P[k] += Math.max(-.02, Math.min(.02, v)) + (k % 3 === 1 ? -9.8 / 3600 : 0) }
    pull?.(P, s / steps, nx, nz)
    for (let it = 0; it < 14; it++) for (const c of order) { const a = A[c * 2], b = A[c * 2 + 1], x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], d = Math.hypot(x, y, z) || 1e-6, f = ((d - R[c]) / d) * .5 * K[c]; P[a] += x * f; P[a + 1] += y * f; P[a + 2] += z * f; P[b] -= x * f; P[b + 1] -= y * f; P[b + 2] -= z * f }
    if (hold) for (let q = 0; q < n * 3; q += 3) if (Math.abs(I[q]) < box.w / 2 - .05 && I[q + 2] < box.z1 - .05) { P[q] += (I[q] - P[q]) * hold; P[q + 2] += (I[q + 2] - P[q + 2]) * hold }
    if (self && s % 2 === 0) { const h = hash(P, n, self); for (const [k, v] of h) { const [x, y, z] = k.split(',').map(Number); for (let q = 0; q < 14; q++) { const m = h.get(`${x + (q % 3) - 1},${y + (((q / 3) | 0) % 3) - 1},${z + ((q / 9) | 0) - 1}`); if (!m) continue; for (const a of v) for (const b of m) { if (q === 13 ? a <= b : false) continue; const ia = a % (nx + 1), ja = (a / (nx + 1)) | 0, ib = b % (nx + 1), jb = (b / (nx + 1)) | 0; if (Math.abs(ia - ib) < 3 && Math.abs(ja - jb) < 3) continue; const X = P[b * 3] - P[a * 3], Y = P[b * 3 + 1] - P[a * 3 + 1], Z = P[b * 3 + 2] - P[a * 3 + 2], d = Math.hypot(X, Y, Z); if (d < self && d > 1e-6) { const f = ((self - d) / d) * .4; P[a * 3] -= X * f; P[a * 3 + 1] -= Y * f; P[a * 3 + 2] -= Z * f; P[b * 3] += X * f; P[b * 3 + 1] += Y * f; P[b * 3 + 2] += Z * f } } } } }
    for (let i = 0; i < n; i++) {
      const q = i * 3, r = .06, lo = LO[i]; let x = P[q], y = P[q + 1], z = P[q + 2], hit = false
      // Rounded box, inflated by the loft of the filling at this point.
      const hx = box.w / 2 - r, hz0 = box.z0 + r, hz1 = box.z1 - r, cx = Math.max(-hx, Math.min(hx, x)), cz = Math.max(hz0, Math.min(hz1, z)), cy = Math.min(-r, y), X = x - cx, Y = y - cy, Z = z - cz, d = Math.hypot(X, Y, Z), t = r + lo
      if (d < t) { if (d < 1e-5) y = lo; else { x = cx + (X / d) * t; y = cy + (Y / d) * t; z = cz + (Z / d) * t } hit = true }
      for (const o of bases) { let m = null, md = .05 ** 2; const gx = Math.floor(x / .05), gy = Math.floor(y / .05), gz = Math.floor(z / .05); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (let e = -1; e <= 1; e++) { const c = o.h.get(`${gx + u},${gy + v},${gz + e}`); if (c) for (const k of c) { const e2 = (o.P[k * 3] - x) ** 2 + (o.P[k * 3 + 1] - y) ** 2 + (o.P[k * 3 + 2] - z) ** 2; if (e2 < md) { md = e2; m = k } } } if (m === null) continue; const k = m * 3, g = (x - o.P[k]) * o.N[k] + (y - o.P[k + 1]) * o.N[k + 1] + (z - o.P[k + 2]) * o.N[k + 2], T = o.gap + lo; if (g < T) { x += o.N[k] * (T - g); y += o.N[k + 1] * (T - g); z += o.N[k + 2] * (T - g); hit = true } }
      P[q] = x; P[q + 1] = y; P[q + 2] = z; if (hit) { const f = .55, top = y > -.03 && Math.abs(x) < box.w / 2 - .03 && z < box.z1 - .03; if (top && calm > .06) { P[q] = O[q] + (x - O[q]) * .3; P[q + 2] = O[q + 2] + (z - O[q + 2]) * .3; O[q] = P[q]; O[q + 2] = P[q + 2]; O[q + 1] += (y - O[q + 1]) * .8; continue } O[q] += (x - O[q]) * f; O[q + 2] += (z - O[q + 2]) * f; O[q + 1] += (y - O[q + 1]) * .8 }
      if (P[q + 1] < box.floor) P[q + 1] = box.floor
    }
  }
  // One light smoothing pass takes out grid noise and keeps the folds.
  for (let r = 0; r < 2; r++) { const Q = P.slice(); for (let j = 1; j < nz; j++) for (let i = 1; i < nx; i++) for (let k = 0; k < 3; k++) { const c = id(i, j) * 3 + k; P[c] = Q[c] * .5 + (Q[c - 3] + Q[c + 3] + Q[c - 3 * (nx + 1)] + Q[c + 3 * (nx + 1)]) * .125 } }
  return { P, nx, nz, w, l }
}
/** Two squares sewn round the edge and blown up, so the seams pucker by themselves. */
function pillow(w, h, step, press) {
  const nx = Math.round(w / step), nz = Math.round(h / step), n = (nx + 1) * (nz + 1), P = new Float32Array(n * 6), O = new Float32Array(n * 6), dx = w / nx, dz = h / nz, id = (s, i, j) => (s && i && j && i < nx && j < nz ? n : 0) + j * (nx + 1) + i, C = []
  for (const s of [0, 1]) for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const k = id(s, i, j) * 3; P[k] = i * dx - w / 2; P[k + 1] = j * dz - h / 2; P[k + 2] = (s ? -1 : 1) * .004 + rnd() * .002; if (i < nx) C.push([id(s, i, j), id(s, i + 1, j), dx, 1]); if (j < nz) C.push([id(s, i, j), id(s, i, j + 1), dz, 1]); if (i < nx && j < nz) C.push([id(s, i, j), id(s, i + 1, j + 1), Math.hypot(dx, dz), .3], [id(s, i + 1, j), id(s, i, j + 1), Math.hypot(dx, dz), .3]); if (i < nx - 1) C.push([id(s, i, j), id(s, i + 2, j), 2 * dx, .02]); if (j < nz - 1) C.push([id(s, i, j), id(s, i, j + 2), 2 * dz, .02]) }
  O.set(P); C.sort(() => rnd())
  for (let t = 0; t < 420; t++) { const F = new Float32Array(n * 6)
    for (const s of [0, 1]) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = id(s, i, j) * 3, b = id(s, i + 1, j) * 3, c = id(s, i, j + 1) * 3, d = id(s, i + 1, j + 1) * 3, ux = P[d] - P[a], uy = P[d + 1] - P[a + 1], uz = P[d + 2] - P[a + 2], vx = P[c] - P[b], vy = P[c + 1] - P[b + 1], vz = P[c + 2] - P[b + 2], g = s ? -1 : 1, x = (uy * vz - uz * vy) * g, y = (uz * vx - ux * vz) * g, z = (ux * vy - uy * vx) * g; for (const k of [a, b, c, d]) { F[k] += x; F[k + 1] += y; F[k + 2] += z } }
    for (let k = 0; k < n * 6; k++) { const v = (P[k] - O[k]) * .93; O[k] = P[k]; P[k] += v + F[k] * press }
    for (let it = 0; it < 12; it++) for (const [a, b, r, m] of C) { const A = a * 3, B = b * 3, x = P[B] - P[A], y = P[B + 1] - P[A + 1], z = P[B + 2] - P[A + 2], d = Math.hypot(x, y, z) || 1e-6, f = ((d - r) / d) * .5 * m; P[A] += x * f; P[A + 1] += y * f; P[A + 2] += z * f; P[B] -= x * f; P[B + 1] -= y * f; P[B + 2] -= z * f } }
  const Q = new Float32Array(n * 6); for (const s of [0, 1]) for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) for (let k = 0; k < 3; k++) Q[(s * n + j * (nx + 1) + i) * 3 + k] = P[id(s, i, j) * 3 + k]
  return { P: Q, nx, nz, w, l: h }
}
const out = {}, save = (k, o) => { const q = new Int16Array(o.P.length); for (let i = 0; i < q.length; i++) q[i] = Math.round(o.P[i] * 20000 > 32767 ? 32767 : o.P[i] * 20000 < -32767 ? -32767 : o.P[i] * 20000); out[k] = { nx: o.nx, nz: o.nz, w: +o.w.toFixed(3), l: +o.l.toFixed(3), d: Buffer.from(q.buffer).toString('base64') } }
const only = process.argv[2]
for (const [name, W] of [['q', 1.54], ['s', .94]]) {
  if (only && only !== name) continue; sd = 11; const box = { w: W + .08, z0: -.99, z1: 1.02, floor: -.44 }, dl = 1.42, side = .3, foot = .27, k = 1.15
  // Bunched up slightly as it lands, so the extra cloth has to go into folds.
  const T = W + .08, span = (u, k) => { const t = (u - .5) * (T * k + 2 * side), a = Math.abs(t), h = T * k / 2; return Math.sign(t) * (a < h ? a / k : T / 2 + a - h) }, run = (v, k, L, f, z0) => { const t = v * (L * k + f); return z0 + (t < L * k ? t / k : L + t - L * k) }
  const ripple = (x, z, a) => a * Math.sin(x * 9 + 2.2 * Math.sin(z * 5 + 1)) * Math.sin(z * 11 + 1.8 * Math.sin(x * 4.4)) + a * .5 * Math.sin(x * 21 + z * 13 + 2 * Math.sin(z * 9))
  const duvet = sheet({ w: T * k + 2 * side, l: dl * k + foot, step: .022, box, steps: 300, bend: .05, loft: .05, hold: .3, init: (u, v) => { const x = span(u, k), z = run(v, k, dl, foot, -.40); return [x, .13 + ripple(x, z, .05) + rnd() * .01, z] } }); save(name + 'Duvet', duvet)
  const fold = sheet({ w: T * k + 2 * side, l: .46 * k, step: .022, box, on: [{ ...duvet, gap: .012 }], steps: 260, bend: .05, loft: .03, hold: .25, init: (u, v) => { const x = span(u, k), z = -.45 + v * .46; return [x, .24 + ripple(x * 1.1, z + 2, .03) + rnd() * .008, z + .03 * Math.sin(x * 5 + 1)] } }); save(name + 'Fold', fold)
  const throwW = W * .8, th = sheet({ w: throwW, l: .85, step: .022, box, self: .02, on: [{ ...duvet, gap: .008 }], steps: 260, bend: .03, loft: .004, hold: .2, init: (u, v) => { const x = (u - .5) * throwW, z = (v - .5) * .5, a = .3; return [-W * .22 + x * Math.cos(a) - z * Math.sin(a), .22 + .05 * Math.sin(v * 30 + 2 * Math.sin(u * 7)) + .03 * Math.sin(u * 23 + v * 9), .5 + x * Math.sin(a) * .8 + z * Math.cos(a)] } }); save(name + 'Throw', th)
}
if (!only || only === 'p') { save('pillow', pillow(.8, .52, .02, .55)); save('cushion', pillow(.5, .48, .018, .6)) }
writeFileSync(only ? process.env.OUT + '/cloth-' + only + '.json' : new URL('../src/cloth.json', import.meta.url), JSON.stringify(out)); for (const k in out) { const q = new Int16Array(Buffer.from(out[k].d, 'base64').buffer.slice(0)); console.log(k, out[k].nx, out[k].nz, out[k].d.length) }
