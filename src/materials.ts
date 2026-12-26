import * as THREE from 'three'
import type { Slab, FloorKind, Pattern } from './model'
import type { Role } from './catalog'
import { assetUrl } from './files'
const URLS = import.meta.glob('./assets/tex/*.webp', { query: '?url', eager: true, import: 'default' }) as Record<string, string>
const cache = new Map<string, THREE.Texture>()
const busy = new Set<string>()
export const texturesReady = async () => { while (busy.size) await new Promise(r => setTimeout(r, 30)) }
let onLoad = () => {}
export const onTexture = (f: () => void) => { onLoad = f }
// metres covered by one repeat of each photographed surface
const SIZE: Record<string, number> = { planks: 1.9, herring: 1.5, concrete: 3, stone: 1.8, terrazzo: 1.6, tile: 1.8, oak: 1.3, walnut: 1.3, linen: .45, velvet: .6, leather: .5, wool: .3, boucle: .19, travertine: 1.1, plaster: 2.4 }
function tex(name: string, k: 'd' | 'n' | 'r') {
  const id = name + '_' + k; let t = cache.get(id)
  if (!t) {
    t = new THREE.TextureLoader().load(assetUrl(URLS[`./assets/tex/${name.split('@')[0]}_${k}.webp`]), () => { busy.delete(id); onLoad() }, undefined, () => busy.delete(id)); busy.add(id)
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8
    t.repeat.setScalar(1 / (+name.split('@')[1] || SIZE[name])); if (k === 'd') t.colorSpace = THREE.SRGBColorSpace
    cache.set(id, t)
  }
  return t
}
const mats = new Map<string, THREE.Material>()
/** Materials with a big picture drawn for one colour, the longest unused first. Only the latest are kept, so trying many colours cannot fill the memory. */
const drawn = new Set<string>(), SHARED = /^(own|vinyl|slab|st|pol)\||^w\|(lime|emboss)\|/
const once = <T extends THREE.Material>(key: string, f: () => T): T => {
  let m = mats.get(key); if (m) { if (drawn.delete(key)) drawn.add(key); return m as T }
  m = f(); m.name = key; mats.set(key, m)
  if ((m as THREE.MeshStandardMaterial).map instanceof THREE.CanvasTexture && !SHARED.test(key)) { drawn.add(key); if (drawn.size > 40) { const old = drawn.values().next().value!, q = mats.get(old) as THREE.MeshStandardMaterial | undefined; drawn.delete(old); mats.delete(old); q?.map?.dispose(); q?.dispose() } }
  return m as T
}
/** Textures are normalised to 200/255 grey, so dividing that out makes the swatch colour true. */
const tint = (c: string) => { const k = new THREE.Color(c); const f = 1 / Math.pow(200 / 255, 2.2); return k.multiplyScalar(f) }
export function surface(name: string, color: string, o: { rough?: number; bump?: number; side?: THREE.Side } = {}) {
  return once(`s|${name}|${color}|${o.rough}|${o.bump}|${o.side}`, () => new THREE.MeshStandardMaterial({ side: o.side ?? THREE.FrontSide,
    color: tint(color), map: tex(name, 'd'), normalMap: tex(name, 'n'), roughnessMap: tex(name, 'r'),
    normalScale: new THREE.Vector2(o.bump ?? .8, o.bump ?? .8), roughness: o.rough ?? 1, metalness: 0,
  }))
}
export const paint = (color: string) => once('p|' + color, () => new THREE.MeshStandardMaterial({ shadowSide: THREE.DoubleSide, color, roughness: .93, normalMap: tex('plaster', 'n'), normalScale: new THREE.Vector2(.12, .12) }))
export const plain = (color: string, rough = .5, metal = 0) => once(`f|${color}|${rough}|${metal}`, () => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }))
export const gloss = (color: string) => once('g|' + color, () => new THREE.MeshPhysicalMaterial({ color, roughness: .16, clearcoat: .6, clearcoatRoughness: .08 }))
export const glass = () => once('glass', () => new THREE.MeshStandardMaterial({ color: '#dfeaec', roughness: .04, metalness: .1, transparent: true, opacity: .13, depthWrite: false }))
export const mirror = () => once('mirror', () => new THREE.MeshStandardMaterial({ color: '#eef1f2', roughness: .03, metalness: 1 }))
export const sheer = (color: string) => once('sheer|' + color, () => new THREE.MeshStandardMaterial({ color, map: tex('linen', 'd'), normalMap: tex('linen', 'n'), roughness: 1, side: THREE.DoubleSide }))
export const cloth = (color: string) => surface('linen', color, { side: THREE.DoubleSide, bump: .6 })
/** Pinstriped cotton, drawn once per colour pair. One repeat covers 24 cm. */
export const stripes = (base: string, line: string) => once(`st|${base}|${line}`, () => {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const x = c.getContext('2d')!; x.fillStyle = base; x.fillRect(0, 0, 512, 64); x.fillStyle = line; for (let i = 0; i < 4; i++) { x.globalAlpha = .85; x.fillRect(60 + i * 128, 0, 6, 64) }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(1 / .24); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return new THREE.MeshStandardMaterial({ map: t, roughness: 1, side: THREE.DoubleSide })
})
/** Concrete-look porcelain, 60 × 120 cm, staggered with fine joints. Drawn from the photographed concrete. */
let slabs: THREE.CanvasTexture | null = null
const slabTex = () => { if (slabs) return slabs
  const N = 2048, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d')!; x.fillStyle = '#c8c8c8'; x.fillRect(0, 0, N, N); const t = slabs = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(1 / 2.4); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16
  const im = new Image(); busy.add('slab'); im.onerror = () => busy.delete('slab'); im.onload = () => {
    const w = N / 2, h = N / 4; for (let r = 0; r < 4; r++) for (let i = -1; i < 2; i++) { const X = i * w + (r % 2 ? w / 2 : 0), Y = r * h, k = r * 3 + ((i + 2) % 2); x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); const sx = ((k * 37) % 11) / 11 * im.width * .5, sy = ((k * 53) % 13) / 13 * im.height * .7; x.drawImage(im, sx, sy, im.width * .48, im.height * .24, X, Y, w, h); x.globalAlpha = .05; x.fillStyle = k % 3 ? '#000' : '#fff'; x.fillRect(X, Y, w, h); x.globalAlpha = .5; x.fillStyle = '#b9b8b6'; x.fillRect(X, Y, w, h); x.restore(); x.strokeStyle = 'rgba(70,70,70,.55)'; x.lineWidth = 2.4; x.strokeRect(X, Y, w, h) }
    t.needsUpdate = true; busy.delete('slab'); onLoad() }; im.src = assetUrl(URLS['./assets/tex/concrete_d.webp']); return t }
