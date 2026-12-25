// Draws a seamless boucle weave: thousands of small looped yarns. usage: node tools/boucle.mjs
import sharp from 'sharp'
const N = 1024; let s = 9; const R = () => (s = s * 16807 % 2147483647) / 2147483647
let loops = ''
for (let i = 0; i < 9000; i++) {
  const x = R() * N, y = R() * N, r = 6 + R() * 9, a = R() * 6.28, z = i / 9000, sw = 6 + R() * 4, g = Math.round(70 + 120 * z + (R() - .5) * 40)
  const e = a + 2.4 + R() * 2.6, p = t => `${(Math.cos(t) * r).toFixed(1)} ${(Math.sin(t) * r * .8).toFixed(1)}`, d = `M${p(a)}A${r.toFixed(1)} ${(r * .8).toFixed(1)} 0 ${e - a > Math.PI ? 1 : 0} 1 ${p(e)}`
  for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { const X = x + ox, Y = y + oy; if (X < -24 || Y < -24 || X > N + 24 || Y > N + 24) continue
    loops += `<g transform="translate(${X.toFixed(1)} ${Y.toFixed(1)})" fill="none" stroke-linecap="round"><path d="${d}" stroke="#${'0'.repeat(0)}${[g * .45, g * .45, g * .45].map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}" stroke-width="${(sw + 3).toFixed(1)}"/><path d="${d}" stroke="rgb(${g},${g},${g})" stroke-width="${sw.toFixed(1)}"/><path d="${d}" stroke="rgb(${g + 38},${g + 38},${g + 38})" stroke-width="${(sw * .4).toFixed(1)}"/></g>` }
}
const h = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}"><rect width="100%" height="100%" fill="#333"/>${loops}</svg>`), { unlimited: true }).removeAlpha().greyscale().raw().toBuffer()
const at = (x, y) => h[((y + N) % N) * N + (x + N) % N], n = Buffer.alloc(N * N * 3), d = Buffer.alloc(N * N * 3); let m = 0; for (const v of h) m += v / h.length
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 3, dx = (at(x + 1, y) - at(x - 1, y)) / 90, dy = (at(x, y + 1) - at(x, y - 1)) / 90, l = Math.hypot(dx, dy, 1); n[i] = 127.5 - dx / l * 127.5; n[i + 1] = 127.5 + dy / l * 127.5; n[i + 2] = 127.5 + 127.5 / l
  const v = Math.max(0, Math.min(255, 200 * (1 + (at(x, y) / m - 1) * .3))); d[i] = d[i + 1] = d[i + 2] = v }
const raw = { raw: { width: N, height: N, channels: 3 } }
await sharp(d, raw).resize(768).webp({ quality: 70 }).toFile('src/assets/tex/boucle_d.webp'); await sharp(n, raw).resize(768).webp({ quality: 74 }).toFile('src/assets/tex/boucle_n.webp')
await sharp({ create: { width: 16, height: 16, channels: 3, background: '#f4f4f4' } }).webp().toFile('src/assets/tex/boucle_r.webp')
