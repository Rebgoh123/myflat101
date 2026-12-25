// Draws a seamless vein-cut travertine: soft level bands, fine streaks and small filled pits. usage: node tools/travertine.mjs
import sharp from 'sharp'
const N = 1024; let s = 77; const R = () => (s = s * 16807 % 2147483647) / 2147483647
const noise = (gx, gy) => { const g = Array.from({ length: gx * gy }, R), f = t => t * t * (3 - 2 * t); return (x, y) => { const X = x / N * gx, Y = y / N * gy, i = Math.floor(X), j = Math.floor(Y), u = f(X - i), v = f(Y - j), G = (a, b) => g[((b % gy + gy) % gy) * gx + (a % gx + gx) % gx]; return (G(i, j) * (1 - u) + G(i + 1, j) * u) * (1 - v) + (G(i, j + 1) * (1 - u) + G(i + 1, j + 1) * u) * v } }
const warp = noise(4, 5), A = noise(3, 14), B = noise(5, 46), C = noise(12, 150), D = noise(40, 340), P = noise(110, 300), Q = noise(7, 24), d = Buffer.alloc(N * N * 3), h = new Float32Array(N * N); const L = []
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const w = y + (warp(x, y) - .5) * 26, v = .34 * A(x, w) + .3 * B(x, w) + .24 * C(x, w) + .12 * D(x, w), pit = Math.max(0, P(x, w) - .8) * 5 * Math.max(0, Q(x, w) - .45) * 2; L.push([v, pit]); h[y * N + x] = -pit }
const m = L.reduce((t, l) => t + l[0], 0) / L.length
L.forEach(([v, p], i) => { const k = (v - m) * .5 - p * .16, c = [1 + k * .8, 1 + k * 1.02, 1 + k * 1.35]; for (let j = 0; j < 3; j++) d[i * 3 + j] = Math.max(0, Math.min(255, 203 * c[j])) })
const n = Buffer.alloc(N * N * 3), at = (x, y) => h[((y + N) % N) * N + (x + N) % N]; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = (at(x + 1, y) - at(x - 1, y)) * 1.2, dy = (at(x, y + 1) - at(x, y - 1)) * 1.2, l = Math.hypot(dx, dy, 1), i = (y * N + x) * 3; n[i] = 127.5 - dx / l * 127.5; n[i + 1] = 127.5 + dy / l * 127.5; n[i + 2] = 127.5 + 127.5 / l }
const raw = { raw: { width: N, height: N, channels: 3 } }
await sharp(d, raw).webp({ quality: 72 }).toFile('src/assets/tex/travertine_d.webp'); await sharp(n, raw).resize(512).webp({ quality: 60 }).toFile('src/assets/tex/travertine_n.webp'); await sharp({ create: { width: 16, height: 16, channels: 3, background: '#787878' } }).webp().toFile('src/assets/tex/travertine_r.webp')