/** Slats that daylight shines through. Only photos switch the glow on. */
export const slat = (color: string) => once('slat|' + color, () => { const m = new THREE.MeshStandardMaterial({ color, roughness: .5, emissive: color, emissiveIntensity: 0 }); slats.add(m); return m })
export const slats = new Set<THREE.MeshStandardMaterial>()
/** The inside of a niche washed by its own light strip. */
export const lit = (color: string) => once('lit|' + color, () => new THREE.MeshStandardMaterial({ color, roughness: .7, emissive: '#ffd9a0', emissiveIntensity: .16 }))
export const glow = once('glow', () => new THREE.MeshStandardMaterial({ color: '#fff6e8', emissive: '#ffdfb0', emissiveIntensity: 0, roughness: .6 }))
const picture = (name: string) => { const im = new Image(); im.src = assetUrl(URLS[`./assets/tex/${name}.webp`]); return im }
/** Vinyl planks, 18 × 122 cm: single boards cut from the photographed timber and laid with a random stagger. */
const BOARDS = [[33, 30], [95, 454], [158, 376], [220, 291], [282, 450], [345, 375], [407, 301]]
let vinyl: THREE.CanvasTexture | null = null
const vinylTex = () => { if (vinyl) return vinyl
  const W = 1800, H = 2048, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!; x.fillStyle = '#c8c8c8'; x.fillRect(0, 0, W, H); const t = vinyl = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 2.16, 1 / 2.44); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16
  const im = picture('planks_d'); busy.add('vinyl'); im.onerror = () => busy.delete('vinyl'); im.onload = () => {
    const w = W / 12, h = H / 2, k = im.width / 500; for (let i = 0; i < 12; i++) for (let j = -1; j < 2; j++) {
      const q = (i * 5 + (j + 2) % 2 * 3) % 7, [ty, seam] = BOARDS[q], Y = j * h + ((i * 397) % 1000) / 1000 * h, flip = (i + j) % 2 ? -1 : 1, sx = ((seam + 8) * k) % im.width, sl = 320 * k, sy = (ty + 2) * k, sh = 58 * k
      x.save(); x.beginPath(); x.rect(i * w, Y, w, h); x.clip(); x.translate(i * w + w / 2, Y + h / 2); x.rotate(Math.PI / 2 * flip); const a = Math.min(sl, im.width - sx); x.drawImage(im, sx, sy, a, sh, -h / 2, -w / 2, h * a / sl + 1, w); if (a < sl) x.drawImage(im, 0, sy, sl - a, sh, -h / 2 + h * a / sl, -w / 2, h * (1 - a / sl), w)
      x.globalAlpha = .035 + .02 * (q % 3); x.fillStyle = q % 2 ? '#000' : '#fff'; x.fillRect(-h / 2, -w / 2, h, w); x.restore(); x.strokeStyle = 'rgba(40,36,32,.42)'; x.lineWidth = 1.8; x.strokeRect(i * w, Y, w, h) }
    t.needsUpdate = true; busy.delete('vinyl'); onLoad() }; return t }
/** Makes one colour channel join up edge to edge: near an edge it fades into the middle of the picture. */
function seamless(D: Uint8ClampedArray, N: number, q: number) {
  for (const [a, b] of [[1, N], [N, 1]]) for (let j = 0; j < N; j++) { const L = Array.from({ length: N }, (_, i) => D[(i * a + j * b) * 4 + q]); for (let i = 0; i < N; i++) { const e = Math.min(i, N - 1 - i) / (N * .2), w = e >= 1 ? 0 : .5 + .5 * Math.cos(e * Math.PI); D[(i * a + j * b) * 4 + q] = L[i] * (1 - w) + L[(i + (N >> 1)) % N] * w } }
}
/** Polished marble in 60 × 120 cm slabs. Pale stone gets grey veins, dark stone gets pale ones. */
const stones: string[] = []
const marbleTex = (color: string, slab = false) => {
  const N = 1536, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true })!; x.fillStyle = color; x.fillRect(0, 0, N, N); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(1 / 2.4); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16
  const im = picture('marble'), id = 'marble' + color; busy.add(id); im.onerror = () => busy.delete(id); im.onload = () => {
    const w = N / 2, h = N / 4, CUT = [[0, 0], [.5, .1], [.12, .55], [.46, .74], [.3, .28], [.02, .74], [.5, .46], [.2, .02]]
    if (slab) x.drawImage(im, 0, 0, N, N); else for (let r = 0; r < 4; r++) for (let i = 0; i < 2; i++) { const [u, v] = CUT[r * 2 + i], f = (r + i) % 3; x.save(); x.beginPath(); x.rect(i * w, r * h, w, h); x.clip(); x.translate(i * w + w / 2, r * h + h / 2); x.scale(f === 1 ? -1 : 1, f === 2 ? -1 : 1); x.drawImage(im, u * im.width, v * im.height, im.width / 2, im.height / 4, -w / 2, -h / 2, w, h); x.restore() }
    const d = x.getImageData(0, 0, N, N), D = d.data; if (slab) seamless(D, N, 1); const k = new THREE.Color(color), b = [k.r, k.g, k.b].map(q => Math.round(255 * Math.pow(q, 1 / 2.2))), lum = (b[0] * .3 + b[1] * .59 + b[2] * .11) / 255, dark = lum < .5, V = color === '#f3efe8' ? [196, 150, 84] : dark ? [214, 206, 190] : b.map(q => q * .52 + 8), cl = dark ? .5 : .1
    for (let i = 0; i < D.length; i += 4) { const e = Math.min(1, (D[i] * .8 + D[i + 2] * .4) / 255) * (dark ? .8 : .92), g = 1 + (D[i + 1] / 255 - .5) * cl * -1; for (let q = 0; q < 3; q++) D[i + q] = (b[q] * (1 - e) + V[q] * e) * g }
    x.putImageData(d, 0, 0); x.strokeStyle = dark ? 'rgba(0,0,0,.6)' : 'rgba(90,86,80,.38)'; x.lineWidth = 1.6; if (!slab) for (let r = 0; r < 4; r++) for (let i = 0; i < 2; i++) x.strokeRect(i * w, r * h, w, h)
    t.needsUpdate = true; busy.delete(id); onLoad() }; return t }
