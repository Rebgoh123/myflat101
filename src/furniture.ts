import { topped } from './tops'
import { shaped, shapedHere } from './modern'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { deinterleaveGeometry, mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clamp, wardrobe, clipped, type Item, type Palette, type Pt } from './model'
import { BOARD, SHUT, sane, stands, uprights, arcs } from './make'
import { panels, bends, cells, cutsOf } from './carpentry'
import { DEF, type Role } from './catalog'
import { assetUrl, carries } from './files'
import { pieceUrl, whenChanged } from './pieces'
import { blade, branches, draped, fluted, garment, pampas, plump } from './soft'
import { cloth, floorMat, slat, stripes, gloss, glass, glow, lit, mirror, plain, roleMat, slabMat, sheer, voile, surface, dyed, fitted, woven, stoneTile, smoked, wash } from './materials'
import { COVERED, PARTS3D } from './fabrics'

const MODELS = import.meta.glob('./assets/models/*.glb', { query: '?url', eager: true, import: 'default' }) as Record<string, string>
const loaded = new Map<string, THREE.Group>(), waiting = new Map<string, Promise<void>>()
let onModel = (_: string) => {}
export const onModelLoaded = (f: (m: string) => void) => { onModel = f }
/** The same shapes, with coordinates in metres so fabrics and woods come out at their true size. */
const onCloth = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>()
whenChanged(k => { if (loaded.has(k)) onModel(k) })
export function loadModel(name: string) {
  if (!waiting.has(name)) waiting.set(name, new GLTFLoader().loadAsync(pieceUrl(name) ?? assetUrl(MODELS[`./assets/models/${name}.glb`])).then(g => {
    g.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { deinterleaveGeometry(m.geometry); m.castShadow = m.receiveShadow = true } })
    loaded.set(name, g.scene); onModel(name)
  }).catch(e => { waiting.delete(name); throw e }))
  return waiting.get(name)!
}

