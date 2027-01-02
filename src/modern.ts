import * as THREE from 'three'
import { capped } from './modern-cache'
import type { Item, Palette } from './model'
import { glow, plain, surface } from './materials'
import { plump } from './soft'

/** Today's furniture shapes: low soft sofas, oval tables, padded chairs, paper and glass lamps. Metres, standing on the floor. */
export const SOFAS = ['soft', 'curve', 'slim', 'block'] as const
const NEW = new Set(['tableO', 'tableL', 'chairU', 'tub', 'pebble', 'slabC', 'lantern', 'globes', 'disc', 'lampP', 'lampM'])
const FORMS: Record<string, string> = { sofa2: 'soft curve slim block', sofa3: 'soft curve slim block', sofaL: 'soft curve slim block', bedK: 'padded low', bedQ: 'padded low', bedS: 'padded low', tvunit: 'float', rug: 'plain', rugR: 'plain' }
export const shapedHere = (i: Pick<Item, 'kind' | 'form' | 'grain'>) => NEW.has(i.kind) || i.kind === 'drum' && !!i.grain || !!i.form && !!FORMS[i.kind]?.split(' ').includes(i.form)

const mesh = (k: string, make: () => { P: number[]; N: number[]; U: number[]; I: number[] }) => capped(k, () => { const { P, N, U, I } = make(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g })
/** A block with a rounded outline seen from above (`R`), soft edges (`r`) and a filled top (`crown`). Centred. */
export function soft(w: number, h: number, d: number, R: number, r: number, crown = 0) {
  R = Math.min(R, w / 2 - .001, d / 2 - .001); r = Math.min(r, h / 2 - .0005, R * .98)
  return mesh(['so', w, h, d, R, r, crown].map(v => typeof v === 'number' ? v.toFixed(4) : v).join(), () => {
    const P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = [], O: [number, number, number, number, number][] = [], q = Math.max(4, Math.min(20, Math.round(R * 70)))
    for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= q; i++) { const a = (a0 + i / q) * Math.PI / 2; O.push([sx * (w / 2 - R), sz * (d / 2 - R), Math.cos(a), Math.sin(a), 0]) }
    let s = 0; const pt = (o: number[], rr: number) => [o[0] + o[2] * rr, o[1] + o[3] * rr]; O.forEach((o, i) => { if (i) { const a = pt(o, R), b = pt(O[i - 1], R); s += Math.hypot(a[0] - b[0], a[1] - b[1]) } o[4] = s }); const end = [...O[0]] as typeof O[0]; { const a = pt(O[0], R), b = pt(O[O.length - 1], R); end[4] = s + Math.hypot(a[0] - b[0], a[1] - b[1]) } O.push(end)
    const n = O.length, e = r > .02 ? 6 : 3, ring = (f: (o: typeof O[0]) => [number, number, number, number, number, number, number, number]) => { const at = P.length / 3; for (const o of O) { const v = f(o); P.push(v[0], v[1], v[2]); N.push(v[3], v[4], v[5]); U.push(v[6], v[7]) } return at }
    const join = (a: number, b: number) => { for (let i = 0; i < n - 1; i++) I.push(a + i, b + i, a + i + 1, a + i + 1, b + i, b + i + 1) }
    let last = -1; for (const up of [-1, 1]) for (let j = 0; j <= e; j++) { const t = (up < 0 ? 1 - j / e : j / e) * Math.PI / 2, c = Math.cos(t), y = up * (h / 2 - r + r * Math.sin(t)); const at = ring(o => { const [x, z] = pt(o, R - r + r * c); return [x, y, z, o[2] * c, up * Math.sin(t), o[3] * c, o[4], y] }); if (last >= 0) join(last, at); last = at }
    for (const up of [1, -1]) { const K = crown && up > 0 ? 7 : 1, W = w - 2 * r, D = d - 2 * r, hump = (x: number, z: number) => up > 0 ? crown * Math.pow(Math.max(0, (1 - (2 * x / W) ** 4) * (1 - (2 * z / D) ** 4)), .8) : 0; let was = -1
      for (let k = 0; k <= K; k++) { const f = 1 - k / K * .999, at = ring(o => { const [x0, z0] = pt(o, R - r), x = x0 * f, z = z0 * f, g = .01, nx = -(hump(x + g, z) - hump(x - g, z)) / (2 * g), nz = -(hump(x, z + g) - hump(x, z - g)) / (2 * g), l = Math.hypot(nx, 1, nz); return [x, up * h / 2 + hump(x, z), z, k ? nx / l : 0, up / l, k ? nz / l : 0, x + w * 3.1, z + d * 1.7] }); if (was >= 0) up > 0 ? join(was, at) : join(at, was); was = at } }
    return { P, N, U, I }
  })
}
/** A padded back that wraps round a seat, lower towards its two ends. Stands on y = 0. `reach` is how far it comes forward, from 0 (behind only) to 1. */
export function wrap(w: number, d: number, R: number, t: number, h: number, low: number, reach: number) {
  return mesh(['wr', w, d, R, t, h, low, reach].map(v => typeof v === 'number' ? v.toFixed(4) : v).join(), () => {
    R = Math.min(R, w / 2 - .001, d - .001); const r = t / 2, zf = -d / 2 + R + (d - R * 2 > 0 ? (d - R) * reach : R * reach) - r, path: [number, number, number, number][] = []
    const line = (x0: number, z0: number, x1: number, z1: number, nx: number, nz: number) => { const l = Math.hypot(x1 - x0, z1 - z0), m = Math.max(1, Math.round(l / .06)); for (let i = 0; i < m; i++) path.push([x0 + (x1 - x0) * i / m, z0 + (z1 - z0) * i / m, nx, nz]) }
    line(-w / 2, Math.max(zf, -d / 2 + R), -w / 2, -d / 2 + R, -1, 0); const A = Math.max(8, Math.round(R * 40)); for (let i = 0; i < A; i++) { const a = i / A * Math.PI / 2; path.push([-w / 2 + R - Math.cos(a) * R, -d / 2 + R - Math.sin(a) * R, -Math.cos(a), -Math.sin(a)]) }
    line(-w / 2 + R, -d / 2, w / 2 - R, -d / 2, 0, -1); for (let i = 0; i < A; i++) { const a = i / A * Math.PI / 2; path.push([w / 2 - R + Math.sin(a) * R, -d / 2 + R - Math.cos(a) * R, Math.sin(a), -Math.cos(a)]) } line(w / 2, -d / 2 + R, w / 2, Math.max(zf, -d / 2 + R), 1, 0); path.push([w / 2, Math.max(zf, -d / 2 + R), 1, 0])
    const P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = [], S: number[] = [0]; path.forEach((p, i) => { if (i) S.push(S[i - 1] + Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1])) }); const L = S[S.length - 1], sec: [number, number, number, number][] = []
    const add = (o: number, y: number, a: number) => sec.push([o, y, Math.cos(a), Math.sin(a)]), e = 7; for (let i = 0; i <= e; i++) { const a = -Math.PI / 2 + i / e * Math.PI / 2; add(Math.cos(a) * r, Math.sin(a) * r, a) } for (let i = 0; i <= e * 2; i++) { const a = i / (e * 2) * Math.PI; sec.push([Math.cos(a) * r, 1, Math.cos(a), Math.sin(a)]) } for (let i = 0; i <= e; i++) { const a = Math.PI + i / e * Math.PI / 2; add(Math.cos(a) * r, Math.sin(a) * r, a) }
    const M = sec.length, put = (p: typeof path[0], s: number, k: number, push: number, cap: number) => { const f = Math.min(1, Math.min(s, L - s) / (L * .3)), H = low + (h - low) * f * f * (3 - 2 * f), cx = p[0] - p[2] * r, cz = p[1] - p[3] * r, tx = -p[3], tz = p[2]; let run = 0, po = 0, py = 0
      sec.forEach(([o, y, no, ny], j) => { const top = y === 1, yy = top ? H - r + ny * r * k : (y + r) * k + r * (1 - k); if (j) run += Math.hypot(o - po, yy - py); po = o; py = yy; P.push(cx + p[2] * o * k + tx * push, top ? yy : Math.max(0, yy), cz + p[3] * o * k + tz * push); const c = Math.sqrt(Math.max(0, 1 - cap * cap)); N.push(p[2] * no * c + tx * cap, ny * c, p[3] * no * c + tz * cap); U.push(run, s + push) }) }
    const E = 5; for (let i = 0; i <= E; i++) { const a = (1 - i / E) * Math.PI / 2; put(path[0], 0, Math.max(.02, Math.cos(a)), -Math.sin(a) * r, -Math.sin(a)) } path.forEach((p, i) => { if (i && i < path.length - 1) put(p, S[i], 1, 0, 0) }); for (let i = 0; i <= E; i++) { const a = i / E * Math.PI / 2; put(path[path.length - 1], L, Math.max(.02, Math.cos(a)), Math.sin(a) * r, Math.sin(a)) }
    const rows = P.length / 3 / M; for (let i = 0; i < rows - 1; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + (j + 1) % M; I.push(a, b, a + M, b, b + M, a + M) }
    // Turn the faces outwards, whichever way round the path went.
    const v = (i: number) => new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), m = Math.floor(rows / 2) * M * 6, [a, b, c] = [I[m], I[m + 1], I[m + 2]], g = v(b).sub(v(a)).cross(v(c).sub(v(a))); if (g.dot(new THREE.Vector3(N[a * 3], N[a * 3 + 1], N[a * 3 + 2])) < 0) for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]
    return { P, N, U, I }
  })
}

