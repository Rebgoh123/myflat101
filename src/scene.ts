import * as THREE from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import type { Engine } from './engine'
import { analyse, type Level } from './model'
async function pack(e: Engine): Promise<Kept> {
  const flat = e.flatten(true), only = new THREE.Scene(), mats: object[] = []; let i = 0
  for (const o of [...flat.children]) { const k = o as THREE.Mesh; if (!k.isMesh) continue; const m = k.material as THREE.MeshStandardMaterial, c = m.clone(); c.name = 'm' + i; mats.push({ n: 'm' + i++, key: m.name, color: m.color?.toArray() }); if (c.emissive) c.emissive.set(0); k.material = c; only.add(k) }
  const glb = await new GLTFExporter().parseAsync(only, { binary: true, maxTextureSize: 2048 }) as ArrayBuffer
  return { glb, mats }
}
/** The home exactly as shown, as one file Blender can read, with its lamps, windows, sun and camera beside it. */
export type Kept = { glb: ArrayBuffer; mats: object[] }
export async function sceneFor(e: Engine, keep?: { now?: Kept }) {
  e.camera.updateMatrixWorld(); const { glb, mats } = keep?.now ?? await pack(e); if (keep) keep.now = { glb, mats }
  const lamps = new THREE.Scene(); e.fittings(lamps); const wins = new THREE.Scene(); for (const w of e.windows()) wins.add(w.l)
  const list = (s: THREE.Scene) => (s.children as THREE.RectAreaLight[]).map(l => { l.updateMatrixWorld(true); return { m: l.matrixWorld.toArray(), w: l.width, h: l.height, i: l.intensity, c: l.color.toArray() } })
  return { glb, info: { mats, lamps: list(lamps), windows: list(wins), cam: { m: e.camera.matrixWorld.toArray(), fov: e.camera.fov }, target: e.orbit.target.toArray(), room: (e.only?.poly ?? []).map(q => [q.x / 100, q.y / 100]), y0: e.y0, sun: { p: e.sun.position.toArray(), t: e.sun.target.position.toArray() } } }
}
/** The measured plan as a picture, with the place it covers in centimetres, so it can lie under the room. */
export async function planPicture(svg: SVGSVGElement, scale = 4, dims?: Level, furnished = false) {
  const c = svg.cloneNode(true) as SVGSVGElement, A = svg.querySelectorAll('*'), B = c.querySelectorAll('*'); A.forEach((a, i) => { const q = getComputedStyle(a); for (const k of ['fill', 'stroke', 'stroke-width', 'opacity', 'fill-opacity', 'font', 'text-anchor', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'paint-order', 'display']) (B[i] as SVGElement).style.setProperty(k, q.getPropertyValue(k)) })
  if (dims) c.querySelectorAll(furnished ? '.grid,.selbox' : '.grid,.items,.selbox').forEach(g => g.remove())
  const r = svg.getBoundingClientRect(), M = (svg.querySelector('g') as SVGGElement).getScreenCTM()!.inverse(), p = new DOMPoint(r.x, r.y).matrixTransform(M), q = new DOMPoint(r.right, r.bottom).matrixTransform(M); c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.setAttribute('width', '' + r.width); c.setAttribute('height', '' + r.height)
  const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(c)); await im.decode(); const k = document.createElement('canvas'); k.width = r.width * scale; k.height = r.height * scale; const x = k.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, k.width, k.height); x.drawImage(im, 0, 0, k.width, k.height)
  if (dims) {
    // Dimension chains on all four sides: each room edge, then the whole length, in millimetres.
    const F = analyse(dims).faces.filter(f => f.room), all = F.flatMap(f => f.poly), X = all.map(p => p.x), Y = all.map(p => p.y), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), sx = k.width / (q.x - p.x), sy = k.height / (q.y - p.y)
    const near = (V: number[]) => [...new Set(V.map(v => Math.round(v)))].sort((a, b) => a - b).reduce<number[]>((o, v) => (o.length && v - o[o.length - 1] < 45 ? o : [...o, v]), [])
    x.strokeStyle = '#8d9095'; x.fillStyle = '#5b5f66'; x.lineWidth = 1.1 * sx; x.font = `500 ${13 * sx}px 'Geist Variable',system-ui,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'
    const chain = (V: number[], at: number, up: boolean) => { for (let i = 0; i + 1 < V.length; i++) { const a = V[i], b = V[i + 1]; x.save(); if (up) { x.translate((at - p.x) * sx, (b - p.y) * sy); x.rotate(-Math.PI / 2) } else x.translate((a - p.x) * sx, (at - p.y) * sy); const l = (b - a) * sx; x.beginPath(); x.moveTo(0, 0); x.lineTo(l, 0); for (const e of [0, l]) { x.moveTo(e, -7 * sx); x.lineTo(e, 7 * sx); x.moveTo(e - 4 * sx, 4 * sx); x.lineTo(e + 4 * sx, -4 * sx) } x.stroke(); x.fillText(String(Math.round((b - a) * 10)), l / 2, -5 * sx); x.restore() } }
    const side = (t: (q: { x: number; y: number }) => boolean, k: 'x' | 'y') => near(all.filter(t).map(q => q[k])), mx = (x0 + x1) / 2, my = (y0 + y1) / 2
    chain([x0, ...side(q => q.y < my, 'x').filter(v => v > x0 + 45 && v < x1 - 45), x1], y0 - 55, false); chain([x0, x1], y0 - 95, false); chain([x0, ...side(q => q.y > my, 'x').filter(v => v > x0 + 45 && v < x1 - 45), x1], y1 + 60, false); chain([x0, x1], y1 + 100, false)
    chain([y0, ...side(q => q.x < mx, 'y').filter(v => v > y0 + 45 && v < y1 - 45), y1], x0 - 55, true); chain([y0, y1], x0 - 95, true); chain([y0, ...side(q => q.x > mx, 'y').filter(v => v > y0 + 45 && v < y1 - 45), y1], x1 + 60, true); chain([y0, y1], x1 + 100, true)
  }
  return { url: k.toDataURL('image/jpeg', .92), at: [p.x, p.y, q.x, q.y] }
}