/** Joins the parts of one piece that share a material, so it draws in a few steps rather than dozens. */
export function compact(root: THREE.Group) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), by = new Map<string, THREE.Mesh[]>(), M = new THREE.Matrix4()
  root.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || Array.isArray(m.material) || !m.visible || (m as unknown as THREE.InstancedMesh).isInstancedMesh || m.geometry.attributes.color || !m.geometry.attributes.uv || m.matrixWorld.determinant() < 0) return; const k = [m.material.uuid, m.castShadow, m.receiveShadow, m.renderOrder].join(); by.has(k) ? by.get(k)!.push(m) : by.set(k, [m]) })
  for (const ms of by.values()) {
    if (ms.length < 2) continue
    const gs = ms.map(m => { const s = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv'] as const) { const a = s.attributes[k], z = k === 'uv' ? 2 : 3, f = new Float32Array(a.count * z); for (let i = 0; i < a.count; i++) { f[i * z] = a.getX(i); f[i * z + 1] = a.getY(i); if (z === 3) f[i * z + 2] = a.getZ(i) } g.setAttribute(k, new THREE.BufferAttribute(f, z)) } return g.applyMatrix4(M.multiplyMatrices(inv, m.matrixWorld)) })
    const one = new THREE.Mesh(mergeGeometries(gs), ms[0].material); one.castShadow = ms[0].castShadow; one.receiveShadow = ms[0].receiveShadow; one.renderOrder = ms[0].renderOrder; one.userData.own = 1; for (const m of ms) m.removeFromParent(); root.add(one)
  }
  return root
}
/** Simulated bedding used by each bed. */
export const SIM: Record<string, string> = { bedK: 'bedK', bedQ: 'bedQ', bedS: 'bedS', bedU: 'bedQ', bedT: 'bedQ', bedP: 'bedQ' }
/** Shapes are kept for reuse. Beyond about 150 MB the ones unused for longest go, so dragging a size cannot fill the memory. */
const weigh = (g: THREE.BufferGeometry) => Object.values(g.attributes).reduce((n, a) => n + (a.array?.byteLength ?? 0), g.index?.array.byteLength ?? 0)
const geo = new class extends Map<string, THREE.BufferGeometry> { sum = 0
  get(k: string) { const g = super.get(k); if (g) { super.delete(k); super.set(k, g) } return g }
  set(k: string, g: THREE.BufferGeometry) { const o = super.get(k); if (o) this.sum -= weigh(o); super.set(k, g); this.sum += weigh(g); for (const [q, v] of this) { if (this.sum < 15e7 || q === k) break; super.delete(q); this.sum -= weigh(v); v.dispose() } return this }
}()
/** Maps UVs in real metres by face direction, with wood grain following the long side. */
function mapUV(g: THREE.BufferGeometry, dims: number[]) {
  const n = g.index ? g.toNonIndexed() : g, p = n.attributes.position, uv = new Float32Array(p.count * 2)
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2)
    const N = b.clone().sub(a).cross(c.clone().sub(a)), q = [Math.abs(N.x), Math.abs(N.y), Math.abs(N.z)]
    const ax = q[0] > q[1] && q[0] > q[2] ? 0 : q[1] > q[2] ? 1 : 2
    let [u, v] = ax === 0 ? [2, 1] : ax === 1 ? [0, 2] : [0, 1]
    if (dims[u] > dims[v]) [u, v] = [v, u]
    ;[a, b, c].forEach((k, j) => { const e = k.toArray(); uv[(i + j) * 2] = e[u] + dims[0] * 3.1; uv[(i + j) * 2 + 1] = e[v] + dims[1] * 1.7 })
  }
  n.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return n
}
/** How far forward a box-up reaches at x, with its front corners rounded by l and r. `q` steps back from the surface. */
function front(W: number, D: number, l: number, r: number, x: number, q = 0) { const R = x < -W / 2 + l ? l : x > W / 2 - r ? r : 0; if (!R) return D / 2 - q; const c = x < 0 ? -W / 2 + R : W / 2 - R, Z = Math.min(R, D); return Z < R ? D / 2 - Z + (Z - q) * Math.sqrt(Math.max(0, 1 - ((x - c) / (R - q)) ** 2)) : D / 2 - R + Math.sqrt(Math.max(0, (R - q) ** 2 - (x - c) ** 2)) }
/** Which way a rounded end faces, `s` of the way round it. An end wider than the piece is deep is an oval. */
const facing = (s: number, R: number, D: number): [number, number] => { const c = Math.sqrt(1 - s * s); if (R <= D) return [s, c]; const a = s / R, b = c / D, k = Math.hypot(a, b); return [a / k, b / k] }
/** An upright piece of a box-up, following its curved ends, with one grain running through every piece. Metres, x and y from the bottom left. */
function plank(W: number, D: number, l: number, r: number, x0: number, x1: number, y0: number, y1: number, q: number, back: number, fine: boolean) {
  const a = Math.max(x0 - W / 2, l ? -W / 2 + q : -W), b = Math.min(x1 - W / 2, r ? W / 2 - q : W), X = [a, b]
  for (const [R, c, s] of [[l, -W / 2 + l, -1], [r, W / 2 - r, 1]]) if (R) for (let i = 0; i <= 24; i++) { const x = c + s * Math.sin((i / 24) * Math.PI / 2) * (R - q); if (x > a + 1e-4 && x < b - 1e-4) X.push(x) }
  X.sort((p, n) => p - n); const F = X.map(x => ({ x, z: front(W, D, l, r, x, q) })), P: number[] = [], N: number[] = [], U: number[] = [], ku = fine ? 2 : 1, kv = fine ? .6 : 1
  const nor = (x: number): [number, number] => { const R = x < -W / 2 + l ? l : x > W / 2 - r ? r : 0; if (!R) return [0, 1]; const s = clamp((x - (x < 0 ? -W / 2 + R : W / 2 - R)) / (R - q), -1, 1); return facing(s, R, D) }
  const quad = (A: { x: number; z: number }, B: { x: number; z: number }, na: [number, number], nb: [number, number], u0: number, u1: number) => { const v: [typeof A, number, [number, number], number][] = [[A, y0, na, u0], [B, y0, nb, u1], [B, y1, nb, u1], [A, y0, na, u0], [B, y1, nb, u1], [A, y1, na, u0]]; for (const [p, y, n, u] of v) { P.push(p.x, y, p.z); N.push(n[0], 0, n[1]); U.push(u * ku, y * kv) } }
  let u = a; for (let i = 1; i < F.length; i++) { const e = Math.hypot(F[i].x - F[i - 1].x, F[i].z - F[i - 1].z); quad(F[i - 1], F[i], nor(F[i - 1].x), nor(F[i].x), u, u + e); u += e }
  const A = { x: a, z: back }, B = { x: b, z: back }; if (F[F.length - 1].z - back > 1e-4) quad(F[F.length - 1], B, [1, 0], [1, 0], u, u + F[F.length - 1].z - back); if (F[0].z - back > 1e-4) quad(A, F[0], [-1, 0], [-1, 0], a - F[0].z + back, a); quad(B, A, [0, -1], [0, -1], b, a)
  for (let i = 1; i < F.length; i++) for (const [y, n] of [[y1, 1], [y0, -1]]) { const p = F[i - 1], k = F[i], c = [[p.x, p.z], [k.x, k.z], [k.x, back], [p.x, p.z], [k.x, back], [p.x, back]]; if (n < 0) c.reverse(); for (const [x, z] of c) { P.push(x, y, z); N.push(0, n, 0); U.push(z * ku, x * kv) } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g
}
/** A thin front that follows the rounded ends, such as a bent door. */
function bent(W: number, D: number, l: number, r: number, x0: number, x1: number, y0: number, y1: number, th: number) {
  const a = x0 - W / 2, z = x1 - W / 2, X: number[] = []; for (let i = 0; i <= 40; i++) X.push(a + (z - a) * i / 40); for (const [R, c, s] of [[l, -W / 2 + l, -1], [r, W / 2 - r, 1]]) if (R) for (let i = 0; i <= 28; i++) { const x = c + s * Math.sin(i / 28 * Math.PI / 2) * R; if (x > a + 1e-4 && x < z - 1e-4) X.push(x) }
  X.sort((p, n) => p - n); const P: number[] = [], N: number[] = [], U: number[] = [], nor = (x: number) => { const R = x < -W / 2 + l ? l : x > W / 2 - r ? r : 0; if (!R) return [0, 1]; const s = clamp((x - (x < 0 ? -W / 2 + R : W / 2 - R)) / R, -1, 1); return facing(s, R, D) }
  const at = X.map(x => { const n = nor(x), f = front(W, D, l, r, x); return { o: [x, f], i: [clamp(x - n[0] * th, -W / 2, W / 2), f - n[1] * th], n } }); let u = a
  const quad = (p: number[][], n: number[][], uv: number[][]) => { for (const k of [0, 1, 2, 0, 2, 3]) { P.push(...p[k]); N.push(...n[k]); U.push(...uv[k]) } }, v = (y: number) => y * .6
  for (let k = 1; k < at.length; k++) { const A = at[k - 1], B = at[k], e = Math.hypot(B.o[0] - A.o[0], B.o[1] - A.o[1]), n0 = [A.n[0], 0, A.n[1]], n1 = [B.n[0], 0, B.n[1]], m0 = n0.map(q => -q), m1 = n1.map(q => -q), p = (q: number[], y: number) => [q[0], y, q[1]]
    quad([p(A.o, y0), p(B.o, y0), p(B.o, y1), p(A.o, y1)], [n0, n1, n1, n0], [[u * 2, v(y0)], [(u + e) * 2, v(y0)], [(u + e) * 2, v(y1)], [u * 2, v(y1)]]); quad([p(B.i, y0), p(A.i, y0), p(A.i, y1), p(B.i, y1)], [m1, m0, m0, m1], [[u, 0], [u, 0], [u, 1], [u, 1]])
    quad([p(A.o, y1), p(B.o, y1), p(B.i, y1), p(A.i, y1)], Array(4).fill([0, 1, 0]), Array(4).fill([u, v(y1)])); quad([p(A.i, y0), p(B.i, y0), p(B.o, y0), p(A.o, y0)], Array(4).fill([0, -1, 0]), Array(4).fill([u, v(y0)])); u += e }
  for (const [e, s] of [[at[0], -1], [at[at.length - 1], 1]] as const) { const q = [[e.i[0], y0, e.i[1]], [e.o[0], y0, e.o[1]], [e.o[0], y1, e.o[1]], [e.i[0], y1, e.i[1]]], n = [s * e.n[1], 0, -s * e.n[0]]; if (s > 0) q.reverse(); quad(q, Array(4).fill(n), Array(4).fill([u, 0])) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g
}
/** Rounded box; `puff` swells the faces like a filled cushion. Metres. */
export function rbox(w: number, h: number, d: number, r = .006, puff = 0) {
  const k = [w, h, d, r, puff].map(v => v.toFixed(4)).join(); let g = geo.get(k)
  if (g) return g
  r = Math.min(r, w / 2.02, h / 2.02, d / 2.02)
  const s = puff ? 18 : r > .02 ? 10 : 3, edge = s > 9 ? 4 : 1
  let b: THREE.BufferGeometry = new THREE.BoxGeometry(1, 1, 1, s, s, s)
  b.deleteAttribute('uv'); b.deleteAttribute('normal'); b = mergeVertices(b)
  const p = b.attributes.position, H = [w / 2, h / 2, d / 2], v = new THREE.Vector3(), q = new THREE.Vector3()
  // Push grid lines into the corner radius so few segments still give smooth edges.
  const warp = (t: number, half: number) => { const x = t * 2, e = 1 - (2 * edge) / s; const sg = Math.sign(x), ax = Math.abs(x); return sg * (ax <= e ? (e ? (ax / e) : 0) * (half - r) : half - r * (1 - Math.tan(((ax - e) / (1 - e)) * Math.PI / 4))) }
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const nx = v.x * 2, ny = v.y * 2, nz = v.z * 2
    v.set(warp(v.x, H[0]), warp(v.y, H[1]), warp(v.z, H[2]))
    q.set(THREE.MathUtils.clamp(v.x, -H[0] + r, H[0] - r), THREE.MathUtils.clamp(v.y, -H[1] + r, H[1] - r), THREE.MathUtils.clamp(v.z, -H[2] + r, H[2] - r))
    v.sub(q); if (v.lengthSq() > 1e-12) v.normalize().multiplyScalar(r); v.add(q)
    if (puff) {
      const f = (a: number, c: number) => Math.pow(Math.max(0, (1 - a * a) * (1 - c * c)), 1.3) * puff * 1.25
      if (Math.abs(ny) > .99) v.y += Math.sign(ny) * f(nx, nz); if (Math.abs(nz) > .99) v.z += Math.sign(nz) * f(nx, ny) * .6; if (Math.abs(nx) > .99) v.x += Math.sign(nx) * f(ny, nz) * .4
    }
    p.setXYZ(i, v.x, v.y, v.z)
  }
  if (r < .012 && !puff) b = b.toNonIndexed()
  b.computeVertexNormals(); g = mapUV(b, [w, h, d]); geo.set(k, g); return g
}
/** A filled pillow: thick in the middle, pinched along its seam, with slightly drawn-in sides. */
/** A seat cushion that has been sat on: filled, slightly hollowed, with soft creases running in from the corners. */
function seat(w: number, h: number, d: number, seed: number) {
  const k = `seat${w.toFixed(3)},${d.toFixed(3)},${seed}`; let g = geo.get(k); if (g) return g
  g = new THREE.BoxGeometry(1, 1, 1, 44, 8, 44); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g); const p = g.attributes.position, r = .042, H = [w / 2, h / 2, d / 2], v = new THREE.Vector3(), q = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const nx = v.x * 2, ny = v.y * 2, nz = v.z * 2; v.set(nx * H[0], ny * H[1], nz * H[2]); q.set(THREE.MathUtils.clamp(v.x, -H[0] + r, H[0] - r), THREE.MathUtils.clamp(v.y, -H[1] + r, H[1] - r), THREE.MathUtils.clamp(v.z, -H[2] + r, H[2] - r)); v.sub(q); if (v.lengthSq() > 1e-12) v.normalize().multiplyScalar(r); v.add(q)
    const e = Math.pow(Math.max(0, (1 - nx ** 4) * (1 - nz ** 4)), .7), hollow = Math.exp(-(nx * nx * 2.4 + (nz + .1) ** 2 * 2)), edge = Math.pow(Math.max(Math.abs(nx), Math.abs(nz)), 5) * e
    const crease = (Math.sin((nx * nz) * 13 + seed * 2 + nx * 2) * .5 + Math.sin(nx * 9 - nz * 5 + seed) * .3 + Math.sin(nz * 15 + nx * 4 + seed * 3) * .2) * (.0022 + .005 * edge)
    if (ny > .99) v.y += e * .034 - hollow * .016 + crease * 1.5 * e; else if (ny > -.99) { const m = 1 - ny * ny; if (Math.abs(nz) > .99) v.z += Math.sign(nz) * (m * .016 * (1 - nx ** 4) + Math.sin(nx * 22 + seed * 4) * .0014 * m); if (Math.abs(nx) > .99) v.x += Math.sign(nx) * m * .004 }
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals(); g = mapUV(g, [w, h, d]); geo.set(k, g); return g
}
/** The corded seam round a cushion. */
function piping(w: number, d: number) {
  const k = `pipe${w.toFixed(3)},${d.toFixed(3)}`; let g = geo.get(k); if (g) return g; const r = .045, X = w / 2 - r, Z = d / 2 - r, pts: THREE.Vector3[] = []; for (const [cx, cz, a0] of [[X, Z, 0], [-X, Z, 1], [-X, -Z, 2], [X, -Z, 3]]) for (let i = 0; i <= 5; i++) { const a = ((a0 + i / 5) * Math.PI) / 2; pts.push(new THREE.Vector3(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r)) }
  g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'catmullrom', .1), 120, .0036, 6, true); geo.set(k, g); return g
}
function cyl(r1: number, r2: number, h: number, seg = 32) {
  const k = `c${r1},${r2},${h},${seg}`; let g = geo.get(k)
  if (!g) { g = new THREE.CylinderGeometry(r1, r2, h, seg); g = mapUV(g, [r1, h, r1]); geo.set(k, g) } return g
}
function lathe(pts: [number, number][], key: string) {
  let g = geo.get(key); if (!g) { g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 40); geo.set(key, g) } return g
}
/** Metres that one unit of a shape's own picture layout covers, measured from its triangles. */
const spans = new WeakMap<THREE.BufferGeometry, number>()
function span(m: THREE.Mesh) {
  let k = spans.get(m.geometry); if (k) return k; const g = m.geometry, p = g.attributes.position, u = g.attributes.uv, ix = g.index, A = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]; let a3 = 0, a2 = 0
  for (let i = 0; i < (ix?.count ?? p.count); i += 3) { const q = [0, 1, 2].map(j => ix ? ix.getX(i + j) : i + j); q.forEach((n, j) => A[j].fromBufferAttribute(p, n).applyMatrix4(m.matrixWorld)); a3 += A[1].clone().sub(A[0]).cross(A[2].clone().sub(A[0])).length(); a2 += Math.abs((u.getX(q[1]) - u.getX(q[0])) * (u.getY(q[2]) - u.getY(q[0])) - (u.getX(q[2]) - u.getX(q[0])) * (u.getY(q[1]) - u.getY(q[0]))) }
  k = Math.sqrt(a3 / Math.max(a2, 1e-6)); spans.set(m.geometry, k); return k
}
/** The same shape as in a mirror, made once. */
const flips = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>()
function flipped(g: THREE.BufferGeometry) {
  let f = flips.get(g); if (f) return f; f = g.clone(); for (const k of ['position', 'normal']) { const a = f.attributes[k]; for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)) }
  const x = f.index!; for (let i = 0; i < x.count; i += 3) { const t = x.getX(i); x.setX(i, x.getX(i + 1)); x.setX(i + 1, t) } f.computeBoundingBox(); f.computeBoundingSphere(); flips.set(g, f); return f
}
/** Gives the parts of a scanned piece their chosen colours. */
function recolour(root: THREE.Object3D, it: Item, model: string) {
  const P = PARTS3D[model]; if (!P || !it.color && !it.color2 && !it.fabric) return; root.updateMatrixWorld(true)
  root.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const mat = m.material as THREE.MeshStandardMaterial, dye: { is: (h: number, s: number, v: number) => boolean; to: string }[] = []
    for (const [i, p] of P.entries()) { const to = i ? it.color2 : it.color; if (!p || p.mat && !mat.name.includes(p.mat)) continue; if (p.cover) { if (to || it.fabric) m.material = fitted(it.fabric ?? 'leather', to ?? p.now, it.fleck, span(m)); return } if (to) dye.push({ is: p.is, to }) }
    if (dye.length) m.material = dyed(mat, dye, it.grain === false) })
}
const FIXED: Partial<Record<Role, string>> = { white: '#f3f2ef', dark: '#17181a', green: '#4d6b43' }
const tiled = (c: string) => stoneTile(c)
export function build(it: Item, pal: Palette, clip?: Pt[]): THREE.Group {
  const def = DEF[it.kind], G = new THREE.Group()
  const W = it.w / 100, D = it.d / 100, H = it.h / 100
  const col = (r: Role) => FIXED[r] ?? (pal as unknown as Record<string, string>)[r]
  const cov = it.fabric ?? (it.fleck ? COVERED[it.kind] : undefined), main = cov ? woven(cov, it.color ?? col(def.main), it.fleck) : it.grain && def.main === 'stone' ? surface(new THREE.Color(it.color ?? '#b08f6b').getHSL({ h: 0, s: 0, l: 0 }).l < .42 ? 'walnut' : 'oak', it.color ?? '#b08f6b', { rough: .6, bump: .4 }) : it.grain === false && def.main === 'wood' ? plain(it.color ?? '#efeeeb', .5) : roleMat(def.main, it.color ?? col(def.main)), sec = it.slab && it.kind !== 'made' && topped(it) ? slabMat(it.slab, it.slabc ?? it.color2 ?? '#77736e') : roleMat(def.second, it.color2 ?? col(def.second))
  const metal = roleMat('metal', pal.metal), white = gloss('#f3f2ef'), dark = plain('#17181a', .3), wood = roleMat('wood', pal.wood), linen = surface('linen', '#f1eee8'), gap = plain('#0d0d0e', .9)
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; G.add(o); return o
  }
  // box with y given as its underside
  const b = (m: THREE.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0, r = .004, puff = 0, rx = 0) => add(rbox(w, h, d, r, puff), m, x, y + h / 2, z, rx)
  /** Turns everything added since `from` about an upright line, as a door on its hinges. */
  const swing = (from: number, hx: number, hz: number, a: number) => { const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), c = Math.cos(a), s = Math.sin(a); for (const o of G.children.slice(from)) { const x = o.position.x - hx, z = o.position.z - hz; o.position.x = hx + x * c + z * s; o.position.z = hz - x * s + z * c; o.quaternion.premultiply(q) } }
  const AJAR = 1.48
  /** The box of a drawer behind its front, pulled out by `out`. */
  const tray = (m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => { b(m, w, .01, d, x, y, z, .001); for (const s of [-1, 1]) b(m, .012, h, d, x + s * (w / 2 - .006), y, z, .001); b(m, w - .024, h, .012, x, y, z - d / 2 + .006, .001) }
  const slide = (from: number, out: number) => { for (const o of G.children.slice(from)) o.position.z += out }
  /** What is behind a door: a number of shelves, as many as fit, or a hanging rail. */
  const inside = (m: THREE.Material, x: number, w: number, y: number, h: number, d: number, what?: number | 'rail') => {
    const rail = what === 'rail' && h > .8 && d > .3, high = rail && h > 1.6 ? y + h - .32 : 0; if (high) b(m, w, .016, d - .06, x, high, -.025, .001)
    if (rail) { add(cyl(.0125, .0125, w, 20), metal, x, (high || y + h) - .07, 0, 0, 0, Math.PI / 2); return }
    const n = typeof what === 'number' ? what : Math.min(9, Math.max(0, Math.round(h / .36) - 1)); for (let k = 1; k <= n; k++) b(m, w, .016, d - .06, x, y + h * k / (n + 1) - .008, -.025, .001)
  }
  const legs = (m: THREE.Material, h: number, ix = .05, iz = .05, r = .014) => { for (const x of [-1, 1]) for (const z of [-1, 1]) add(cyl(r, r * .75, h, 16), m, x * (W / 2 - ix), h / 2, z * (D / 2 - iz)) }
  /** Mattress, pillows, duvet and throw, as loose cloth. */
  const bedding = (grey: THREE.Material) => {
      const sim = SIM[it.kind], set = loaded.get(sim); if (!set) { loadModel(sim); return }
      const own = DEF[it.kind], two = { side: THREE.DoubleSide }, duvet = it.color || it.fabric ? woven(cov ?? 'linen', it.color ?? col(def.main), it.fleck, { ...two, bump: .6 }) : surface('linen', '#f1eee8', { ...two, bump: .5 }), c = set.clone(true)
      const M: Record<string, THREE.Material> = { Mattress: it.kind === 'bedU' ? duvet : linen, Duvet: duvet, Throw: it.kind === 'bedU' ? duvet : surface('wool', it.color2 ?? pal.accent, two), Cushion: surface('wool', it.color2 ?? pal.accent), Pillow_a: it.kind === 'bedU' ? duvet : linen, Pillow_b: it.kind === 'bedU' ? surface('linen', it.color2 ?? pal.accent, { bump: .5 }) : grey }
      c.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { const k = Object.keys(M).find(k => (m.name + ' ' + (m.parent?.name ?? '')).includes(k)); m.material = M[k ?? 'Mattress']; m.castShadow = m.receiveShadow = true } })
      c.scale.set(W / (own.w / 100), 1, D / (own.d / 100)); G.add(c)
  }
  if (shapedHere(it) && shaped(it, { W, D, H, main, sec, pal, dark, add, b, cyl, lathe, bed: () => bedding(main) })) return G
  if (def.missing) { b(plain('#cfd1d6', .9), W, H, D, 0, 0, 0, .02); return G }
  if (def.own && !def.mine && !carries(def.model!)) return build({ ...it, kind: 'sofa3' }, pal, clip)
  if (def.model) {
    const src = loaded.get(def.model)
    if (!src) { loadModel(def.model); return G }
    const c = src.clone(); if (def.mine) { c.traverse(o => { const m = o as THREE.Mesh, one = m.name === 'main', f = one ? it.fabric ?? def.finish : m.name === 'second' ? def.finish2 : undefined; if (!m.isMesh || !f) return; const col = (one ? it.color ?? def.own : it.color2 ?? def.own2) ?? '#a8a8a8'; if (m.geometry.attributes.uv1) { let g = onCloth.get(m.geometry); if (!g) { g = m.geometry.clone(); g.setAttribute('uv', m.geometry.attributes.uv1); onCloth.set(m.geometry, g) } m.geometry = g } m.material = f === 'metal' ? plain(col, .32, .9) : woven(f, col, one ? it.fleck : undefined) }) } else if (def.own) c.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.material = m.name === 'main' ? woven(it.fabric ?? 'boucle', it.color ?? def.own!, it.fleck, { bump: 1.15 }) : roleMat('wood', it.color2 ?? '#6e3a26') })
    recolour(c, it, def.model)
    if (it.kind === 'tablelampC') c.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).name === 'shade') m.material = glow })
    if (it.kind === 'sofaC' && it.side === 'left') { c.updateMatrixWorld(true); c.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry = flipped(m.geometry) }) }
    c.rotation.y = ((def.turn ?? 0) * Math.PI) / 180; c.updateMatrixWorld(true)
    const bb = new THREE.Box3().setFromObject(c), s = bb.getSize(new THREE.Vector3()), m = bb.getCenter(new THREE.Vector3())
    const o = new THREE.Group(); c.position.set(-m.x, -bb.min.y, -m.z); o.add(c); o.scale.set(W / s.x, H / s.y, D / s.z); G.add(o)
    // The real beds come with a bare mattress, so they are made up with the same loose bedding as the others. One has pillows already.
    if (it.kind === 'bedT' || it.kind === 'bedP') {
      const set = loaded.get('bedQ'), up = it.kind === 'bedT'; if (!set) { loadModel('bedQ'); return G }
      const c = set.clone(true), two = { side: THREE.DoubleSide }, sheet = surface('linen', '#f3f1ec', { bump: .4 }), M: [string, THREE.Material][] = [['Duvet', surface('linen', it.color ?? '#ece7dd', { ...two, bump: .5 })], ['Throw', surface('wool', it.color2 ?? pal.accent, two)], ['Cushion', surface('wool', it.color2 ?? pal.accent)], ...(up ? [] : [['Pillow_a', sheet], ['Pillow_b', surface('linen', pal.fabric, { bump: .5 })]] as [string, THREE.Material][])], off: THREE.Object3D[] = []
      c.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const k = M.find(k => (m.name + ' ' + (m.parent?.name ?? '')).includes(k[0])); if (!k) { off.push(m); return } m.material = k[1]; m.castShadow = m.receiveShadow = true }); for (const o of off) o.removeFromParent()
      const q = new THREE.Group(); c.position.set(0, up ? .018 : .004, up ? .005 : .025); q.add(c); q.scale.set(W / (def.w / 100), H / (def.h / 100), D / (def.d / 100)); G.add(q)
    }
    return G
  }
  /** Joinery: carcass with shadow-gap doors or drawers and slim pulls. */
  const cab = (cols: number, rows: number[], y0: number, h: number, w = W, x0 = 0, d = D, pull: 'v' | 'h' | 'none' = 'h') => {
    if (it.plain) pull = 'none'
    const ajar = !!it.ajar; if (ajar) { b(main, w - .02, h - .02, .01, x0, y0 + .01, -d / 2 + .006, .001); b(main, w - .02, .018, d - .04, x0, y0, -.02, .001) } else b(gap, w - .01, h - .01, d - .03, x0, y0 + .005, -.012, .002)
    b(main, .018, h, d - .022, x0 - w / 2 + .009, y0, -.011); b(main, .018, h, d - .022, x0 + w / 2 - .009, y0, -.011)
    b(main, w, .018, d - .022, x0, y0 + h - .018, -.011)
    const cw = w / cols, sum = rows.reduce((a, c) => a + c, 0); let y = y0
    for (const [k, r] of rows.entries()) {
      // Low fronts are drawers. The big front of a hob is its oven, which stays shut.
      const rh = (r / sum) * h, draw = rh < .42 || it.doors === 3 && it.kind !== 'upper', oven = it.kind === 'hob' && !draw && !it.plain; if (ajar && k) b(main, w - .02, .016, d - .04, x0, y - .008, -.02, .001)
      if (ajar) for (let i = draw ? 1 : 2; i < cols; i += draw ? 1 : 2) b(main, .018, rh, d - .04, x0 - w / 2 + cw * i, y, -.02, .001)
      if (ajar && !draw && !oven) for (let i = 0; i < cols; i += 2) { const n = Math.min(2, cols - i); inside(main, x0 - w / 2 + cw * (i + n / 2), cw * n - .02, y + .018, rh - .036, d, it.kind === 'sink' ? 0 : it.kind === 'wardrobe' && i % 4 === 0 ? 'rail' : undefined) }
      for (let i = 0; i < cols; i++) {
        const x = x0 - w / 2 + cw * (i + .5), side = cols === 1 ? 1 : i % 2 ? -1 : 1, from = G.children.length
        b(main, cw - .003, rh - .003, .02, x, y + .0015, d / 2 - .01, .0015)
        if (pull === 'v') { const ph = Math.min(.32, rh * .3), py = rh > 1.2 ? 1.0 - y0 + y0 : y + rh / 2; b(metal, .01, ph, .014, x + side * (cw / 2 - .035), Math.max(y + .03, py - ph / 2), d / 2 + .009, .003) }
        if (pull === 'h') b(metal, Math.min(.2, cw * .4), .009, .014, x, y + rh - .045, d / 2 + .009, .003)
        if (ajar && draw) { tray(main, cw - .05, rh * .6, d - .08, x, y + .022, -.03); slide(from, (d - .08) * (.7 - .5 * k / rows.length)) }
        else if (ajar && !oven) swing(from, x - side * cw / 2, d / 2, -side * AJAR)
      }
      y += rh
    }
  }
  const pillow = (m: THREE.Material, w: number, h: number, x: number, y: number, z: number, rx = -.35, ry = 0, t = .17) => add(plump(w, h, t), m, x, y + h / 2, z, rx, ry)
  switch (it.kind) {
    case 'sofaL': if (it.corner) {
      // Two runs meeting in a corner, with a backrest along both. Drawn turning right, and mirrored for left.
      const m = it.side === 'left' ? -1 : 1, dd = Math.min(.98, D * .48, W * .48), arm = .15, bk = .2, z0 = -D / 2 + dd / 2, xr = W / 2 - dd / 2, acc = surface('wool', it.color3 ?? pal.accent)
      b(main, W - .02, .2, dd - .03, 0, .1, z0, .03); b(main, dd - .03, .2, D - dd + .02, m * (xr - .002), .1, dd / 2 - .012, .03)
      b(main, W - .04, H * .74, bk, 0, .12, -D / 2 + bk / 2 + .01, .05, .008); b(main, bk, H * .74, D - .04, m * (W / 2 - bk / 2 - .01), .12, 0, .05, .008)
      b(main, arm, H * .56, dd - .01, -m * (W / 2 - arm / 2), .1, z0, .045, .008); b(main, dd - .01, H * .56, arm, m * xr, .1, D / 2 - arm / 2, .045, .008)
      const lean = Math.PI / 2 - .17, sit = (w: number, d: number, x: number, z: number, i: number) => { add(seat(w - .008, .17, d, i), main, m * x, .375, z); for (const y of [.306, .447]) add(piping(w - .012, d - .004), main, m * x, y, z) }
      const rest = (w: number, x: number, z: number, turn: boolean, i: number) => { const put = (g: THREE.BufferGeometry, y: number, off: number) => { const o = add(g, main, m * (turn ? x - off : x), y, turn ? z : z + off); o.rotation.order = 'YXZ'; o.rotation.set(lean, turn ? -m * Math.PI / 2 : 0, 0) }; put(seat(w - .016, .16, .42, i), .635, 0); for (const t of [-.066, .066]) put(piping(w - .02, .416), .635 + t * Math.cos(lean), t * Math.sin(lean)) }
      const deep = dd - bk - .02, zc = -D / 2 + dd - deep / 2 + .005, l1 = W - arm - dd, n1 = Math.max(1, Math.round(l1 / .8)), w1 = l1 / n1, l2 = D - dd - arm, n2 = Math.max(1, Math.round(l2 / .8)), w2 = l2 / n2, inner = dd - bk
      for (let i = 0; i < n1; i++) { const x = -W / 2 + arm + w1 * (i + .5); sit(w1, deep, x, zc, i); rest(w1, x, -D / 2 + bk + .1, false, i + 5) }
      sit(inner, deep, W / 2 - dd + inner / 2, zc, 7); rest(inner - .1, W / 2 - dd + inner / 2 - .05, -D / 2 + bk + .1, false, 9)
      for (let i = 0; i < n2; i++) { const z = -D / 2 + dd + w2 * (i + .5); sit(inner, w2 - .004, W / 2 - dd + inner / 2, z, i + 2); rest(w2, W / 2 - bk - .1, z, true, i + 3) }
      pillow(acc, .46, .44, -m * (W / 2 - arm - .25), .46, -D / 2 + bk + .27, -.3, m * .16); pillow(linen, .42, .4, m * (W / 2 - bk - .3), .46, -D / 2 + bk + .32, -.32, -m * .75)
      for (const [x, z] of [[-W / 2 + .09, -D / 2 + .09], [-W / 2 + .09, -D / 2 + dd - .09], [W / 2 - .09, -D / 2 + .09], [W / 2 - .09, D / 2 - .09], [W / 2 - dd + .09, D / 2 - .09], [W / 2 - dd + .05, -D / 2 + dd - .05]]) add(cyl(.018, .014, .1, 16), sec, m * x, .05, z)
      break
    }
    case 'sofa2': case 'sofa3': if (it.end && it.kind !== 'sofaL') {
      // One end is a low seat with no arm, and the backrest stops short of it.
      const m = it.end === 'left' ? -1 : 1, arm = .16, bk = .2, open = Math.min(.8, W * .22), n = W > 1.9 ? W > 3.45 ? 4 : 3 : 2, sw = (W - arm) / n, bl = W - open, bw = (bl - arm) / n, sd = D - bk - .02, zc = D / 2 - sd / 2 + .005, lean = Math.PI / 2 - .17
      b(main, W - .02, .2, D - .03, 0, .1, 0, .03); b(main, arm, H * .56, D - .01, -m * (W / 2 - arm / 2), .1, 0, .045, .008); b(main, bl - .02, H * .74, bk, -m * open / 2, .12, -D / 2 + bk / 2 + .01, .05, .008); b(main, open, .345, bk, m * (W / 2 - open / 2 - .01), .115, -D / 2 + bk / 2 + .01, .04, .006)
      for (let i = 0; i < n; i++) { const x = m * (-W / 2 + arm + sw * (i + .5)), xb = m * (-W / 2 + arm + bw * (i + .5)); add(seat(sw - .008, .17, sd, i), main, x, .375, zc); for (const y of [.306, .447]) add(piping(sw - .012, sd - .004), main, x, y, zc); add(seat(bw - .016, .16, .42, i + 5), main, xb, .635, -D / 2 + bk + .1, lean); for (const t of [-.066, .066]) add(piping(bw - .02, .416), main, xb, .635 + t * Math.cos(lean), -D / 2 + bk + .1 + t * Math.sin(lean), lean) }
      pillow(surface('wool', it.color3 ?? pal.accent), .46, .44, -m * (W / 2 - arm - .25), .46, -D / 2 + bk + .27, -.3, m * .16); for (const x of [-1, 1]) for (const z of [-1, 1]) add(cyl(.018, .014, .1, 16), sec, x * (W / 2 - .09), .05, z * (D / 2 - .09)); break
    } {
      const L = it.kind === 'sofaL', lf = L && it.side === 'left', dd = L ? Math.min(.95, D * .58) : D, z0 = L ? -D / 2 + dd / 2 : 0, arm = .15, n = W > 1.9 ? 3 : 2, sw = (W - arm * 2) / n, bk = .2
      b(main, W - .02, .2, dd - .03, 0, .1, z0, .03); if (L) b(main, sw + arm - .01, .2, D - dd + .02, (lf ? -1 : 1) * (W / 2 - (sw + arm) / 2 - .01), .1, D / 2 - (D - dd) / 2 - .012, .03)
      for (const s of [-1, 1]) b(main, arm, H * .56, dd - .01, s * (W / 2 - arm / 2), .1, z0, .045, .008)
      b(main, W - .04, H * .74, bk, 0, .12, z0 - dd / 2 + bk / 2 + .01, .05, .008)
      for (let i = 0; i < n; i++) {
        const x = -W / 2 + arm + sw * (i + .5), long = L && i === (lf ? 0 : n - 1), sd = long ? D - bk - .03 : dd - bk - .02
        const zc = (long ? D / 2 : z0 + dd / 2) - sd / 2 + .005; add(seat(sw - .008, .17, sd, i + (it.kind.charCodeAt(4) || 0)), main, x, .375, zc)
        for (const y of [.306, .447]) add(piping(sw - .012, sd - .004), main, x, y, zc)
        // Back cushions are the same filled box, stood up and leaning, so they keep square shoulders.
        const lean = Math.PI / 2 - .17, by = .635, bz = z0 - dd / 2 + bk + .1; add(seat(sw - .016, .16, .42, i + 5), main, x, by, bz, lean)
        for (const t of [-.066, .066]) add(piping(sw - .02, .416), main, x, by + t * Math.cos(lean), bz + t * Math.sin(lean), lean)
      }
      const acc = surface('wool', it.color3 ?? pal.accent)
      pillow(acc, .46, .44, -W / 2 + arm + .25, .46, z0 - dd / 2 + bk + .27, -.3, .16); if (n > 2) pillow(linen, .42, .4, W / 2 - arm - .26, .46, z0 - dd / 2 + bk + .27, -.32, -.2)
      for (const x of [-1, 1]) for (const z of [-1, 1]) add(cyl(.018, .014, .1, 16), sec, x * (W / 2 - .09), .05, z0 + z * (dd / 2 - .09)); break
    }
    case 'table': {
      b(main, W, .032, D, 0, H - .032, 0, .008)
      for (const x of [-1, 1]) { for (const z of [-1, 1]) add(rbox(.045, H - .03, .045, .006), main, x * (W / 2 - .1), (H - .03) / 2, z * (D / 2 - .09)); b(main, .03, .06, D - .2, x * (W / 2 - .1), H - .1, 0) }
      b(main, W - .22, .06, .025, 0, H - .1, 0); break
    }
    case 'tableC': case 'bench': { const l = it.kind === 'bench' ? .075 : .085; b(main, W, .028, D, 0, H - .028, 0, .005); for (const x of [-1, 1]) for (const z of [-1, 1]) b(main, l, H - .028, l, x * (W / 2 - l / 2 - .004), 0, z * (D / 2 - l / 2 - .004), .005); for (const z of [-1, 1]) b(main, W - 2 * l, .07, .022, 0, H - .1, z * (D / 2 - .035), .003); for (const x of [-1, 1]) b(main, .022, .07, D - 2 * l, x * (W / 2 - .035), H - .1, 0, .003); break }
    case 'chairR': {
      // One steam-bent rail runs round the back and forward as arms, on four splayed legs.
      const sh = .44, pt = (t: number): [number, number, number] => { const a = t * Math.PI / 2 * 1.12; return [Math.sin(a) * (W / 2 - .025), H - .02 - .055 * Math.abs(t) ** 2.4, -Math.cos(a) * (D / 2 - .03) + (Math.abs(t) > .9 ? (Math.abs(t) - .9) * .3 : 0)] }
      const C = new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => new THREE.Vector3(...pt((i / 24) * 2 - 1)))), k = `round${W},${D},${H}`; let g = geo.get(k); if (!g) { g = new THREE.TubeGeometry(C, 80, .017, 14); const p = g.attributes.position, u = g.attributes.uv, c = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { const j = Math.floor(i / 15), e = Math.abs(j / 80 * 2 - 1); C.getPointAt(j / 80, c); p.setY(i, c.y + (p.getY(i) - c.y) * (1 + .9 * (1 - e) ** 1.2)); u.setXY(i, u.getY(i) * .1, u.getX(i) * 1.4) } g.computeVertexNormals(); geo.set(k, g) } add(g, sec)
      for (const s of [-1, 1]) add(new THREE.SphereGeometry(.0172, 16, 12), sec, ...pt(s))
      const rod = (p: number[], q: number[], r0: number, r1: number) => { const A = new THREE.Vector3(...p as [number, number, number]), B = new THREE.Vector3(...q as [number, number, number]), o = add(cyl(r1, r0, +A.distanceTo(B).toFixed(4), 18), sec); o.position.copy(A).add(B).multiplyScalar(.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()) }
      for (const s of [-1, 1]) { const f = pt(s * .86), r = pt(s * .34); rod([s * (W / 2 - .03), 0, D / 2 - .03], [f[0] * .97, f[1] - .01, f[2] + .03], .012, .018); rod([s * (W / 2 - .09), 0, -D / 2 + .005], [r[0], r[1] - .02, r[2]], .012, .017); b(sec, .02, .045, D * .62, s * (W / 2 - .055), sh - .06, .01, .006) }
      b(sec, W - .11, .045, .02, 0, sh - .06, D / 2 - .075, .006); b(sec, W - .16, .045, .02, 0, sh - .06, -D / 2 + .09, .006); b(it.fabric || it.color ? main : surface('leather', '#4a2c20'), W - .09, .035, D - .1, 0, sh - .02, .01, .016, .008); break
    }
    case 'drum': { const r = Math.min(W, D) / 2, e = .012, R = r - .05; add(lathe([[R, 0], [R, .03], [r - e, .03], [r, .03 + e], [r, H - e], [r - e * .3, H - e * .3], [r - e, H], [0, H]], `drum${W}|${D}|${H}`), main); break }
    case 'sideR': { const f = plain(it.color2 ?? '#1b1c1e', .55, .2); add(cyl(W / 2, W / 2, .03, 72), f, 0, H - .02); add(cyl(W / 2 - .035, W / 2 - .035, .006, 72), it.color || it.fabric ? main : surface('leather', '#a4613a'), 0, H - .003); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .6; add(cyl(.009, .009, H - .03, 14), f, Math.sin(a) * (W / 2 - .03), (H - .03) / 2, Math.cos(a) * (W / 2 - .03)) } break }
    case 'ottoman': b(main, W, H - .15, D, 0, .15, 0, .05, .018); for (const x of [-1, 1]) for (const z of [-1, 1]) add(cyl(.024, .017, .16, 20), sec, x * (W / 2 - .08), .08, z * (D / 2 - .08)); break
    case 'console': { const f = plain(it.color ?? '#141516', .6), n = Math.max(2, Math.round(W / .6)), g = gloss(it.color ?? '#0b0c0d'), w = (W - .03) / n; b(f, W, .02, D, 0, H - .02, 0, .003); if (it.ajar) { b(f, W - .004, .02, D - .03, 0, .15, -.012, .002); b(f, W - .004, H - .17, .01, 0, .15, -D / 2 + .01, .001); for (let i = 0; i <= n; i += 2) b(f, .018, H - .17, D - .04, clamp(-W / 2 + .015 + w * i, -W / 2 + .011, W / 2 - .011), .15, -.018, .001); if (n % 2) b(f, .018, H - .17, D - .04, W / 2 - .011, .15, -.018, .001) } else b(f, W - .004, H - .17, D - .03, 0, .15, -.012, .002); for (let i = 0; i < n; i++) { const x = -W / 2 + .015 + w * (i + .5), from = G.children.length, side = i % 2 ? -1 : 1; b(g, w - .004, H - .185, .012, x, .155, D / 2 - .016, .001); if (it.ajar) swing(from, x - side * w / 2, D / 2 - .01, -side * AJAR) } for (const x of [-1, 1]) for (const z of [-1, 1]) b(f, .025, .16, .025, x * (W / 2 - .02), 0, z * (D / 2 - .025), .002); break }
    case 'purifier': { const w = plain(it.color ?? '#eceded', .35), R = W / 2; add(cyl(R, R * .96, H * .36, 64), w, 0, .02 + H * .18); add(cyl(R * .9, R * .9, .025, 64), dark, 0, H * .36 + .032); add(cyl(R, R, .018, 64), plain('#4d5254', .5), 0, H * .36 + .055); add(cyl(R * .9, R * .9, .02, 64), dark, 0, H * .36 + .075); add(cyl(R * .97, R * .97, H * .38, 64), w, 0, H * .36 + .085 + H * .19); const t = new THREE.Group(); t.position.set(0, H - .1, .01); t.rotation.x = .5; for (const [r, h, y, m] of [[R * .86, .085, 0, w], [R * .78, .004, .044, dark], [R * .42, .006, .047, gloss('#2b2f31')]] as [number, number, number, THREE.Material][]) { const q = new THREE.Mesh(cyl(r, r, h, 64), m); q.position.y = y; q.castShadow = q.receiveShadow = true; t.add(q) } G.add(t); break }
    case 'gas': { b(gap, W - .01, .1, D - .1, 0, 0, -.02); cab(Math.max(1, Math.round(W / .45)), [1], .1, H - .12, W, 0, D, 'h'); b(sec, W, .02, D + .015, 0, H - .02, .008, .003); b(gloss('#0c0d0f'), W * .86, .008, D * .74, 0, H, .01, .003); const bk = plain('#1b1c1e', .6, .3); for (const x of [-1, 1]) { const X = x * W * .24; add(cyl(.05, .055, .018, 40), bk, X, H + .017); add(cyl(.028, .03, .014, 32), plain('#8a8478', .4, .7), X, H + .03); for (let i = 0; i < 4; i++) { const o = add(rbox(.11, .012, .012, .003), bk, X + Math.cos(i * Math.PI / 2) * .075, H + .04, Math.sin(i * Math.PI / 2) * .075); o.rotation.y = -i * Math.PI / 2; b(bk, .012, .04, .012, X + Math.cos(i * Math.PI / 2) * .125, H + .005, Math.sin(i * Math.PI / 2) * .125, .002) } add(cyl(.017, .019, .022, 24), metal, x * W * .07, H + .018, D * .28) } break }
    case 'hood': { const st = plain('#c3c5c6', .28, .85); b(gloss('#0c0d0f'), W, .045, D, 0, 0, 0, .006); b(st, W * .3, H - .045, D * .55, 0, .045, -D * .2, .002); break }
    case 'counter': { const [l, r] = bends({ ...it, curve: it.curve ?? 'right', bend: it.bend ?? 14 }).map(v => v / 100); add(plank(W - .03, D - .03, l, r, 0, W - .03, 0, H - .02, 0, -(D - .03) / 2, true), main); add(plank(W, D, l, r, 0, W, H - .02, H, 0, -D / 2, false), sec); break }
    case 'monitor': b(dark, W, .4, .02, 0, H - .4, 0, .005); add(new THREE.PlaneGeometry(W - .014, .386), gloss('#08090b'), 0, H - .2, .0106); b(dark, .05, H - .1, .02, 0, .01, -.03, .003); b(dark, .24, .01, D, 0, 0, -.01, .003); break
    case 'bells': {
      // Three plaster bells hung in a row from a black ceiling bar, each with a clear bulb.
      const bk = plain(it.color2 ?? '#141517', .5, .2), sh = plain(it.color ?? '#cfccc5', .85), n = Math.max(1, Math.round(W / .32)), R = .078; b(bk, W, .035, .05, 0, H - .035, 0, .003)
      const L: [number, number][] = [[.012, .158], [.03, .157], [.05, .15], [.065, .135], [.074, .11], [R, .07], [R + .001, 0], [R - .004, 0], [R - .006, .07], [.068, .108], [.058, .131], [.04, .146], [.012, .15]]
      for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * Math.min(.3, (W - .12) / Math.max(1, n - 1)); add(lathe(L, 'bell'), sh, x, .045); add(cyl(.0025, .0025, H - .3, 10), bk, x, .265 + (H - .3) / 2); add(cyl(.02, .022, .03, 28), bk, x, .213); const t = add(new THREE.TorusGeometry(.036, .0045, 10, 40), bk, x, .24); t.scale.z = 3.4; add(cyl(.014, .014, .05, 20), bk, x, .125); add(new THREE.SphereGeometry(.032, 28, 20), glow, x, .062) }
      break
    }
    case 'tableR': add(cyl(W / 2, W / 2 - .012, .03, 72), main, 0, H - .015); add(cyl(.045, .06, H - .05, 32), main, 0, H / 2); add(lathe([[0, .03], [.08, .03], [W * .28, .012], [W * .28, 0], [0, 0]], 'base' + W), sec); break
    case 'chair': {
      // Bentwood dining chair: tapered round legs, padded seat, one steam-bent rail wrapping the back.
      const sh = H * .56, lx = W / 2 - .035, zf = D / 2 - .045, zb = -D / 2 + .07; for (const x of [-1, 1]) { add(cyl(.0165, .011, sh, 20), sec, x * lx, sh / 2, zf, .03, 0, x * .035); const g = add(cyl(.0125, .0155, H * .93, 20), sec, x * lx, H * .465, zb, -.055, 0, x * .03); void g }
      for (const z of [zf, zb]) b(sec, lx * 2 - .02, .04, .018, 0, sh - .055, z, .004); for (const x of [-1, 1]) b(sec, .018, .04, zf - zb, x * lx, sh - .055, (zf + zb) / 2, .004); b(main, W - .025, .045, D - .09, 0, sh - .015, .015, .02, .01)
      const k = `rail${W},${D}`; let g = geo.get(k); if (!g) { const N = 48, pts: [number, number][] = []; for (let i = 0; i <= N; i++) { const a = ((i / N) * 2 - 1) * 1.72; pts.push([Math.sin(a) * (W / 2 - .005), -Math.cos(a) * .15]) } const pos: number[] = [], uv: number[] = [], ix: number[] = [], S = 16; pts.forEach(([x, z], i) => { const p = pts[Math.max(0, i - 1)], q = pts[Math.min(N, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l, e = Math.abs(i / N * 2 - 1), hh = .046 * (1 - .55 * e * e), tk = .011 * Math.min(1, (1 - e) * 14 + .15); for (let s = 0; s <= S; s++) { const a = (s / S) * Math.PI * 2, c = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), .6), d = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), .6); pos.push(x + nx * c * tk, d * hh, z + nz * c * tk); uv.push(d * hh, i / N * .9) } }); for (let i = 0; i < N; i++) for (let s = 0; s < S; s++) { const a = i * (S + 1) + s, b2 = a + S + 1; ix.push(a, a + 1, b2, a + 1, b2 + 1, b2) } g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); geo.set(k, g) }
      const r = add(g, sec, 0, H * .945, -D / 2 + .165); r.rotation.x = -.06; break
    }
    case 'stool': add(rbox(W, .06, D, .028, .012), main, 0, H - .03); legs(sec, H - .05, .06, .06, .011); b(sec, W - .1, .012, .012, 0, .22, D / 2 - .06); b(sec, W - .1, .012, .012, 0, .22, -D / 2 + .06); break
    case 'cot': { for (const x of [-1, 1]) for (const z of [-1, 1]) b(main, .045, H, .045, x * (W / 2 - .023), 0, z * (D / 2 - .023), .006); for (const z of [-1, 1]) { for (const y of [.22, H - .06]) b(main, W - .09, .05, .028, 0, y, z * (D / 2 - .023), .005); const n = Math.round(W / .085); for (let i = 1; i < n; i++) b(main, .028, H - .3, .014, -W / 2 + (W * i) / n, .25, z * (D / 2 - .023), .003) } for (const x of [-1, 1]) { for (const y of [.22, H - .06]) b(main, .028, .05, D - .09, x * (W / 2 - .023), y, 0, .005); const n = Math.round(D / .085); for (let i = 1; i < n; i++) b(main, .014, H - .3, .028, x * (W / 2 - .023), .25, -D / 2 + (D * i) / n, .003) } b(linen, W - .1, .1, D - .1, 0, .26, 0, .03); break }
    case 'swivel': { const k = `shell${W}`; let g = geo.get(k); if (!g) { g = new THREE.PlaneGeometry(1, 1, 24, 32); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, v = p.getY(i) + .5, a = Math.max(0, (v - .42) / .58), wd = (W / 2) * (1 - .3 * Math.max(0, v - .7)) * (1 - .12 * (1 - v)), c = Math.sin(Math.min(1, v / .5) * Math.PI / 2); p.setXYZ(i, u * wd * Math.sqrt(1 - .18 * (Math.abs(2 * v - 1) ** 6)), a * a * .06 + Math.max(0, a - .1) * .33 + .05 * u * u * c, .2 - v * .52 + a * a * .12 + (a > .15 ? u * u * .1 * a : 0)) } g.computeVertexNormals(); geo.set(k, g) } const m = surface('leather', it.color ?? '#b9b09f', { side: THREE.DoubleSide }); add(g, m, 0, H - .36, 0); const cr = plain('#b9bcbe', .22, .9); add(cyl(.028, .028, H - .4, 28), cr, 0, (H - .4) / 2, 0); add(cyl(.2, .21, .016, 56), cr, 0, .009); add(new THREE.TorusGeometry(.13, .009, 12, 44, Math.PI * 1.3), cr, 0, .24, .06, Math.PI / 2, 0, -.5); break }
    case 'sideA': add(cyl(W / 2, W / 2, .018, 64), main, 0, H - .009); add(cyl(W * .31, W * .32, H * .44, 56), main, 0, H - .05 - H * .22); add(cyl(W * .32, W * .33, H * .44, 56), plain('#77797a', .6, .2), 0, .03 + H * .22); add(cyl(W * .34, W * .36, .03, 56), main, 0, .015); add(cyl(W * .27, W * .3, .04, 48), dark, 0, H - .035); break
    case 'vanityS': { const st = plain(it.color ?? '#ecebe6', .35), n = 1; void n; const bw = Math.min(.5, W * .56), bd = D * .58, y = H - .16; b(st, W, .16, (D - bd) / 2, 0, y, -D / 2 + (D - bd) / 4, .004); b(st, W, .16, (D - bd) / 2, 0, y, D / 2 - (D - bd) / 4, .004); for (const x of [-1, 1]) b(st, (W - bw) / 2, .16, bd + .002, x * (W / 2 - (W - bw) / 4), y, 0, .002); b(white, bw + .002, .02, bd + .002, 0, y + .03, 0, .002); add(cyl(.02, .02, .004, 24), metal, 0, y + .053); b(st, W, .1, D * .82, 0, .3, -D * .09, .004); for (const x of [-1, 1]) b(dark, .022, .33, .022, x * (W / 2 - .03), H - .47, -D / 2 + .05, .002); add(cyl(.021, .023, .11, 24), metal, 0, H + .055, -D / 2 + .06); b(metal, .026, .018, .13, 0, H + .07, -D / 2 + .12, .006); b(metal, .02, .012, .09, 0, H + .115, -D / 2 + .08, .004); break }
    case 'mirrorbox': { b(main, W, H, D - .006, 0, 0, -.003, .002); const n = W > .8 ? 2 : 1; for (let i = 0; i < n; i++) add(new THREE.PlaneGeometry(W / n - .004, H - .004), mirror(), -W / 2 + (W / n) * (i + .5), H / 2, D / 2 - .002); break }
    case 'bathS': {
      const t = tiled(it.color ?? '#8c867f'), rim = .07; b(t, W, H - .035, .03, 0, 0, D / 2 - .015, .001); for (const z of [-1, 1]) b(white, W, .035, rim, 0, H - .035, z * (D / 2 - rim / 2), .008); for (const x of [-1, 1]) b(white, rim, .035, D - rim * 2 + .004, x * (W / 2 - rim / 2), H - .035, 0, .006)
      const k = `tub${W},${D},${H}`; let g = geo.get(k); if (!g) { g = new THREE.PlaneGeometry(1, 1, 48, 32); g.rotateX(-Math.PI / 2); const p = g.attributes.position, a = W / 2 - rim + .004, c = D / 2 - rim + .004; for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, v = p.getZ(i) * 2, e = Math.max(Math.abs(u) ** 5, Math.abs(v) ** 5, (Math.abs(u) ** 6 + Math.abs(v) ** 6) / 1.6), y = Math.min(1, e); p.setXYZ(i, u * a, H - .02 - .4 * (1 - y ** 2.2), v * c) } g.computeVertexNormals(); geo.set(k, g) } add(g, white)
      const gl = glass(), sw = Math.min(.72, W * .5); b(gl, sw, 1.42, .008, -W / 2 + sw / 2, H, D / 2 - .035, .001).castShadow = false
      const cr = plain('#c9ccce', .15, 1), X = -W / 2; for (const [r, h, y] of [[.011, 1.1, .95]]) add(cyl(r, r, h, 18), cr, X + .05, y + h / 2, 0); add(cyl(.011, .011, .34, 18), cr, X + .22, 2.04, 0, 0, 0, Math.PI / 2); add(cyl(.115, .115, .014, 48), cr, X + .38, 2.0, 0); b(cr, .05, .045, .24, X + .045, .92, 0, .012); b(cr, .16, .02, .03, X + .12, .925, 0, .006); add(cyl(.045, .03, .02, 32), cr, X + .12, 1.62, .1, 0, 0, .5); add(cyl(.011, .013, .17, 16), cr, X + .07, 1.56, .1, 0, 0, -.6); break
    }
    case 'bedK': case 'bedQ': case 'bedS': case 'bedU': {
      const hb = .06, z0 = hb / 2
      // Timber frame and panelled headboard, mattress, then loose bedding.
      if (it.kind === 'bedU') {
        const hd = surface('leather', it.color3 ?? '#4a4e52'), n = Math.max(2, Math.round((W + .1) / .42)), cw = (W + .1) / n, y0 = .28, rh = (H - y0) / 3; b(hd, W + .06, .24, D - .06, 0, .09, .03, .03, .006); b(hd, W + .1, H - .06, .07, 0, .06, -D / 2 + .035, .02)
        for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) b(hd, cw - .002, rh - .002, .06, -(W + .1) / 2 + cw * (i + .5), y0 + rh * k, -D / 2 + .085, .024, .006); for (const x of [-1, 1]) for (const z of [-1, 1]) add(cyl(.028, .018, .1, 20), dark, x * (W / 2 - .1), .05, z * (D / 2 - .14))
      } else {
      b(wood, W, .13, D - hb, 0, .16, z0, .008); for (const x of [-1, 1]) for (const z of [-1, 1]) b(wood, .06, .17, .06, x * (W / 2 - .05), 0, z * (D / 2 - .06) + (z > 0 ? 0 : hb), .006)
      b(wood, W + .06, H - .2, .03, 0, .2, -D / 2 + .02, .006); for (const x of [-1, 1]) b(wood, .06, H, hb, x * (W / 2 + .03), 0, -D / 2 + hb / 2, .008); b(wood, W + .12, .05, hb, 0, H - .05, -D / 2 + hb / 2, .008) }
      // Mattress, pillows, duvet and throw were dropped as real cloth in Blender (tools/bed.py), one set for each size.
      bedding(main); break
    }
    case 'night': cab(1, [1, 1], .1, H - .1); legs(sec, .1, .05, .06, .01); break
    case 'made': {
      const m = sane(it.make), S = { w: it.w, d: it.d, h: it.h }, { P, runs } = stands(m, S), X = (x: number) => (x - it.w / 2) / 100, y = (v: number) => v / 100, t = BOARD / 100, shut = P.boxes.some(q => SHUT(q.is)), F = shut ? .02 : 0, bd = D - F, bz = -F / 2, zf = D / 2 - .01
      // Rounded ends: boards, fronts, base and handles all follow the same curve.
      const [al, ar] = arcs(it, m).map(v => v / 100), arc = al > 0 || ar > 0, fz = (x: number) => front(W, D, al, ar, x), inBend = (x0: number, x1: number) => al > 0 && x0 < -W / 2 + al - .001 || ar > 0 && x1 > W / 2 - ar + .001
      const board = (mt: THREE.Material, x0: number, x1: number, y0: number, th: number, q: number) => add(plank(W, D, al, ar, x0 + W / 2, x1 + W / 2, y0, y0 + th, q, -D / 2 + .001, false), mt)
      const face = m.front === 'paint' ? plain(it.color3 ?? '#efeeeb', .5) : m.front === 'wood' ? roleMat('wood', it.color3 ?? col('wood')) : main, inside = plain('#1b1a19', .95)
      const lid = it.slab && topped(it) ? slabMat(it.slab, it.slabc ?? '#77736e') : main; const hung = (q: { is: string }) => q.is === 'gap' || !!m.flat && q.is === 'tv'
      if (m.flat) m.cols.forEach((c, i) => { if (c.cells[0].is === 'tv') return; const x0 = X(P.xs[i]), x1 = X(P.xs[i + 1]); arc ? board(lid, x0, x1, y(P.y1), y(P.top), 0) : b(lid, x1 - x0, y(P.top), D, (x0 + x1) / 2, y(P.y1), 0, .003) }); else if (arc) board(lid, -W / 2, W / 2, y(P.y1), y(P.top), 0); else b(lid, W, y(P.top), D, 0, y(P.y1), 0, .003)
      for (const u of uprights(m, S)) if (arc && inBend(X(u.x) - t / 2, X(u.x) + t / 2)) { const e = Math.min(fz(X(u.x) - t / 2 + .0001), fz(X(u.x) + t / 2 - .0001)), end = u.x < 1 || u.x > it.w - 1, dd = (end ? D / 2 - (u.x < 1 ? al : ar) : e - F) + D / 2; if (dd > .02) b(main, t, y(u.y1 - u.y0), dd, X(u.x), y(u.y0), -D / 2 + dd / 2, .0015) } else b(main, t, y(u.y1 - u.y0), bd - .001, X(u.x), y(u.y0), bz, .0015)
      for (const q of P.boxes) {
        const l = q.x0 < .01 ? t : t / 2, r = q.x1 > it.w - .01 ? t : t / 2, iw = y(q.x1 - q.x0) - l - r, cx = X((q.x0 + q.x1) / 2) + (l - r) / 2, h = y(q.y1 - q.y0), low = y(q.y0), fw = y(q.x1 - q.x0), fx = X((q.x0 + q.x1) / 2), under = P.boxes.find(o => o.c === q.c && o.k === q.k + 1); if (iw < .01) continue
        if (!hung(q) && !(q.is === 'hidden' && !under) || under && !hung(under)) { if (arc && inBend(cx - iw / 2, cx + iw / 2)) board(main, al && q.c === 0 ? -W / 2 : cx - iw / 2, ar && q.c === m.cols.length - 1 ? W / 2 : cx + iw / 2, low, t, F + .001); else b(main, iw, t, bd - .002, cx, low, bz, .001) }
        if (q.is === 'gap') continue
        if (m.flat && q.is === 'tv') {
          // One calm panel, with fine joints, a television flat on it and a light tucked under its edge.
          const top = y(q.y1) >= y(P.y1) - .001 ? y(it.h) : low + h, ph = top - low, pz = -D / 2 + .001, n = Math.max(1, Math.round(fw / .95)); for (let i = 0; i < n; i++) b(main, fw / n - .003, ph, .045, fx - fw / 2 + fw / n * (i + .5), low, pz + .0225, .001)
          b(glow, fw - .1, .004, .014, fx, low - .003, pz + .024, .001); add(new THREE.PlaneGeometry(fw - .06, .26), wash(), fx, low - .133, pz + .006); Object.assign(G.children[G.children.length - 1], { castShadow: false, receiveShadow: false }); const k = Math.min(fw - .4, (ph - .3) * 1.745), tw = [1.89, 1.66, 1.45, 1.23, 1.11, .96].find(v => v <= k) ?? Math.max(.2, k), th = tw / 1.745, ty = clamp(1.16 - th / 2, low + .1, Math.max(low + .1, top - th - .1))
          b(dark, tw, th, .03, fx, ty, pz + .065, .005); add(new THREE.PlaneGeometry(tw - .012, th - .012), gloss('#08090b'), fx, ty + th / 2, pz + .0812); continue
        }
        if (q.is === 'hidden') {
          // A way through: nothing behind it, and panels that swing clear of the door they hide.
          const lo = under ? low : 0, hh = y(q.y1) - lo, dw = fw / q.n; for (let i = 0; i < q.n; i++) { const s = (q.n > 1 ? i >= q.n / 2 : m.flip) ? -1 : 1, hx = q.n > 1 ? fx - fw / 2 + dw * (s < 0 ? i + 1 : i) : fx - s * fw / 2, a = m.ajar ? 1.75 : 0; add(rbox(dw - .003, hh - .014, .02, .0015), face, hx + s * Math.cos(a) * dw / 2, lo + .012 + (hh - .014) / 2, zf + Math.sin(a) * dw / 2, 0, -s * a) } continue
        }
        if (!(m.airy && (q.is === 'open' || q.is === 'rail'))) { const k = q.is === 'tv' ? .03 : .008 /* clear of a finish on the wall behind */; b(main, iw, h, k, cx, low, -D / 2 + .001 + k / 2, .001) }
        if (q.is === 'tv') { const k = Math.min(iw - .12, (h - .16) * 1.745), tw = [1.89, 1.66, 1.45, 1.23, 1.11, .96].find(v => v <= k) ?? Math.max(.2, k), th = tw / 1.745; b(dark, tw, th, .03, cx, low + t + (h - t - th) / 2, -D / 2 + .035, .005); add(new THREE.PlaneGeometry(tw - .012, th - .012), gloss('#08090b'), cx, low + t + (h - t) / 2, -D / 2 + .0506) }
        const boards = q.is === 'open' ? q.n : q.is === 'glass' || q.is === 'door' && it.ajar ? Math.max(0, Math.round((q.y1 - q.y0) / 35) - 1) : 0; for (let i = 1; i <= boards; i++) if (arc && inBend(cx - iw / 2, cx + iw / 2)) board(main, cx - iw / 2, cx + iw / 2, low + t + (h - t) * i / (boards + 1) - .008, .016, F + .008); else b(main, iw, .016, bd - .03, cx, low + t + (h - t) * i / (boards + 1) - .008, bz - .008, .001)
        if (q.is === 'open' && q.lit) b(glow, iw - .06, .004, .014, cx, low + h - .006, D / 2 - .06, .001)
        if (q.is === 'rail') { const ry = low + h - Math.min(.09, h * .3); add(cyl(.0125, .0125, iw, 20), metal, cx, ry, bz, 0, 0, Math.PI / 2) }
        const bow = arc && inBend(fx - fw / 2, fx + fw / 2)
        if ((q.is === 'door' || q.is === 'drawer') && !bow && !it.ajar) b(inside, iw, Math.max(.01, h - t - .002), .006, cx, low + t, D / 2 - .025, .001)
        const pull = (x: number, py: number, up: boolean, s: number) => { const was = G.children.length; if (m.pull === 'line') up ? b(sec, .012, s, .004, x, py - s / 2, D / 2, .001) : b(sec, s, .012, .004, x, py, D / 2, .001); if (m.pull === 'bar') b(sec, up ? .01 : s, up ? s : .01, .012, x, up ? py - s / 2 : py - .005, D / 2 + .02, .003), [-1, 1].forEach(e => b(sec, .008, .008, .018, up ? x : x + e * s * .38, up ? py + e * s * .38 - .004 : py - .004, D / 2 + .008, .001)); if (m.pull === 'knob') add(new THREE.SphereGeometry(.013, 24, 16), sec, x, py, D / 2 + .018), add(cyl(.005, .007, .014, 16), sec, x, py, D / 2 + .005, Math.PI / 2); if (bow) { const e = .0005, a = Math.atan2(fz(x - e) - fz(x + e), 2 * e), c = Math.cos(a), n = Math.sin(a), z0 = fz(x); for (const o of G.children.slice(was)) { const dx = o.position.x - x, dz = o.position.z - D / 2; o.position.x = x + dx * c + dz * n; o.position.z = z0 - dx * n + dz * c; o.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a)) } } }
        if (q.is === 'drawer') for (let i = 0; i < q.n; i++) { const dh = h / q.n, dy = low + dh * i, from = G.children.length; if (bow) add(bent(W, D, al, ar, fx - fw / 2 + W / 2 + .0015, fx + fw / 2 + W / 2 - .0015, dy + .0015, dy + dh - .0015, .02), face); else b(face, fw - .003, dh - .003, .02, fx, dy + .0015, zf, .0015); m.pull === 'line' ? pull(fx, dy + dh - .0135, false, fw - .004) : pull(fx, dy + dh - Math.min(.05, dh / 2), false, Math.min(.22, fw * .4)); if (it.ajar) { if (!bow) tray(main, iw - .02, Math.max(.03, dh * .6), D - .06, cx, dy + (i ? .012 : t + .004), -.02); const out = (D - .06) * (.7 - .5 * i / q.n); for (const o of G.children.slice(from)) o.position.z += out } }
        if (q.is === 'door' || q.is === 'glass') for (let i = 0; i < q.n; i++) {
          const dw = fw / q.n, x = fx - fw / 2 + dw * (i + .5), from = G.children.length, side = q.n === 1 ? (ar && !al && inBend(fx, fx + fw / 2) ? -1 : 1) * (q.flip ? -1 : 1) : i % 2 ? -1 : 1, fr = Math.min(.045, dw * .2, h * .2)
          if (arc && inBend(x - dw / 2, x + dw / 2)) add(bent(W, D, al, ar, x - dw / 2 + W / 2 + .0015, x + dw / 2 + W / 2 - .0015, low + .0015, low + h - .0015, q.is === 'door' ? .02 : .006), q.is === 'door' ? face : glass()), q.is === 'glass' && [low + .0015, low + h - .0415].forEach(e => add(bent(W, D, al, ar, x - dw / 2 + W / 2 + .0015, x + dw / 2 + W / 2 - .0015, e, e + .04, .02), face))
          else if (q.is === 'door') b(face, dw - .003, h - .003, .02, x, low + .0015, zf, .0015)
          else { for (const e of [-1, 1]) b(face, fr, h - .003, .02, x + e * (dw / 2 - fr / 2 - .0015), low + .0015, zf, .0015), b(face, dw - .003 - fr * 2, fr, .02, x, e < 0 ? low + .0015 : low + h - .0015 - fr, zf, .0015); add(new THREE.PlaneGeometry(dw - fr * 2, h - fr * 2), glass(), x, low + h / 2, zf) }
          if (m.pull === 'line') pull(x + side * (dw / 2 - .0075), h > 1.2 ? Math.min(low + h - .5, Math.max(low + .5, 1.05)) : low + h / 2, true, h > 1.2 ? .95 : h - .006); else pull(x + side * (dw / 2 - Math.min(.035, dw * .2)), h > 1.2 ? Math.min(low + h - .15, Math.max(low + .15, 1.02)) : low + h * (low > 1.1 ? .25 : .7), true, Math.min(.2, h * .35))
          if (it.ajar) { const hx = x - side * dw / 2; swing(from, hx, arc ? fz(clamp(hx, -W / 2 + .001, W / 2 - .001)) : D / 2, -side * AJAR) }
        }
      }
      for (const r of runs) {
        const fh = y(r.foot), low = r.foot <= P.lift + .01; if (fh < .005 || m.flat && !low) continue // hung on the wall
        if (low && m.base === 'plinth') { if (arc) { add(plank(W, D, al, ar, y(r.x0) + .012, y(r.x1) - .012, 0, fh, .035, -D / 2 + .01, false), gap); continue } b(gap, y(r.x1 - r.x0) - .02, fh, D - .06, X((r.x0 + r.x1) / 2), 0, -.02, .001); continue }
        const at = [...(r.left ? [r.x0] : []), ...(r.right ? [r.x1] : [])], tall = fh > .35, th = tall ? .045 : .024, inn = tall ? th / 2 + .012 : Math.min(.05, y(r.x1 - r.x0) / 4)
        if (m.base !== 'legs') { for (const x of at) b(main, t, fh, bd, X(x) + (x === r.x0 ? t / 2 : -t / 2), 0, bz, .0015); continue }
        const xs = at.map(x => X(x) + (x === r.x0 ? inn + (r.x0 < .01 ? al * .4 : 0) : -inn - (r.x1 > it.w - .01 ? ar * .4 : 0))); if (low && r.x1 - r.x0 > 150) xs.push(X((r.x0 + r.x1) / 2))
        for (const x of xs) for (const z of [-1, 1]) if (arc && z > 0) { const zz = Math.min(D / 2, fz(x)) - (tall ? th / 2 + .012 : Math.min(.05, D / 4)); tall ? b(sec, th, fh, th, x, 0, zz, .003) : add(cyl(th / 2, th * .38, fh, 20), sec, x, fh / 2, zz) } else tall ? b(sec, th, fh, th, x, 0, z * (D / 2 - th / 2 - .012), .003) : add(cyl(th / 2, th * .38, fh, 20), sec, x, fh / 2, z * (D / 2 - Math.min(.05, D / 4)))
      }
      break
    }
    case 'dresser': cab(2, [1.2, 1.1, 1], .1, H - .1); legs(sec, .1, .07, .07, .012); break
    case 'sideboard': cab(Math.max(2, Math.round(W / .45)), [1], .14, H - .14, W, 0, D, 'v'); legs(sec, .14, .12, .08, .012); break
    case 'wardrobe': { b(gap, W - .04, .08, D - .08, 0, 0, -.02); cab(Math.max(1, Math.round(W / .48)), H > 2.3 ? [2.05, H - 2.13] : [1], .08, H - .08, W, 0, D, 'v'); break }
    case 'tall': b(gap, W - .02, .1, D - .08, 0, 0, -.02); cab(it.doors ?? 1, [1.3, .85], .1, H - .1, W, 0, D, 'v'); break
    case 'base': case 'sink': case 'hob': case 'island': {
      const isl = it.kind === 'island'; b(gap, W - .01, .1, D - .1, 0, 0, -.02)
      if (it.kind === 'hob') { if (it.plain) cab(1, [1, 1], .1, H - .13, W, 0, D, 'none'); else { cab(1, [.24, 1], .1, H - .13, W, 0, D, 'none'); b(dark, W - .1, .5, .016, 0, .26, D / 2 + .002, .004); b(metal, W - .22, .014, .02, 0, .7, D / 2 + .03, .006) } b(gloss('#0c0d0f'), W * .86, .008, D * .78, 0, H, .01, .003); for (const [x, z, r] of [[-.17, .1, .09], [.17, .1, .07], [-.17, -.12, .07], [.17, -.12, .09]]) add(new THREE.RingGeometry(r - .004, r, 48), plain('#55585c', .4), x * W / .8, H + .0086, z, -Math.PI / 2) }
      else if (it.doors === 3) cab(1, [1, 1], .1, H - .13, W, 0, D, 'h')
      else cab(Math.max(1, Math.round(W / .45)), it.kind === 'base' ? [1, .32] : [1], .1, H - .13, W, 0, D, 'h')
      b(sec, W, .03, D + (isl ? .06 : .015), 0, H - .03, .008, .004)
      if (it.kind === 'sink') { b(plain('#a9adb0', .25, .9), W * .62, .006, D * .66, 0, H - .001, .02, .002); b(plain('#6d7174', .35, .8), W * .56, .004, D * .56, 0, H + .003, .02, .002); add(cyl(.014, .016, .28, 20), metal, 0, H + .14, -D / 2 + .09); add(cyl(.011, .011, .19, 16), metal, 0, H + .275, -D / 2 + .18, Math.PI / 2) }
      break
    }
    case 'upper': cab(it.doors ?? Math.max(1, Math.round(W / .45)), [1], 0, H, W, 0, D, 'none'); break
    case 'fridge': { if (it.color) { const g = gloss(it.color); b(plain('#1a1b1d', .5), W - .01, H - .01, .01, 0, .005, D / 2 - .052); b(plain(it.color, .5), W, H, D - .05, 0, 0, -.025, .006); for (const [y, h] of [[.03, .24], [.275, .1], [.38, .615]]) b(g, W - .004, H * h - .004, .045, 0, H * y, D / 2 - .025, .004); break } const s = plain('#b9bcbe', .3, .75); b(plain('#707376', .5, .4), W, H, D - .05, 0, 0, -.025, .01); b(s, W - .004, H * .64, .05, 0, H * .355, D / 2 - .025, .012); b(s, W - .004, H * .34, .05, 0, .01, D / 2 - .025, .012); for (const [y, h] of [[H * .42, .5], [H * .12, .34]]) b(metal, .016, h, .03, -W / 2 + .05, y, D / 2 + .02, .007); break }
    case 'db': { const c = plain(it.color ?? '#e4e3df', .45, .1), n = W > 1 ? 2 : 1, w = (W - .03) / n, T = H > 1.5; b(c, W, H, D - .02, 0, 0, -.01, .004); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * w; b(gap, w - .004, H - .03, .004, x, .015, D / 2 - .019, .001); b(c, w - .012, H - .038, .014, x, .019, D / 2 - .01, .003); b(metal, .022, .07, .01, x + (n > 1 && !i ? 1 : n > 1 ? -1 : 1) * (w / 2 - .045), T ? 1.05 : H * .46, D / 2, .003) } const y = T ? 1.5 : H * .72, sg = add(new THREE.CylinderGeometry(.045, .045, .002, 3), plain('#e9b91f', .5), 0, y, D / 2 - .001, Math.PI / 2); sg.rotation.y = Math.PI; break }
    case 'toilet': { b(white, W * .94, .36, .17, 0, .42, -D / 2 + .09, .035); add(lathe([[0, 0], [.105, 0], [.1, .12], [.14, .28], [.185, .39], [.185, .405], [0, .405]], 'wc'), white, 0, 0, .1).scale.set(W / .38, 1, 1.18); b(white, W * .62, .39, D * .5, 0, 0, -D / 2 + D * .25, .05); const lid = add(cyl(.186, .182, .024, 48), white, 0, .42, .1); lid.scale.set(W / .38, 1, 1.18); add(cyl(.02, .02, .008, 24), metal, 0, .784, -D / 2 + .09); break }
    case 'vanity': cab(W > .7 ? 2 : 1, [1], .32, H - .5, W, 0, D, 'h'); b(sec, W, .025, D, 0, H - .18, 0, .004); add(lathe([[0, .01], [.11, .01], [.185, .1], [.2, .125], [.195, .127], [.175, .1], [.1, .028], [0, .026]], 'basin'), white, 0, H - .155, .03).scale.set(Math.min(1.15, W / .5), 1, .9); add(cyl(.013, .015, .26, 20), metal, 0, H - .03, -D / 2 + .05); add(cyl(.01, .01, .13, 16), metal, 0, H + .09, -D / 2 + .11, Math.PI / 2); break
    case 'shower': { const gl = glass(); b(plain('#e9e8e5', .4), W, .03, D, 0, 0, 0, .008); for (const [w, d, x, z] of [[W, .008, 0, D / 2 - .004], [.008, D, W / 2 - .004, 0]].slice(it.side === 'right' ? 1 : 0, it.side === 'left' ? 1 : 2)) { b(gl, w, H - .05, d, x, .03, z, .001).castShadow = false; b(main, Math.max(w, .014), .014, Math.max(d, .014), x, H - .02, z, .002) } add(cyl(.01, .01, 1.15, 16), main, 0, 1.45, -D / 2 + .05); add(cyl(.11, .11, .01, 40), main, 0, 2.0, -D / 2 + .25); add(cyl(.009, .009, .22, 16), main, 0, 2.02, -D / 2 + .15, Math.PI / 2); b(main, .24, .04, .05, 0, .98, -D / 2 + .04, .01); break }
    case 'bath': { b(white, W, H, .06, 0, 0, D / 2 - .03, .025); b(white, W, H, .06, 0, 0, -D / 2 + .03, .025); b(white, .08, H, D, -W / 2 + .04, 0, 0, .025); b(white, .08, H, D, W / 2 - .04, 0, 0, .025); b(white, W - .1, .14, D - .08, 0, 0, 0, .02); add(cyl(.014, .014, .2, 16), metal, W / 2 - .06, H + .1, 0); break }
    case 'mirror': b(sec, W, H, .018, 0, 0, -D / 2 + .012, .006); add(new THREE.PlaneGeometry(W - .02, H - .02), mirror(), 0, H / 2, -D / 2 + .0225); break
    // Hotel pieces: glass-fronted wardrobe with lights and clothes, wine cabinet, waterfall island, stone wall, upholstered bar stool, lit ring.
    case 'winebar': {
      const br = plain('#7d654b', .34, .75), inn = plain(it.color2 ?? '#a3978a', .7), n = Math.max(2, Math.round(W / .55)), lo = .9, hi = 1.42, t = .02, dr = (y0: number, y1: number) => { for (let i = 0; i < n; i++) b(main, W / n - .003, y1 - y0 - .003, .02, -W / 2 + W / n * (i + .5), y0 + .0015, D / 2 - .01, .002) }
      b(gap, W - .02, .08, D - .06, 0, 0, -.02); b(main, W, lo - .08, D - .022, 0, .08, -.011, .001); b(main, W, H - hi, D - .022, 0, hi, -.011, .001); dr(.08, lo - .03); dr(hi, H); b(slabMat('marble', '#f0eeea'), W, .03, D, 0, lo - .03, 0, .002)
      b(inn, W - t * 2, hi - lo, .02, 0, lo, -D / 2 + .012, .001); for (const q of [-1, 1]) b(main, t, hi - lo, D, q * (W / 2 - t / 2), lo, 0, .001); b(glow, W - .08, .005, .014, 0, hi - .006, -D / 2 + .05, .001); b(br, W - t * 2, .008, .008, 0, hi - .004, D / 2 - .006, .001)
      const cup = lathe([[0, 0], [.034, .002], [.034, .006], [.004, .012], [.004, .09], [.03, .115], [.04, .15], [.034, .21], [.032, .21], [.037, .15], [0, .1]], 'goblet'), bot = lathe([[0, 0], [.037, 0], [.038, .01], [.038, .19], [.03, .225], [.014, .25], [.0135, .31], [.015, .312], [.015, .318], [0, .318]], 'bottle')
      for (const [x, z] of [[-.52, .02], [-.42, -.05], [-.32, .03]]) add(cup, glass(), x * W / 1.6, lo, z); for (const [x, c] of [[.4, '#1c2a20'], [.51, '#2a1f1b']] as const) add(bot, gloss(c), x * W / 1.6, lo, -.03), add(cyl(.0385, .0385, .075, 28), plain('#e6dfd0', .8), x * W / 1.6, lo + .1, -.03)
      b(plain('#35322f', .5), .36, .014, .2, .02, lo, 0, .006); add(cyl(.05, .046, .15, 36), plain('#d9d2c6', .5), -.05, lo + .09, 0); add(cyl(.032, .03, .09, 32), plain('#8c8176', .5), .08, lo + .06, .02); break
    }
    case 'closet': {
      const br = plain('#7d654b', .34, .75), inn = plain(it.color2 ?? '#8f8171', .7), n = Math.max(1, Math.round(W / .62)), cw = W / n, T = .02, base = .08, top = H - .04
      b(gap, W - .02, base, D - .06, 0, 0, -.02); b(main, W, .04, D, 0, top, 0, .002); b(main, W, T, D - .03, 0, base, -.015, .001); b(inn, W - .02, top - base, .01, 0, base, -D / 2 + .008, .001)
      for (let i = 0; i <= n; i++) b(i % n ? inn : main, i % n ? T : T * 1.2, top - base, D - .03, -W / 2 + cw * i + (i ? i === n ? -T * .6 : 0 : T * .6), base, -.015, .001)
      const garment = (x: number, y: number, len: number, c: string, wd: number) => { const k = `garment${len.toFixed(2)},${wd.toFixed(2)}`; let g = geo.get(k); if (!g) { const q = new THREE.Shape(), h = wd / 2; q.moveTo(-.03, 0); q.quadraticCurveTo(-h * .6, -.02, -h, -.085); q.quadraticCurveTo(-h * .98, -len * .5, -h * .94, -len); q.lineTo(h * .94, -len); q.quadraticCurveTo(h * .98, -len * .5, h, -.085); q.quadraticCurveTo(h * .6, -.02, .03, 0); g = new THREE.ExtrudeGeometry(q, { depth: .016, bevelEnabled: true, bevelSize: .008, bevelThickness: .012, bevelSegments: 4, curveSegments: 10 }); g.translate(0, 0, -.008); geo.set(k, g) } add(g, surface('linen', c), x, y, -.01, 0, Math.PI / 2 + (Math.sin(x * 91) * .07)); add(cyl(.0025, .0025, .07, 8), metal, x, y + .03, -.01) }
      const tone = ['#2c2c2e', '#e9e4da', '#57504a', '#b8a68e', '#34443b', '#d8d0c3', '#3b3d42', '#8d8376', '#f0ede6'], row = (cx: number, y: number, len: number, seed: number) => { add(cyl(.011, .011, cw - T, 20), br, cx, y, -.01, 0, 0, Math.PI / 2); const m = Math.floor((cw - .12) / .052); for (let j = 0; j < m; j++) garment(cx - (m - 1) * .026 + j * .052, y - .055, len * (.9 + .1 * Math.abs(Math.sin(j * 2.3 + seed))), tone[(Math.floor(j / 2) + seed) % tone.length], Math.min(.44, D - .14)) }
      const shelf = (cx: number, y: number) => b(inn, cw - T, .018, D - .05, cx, y, -.02, .001), fold = (x: number, y: number, k: number, seed: number) => { for (let j = 0; j < k; j++) b(surface('linen', tone[(seed + j) % tone.length]), .25, .034, .3, x, y + j * .035, -.02, .014) }
      const box = (x: number, y: number, w: number, h: number, c: string) => { b(plain(c, .6), w, h, .28, x, y, -.02, .006); b(plain(c, .5), w + .006, h * .26, .286, x, y + h * .74, -.02, .005) }
      const bag = (x: number, y: number, w: number, c: string) => { const le = surface('leather', c, { rough: .5 }); b(le, w, w * .72, .11, x, y, .02, .022); add(new THREE.TorusGeometry(w * .24, .007, 10, 30, Math.PI), le, x, y + w * .7, .02); b(br, .03, .022, .006, x, y + w * .48, .077, .003) }
      for (let i = 0; i < n; i++) {
        const cx = -W / 2 + cw * (i + .5), mid = Math.abs(i - (n - 1) / 2), lo = base + T, clear = cw - T
        for (const q of [-1, 1]) b(glow, .006, top - base - .06, .008, cx + q * (clear / 2 - .004), base + .03, D / 2 - .06, .001)
        if (mid % 2 === (n > 2 ? 0 : 9)) { for (let j = 0; j < 2; j++) b(inn, clear - .01, .19, .02, cx, lo + .004 + j * .196, D / 2 - .05, .002), b(br, .14, .008, .012, cx, lo + .15 + j * .196, D / 2 - .034, .002); shelf(cx, lo + .4); row(cx, 2.02, 1.3, i * 2); shelf(cx, 2.1); box(cx - .13, 2.12, .22, .16, '#4a4642'); box(cx + .13, 2.12, .22, .16, '#4a4642') }
        else if (n > 2 && mid === 1) { row(cx, 1.16, .8, i + 3); shelf(cx, 1.22); row(cx, 2.04, .66, i + 5); shelf(cx, 2.1); fold(cx - .13, 2.12, 3, i); fold(cx + .13, 2.12, 2, i + 4) }
        else { for (let k = 0; k < 6; k++) { const y = lo + .02 + (top - lo) * k / 6; if (k) shelf(cx, y - .018); const u = (k + i) % 3; if (u === 0) { fold(cx - .14, y, 4, k + i); fold(cx + .14, y, 3, k + i + 5) } else if (u === 1) bag(cx, y, .3, k > 2 ? '#a58a68' : '#2e2c2b'); else { box(cx - .13, y, .23, .15, '#5a534c'); box(cx + .13, y, .23, .15, '#8f8171') } } }
        const f = .016, dz = D / 2 - .008; for (const q of [-1, 1]) b(br, f, top - base - .006, .016, cx + q * (cw / 2 - f / 2 - .0015), base + .003, dz, .001), b(br, cw - .003 - f * 2, f, .016, cx, q < 0 ? base + .003 : top - .003 - f, dz, .001)
        add(new THREE.PlaneGeometry(cw - f * 2, top - base - f * 2), smoked(), cx, (top + base) / 2, dz); b(br, .012, .32, .018, cx + (i % 2 ? -1 : 1) * (cw / 2 - .035), .95, D / 2 + .008, .003)
      } break
    }
    case 'waterfall': { const st = slabMat('marble', it.color ?? '#f0eeea'), t = .05, rb = plain('#35322f', .55), br = plain('#7d654b', .34, .75); b(st, W, t, D, 0, H - t, 0, .003); for (const q of [-1, 1]) b(st, t, H - t, D, q * (W / 2 - t / 2), 0, 0, .003); const w = W - t * 2, d = D - .3, z = -.15 + .02; b(gap, w, .08, d - .06, 0, 0, z); b(rb, w, H - t - .08, d, 0, .08, z, .002); const k = Math.round(w / .04); for (let i = 0; i < k; i++) add(cyl(.0185, .0185, H - t - .085, 14), rb, -w / 2 + w / k * (i + .5), .08 + (H - t - .085) / 2, z + d / 2 + .004); b(br, w, .012, .012, 0, .08, z + d / 2 + .018, .002); b(glow, w - .04, .006, .012, 0, H - t - .008, z + d / 2 + .05, .001); const c = Math.max(2, Math.round(w / .55)); for (let i = 0; i < c; i++) b(rb, w / c - .003, H - t - .11, .018, -w / 2 + w / c * (i + .5), .09, -D / 2 + .012, .002); break }
    case 'stonewall': { const st = it.slab ? slabMat(it.slab, it.color ?? '#8f8880') : surface('concrete', it.color ?? '#8f8880', { rough: .6, bump: .1 }), n = Math.max(1, Math.round(W / 1.2)); b(gap, W - .01, H - .01, D - .012, 0, 0, -.006); for (let i = 0; i < n; i++) b(st, W / n - .002, H, D - .004, -W / 2 + W / n * (i + .5), 0, .002, .002); break }
    case 'barC': { const br = plain('#7d654b', .34, .75), sh = .66; add(rbox(W, .09, D, .035, .02), main, 0, sh); const k = `barback${W},${D}`; let g = geo.get(k); if (!g) { const q = new THREE.Shape(), R = W / 2, r = R - .045; q.absarc(0, 0, R, Math.PI * 1.02, Math.PI * 1.98, false); q.absarc(0, 0, r, Math.PI * 1.98, Math.PI * 1.02, true); g = new THREE.ExtrudeGeometry(q, { depth: .2, bevelEnabled: true, bevelSize: .012, bevelThickness: .014, bevelSegments: 5, curveSegments: 40 }); g.rotateX(-Math.PI / 2); geo.set(k, g) } add(g, main, 0, sh + .06, .0, 0, Math.PI); for (const x of [-1, 1]) for (const z of [-1, 1]) add(cyl(.011, .009, sh - .03, 16), br, x * (W / 2 - .07), (sh - .03) / 2, z * (D / 2 - .07)); for (const z of [-1, 1]) b(br, W - .14, .014, .014, 0, .24, z * (D / 2 - .07), .003); for (const x of [-1, 1]) b(br, .014, .014, D - .14, x * (W / 2 - .07), .24, 0, .003); break }
    case 'ring': { const br = plain('#7d654b', .34, .75), R = W / 2; add(new THREE.TorusGeometry(R, .016, 16, 96), br, 0, .03, 0, Math.PI / 2); add(new THREE.TorusGeometry(R - .002, .0125, 14, 96), glow, 0, .021, 0, Math.PI / 2); for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2, P = new THREE.Vector3(Math.cos(a) * R, .04, Math.sin(a) * R), Q = new THREE.Vector3(0, H - .02, 0), o = add(cyl(.0012, .0012, P.distanceTo(Q), 6), br); o.position.copy(P).lerp(Q, .5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), Q.sub(P).normalize()) } add(cyl(.055, .055, .02, 32), br, 0, H - .01); break }
    // A thin lit shelf: bronze front edge, light along the back washing the wall. And a plain worktop slab that runs over a washing machine.
    case 'ledshelf': { const br = plain('#7d654b', .34, .75); b(main, W, H, D - .006, 0, 0, -.003, .001); b(br, W, H, .006, 0, 0, D / 2 - .003, .001); b(glow, W - .04, .005, .012, 0, -.004, -D / 2 + .03, .001); break }
    case 'slabtop': b(slabMat(it.slab ?? 'marble', it.slabc ?? it.color ?? '#26262a'), W, H, D, 0, 0, 0, .003); break
    case 'ledstrip': b(plain('#d9d6cf', .5), W, H, D, 0, 0, 0, .002); b(glow, W - .02, .004, D * .6, 0, -.003, 0, .001); break
    // Everyday plates and bowls in small stacks, as they stand on a shelf.
    case 'plates': { const clay = [main, sec, main, sec], n = Math.max(2, Math.round(W / .22)); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * (W / n), r = Math.min(.1, D / 2 - .01) * (i % 2 ? .74 : 1), k = i % 2 ? 4 : 6; for (let j = 0; j < k; j++) { const m = clay[(i + (j > 3 ? 1 : 0)) % 4]; if (i % 2) add(lathe([[0, 0], [r * .42, 0], [r * .8, .022], [r, .052], [r * .96, .052], [r * .74, .026], [0, .01]], `bw${r.toFixed(3)}`), m, x, j * .02); else add(lathe([[0, 0], [r * .6, 0], [r, .013], [r, .016], [r * .62, .006], [0, .006]], `pl${r.toFixed(3)}`), m, x, j * .0085) } } break }
    case 'dryer': { b(white, W, H, D - .02, 0, 0, -.01, .012); add(new THREE.TorusGeometry(.195, .016, 20, 60), plain('#e3e4e3', .4), 0, H * .46, D / 2 - .018); add(cyl(.185, .185, .022, 48), gloss('#3a3e43'), 0, H * .46, D / 2 - .02, Math.PI / 2); b(metal, .012, .1, .02, .165, H * .46 - .05, D / 2 - .004, .004); b(dark, W * .34, .045, .006, 0, H - .1, D / 2 - .02, .002); add(cyl(.02, .02, .02, 24), metal, W * .32, H - .077, D / 2 - .012, Math.PI / 2); b(plain('#dcdddc', .5), W * .2, .07, .004, -W * .32, H - .112, D / 2 - .02, .002); break }
    case 'washer': { b(white, W, H, D - .02, 0, 0, -.01, .012); add(new THREE.TorusGeometry(.18, .02, 20, 60), plain('#c9ccce', .3, .8), 0, H * .46, D / 2 - .018); add(cyl(.17, .17, .02, 48), gloss('#1b1e22'), 0, H * .46, D / 2 - .02, Math.PI / 2); b(dark, W * .4, .05, .006, W * .15, H - .1, D / 2 - .02, .002); add(cyl(.022, .022, .02, 24), metal, -W * .28, H - .075, D / 2 - .012, Math.PI / 2); break }
    case 'desk': b(main, W, .026, D, 0, H - .026, 0, .006); for (const x of [-1, 1]) { b(sec, .03, .03, D - .08, x * (W / 2 - .06), H - .056, 0); for (const z of [-1, 1]) b(sec, .03, H - .03, .03, x * (W / 2 - .06), 0, z * (D / 2 - .055)); b(sec, .03, .02, D - .1, x * (W / 2 - .06), 0, 0) } b(main, W * .34, .09, D - .12, W * .22, H - .118, 0); break
    case 'task': { for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; add(rbox(.028, .025, W / 2 - .03, .01), sec, Math.sin(a) * W / 4.2, .075, Math.cos(a) * W / 4.2, 0, a); add(cyl(.025, .025, .03, 20), dark, Math.sin(a) * (W / 2 - .04), .026, Math.cos(a) * (W / 2 - .04), 0, 0, 1.57) } add(cyl(.02, .025, .34, 20), sec, 0, .25); add(rbox(.48, .07, .47, .032, .012), main, 0, .45, .02); add(rbox(.44, .5, .05, .024, .014), main, 0, .74, -.21, -.1); b(sec, .05, .28, .02, 0, .42, -.255); for (const s of [-1, 1]) { b(dark, .05, .025, .24, s * .27, .65, 0, .01); b(sec, .02, .2, .03, s * .27, .45, -.03) } break }
    case 'low': { const n = Math.max(1, Math.round(W / .4)); b(main, W, .022, D, 0, H - .022); b(main, W, .022, D, 0, .04); b(main, W - .02, .02, D - .01, 0, H / 2); b(main, W, H - .05, .008, 0, .045, -D / 2 + .004); for (let i = 0; i <= n; i++) b(main, .02, H, D, -W / 2 + .01 + ((W - .02) * i) / n); books(-W / 2 + .05, .062, W / n * .8); books(-W / 2 + .05 + W / n, H / 2 + .02, W / n * .6); break }
    case 'tv': b(dark, W, H, .028, 0, 0, -D / 2 + .03, .006); add(new THREE.PlaneGeometry(W - .012, H - .012), gloss('#08090b'), 0, H / 2, -D / 2 + .0446); break
    case 'patch': { const P = clip ?? clipped({ ...it, rot: 0 }); if (P.length > 2) { const g = new THREE.ShapeGeometry(new THREE.Shape(P.map(p => new THREE.Vector2(p.x / 100, -p.y / 100)))); add(g, floorMat(it.floor ?? 'vinyl', it.color ?? '#d2b48e'), 0, .003, 0, -Math.PI / 2) } break }
    case 'rug': case 'rugR': { const m = woven(cov ?? 'wool', it.color ?? pal.stone, it.fleck, { bump: 1.2 }), e = surface('wool', it.color2 ?? pal.fabric, { bump: 1.2 }); if (it.kind === 'rugR') { add(cyl(W / 2, W / 2, .012, 80), e, 0, .006); add(cyl(W / 2 - .05, W / 2 - .05, .002, 80), m, 0, .013) } else { b(e, W, .012, D, 0, 0, 0, .005); b(m, W - .1, .003, D - .1, 0, .0115, 0, .001) } break }
    case 'ceiling': add(cyl(W / 2, W / 2, .05, 64), sec, 0, H - .025); add(cyl(W / 2 - .012, W / 2 - .03, .045, 64), glow, 0, H - .06); break
    case 'floorlamp': add(cyl(.14, .14, .018, 48), sec, 0, .009); add(cyl(.009, .009, H - .2, 16), sec, 0, (H - .2) / 2); add(lathe([[.13, 0], [.19, 0], [.15, .26], [.147, .26]], 'shade'), glow, 0, H - .27); add(lathe([[.19, 0], [.15, .26]], 'shade2'), glow, 0, H - .27); break
    case 'tablelamp': add(lathe([[0, 0], [.055, 0], [.075, .06], [.05, .15], [.012, .19], [.01, .24]], 'tl'), gloss(pal.stone)); add(lathe([[.13, .22], [.095, .4]], 'tls'), glow); break
    case 'art': {
      b(sec, W, H, .025, 0, 0, -D / 2 + .013, .003); add(new THREE.PlaneGeometry(W - .04, H - .04), plain('#f3f0e9', .9), 0, H / 2, -D / 2 + .0262)
      const s = Math.min(W, H), z = -D / 2 + .0268, a = plain(it.color ?? pal.accent, .95), f = plain(pal.fabric, .95), k = plain(pal.wood, .95)
      add(new THREE.CircleGeometry(s * .17, 64), a, -s * .08, H * .62, z); add(new THREE.PlaneGeometry(s * .34, H * .2), k, s * .08, H * .36, z + .0004); add(new THREE.PlaneGeometry(s * .2, H * .12), f, -s * .1, H * .29, z + .0008); break
    }
    case 'pampas': { const vh = H * .42, vr = Math.min(W * .26, vh * .48); add(fluted(vr, vh), plain(it.color ?? '#f1efea', .62)); add(pampas(H * .68, W * .46), surface('linen', it.color2 ?? '#dccba9', { side: THREE.DoubleSide, bump: 0 }), 0, vh * .96).castShadow = true; break }
    case 'canvas': {
      // Layers of thick plaster on a board: two soft arches and a low sun, each standing a little proud of the last.
      const z = -D / 2, t = surface('linen', it.color ?? pal.stone, { rough: .95, bump: 1.6 }), a = surface('linen', it.color3 ?? pal.fabric, { rough: .95, bump: 1.8 }), q = surface('linen', it.color2 ?? pal.accent, { rough: .95, bump: 1.8 }), iw = W - .03, ih = H - .03, s = Math.min(iw, ih)
      b(sec, W, .014, .035, 0, 0, z + .0175, .002); b(sec, W, .014, .035, 0, H - .014, z + .0175, .002); for (const x of [-1, 1]) b(sec, .014, H, .035, x * (W / 2 - .007), 0, z + .0175, .002); b(t, iw, ih, .018, 0, .015, z + .011, .002)
      const arch = (w: number, h: number, m: THREE.Material, x: number, dz: number) => { const r = w / 2, S = new THREE.Shape(); S.moveTo(-r, 0); S.lineTo(r, 0); S.lineTo(r, h - r); S.absarc(0, h - r, r, 0, Math.PI, false); S.lineTo(-r, 0); add(new THREE.ExtrudeGeometry(S, { depth: .006, bevelEnabled: true, bevelSize: .002, bevelThickness: .002, bevelSegments: 2, curveSegments: 40 }), m, x, .019, z + .02 + dz) }
      arch(s * .62, ih * .8, a, -iw * .16, 0); arch(s * .36, ih * .5, q, -iw * .02, .007); add(cyl(s * .12, s * .12, .008, 56), q, iw * .3, ih * .72, z + .024, Math.PI / 2); break
    }
    case 'mirrorA': {
      const r = W / 2 - .012, S = new THREE.Shape(); S.moveTo(-r, .012); S.lineTo(r, .012); S.lineTo(r, H - W / 2); S.absarc(0, H - W / 2, r, 0, Math.PI, false); S.lineTo(-r, .012); add(new THREE.ShapeGeometry(S, 48), mirror(), 0, 0, -D / 2 + .022)
      const k = `archrim${W},${H}`; let g = geo.get(k); if (!g) { const P = [new THREE.Vector3(-r, .012, 0), new THREE.Vector3(-r, (H - W / 2) / 2, 0)]; for (let i = 0; i <= 24; i++) { const a = Math.PI - i / 24 * Math.PI; P.push(new THREE.Vector3(Math.cos(a) * r, H - W / 2 + Math.sin(a) * r, 0)) } P.push(new THREE.Vector3(r, (H - W / 2) / 2, 0), new THREE.Vector3(r, .012, 0)); g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, false, 'catmullrom', .1), 160, .011, 12); geo.set(k, g) } add(g, sec, 0, 0, -D / 2 + .018); b(sec, W - .004, .022, .022, 0, 0, -D / 2 + .018, .008); break
    }
    case 'branch': { const jh = Math.min(.5, H * .3), jr = Math.min(W * .3, jh * .44); add(lathe([[0, 0], ...Array.from({ length: 33 }, (_, i) => { const v = i / 32; return [v < .86 ? .56 + .44 * Math.sin(Math.min(1, v / .5) * Math.PI / 2) - (v > .5 ? .46 * ((v - .5) / .36) ** 2 : 0) : .54 + .05 * ((v - .86) / .14) ** 2, v] as [number, number] }), [.53, 1], [.5, .9], [0, .7]], 'jar'), surface('linen', it.color ?? pal.stone, { rough: .95, bump: 1.2 })).scale.set(jr, jh, jr); const T = branches(H - jh, W * .48); add(T.wood, plain('#6b5543', .9), 0, jh * .93); add(T.leaf, surface('linen', it.color2 ?? '#77835f', { side: THREE.DoubleSide, bump: 0 }), 0, jh * .93); break }
    case 'bowl': { add(lathe([[0, 0], [.32, 0], [.36, .08], [.72, .3], [1, .62], [.95, .62], [.68, .34], [.3, .14], [0, .12]], 'bowl'), surface('oak', it.color ?? pal.wood, { rough: .8, bump: .6 })).scale.set(W / 2, H, W / 2); for (const [x, z, r, c] of [[-.3, .12, .3, '#8c8f4f'], [.3, .2, .27, '#b9793f'], [.05, -.34, .29, '#9a5a3c'], [.02, .02, .24, '#a3a05c']] as const) { const o = add(new THREE.SphereGeometry(r * W / 2, 28, 20), plain(c, .62), x * W / 2, H * .36 + r * W / 2 + (r < .25 ? .03 : 0), z * W / 2); o.scale.y = .94 } break }
    case 'jars': for (const [x, r, h] of [[-.34, .13, .95], [.02, .145, .72], [.36, .115, .52]] as const) { const R = Math.min(r * W, D / 2 - .002); add(cyl(R, R * .96, H * h * .86, 44), surface('linen', it.color ?? pal.stone, { rough: .85, bump: .8 }), x * W, H * h * .43); add(cyl(R * 1.02, R * 1.02, H * h * .1, 44), sec, x * W, H * h * .91); add(new THREE.SphereGeometry(R * .22, 18, 12), sec, x * W, H * h) } break
    case 'cushions': { const q = (m: THREE.Material, w: number, x: number, z: number, rx: number, ry: number, rz: number) => { const o = add(plump(w, w * .95, .17), m, x, w * .47, z, rx, ry); o.rotation.z = rz }; q(surface('linen', it.color ?? '#efe9dd'), Math.min(.48, W * .6), -W / 2 + .24, -.04, -.3, .12, .03); q(surface('wool', it.color2 ?? pal.accent), Math.min(.42, W * .54), W / 2 - .24, .05, -.34, -.2, -.06); break }
    case 'throw': { const o = add(draped(W, D, H), surface('wool', it.color ?? pal.accent, { side: THREE.DoubleSide, bump: 1.4 })); o.castShadow = true; break }
    case 'bookstack': {
      const c = ['#e9e5dc', '#2b2d30', it.color ?? pal.accent]; let y = 0; for (let i = 0; i < 3; i++) { const w = W * (1 - i * .07), d = D * (1 - i * .05), t = H * [.22, .17, .2][i], g = new THREE.Group(), cv = plain(c[i], .55); G.add(g); g.position.y = y; g.rotation.y = [0, .11, -.09][i]
        for (const [m, a, h, e, x, q] of [[cv, w, .0025, d, 0, 0], [cv, w, .0025, d, 0, t - .0025], [cv, .003, t, d, -w / 2 + .0015, 0], [plain('#f2eee3', .95), w - .008, t - .005, d - .01, 0, .0025]] as [THREE.Material, number, number, number, number, number][]) { const o = b(m, a, h, e, x, q, 0, .0008); o.removeFromParent(); g.add(o) } y += t }
      // A pair of turned wooden birds.
      const bird = (x: number, z: number, k: number, r: number) => { const g = new THREE.Group(), w1 = surface('oak', '#d2a467', { rough: .6, bump: .3 }), w2 = surface('oak', '#a97443', { rough: .6, bump: .3 }); g.position.set(x, y, z); g.rotation.y = r; g.scale.setScalar(k); G.add(g); const p = (o: THREE.Mesh) => { o.removeFromParent(); g.add(o); return o }; p(add(lathe([[0, 0], [.014, 0], [.021, .01], [.022, .022], [.016, .038], [0, .042]], 'bird'), w1)); p(add(new THREE.SphereGeometry(.0135, 28, 20), w2, .003, .046)); p(add(new THREE.ConeGeometry(.0035, .011, 14), w2, .019, .046, 0, 0, 0, -Math.PI / 2)); p(add(rbox(.03, .004, .012, .002), w2, -.025, .024, 0, 0, 0, -.35)) }
      const k = H * .41 / .06; bird(-W * .1, 0, k, .5); bird(W * .2, D * .1, k * .72, 2.4); break
    }
    case 'tray': {
      const t = add(lathe([[0, 0], [.17, 0], [.18, .004], [.183, .016], [.178, .016], [.174, .007], [0, .007]], 'tray'), surface('oak', it.color ?? pal.wood, { rough: .7, bump: .4 })); t.scale.set(W / .366, 1, D / .366)
      const wax = plain('#f4efe3', .7), st = plain('#8a8781', .8); for (const [x, z, r, h] of [[-.27, -.05, .024, .72], [-.1, .16, .028, .46]]) { add(cyl(r, r, H * h, 36), wax, x * W, .007 + H * h / 2, z * D); add(cyl(.0009, .0009, .01, 8), dark, x * W, .007 + H * h + .005, z * D) }
      add(lathe([[0, 0], [.026, 0], [.034, .012], [.036, .055], [.0325, .055], [.03, .012], [0, .008]], 'cup'), st, W * .14, .007, -D * .12); add(lathe([[0, 0], [.022, 0], [.026, .01], [.025, .05], [.01, .07], [.0095, .09], [.012, .092], [0, .092]], 'flask'), plain('#3b3834', .25), W * .31, .007, D * .06); break
    }
    case 'soap': {
      const pump = (x: number, c: string, h: number) => { add(cyl(.028, .028, h, 40), plain(c, .4), x, h / 2 + .004); add(cyl(.011, .011, .018, 24), dark, x, h + .013); add(cyl(.0035, .0035, .025, 12), dark, x, h + .032); b(dark, .04, .007, .012, x + .012, h + .042, 0, .003) }
      b(plain('#d9d6cf', .5), W, .006, D, 0, 0, 0, .002); pump(-W * .24, it.color ?? '#6d4a2f', H * .62); pump(W * .22, '#ece9e2', H * .52); break
    }
    case 'board': {
      const o = b(surface('oak', it.color ?? '#c08e58', { rough: .75, bump: .5 }), W * .56, H, .018, -W * .18, 0, -D / 2 + .05, .008, 0, -.13); o.position.y += .002; b(surface('walnut', '#7a5236', { rough: .75 }), W * .4, H * .72, .016, W * .03, .001, -D / 2 + .085, .007, 0, -.15)
      const x = W * .34; add(lathe([[0, 0], [.044, 0], [.048, .01], [.046, .13], [.042, .13], [.042, .012], [0, .012]], 'crock'), plain('#e6e2d9', .6), x, 0, .01); for (let i = 0; i < 4; i++) { const r = add(cyl(.0045, .0055, .24, 12), surface('oak', i % 2 ? '#c89a63' : '#8a5f3b', { rough: .7 }), x + .016 * Math.cos(i * 1.7), .14, .01 + .016 * Math.sin(i * 1.7), .14 * Math.sin(i * 1.7), 0, -.14 * Math.cos(i * 1.7)); const h = new THREE.Mesh(new THREE.SphereGeometry(.018, 20, 14), r.material); h.scale.set(1, 1.5, .35); h.position.y = .125; h.castShadow = true; r.add(h) } break
    }
    case 'blind': {
      // Timber-look slats on black tapes, tilted to let daylight through.
      const sl = slat(it.color ?? '#f1f0ed'), bk = plain(it.color2 ?? '#141517', .55), n = Math.floor((H - .09) / .043), tapes = Math.max(2, Math.round(W / .55) + 1)
      b(bk, W, .055, .06, 0, H - .055, 0, .004); for (let i = 0; i < n; i++) b(sl, W - .012, .003, .05, 0, H - .085 - i * .043, 0, .0012, 0, .5); b(sl, W - .012, .02, .05, 0, 0, 0, .004)
      for (let i = 0; i < tapes; i++) { const x = -W / 2 + .05 + ((W - .1) * i) / (tapes - 1); for (const s of [-1, 1]) b(bk, .026, H - .04, .0015, x, .01, s * .0265, .0005) } break
    }
    case 'fan': {
      const wd = surface('walnut', it.color ?? '#6d4a33', { rough: .8, bump: .5 }), bk = plain(it.color2 ?? '#17181a', .45, .3), y = .07
      add(lathe([[0, 0], [.03, 0], [.062, .035], [.068, .075], [0, .075]], 'fancap'), bk, 0, H - .075); add(cyl(.012, .012, H - .14, 20), bk, 0, H / 2 + .03); add(lathe([[0, 0], [.055, .004], [.085, .02], [.09, .045], [.05, .075], [.016, .1], [0, .1]], 'fanhub'), bk, 0, y - .03)
      add(cyl(.05, .05, .006, 40), glow, 0, y - .031); for (let i = 0; i < 3; i++) { const h = new THREE.Group(); h.position.y = y; h.rotation.y = (i * Math.PI * 2) / 3 + .5; const m = new THREE.Mesh(blade(W / 2 - .05), wd); m.position.x = .05; m.castShadow = m.receiveShadow = true; h.add(m); G.add(h) } break
    }
    case 'barlight': {
      const bk = plain(it.color2 ?? '#141517', .45, .3); for (const s of [-1, 1]) { b(bk, .004, H - .05, .004, s * W * .32, .045, 0, .001); add(cyl(.022, .022, .012, 28), bk, s * W * .32, H - .006); add(cyl(.009, .009, .05, 20), bk, s * W * .32, .06) }
      add(cyl(.017, .017, W, 28), bk, 0, .03, 0, 0, 0, Math.PI / 2); b(glow, W - .05, .006, .02, 0, .011, 0, .002); break
    }
    case 'boxup': {
      const c = it.color ?? '#efeeeb', m = it.grain ? surface(new THREE.Color(c).getHSL({ h: 0, s: 0, l: 0 }).l < .42 ? 'walnut' : 'oak', c, { rough: .8, bump: .5 }) : plain(c, .55), dk = plain('#2a2a2b', .9), F = D / 2, f = it.front ?? 'panel', open = f === 'shelves' && D > .12, t = Math.min(.02, D / 3)
      const cuts = cutsOf(it).map(q => ({ q, x0: q.x / 100, x1: (q.x + q.w) / 100, y0: q.y / 100, y1: (q.y + q.h) / 100 })), at = (x0: number, x1: number) => (x0 + x1) / 2 - W / 2
      const [bl, br] = bends(it).map(v => v / 100), prism = (m: THREE.Material, x0: number, x1: number, y0: number, y1: number, q = 0, back = -F) => add(plank(W, D, bl, br, x0, x1, y0, y1, q, back, !!it.grain), m)
      // Fronts with separate parts change over where a curve starts.
      const whole = f === 'panel' && (cuts.length || it.grain || bl || br), parts = f === 'doors' ? [] : whole ? cells(W, H, cuts) : cells(W, H, cuts).flatMap(e => { const X = [e.x0, ...[bl, W - br].filter(x => x > e.x0 + .001 && x < e.x1 - .001), e.x1]; return X.slice(1).map((x, i) => ({ ...e, x0: X[i], x1: x })) })
      for (const e of parts) {
        const w = e.x1 - e.x0, h = e.y1 - e.y0, x = at(e.x0, e.x1), y = e.y0
        const bent = x < -W / 2 + bl || x > W / 2 - br
        if (whole) { prism(m, e.x0, e.x1, e.y0, e.y1); continue }
        if (bent && open) { b(m, w, h, .012, x, y, -F + .006, .001); const k = Math.max(1, Math.round(h / .38)); for (let i = 0; i <= k; i++) { const v = y + ((h - .022) * i) / k; prism(m, e.x0, e.x1, v, v + .022, .002) } continue }
        if (bent) { prism(dk, e.x0, e.x1, e.y0 + .004, e.y1 - .004, t); prism(m, e.x0, e.x1, e.y0, e.y0 + .004, .002); prism(m, e.x0, e.x1, e.y1 - .004, e.y1, .002); const s = x < 0 ? -1 : 1, R = s < 0 ? bl : br, Z = Math.min(R, D), n = Math.max(2, Math.round((R * Math.PI) / 2 / .045)); for (let i = 0; i < n; i++) { const a = ((i + .5) / n) * Math.PI / 2, g = rbox((R * Math.PI) / 2 / n * .62, h, t, .003); add(g, m, s * (W / 2 - R + Math.sin(a) * (R - t / 2)), y + h / 2, F - Z + Math.cos(a) * (Z - t / 2), 0, s * Math.atan2(...facing(Math.sin(a), R, D))) } continue }
        if (open) {
          b(m, w, h, .012, x, y, -F + .006, .001); if (w < .05 || h < .07) { b(m, w, h, D, x, y, 0, .001); continue }
          const n = Math.max(1, Math.round(w / .8)), k = Math.max(1, Math.round(h / .38)); for (let i = 0; i <= n; i++) b(m, .02, h, D, x - w / 2 + .01 + ((w - .02) * i) / n, y, 0, .001); for (let i = 0; i <= k; i++) b(m, w - .002, .022, D - .004, x, y + ((h - .022) * i) / k, 0, .001); continue
        }
        b(m, w, h, D - t, x, y, -t / 2, .001)
        b(dk, Math.max(.002, w - .004), Math.max(.002, h - .004), .004, x, y + .002, F - t + .002, .001)
        if (f === 'slats') { const n = Math.max(1, Math.round(w / .045)), s = w / n; for (let i = 0; i < n; i++) b(m, s * .62, h, t, x - w / 2 + s * (i + .5), y, F - t / 2, .003); continue }
        const n = Math.max(1, Math.round(w / 1.2)), s = w / n; for (let i = 0; i < n; i++) b(m, Math.max(.003, s - .004), h - .004, t - .004, x - w / 2 + s * (i + .5), y + .002, F - (t - .004) / 2, .0015)
      }
      if (f === 'doors') {
        const P = panels(it), hm = it.color2 ? roleMat('metal', it.color2) : metal, V0 = P.map(p => ({ p, w: (p.x1 - p.x0) / 100, h: (p.y1 - p.y0) / 100, x: at(p.x0 / 100, p.x1 / 100), y: p.y0 / 100, X0: p.x0 / 100 - W / 2, X1: p.x1 / 100 - W / 2, hollow: p.is === 'open' || !!it.ajar && (p.is === 'door' || p.is === 'drawer') })), th = t - .004
        const V = V0.flatMap(v => v.p.is === 'drawer' && v.p.deck < v.p.y1 - 1 ? [{ ...v, h: (v.p.deck - v.p.y0) / 100 }, { ...v, p: { ...v.p, is: 'door' as const }, y: v.p.deck / 100, h: (v.p.y1 - v.p.deck) / 100 }] : [v])
        const base = (v: typeof V[number]) => v.p.bare ? .01 : !v.p.tiny && !v.p.curve && v.y < .01 && v.h > .5 ? it.plain ? .03 : .08 : .002
        /** Turns a handle to face the way a rounded front does at x. */
        const turn = (from: number, x: number) => { const e = .0005, a = Math.atan2(front(W, D, bl, br, x - e) - front(W, D, bl, br, x + e), 2 * e), c = Math.cos(a), n = Math.sin(a), z0 = front(W, D, bl, br, x); for (const o of G.children.slice(from)) { const dx = o.position.x - x, dz = o.position.z - F; o.position.x = x + dx * c + dz * n; o.position.z = z0 - dx * n + dz * c; o.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a)) } }
        const handle = (x: number, y: number, up: boolean, l: number) => { if (it.plain) return; if (it.pull === 'knob') { const c = up ? y + l / 2 : y; add(new THREE.SphereGeometry(.014, 24, 16), hm, x, c, F + .02); add(cyl(.005, .007, .014, 16), hm, x, c, F + .006, Math.PI / 2) } else if (up) b(hm, .012, l, .022, x, y, F + .011, .003); else b(hm, l, .012, .022, x, y - .006, F + .011, .003) }
        const pairs = (a?: typeof V[number], z?: typeof V[number]) => !!a && !!z && a.p.part === z.p.part && a.p.is === 'door' && z.p.is === 'door' && a.p.hinge === 'left' && z.p.hinge === 'right' && a.p.rail === z.p.rail && Math.abs(a.X1 - z.X0) < .001 && Math.abs(a.y - z.y) < .001
        // Blocks that stay shut are drawn in one piece, so their top and sides have no joins.
        for (let i = 0; i < V0.length;) { const v = V0[i]; if (v.hollow || v.p.curve) { i++; continue } let j = i; while (j + 1 < V0.length && V0[j + 1].p.part === v.p.part && !V0[j + 1].hollow) j++; const w = V0[j].X1 - v.X0, x = (v.X0 + V0[j].X1) / 2; b(m, w, v.h, D - t, x, v.y, -t / 2, .001); b(dk, Math.max(.002, w - .004), Math.max(.002, v.h - .004), .004, x, v.y + .002, F - t + .002, .001); i = j + 1 }
        // A dark line where one front ends and the next begins, so each door can be told apart.
        V0.forEach(v => { const { p, h, y, X1 } = v, foot = base(v), opens = p.is === 'door' || p.is === 'drawer', next = V0.find(q => Math.abs(q.X0 - X1) < .001 && q.y < y + h - .01 && q.y + q.h > y + .01), over = V0.find(q => Math.abs(q.y - y - h) < .001 && q.X0 < X1 - .01 && q.X1 > v.X0 + .01); if (!v.hollow && !p.curve && !p.tiny && over && !over.hollow && !over.p.tiny) b(dk, v.w - .004, .005, .004, v.x, y + h - .0025, F - .0035, .0005)
          if (!v.hollow && next && !next.hollow && !p.tiny && !next.p.tiny && (opens || next.p.is === 'door' || next.p.is === 'drawer')) b(dk, .005, h - foot - .004, .004, X1 - (next.p.curve ? .002 : 0), y + foot, F - .0035, .0005) })
        V.forEach((v, i) => {
          const { p, w, h, x, y, X0, X1 } = v, foot = base(v), opens = p.is === 'door' || p.is === 'drawer'
          if (p.curve && !v.hollow && !opens) { prism(m, p.x0 / 100, p.x1 / 100, y, y + h); return }
          if (v.hollow || p.curve) {
            // The cabinet behind it: sides, back, base and top, following a rounded end.
            const tb = Math.min(.018, D / 4, w / 6), shelf = (x0: number, x1: number, v: number, k = tb, q = t) => prism(m, x0 + W / 2, x1 + W / 2, v, v + k, q), L = !pairs(V[i - 1], v), R = !pairs(v, V[i + 1]), q0 = p.is === 'open' ? .001 : t, up = y + (p.is === 'open' && foot > .02 ? .06 : foot > .02 ? foot : 0), iw = w - (L ? tb : 0) - (R ? tb : 0), cx = x + ((L ? tb : 0) - (R ? tb : 0)) / 2
            if (!p.bare) b(m, w - .002, h, .01, x, y, -F + .006, .001); if (up > y) b(dk, w, up - y, D - t - .02, x, y, -.01 - t / 2, .001)
            const side = (sx: number, X: number) => { const fr = p.curve && sx === p.curve ? F - Math.min(D, sx < 0 ? bl : br) : front(W, D, bl, br, clamp(X, -W / 2 + .001, W / 2 - .001)) - q0; if (fr + F > .02) b(m, tb, h - (up - y), fr + F, X - sx * tb / 2, up, (fr - F) / 2, .001) }; if (L) side(-1, X0); if (R) side(1, X1)
            const x0 = p.curve < 0 ? X0 : X0 + (L ? tb : 0), x1 = p.curve > 0 ? X1 : X1 - (R ? tb : 0); if (!p.bare) shelf(x0, x1, up, tb, q0); shelf(x0, x1, y + h - tb, tb, q0); const lo = up + tb, ih = y + h - tb - lo
            if (p.is !== 'drawer' && !p.bare) { const rail = p.rail && ih > .7 && D > .3, high = rail && ih > 1.5 ? lo + ih - .32 : 0; if (high) shelf(x0, x1, high, .016, q0 + .02); if (rail && !p.curve) add(cyl(.0125, .0125, iw, 20), hm, cx, (high || lo + ih) - .07, -t / 2, 0, 0, Math.PI / 2); const n = rail ? 0 : p.is === 'open' && p.racks !== undefined ? p.racks : Math.min(9, Math.max(0, Math.round(ih / .36) - 1)); for (let k = 1; k <= n; k++) shelf(x0, x1, lo + ih * k / (n + 1) - .008, .016, q0 + .012) }
          }
          if (p.is === 'open') return
          if (p.is === 'drawer') { const n = p.n, dh = (h - foot) / n; for (let k = 0; k < n; k++) { const from = G.children.length, dy = y + foot + dh * k; b(m, Math.max(.003, w - .004), dh - .004, th, x, dy + .002, F - th / 2, .0015); handle(x, dy + dh - Math.min(.05, dh / 2), false, Math.min(.32, w * .5)); if (v.hollow) { tray(m, w - .06, Math.max(.03, dh * .6), D - .08, x, dy + .03, -.03); const out = (D - .08) * (.7 - .5 * k / n); for (const o of G.children.slice(from)) o.position.z += out } } }
          else { const from = G.children.length, left = p.hinge === 'left', s = left ? 1 : -1, l = Math.min(.32, h * .3)
            if (p.curve) { add(bent(W, D, bl, br, p.x0 / 100 + .002, p.x1 / 100 - (p.curve > 0 ? 0 : .002), y + .002, y + h - .002, Math.max(.004, th)), m) } else b(m, Math.max(.003, w - .004), h - foot - .002, th, x, y + foot, F - th / 2, .0015)
            if (p.is === 'door' && !p.tiny) { const hy = y > 1.2 ? y + .05 : y + foot + clamp(.95 - y - foot, .04, Math.max(.04, h - foot - l - .05)), hx = p.curve ? (s === p.curve ? x + s * w * .22 : x + s * (w / 2 - Math.min(.045, w * .3))) : x + s * (w / 2 - .045), was = G.children.length; handle(hx, hy, true, l); if (p.curve) turn(was, hx)
              if (v.hollow) { const X = left ? X0 : X1; swing(from, X, front(W, D, bl, br, clamp(X, -W / 2 + .0001, W / 2 - .0001)), -s * AJAR) } } }
          if (it.plain && foot > .02) b(m, w, .028, th, x, 0, F - t / 2 - .003, .001)
        })
      }
      for (const { q, x0, x1, y0, y1 } of cuts) {
        const w = x1 - x0, h = y1 - y0, x = at(x0, x1), in_ = q.tone === 'wood' ? surface('oak', it.color2 ?? '#b88f64', { rough: .8, bump: .5 }) : q.tone === 'dark' ? plain('#2f2e2d', .7) : m, S = q.shape, up_ = y1 < H - .001, L = x0 > .001, R = x1 < W - .001, low = y0 > .001
        if (!q.through) { if (it.grain ? q.tone !== 'dark' : q.tone === 'wood') add(plank(W, D, 0, 0, x0, x1, y0, y1, D - .012, -F, true), in_); else b(q.light && !q.tone && !it.grain ? lit(c) : in_, w, h, .012, x, y0, -F + .006, .0005)
          if (q.tone && !S) { const T = .006; if (L) b(in_, T, h, D - .002, x - w / 2 + T / 2, y0, 0, .0005); if (R) b(in_, T, h, D - .002, x + w / 2 - T / 2, y0, 0, .0005); if (up_) prism(in_, x0, x1, y1 - T, y1, .001); if (low) prism(in_, x0, x1, y0, y0 + T, .001) } }
        // Rounded shapes: fill in the corners that have something to grow out of.
        const rx = S === 'soft' ? Math.min(.14, w / 2, h / 2) : w / 2, ry = S === 'round' ? h / 2 : S === 'arch' ? Math.min(w / 2, h) : rx
        if (S) for (const sx of [-1, 1]) for (const sy of S === 'arch' ? [1] : [-1, 1]) {
          if (!(sx < 0 ? L : R) || !(sy < 0 ? low : up_)) continue
          const s = new THREE.Shape(), P: [number, number][] = [[w / 2, h / 2]]; for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI / 2; P.push([w / 2 - rx + Math.cos(a) * rx, h / 2 - ry + Math.sin(a) * ry]) }
          const Q = P.flatMap((p, i) => { const n = P[(i + 1) % P.length], k = Math.max(1, Math.ceil(Math.hypot(n[0] - p[0], n[1] - p[1]) / .02)); return Array.from({ length: k }, (_, j) => [p[0] + (n[0] - p[0]) * j / k, p[1] + (n[1] - p[1]) * j / k] as [number, number]) }); if (sx * sy < 0) Q.reverse(); Q.forEach(([a, k], i) => i ? s.lineTo(a * sx, k * sy) : s.moveTo(a * sx, k * sy))
          const g = new THREE.ExtrudeGeometry(s, { depth: D, bevelEnabled: false }); g.translate(0, 0, -F); if (bl || br) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.min(p.getZ(i), front(W, D, bl, br, clamp(p.getX(i) + x, -W / 2, W / 2)))) } add(mapUV(g, [w, h, D]), m, x, y0 + h / 2, 0)
        }
        const n = q.through ? 0 : Math.min(8, Math.max(0, Math.round(q.shelves ?? 0))); for (let i = 1; i <= n; i++) { const v = -h / 2 + (h * i) / (n + 1), k = S === 'round' ? Math.sqrt(1 - (v / (h / 2)) ** 2) : S === 'arch' && v > h / 2 - ry ? Math.sqrt(Math.max(0, 1 - ((v - h / 2 + ry) / ry) ** 2)) : 1; if (k === 1) prism(in_, x0, x1, y0 + h / 2 + v - .01, y0 + h / 2 + v + .01, .015); else b(in_, w * k, .02, D - .03, x, y0 + h / 2 + v - .01, -.012, .001) }
        if (q.light) { const z = q.through ? 0 : -F + Math.min(.05, D * .3), s = .008
          if (S === 'arch' || S === 'round') { const g = new THREE.TorusGeometry(1, .5, 6, 48, S === 'arch' ? Math.PI : Math.PI * 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), k = p.getY(i), l = Math.hypot(a, k) || 1, e = (l - 1) * .012; p.setXYZ(i, (a / l) * (rx - .01 + e), (k / l) * (ry - .01 + e), p.getZ(i) * .012) } g.computeVertexNormals(); add(mapUV(g, [w, h, .02]), glow, x, S === 'arch' ? y1 - ry : y0 + h / 2, z) }
          else if (up_) b(glow, Math.max(.03, w - (S ? rx * 2 : .04)), s, .014, x, y1 - s - .007, z, .001) }
      }
      break
    }
    case 'builtin': {
      // Full-height, handle-free doors with a timber grip line, and one open bay for display.
      const wh = plain(it.color ?? '#efeeeb', .55), wd = surface(new THREE.Color(it.color2 ?? pal.wood).getHSL({ h: 0, s: 0, l: 0 }).l < .42 ? 'walnut' : 'oak', it.color2 ?? pal.wood, { rough: .8, bump: .5 }), dk = plain('#2a2a2b', .9), wr = wardrobe(it), bay = wr.bay / 100, dw = W - bay, n = wr.doors, cw = dw / n, y1 = .92, end = wr.at === 'right' ? 1 : -1, dc = -end * bay / 2, front = wr.opens !== 'side', side = wr.opens !== 'front', F = D / 2
      b(wh, W, .08, D - .05, 0, 0, -.025, .001); for (const s of bay ? [-end] : [-1, 1]) b(wh, .018, H - .13, D - .004, s * (W / 2 - .009), .08, 0, .001); if (!it.ajar) b(dk, dw - .04, H - .1, D - .05, dc, .085, -.025, .001); b(wh, W, .05, D, 0, H - .05, 0, .001)
      if (it.ajar) { b(wh, dw - .02, H - .12, .012, dc, .08, -F + .008, .001); b(wh, dw - .02, .018, D - .04, dc, .08, -.02, .001); b(wh, dw - .02, .022, D - .04, dc, y1 - .003, -.02, .001); if (bay) b(wh, .018, H - .13, D - .04, dc + end * (dw / 2 - .009), .08, -.02, .001)
        for (let i = 0; i < n; i += 2) { const k = Math.min(2, n - i), x = dc - dw / 2 + cw * (i + k / 2); if (i) b(wh, .018, H - .13, D - .04, x - cw * k / 2, .08, -.02, .001); inside(wh, x, cw * k - .02, .1, y1 - .11, D); inside(wh, x, cw * k - .02, y1 + .02, H - y1 - .07, D, i % 4 ? undefined : 'rail') } }
      // Sliding doors: every second one runs on the rail behind, and opens by going behind its neighbour.
      if (it.sliding) for (let i = 0; i < n; i++) { const back = i % 2, x = dc - dw / 2 + cw * (i + .5) - (it.ajar && back ? cw * .94 : 0), z = F - (back ? .036 : .012), e = back ? 1 : -1; b(wh, cw + .012, H - .138, .022, x, .084, z, .0015); b(wd, .014, H - .138, .024, x + e * (cw / 2 - .001), .084, z + .0005, .001) }
      else for (let i = 0; i < n; i++) { const x = dc - dw / 2 + cw * (i + .5), from = G.children.length, side = n > 1 && i % 2 ? -1 : 1; b(wh, cw - .004, y1 - .096, .02, x, .084, F - .011, .0015); b(wh, cw - .004, H - y1 - .076, .02, x, y1 + .022, F - .011, .0015); if (it.ajar) swing(from, x - side * cw / 2, F, -side * AJAR) } if (!it.sliding) b(it.vanity ? wh : wd, dw, .016, .018, dc, y1 - .006, F - (it.vanity ? .02 : .014), .002)
      if (bay && it.vanity) {
        // A dressing table: drawer and wood top at sitting height, mirror behind, two shelves above.
        const cx = end * (W / 2 - bay / 2), iw = bay - .036, T = .74; b(wh, .018, H - .05, D, cx - end * (bay / 2 - .009), 0, 0, .001); b(wh, bay - .02, H - .05, .012, cx, 0, -F + .006, .001)
        if (side) { b(wh, bay - .004, H - .06, .02, cx, .008, F - .01, .0015); b(wh, .022, H - .05, .03, cx + end * (bay / 2 - .011), 0, -F + .015, .001); add(new THREE.PlaneGeometry(D - .06, 1.74 - T - .03), mirror(), cx - end * (bay / 2 - .02), (1.74 + T + .03) / 2, 0, 0, end * Math.PI / 2); b(wh, .02, .15, D - .05, cx + end * (bay / 2 - .02), T - .16, 0, .0015) }
        else { b(wh, .018, H - .05, D, cx + end * (bay / 2 - .009), 0, 0, .001); add(new THREE.PlaneGeometry(iw, 1.74 - T - .03), mirror(), cx, (1.74 + T + .03) / 2, -F + .0135); const from = G.children.length; b(wh, iw, .15, .02, cx, T - .16, F - .02, .0015); if (it.ajar) { tray(wh, iw - .02, .09, D - .1, cx, T - .13, -.03); slide(from, (D - .1) * .5) } }
        if (side || !it.ajar) b(wh, iw, .12, D - .08, cx, T - .13, 0, .001); b(wd, iw + .01, .03, D - .035, cx, T, 0, .002); for (const y of [1.74, 2.14]) b(wd, iw, .035, D - .04, cx, y, 0, .002)
        const pots = [['#d9b36a', .022, .07], ['#eceae5', .026, .11], ['#7d3340', .022, .09], ['#3b6f95', .034, .045], ['#ddd8cf', .02, .13], ['#2b2b2d', .021, .1]] as [string, number, number][]; pots.forEach(([c, r, h], i) => { const u = (i - 2.5) * .068, v = i % 2 ? .05 : -.02, X = side ? cx + v : cx + u * (iw / .44), Z = side ? u * (D / .5) : v; add(cyl(r, r, h, 24), plain(c, .3), X, T + .03 + h / 2, Z); add(cyl(r * .8, r * .8, .02, 24), plain('#c9a860', .3, .8), X, T + .04 + h, Z) })
      } else if (bay) {
        const cx = end * (W / 2 - bay / 2), iw = bay - .036; for (const s of [-1, 1]) b(wh, .018, side && s === end ? y1 - .09 : H - .13, D, cx + s * (bay / 2 - .009), .08, 0, .001); if (!front) b(wh, bay - .004, H - y1 - .076, .02, cx, y1 + .022, F - .011, .0015); if (front && side) b(wh, .018, H - y1 - .06, .018, cx + end * (bay / 2 - .009), y1 + .01, -F + .012, .001); b(wh, iw, H - .13, .012, cx, .08, -F + .008, .001)
        const dh = (y1 - .1) / 3; for (let i = 0; i < 3; i++) { const from = G.children.length; b(wh, iw - .002, dh - .016, .02, cx, .09 + i * dh, F - .012, .0015); if (it.ajar) { tray(wh, iw - .02, dh * .6, D - .08, cx, .1 + i * dh, -.03); slide(from, (D - .08) * (.7 - .5 * i / 3)) } } if (!it.ajar) b(dk, iw, y1 - .12, .01, cx, .09, F - .03, .001); b(wd, iw, .022, D - .015, cx, y1 - .012, 0, .002)
        const s2 = H - .42, s1 = s2 - .36; for (const y of [s1, s2]) b(wd, iw, .022, D - .03, cx, y, 0, .002)
        const ry = s1 - .08; add(cyl(.011, .011, iw, 20), plain('#9b9c9d', .3, .8), cx, ry, 0, 0, 0, Math.PI / 2)
        const L = Math.min(.68, ry - y1 - .2); for (const [i, [c, sl, k]] of ([['#b98f68', true, 1], ['#efece4', false, 1.08], ['#d9d7c6', true, .94], ['#8b8f94', true, 1.02]] as [string, boolean, number][]).entries()) {
          const x = cx - iw / 2 + .075 + i * ((iw - .14) / 3), r = .05 * Math.sin(i * 2.1); add(garment(L * k, sl, i * 1.7 + 1), surface(i === 1 ? 'linen' : 'wool', c, { side: THREE.DoubleSide }), x, ry + .03, 0, 0, r)
          add(new THREE.TorusGeometry(.016, .0018, 8, 20, Math.PI * 1.35), metal, x, ry + .006, 0, 0, Math.PI / 2 + r); for (const s of [-1, 1]) add(cyl(.0055, .0075, .2, 10), wood, x, ry - .1, s * .09, s * 1.18, r)
        }
        const bag = (c: string, y: number, w: number, h: number) => { const m = surface('leather', c, { rough: .7 }); b(m, w, h, .12, cx, y, .06, .022, .01); b(m, w * 1.01, h * .55, .014, cx, y + h * .43, .127, .006, .004); b(plain('#b79a5e', .3, .9), .03, .02, .01, cx, y + h * .42, .137, .002); const t = add(new THREE.TorusGeometry(w * .27, .006, 10, 30, Math.PI), m, cx, y + h - .005, .06); t.scale.y = 1.15 }
        bag('#b98a66', s2 + .022, .27, .17); bag('#242426', s1 + .022, .28, .16)
      } break
    }
    case 'curtain': {
      // `span` is the width of each drawn-back side in cm; with `rows` a thin day curtain runs the whole way behind them.
      const m = sheer(it.color ?? pal.stone); add(cyl(.011, .011, W, 16), sec, 0, H - .02, 0, 0, 0, Math.PI / 2)
      const fall = (cw: number, x0: number, z0: number, mt: THREE.Material, deep: number) => {
        const g = new THREE.PlaneGeometry(cw, H - .05, Math.max(90, Math.round(cw * 110)), 6), p = g.attributes.position, n = it.span ? 64 : 48 / cw
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), t = .5 - p.getY(i) / H; p.setZ(i, (Math.sin(x * n) * (.026 + .008 * t) + Math.sin(x * 23) * .008) * deep) }
        g.computeVertexNormals(); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * cw * 2, uv.getY(i) * H); add(g, mt, x0, (H - .05) / 2 + .01, z0)
      }
      const cw = it.span ? Math.min(W / 2, it.span / 100) : W * .24; for (const s of [-1, 1]) fall(cw, s * (W / 2 - cw / 2), it.rows ? .03 : 0, m, 1)
      if (it.rows) fall(W, 0, -.03, voile('#f4f2ee'), .2); break
    }
    case 'ac': b(white, W, H, D, 0, 0, 0, .035); b(dark, W - .1, .008, .05, 0, .012, D / 2 - .05, .002); break
    case 'stairs': { const n = Math.max(3, Math.round(it.h / 17)); for (let i = 0; i < n; i++) { b(main, W, .03, D / n + .025, 0, (H * (i + 1)) / n - .03, D / 2 - (D * (i + .5)) / n, .004); b(sec, W - .01, H / n - .03, .015, 0, (H * i) / n, D / 2 - (D * i) / n - .008) } break }
    case 'column': b(surface('plaster', pal.wall, { bump: .1 }), W, H, D, 0, 0, 0, .002); break
    case 'screen': { const n = Math.round(W / .05); for (let i = 0; i < n; i++) b(main, .022, H, D * .6, -W / 2 + (W * (i + .5)) / n, 0); b(main, W, .03, D * .7, 0, 0); b(main, W, .03, D * .7, 0, H - .03); break }
    default: b(main, W, H, D)
  }
  function books(x: number, y: number, w: number) {
    const c = [pal.accent, '#e9e4d8', pal.fabric, '#3b3f45', '#cfc6b4', pal.wood]; let q = 0, i = 0
    while (q < w) { const t = .018 + ((i * 7) % 5) * .005, h = .2 + ((i * 11) % 6) * .015; b(plain(c[(i * 5) % 6], .8), t, h, .16, x + q + t / 2, y, -.02, .002); q += t + .001; i++ }
  }
  return G
}