type Kit = { W: number; D: number; H: number; main: THREE.Material; sec: THREE.Material; pal: Palette; dark: THREE.Material; bed: () => void; add: (g: THREE.BufferGeometry, m: THREE.Material, x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number) => THREE.Mesh; b: (m: THREE.Material, w: number, h: number, d: number, x?: number, y?: number, z?: number, r?: number, puff?: number, rx?: number) => THREE.Mesh; cyl: (a: number, b: number, h: number, s?: number) => THREE.BufferGeometry; lathe: (p: [number, number][], k: string) => THREE.BufferGeometry }
export function shaped(it: Item, K: Kit): boolean {
  const { W, D, H, main, sec, pal, add, b, cyl, lathe } = K, dark = plain('#1d1b19', .7)
  /** A soft block by its underside. */
  const s = (m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, R: number, r: number, crown = 0) => add(soft(w, h, d, R, r, crown), m, x, y + h / 2, z)
  const ball = (r: number) => capped('ball' + r.toFixed(4), () => new THREE.SphereGeometry(r, 40, 28))
  const stick = (m: THREE.Material, p: number[], q: number[], r0: number, r1: number) => { const A = new THREE.Vector3(p[0], p[1], p[2]), B = new THREE.Vector3(q[0], q[1], q[2]), o = add(cyl(r1, r0, +A.distanceTo(B).toFixed(4), 18), m); o.position.copy(A).add(B).multiplyScalar(.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()) }
  switch (it.kind) {
    case 'sofa2': case 'sofa3': case 'sofaL': {
      const F = it.form!, L = it.kind === 'sofaL', m = it.side === 'left' ? -1 : 1, corner = L && !!it.corner, open = !L && it.end ? it.end === 'left' ? -1 : 1 : 0, acc = surface('wool', it.color3 ?? pal.accent)
      const plain1 = !L && !open && F === 'curve', bulk = F === 'slim' ? { arm: .09, bk: .11, armH: .53, backH: .68, foot: .13, r: .035, R: .045 } : F === 'block' ? { arm: .2, bk: .2, armH: .56, backH: .62, foot: .05, r: .03, R: .035 } : { arm: .2, bk: .24, armH: .56, backH: .7, foot: .05, r: .075, R: .1 }, { arm, bk, armH, backH, foot, r, R } = bulk, top = .42, ch = F === 'slim' ? .15 : .2, body = top - ch
      const lean = F === 'slim' ? -.17 : -.12, cushion = (x: number, z: number, w: number, turn = 0) => { const h = F === 'block' ? .36 : .4, g = soft(w - .012, .17, h, .09, .07, .03), o = add(g, main, x, top + h / 2 - .005, z); o.rotation.order = 'YXZ'; o.rotation.set(Math.PI / 2 + lean, turn, 0) }
      const loose = (mm: THREE.Material, x: number, z: number, ry: number, w = .48) => add(plump(w, w * .94, .16), mm, x, top + w * .47, z, -.3, ry)
      if (plain1) {
        // One sweeping back round a rounded seat, in two deep cushions.
        const t = .2, Rr = Math.min(D * .52, W * .24); s(dark, W - .3, .05, D - .26, 0, 0, .02, Rr * .7, .01); s(main, W - .03, top - .2, D - .03, 0, .05, 0, Rr, .05); add(wrap(W, D, Rr, t, backH, .5, .52), main, 0, .06, 0)
        const n = W > 2.6 ? 3 : 2, sw = W - t * 2 + .03; if (n === 2) for (const q of [-1, 1]) s(main, sw / 2 - .004, .19, D - t - .01, q * sw / 4, top - .17, t / 2 + .005, .2, .07, .022); else for (let i = 0; i < 3; i++) s(main, sw / 3 - .004, .19, D - t - .01, -sw / 2 + sw / 3 * (i + .5), top - .17, t / 2 + .005, i === 1 ? .08 : .2, .07, .022)
        loose(acc, -W / 2 + t + .36, -D / 2 + t + .2, .22, .5); loose(main, W / 2 - t - .36, -D / 2 + t + .2, -.22, .5); return true
      }
      const dd = L ? Math.min(F === 'slim' ? .92 : 1, corner ? Math.min(D, W) * .48 : D * .6) : D, z0 = -D / 2 + dd / 2, xa = -m * W / 2, bar = (w: number, d: number, x: number, z: number) => { if (F === 'slim') { b(sec, w, .035, d, x, foot - .035, z, .006); s(main, w, body - .01, d, x, foot, z, .04, .03) } else { b(dark, w - .1, foot + .01, d - .1, x, 0, z, .004); s(main, w, body - foot + .02, d, x, foot, z, R, Math.min(r, .05)) } }
      const arms = (x: number, z: number, w: number, d: number) => s(main, w, armH - foot, d, x, foot, z, R, r), back = (x: number, z: number, w: number, d: number) => s(main, w, backH - foot, d, x, foot, z, R, r), seat = (x: number, z: number, w: number, d: number) => s(main, w - .006, ch, d, x, top - ch, z, F === 'block' ? .05 : .09, F === 'block' ? .045 : .065, F === 'block' ? .012 : .025)
      const feet = (P: [number, number][]) => { if (F === 'slim') for (const [x, z] of P) add(cyl(.016, .011, foot - .03, 18), sec, x, (foot - .03) / 2, z) }
      if (corner) {
        const xr = m * (W / 2 - dd / 2), inner = dd - bk, l1 = W - arm - dd, n1 = Math.max(1, Math.round(l1 / .95)), l2 = D - dd - arm, n2 = Math.max(1, Math.round(l2 / .95)), deep = dd - bk + .02, zc = -D / 2 + dd - deep / 2, xs = m * (W / 2 - bk - inner / 2)
        bar(W - .02, dd - .02, 0, z0); bar(dd - .02, D - dd + .04, xr, dd / 2 - .02); back(0, -D / 2 + bk / 2, W - .01, bk); back(m * (W / 2 - bk / 2), 0, bk, D - .01); arms(xa + m * arm / 2, z0, arm, dd); arms(xr, D / 2 - arm / 2, dd, arm)
        for (let i = 0; i < n1; i++) { const w = l1 / n1, x = xa + m * (arm + w * (i + .5)); seat(x, zc, w, deep); cushion(x, -D / 2 + bk + .1, w) } seat(xs, zc, inner, deep); cushion(xs - m * .08, -D / 2 + bk + .1, inner - .16)
        for (let i = 0; i < n2; i++) { const w = l2 / n2, z = -D / 2 + dd + w * (i + .5); seat(xs, z, inner, w); cushion(m * (W / 2 - bk - .1), z, w, -m * Math.PI / 2) }
        loose(acc, xa + m * (arm + .3), -D / 2 + bk + .3, m * .16); feet([[-W / 2 + .1, -D / 2 + .1], [W / 2 - .1, -D / 2 + .1], [xa + m * .1, -D / 2 + dd - .1], [m * (W / 2 - .1), D / 2 - .1], [m * (W / 2 - dd + .1), D / 2 - .1]]); return true
      }
      const ends = open ? [-open] : [-1, 1], x0 = -W / 2 + (open === -1 ? 0 : arm), x1 = W / 2 - (open === 1 ? 0 : arm), n = x1 - x0 > 2.75 ? 3 : x1 - x0 > 1.15 ? 2 : 1, sw = (x1 - x0) / n, long = L ? (m < 0 ? 0 : n - 1) : -1, deep = dd - bk + .01, lw = sw + arm
      bar(W - .02, dd - .02, 0, z0); if (L) bar(lw - .01, D - dd + .04, m * (W / 2 - lw / 2), dd / 2 - .02); const cut = open ? Math.min(.75, W * .22) : 0; back(-open * cut / 2, -D / 2 + bk / 2, W - .01 - cut, bk)
      for (const e of ends) arms(e * (W / 2 - arm / 2), z0, arm, dd); for (let i = 0; i < n; i++) { const x = x0 + sw * (i + .5), d = i === long ? D - bk + .005 : deep, bw = (x1 - x0 - cut) / n, bx = x0 + (open === -1 ? cut : 0) + bw * (i + .5); seat(x, -D / 2 + bk - .01 + d / 2, i === long ? sw : sw, d); cushion(bx, -D / 2 + bk + .09, bw) }
      const at = open ? -open : -m; loose(acc, at * (W / 2 - arm - .28), -D / 2 + bk + .29, -at * .16); if (!open && W > 1.9) loose(surface('linen', '#efebe2'), -at * (W / 2 - arm - .3), -D / 2 + bk + .29, at * .2, .44)
      feet([[-W / 2 + .1, -D / 2 + .1], [W / 2 - .1, -D / 2 + .1], [-W / 2 + .1, -D / 2 + dd - .1], [W / 2 - .1, -D / 2 + dd - .1], ...(L ? [[m * (W / 2 - .1), D / 2 - .1], [m * (W / 2 - lw + .1), D / 2 - .1]] as [number, number][] : [])]); return true
    }
    case 'tub': { const R = Math.min(W, D) * .46; s(sec, W - .2, .07, D - .2, 0, 0, 0, R, .01); s(main, W - .06, .28, D - .05, 0, .07, .01, R, .06); add(wrap(W, D, Math.min(W / 2, D / 2), .15, H - .07, H * .74, .62), main, 0, .07, 0); s(main, W - .28, .13, D - .17, 0, .31, .065, R, .055, .02); return true }
    case 'chairU': {
      // A padded seat held by a low wrapped back, on four slim legs.
      const sh = .47, R = W * .44; s(main, W - .05, .075, D - .05, 0, sh - .075, .012, R, .03, .012); add(wrap(W, D - .02, Math.min(W / 2 - .002, D / 2), .05, H - sh + .05, .1, .45), main, 0, sh - .05, -.005); for (const x of [-1, 1]) for (const z of [-1, 1]) stick(sec, [x * (W / 2 - .03), 0, z * (D / 2 - .035)], [x * (W / 2 - .1), sh - .06, z * (D / 2 - .1)], .009, .013); return true }
    case 'tableO': { const t = .034, sec = it.grain === false && it.color === it.color2 ? main : K.sec, lw = Math.min(.2, D * .24), x = Math.max(.02, W / 2 - Math.max(.42, W * .27)); s(main, W, t, D, 0, H - t, 0, Math.min(W, D) / 2 - .004, .012); if (W < D * 1.25) { add(lathe([[0, 0], [D * .24, 0], [D * .24, .025], [lw * .72, .06], [lw * .6, H * .45], [lw * .85, H - t], [0, H - t]], `ped${W}|${D}|${H}`), sec); return true } for (const q of [-1, 1]) s(sec, lw, H - t, D * .5, q * x, 0, 0, lw * .48, .008); return true }
    case 'tableL': { const t = .026; s(main, W, t, D, 0, H - t, 0, .07, .01); for (const x of [-1, 1]) for (const z of [-1, 1]) stick(sec, [x * (W / 2 - .07), 0, z * (D / 2 - .07)], [x * (W / 2 - .1), H - t, z * (D / 2 - .1)], .014, .024); for (const z of [-1, 1]) b(sec, W - .22, .045, .02, 0, H - t - .045, z * (D / 2 - .1), .004); for (const x of [-1, 1]) b(sec, .02, .045, D - .22, x * (W / 2 - .1), H - t - .045, 0, .004); return true }
    case 'pebble': { const t = .05, r = Math.min(W, D) * .15; s(main, W, t, D, 0, H - t, 0, Math.min(W, D) * .49, .022); for (const [x, z, k] of [[-.24, .1, 1], [.25, .12, 1.15], [.02, -.24, 1]]) add(cyl(r * k, r * k, H - t, 48), sec, x * W, (H - t) / 2, z * D); return true }
    case 'drum': s(main, W, H, D, 0, 0, 0, Math.min(W, D) / 2 - .001, .014); return true
    case 'slabC': { s(dark, W - .08, .03, D - .08, 0, 0, 0, .03, .004); s(main, W, H - .03, D, 0, .03, 0, .05, .014); return true }
    case 'lantern': { const h = Math.min(H - .15, W * .72), n = 11; add(cyl(.002, .002, H - h, 8), dark, 0, h + (H - h) / 2); add(cyl(.03, .03, .018, 28), dark, 0, H - .009); const P: [number, number][] = [[W * .12, 0]]; for (let i = 0; i < n; i++) for (const q of [0, .5]) { const a = (i + q) / n * Math.PI; P.push([Math.max(W * .12, Math.sin(a) ** .8 * W / 2 - (q ? 0 : .007)), h * (1 - Math.cos(a)) / 2]) } P.push([W * .12, h]); add(lathe(P, `lan${W}|${h.toFixed(3)}`), paper()); return true }
    case 'globes': { const n = Math.max(2, Math.round(W / .32)), R = .085, met = sec; b(paper(), W * .8, .012, .03, 0, H - .012, 0, .004); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * Math.min(.34, (W - R * 2) / (n - 1)), y = R + [.1, 0, .17, .05][i % 4]; add(ball(R), paper(), x, y); add(cyl(.018, .026, .04, 28), met, x, y + R + .008); add(cyl(.0035, .0035, H - y - R - .03, 10), met, x, (H + y + R) / 2) } return true }
    case 'disc': { const sh = plain(it.color ?? '#efece6', .55); add(cyl(.0025, .0025, H - .16, 8), dark, 0, .16 + (H - .16) / 2); add(cyl(.035, .035, .016, 28), dark, 0, H - .008); add(lathe([[.022, .17], [.03, .13], [W * .2, .1], [W * .38, .055], [W / 2, 0], [W / 2 - .004, 0], [W * .375, .05], [W * .19, .093], [0, .11]], 'disc' + W), sh); add(cyl(W * .2, W * .2, .006, 48), glow, 0, .062); return true }
    case 'lampP': { const P: [number, number][] = [[W * .36, .03]], h = H - .03, n = 16; for (let i = 0; i <= n * 2; i++) P.push([W * (.43 + .07 * Math.sin(i / (n * 2) * Math.PI)) - (i % 2 ? 0 : .006), .03 + h * i / (n * 2)]); P.push([W * .36, H]); add(lathe(P, `col${W}|${H}`), paper()); add(cyl(W * .36, W * .38, .03, 48), sec, 0, .015); return true }
    case 'lampM': { const r = W / 2; add(cyl(.15, .15, .022, 56), sec, 0, .011); add(cyl(.011, .011, H - .16, 20), sec, 0, (H - .16) / 2 + .02); add(lathe([[.02, H], [r * .5, H - .016], [r * .86, H - .075], [r, H - .16], [r - .005, H - .16], [r * .85, H - .082], [r * .49, H - .022], [0, H - .007]], `mush${W}|${H}`), main); add(ball(.06), glow, 0, H - .11); return true }
    case 'tvunit': { const y = .16, h = Math.max(.24, H - y - .02), n = Math.max(2, Math.round(W / .62)), w = W / n; b(dark, W - .03, h - .02, D - .05, 0, y, -.012, .002); b(main, W, .022, D, 0, y + h - .002, 0, .004); b(main, W, .018, D - .01, 0, y - .006, 0, .003); for (const x of [-1, 1]) b(main, .018, h, D - .004, x * (W / 2 - .009), y, 0, .003); for (let i = 0; i < n; i++) b(main, w - .005, h - .032, .02, -W / 2 + w * (i + .5), y + .014, D / 2 - .014, .002); return true }
    case 'rug': s(main, W, .016, D, 0, 0, 0, .025, .006); return true
    case 'rugR': s(main, W, .016, D, 0, 0, 0, Math.min(W, D) / 2 - .002, .006); return true
    case 'bedK': case 'bedQ': case 'bedS': {
      const c = it.form === 'padded' ? surface('linen', it.color3 ?? pal.fabric) : sec, hb = Math.min(H, .98); b(dark, W - .2, .07, D - .24, 0, 0, .02, .004)
      if (it.form === 'padded') { s(c, W + .04, .22, D - .04, 0, .07, .02, .06, .035); const n = W > 1.3 ? 2 : 1, w = (W + .14) / n; for (let i = 0; i < n; i++) s(c, w - .006, hb - .07, .11, -(W + .14) / 2 + w * (i + .5), .07, -D / 2 + .055, .05, .045) }
      else { const o = surface('oak', it.color3 ?? pal.wood); b(o, W + .06, .1, D - .02, 0, .17, .01, .012); b(o, W + .06, .1, D - .2, 0, .07, -.04, .004); b(o, W + .3, .42, .035, 0, .36, -D / 2 + .02, .01) } K.bed(); return true }
  }
  return false
}
/** Lit paper or opal glass: softer than a bare bulb, and still pale by day. */
let sheet: THREE.MeshStandardMaterial | undefined
const paper = () => sheet ??= new THREE.MeshStandardMaterial({ color: '#f6f0e4', emissive: '#ffe3bd', emissiveIntensity: .22, roughness: .85, side: THREE.DoubleSide })
