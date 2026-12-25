// Draws the veins of a marble slab once: red = veins, green = soft clouding, blue = fine hairlines. Run in a browser page by a small driver; the result is src/assets/tex/marble.webp.
export const marble = `(() => { const N = 1536, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), im = x.createImageData(N, N), D = im.data
  const P = new Uint8Array(512); { let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, a = [...Array(256).keys()]; for (let i = 255; i; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } for (let i = 0; i < 512; i++) P[i] = a[i & 255] }
  const G = (h, u, v) => { const a = (h / 256) * 6.2831853; return Math.cos(a) * u + Math.sin(a) * v }, F = t => t * t * t * (t * (t * 6 - 15) + 10), L = (a, b, t) => a + (b - a) * t
  const n = (u, v) => { const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, I = i & 255, J = j & 255, a = F(f), b = F(g); return L(L(G(P[P[I] + J], f, g), G(P[P[I + 1] + J], f - 1, g), a), L(G(P[P[I] + J + 1], f, g - 1), G(P[P[I + 1] + J + 1], f - 1, g - 1), a), b) * 1.5 }
  const fb = (u, v, o) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * n(u, v); u = u * 2.03 + 11.3; v = v * 2.03 + 4.7; a *= .5 } return s }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N, a = u * .82 + v * .57, b = -u * .57 + v * .82, wx = fb(u * 2.2 + 3, v * 2.2, 5), wy = fb(u * 2.2 + 40, v * 2.2 + 9, 5)
    const A = a * 3.1 + wx * 1.5, B = b * 1.5 + wy * 1.2, r1 = 1 - Math.abs(n(A * 1.25, B * .9 + 5) + .1 * fb(u * 18, v * 18, 3)) * 2, thick = .5 + 1.1 * Math.max(0, fb(u * 3 + 70, v * 3, 3) + .22)
    const big = Math.pow(Math.max(0, r1), 16 / thick) * Math.min(1, Math.max(0, fb(u * 2.4 + 20, v * 2.4 + 60, 3) * 2.6 + .5)), halo = Math.pow(Math.max(0, r1), 4) * .3 * Math.max(0, fb(u * 2 + 90, v * 2, 3) * 2 + .35)
    const r2 = 1 - Math.abs(n(a * 8 + wy * 4.4 + 30, b * 4.4 + wx * 4)) * 2, hair = Math.pow(Math.max(0, r2), 26) * Math.max(0, fb(u * 5 + 9, v * 5 + 31, 3) * 3 + .15)
    const k = (j * N + i) * 4; D[k] = 255 * Math.min(1, big * .95 + halo); D[k + 1] = 255 * Math.min(1, Math.max(0, .5 + fb(u * 3.2 + wx * 1.4, v * 3.2 + wy, 6) * .95)); D[k + 2] = 255 * Math.min(1, hair * .8); D[k + 3] = 255 }
  x.putImageData(im, 0, 0); return c.toDataURL('image/webp', .86) })()`