/** What each floor is made of, with the colours people usually choose. */
export const FLOORING: { kind: FloorKind; name: string; /** Short size under the picture, then the same in words. */ size: string; each: string; note: string; colors: [string, string][] }[] = [
  { kind: 'vinyl', name: 'Vinyl', size: '18 × 122 cm', each: 'Each plank is 18 × 122 cm', note: 'Wood look, warm underfoot, easy to lay over tiles', colors: [['Light oak', '#d2b48e'], ['Natural oak', '#b88f64'], ['Walnut', '#7f5a3e'], ['Grey oak', '#aaa59c'], ['White oak', '#e0d5c3']] },
  { kind: 'polished', name: 'Marble', size: '60 × 120 cm', each: 'Each slab is 60 × 120 cm', note: 'Polished stone with veins', colors: [['White', '#f0eeea'], ['Cream', '#e8dcc8'], ['Grey', '#b9b8b6'], ['Black', '#26262a'], ['Green', '#38504a']] },
  { kind: 'tile', name: 'Tiles', size: '60 × 60 cm', each: 'Each tile is 60 × 60 cm', note: 'Large plain tiles', colors: [['White', '#ecebe8'], ['Beige', '#d9cfbf'], ['Light grey', '#c9c9c7'], ['Dark grey', '#6e7073']] },
  { kind: 'slab', name: 'Concrete look', size: '60 × 120 cm', each: 'Each tile is 60 × 120 cm', note: 'Matt grey porcelain tiles', colors: [['Light grey', '#cbc9c5'], ['Warm grey', '#bdb4a7'], ['Charcoal', '#6b6b6c']] },
  { kind: 'wood', name: 'Timber', size: '24 × 190 cm', each: 'Each board is about 24 × 190 cm', note: 'Real wood boards', colors: [['Oak', '#c9a67c'], ['Birch', '#dcc3a0'], ['Teak', '#a8693d'], ['Dark oak', '#6f4b34']] },
  { kind: 'herringbone', name: 'Herringbone', size: 'Small blocks', each: 'Each block is about 12 cm long', note: 'Wood blocks in a zigzag', colors: [['Oak', '#c39a6b'], ['Teak', '#a8693d'], ['Walnut', '#7d4e2d'], ['Grey', '#a49d93']] },
  { kind: 'terrazzo', name: 'Terrazzo', size: '20 × 20 cm', each: 'Each tile is 20 × 20 cm', note: 'Stone chips, smooth finish', colors: [['White', '#e6e4de'], ['Grey', '#bdbdbb'], ['Mint', '#cfe0d6'], ['Pink', '#e3c7bd']] },
  { kind: 'marble', name: 'Stone tile', size: 'Mixed sizes', each: 'Tiles are a mix, about 40 to 70 cm', note: 'Soft natural stone, no shine', colors: [['Sand', '#ddd5c7'], ['Stone', '#c5beb2'], ['Slate', '#77787a']] },
  { kind: 'concrete', name: 'Cement', size: 'No tiles', each: 'One smooth surface with no joints', note: 'Smooth cement screed', colors: [['Light', '#b9b8b5'], ['Mid', '#8c8a86'], ['Dark', '#5b5c5f']] },
]
/** A small square picture of a floor, about 1.1 m across. */
const pics = new Map<string, Promise<string>>()
export function floorPic(kind: FloorKind, color: string): Promise<string> {
  const own = mine.get(kind); if (own) return Promise.resolve(own.src); const key = kind + color; let p = pics.get(key); if (p) return p
  p = (async () => {
    const m = floorMat(kind, color) as THREE.MeshStandardMaterial; await texturesReady(); const im = m.map!.image as CanvasImageSource & { width: number; height: number }, W = 168, H = 112, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true })!, rx = m.map!.repeat.x, ry = m.map!.repeat.y, w = Math.min(1, 1.35 * rx) * im.width, h = Math.min(1, .9 * ry) * im.height
    x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, w, h, 0, 0, W, H); if (kind !== 'polished') { const d = x.getImageData(0, 0, W, H), D = d.data, k = new THREE.Color(color), b = [k.r, k.g, k.b].map(q => Math.pow(q, 1 / 2.2) * 255 / 200); for (let i = 0; i < D.length; i += 4) for (let q = 0; q < 3; q++) D[i + q] *= b[q]; x.putImageData(d, 0, 0) }
    return c.toDataURL('image/jpeg', .85)
  })(); pics.set(key, p); return p
}
/** Floor pictures people brought in, by the kind their rooms carry. */
const mine = new Map<string, Pattern>()
export const ownFloors = (l?: Pattern[]) => l?.forEach(p => mine.set('own_' + p.id, p))
export const ownFloor = (kind: string) => mine.get(kind)
function ownTex(p: Pattern) {
  const id = 'own' + p.id + p.w, t = new THREE.Texture(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(100 / p.w, 100 / p.h); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; const im = new Image(); t.image = im; busy.add(id); im.onload = () => { t.needsUpdate = true; busy.delete(id); onLoad() }; im.onerror = () => busy.delete(id); im.src = p.src; return t
}
/** Warm light spreading over a ceiling, strongest beside the hidden strip. */
let washed: THREE.MeshBasicMaterial | null = null
export const wash = () => { if (washed) return washed; const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d')!, d = x.createImageData(4, 256); for (let y = 0; y < 256; y++) { const v = 1 - y / 255, k = Math.pow(v, 2.2) * 255; for (let i = 0; i < 4; i++) { const o = (y * 4 + i) * 4; d.data[o] = k; d.data[o + 1] = k * .8; d.data[o + 2] = k * .52; d.data[o + 3] = 255 } } x.putImageData(d, 0, 0); return washed = new THREE.MeshBasicMaterial({ name: 'wash', map: new THREE.CanvasTexture(c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: .3 }) }
export function floorMat(kind: FloorKind, color: string) {
  if (kind.startsWith('own_')) { const p = mine.get(kind); return p ? once(`own|${kind}|${p.w}`, () => new THREE.MeshStandardMaterial({ map: ownTex(p), roughness: .5 })) : plain(color, .55) }
  if (kind === 'vinyl') return once('vinyl|' + color, () => new THREE.MeshStandardMaterial({ color: tint(color), map: vinylTex(), bumpMap: vinylTex(), bumpScale: 1.1, roughness: .42 }))
  if (kind === 'polished') {
    // Each colour has its own picture, so only the last few are kept.
    if (!stones.includes(color)) { stones.push(color); if (stones.length > 8) { const old = 'pol|' + stones.shift(), m = mats.get(old) as THREE.MeshStandardMaterial | undefined; m?.map?.dispose(); m?.dispose(); mats.delete(old) } }
    return once('pol|' + color, () => new THREE.MeshStandardMaterial({ map: marbleTex(color), roughness: .12 }))
  }
  if (kind === 'slab') return once('slab|' + color, () => new THREE.MeshStandardMaterial({ color: tint(color), map: slabTex(), normalMap: tex('concrete', 'n'), normalScale: new THREE.Vector2(.18, .18), roughnessMap: tex('concrete', 'r'), roughness: .62, bumpMap: null }))
  const n = { wood: 'planks', herringbone: 'herring', tile: 'tile', marble: 'stone', terrazzo: 'terrazzo', concrete: 'concrete' }[kind as 'wood']
  return surface(n, color, { rough: kind === 'wood' || kind === 'herringbone' ? .85 : kind === 'concrete' ? .8 : .55, bump: kind === 'tile' || kind === 'marble' ? .45 : .6 })
}
/** Specks pressed into engineered or natural stone. One repeat covers 40 cm. */
const speckled = (color: string, bold: boolean) => { const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d')!; x.fillStyle = color; x.fillRect(0, 0, N, N); let k = 7; const R = () => (k = k * 16807 % 2147483647) / 2147483647
  for (let i = 0; i < (bold ? 9000 : 5200); i++) { const X = R() * N, Y = R() * N, r = bold ? 1.5 + R() * R() * 11 : .7 + R() * R() * 3.4, a = R() * 6.3; x.globalAlpha = bold ? .16 + R() * .4 : .1 + R() * .26; x.fillStyle = R() < .52 ? '#fff' : R() < .5 ? '#000' : '#7a6a5a'; for (const dx of X < 14 ? [0, N] : X > N - 14 ? [0, -N] : [0]) for (const dy of Y < 14 ? [0, N] : Y > N - 14 ? [0, -N] : [0]) { x.beginPath(); x.ellipse(X + dx, Y + dy, r, r * (.45 + R() * .5), a, 0, 7); x.fill() } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(1 / .4); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t }
/** A worktop: matt sintered stone, specked quartz, bold granite, veined marble or oiled wood. */
export function slabMat(slab: Slab, color: string): THREE.Material {
  switch (slab) {
    case 'sintered': return surface('concrete', color, { rough: .75, bump: .12 })
    case 'quartz': return once('top|quartz|' + color, () => new THREE.MeshStandardMaterial({ map: speckled(color, false), roughness: .24 }))
    case 'granite': return once('top|granite|' + color, () => new THREE.MeshStandardMaterial({ map: speckled(color, true), roughness: .14 }))
    case 'marble': return once('w|marble|' + color, () => new THREE.MeshStandardMaterial({ map: marbleTex(color, true), roughness: .1 }))
    case 'wood': return roleMat('wood', color)
  }
}
export function roleMat(role: Role, color: string): THREE.Material {
  switch (role) {
    case 'wood': return surface('oak', color, { rough: .9, bump: .5 })
    case 'fabric': return surface('linen', color)
    case 'accent': return surface('wool', color)
    case 'stone': return plain(color, .28)
    case 'metal': return plain(color, .34, .9)
    case 'white': return gloss(color)
    case 'dark': return plain(color, .32)
    default: return plain(color, .6)
  }
}
const rgb = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
/** Recolours a photographed weave. With two colours the high threads take the first and the low ones the second. */
function thread(x: CanvasRenderingContext2D, w: number, h: number, a: string, b?: string, lift = 1) {
  const px = x.getImageData(0, 0, w, h), D = px.data, A = rgb(a), B = b ? rgb(b) : A, n = new Uint32Array(256); for (let i = 0; i < D.length; i += 4) n[D[i + 1]]++
  const at = (q: number) => { let s = 0, i = 0; while (i < 255 && (s += n[i]) < (D.length / 4) * q) i++; return i }, lo = at(.06), hi = Math.max(lo + 8, at(.94)), mid = Math.max(1, at(.5))
  for (let i = 0; i < D.length; i += 4) { const v = D[i + 1], t = Math.min(1, Math.max(0, (v - lo) / (hi - lo))), s = t * t * (3 - 2 * t), g = Math.max(.3, 1 + (v / mid - 1) * lift); for (let k = 0; k < 3; k++) D[i + k] = b ? (B[k] + (A[k] - B[k]) * s) * (.9 + .14 * t) : A[k] * g }
  x.putImageData(px, 0, 0)
}
/** Upholstery in any cloth, plain or two-tone. */
export function woven(name: string, color: string, fleck?: string, o: { bump?: number; side?: THREE.Side } = {}): THREE.MeshStandardMaterial {
  if (!fleck) return surface(name, color, { bump: o.bump ?? 1.1, side: o.side })
  return once(`w|${name}|${color}|${fleck}|${o.bump}|${o.side}`, () => {
    const id = `weave ${name} ${color} ${fleck}`, c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d', { willReadFrequently: true })!; x.fillStyle = color; x.fillRect(0, 0, 1024, 1024)
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(1 / (+name.split('@')[1] || SIZE[name])); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
    const im = new Image(); busy.add(id); im.onerror = () => busy.delete(id); im.onload = () => { x.drawImage(im, 0, 0, 1024, 1024); thread(x, 1024, 1024, color, fleck); t.needsUpdate = true; busy.delete(id); onLoad() }; im.src = assetUrl(URLS[`./assets/tex/${name}_d.webp`])
    return new THREE.MeshStandardMaterial({ map: t, normalMap: tex(name, 'n'), roughnessMap: tex(name, 'r'), normalScale: new THREE.Vector2(o.bump ?? 1.1, o.bump ?? 1.1), roughness: 1, side: o.side ?? THREE.FrontSide })
  })
}
/** The same cloth where the shape has its own way of laying out pictures: `k` is how many metres one unit covers. */
export function fitted(name: string, color: string, fleck: string | undefined, k: number) {
  const m = woven(name, color, fleck); return once(`${m.name}|x${k.toFixed(3)}`, () => { const c = m.clone(); for (const p of ['map', 'normalMap', 'roughnessMap'] as const) if (m[p]) { const src = m[p]!, t = src.clone(); t.repeat.setScalar(k / SIZE[name]); c[p] = t; const wait = () => { if (busy.size) setTimeout(wait, 40); else { t.needsUpdate = true; onLoad() } }; if (busy.size) wait() } return c })
}
/** New colours for the chosen parts of a scanned surface, keeping its real grain and wear. */
export function dyed(m: THREE.MeshStandardMaterial, parts: { is: (h: number, s: number, v: number) => boolean; to: string }[]) {
  const im = m.map?.image as (CanvasImageSource & { width: number; height: number }) | undefined; if (!im || !parts.length) return m
  return once(`d|${m.uuid}|${parts.map(p => p.to + p.is).join('|')}`, () => {
    const c = document.createElement('canvas'), w = c.width = im.width, h = c.height = im.height, x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(im, 0, 0); const px = x.getImageData(0, 0, w, h), D = px.data, which = new Int8Array(w * h).fill(-1), sum = parts.map(() => [0, 0])
    for (let i = 0; i < which.length; i++) { const r = D[i * 4], g = D[i * 4 + 1], b = D[i * 4 + 2], M = Math.max(r, g, b), n = Math.min(r, g, b), d = M - n, H = !d ? 0 : (M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60, j = parts.findIndex(p => p.is(H, M ? d / M : 0, M / 255)); which[i] = j; if (j >= 0) { sum[j][0] += r * .3 + g * .59 + b * .11; sum[j][1]++ } }
    const to = parts.map(p => rgb(p.to)), mean = sum.map(([s, n]) => Math.max(4, n ? s / n : 128))
    for (let i = 0; i < which.length; i++) { const j = which[i]; if (j < 0) continue; const l = (D[i * 4] * .3 + D[i * 4 + 1] * .59 + D[i * 4 + 2] * .11) / mean[j], f = Math.min(1.35, Math.max(.35, Math.pow(l, .75))); for (let k = 0; k < 3; k++) D[i * 4 + k] = to[j][k] * f }
    x.putImageData(px, 0, 0); const t = m.map!.clone(); t.source = new THREE.Source(c); t.needsUpdate = true; const n = m.clone(); n.map = t; return n
  })
}
/** Small pictures of cloth for the picker. */
const clothPics = new Map<string, Promise<string>>(), sheets = new Map<string, Promise<HTMLImageElement>>()
export function swatchPic(name: string, a: string, b?: string) {
  const k = `${name}${a}${b}`; if (!clothPics.has(k)) clothPics.set(k, (async () => {
    if (!sheets.has(name)) sheets.set(name, new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = assetUrl(URLS[`./assets/tex/${name}_d.webp`]) }))
    const im = await sheets.get(name)!, c = document.createElement('canvas'), n = c.width = c.height = 104, x = c.getContext('2d', { willReadFrequently: true })!, q = im.width * Math.min(1, .085 / SIZE[name]); x.imageSmoothingQuality = 'high'; x.drawImage(im, im.width * .1, im.height * .1, q, q, 0, 0, n, n); thread(x, n, n, a, b, 1.5); return c.toDataURL('image/webp', .86) })())
  return clothPics.get(k)!
}

/** Wall tiles with real grout, drawn once per size and colour: colour, bumps and shine. Sizes in cm. */
type Tile = { w: number; h: number; nx: number; ny: number; gap: number; shift?: boolean; vary: number; round: number }
export const TILES: Record<string, Tile> = { big: { w: 60, h: 120, nx: 2, ny: 1, gap: .4, vary: .035, round: .3 }, square: { w: 10, h: 10, nx: 10, ny: 10, gap: .3, vary: .07, round: .5 }, subway: { w: 20, h: 7.5, nx: 5, ny: 12, gap: .25, shift: true, vary: .06, round: .45 }, kitkat: { w: 2.4, h: 14.5, nx: 30, ny: 5, gap: .2, vary: .1, round: .5 } }
const relief = new Map<string, { n: THREE.CanvasTexture; r: THREE.CanvasTexture; cells: [number, number, number, number, number][]; W: number; H: number }>()
function tileRelief(id: string) {
  const hit = relief.get(id); if (hit) return hit; const t = TILES[id], S = Math.min(2048, 14 * Math.max(t.w * t.nx, t.h * t.ny)) / Math.max(t.w * t.nx, t.h * t.ny), W = Math.round(t.w * t.nx * S), H = Math.round(t.h * t.ny * S), q = (v: number) => v * S
  const cv = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')!] as const }, [nc, nx] = cv(), [rc, rx] = cv(), cells: [number, number, number, number, number][] = []
  let z = 7; const rnd = () => (z = (z * 16807) % 2147483647) / 2147483647
  nx.fillStyle = '#8080ff'; nx.fillRect(0, 0, W, H); rx.fillStyle = '#00f000'; rx.fillRect(0, 0, W, H)
  for (let j = 0; j < t.ny; j++) for (let i = t.shift && j % 2 ? -1 : 0; i < t.nx; i++) {
    const v = i < 0 ? (cells.find(c => c[1] > q(j * t.h) - 1 && c[1] < q((j + 1) * t.h) && c[0] < 0)?.[4] ?? 0) : rnd() * 2 - 1, x = q(i * t.w + t.gap / 2) + (t.shift && j % 2 ? q(t.w / 2) : 0), y = q(j * t.h + t.gap / 2), w = q(t.w - t.gap), h = q(t.h - t.gap), e = Math.max(1.5, q(t.round * .5)), tx = Math.round(128 + (rnd() - .5) * 5), ty = Math.round(128 + (rnd() - .5) * 5); cells.push([x, y, w, h, v])
    // Every tile sits very slightly off flat, which is what makes real tiled walls glint unevenly.
    nx.fillStyle = `rgb(${tx},${ty},255)`; nx.fillRect(x, y, w, h); for (const [c, a, b, d, f] of [['#4080d8', x, y, e, h], ['#c080d8', x + w - e, y, e, h], ['#80c0d8', x, y, w, e], ['#8040d8', x, y + h - e, w, e]] as [string, number, number, number, number][]) { nx.fillStyle = c; nx.fillRect(a, b, d, f) }
    rx.fillStyle = id === 'big' ? '#006800' : `rgb(0,${Math.round(36 + rnd() * 16)},0)`; rx.fillRect(x, y, w, h)
  }
  if (t.shift) for (const c of cells.filter(c => c[0] < 0)) { const twin = cells.find(k => Math.abs(k[1] - c[1]) < 1 && k[0] + k[2] > W); if (twin) twin[4] = c[4] }
  const T = (c: HTMLCanvasElement) => { const k = new THREE.CanvasTexture(c); k.wrapS = k.wrapT = THREE.RepeatWrapping; k.repeat.set(100 / (t.w * t.nx), 100 / (t.h * t.ny)); k.anisotropy = 16; return k }, o = { n: T(nc), r: T(rc), cells, W, H }; relief.set(id, o); return o
}
const tileMat = (id: string, color: string) => once(`t|${id}|${color}`, () => {
  const R = tileRelief(id), t = TILES[id], c = document.createElement('canvas'); c.width = R.W; c.height = R.H; const x = c.getContext('2d')!, k = new THREE.Color(color).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace), dark = k.l < .45
  x.fillStyle = dark ? '#8f8d88' : '#cfccc5'; x.fillRect(0, 0, R.W, R.H); for (const [a, b, w, h, v] of R.cells) { x.fillStyle = '#' + new THREE.Color().setHSL(k.h, k.s, Math.min(.97, Math.max(.03, k.l * (1 + v * t.vary * (k.l > .8 ? .35 : 1)))), THREE.SRGBColorSpace).getHexString(); x.fillRect(a, b, w, h) }
  const m = new THREE.CanvasTexture(c); m.wrapS = m.wrapT = THREE.RepeatWrapping; m.repeat.copy(R.n.repeat); m.anisotropy = 16; m.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshStandardMaterial({ map: m, normalMap: R.n, normalScale: new THREE.Vector2(.55, .55), roughnessMap: R.r, roughness: 1 })
})
/** Printed stone porcelain: every tile is a different piece of the same stone. Matt, with thin joints. `t` is one tile and `s` one repeat, in metres. */
const STONE: Record<string, { t?: [number, number]; s: [number, number]; rough: number }> = { layered: { t: [.6, .3], s: [2.4, 1.2], rough: .5 }, grit: { t: [.6, .3], s: [2.4, 1.2], rough: .78 }, veintile: { t: [.6, .6], s: [2.4, 1.2], rough: .42 }, veinslab: { s: [3.2, 1.6], rough: .55 } }
const stoneMat = (id: string, color: string) => once(`k|${id}|${color}`, () => {
  const { t, s, rough } = STONE[id], W = 2048, H = 1024, px = W / s[0], c = document.createElement('canvas'), q = document.createElement('canvas'); c.width = q.width = W; c.height = q.height = H; const x = c.getContext('2d')!, y = q.getContext('2d')!; let seed = 11
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, P = Float32Array.from({ length: 65536 }, rnd), mod = (a: number, n: number) => ((a % n) + n) % n
  // Smooth noise that repeats every nx by ny cells, so the picture has no seam.
  const noise = (u: number, v: number, nx: number, ny: number, k: number) => { const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), at = (p: number, r: number) => P[(mod(p, nx) + mod(r, ny) * 211 + k * 7919) & 65535]; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b }
  const cloud = (u: number, v: number, n: number, k: number, o = 5) => { let r = 0, a = .5, m = n; for (let i = 0; i < o; i++) { r += a * noise(u * m * 2, v * m, m * 2, m, k + i); a *= .5; m *= 2 } return r * (32 / 31) }
  const base = new THREE.Color(color).getStyle().match(/\d+/g)!.map(Number), D = x.createImageData(W, H), N = y.createImageData(W, H), h = new Float32Array(W * H), tw = t ? t[0] * px : W, th = t ? t[1] * px : H, moves = Array.from({ length: 64 }, () => [rnd(), rnd(), rnd() - .5])
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const e = t ? Math.floor(i / tw) + Math.floor(j / th) * 8 : 0, mv = t ? moves[e % 64] : [0, 0, 0], u = mod(i / W + mv[0], 1), v = mod(j / H + mv[1], 1), fine = P[(i * 31 + j * 1777) & 65535] - .5; let l = 0
    // Layered stone: long slanted streaks, a few of them opening into a pale or dark edge.
    if (id === 'layered') { const w = (cloud(u, v, 3, 1) - .5) * .16, a = v + u + w, st = (n: number, k: number, m: number) => noise(u * m, a * n, m, n, k) - .5, hold = Math.max(0, cloud(u, v, 4, 21, 3) - .42) * 3.2, e = st(26, 14, 3), edge = Math.max(0, 1 - Math.abs(e) * 9); l = (cloud(u, v, 3, 8) - .5) * .09 + st(9, 3, 2) * .07 + st(22, 6, 4) * .055 + st(64, 9, 6) * .04 + edge * hold * (st(5, 17, 4) > 0 ? .1 : -.13) + fine * .035 }
    else if (id === 'grit') { const b = cloud(u, v, 4, 2) - .5, st = cloud(mod(u, 1), mod(v * 6, 1), 4, 5) - .5, sp = noise(u * 512, v * 256, 512, 256, 4); l = b * .24 + st * .14 + fine * .11 + (sp > .82 ? -.24 * (sp - .82) / .18 : 0) + (sp < .1 ? .08 : 0) }
    else { const b = cloud(u, v, 4, 6) - .5; l = b * (id === 'veintile' ? .34 : .14) + (cloud(u, v, 32, 8, 3) - .5) * .11 + fine * .035 }
    h[j * W + i] = l; const m = 1 + l * (id === 'veintile' ? 1.3 : 1.15) + mv[2] * .045, o = (j * W + i) * 4; for (let k = 0; k < 3; k++) D.data[o + k] = base[k] * m; D.data[o + 3] = 255
  }
  x.putImageData(D, 0, 0)
  if (id === 'veintile' || id === 'veinslab') { const slab = id === 'veinslab', n = slab ? 13 : 40; x.lineCap = 'round'; for (let i = 0; i < n; i++) { let a = (slab ? .62 : [.75, 1.35, 2.3, .3][i % 4]) + (rnd() - .5) * .3, X = rnd() * W, Y = rnd() * H, g = 40 + rnd() * (slab ? 90 : 60), al = (slab ? .62 : .6) * (.35 + rnd() * .65), w = slab ? 1.7 : 1.5; const pts: number[][] = [[X, Y]]; while (g-- > 0) { a += (rnd() - .5) * (slab ? .12 : .5); X += Math.cos(a) * 11; Y += Math.sin(a) * 11; pts.push([X, Y]) }
    for (const [dx, dy] of [[0, 0], [-W, 0], [0, -H], [-W, -H], [W, 0]]) for (let k = 1; k < pts.length; k++) { const f = Math.sin((k / pts.length) * Math.PI); x.strokeStyle = `rgba(226,220,212,${(al * f * (.55 + P[(k * 7 + i * 131) & 65535] * .6)).toFixed(3)})`; x.lineWidth = w * (.6 + P[(k + i * 77) & 65535] * 1.3); x.beginPath(); x.moveTo(pts[k - 1][0] + dx, pts[k - 1][1] + dy); x.lineTo(pts[k][0] + dx, pts[k][1] + dy); x.stroke() } } }
  if (t) { const dk = base.reduce((a, b) => a + b) < 330; x.fillStyle = dk ? 'rgba(20,18,17,.85)' : `rgba(${base.map(v => Math.round(v * .72)).join()},.9)`; for (let i = 0; i < W - 1; i += tw) x.fillRect(i, 0, 2, H); for (let j = 0; j < H - 1; j += th) x.fillRect(0, j, W, 2) }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = (j * W + i) * 4, gx = h[j * W + ((i + 1) % W)] - h[j * W + i], gy = h[((j + 1) % H) * W + i] - h[j * W + i], e = t && (i % tw < 2.2 || j % th < 2.2); N.data[o] = 128 - gx * 300 + (t && i % tw < 1.2 ? 60 : 0); N.data[o + 1] = 128 + gy * 300; N.data[o + 2] = e ? 215 : 252; N.data[o + 3] = 255 } y.putImageData(N, 0, 0)
  const T = (k: HTMLCanvasElement) => { const r = new THREE.CanvasTexture(k); r.wrapS = r.wrapT = THREE.RepeatWrapping; r.repeat.set(1 / s[0], 1 / s[1]); r.anisotropy = 16; return r }, map = T(c); map.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshStandardMaterial({ map, normalMap: T(q), normalScale: new THREE.Vector2(.5, .5), roughness: rough })
})
/** The same stone tile for boxed-in baths and ledges. */
export const stoneTile = (color: string) => stoneMat('grit', color)
/** Fine raised stripes with a woven face, for embossed wallpaper. */
let strip: THREE.CanvasTexture | null = null
const stripeTex = () => { if (strip) return strip; const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d')!, d = x.createImageData(256, 64); for (let i = 0; i < 256 * 64; i++) { const u = i % 256, v = i >> 8, s = Math.sin((u / 256) * Math.PI * 16), n = Math.sin(u * 2.4) * Math.cos(v * 1.57); d.data.set([128 + s * 52 + n * 14, 128 + Math.sin(v * 1.57 + u) * 12, 232, 255], i * 4) } x.putImageData(d, 0, 0); strip = new THREE.CanvasTexture(c); strip.wrapS = strip.wrapT = THREE.RepeatWrapping; strip.repeat.set(1 / .08, 1 / .02); strip.anisotropy = 16; return strip }
/** Terrazzo: angular stone chips from dust to 4 cm, set in tinted cement. One repeat covers 1.2 m. */
const chipTex = (color: string) => { const N = 1536, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d')!; x.fillStyle = color; x.fillRect(0, 0, N, N); let z = 11; const rnd = () => (z = (z * 16807) % 2147483647) / 2147483647, cm = N / 120, L = new THREE.Color(color).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace).l
  const T = ['#f6f3ec', '#d9d4ca', '#8f8c86', '#4a4a4b', '#2b2b2d', '#b98468', '#cbb394'].filter((_, i) => L < .95 || i), used: [number, number, number][] = []
  for (const [n, a, b] of [[230, 1.3, 2.2], [900, .5, 1.1], [3800, .12, .4]]) for (let i = 0; i < n; i++) { const r = (a + rnd() * (b - a)) * cm, X = rnd() * N, Y = rnd() * N; if (a > .4) { if (used.some(u => { const dx = Math.min(Math.abs(u[0] - X), N - Math.abs(u[0] - X)), dy = Math.min(Math.abs(u[1] - Y), N - Math.abs(u[1] - Y)); return dx * dx + dy * dy < (u[2] + r) ** 2 * .8 })) continue; used.push([X, Y, r]) }
    const k = 5 + Math.floor(rnd() * 4), t = rnd() * 6.3, q = .55 + rnd() * .45, P = Array.from({ length: k }, (_, j) => { const w = (j + rnd() * .55) / k * Math.PI * 2, d = r * (.72 + rnd() * .3), u = Math.cos(w) * d, v = Math.sin(w) * d * q; return [u * Math.cos(t) - v * Math.sin(t), u * Math.sin(t) + v * Math.cos(t)] }); x.fillStyle = T[Math.floor(rnd() ** 1.15 * T.length)]
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { if (X + ox < -r || X + ox > N + r || Y + oy < -r || Y + oy > N + r) continue; x.beginPath(); P.forEach((p, j) => j ? x.lineTo(X + ox + p[0], Y + oy + p[1]) : x.moveTo(X + ox + p[0], Y + oy + p[1])); x.fill() } }
  const m = new THREE.CanvasTexture(c); m.wrapS = m.wrapT = THREE.RepeatWrapping; m.repeat.setScalar(1 / 1.2); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 16; return m }
/** Soft clouds with faint brush marks, for limewash. */
let cloud: THREE.CanvasTexture | null = null
const cloudTex = () => { if (cloud) return cloud; const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true })!; x.fillStyle = '#c8c8c8'; x.fillRect(0, 0, N, N); const t = cloud = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(1 / 2.2); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  const im = picture('marble'); busy.add('cloud'); im.onerror = () => busy.delete('cloud'); im.onload = () => { x.drawImage(im, 0, 0, N, N); const d = x.getImageData(0, 0, N, N), D = d.data; seamless(D, N, 1); const G = new Float32Array(N * N); for (let i = 0; i < G.length; i++) G[i] = D[i * 4 + 1]; for (let i = 0; i < G.length; i++) { const X = i % N, Y = (i / N) | 0, b = G[((Y * 3) % N) * N + ((X * 2) % N)], v = 200 + (G[i] - 118) * .13 + (b - 118) * .06; D[i * 4] = D[i * 4 + 1] = D[i * 4 + 2] = v } x.putImageData(d, 0, 0); t.needsUpdate = true; busy.delete('cloud'); onLoad() }; return t }
/** The material of a wall finish. */
export function lookMat(look: string, color: string): THREE.MeshStandardMaterial {
  if (look in TILES) return tileMat(look, color)
  switch (look) {
    case 'boards': case 'slats': case 'fluted': return surface(color === '#7d4e2d' || color === '#6f5a48' ? 'walnut' : 'oak', color, { rough: .85, bump: .55 })
    case 'grain': return once('w|grain|' + color, () => new THREE.MeshStandardMaterial({ color, normalMap: tex('oak', 'n'), normalScale: new THREE.Vector2(1.6, 1.6), roughness: .55 }))
    case 'marble': return once('w|marble|' + color, () => new THREE.MeshStandardMaterial({ map: marbleTex(color, true), roughness: .1 }))
    case 'marbletile': return floorMat('polished', color) as THREE.MeshStandardMaterial
    case 'travertine': return surface('travertine@.62', color, { rough: .7, bump: .7 })
    case 'layered': case 'grit': case 'veintile': case 'veinslab': return stoneMat(look, color)
    case 'slate': return surface('concrete', color, { rough: .75, bump: 1.6 })
    case 'chips': return once('w|chips|' + color, () => new THREE.MeshStandardMaterial({ map: chipTex(color), roughness: .3 }))
    case 'cement': return surface('concrete', color, { rough: .85, bump: .6 })
    case 'lime': return once('w|lime|' + color, () => new THREE.MeshStandardMaterial({ color: tint(color), map: cloudTex(), normalMap: tex('plaster', 'n'), normalScale: new THREE.Vector2(.5, .5), roughness: 1 }))
    case 'weave': return surface('linen', color, { rough: 1, bump: 1 })
    case 'emboss': return once('w|emboss|' + color, () => new THREE.MeshStandardMaterial({ color, normalMap: stripeTex(), normalScale: new THREE.Vector2(.8, .8), roughness: .8 }))
    case 'gold': return once('w|gold|' + color, () => new THREE.MeshStandardMaterial({ color: tint(color), map: tex('plaster', 'd'), normalMap: tex('plaster', 'n'), normalScale: new THREE.Vector2(1.1, 1.1), roughness: .38, metalness: .85 }))
    case 'panelling': return once('w|satin|' + color, () => new THREE.MeshStandardMaterial({ color, roughness: .5 }))
    default: return paint(color) as THREE.MeshStandardMaterial
  }
}
const lookPics = new Map<string, Promise<string>>()
/** A small picture of a wall finish, 1.35 × 0.9 m of wall. */
export function lookPic(look: string, color: string): Promise<string> {
  const key = look + color; let p = lookPics.get(key); if (p) return p
  p = (async () => {
    const m = lookMat(look, color); await texturesReady(); const W = 270, H = 180, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true })!; x.fillStyle = color; x.fillRect(0, 0, W, H)
    if (m.map) { const im = m.map.image as CanvasImageSource & { width: number; height: number }, pw = W / 1.35 / m.map.repeat.x, ph = W / 1.35 / m.map.repeat.y; x.imageSmoothingQuality = 'high'; for (let a = 0; a < W; a += pw) for (let b = H - ph; b > -ph; b -= ph) x.drawImage(im, a, b, pw, ph); if (m.color.r !== 1 || m.color.g !== 1 || m.color.b !== 1) { const d = x.getImageData(0, 0, W, H), D = d.data, k = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 200); for (let i = 0; i < D.length; i += 4) for (let q = 0; q < 3; q++) D[i + q] *= k[q]; x.putImageData(d, 0, 0) } }
    const line = (u: number, w: number, a: number, dark = true) => { x.fillStyle = `rgba(${dark ? '0,0,0' : '255,255,255'},${a})`; x.fillRect(u, 0, w, H) }
    if (look === 'slats') for (let u = 0; u < W; u += 8) line(u + 5, 3, .72)
    if (look === 'fluted') for (let u = 0; u < W; u += 6) { line(u, 1.6, .38); line(u + 3, 1.4, .16, false) }
    if (look === 'emboss') for (let u = 0; u < W; u += 5) { line(u, 1.5, .13); line(u + 2.5, 1.2, .22, false) }
    if (look === 'boards' || look === 'grain') for (let u = 118; u < W; u += 120) line(u, 1.5, .5)
    if (look === 'grain') { x.globalAlpha = .5; for (let i = 0; i < 260; i++) { x.fillStyle = i % 2 ? '#0000001f' : '#ffffff26'; x.fillRect((i * 97) % W, (i * 53) % H, 1, 10 + (i * 31) % 40) } x.globalAlpha = 1 }
    if (look === 'panelling') for (const [a, b, w, h] of [[14, 14, 112, 152], [144, 14, 112, 152]]) { x.strokeStyle = 'rgba(0,0,0,.3)'; x.lineWidth = 2; x.strokeRect(a, b, w, h); x.strokeStyle = 'rgba(255,255,255,.4)'; x.strokeRect(a - 2, b - 2, w, h) }
    return c.toDataURL('image/jpeg', .85)
  })(); lookPics.set(key, p); return p
}
