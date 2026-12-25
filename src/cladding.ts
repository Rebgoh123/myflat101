// Turns wall sections into 3D: thin sheets with doors and windows cut out, and real ribs, slats and mouldings.
import * as THREE from 'three'
import { cells, LOOK, type Part, type Run } from './faces'
import { lookMat, plain } from './materials'
type Pro = { u: number; z: number; nx: number; nz: number }[]
/** One vertical sheet whose front follows a profile. u and z in cm. */
class Sheet {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; ix: number[] = []
  constructor(readonly shift: number, readonly u0: number) {}
  quad(p: number[][], n: number[][], t: number[][]) { const k = this.pos.length / 3; p.forEach((q, i) => { this.pos.push((q[0] - this.shift) / 100, q[1] / 100, q[2] / 100); this.nor.push(...n[i]); this.uv.push(t[i][0] / 100, t[i][1] / 100) }); this.ix.push(k, k + 1, k + 2, k, k + 2, k + 3) }
  strip(P: Pro, lo: number, hi: number, ends: [boolean, boolean], base = 0) {
    const U = this.u0
    for (let i = 0; i + 1 < P.length; i++) { const p = P[i], q = P[i + 1], n = [[p.nx, 0, p.nz], [q.nx, 0, q.nz], [q.nx, 0, q.nz], [p.nx, 0, p.nz]]; if (q.u - p.u < 1e-4 && Math.abs(q.z - p.z) < 1e-4) continue
      const du = q.u - p.u < .01 ? Math.abs(q.z - p.z) : 0
      this.quad([[p.u, lo, p.z], [q.u, lo, q.z], [q.u, hi, q.z], [p.u, hi, p.z]], n, [[p.u - U, lo], [q.u - U + du, lo], [q.u - U + du, hi], [p.u - U, hi]])
      if (q.u - p.u > .01) for (const [y, s] of [[lo, -1], [hi, 1]] as const) { const v = [[p.u, y, base], [q.u, y, base], [q.u, y, q.z], [p.u, y, p.z]]; if (s > 0) v.reverse(); this.quad(v, v.map(() => [0, s, 0]), v.map(w => [w[0] - U, y + w[2]])) } }
    const A = P[0], B = P[P.length - 1]; if (ends[0]) this.quad([[A.u, lo, base], [A.u, lo, A.z], [A.u, hi, A.z], [A.u, hi, base]], Array(4).fill([-1, 0, 0]), [[0, lo], [A.z, lo], [A.z, hi], [0, hi]]); if (ends[1]) this.quad([[B.u, lo, B.z], [B.u, lo, base], [B.u, hi, base], [B.u, hi, B.z]], Array(4).fill([1, 0, 0]), [[B.z, lo], [0, lo], [0, hi], [B.z, hi]])
  }
  mesh(m: THREE.Material) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setIndex(this.ix); const k = new THREE.Mesh(g, m); k.receiveShadow = true; k.userData.own = 1; return k }
}
const flat = (a: number, b: number, z: number): Pro => [{ u: a, z, nx: 0, nz: 1 }, { u: b, z, nx: 0, nz: 1 }]
/** Half-round ribs, 2.4 cm wide. */
const PITCH = 2.4
const ribs = (a: number, b: number, u0: number): Pro => { const out: Pro = [], R = PITCH / 2, S = 6; for (let k = Math.floor((a - u0) / PITCH); u0 + k * PITCH < b; k++) for (let i = 0; i <= S; i++) { const w = Math.PI * (1 - i / S), u = u0 + k * PITCH + R + R * Math.cos(w); if (u < a - 1e-6 || u > b + 1e-6) continue; const c = Math.cos(w) * .85, s = Math.sin(w) * .8 + .28, l = Math.hypot(c, s); out.push({ u, z: .7 + Math.sin(w) * 1, nx: c / l, nz: s / l }) } return out }
/** Builds the part of a section that lies between s0 and s1 along the wall. The result faces +z, with x measured from `mid`. */
export function clad(p: Part, run: Run, H: number, s0: number, s1: number, mid: number, room: string, skirt: boolean): THREE.Object3D[] {
  const X0 = p.x0 * run.len, X1 = p.x1 * run.len, Y0 = p.y0 * H, Y1 = p.y1 * H - (p.y1 > .999 ? .3 : 0), a = Math.max(X0, s0), b = Math.min(X1, s1); if (b - a < .3) return []
  const look = p.look && p.color ? LOOK[p.look] : undefined; if (!look) return []
  const m = lookMat(look.id, p.color ?? room), S = new Sheet(mid, X0), C = cells(a, b, Y0, Y1, run.holes), out: THREE.Object3D[] = [], edge = (u: number) => u <= X0 + .05 || u >= X1 - .05 || run.holes.some(h => Math.abs(h.x0 - u) < .05 || Math.abs(h.x1 - u) < .05)
  const z = look.shape === 'paint' || look.shape === 'paper' ? .25 : look.shape === 'mould' ? .4 : look.shape === 'boards' || look.shape === 'sheet' ? 1.4 : .6
  if (look.shape === 'flute') for (const c of C) { const P = ribs(c.a, c.b, X0); if (P.length > 1) S.strip(P, c.lo, c.hi, [edge(c.a), edge(c.b)]) }
  else if (look.shape === 'slat') {
    const back = new Sheet(mid, X0); for (const c of C) { back.strip(flat(c.a, c.b, z), c.lo, c.hi, [edge(c.a), edge(c.b)]); for (let k = Math.floor((c.a - X0) / 4); X0 + k * 4 < c.b; k++) { const l = Math.max(c.a, X0 + k * 4 + .65), r = Math.min(c.b, X0 + k * 4 + 3.35); if (r - l > .5) { const S1 = new Sheet(mid, X0 + ((k * 37) % 23) * -9); S1.strip(flat(l, r, 1.9), c.lo, c.hi, [true, true], z); const n = S.pos.length / 3; S.pos.push(...S1.pos); S.nor.push(...S1.nor); S.uv.push(...S1.uv); S.ix.push(...S1.ix.map(i => i + n)) } } }
    out.push(back.mesh(plain('#1d1c1b', .95)))
  } else if (look.shape === 'boards') {
    // Tall boards with a fine shadow gap between them. The grain is moved along so no two boards match.
    const n = Math.max(1, Math.round((X1 - X0) / 60)), w = (X1 - X0) / n, back = new Sheet(mid, X0)
    for (const c of C) { back.strip(flat(c.a, c.b, .5), c.lo, c.hi, [false, false]); for (let k = Math.floor((c.a - X0) / w); X0 + k * w < c.b - .01; k++) { const l = Math.max(c.a, X0 + k * w + (k ? .2 : 0)), r = Math.min(c.b, X0 + (k + 1) * w - (k < n - 1 ? .2 : 0)); if (r - l < .3) continue; const S1 = new Sheet(mid, X0 - k * 47); S1.strip(flat(l, r, z), c.lo, c.hi, [true, true]); const q = S.pos.length / 3; S.pos.push(...S1.pos); S.nor.push(...S1.nor); S.uv.push(...S1.uv); S.ix.push(...S1.ix.map(i => i + q)) } }
    out.push(back.mesh(plain('#1d1c1b', .95)))
  } else for (const c of C) S.strip(flat(c.a, c.b, z), c.lo, c.hi, [edge(c.a), edge(c.b)])
  if (look.shape === 'mould') {
    // Classic panelling: raised frames in every clear stretch, evenly spaced. Worked out for the whole section, then cut to this piece.
    const F = cells(X0, X1, Y0 < 7 && skirt ? 7 : Y0, Y1, run.holes)
    for (const c of F) { const W = c.b - c.a, h = c.hi - c.lo; if (W < 34 || h < 34) continue; const g = 10, n = Math.max(1, Math.round(W / 78)), w = (W - g * (n + 1)) / n, tall = h > 170 ? [[c.lo + g, c.lo + 82], [c.lo + 82 + g, c.hi - g]] : [[c.lo + g, c.hi - g]]
      for (let i = 0; i < n; i++) { const l = c.a + g + i * (w + g), cx = l + w / 2; if (cx < s0 || cx >= s1) continue; for (const [lo, hi] of tall) frame(S, l, l + w, lo, hi, z) } }
  }
  if (S.pos.length) out.push(S.mesh(m)); return out
}
/** A picture-frame moulding, 2.6 cm wide and 1.3 cm proud. */
function frame(S: Sheet, l: number, r: number, lo: number, hi: number, z: number) {
  const P = [[0, 0], [.35, .9], [.9, 1.3], [1.5, 1.15], [1.9, .6], [2.6, .3], [2.6, 0]]
  for (let i = 0; i + 1 < P.length; i++) { const [d0, h0] = P[i], [d1, h1] = P[i + 1], q = Math.hypot(d1 - d0, h1 - h0) || 1, s = -(h1 - h0) / q, c = (d1 - d0) / q, B = (d: number, h: number) => [[l + d, lo + d, z + h], [r - d, lo + d, z + h], [r - d, hi - d, z + h], [l + d, hi - d, z + h]], a = B(d0, h0), b = B(d1, h1), N = [[0, s, c], [-s, 0, c], [0, -s, c], [s, 0, c]]
    for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; S.quad([a[k], a[j], b[j], b[k]], Array(4).fill(N[k]), [a[k], a[j], b[j], b[k]]) } }
}
