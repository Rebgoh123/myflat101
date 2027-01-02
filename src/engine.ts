import { runOf, type Run } from './faces'
import { clad } from './cladding'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import skyUrl from './assets/sky.hdr?url'
import { analyse, bounds, clamp, clearSides, clipped, dist, dropAt, extent, inset, lowered, mainArea, metres, roomSize, faceAt, inside, project, signedArea, roomFloor, roomPalette, type Doc, type Graph, type Item, type Level, type Opening, type Pt } from './model'
import { DEF } from './catalog'
import { quickShade } from './shade'
import { build, compact, onModelLoaded, rbox, SIM } from './furniture'
import { assetUrl } from './files'
import { panes } from './walls'
import { FILM } from './denoise'
import { grains, meter, plainly, room, baked, develops } from './bounce'
import { away, idle, Still } from './still'
import { Fine } from './fine'
import { PHONE, SMALL } from './tap'
import Outlook from './outlook.worker?worker&inline'
import { Denoiser } from './denoise'
import { bends, panelAt, gapAt } from './carpentry'
import { floorMat, glass, glow, ownFloors, wash, onTexture, paint, plain, roleMat, slats } from './materials'

export type Hit = { type: 'item' | 'room' | 'wall' | 'opening'; id: string; at?: number; wall?: string; side?: number; /** Where on the front of a piece, in cm: across, up, and out from it. */ on?: [number, number, number] } | null
/** A length of wall to light up: positions along it and heights, in cm. */
export type Span = { wall: string; from: number; to: number; y0: number; y1: number; bad?: boolean; line?: boolean; /** Shows arrows, because it can be dragged sideways. */ slide?: boolean }
type Hooks = { select(s: Hit): void; hover(s: Hit): void; /** Nowhere to walk to. */ lost(): void; dragStart(): void; drag(id: string, p: Pt): void; dragEnd(): void; slideStart(): void; slide(by: Pt): void; slideEnd(): void; walk(p: Pt & { yaw: number }): void }
/** Everything about a piece that changes its shape or surface, so nothing is missed when a choice is added. */
const looks = ({ id, x, y, rot, elev, lock, ...rest }: Item) => JSON.stringify(rest)
/** Keeps paint, cloth and wood the colour of their swatch. */
type Spot = { s: number; x: number; y: number; yaw: number }
/** Best places to stand in each room, worked out once for each version of the home. */
/** Whether a point is closer to a wall than this. Asked many thousand times, so it makes nothing new. */
const near = (p: Pt, e: { a: Pt; b: Pt }, r: number) => { const x = e.b.x - e.a.x, y = e.b.y - e.a.y, n = x * x + y * y, t = n ? Math.min(1, Math.max(0, ((p.x - e.a.x) * x + (p.y - e.a.y) * y) / n)) : 0, u = p.x - e.a.x - t * x, v = p.y - e.a.y - t * y; return u * u + v * v < r * r }
/** Half the width of a photo, as an angle. */
const HALF = 38 * Math.PI / 180
const SPOTS = new WeakMap<object, Map<string, Spot[]>>(), STAND = new WeakMap<object, Spot>()
/** How much an open view matters when choosing where a walk begins. */
const WIDE = 5, EYE = 1.45
export const TONE = THREE.NeutralToneMapping
/** How high a wall is left standing, in cm, when it is in the way of the view. */
const LOW = 90
type WallGroup = { /** Makes the low version, once it is needed. */ low(): THREE.Group; s?: THREE.Group; sides: [string | undefined, string | undefined]; n: THREE.Vector3; g: THREE.Group; mid: THREE.Vector3; out: THREE.Vector3 | null; a: Pt; b: Pt; level: number }
const lerp = THREE.MathUtils.lerp, C = (c: string) => new THREE.Color(c)

export class Engine {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(38, 1, .05, 200)
  orbit: OrbitControls; composer: EffectComposer; ao: GTAOPass
  sun = new THREE.DirectionalLight('#fff', 3); lamps: THREE.PointLight[] = []; ground: THREE.Mesh
  shell = new THREE.Group(); things = new THREE.Group(); ceilings = new THREE.Group(); outline = new THREE.Group(); rulers = new THREE.Group()
  walls: WallGroup[] = []; items = new Map<string, { it: Item; pal: unknown; g: THREE.Group; level: number; poly?: Pt[] }>()
  doc!: Doc; level = 0; graph!: Graph; y0 = 0; sel: string | null = null
  mode: 'orbit' | 'walk' = 'orbit'; hour = 15; sunDir = 215; cutaway = true
  keys = new Set<string>(); yaw = 0; pitch = 0; pos = new THREE.Vector3(); sky?: THREE.DataTexture; env?: THREE.DataTexture
  quality = 1; slow = 0; still = 0; drawn = 0; shade = false
  dirty = 3; raf = 0; last = 0; structKey: unknown[] = []; disposed = false; busy = false; framed = ''
  constructor(public el: HTMLElement, public hooks: Hooks) {
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    r.debug.checkShaderErrors = false // asking would stop the page until every surface is ready
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false
    if (PHONE) r.capabilities.maxTextureSize = SMALL
    r.toneMapping = TONE; r.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 800 ? 1.5 : 2))
    r.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline:none'; r.domElement.tabIndex = 0
    el.appendChild(r.domElement); r.domElement.addEventListener('webglcontextrestored', () => setTimeout(() => { this.light(); this.shadow(); this.resize() }, 50))
    this.orbit = new OrbitControls(this.camera, r.domElement); Object.assign(this.orbit, { enableDamping: true, dampingFactor: .09, maxPolarAngle: 1.5, minDistance: 1, maxDistance: 60, zoomToCursor: true })
    this.orbit.addEventListener('change', () => this.wake())
    const s = this.sun; s.castShadow = true; s.shadow.mapSize.setScalar(PHONE ? 2048 : 4096); s.shadow.bias = -.0002; s.shadow.normalBias = .025; s.shadow.radius = 3
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(80, 64), new THREE.ShadowMaterial({ opacity: .16 })); this.ground.rotation.x = -Math.PI / 2; this.ground.receiveShadow = true
    this.scene.add(s, s.target, this.ground, this.shell, this.things, this.ceilings, this.outline, this.rulers)
    for (let i = 0; i < 8; i++) { const p = new THREE.PointLight('#ffecd9', 0, 9, 1.7); this.lamps.push(p); this.scene.add(p) }
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })
    this.composer = new EffectComposer(r, rt); this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.ao = new GTAOPass(this.scene, this.camera, 4, 4); this.ao.updateGtaoMaterial({ radius: .45, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 16 }); this.ao.blendIntensity = .95
    // Corner shading is soft, so on a sharp screen half resolution looks the same and costs a quarter as much.
    const full = this.ao.setSize.bind(this.ao); this.ao.setSize = (w, h) => { const k = w * h > 2.2e6 || this.quality < 1 ? 2 : 1; full(Math.ceil(w / k), Math.ceil(h / k)) }; this.grain = grains(this.ao.gtaoNoiseTexture)
    this.composer.addPass(this.ao); const last = new OutputPass(), lm = last.material as THREE.RawShaderMaterial; Object.assign(last.uniforms, this.film)
    // With real light, the moving view is developed like the still picture: the same film, warmth and darker corners, so stopping changes nothing.
    lm.uniforms = last.uniforms as typeof lm.uniforms; const cut = 'gl_FragColor = texture2D( tDiffuse, vUv );'; if (lm.fragmentShader.includes(cut)) lm.fragmentShader = lm.fragmentShader.replace('void main() {', `uniform float film, ev; uniform vec3 bal; float lum(vec3 c){ return dot(c, vec3(.3,.59,.11)); } ${FILM}\nvoid main() {`).replace(cut, cut + ` if ( film > .5 ) { vec2 q = vUv - .5; gl_FragColor = sRGBTransferOETF( vec4( develop( max( gl_FragColor.rgb, 0. ) * bal ), 1. ) ); gl_FragColor.rgb *= vec3( 1.006, 1., .9865 ) * mix( 1., .86, smoothstep( .45, 1.12, length( q ) * 1.5 ) ); return; }`)
    this.composer.addPass(last)
    // iPhones and iPads cannot blend between full numbers in a picture and would show black, so they get it in half numbers.
    const whole = r.extensions.has('OES_texture_float_linear'), kind = whole ? THREE.FloatType : THREE.HalfFloatType, fit = (a: Float32Array) => whole ? a : Uint16Array.from(a, THREE.DataUtils.toHalfFloat)
    const L = new HDRLoader(); L.setDataType(THREE.FloatType)
    L.load(assetUrl(skyUrl), t => {
      const d = t.image.data as unknown as Float32Array; for (let i = 0; i < d.length; i++) if (i % 4 < 3) d[i] = Math.min(d[i], 9) // the app has its own sun
      // Light the rooms with a white-balanced copy, as a camera would, and keep the blue sky for the view outside.
      const e = new Float32Array(d.length); for (let i = 0; i < d.length; i += 4) { const l = d[i] * .3 + d[i + 1] * .5 + d[i + 2] * .2; e[i] = l * .82 * 1.04 + d[i] * .18; e[i + 1] = l * .82 + d[i + 1] * .18; e[i + 2] = l * .82 * .95 + d[i + 2] * .18; e[i + 3] = 1 }
      const half = Math.floor(t.image.height / 2) * t.image.width * 4; for (let i = half; i < e.length; i += 4) { e[i] = .98; e[i + 1] = .94; e[i + 2] = .88 } // daylight bounced off the ground and neighbouring blocks
      const ev = new THREE.DataTexture(fit(e), t.image.width, t.image.height, THREE.RGBAFormat, kind, THREE.EquirectangularReflectionMapping, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping, THREE.LinearFilter, THREE.LinearFilter); ev.flipY = t.flipY; ev.needsUpdate = true
      if (!whole) { t.type = kind; t.image = { data: fit(d) as never, width: t.image.width, height: t.image.height } }
      t.mapping = THREE.EquirectangularReflectionMapping; t.needsUpdate = true; this.sky = t; this.env = ev; this.scene.environment = ev; this.light()
      // Neighbouring blocks and trees outside the windows, drawn in the background. If a browser cannot do it, there is only sky.
      const k = new Outlook(); k.onmessage = v => { k.terminate(); if (this.disposed && Engine.resting !== this) return; const W = PHONE ? 1536 : 3072, o = new THREE.DataTexture(v.data, W, W / 2, THREE.RGBAFormat, THREE.HalfFloatType, THREE.EquirectangularReflectionMapping, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping, THREE.LinearFilter, THREE.LinearFilter); o.flipY = t.flipY; o.needsUpdate = true; this.sky?.dispose(); this.sky = o; this.light(); this.shadow() }; k.onerror = () => k.terminate(); k.postMessage({ data: d, width: t.image.width, height: t.image.height, small: PHONE })
    })
    RectAreaLightUniformsLib.init(); for (let i = 0; i < 4; i++) { const l = new THREE.RectAreaLight('#fbfaf6', 0, 1, 1); l.visible = false; this.panes.push(l); s.parent!.add(l) }
    { const b = this.beam; b.castShadow = true; b.shadow.mapSize.set(1024, 1024); b.shadow.camera.near = .3; b.shadow.bias = -.0006; b.shadow.normalBias = .02; b.visible = false; this.scene.add(b, b.target) }
    onTexture(() => { this.relit = true; this.mirrored = ''; this.forget(); this.wake() }); onModelLoaded(m => { this.sets++; for (const [id, e] of this.items) if (DEF[e.it.kind].model === m || SIM[e.it.kind] === m) { this.drop(e.g); this.items.delete(id) } if (this.doc) { this.syncItems(); if (this.only) this.show() } })
    this.sizes = new ResizeObserver(() => this.resize()); this.sizes.observe(el); this.resize(); this.bind(); this.light(); this.loop(0)
  }
  sizes: ResizeObserver
  /** The one 3D view. It rests while the plan is shown and is used again, since the browser keeps every new one in memory. */
  static resting: Engine | null = null
  static open(el: HTMLElement, hooks: Hooks) { const e = Engine.resting; Engine.resting = null; if (!e) return new Engine(el, hooks)
    e.el = el; e.hooks = hooks; e.disposed = false; e.keys.clear(); e.framed = ''; e.roomy = false; e.focusId = null; e.wantHover = false; e.orbit.enabled = true; e.cutHold = false; if (e.mode === 'walk') e.setMode('orbit')
    el.appendChild(e.renderer.domElement); e.sizes.observe(el); e.resize(); e.shadow(); cancelAnimationFrame(e.raf); e.loop(0); return e }
  wake(n = 2) { this.dirty = Math.max(this.dirty, n) }
  shadow() { this.shade = this.relit = true; this.version++; this.wake(3) }
  /** Goes up with every change to the home or its light, so real light knows when to start afresh. */
  version = 0; away = 0; real?: Still; seen = new THREE.Matrix4(); seenAt = 0
  /** Lets go of real light and the memory it holds. */
  dim() { this.real?.dispose(); this.real = undefined }
  rest() { this.disposed = true; this.real?.dispose(); this.real = undefined; cancelAnimationFrame(this.raf); this.sizes.disconnect(); this.renderer.domElement.remove(); Engine.resting = this }
  resize() {
    if (this.busy) return
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, w < 800 ? 1.5 : 2, Math.max(1, Math.sqrt(5e6 / (w * h)))) * this.quality)
    this.renderer.setSize(w, h, false); this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(w, h)
    const was = this.camera.aspect; this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.wake(4)
    if (this.mode === 'orbit' && this.doc && Math.abs(was / this.camera.aspect - 1) > .05 && this.rested && this.rested.distanceTo(this.camera.position) < .05) this.frame()
  }
  // ---------- scene content
  set(doc: Doc, level: number, graph: Graph) {
    const L = doc.levels[level], key = [level, doc.style, doc.patterns, ...doc.levels.flatMap((l, i) => i <= level ? [l.walls, l.openings, l.rooms, l.height, l.faces] : [])]
    const changed = key.length !== this.structKey.length || key.some((k, i) => k !== this.structKey[i])
    ownFloors(doc.patterns); if (doc !== this.doc) this.sets++; this.doc = doc; this.level = level; this.graph = graph; this.y0 = this.elev(level)
    if (changed) { this.structKey = key; this.buildShell() }
    this.syncItems(); this.show()
    const f = doc.id + level; if (this.framed !== f && L.walls.length) { this.framed = f; this.frame() }
  }
  elev(i: number) { return this.doc.levels.slice(0, i).reduce((s, l) => s + (l.height + 15) / 100, 0) }
  buildShell() {
    for (const g of [this.shell, this.ceilings]) { g.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.userData.own) m.geometry.dispose() }); g.clear() }
    this.walls = []
    for (let i = 0; i <= this.level; i++) this.buildLevel(this.doc.levels[i], i)
    this.shadow()
  }
  buildLevel(L: Level, li: number) {
    const g = li === this.level ? this.graph : analyse(L), y = this.elev(li), H = L.height / 100, doc = this.doc
    for (const f of g.faces) {
      const s = new THREE.Shape(f.poly.map(p => new THREE.Vector2(p.x / 100, -p.y / 100))), fl = roomFloor(doc, f.room)
      const top = new THREE.Mesh(new THREE.ShapeGeometry(s), floorMat(fl.kind, fl.color)); top.rotation.x = -Math.PI / 2; top.position.y = y; top.receiveShadow = true; top.userData = { own: 1, room: f.room?.id, floor: 1 }
      const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .12, bevelEnabled: false }), plain('#cfcdc9', .9)); slab.rotation.x = -Math.PI / 2; slab.position.y = y - .1225; slab.castShadow = slab.receiveShadow = true; slab.userData = { own: 1, face: f.room?.id, level: li }; Object.assign(top.userData, { face: f.room?.id, level: li })
      this.shell.add(top, slab)
      if (li === this.level) { const c = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .05, bevelEnabled: false }), paint('#f6f5f2')); c.rotation.x = -Math.PI / 2; c.position.y = y + H - .012; c.castShadow = c.receiveShadow = true; c.userData.own = 1; this.ceilings.add(c); this.soffit(g, f, L.height, y) }
    }
    const ext = paint('#e8e6e1'), cap = plain('#3c3e42', .85), skirt = plain(doc.style.skirt ?? '#f4f2ee', .5)
    cap.shadowSide = THREE.DoubleSide // sun must not slip in over the top of a wall
    const worn = (L.faces ?? []).map(w => ({ w, r: runOf(L, g, w)! })).filter(q => q.r)
    for (const e of g.edges) {
      if (e.wall.open) continue
      const len = e.to - e.from, ux = (e.b.x - e.a.x) / dist(e.a, e.b), uy = (e.b.y - e.a.y) / dist(e.a, e.b), T = e.wall.t
      const mid = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }, nx = -uy, ny = ux
      const fA = faceAt(g, { x: mid.x + nx * (T / 2 + 3), y: mid.y + ny * (T / 2 + 3) }), fB = faceAt(g, { x: mid.x - nx * (T / 2 + 3), y: mid.y - ny * (T / 2 + 3) })
      const G = new THREE.Group(); G.position.set(mid.x / 100, y, mid.y / 100); G.rotation.y = -Math.atan2(uy, ux); G.userData.wall = { id: e.wall.id, mid: (e.from + e.to) / 2, level: li }
      const side = (f?: typeof fA) => f ? paint(f.room?.wall ?? roomPalette(doc, f.room).wall) : ext
      const mA = side(fA), mB = side(fB), end = fA && fB ? mA : ext
      // A wall's end wears the paint of the room it faces.
      const tip = (x: number) => { const f = faceAt(g, { x: e.a.x + ux * x, y: e.a.y + uy * x }); return f ? side(f) : end }
      const box = (x0: number, x1: number, y0: number, y1: number, P = G, H = L.height) => {
        if (x1 - x0 < .5 || y1 - y0 < .5) return
        const m = new THREE.Mesh(new THREE.BoxGeometry((x1 - x0) / 100, (y1 - y0) / 100, T / 100), [x1 >= len ? tip(x1 + 3) : end, x0 <= 0 ? tip(x0 - 3) : end, y1 >= H ? cap : mA, mA, mA, mB])
        const uv = m.geometry.attributes.uv, S = [[T, y1 - y0], [T, y1 - y0], [x1 - x0, T], [x1 - x0, T], [x1 - x0, y1 - y0], [x1 - x0, y1 - y0]]
        for (let i = 0; i < 24; i++) { const q = S[i >> 2]; uv.setXY(i, (uv.getX(i) * q[0]) / 100, (uv.getY(i) * q[1]) / 100) }
        m.position.set((x0 + x1) / 2 / 100 - len / 200, (y0 + y1) / 200, 0); m.castShadow = m.receiveShadow = true; m.userData.own = 1; P.add(m)
        if (P === G && y0 === 0 && y1 > 60) for (const [f, s] of [[fA, 1], [fB, -1]] as const) if (f && !['bath', 'balcony', 'kitchen'].includes(f.room?.type ?? '')) {
          const a0 = Math.max(0, x0), a1 = Math.min(len, x1), k = new THREE.Mesh(rbox((a1 - a0) / 100, .07, .012, .002), skirt); k.position.set((a0 + a1) / 200 - len / 200, .035, s * (T / 200 + .006)); k.receiveShadow = true; G.add(k)
        }
      }
      const ops = L.openings.filter(o => o.wall === e.wall.id && o.at + o.w / 2 > e.from + 1 && o.at - o.w / 2 < e.to - 1).sort((a, b) => a.at - b.at)
      // A short step between two walls stops just inside them, so its end never shows as a stripe.
      const step = len < 16 && e.extA > 1 && e.extB > 1 ? 1 : 0; // Two walls either side of such a step would lie on top of each other there: the thinner one starts where the thicker one ends.
      const give = (n: string, ext: number) => { const s = len >= 16 ? g.edges.find(q => q !== e && (q.ka === n || q.kb === n) && dist(q.a, q.b) < 16) : undefined; if (!s) return ext; const m = s.ka === n ? s.kb : s.ka, o = g.edges.find(q => q !== s && (q.ka === m || q.kb === m) && Math.abs(((q.b.x - q.a.x) * uy - (q.b.y - q.a.y) * ux) / (dist(q.a, q.b) || 1)) < .1); return o && (o.wall.t > T || o.wall.t === T && o.wall.id > e.wall.id) ? -s.wall.t / 2 : ext }
      const xA = give(e.ka, Math.max(e.extA - step, .4)), xB = give(e.kb, Math.max(e.extB - step, .4)); let x = -xA
      for (const o of ops) {
        const a = Math.max(o.at - o.w / 2 - e.from, 0), z = Math.min(o.at + o.w / 2 - e.from, len), top = Math.min(o.sill + o.h, L.height)
        box(x, a, 0, L.height); box(a, z, 0, o.sill); box(a, z, top, L.height); x = z
        if (o.at >= e.from && o.at < e.to) this.fit(G, o, o.at - e.from - len / 2, T, top, doc, fA?.room ?? fB?.room)
      }
      box(x, len + xB, 0, L.height)
      for (const [f, s] of [[fA, 1], [fB, -1]] as const) if (f) for (const { w, r } of worn) {
        if (r.room !== f.room?.id || r.n.x * nx * s + r.n.y * ny * s < .97 || Math.abs((mid.x - r.a.x) * r.n.x + (mid.y - r.a.y) * r.n.y + T / 2) > 12) continue
        const at = (p: { x: number; y: number }) => (p.x - r.a.x) * r.r.x + (p.y - r.a.y) * r.r.y, m = at(mid); if (m < -len / 2 || m > r.len + len / 2) continue
        // The last piece of wall runs on to the corner.
        const s0 = m - len / 2 < 16 ? 0 : m - len / 2, s1 = r.len - m - len / 2 < 16 ? r.len : m + len / 2, C = new THREE.Group(); C.position.z = s * T / 200; if (s < 0) C.rotation.y = Math.PI; const wet = ['bath', 'balcony', 'kitchen'].includes(f.room?.type ?? '')
        for (const p of w.parts) for (const k of clad(p, r, L.height, s0, s1, m, '', !wet)) { if (!wet && p.y0 < .001 && (p.look === 'slats' || p.look === 'fluted')) k.castShadow = true; C.add(k) } G.add(C)
      }
      // The same wall cut down low, for when it stands between the viewer and the rooms: the home stays closed all round and can still be looked into.
      const low = () => {
        const S = new THREE.Group(), H = Math.min(LOW, L.height); S.position.copy(G.position); S.rotation.copy(G.rotation); S.userData.wall = G.userData.wall; let x = -xA
        for (const o of ops) {
          const a = Math.max(o.at - o.w / 2 - e.from, 0), z = Math.min(o.at + o.w / 2 - e.from, len), sill = Math.min(o.sill, H), top = Math.min(o.sill + o.h, H)
          box(x, a, 0, H, S, H); box(a, z, 0, sill, S, H); box(a, z, top, H, S, H); x = z
          if (o.at >= e.from && o.at < e.to && top - sill > 5 && o.kind !== 'gap') this.fit(S, { ...o, h: top - sill, vent: 0, ...(o.kind === 'half' ? { glass: false } : {}) }, o.at - e.from - len / 2, T, top, doc, fA?.room ?? fB?.room)
        }
        box(x, len + xB, 0, H, S, H); this.shell.add(S); return S
      }
      this.shell.add(G); let out: THREE.Vector3 | null = null
      if (!!fA !== !!fB) out = new THREE.Vector3(nx, 0, ny).multiplyScalar(fA ? -1 : 1)
      this.walls.push({ low, sides: [fA?.room?.id, fB?.room?.id], n: new THREE.Vector3(nx, 0, ny), g: G, mid: new THREE.Vector3(mid.x / 100, y, mid.y / 100), out, a: e.a, b: e.b, level: li })
    }
  }
  /** Door leaves, window frames and glass. */
  fit(G: THREE.Group, o: Opening, cx: number, T: number, top: number, doc: Doc, room?: Level['rooms'][number]) {
    const w = o.w / 100, h = (top - o.sill) / 100, y = o.sill / 100, x = cx / 100, t = T / 100, pal = roomPalette(doc, room)
    const add = (m: THREE.Material, bw: number, bh: number, bd: number, px: number, py: number, pz: number, P: THREE.Object3D = G) => { const k = new THREE.Mesh(rbox(bw, bh, bd, .002), m); k.position.set(px, py, pz); k.castShadow = m !== glass(); k.receiveShadow = true; P.add(k); return k }
    if (o.kind === 'gap') return
    if (o.kind === 'half') { add(roleMat('wood', pal.wood), w, .03, t + .03, x, y + .015, 0); if (o.glass) { const fr = plain('#2c2e31', .45, .5), n = Math.max(1, Math.round(w / .8)), s = .03, H = h - .03; for (const z of [y + .03 + s / 2, y + h - s / 2]) add(fr, w, s, .04, x, z, 0); for (let i = 0; i <= n; i++) add(fr, s, H, .04, x - w / 2 + s / 2 + (w - s) * i / n, y + .03 + H / 2, 0); add(glass(), w - s, H - s * 2, .008, x, y + .03 + H / 2, 0) } return }
    if (o.kind === 'door') {
      const fr = o.smooth ? plain(o.color ?? pal.door, .55) : roleMat('wood', o.color ?? pal.door), d = t + .02
      for (const s of [-1, 1]) add(fr, .035, h, d, x + s * (w / 2 - .0175), y + h / 2, 0); add(fr, w, .035, d, x, y + h - .0175, 0)
      const P = new THREE.Group(), hs = o.hinge ? 1 : -1, fs = o.flip ? -1 : 1, lw = w - .076
      P.position.set(x + hs * (w / 2 - .037), y, fs * (t / 2 - (o.shut || o.closed ? .03 : .01))); P.rotation.y = o.shut || o.closed ? 0 : hs * fs * 1.36
      add(fr, lw, h - .045, .038, -hs * lw / 2, (h - .035) / 2, 0, P); const me = plain(pal.metal, .3, .9)
      if (h > 1.05) for (const s of [-1, 1]) { add(me, .11, .014, .014, -hs * (lw - .1), 1, s * .05, P); add(me, .014, .014, .04, -hs * (lw - .05), 1, s * .03, P) }
      G.add(P); return
    }
    const fr = plain('#2c2e31', .45, .5), f = .045, n = panes(o)
    if (o.kind === 'sliding') {
      // One outer frame, then equal leaves on two tracks, each lapping its neighbour by one slim upright.
      const e = .03, s = .032, D = Math.min(.11, Math.max(.09, t)), W = w - e * 2, l = (W + s * (n - 1)) / n
      add(fr, w, e, D, x, y + h - e / 2, 0); add(fr, w, .018, D, x, y + .009, 0); for (const k of [-1, 1]) add(fr, e, h, D, x + k * (w / 2 - e / 2), y + h / 2, 0)
      for (let i = 0; i < n; i++) {
        const c = x - W / 2 + l / 2 + i * (l - s), z = i % 2 ? .02 : -.02, y0 = y + .018, H = h - e - .018
        for (const k of [-1, 1]) add(fr, s, H, .032, c + k * (l / 2 - s / 2), y0 + H / 2, z); add(fr, l, s, .032, c, y0 + H - s / 2, z); add(fr, l, .05, .032, c, y0 + .025, z)
        add(glass(), l - s * 2, H - s - .05, .008, c, y0 + .05 + (H - s - .05) / 2, z)
      }
      for (const [i, k] of n > 3 && n % 2 === 0 ? [[n / 2 - 1, 1], [n / 2, -1]] : [[0, -1]]) { const c = x - W / 2 + l / 2 + i * (l - s); for (const g of [-1, 1]) add(plain('#17181a', .35, .7), .014, .32, .018, c + k * (l / 2 - s / 2), y + 1.02, (i % 2 ? .02 : -.02) + g * .025) }
      return
    }
    add(fr, w, f, .07, x, y + h - f / 2, 0); add(fr, w, f, .07, x, y + f / 2, 0)
    for (let i = 0; i <= n; i++) add(fr, f * (i && i < n ? .8 : 1), h, .06, x - w / 2 + f / 2 + ((w - f) * i) / n, y + h / 2, 0)
    if (o.vent && o.vent / 100 < h - .2) add(fr, w, f, .062, x, y + h - o.vent / 100, 0)
    if (o.louvre) { const k = Math.max(3, Math.round(h / .14)); for (let i = 0; i < k; i++) { const g = add(glass(), w - f * 2, .008, .13, x, y + f + (h - f * 2) * (i + .5) / k, 0); g.rotation.x = .5 } } else add(glass(), w - f, h - f, .008, x, y + h / 2, 0)
    if (o.kind === 'window' && t > .1) add(plain('#eceae5', .35), w, .015, t + .03, x, y + .008, 0)
  }
  drop(g: THREE.Group) { this.things.remove(g); g.traverse(o => { if (o.userData.own) (o as THREE.Mesh).geometry.dispose() }) }
  /** Everything that hangs below the real ceiling: boards, their edges, and the soft light above them. */
  soffit(g: Graph, f: Graph['faces'][number], H: number, y: number) {
    const z = lowered(g, f, H); if (!z) return; const white = paint('#f6f5f2'), at = y + (H - z.drop) / 100, box = f.room!.ceiling!.kind === 'box', solid = (m: THREE.Mesh) => { m.castShadow = m.receiveShadow = true; m.userData.own = 1; this.ceilings.add(m) }, v = (p: Pt) => new THREE.Vector2(p.x / 100, -p.y / 100)
    for (const a of z.areas) { const s = new THREE.Shape(a.out.map(v)); if (a.hole) s.holes.push(new THREE.Path(a.hole.map(v))); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: box ? z.drop / 100 : .02, bevelEnabled: false }), white); m.rotation.x = -Math.PI / 2; m.position.y = at; solid(m) }
    const slab = (a: Pt, b: Pt, h: number, t: number, low: number, mat: THREE.Material = white) => { const l = dist(a, b) / 100; if (l < .02) return; const n = { x: -(b.y - a.y) / l / 100, y: (b.x - a.x) / l / 100 }, m = new THREE.Mesh(new THREE.BoxGeometry(l, h, t), mat); m.position.set((a.x + b.x) / 200, low + h / 2, (a.y + b.y) / 200); m.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x); solid(m) }
    if (box) return
    if (f.room!.ceiling!.kind === 'side') { const [p, q, r, s] = z.areas[0].out; slab(q, r, z.drop / 100 + .001, .02, at - .001); slab(s, p, z.drop / 100 + .001, .02, at - .001) }
    // A small upstand hides the strip, so only its light is seen.
    const lip = Math.min(.05, z.drop * .0035); for (const e of z.lights) { slab({ x: e.a.x + e.n.x * .4, y: e.a.y + e.n.y * .4 }, { x: e.b.x + e.n.x * .4, y: e.b.y + e.n.y * .4 }, .021 + lip, .012, at - .001); const back = { x: e.n.x * 4, y: e.n.y * 4 }; slab({ x: e.a.x + back.x, y: e.a.y + back.y }, { x: e.b.x + back.x, y: e.b.y + back.y }, .008, .012, at + .02, glow) }
    if (!z.lights.length) return; const hole = z.areas[0].hole, reach = [95, 70, 45, 25].find(d => !hole || inset(hole, d)) ?? 15, far = hole && inset(hole, reach), P: number[] = [], U: number[] = [], top = y + H / 100 - .016
    z.lights.forEach((e, i) => { const n = z.lights.length, c = far ? far[(i + 1) % n] : { x: e.b.x - e.n.x * reach, y: e.b.y - e.n.y * reach }, d = far ? far[i] : { x: e.a.x - e.n.x * reach, y: e.a.y - e.n.y * reach }; for (const [p, t] of [[e.a, 1], [e.b, 1], [c, 0], [e.a, 1], [c, 0], [d, 0]] as const) { P.push(p.x / 100, top, p.y / 100); U.push(.5, t) } })
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? -1 : 0), 3)); const m = new THREE.Mesh(geo, wash()); m.userData = { own: 1, wash: 1 }; this.ceilings.add(m)
  }
  syncItems() {
    const live = new Set<string>(); let ch = false
    for (let li = 0; li <= this.level; li++) {
      const L = this.doc.levels[li], g = li === this.level ? this.graph : analyse(L), y = this.elev(li)
      for (const it of L.items) {
        live.add(it.id); const low = DEF[it.kind].lamp === 1 ? dropAt(g, it, L.height) : 0; const pal = roomPalette(this.doc, faceAt(g, it)?.room); let e = this.items.get(it.id)
        if (e && e.it === it && e.pal === pal && (e.g.userData.low ?? 0) === low && e.level === li && (it.kind !== 'patch' || e.poly === faceAt(g, it)?.poly)) continue
        ch = true; const p = e?.it
        if (!e || e.pal !== pal || !p || looks(p) !== looks(it) || it.kind === 'patch' && (p !== it || e.poly !== faceAt(g, it)?.poly) || p.kind !== it.kind) {
          if (e) this.drop(e.g); const poly = it.kind === 'patch' ? faceAt(g, it)?.poly : undefined, o = it.kind === 'patch' ? build(it, pal, clipped(it, poly)) : compact(build(it, pal) as THREE.Group); o.userData.item = it.id; this.things.add(o); e = { it, pal, g: o, level: li, poly }; this.items.set(it.id, e)
        }
        e.it = it; e.level = li; e.g.userData.low = low; e.g.position.set(it.x / 100, y + (it.elev - low) / 100 + .002, it.y / 100); e.g.rotation.y = (-it.rot * Math.PI) / 180
      }
    }
    for (const [id, e] of this.items) if (!live.has(id)) { this.drop(e.g); this.items.delete(id); ch = true }
    if (ch) { this.placeLamps(); this.shadow() } this.mark()
  }
  /** The part of the chosen piece that is being changed, in cm on its front. */
  leaf: [number, number] | null = null
  select(id: string | null, leaf: [number, number] | null = null) { if (id !== this.sel || leaf?.join() !== this.leaf?.join()) { this.sel = id; this.leaf = leaf; this.mark() } }
  /** The wall that can be dragged now. */
  slab: string | null = null; hitY = 0
  spans: Span[] = []; setSpans(s: Span[]) { if (!s.length && !this.spans.length) return; this.spans = s; this.mark() }
  mark() {
    this.spot?.removeFromParent(); this.outline.traverse(o => { const m = o as THREE.Mesh; if (m.geometry) { m.geometry.dispose(); (m.material as THREE.Material).dispose() } }); this.outline.clear()
    if (this.mode === 'orbit' && this.doc) for (const s of this.spans) {
      const w = this.doc.levels[this.level].walls.find(w => w.id === s.wall); if (!w) continue; const n = dist(w.a, w.b), m = (s.from + s.to) / 2 / n, c = s.bad ? '#d43a2f' : '#41683c'
      const g = new THREE.BoxGeometry(Math.max(.02, (s.to - s.from) / 100), (s.y1 - s.y0) / 100, w.t / 100 + .03), at = (o: THREE.Object3D) => { o.position.set((w.a.x + (w.b.x - w.a.x) * m) / 100, this.y0 + (s.y0 + s.y1) / 200, (w.a.y + (w.b.y - w.a.y) * m) / 100); o.rotation.y = -Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x); o.renderOrder = 9; this.outline.add(o) }
      if (!s.line) at(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .22, depthTest: false, depthWrite: false }))); at(new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: .95, depthTest: false })))
      if (s.slide) for (const k of [1, -1]) { const p = new THREE.Vector3((w.a.x + (w.b.x - w.a.x) * m) / 100, this.y0 + s.y1 / 100 + .04, (w.a.y + (w.b.y - w.a.y) * m) / 100), q = new THREE.Vector3(-(w.b.y - w.a.y) / n * k, 0, (w.b.x - w.a.x) / n * k), r = w.t / 200, bit = (geo: THREE.BufferGeometry, d: number) => { const o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#c2410c', depthTest: false, transparent: true })); o.position.copy(p).addScaledVector(q, d); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q); o.renderOrder = 11; o.userData.slide = w.id; this.outline.add(o) }; bit(new THREE.CylinderGeometry(.03, .03, .28, 10), r + .14); bit(new THREE.ConeGeometry(.12, .24, 16), r + .38); const pad = new THREE.Mesh(new THREE.SphereGeometry(.26, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false })); pad.position.copy(p).addScaledVector(q, r + .26); pad.userData.slide = w.id; this.outline.add(pad) }
    }
     const e = this.sel && this.items.get(this.sel)
    if (e && e.level === this.level && this.mode === 'orbit') {
      const { w, d, h } = e.it, b = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w / 100 + .04, h / 100 + .04, d / 100 + .04)), new THREE.LineBasicMaterial({ color: '#41683c', depthTest: false, transparent: true, opacity: .9 }))
      b.position.copy(e.g.position); b.position.y += h / 200; b.rotation.copy(e.g.rotation); b.renderOrder = 9; this.outline.add(b)
      // The door being changed gets a frame of its own.
      const q = this.leaf && e.it.kind === 'boxup' && e.it.front === 'doors' && panelAt(e.it, ...this.leaf)
      if (q) { const g = new THREE.Group(), k = .018, z = d / 200 + .012, X = [q.x0, q.x1].map(x => (x - w / 2) / 100), Y = [q.y0, q.y1].map(y => y / 100), bar = (x: number, y: number, a: number, c: number, zz = z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(a, c, .004), new THREE.MeshBasicMaterial({ color: '#c2410c', depthTest: false })); o.position.set(x, y, zz); o.renderOrder = 10; g.add(o) }, deep = q.curve ? d / 200 - Math.min(d, bends(e.it)[q.curve < 0 ? 0 : 1]) / 100 : z, zs = [q.curve < 0 ? deep : z, q.curve > 0 ? deep : z]
        X.forEach((x, i) => bar(x, (Y[0] + Y[1]) / 2, k, Y[1] - Y[0], zs[i])); if (!q.curve) for (const y of Y) bar((X[0] + X[1]) / 2, y, X[1] - X[0], k); g.position.copy(e.g.position); g.rotation.copy(e.g.rotation); this.outline.add(g) }
    } this.wake()
  }
  // ---------- light
  film = { film: { value: 0 }, ev: { value: 1 }, bal: { value: new THREE.Vector3(1, 1, 1) } }
  // ---------- what the room itself does to the light, for the walking view
  panes: THREE.RectAreaLight[] = []; relit = true; grain: THREE.Texture[] = []
  /** Part of the light from the main window, as a lamp that casts shadows. Without it furniture seems to float. */
  beam = new THREE.SpotLight('#fbfaf6', 0, 0, 1.25, 1, 2); pane?: THREE.RectAreaLight
  /** How much the eye opens up in this room, and where it is heading. The base is the light outside doors. */
  gain = 1; goal = 1; base = 1; inRoom?: Graph['faces'][number]
  cube?: { t: THREE.WebGLCubeRenderTarget; c: THREE.CubeCamera; p: THREE.PMREMGenerator; out?: THREE.WebGLRenderTarget }
  /** Daylight enters through this room's own windows and fades with distance; walls, floor and furniture then light and reflect one another. */
  relight() {
    const walk = this.mode === 'walk'; if (!walk || !baked.on.value) { for (const l of [...this.panes, this.beam]) l.visible = walk; for (const l of this.lamps) l.visible = true } if (!walk) room.on.value = baked.on.value = 0; if (!walk || !this.env || !this.doc) return
    const eye = { x: this.pos.x * 100, y: this.pos.z * 100 }, f = this.graph.faces.find(f => inside(eye, f.poly)) ?? this.inRoom; if (!this.relit && f === this.inRoom) return
    this.relit = false; this.inRoom = f; const real = baked.vol.value && this.litFor === this.here() ? 1 : 0; baked.on.value = real; this.placeLamps(); for (const l of [...this.panes, this.beam, ...this.lamps]) l.visible = !real
    // The same room in the same light as last time: its reflections are still there.
    const same = `${this.content()}|${f ? f.label.x + ',' + f.label.y : ''}|${real ? baked.vol.value!.uuid : ''}`; const kept = real ? this.glints.get(same) : undefined
    if (kept) { this.glints.delete(same); this.glints.set(same, kept); this.mirrored = same; (glow as THREE.MeshStandardMaterial).emissiveIntensity = 2.6; this.scene.environment = kept.out.texture; this.scene.environmentIntensity = lerp(.82, .9, this.night()); room.lo.value.copy(kept.lo); room.hi.value.copy(kept.hi); room.eye.value.copy(kept.eye); room.on.value = f ? 1 : 0; this.film.bal.value.copy(kept.bal); this.goal = kept.ev; if (!this.film.film.value) this.gain = kept.ev; this.film.film.value = 1; this.expose(); this.wake(2); return } this.mirrored = same
    const n = this.night(), W = this.windows(f), mine = W.filter(w => w.same), use = (mine.length ? mine : W.sort((a, b) => a.d - b.d).slice(0, 1)).slice(0, 4)
    this.panes.forEach((l, i) => { const w = use[i]; l.intensity = w ? (w.same ? 2.2 : .7) * (1 - n) : 0; if (w) { l.position.copy(w.l.position); l.quaternion.copy(w.l.quaternion); l.width = w.l.width; l.height = w.l.height } })
    // A room with a good window of its own is a little warmer and brighter.
    let sunny = false
    // Most of the main window's light comes from the lamp that casts shadows.
    { const at = f ? use.findIndex(w => w.same && w.l.width * w.l.height > .8 && inside({ x: w.l.position.x * 100, y: w.l.position.z * 100 }, f.poly)) : -1, w = this.pane = this.panes[at] as THREE.RectAreaLight | undefined, b = this.beam; sunny = !!w; for (const l of [b, ...this.panes]) l.color.set(w ? '#fff3e2' : '#fbfaf6'); b.intensity = 0; if (w) { const k = .55; b.intensity = w.intensity * k * w.width * w.height; w.intensity *= 1 - k; b.position.copy(w.position); b.target.position.copy(w.position).add(new THREE.Vector3(0, 0, -1).applyQuaternion(w.quaternion)); b.target.updateMatrixWorld() }
      // A part of the home with no window, or a tiny one, gets its soft light from above, so things still stand on the floor.
      else if (f) { const o = this.pane = new THREE.RectAreaLight('#fbfaf6', 0, 1.4, 1.4); o.position.set(f.label.x / 100, this.y0 + this.doc.levels[this.level].height / 100 - .12, f.label.y / 100); o.rotation.x = -Math.PI / 2; b.intensity = 5 * (1 - n); b.position.copy(o.position); b.target.position.copy(o.position).y -= 1; b.target.updateMatrixWorld() }
      if (real) { for (const l of [b, ...this.panes, ...this.lamps]) l.intensity = 0; (glow as THREE.MeshStandardMaterial).emissiveIntensity = 2.6 }
      this.renderer.shadowMap.needsUpdate = true }
    const { t, c, p } = this.mirror(), at = f?.label ?? eye, day = lerp(.42, .07, n), hide = [this.outline, this.rulers, this.ground], vis = hide.map(o => o.visible); c.position.set(at.x / 100, this.y0 + 1.35, at.y / 100); hide.forEach(o => { o.visible = false })
    this.scene.environment = this.env; this.scene.environmentIntensity = day
    const box = f ? extent(f.poly) : null; room.on.value = 0; room.eye.value.copy(c.position); if (box) { const H = this.doc.levels[this.level].height / 100; room.lo.value.set(box.x0 / 100, this.y0, box.y0 / 100); room.hi.value.set(box.x1 / 100, this.y0 + H, box.y1 / 100) }
    // Twice, so light that has already bounced once bounces again.
    for (let i = 0; i < 2; i++) { room.on.value = i && box ? 1 : 0; c.update(this.renderer, this.scene); const o = p.fromCubemap(t.texture); const last = this.cube!.out; this.cube!.out = o; this.drops(last); this.scene.environment = o.texture; this.scene.environmentIntensity = lerp(.82, .9, n) }
    room.on.value = box ? 1 : 0; const was = this.film.film.value; this.film.film.value = real; if (real) { const d = develops(this.renderer, t, 1 - n); this.steady(f, d, 1 - n); d.bal = this.eye!.bal; d.ev = this.eye!.ev; this.film.bal.value.copy(d.bal); this.goal = d.ev; if (!was) this.gain = d.ev
      const mark = same.slice(0, same.indexOf('|', this.content().length)); for (const [k, g] of this.glints) if (!k.startsWith(mark) || this.glints.size > 11) { this.glints.delete(k); this.drops(g.out) } this.glints.set(same, { out: this.cube!.out!, lo: room.lo.value.clone(), hi: room.hi.value.clone(), eye: room.eye.value.clone(), bal: d.bal.clone(), ev: d.ev }) } else { if (was) this.gain = 1; if (this.plain?.key !== this.here()) this.plain = { key: this.here(), ev: clamp(Math.pow(lerp(sunny ? .64 : .52, .3, n) / meter(this.renderer, t), .6), lerp(.85, .35, n), 2.8) }; this.goal = this.plain.ev } this.expose(); this.wake(4)
    hide.forEach((o, i) => { o.visible = vis[i] })
  }
  /** One setting of the eye for the whole home, taken in its best room, so the light stays as it is from room to room until somebody changes it. */
  eye?: { key: string; ev: number; bal: THREE.Vector3 }; /** The same for the quick light. */ plain?: { key: string; ev: number }; private steady(f: Graph['faces'][number] | undefined, d: { ev: number; bal: THREE.Vector3 }, day: number) {
    const key = this.content(); if (this.eye?.key === key) return; const main = this.first(), { t, c } = this.mirror()
    if (main && main !== f) { const was = room.on.value; room.on.value = 0; c.position.set(main.label.x / 100, this.y0 + 1.35, main.label.y / 100); c.update(this.renderer, this.scene); room.on.value = was; d = develops(this.renderer, t, day) }
    this.eye = { key, ev: d.ev, bal: d.bal.clone() }
  }
  /** While somebody stands still, the reflections of the other rooms are made one by one, so no doorway makes the walk wait. */
  private polishing = ''; private async polish() {
    const key = this.content() + baked.vol.value?.uuid, gone = () => this.disposed || this.mode !== 'walk' || !baked.on.value || this.content() + baked.vol.value?.uuid !== key; if (this.polishing === key || gone()) return; this.polishing = key
    for (const f of this.graph.faces) { if (!f.room) continue; do await new Promise(q => setTimeout(q, 90)); while (!gone() && (this.dirty > 0 || this.still < 12 || this.busy || away())); if (gone()) { this.polishing = ''; return }
      if (this.glints.has(`${this.content()}|${f.label.x},${f.label.y}|${baked.vol.value!.uuid}`)) continue
      const at = this.pos.clone(), here = this.inRoom, dirty = this.dirty; this.pos.set(f.label.x / 100, at.y, f.label.y / 100); this.relit = true; this.relight(); this.pos.copy(at); this.inRoom = here; this.relit = true; this.relight(); this.dirty = Math.max(dirty, 1) }
  }
  /** What shines back in each room already visited, so going through a door again costs nothing. */
  glints = new Map<string, { out: THREE.WebGLRenderTarget; lo: THREE.Vector3; hi: THREE.Vector3; eye: THREE.Vector3; bal: THREE.Vector3; ev: number }>()
  private drops(o?: THREE.WebGLRenderTarget) { if (o && o !== this.cube?.out && ![...this.glints.values()].some(g => g.out === o)) o.dispose() }
  private forget() { const all = [...this.glints.values()]; this.glints.clear(); all.forEach(g => this.drops(g.out)) }
  mirrored = ''
  mirror() { if (!this.cube) { const t = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cube = { t, c: new THREE.CubeCamera(.05, 60, t), p: new THREE.PMREMGenerator(this.renderer) } } return this.cube! }
  /** Every window as a panel of light, and whether it belongs to the area being looked at. */
  windows(here?: Graph['faces'][number]) {
    const L = this.doc.levels[this.level], day = 1 - this.night(), eye = here?.label ?? { x: 0, y: 0 }, all: { l: THREE.RectAreaLight; d: number; same: boolean }[] = [], zone = new Set([here])
    // Areas without a wall between them share their daylight.
    for (let n = 0; n < 4; n++) for (const e of this.graph.edges) if (e.wall.open) { const m = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }, l = dist(e.a, e.b) || 1, u = { x: -(e.b.y - e.a.y) / l * 6, y: (e.b.x - e.a.x) / l * 6 }, A = faceAt(this.graph, { x: m.x + u.x, y: m.y + u.y }), B = faceAt(this.graph, { x: m.x - u.x, y: m.y - u.y }); if (A && B && (zone.has(A) || zone.has(B))) { zone.add(A); zone.add(B) } }
    for (const o of L.openings) {
      if (o.kind !== 'window' && o.kind !== 'sliding') continue
      const w = L.walls.find(w => w.id === o.wall); if (!w) continue
      const len = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1, u = { x: (w.b.x - w.a.x) / len, y: (w.b.y - w.a.y) / len }, c = { x: w.a.x + u.x * o.at, y: w.a.y + u.y * o.at }, q = w.t / 2 + 16
      const at = (s: number) => ({ x: c.x - u.y * q * s, y: c.y + u.x * q * s }), rooms = [1, -1].map(s => this.graph.faces.find(f => inside(at(s), f.poly))); if (!rooms[0] === !rooms[1]) continue
      const s = rooms[0] ? 1 : -1, p = at(s), l = new THREE.RectAreaLight('#fbfaf8', 5 * day, (o.w - 6) / 100, (o.h - 6) / 100), y = this.y0 + (o.sill + o.h / 2) / 100
      l.position.set(p.x / 100, y, p.y / 100); l.lookAt(p.x / 100 - u.y * s, y, p.y / 100 + u.x * s); all.push({ l, d: Math.hypot(p.x - eye.x, p.y - eye.y), same: zone.has(rooms[0] ?? rooms[1]) })
    }
    return all
  }
  placeLamps() {
    const l = [...this.items.values()].filter(e => DEF[e.it.kind].lamp && e.level === this.level).sort((a, b) => DEF[b.it.kind].lamp! - DEF[a.it.kind].lamp!)
    const on = this.night()
    this.lamps.forEach((p, i) => { const e = l[i]; if (!e) { p.intensity = 0; return } const k = e.it.kind; p.position.copy(e.g.position); p.position.y += k === 'ceiling' ? -.18 : k === 'fan' || k === 'barlight' ? -.06 : k === 'pendant' || k === 'pendantD' ? .15 : k === 'floorlamp' || k === 'lampP' || k === 'lampM' ? e.it.h / 100 - .12 : k === 'floorlampT' ? e.it.h / 100 - .3 : .3; p.intensity = on * DEF[k].lamp! * 7 })
    // Hidden ceiling lights share whatever lamps are left over.
    let k = l.length; if (this.doc) for (const f of this.graph.faces) { const z = k < this.lamps.length && lowered(this.graph, f, this.doc.levels[this.level].height); if (!z || !z.lights.length) continue; const p = this.lamps[k++], q = z.areas[0].hole ? f.label : { x: (z.lights[0].a.x + z.lights[0].b.x) / 2 - z.lights[0].n.x * 30, y: (z.lights[0].a.y + z.lights[0].b.y) / 2 - z.lights[0].n.y * 30 }; p.position.set(q.x / 100, this.y0 + this.doc.levels[this.level].height / 100 - .35, q.y / 100); p.intensity = on * 5 }
    ;(wash() as THREE.MeshBasicMaterial).opacity = lerp(.16, .95, on)
    ;(glow as THREE.MeshStandardMaterial).emissiveIntensity = on * 2.6
  }
  night() { return clamp((this.hour - 17.2) / 1.6, this.hour < 7.3 ? clamp((7.6 - this.hour) / .8, 0, 1) : 0, 1) }
  shine(walk: boolean) { const el = Math.sin(((this.hour - 7) / 12) * Math.PI) * 68; this.sun.color.copy(C('#ff9d5c').lerp(C(walk ? '#ffffff' : '#fff3e4'), clamp(el / 38, 0, 1))); this.sun.intensity = clamp(el / 14, 0, 1) * (walk ? 5.5 : 3.2) }
  light() {
    const h = this.hour, el = Math.sin(((h - 7) / 12) * Math.PI) * 68, a = ((this.sunDir + (h - 12) * 9) * Math.PI) / 180, e = (Math.max(el, 3) * Math.PI) / 180
    const c = this.doc ? bounds(this.doc.levels[this.level]) : { x0: 0, y0: 0, x1: 1000, y1: 800 }, cx = (c.x0 + c.x1) / 200, cz = (c.y0 + c.y1) / 200, R = Math.hypot(c.x1 - c.x0, c.y1 - c.y0) / 200 + 1.5
    this.sun.target.position.set(cx, this.y0, cz); this.sun.position.set(cx + Math.sin(a) * Math.cos(e) * 25, this.y0 + Math.sin(e) * 25, cz + Math.cos(a) * Math.cos(e) * 25)
    const s = this.sun.shadow.camera; Object.assign(s, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 60 }); s.updateProjectionMatrix()
    const day = clamp(el / 14, 0, 1), n = this.night(), walk = this.mode === 'walk'
    this.shine(walk)
    this.scene.environmentIntensity = lerp(walk ? .82 : 1.22, walk ? .07 : .15, n); if (!walk && this.env) this.scene.environment = this.env
    this.base = walk ? lerp(1.08, .62, n) : lerp(.84, .98, n)
    if (walk && this.sky) this.scene.background = this.sky; else this.scene.background = C('#efede9').multiplyScalar(1.17).lerp(C('#30343d'), n * .97)
    this.expose(); this.placeLamps(); this.shadow()
  }
  /** Opens up in a dim room, as eyes do. The view outside brightens less than the room. */
  expose() { const walk = this.mode === 'walk'; if (!walk) this.film.film.value = 0; if (this.film.film.value) { this.film.ev.value = this.gain; this.renderer.toneMappingExposure = 1; const d = 1 - this.night(); this.scene.backgroundIntensity = lerp(1.1, .025, 1 - d) * lerp(1, 3.6, d); this.ao.blendIntensity = .55; return } if (walk) this.ao.blendIntensity = .75; const g = walk ? this.gain : 1; this.renderer.toneMappingExposure = this.base * g; this.scene.backgroundIntensity = lerp(1.1, .025, this.night()) / Math.pow(g, .6) }
  // ---------- cameras
  frame() {
    const b = this.only ? extent(this.only.poly) : bounds(this.doc.levels[this.level]), cx = (b.x0 + b.x1) / 200, cz = (b.y0 + b.y1) / 200, pts = this.only?.poly ?? this.doc.levels[this.level].walls.flatMap(w => [w.a, w.b]), wide = this.el.clientWidth > 900 && this.roomy ? .62 : .9
    const T = this.orbit.target.set(cx, this.y0 + .6, cz), dir = this.side(cx * 100, cz * 100).normalize(), v = new THREE.Vector3(); let D = this.only ? 2.5 : 5
    // Back away until every corner of the home sits inside the frame.
    for (; D < 60; D *= 1.03) {
      this.camera.position.copy(T).addScaledVector(dir, D); this.camera.lookAt(T); this.camera.updateMatrixWorld()
      if (pts.every(p => [0, 2.7].every(h => { v.set(p.x / 100, this.y0 + h, p.y / 100).project(this.camera); return Math.abs(v.x) < wide && v.y < (this.only ? .74 : .9) && v.y > -.8 }))) break
    }
    // Leaves space on the right for the card.
    if (wide < .9) { const k = (140 / (this.el.clientHeight / 2)) * Math.tan((this.camera.fov * Math.PI) / 360) * D, x = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).multiplyScalar(k); T.add(x); this.camera.position.add(x) }
    this.orbit.update(); this.light(); this.rested = this.camera.position.clone()
  }
  /** Where the camera was left by `frame`. Until somebody moves it, a picture that changes shape is framed again. */
  rested?: THREE.Vector3
  /** One room is seen from the corner with the least tall furniture in the way. */
  side(cx: number, cy: number) {
    let best = new THREE.Vector3(.3, .86, .5), low = Infinity; const f = this.only; if (!f) return best
    for (const [x, z] of [[.3, .5], [-.3, .5], [.5, -.3], [-.5, -.3]]) {
      let s = z < 0 ? 20 : 0; for (const { it, level } of this.items.values()) if (level === this.level && it.elev < 60 && inside(it, f.poly)) { const near = ((it.x - cx) * x + (it.y - cy) * z) / 100; if (near > 0) s += near * Math.max(0, it.h - 60) * it.w / 100 }
      if (s < low) { low = s; best = new THREE.Vector3(x, .86, z) }
    }
    return best
  }
  setMode(m: 'orbit' | 'walk') {
    if (m === this.mode) return
    this.mode = m; this.keys.clear(); this.orbit.enabled = m === 'orbit'; this.camera.fov = m === 'walk' ? this.camera.aspect < 1 ? 94 : 82 : 38; this.camera.near = m === 'walk' ? .04 : .1; this.camera.updateProjectionMatrix()
    this.path = []; this.showSpot(null); if (m === 'walk') { (document.activeElement as HTMLElement | null)?.blur?.(); this.enter(this.graph.faces.find(f => f.room && f.room.id === this.focusId)) } else this.frame()
    if (m === 'orbit') { this.unveil(); this.quick() }
    if (m === 'walk' && this.real?.key === this.content()) this.real.keep = true
    this.show()
    this.ao.updateGtaoMaterial({ radius: m === 'walk' ? .4 : .45, thickness: m === 'walk' ? .6 : 1.2 }); this.ao.blendIntensity = m === 'walk' ? .75 : .95; this.mark(); this.light(); if (this.real?.keep) { this.real.keep = false; this.real.made = this.version; if (this.real.bakeFor >= 0) this.real.bakeFor = this.version }
  }
  /** Everything that really stands there, leaving out dividing lines. */
  get solids() { return this.graph.edges.filter(e => !e.wall.open) }
  first() { return this.graph.faces.find(f => f.room?.type === 'living') ?? [...this.graph.faces].sort((a, b) => b.area - a.area)[0] }
  /** Walks in where a photographer would stand: the same clear corner that photos use, at eye height. */
  enter(face?: Graph['faces'][number]) {
    const f = face ?? this.first(); if (!f) return this.jump({ x: 0, y: 0 })
    const best = this.begins(f); if (!best) return this.jump(f.label); this.jump(best, best.yaw); this.pitch = -.07
  }
  /** Stands at a point, facing the longest clear view. */
  jump(p: Pt, yaw?: number) {
    this.path = []
    this.pos.set(p.x / 100, this.y0 + EYE, p.y / 100); this.pitch = -.06
    if (yaw === undefined) { let best = -1; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, dx = -Math.sin(a), dy = -Math.cos(a); let r = 0; while (r < 1200 && !this.solids.some(e => project({ x: p.x + dx * r, y: p.y + dy * r }, e.a, e.b).d < 14)) r += 10; if (r > best) { best = r; this.yaw = a } } } else this.yaw = yaw
    this.wake(4); this.hooks.walk({ x: p.x, y: p.y, yaw: this.yaw })
  }
  blocked(x: number, z: number) {
    const p = { x: x * 100, y: z * 100 }, L = this.doc.levels[this.level]
    return this.solids.some(e => { const r = project(p, e.a, e.b); if (r.d > e.wall.t / 2 + 18) return false; const at = e.from + r.t * (e.to - e.from); return !L.openings.some(o => o.wall === e.wall.id && o.sill < 20 && Math.abs(at - o.at) < o.w / 2 - 14) })
  }
  // ---------- click to walk
  path: Pt[] = []; spot?: THREE.Mesh; /** Once somebody turns while walking to a place, their own view is kept until they arrive. */ free = false
  /** A route through the doorways to the closest reachable place, on a 15 cm grid. */
  route(to: Pt): Pt[] {
    const b = bounds(this.doc.levels[this.level]), G = 15, X = Math.ceil((b.x1 - b.x0) / G) + 1, Y = Math.ceil((b.y1 - b.y0) / G) + 1, at = (i: number): Pt => ({ x: b.x0 + (i % X) * G, y: b.y0 + Math.floor(i / X) * G }), cell = (p: Pt) => clamp(Math.round((p.y - b.y0) / G), 0, Y - 1) * X + clamp(Math.round((p.x - b.x0) / G), 0, X - 1)
    const memo = new Int8Array(X * Y), ok = (i: number) => { if (!memo[i]) { const p = at(i); memo[i] = this.blocked(p.x / 100, p.y / 100) || !this.graph.faces.some(f => inside(p, f.poly)) && !this.doorway(p) ? 2 : 1 } return memo[i] === 1 }
    const things = this.solid(), hm = new Int8Array(X * Y), heavy = (i: number) => { if (!hm[i]) hm[i] = things(at(i)) ? 2 : 1; return hm[i] === 2 }
    const here = { x: this.pos.x * 100, y: this.pos.z * 100 }; let s = cell(here); if (!ok(s)) { let q = -1, m = 1e9; for (let i = 0; i < X * Y; i++) { const d = dist(at(i), here); if (d < 90 && d < m && ok(i)) { m = d; q = i } } if (q < 0) return []; s = q }
    const D = new Float64Array(X * Y).fill(Infinity), from = new Int32Array(X * Y).fill(-1), Q: number[][] = [[s]]; D[s] = 0; let near = s
    for (let k = 0; k < Q.length; k++) for (const i of Q[k] ?? []) { if (D[i] >= k + 1 || D[i] < k) continue; if (!heavy(i) && dist(at(i), to) < dist(at(near), to)) near = i
      const cx = i % X, cy = Math.floor(i / X); for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) { const x = cx + dx, y = cy + dy, j = y * X + x; if (!dx && !dy || x < 0 || y < 0 || x >= X || y >= Y || !ok(j) || dx && dy && (!ok(cy * X + x) || !ok(y * X + cx))) continue; const n = D[i] + (dx && dy ? 1.414 : 1) * (heavy(j) ? 8 : 1); if (n < D[j] - 1e-6) { D[j] = n; from[j] = i; (Q[Math.floor(n)] ??= []).push(j) } } }
    if (dist(at(near), to) > 260) return []
    const raw: Pt[] = []; for (let i = near; i >= 0; i = from[i]) raw.unshift(at(i))
    const clear = (a: Pt, c: Pt) => { const n = Math.ceil(dist(a, c) / 8); for (let i = 1; i <= n; i++) { const p = { x: a.x + (c.x - a.x) * i / n, y: a.y + (c.y - a.y) * i / n }; if (this.blocked(p.x / 100, p.y / 100) || things(p)) return false } return true }
    const out: Pt[] = []; let a = here, i = 0; while (i < raw.length) { let j = raw.length - 1; while (j > i && !clear(a, raw[j])) j--; out.push(raw[j]); a = raw[j]; i = j + 1 } return out
  }
  /** Tells whether a point is on top of furniture. */
  solid() { const R = this.doc.levels[this.level].items.filter(i => i.elev < 60 && i.h > 25 && !DEF[i.kind].flat).map(i => ({ i, c: Math.cos((i.rot * Math.PI) / 180), s: Math.sin((i.rot * Math.PI) / 180) })); return (p: Pt, pad = 12) => R.some(({ i, c, s }) => { const x = p.x - i.x, y = p.y - i.y; return Math.abs(x * c + y * s) < i.w / 2 + pad && Math.abs(y * c - x * s) < i.d / 2 + pad && !((i.cuts || i.leaves) && gapAt(i, x * c + y * s, pad)) }) }
  doorway(p: Pt) { return this.solids.some(e => { const r = project(p, e.a, e.b), at = e.from + r.t * (e.to - e.from); return r.d < e.wall.t / 2 + 18 && this.doc.levels[this.level].openings.some(o => o.wall === e.wall.id && o.sill < 20 && Math.abs(at - o.at) < o.w / 2) }) }
  /** Looks closer or wider. It never gets in the way of turning. */
  zoomBy(k: number) { this.camera.fov = clamp(this.camera.fov * k, 35, 100); this.camera.updateProjectionMatrix(); this.wake() }
  walkTo(p: Pt) { this.path = this.route(p); this.free = false; this.wake(4); return this.path.length > 0 }
  /** Where a click in the walking view lands on the floor, a little short of whatever was clicked. */
  ground2(cx: number, cy: number): Pt | null {
    this.aim(cx, cy); const h = this.ray.intersectObjects([this.shell, this.things], true).find(h => (h.object as THREE.Mesh).isMesh && (h.object as THREE.Mesh).material !== glass()); if (!h) return null
    const f = this.floorPoint(cx, cy), floor = !!h.object.userData.floor, d = this.ray.ray.direction, k = floor ? 0 : 45, n = Math.hypot(d.x, d.z) || 1; return floor && f ? f : { x: h.point.x * 100 - (d.x / n) * k, y: h.point.z * 100 - (d.z / n) * k }
  }
  showSpot(p: Pt | null) {
    if (!this.spot) { this.spot = new THREE.Mesh(new THREE.RingGeometry(.13, .17, 48), new THREE.MeshBasicMaterial({ color: '#41683c', transparent: true, opacity: .85, depthWrite: false })); this.spot.rotation.x = -Math.PI / 2 }
    if (p) { this.spot.position.set(p.x / 100, this.y0 + .025, p.y / 100); if (!this.spot.parent) this.outline.add(this.spot); this.wake(2) } else if (this.spot.parent) { this.outline.remove(this.spot); this.wake(2) }
  }
  /** How far into its stride a walk or turn is, 0 to 1, so nothing starts with a jerk. */
  stride = 0; swing = 0
  /** A slow viewing pace: about a metre a second, and never turning faster than the eye can follow. */
  /** The little map follows along, but is never drawn more than once per picture. */
  told = true; tell() { this.told = false }
  step(dt: number) {
    const k = this.keys, f = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0), s = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0), t = (k.has('arrowleft') ? 1 : 0) - (k.has('arrowright') ? 1 : 0)
    this.swing = t ? Math.min(1, this.swing + dt * 4) : 0; this.stride = f || s || this.path.length ? Math.min(1, this.stride + dt * 2.5) : 0
    if (t) { this.yaw += t * dt * .85 * this.swing; this.free = true; this.wake(); this.tell() }
    if (f || s) this.path = []
    else if (this.path.length) {
      let ease = 1; const here = { x: this.pos.x * 100, y: this.pos.z * 100 }, q0 = this.path[0], far = this.path.reduce((n, p, i) => n + dist(i ? this.path[i - 1] : here, p), 0)
      if (far > 25 && !this.free) { const want = Math.atan2(-(q0.x - here.x), -(q0.y - here.y)), e = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)); this.yaw += clamp(e * 2.2, -.95, .95) * dt; ease = clamp(1.15 - Math.abs(e) / 1.4, .2, 1) }
      let left = 105 * dt * this.stride * ease * clamp(far / 50, .3, 1)
      while (left > 0 && this.path.length) { const q = this.path[0], d = dist(here, q); if (d <= left) { here.x = q.x; here.y = q.y; left -= d; this.path.shift() } else { here.x += ((q.x - here.x) / d) * left; here.y += ((q.y - here.y) / d) * left; left = 0 } }
      this.pos.x = here.x / 100; this.pos.z = here.y / 100; this.wake(); this.tell()
    }
    if (f || s) {
      const v = (k.has('shift') ? 2 : .95) * this.stride * dt / Math.hypot(f, s), dx = (-Math.sin(this.yaw) * f + Math.cos(this.yaw) * s) * v, dz = (-Math.cos(this.yaw) * f - Math.sin(this.yaw) * s) * v
      const stuck = this.blocked(this.pos.x, this.pos.z)
      if (stuck || !this.blocked(this.pos.x + dx, this.pos.z)) this.pos.x += dx; if (stuck || !this.blocked(this.pos.x, this.pos.z + dz)) this.pos.z += dz
      this.wake(); this.tell()
    }
    this.camera.position.copy(this.pos); this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ')
    if (!this.told) { this.told = true; this.hooks.walk({ x: this.pos.x * 100, y: this.pos.z * 100, yaw: this.yaw }) }
  }
  /** The on-screen buttons and arrow keys in the 3D view. */
  turn(dt: number) {
    const k = this.keys, a = (k.has('arrowright') ? 1 : 0) - (k.has('arrowleft') ? 1 : 0), u = (k.has('arrowup') ? 1 : 0) - (k.has('arrowdown') ? 1 : 0), z = (k.has('out') ? 1 : 0) - (k.has('in') ? 1 : 0); if (!a && !u && !z) return
    const o = this.orbit, v = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(o.target)); v.theta += a * dt * 1.3; v.phi = clamp(v.phi - u * dt * .9, .05, o.maxPolarAngle); v.radius = clamp(v.radius * Math.exp(z * dt * 1.2), o.minDistance, o.maxDistance); this.camera.position.setFromSpherical(v).add(o.target); this.wake()
  }
  // ---------- one room at a time
  focusId: string | null = null; dims = false; roomy = false; /** One-room view without any walls. */ bare = false
  setBare(on: boolean) { if (on !== this.bare) { this.bare = on; this.stale = true; this.wake(3) } }
  get only() { return this.mode === 'orbit' && this.focusId ? this.graph?.faces.find(f => f.room?.id === this.focusId) ?? null : null }
  /** Turns to look straight at one wall from inside its room, if it is not already in view. */
  faceWall(r: Run, straight = false) {
    if (this.mode !== 'orbit') return; const m = new THREE.Vector3((r.a.x + r.b.x) / 200, this.y0 + 1.2, (r.a.y + r.b.y) / 200), v = this.camera.position.clone().sub(m), n = new THREE.Vector3(r.n.x, 0, r.n.y); if (!straight && v.clone().normalize().dot(n) > .45) return
    const d = Math.max(4.5, r.len / 100 * 1.5), k = straight ? .14 : .25; this.orbit.target.copy(m).addScaledVector(n, .4); this.camera.position.copy(m).addScaledVector(n, d).add(new THREE.Vector3(r.r.x * d * k, d * (straight ? .28 : .5), r.r.y * d * k)); this.orbit.update(); this.stale = true; this.cut(); this.wake(4)
  }
  focus(id: string | null) { this.cutHold = false; if (id === this.focusId) return; this.focusId = id; if (!this.doc) return; this.show(); if (this.mode === 'orbit') this.frame() }
  /** Shows everything, or only the chosen room with its own floor, walls and furniture. */
  show() {
    const f = this.only; for (const o of this.shell.children) if (o.userData.own) o.visible = !f || o.userData.level === this.level && o.userData.face === f.room!.id
    for (const e of this.items.values()) e.g.visible = this.has(e); for (const w of this.walls) w.g.visible = true; this.stale = true; this.cut(); this.measure(); this.shadow()
  }
  stale = false
  has(e: { it: Item; level: number }) { const f = this.only; return !f || e.level === this.level && inside(e.it, f.poly) }
  setDims(on: boolean) { if (on !== this.dims) { this.dims = on; this.measure() } }
  /** Lengths written into the 3D view. */
  measure() {
    this.rulers.traverse(o => { const m = o as THREE.Sprite; if (m.isSprite) { m.material.map?.dispose(); m.material.dispose() } else if ((o as THREE.LineSegments).isLineSegments) { (o as THREE.LineSegments).geometry.dispose(); ((o as THREE.LineSegments).material as THREE.Material).dispose() } }); this.rulers.clear(); this.wake(3)
    if (!this.dims || this.mode !== 'orbit' || !this.doc || !this.graph.faces.length) return
    const y = this.y0 + .03, P: number[] = [], H = this.doc.levels[this.level].height / 100
    const label = (t: string, x: number, h: number, z: number, soft = false) => {
      const c = document.createElement('canvas'), k = c.getContext('2d')!, F = "600 40px 'Geist Variable',system-ui,sans-serif"; k.font = F; const w = Math.ceil(k.measureText(t).width) + 36; c.width = w; c.height = 64; k.font = F; k.fillStyle = soft ? '#ffffffee' : '#41683c'; k.beginPath(); k.roundRect(0, 0, w, 64, 16); k.fill(); k.fillStyle = soft ? '#15171c' : '#fff'; k.textBaseline = 'middle'; k.fillText(t, 18, 34)
      const m = new THREE.CanvasTexture(c); m.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: m, depthTest: false, transparent: true, sizeAttenuation: false, toneMapped: false })); s.scale.set(.0215 * w / 64, .0215, 1); s.position.set(x, h, z); s.renderOrder = 12; this.rulers.add(s) }
    const line = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => { P.push(ax, ay, az, bx, by, bz); const d = new THREE.Vector3(bx - ax, by - ay, bz - az).normalize(), q = Math.abs(d.y) > .5 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(-d.z, 0, d.x); for (const [x, h, z] of [[ax, ay, az], [bx, by, bz]]) P.push(x - q.x * .08, h, z - q.z * .08, x + q.x * .08, h, z + q.z * .08) }
    const f = this.only
    if (f) {
      const c = clearSides(this.graph, f), S = signedArea(c.poly) > 0 ? 1 : -1; for (const s of c.sides) { if (s.len < 30) continue; const u = { x: (s.b.x - s.a.x) / s.len, y: (s.b.y - s.a.y) / s.len }, o = 14 * S, a = { x: s.a.x - u.y * o, y: s.a.y + u.x * o }, b = { x: s.b.x - u.y * o, y: s.b.y + u.x * o }; line(a.x / 100, y, a.y / 100, b.x / 100, y, b.y / 100); label(metres(s.len), (a.x + b.x) / 200, y, (a.y + b.y) / 200) }
      const e = extent(c.poly), far = [...c.poly].sort((a, b) => a.x + a.y - b.x - b.y)[0]; void e; const hx = (far.x + 6) / 100, hz = (far.y + 6) / 100; line(hx, this.y0, hz, hx, this.y0 + H, hz); label(metres(H * 100), hx, this.y0 + H * .6, hz)
    } else {
      const b = bounds(this.doc.levels[this.level]), x0 = b.x0 / 100, x1 = b.x1 / 100, z0 = b.y0 / 100, z1 = b.y1 / 100, o = .5; line(x0, y, z1 + o, x1, y, z1 + o); label(metres(b.x1 - b.x0), (x0 + x1) / 2, y, z1 + o); line(x0 - o, y, z0, x0 - o, y, z1); label(metres(b.y1 - b.y0), x0 - o, y, (z0 + z1) / 2)
      for (const g of this.graph.faces) if (g.room && g.area > 9000) label(roomSize(this.graph, g), g.label.x / 100, this.y0 + .9, g.label.y / 100, true)
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#41683c', depthTest: false, transparent: true, toneMapped: false })); l.renderOrder = 11; this.rulers.add(l)
  }
  /** Hides outside walls that stand between the camera and the rooms. */
  cut() {
    if (this.cutHold) return; let ch = this.stale; this.stale = false; const v = new THREE.Vector3(), f = this.only, near = !!f && this.cutaway && this.camera.position.y - this.y0 < 3.6; if (near !== this.near) { this.near = near; ch = true }
    for (const w of this.walls) {
      if (f) {
        const id = f.room!.id, A = w.sides[0] === id, B = w.sides[1] === id, no = w.level !== this.level || !A && !B || this.bare || this.cutaway && (A !== B && v.copy(this.camera.position).sub(w.mid).setY(0).normalize().dot(w.n) * (A ? -1 : 1) > .12 || this.covers(w, f.poly))
        if (w.g.visible === no) { w.g.visible = !no; ch = true } ch = this.lower(w, no && !this.bare && w.level === this.level && (A || B)) || ch; continue
      }
      const hide = this.mode === 'orbit' && this.cutaway && !!w.out && w.level === this.level && v.copy(this.camera.position).sub(w.mid).setY(0).normalize().dot(w.out) > .12
      if (w.g.visible === hide) { w.g.visible = !hide; ch = true; w.g.userData.hid = hide } ch = this.lower(w, hide) || ch
    }
    if (ch) {
      for (const e of this.items.values()) if (DEF[e.it.kind].mount || /curtain|blind/.test(e.it.kind) || this.tall(e.it)) {
        let n: WallGroup | undefined, bd = 45; const r = e.it.rot * Math.PI / 180, fx = -Math.sin(r), fy = Math.cos(r); // Only a wall behind it counts, not one round the corner.
        for (const w of this.walls) if (w.level === e.level && Math.abs((w.b.x - w.a.x) * fx + (w.b.y - w.a.y) * fy) < .5 * (Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1)) { const d = project(e.it, w.a, w.b).d; if (d < bd) { bd = d; n = w } }
        e.g.visible = this.has(e) && (!n || this.tall(e.it) && !near || n.g.visible || !!n.s?.visible && e.it.elev + e.it.h <= LOW)
      }
      this.shadow()
    }
  }
  /** Looking in from eye height, a wardrobe against a hidden wall would be all there is to see, so it goes with its wall. From above it stays. */
  near = false; tall(it: Item) { return it.h > 140 && it.elev < 60 && it.id !== this.sel }
  /** Puts the cut-down wall in place of a tall one, or takes it away again. */
  lower(w: WallGroup, on: boolean) { on &&= !this.whole; if (on && !w.s) { w.s = w.low(); return true } if (!w.s || w.s.visible === on) return false; w.s.visible = on; return true }
  /** Set for cutaway pictures, which leave the near walls out altogether. */
  whole = false
  /** Whether a wall stands between the viewer and the floor of the room, which happens inside irregular rooms. */
  covers(w: WallGroup, poly: Pt[]) {
    const H = this.doc!.levels[this.level].height / 100, c = this.camera.position, up = c.y - this.y0, x = c.x * 100, y = c.z * 100; let n = 0
    for (const t of [.1, .3, .5, .7, .9]) {
      const p = { x: w.a.x + (w.b.x - w.a.x) * t, y: w.a.y + (w.b.y - w.a.y) * t }, d = Math.hypot(p.x - x, p.y - y) || 1, far = up > H + .1 ? Math.min(400, (H * d) / (up - H)) : 400; let k = 0
      for (let q = 25; q < far; q += 25) if (inside({ x: p.x + ((p.x - x) * q) / d, y: p.y + ((p.y - y) * q) / d }, poly)) k += 25
      if (k >= 50) n++
    }
    // A wall that has gone comes back a little later than it went, so nothing flickers while turning.
    return n >= (w.g.visible ? 2 : 1)
  }
  /** On a slower computer, drops resolution while things move so motion stays smooth. */
  prev = 0; pace(t: number) { const d = t - this.prev; this.prev = t; if (d > 26 && d < 200) this.slow++; else if (d < 20) this.slow = Math.max(0, this.slow - 1); if (this.slow > 10 && this.quality === 1) { this.quality = .6; this.slow = 0; this.resize() } }
  fine = 0; weak = false; pile?: THREE.WebGLRenderTarget; quad?: FullScreenQuad
  /** While nothing moves, blends in one more picture a hair to the side, with the sun a touch off centre: crisp edges and soft shadows, for free. */
  refine() {
    const r = this.renderer, i = this.fine++, w = r.domElement.width, h = r.domElement.height, c = this.camera, s = this.sun, at = s.position.clone(), f = (n: number, b: number) => { let q = 0, k = 1 / b; while (n) { q += (n % b) * k; n = Math.floor(n / b); k /= b } return q }
    if (!this.pile || this.pile.width !== w || this.pile.height !== h) { this.pile?.dispose(); this.pile = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }) }
    this.quad ??= new FullScreenQuad(new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { t: { value: null }, a: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform sampler2D t;uniform float a;varying vec2 u;void main(){gl_FragColor=vec4(texture2D(t,u).rgb,a);}' }))
    if (i) { c.setViewOffset(w, h, f(i, 2) - .5, f(i, 3) - .5, w, h); const d = s.target.position.clone().sub(at).normalize(), e = new THREE.Vector3(0, 1, 0).cross(d).normalize(), g = d.clone().cross(e), a = i * 2.39996, q = Math.sqrt(i / 24) * .42; s.position.addScaledVector(e, Math.cos(a) * q).addScaledVector(g, Math.sin(a) * q); if (this.pane && this.beam.visible) this.beam.position.copy(this.pane.position).add(new THREE.Vector3((f(i, 5) - .5) * this.pane.width * .9, (f(i, 7) - .5) * this.pane.height * .9, 0).applyQuaternion(this.pane.quaternion)); r.shadowMap.needsUpdate = true }
    const noise = this.ao.gtaoMaterial.uniforms.tNoise; noise.value = this.grain[i % this.grain.length]
    this.composer.renderToScreen = false; this.composer.render(); this.composer.renderToScreen = true; c.clearViewOffset(); s.position.copy(at); noise.value = this.grain[0]; if (this.pane) this.beam.position.copy(this.pane.position)
    const m = this.quad.material as THREE.ShaderMaterial, auto = r.autoClear; r.autoClear = false; m.uniforms.t.value = this.composer.readBuffer.texture; m.uniforms.a.value = 1 / (i + 1); r.setRenderTarget(this.pile); this.quad.render(r)
    m.uniforms.t.value = this.pile.texture; m.uniforms.a.value = 1; r.setRenderTarget(null); this.quad.render(r); r.autoClear = auto
  }
  loop = (t: number) => {
    if (this.disposed) return; this.raf = requestAnimationFrame(this.loop); const dt = Math.min(.05, (t - this.last) / 1000); this.last = t
    if (this.busy || !this.doc) { this.real?.hide(); return }
    if (this.mode === 'walk') this.step(dt); else { this.turn(dt); this.orbit.update() }
    if (this.mode === 'walk' && Math.abs(this.goal - this.gain) > .01) { this.gain = lerp(this.goal, this.gain, Math.exp(-dt * 7)); this.expose(); this.wake() }
    if (this.dirty > 0 && this.real && (this.mode !== 'walk' || this.seenAt !== this.version || !this.camera.matrixWorld.equals(this.seen))) { this.real.hide(); this.unveil() }
    // Real light holds a lot of memory, so it is let go half a minute after leaving the inside view.
    if (this.mode === 'walk') this.away = t; else if (this.real && (t - this.away > (PHONE ? 4000 : 30000))) { this.real.dispose(); this.real = undefined }
    if (this.dirty > 0) { this.dirty--; this.seenAt = this.version; this.seen.copy(this.camera.matrixWorld); this.ceilings.visible = this.mode === 'walk'; this.ground.visible = this.mode === 'orbit'; this.ground.position.y = -.13; for (const e of this.items.values()) if (['ceiling', 'fan', 'barlight'].includes(e.it.kind)) e.g.visible = this.mode === 'walk' || e.it.id === this.sel && this.has(e); this.cut(); this.pace(t); if (this.shade && (this.drawn++ % 3 === 0 || this.dirty < 2)) { this.renderer.shadowMap.needsUpdate = true; this.shade = false } this.relight(); this.composer.render(); this.still = 0; if (this.fine) { this.fine = 0; this.shade = true } }
    else if (this.quality < 1) { if (++this.still > 12) { this.quality = 1; this.slow = 0; this.weak = true; this.resize() } } // sharp again once you stop
    else if (++this.still > 5 && this.fine < (this.weak ? 10 : 24)) this.refine()
    else if (this.still === 75 && this.mode === 'orbit' && !this.weak) { if (away()) this.still = 60; else void this.ahead() }
    else if (this.still === 32 && this.mode === 'walk' && !this.weak) if (away()) this.still = 31; else { this.real ??= new Still(this); void this.scoutAll(); void this.real.start() }
    else if (this.still > 40 && this.still % 30 === 0 && this.mode === 'walk' && baked.on.value && !this.real?.busy) void this.polish()
  }
  // ---------- pointer
  /** Set while something is about to be placed, so the fit can be shown under the mouse. */
  wantHover = false; hovered = 0
  ray = new THREE.Raycaster(); cleanup: (() => void)[] = []
  unbind() { this.cleanup.forEach(f => f()) }
  aim(cx: number, cy: number) { const r = this.renderer.domElement.getBoundingClientRect(); this.ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, 1 - ((cy - r.top) / r.height) * 2), this.camera) }
  floorPoint(cx: number, cy: number, y = this.y0): Pt | null { this.aim(cx, cy); const v = this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), new THREE.Vector3()); return v && { x: v.x * 100, y: v.z * 100 } }
  pick(cx: number, cy: number): Hit {
    this.aim(cx, cy); const vis = (o: THREE.Object3D | null): boolean => !o || (o.visible && vis(o.parent))
    for (const h of this.ray.intersectObjects([this.things, this.shell], true)) {
      if (!vis(h.object)) continue; let o: THREE.Object3D | null = h.object
      while (o) { if (o.userData.item) { const it = this.items.get(o.userData.item)?.it, p = o.worldToLocal(h.point.clone()); return { type: 'item' as const, id: o.userData.item as string, ...(it ? { on: [p.x * 100 + it.w / 2, p.y * 100, p.z * 100 - it.d / 2] as [number, number, number] } : {}) } } if (o.userData.room) return { type: 'room' as const, id: o.userData.room as string }
        const W = o.userData.wall; if (W) { if (W.level !== this.level) break; this.hitY = h.point.y; const at = W.mid + o.worldToLocal(h.point.clone()).x * 100, k = this.doc.levels[this.level].openings.find(k => k.wall === W.id && Math.abs(k.at - at) < k.w / 2); const lz = o.worldToLocal(h.point.clone()).z, side = Math.abs(lz) > .01 ? Math.sign(lz) : Math.sign(o.worldToLocal(this.camera.position.clone()).z) || 1; return k ? { type: 'opening' as const, id: k.id, at, wall: W.id, side } : { type: 'wall' as const, id: W.id, at, wall: W.id, side } } o = o.parent }
      return null
    } return null
  }
  bind() {
    const c = this.renderer.domElement; let d: { x: number; y: number; id?: string; off?: Pt; go?: boolean; look?: boolean; slab?: Pt; lift?: number } | null = null
    const on = (t: EventTarget, n: string, f: (e: any) => void, o?: AddEventListenerOptions) => { t.addEventListener(n, f, o); this.cleanup.push(() => t.removeEventListener(n, f, o)) }
    // Fingers on the view itself. One that holds a button elsewhere does not count, so somebody can press Forward and look around.
    const held = new Map<number, Pt>(), mid = () => { const v = [...held.values()]; return { x: v.reduce((n, p) => n + p.x, 0) / v.length, y: v.reduce((n, p) => n + p.y, 0) / v.length, r: v.length > 1 ? dist(v[0], v[1]) : 0 } }
    on(c, 'pointerdown', (e: PointerEvent) => {
      if (this.busy) return; c.focus(); held.set(e.pointerId, { x: e.clientX, y: e.clientY })
      // A second finger pinches. It never taps or drags a thing. Inside, two fingers turn and zoom at once.
      if (held.size > 1) { if (this.mode === 'walk') { c.setPointerCapture(e.pointerId); const m = mid(); d = { x: m.x, y: m.y, look: true, go: true }; return } if (d?.go && (d.id || d.slab)) return; if (d) d = { x: d.x, y: d.y, go: true }; this.orbit.enabled = this.mode === 'orbit'; return }
      d = { x: e.clientX, y: e.clientY }
      if (this.mode === 'walk') { d.look = true; d.go = false; c.setPointerCapture(e.pointerId); return }
      if (e.button) return; const h = this.pick(e.clientX, e.clientY), it = h?.type === 'item' ? this.items.get(h.id) : null
      this.aim(e.clientX, e.clientY); const grab = this.slab && this.ray.intersectObjects(this.outline.children, false).find(k => k.object.userData.slide); if (grab) this.hitY = grab.point.y
      if (grab || h?.type === 'wall' && h.id === this.slab) { const y = this.hitY, p = this.floorPoint(e.clientX, e.clientY, y); if (p) { d.slab = p; d.lift = y; this.orbit.enabled = false } return }
      if (it && it.level === this.level) { const p = this.floorPoint(e.clientX, e.clientY); if (p) { d.id = h!.id; d.off = { x: it.it.x - p.x, y: it.it.y - p.y }; if (h!.id === this.sel) this.orbit.enabled = false } }
    }, { capture: true })
    on(c, 'pointermove', (e: PointerEvent) => {
      if (!d && this.mode === 'walk') { if (e.target === c && !this.path.length && e.pointerType === 'mouse' && e.timeStamp - this.hovered > 40) { this.hovered = e.timeStamp; this.showSpot(this.ground2(e.clientX, e.clientY)) } return }
      if (!d) { if (this.mode === 'orbit' && this.wantHover && e.target === c && !e.buttons && e.pointerType === 'mouse' && e.timeStamp - this.hovered > 40) { this.hovered = e.timeStamp; this.hooks.hover(this.pick(e.clientX, e.clientY)) } return }
      if (d.look) { const was = held.get(e.pointerId); if (!was) return; const r = mid().r; was.x = e.clientX; was.y = e.clientY; const m = mid(); if (r > 20 && m.r > 20) this.zoomBy(r / m.r)
        if (!d.go) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return; d.go = true; this.showSpot(null) } const k = .0042 * this.camera.fov / 82; this.yaw += (m.x - d.x) * k; this.pitch = clamp(this.pitch + (m.y - d.y) * k, -1.3, 1.3); d.x = m.x; d.y = m.y; this.free = true; this.wake(); this.tell(); return }
      if (!d.go && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) { d.go = true; if (d.slab) this.hooks.slideStart(); else if (d.id && d.id === this.sel) this.hooks.dragStart() }
      if (d.go && d.slab) { const p = this.floorPoint(e.clientX, e.clientY, d.lift); if (p) this.hooks.slide({ x: p.x - d.slab.x, y: p.y - d.slab.y }); return }
      if (d.go && d.id && d.id === this.sel && !this.orbit.enabled) { const p = this.floorPoint(e.clientX, e.clientY); if (p) this.hooks.drag(d.id, { x: p.x + d.off!.x, y: p.y + d.off!.y }) }
    })
    on(window, 'pointercancel', (e: PointerEvent) => { if (!held.delete(e.pointerId)) return; if (held.size && d?.look) { const m = mid(); d.x = m.x; d.y = m.y; return } if (d?.go && d.slab) this.hooks.slideEnd(); else if (d?.go && d.id && !this.orbit.enabled) this.hooks.dragEnd(); d = null; this.orbit.enabled = this.mode === 'orbit' })
    on(window, 'pointerup', (e: PointerEvent) => {
      const mine = held.delete(e.pointerId); if (held.size && d?.look) { const m = mid(); d.x = m.x; d.y = m.y; return }
      if (!d || !mine) return; const q = d; d = null; if (q.look) { if (!q.go && e.target === c) { const p = this.ground2(e.clientX, e.clientY); if (p && this.walkTo(p)) this.showSpot(this.path[this.path.length - 1]); else this.hooks.lost() } return }
      if (!q.go && e.target === c) this.hooks.select(this.pick(e.clientX, e.clientY)); else if (q.slab) { if (q.go) this.hooks.slideEnd() } else if (q.id && !this.orbit.enabled) this.hooks.dragEnd()
      this.orbit.enabled = this.mode === 'orbit'
    })
    on(c, 'wheel', (e: WheelEvent) => { if (this.mode === 'walk') { e.preventDefault(); this.zoomBy(Math.exp(clamp(e.deltaY, -60, 60) * .0012)) } }, { passive: false })
    const typing = (e: KeyboardEvent) => /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName) && !/range|checkbox/.test((e.target as HTMLInputElement).type)
    on(window, 'keydown', (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if (this.mode === 'walk' && !typing(e) && !e.metaKey && !e.ctrlKey && ['w', 'a', 's', 'd', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { e.preventDefault(); this.keys.add(k) } else if (this.mode === 'orbit' && !this.sel && !this.busy && !/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName) && !e.metaKey && !e.ctrlKey && k.startsWith('arrow') && !document.querySelector('dialog[open]')) { e.preventDefault(); this.keys.add(k) } })
    if (PHONE) on(document, 'visibilitychange', () => { if (document.hidden) this.dim() })
    on(window, 'keyup', (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase())); on(window, 'blur', () => this.keys.clear())
  }
  // ---------- photo
  snapshot() { if (this.quality < 1) { this.quality = 1; this.resize() } this.renderer.shadowMap.needsUpdate = true; this.outline.visible = false; this.composer.render(); const u = this.renderer.domElement.toDataURL('image/jpeg', .94); this.outline.visible = true; this.wake(); return u }
  /** One mesh per material, in world space: a clean copy of what is visible, for the ray tracer. */
  flatten(panes = false) {
    const out = new THREE.Scene(), by = new Map<THREE.Material, THREE.BufferGeometry[]>()
    out.environment = this.env ?? this.scene.environment; out.environmentIntensity = this.mode === 'walk' ? lerp(1.25, .07, this.night()) : this.scene.environmentIntensity; out.background = this.scene.background; out.backgroundIntensity = this.scene.backgroundIntensity
    this.scene.updateMatrixWorld(true)
    const visit = (o: THREE.Object3D) => {
      if (!o.visible || o.userData.wash || (o as THREE.Mesh).material === wash() || o === this.outline || o === this.rulers) return
      if ((o as THREE.Mesh).isMesh && o !== this.ground) {
        const m = o as THREE.Mesh, src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, n = src.attributes.position.count, mats = Array.isArray(m.material) ? m.material : null
        for (const g of mats ? src.groups : [{ start: 0, count: n, materialIndex: 0 }]) {
          const mt = forPhoto(mats ? mats[g.materialIndex!] : m.material as THREE.Material); if (mt === glass() && !panes) continue
          const q = new THREE.BufferGeometry(); for (const [k, z] of [['position', 3], ['normal', 3], ['uv', 2]] as const) { const A = src.attributes[k], f = new Float32Array(g.count * z); if (A) for (let i = 0; i < g.count; i++) { f[i * z] = A.getX(g.start + i); f[i * z + 1] = A.getY(g.start + i); if (z === 3) f[i * z + 2] = A.getZ(g.start + i) } q.setAttribute(k, new THREE.BufferAttribute(f, z)) }
          q.applyMatrix4(m.matrixWorld); if (!by.has(mt)) by.set(mt, []); by.get(mt)!.push(q)
        }
      }
      o.children.forEach(visit)
    }
    visit(this.scene); for (const [m, g] of by) out.add(new THREE.Mesh(mergeGeometries(g), m))
    if (this.mode === 'orbit') { const g = new THREE.Mesh(new THREE.CircleGeometry(60, 48), plain('#dcdddf', .95)); g.rotation.x = -Math.PI / 2; g.position.y = -.13; out.add(g) }
    const s = this.sun.clone(); s.target = this.sun.target.clone(); if (s.intensity > .01) out.add(s, s.target)
    for (const l of this.lamps) if (l.intensity > .01) { const k = new THREE.PointLight(l.color, l.intensity, 0, 2); k.position.copy(l.position); out.add(k) }
    return out
  }
  /** Daylight panels just inside the windows of the room being photographed. They light the room but are never seen. */
  portals(scene: THREE.Scene) {
    const day = 1 - this.night(); if (day < .05 || !this.doc) return false
    const L = this.doc.levels[this.level], eye = { x: this.camera.position.x * 100, y: this.camera.position.z * 100 }, here = this.graph.faces.find(f => inside(eye, f.poly)), all = this.windows(here); for (const w of all) w.d = Math.hypot(w.l.position.x * 100 - eye.x, w.l.position.z * 100 - eye.y)
// The room's own windows, then the brightest few seen through doors and glass.
    const cam = this.camera.getWorldDirection(new THREE.Vector3()), seen = all.filter(e => !e.same && e.d < 750 && e.l.position.clone().sub(this.camera.position).normalize().dot(cam) > .55).sort((a, b) => a.d - b.d).slice(0, 3), mine = all.filter(e => e.same)
    const use = [...mine, ...seen]; for (const e of use.length ? use : all.sort((a, b) => a.d - b.d).slice(0, 3)) scene.add(e.l)
    // A weak panel under the ceiling lifts the far corners, the way interior photographers bounce a lamp.
    if (here) { const q = here.label, r = Math.min(...this.graph.edges.map(e => project(q, e.a, e.b).d)) / 100, f = new THREE.RectAreaLight('#fcf8f2', .55 * day, r * 1.5, r * 1.5); f.position.set(q.x / 100, this.y0 + L.height / 100 - .08, q.y / 100); f.rotation.x = -Math.PI / 2; scene.add(f) }
    return all.length > 0
  }
  /** Every window and lamp of this floor, for light that is worked out once and kept while walking. */
  household() {
    const s = new THREE.Scene(), day = 1 - this.night(), H = this.doc.levels[this.level].height / 100; if (day >= .05) { for (const w of this.windows()) s.add(w.l)
      for (const g of this.graph.faces) { if (!g.room) continue; const q = g.label, r = Math.min(...this.graph.edges.map(e => project(q, e.a, e.b).d)) / 100, f = new THREE.RectAreaLight('#fcf8f2', .55 * day, r * 1.5, r * 1.5); f.position.set(q.x / 100, this.y0 + H - .08, q.y / 100); f.rotation.x = -Math.PI / 2; s.add(f) } }
    this.fittings(s, true); if (this.sun.intensity > .01) { const k = this.sun.clone(); k.target = this.sun.target.clone(); k.target.updateMatrixWorld(); s.add(k) } const b = bounds(this.doc.levels[this.level]); return { lamps: [...s.children] as THREE.Light[], at: { x0: b.x0 / 100, z0: b.y0 / 100, x1: b.x1 / 100, z1: b.y1 / 100, y0: this.y0, H }, zone: (x: number, z: number) => this.graph.faces.findIndex(f => inside({ x: x * 100, y: z * 100 }, f.poly)) }
  }
  /** Which floor and hour the kept light belongs to. It stays through small changes, and goes when the light itself would be wrong. */
  litFor = ''; here() { return `${this.doc?.id}|${this.level}|${this.hour}|${this.sunDir}` }
  litDoc?: Doc; veil?: HTMLCanvasElement
  /** Walking light is ready. The first time, the old look fades away over it. */
  lit() {
    const first = !baked.on.value || this.litDoc !== this.doc; this.litFor = this.here(); this.litDoc = this.doc; this.relit = true; this.wake(3); if (!first || this.mode !== 'walk') return
    this.unveil(); const c = this.renderer.domElement, v = this.veil = document.createElement('canvas'); v.width = c.width; v.height = c.height; v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;transition:opacity .8s'; v.setAttribute('aria-hidden', 'true')
    this.composer.render(); v.getContext('2d')!.drawImage(c, 0, 0); c.after(v); requestAnimationFrame(() => requestAnimationFrame(() => { v.style.opacity = '0' })); setTimeout(() => { if (this.veil === v) this.unveil() }, 950)
  }
  /** Real light needs none of the stand-in lamps, which makes every step cheaper. The simpler surfaces are got ready in the background first. */
  async simpler(gone: () => boolean) {
    const r = this.renderer, all = [...this.panes, this.beam, ...this.lamps], parts = [...this.shell.children, ...this.things.children, ...this.ceilings.children], wait: Promise<unknown>[] = []; if (baked.on.value) return
    // Once for the sky's reflections and once for the room's own, since those come as differently sized pictures.
    const m = this.mirror(); m.out ??= m.p.fromCubemap(m.t.texture); const envs = [m.out.texture, this.env ?? null], n = parts.length
    for (let i = 0; i < n * 2 && !gone();) { const t = performance.now(), was = all.map(l => l.visible), env = this.scene.environment; all.forEach(l => { l.visible = false }); r.setRenderTarget(this.composer.readBuffer)
      try { while (i < n * 2 && performance.now() - t < 7) { this.scene.environment = envs[i < n ? 0 : 1]; const made = r.compile(parts[i++ % n], this.camera, this.scene); wait.push((async () => { /* A surface that has gone in the meantime counts as done, so this always ends. */ for (let k = 0; k < 500 && !gone() && [...made].some(m => (r.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady() === false); k++) await new Promise(q => setTimeout(q, 10)) })()) } } finally { this.scene.environment = env; r.setRenderTarget(null); all.forEach((l, k) => { l.visible = was[k] }) } await new Promise(q => setTimeout(q, 6)) }
    await Promise.all(wait)
  }
  /** Changes whenever the home, the floor or the hour does, but not with the way it is looked at. */
  sets = 0; content() { return this.here() + '|' + this.sets }
  /** Does something with the home as it stands when walked in, whatever is hidden in the view from above. */
  within<T>(f: () => T): T {
    if (this.mode === 'walk') return f(); const old: [THREE.Object3D, boolean][] = [], set = (o: THREE.Object3D, v: boolean) => { old.push([o, o.visible]); o.visible = v }
    for (const o of this.shell.children) set(o, true); for (const w of this.walls) { set(w.g, true); if (w.s) set(w.s, false) } for (const e of this.items.values()) set(e.g, true); set(this.ceilings, true); this.mode = 'walk'; this.shine(true)
    try { return f() } finally { this.mode = 'orbit'; this.shine(false); for (const [o, v] of old.reverse()) o.visible = v }
  }
  /** While the home is only being looked at from above, the walk is got ready: where to stand, and the light. Then going in is instant. */
  /** The other rooms follow while nothing else happens, so going to any of them is instant too. Moving the view only makes it wait. */
  private looking?: Doc; private async scoutAll() {
    const d = this.doc; if (this.looking === d) return; this.looking = d; const gone = () => this.disposed || this.doc !== d, calm = async () => { while (!gone() && (this.dirty > 0 || this.still < 34 || this.busy || away())) await new Promise(q => setTimeout(q, 120)) }
    for (const f of this.graph.faces) { await calm(); if (gone()) return; if (f.room) await this.scout(f, gone) }
  }
  async ahead() {
    const d = this.doc, gone = () => this.disposed || this.doc !== d || this.mode !== 'orbit' || this.dirty > 0, f = this.graph.faces.find(f => f.room && f.room.id === this.focusId) ?? this.first(); if (!f) return
    await this.scout(f, gone); if (gone()) return; if (!PHONE) { this.away = this.last; this.real ??= new Still(this); await this.real.start(true); if (gone() || this.litDoc !== d || this.litFor !== this.here()) return }
    void this.scoutAll(); if (this.mirrored.startsWith(this.content() + '|')) return; if (PHONE) { while (!gone() && idle() < 900) await new Promise(q => setTimeout(q, 120)); if (gone()) return }
    // The first room's reflections too, seen from where the walk will begin.
    const at = this.pos.clone(), p = this.begins(f); if (p) this.pos.set(p.x / 100, this.y0 + EYE, p.y / 100)
    this.within(() => { this.relit = true; this.relight() }); this.pos.copy(at); this.quick(); room.on.value = 0; this.scene.environment = this.env ?? null; this.scene.environmentIntensity = lerp(1.22, .15, this.night())
  }
  unveil() { this.veil?.remove(); this.veil = undefined }
  /** Back to the quick light, for pictures that bring their own. */
  quick() { baked.on.value = this.film.film.value = 0; for (const l of this.lamps) l.visible = true; this.placeLamps(); this.expose() }
  /** Real light from every fitting near the camera, as soft glowing panels the size of the fitting. */
  fittings(scene: THREE.Scene, all = false) {
    const c = this.camera.position, panel = (x: number, y: number, z: number, w: number, d: number, power: number, up = false, col = '#ffead4') => { const l = new THREE.RectAreaLight(col, power / (w * d), w, d); l.position.set(x, y, z); l.rotation.x = up ? Math.PI / 2 : -Math.PI / 2; return l }
    const near = [...this.items.values()].filter(e => DEF[e.it.kind].lamp && e.level === this.level).map(e => ({ e, d: Math.hypot(e.it.x / 100 - c.x, e.it.y / 100 - c.z) })).filter(o => all || o.d < 9).sort((a, b) => a.d - b.d).slice(0, all ? 24 : 10)
    for (const { e } of near) { const i = e.it, x = i.x / 100, z = i.y / 100, y = e.g.position.y - .002, h = i.h / 100
      if (i.kind === 'ceiling') scene.add(panel(x, y - .02, z, .4, .4, 4.2)); else if (i.kind === 'fan') scene.add(panel(x, y - .03, z, .2, .2, 3.4))
      else if (i.kind === 'barlight') { const l = panel(x, y - .004, z, i.w / 100, .03, 3); l.rotateZ((-i.rot * Math.PI) / 180); scene.add(l) }
      else if (i.kind === 'bells') { const n = Math.max(1, Math.round(i.w / 32)), a = i.rot * Math.PI / 180; for (let k = 0; k < n; k++) { const u = (k - (n - 1) / 2) * Math.min(.3, (i.w / 100 - .12) / Math.max(1, n - 1)); scene.add(panel(x + Math.cos(a) * u, y + .03, z + Math.sin(a) * u, .13, .13, 1.1)) } }
      else if (i.kind === 'lantern' || i.kind === 'globes' || i.kind === 'disc') scene.add(panel(x, y - .02, z, .34, .34, 2.8)); else if (i.kind === 'lampP' || i.kind === 'lampM') scene.add(panel(x, y + h - .18, z, .3, .3, 1))
      else if (i.kind === 'pendant' || i.kind === 'pendantD') scene.add(panel(x, y - .02, z, .24, .24, 2.6))
      else if (i.kind === 'floorlamp') { const q = y + h - .27; scene.add(panel(x, q - .01, z, .3, .3, .8), panel(x, q + .27, z, .24, .24, 1.1, true)) }
      else if (i.kind === 'floorlampT') { const a = i.rot * Math.PI / 180, W = i.w / 35, D = i.d / 25, T = i.h / 167; for (const [u, v, q] of [[.14, .06, 1.52], [-.14, .05, 1.19]]) scene.add(panel(x + Math.cos(a) * u * W - Math.sin(a) * v * D, y + q * T, z + Math.sin(a) * u * W + Math.cos(a) * v * D, .1, .1, .8)) }
      else if (i.kind === 'tablelamp' || i.kind === 'tablelampC') scene.add(panel(x, y + h * .5, z, .2, .2, .45), panel(x, y + h, z, .16, .16, .5, true)) }
    // Hidden strips shine up from behind the edge of a lowered ceiling.
    const H = this.doc.levels[this.level].height; for (const f of this.graph.faces) { const s = (all || Math.hypot(f.label.x / 100 - c.x, f.label.y / 100 - c.z) < 9) && lowered(this.graph, f, H); if (s) for (const e of s.lights) { const w = dist(e.a, e.b) / 100 - .04; if (w < .2) continue; const l = new THREE.RectAreaLight('#ffdcae', 1.5 * w / (w * .04), w, .04), u = new THREE.Vector3(e.b.x - e.a.x, 0, e.b.y - e.a.y).normalize(), d = new THREE.Vector3(0, -1, 0); l.position.set((e.a.x + e.b.x) / 200 + e.n.x * .04, this.y0 + (H - s.drop) / 100 + .035, (e.a.y + e.b.y) / 200 + e.n.y * .04); l.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, d.clone().cross(u), d)); scene.add(l) } }
  }
  /** Stands where a photographer would: a clear corner, camera at chest height and dead level, with the most furniture and a window in view. */
  shoot(id: string, angle = 0) {
    const f = this.graph.faces.find(f => f.room?.id === id); if (!f) return; this.camera.updateProjectionMatrix(); const half = HALF, picks = this.picks(f)
    const best = picks[angle % Math.max(1, picks.length)] ?? { x: f.label.x, y: f.label.y, yaw: 0 }
    this.path = []; this.pos.set(best.x / 100, this.y0 + 1.2, best.y / 100); this.yaw = best.yaw; this.pitch = 0; this.camera.aspect = 1.5; this.camera.fov = 2 * Math.atan(Math.tan(half) / 1.5) * 180 / Math.PI; this.camera.updateProjectionMatrix(); this.step(0); this.wake(4); return picks.length
  }
  /** The best places to stand in a room, worked out once until the home changes. */
  /** Where a walk into this room begins. */
  private begins(f: Graph['faces'][number]) { const p = this.picks(f), s = STAND.get(p); return [...s ? [s] : [], ...p].find(p => !this.blocked(p.x / 100, p.y / 100)) }
  private picks(f: Graph['faces'][number]) { const L = this.doc.levels[this.level], known = SPOTS.get(L) ?? SPOTS.set(L, new Map()).get(L)!, id = f.room?.id ?? ''; let p = known.get(id); if (!p) { const g = this.spots(f, HALF); let n = g.next(); while (!n.done) n = g.next(); p = n.value; if (id) known.set(id, p) } return p }
  /** Finds them a little at a time, before anybody asks. */
  private async scout(f: Graph['faces'][number], gone: () => boolean) { const L = this.doc.levels[this.level], id = f.room?.id ?? '', known = SPOTS.get(L) ?? SPOTS.set(L, new Map()).get(L)!; if (!id || known.has(id)) return; const g = this.spots(f, HALF); let t = performance.now(); for (;;) { const n = g.next(); if (n.done) { known.set(id, n.value); return } if (performance.now() - t > 7) { do await new Promise(q => setTimeout(q, 4)); while (!gone() && this.dirty > 0); if (gone()) return; t = performance.now() } } }
  private *spots(f: Graph['faces'][number], half: number): Generator<undefined, Spot[]> {
    const L = this.doc.levels[this.level], things = this.solid(), W = this.solids, xs = f.poly.map(p => p.x), ys = f.poly.map(p => p.y), wide = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
    const clear = (a: Pt, b: Pt, upto = .92) => { const n = Math.max(2, Math.ceil(dist(a, b) / 12)); for (let i = 1; i < n * upto; i++) { const p = { x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }; if (W.some(e => near(p, e, 5))) return false } return true }
    const its = L.items.filter(i => inside(i, f.poly) && !DEF[i.kind].flat && i.elev < 230 && i.kind !== 'curtain').map(i => ({ p: { x: i.x, y: i.y }, r: Math.max(i.w, i.d) / 2, tall: i.elev < 100 && i.elev + i.h > 95, v: /sofa|bed|table$|tableR|coffee|tvunit|my_|base|hob|vanity/.test(i.kind) ? 3 : i.elev || i.w * i.d < 1500 ? .5 : 1.4 }))
    const wins = L.openings.filter(o => o.kind === 'window' || o.kind === 'sliding').flatMap(o => { const w = L.walls.find(w => w.id === o.wall)!, n = dist(w.a, w.b) || 1, p = { x: w.a.x + (w.b.x - w.a.x) * o.at / n, y: w.a.y + (w.b.y - w.a.y) * o.at / n }; return this.graph.edges.some(e => e.wall === w && f.poly.some((q, i) => project(p, q, f.poly[(i + 1) % f.poly.length]).d < w.t / 2 + 4)) ? [p] : [] })
    // Tall pieces, such as a box-up, block a picture the way a wall does.
    const high = L.items.filter(i => i.elev < 100 && i.elev + i.h > 95 && !DEF[i.kind].flat).map(i => ({ i, c: Math.cos(i.rot * Math.PI / 180), s: Math.sin(i.rot * Math.PI / 180) })), tall = (p: Pt) => high.some(({ i, c, s }) => Math.abs((p.x - i.x) * c + (p.y - i.y) * s) < i.w / 2 && Math.abs(-(p.x - i.x) * s + (p.y - i.y) * c) < i.d / 2)
    // So does a door standing open.
    const leaves = L.openings.filter(o => o.kind === 'door' && !o.shut && !o.closed).flatMap(o => { const w = L.walls.find(w => w.id === o.wall); if (!w) return []; const n = dist(w.a, w.b) || 1, ux = (w.b.x - w.a.x) / n, uy = (w.b.y - w.a.y) / n, hs = o.hinge ? 1 : -1, fs = o.flip ? -1 : 1, l = o.w - 7.6, q = o.at + hs * (o.w / 2 - 3.7), a = { x: w.a.x + ux * q - uy * fs * w.t / 2, y: w.a.y + uy * q + ux * fs * w.t / 2 }; return [{ a, b: { x: a.x + (-ux * hs * .21 - uy * fs * .98) * l, y: a.y + (-uy * hs * .21 + ux * fs * .98) * l } }] })
    const ajar = (p: Pt, near: typeof leaves) => near.some(l => project(p, l.a, l.b).d < 8)
    const all: { s: number; w: number; x: number; y: number; yaw: number }[] = [], step = wide > 350 ? 25 : 15
    for (let x = Math.min(...xs) + 20; x < Math.max(...xs); x += step) for (let y = Math.min(...ys) + 20; y < Math.max(...ys); y += step) {
      const p = { x, y }; if (!inside(p, f.poly) || W.some(e => project(p, e.a, e.b).d < e.wall.t / 2 + 22) || things(p, 10)) continue
      const by2 = leaves.map(l => ({ l, d: project(p, l.a, l.b).d })); if (by2.some(o => o.d < 40)) continue; const L2 = by2.filter(o => o.d < 170).map(o => o.l)
      const by = W.map(e => ({ e, d: project(p, e.a, e.b).d })), W7 = by.filter(o => o.d < 712).map(o => o.e), W3 = by.filter(o => o.d < 262 + o.e.wall.t / 2).map(o => o.e), W2 = by.filter(o => o.d < 150 + o.e.wall.t / 2).map(o => o.e)
      const see = its.map(i => ({ i, d: dist(p, i.p), a: Math.atan2(-(i.p.x - x), -(i.p.y - y)) })).map(o => ({ ...o, ok: clear(p, o.i.p, .8) })), sw = wins.map(q => ({ d: dist(p, q), a: Math.atan2(-(q.x - x), -(q.y - y)), ok: clear(p, q, .85) }))
      // How far it is to something that blocks the view, all the way round. Walking sees much wider than a photo, so its edges count too.
      const free = Array.from({ length: 32 }, (_, k) => { const e = { x: -Math.sin(k * Math.PI / 16), y: -Math.cos(k * Math.PI / 16) }; let t = 0; while (t < 260) { const q = { x: x + e.x * t, y: y + e.y * t }; if (tall(q) || leaves.length && ajar(q, leaves) || W3.some(g => near(q, g, g.wall.t / 2 + 2))) break; t += 20 } return Math.min(1, t / 260) })
      for (let k = 0; k < 32; k++) {
        const yaw = k * Math.PI / 16, off = (a: number) => Math.abs(Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw))); let s = 0
        for (const o of see) { const a = off(o.a); if (!o.ok || a > half * 1.05) continue; if (o.d < o.i.r + 60) { s -= o.i.tall ? 9 : 2.5; continue } s += o.i.v * (a < half * .7 ? 1 : .55) * Math.min(1, o.d / 200) }
        for (const w of sw) if (w.ok && off(w.a) < half * .8 && w.d > 150) s += 2.2
        let r = 0; const c = { x: -Math.sin(yaw), y: -Math.cos(yaw) }; while (r < 700 && !W7.some(e => near({ x: x + c.x * r, y: y + c.y * r }, e, 8))) r += 25; s += Math.min(r, 600) / 130
        // A wall close to the lens fills the picture with nothing.
        for (let q = -3; q <= 3; q++) { const a = yaw + q * half * .3, e = { x: -Math.sin(a), y: -Math.cos(a) }; let t = 0; while (t < 160 && !tall({ x: x + e.x * t, y: y + e.y * t }) && !(L2.length && ajar({ x: x + e.x * t, y: y + e.y * t }, L2)) && !W2.some(g => near({ x: x + e.x * t, y: y + e.y * t }, g, g.wall.t / 2 + 2))) t += 20; if (t < 160) s -= (160 - t) / 28 }
        // So does a long bare wall with nothing standing against it.
        for (let q = -4; q <= 4; q++) { const a = yaw + q * half * .24, e = { x: -Math.sin(a), y: -Math.cos(a) }; if (see.some(o => o.ok && o.d > o.i.r && Math.abs(Math.atan2(Math.sin(o.a - a), Math.cos(o.a - a))) < Math.atan2(o.i.r, o.d) + .05) || sw.some(o => o.ok && Math.abs(Math.atan2(Math.sin(o.a - a), Math.cos(o.a - a))) < .3)) continue; let t = 0; while (t < 280 && !W3.some(g => near({ x: x + e.x * t, y: y + e.y * t }, g, g.wall.t / 2 + 6))) t += 35; if (t < 280) s -= 1 }
        let shut = 0; for (let q = -5; q <= 5; q++) shut += (1 - free[(k + q + 32) % 32]) * (Math.abs(q) === 5 ? .6 : 1); all.push({ s, w: s - shut * WIDE, x, y, yaw })
      }
      yield
    }
    // The best view, then ones that look properly different.
    let stand: Spot | undefined, top = -1e9; for (const c of all) if (c.w > top) { top = c.w; stand = c }
        all.sort((a, b) => b.s - a.s); const picks: Spot[] = []; for (const c of all) { if (picks.length > 3 || picks.length && c.s < all[0].s - 14) break; if (picks.every(q => dist(q, c) > 160 || Math.abs(Math.atan2(Math.sin(q.yaw - c.yaw), Math.cos(q.yaw - c.yaw))) > .75)) picks.push(c) }
    if (stand) STAND.set(picks, stand); return picks
  }
  /** Stands at the most open spot of a room, at eye height, for a view all the way round. */
  openSpot(id: string, away?: Pt): { x: number; y: number; yaw: number } | undefined {
    const f = this.graph.faces.find(f => f.room?.id === id); if (!f) return; const L = this.doc.levels[this.level]; this.solid(); const W = this.solids, xs = f.poly.map(p => p.x), ys = f.poly.map(p => p.y), its = L.items.filter(i => !DEF[i.kind].flat && i.elev < 150 && i.elev + i.h > 60 && inside(i, f.poly)); let best = { s: -1e9, x: f.label.x, y: f.label.y }
    for (let x = Math.min(...xs) + 20; x < Math.max(...xs); x += 15) for (let y = Math.min(...ys) + 20; y < Math.max(...ys); y += 15) {
      const p = { x, y }; if (!inside(p, f.poly) || away && dist(p, away) < 300) continue; let s = Math.min(160, ...W.map(e => project(p, e.a, e.b).d - e.wall.t / 2))
      for (const i of its) { const r = i.rot * Math.PI / 180, dx = x - i.x, dy = y - i.y, u = Math.abs(dx * Math.cos(r) + dy * Math.sin(r)) - i.w / 2, v = Math.abs(-dx * Math.sin(r) + dy * Math.cos(r)) - i.d / 2; s = Math.min(s, Math.max(u, v) + (i.elev + i.h > 130 ? 0 : 25)) }
      s -= dist(p, f.label) * .08; if (s > best.s) best = { s, x, y }
    }
    if (away && best.s < 30) return; const m = its.filter(i => /sofa|bed|table|vanity|base/.test(i.kind) || i.kind.startsWith('my_'))[0] ?? f.label; return { x: best.x, y: best.y, yaw: Math.atan2(-(m.x - best.x), -(m.y - best.y)) }
  }
  /** Stands in a clear corner of a room, looking across it and up at the ceiling. */
  lookUp(id: string) {
    const f = this.graph.faces.find(f => f.room?.id === id); if (!f) return; const M = mainArea(clearSides(this.graph, f).poly) ?? f.poly, things = this.solid(), mid = (q: Pt[]) => ({ x: q.reduce((s, p) => s + p.x, 0) / q.length, y: q.reduce((s, p) => s + p.y, 0) / q.length }), c = mid(M)
    // A light along one wall, or a box for a pipe, is what there is to see, so it is looked at from across the room.
    const z = lowered(this.graph, f, this.doc!.levels[this.level].height), kind = f.room!.ceiling?.kind, t = z && kind === 'side' && z.lights[0] ? mid([z.lights[0].a, z.lights[0].b]) : z && kind === 'box' && z.areas[0] ? mid(z.areas[0].out) : c; let best = f.label, s = -1
    // Nothing may stand between, and there has to be air to both sides of the way one looks.
    const clear = (p: Pt) => { const l = dist(p, t) || 1, n = { x: -(t.y - p.y) / l, y: (t.x - p.x) / l }; let ok = 0; for (const w of [-70, 0, 70]) { let free = true; for (let r = 20; r < l - 45 && free; r += 20) { const q = { x: p.x + (t.x - p.x) * r / l + n.x * w * Math.min(1, r / 90), y: p.y + (t.y - p.y) * r / l + n.y * w * Math.min(1, r / 90) }; free = inside(q, f.poly) && !this.solids.some(e => project(q, e.a, e.b).d < e.wall.t / 2 + 4) && !this.doc!.levels[this.level].items.some(i => i.h > 170 && Math.hypot(i.x - q.x, i.y - q.y) < Math.min(i.w, i.d) / 2 + 12) } if (free) ok++ } return ok }
    for (const q of M) for (const k of [.2, .3, .42, .55, .7]) { const p = { x: q.x + (c.x - q.x) * k, y: q.y + (c.y - q.y) * k }, d = Math.min(dist(p, t), 380) * (.25 + clear(p) * .25); if (d <= s || !inside(p, f.poly) || things(p, 12) || this.solids.some(e => project(p, e.a, e.b).d < e.wall.t / 2 + 25)) continue; s = d; best = p }
    this.jump(best, s < 20 ? undefined : Math.atan2(-(t.x - best.x), -(t.y - best.y))); this.pitch = .42; this.wake(4)
  }
  centre(id: string) { const s = this.openSpot(id); if (s) this.stand(s.x, s.y, s.yaw) }
  stand(x: number, y: number, yaw: number) { this.path = []; this.pos.set(x / 100, this.y0 + 1.5, y / 100); this.pitch = 0; this.yaw = yaw; this.camera.aspect = 1.5; this.camera.fov = 75; this.camera.updateProjectionMatrix(); this.step(0); this.camera.position.set(x / 100, this.y0 + 1.5, y / 100); this.camera.updateMatrixWorld(); this.wake(4) }
  /** Looks into an opened-up room from the corner that shows most of it. The room must already be the only one shown. */
  corner(angle = 0) {
    this.cutHold = false; const f = this.only; if (!f) return; const xs = f.poly.map(p => p.x / 100), zs = f.poly.map(p => p.y / 100), T = new THREE.Vector3((Math.min(...xs) + Math.max(...xs)) / 2, this.y0 + .9, (Math.min(...zs) + Math.max(...zs)) / 2), size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)), d = size * 2.6 + 2, went = this.cutaway; this.cutaway = true; this.whole = true
    const go = (k: number) => {
      const a = Math.PI / 4 + k * Math.PI / 2; this.camera.position.set(T.x + Math.sin(a) * d * .8, T.y + d * .6, T.z + Math.cos(a) * d * .8); this.orbit.target.copy(T); this.camera.lookAt(T); this.camera.updateMatrixWorld(); for (const e of this.items.values()) e.g.visible = this.has(e); this.stale = true; this.cut(); let s = 0
      for (const e of this.items.values()) if (e.g.visible) {
        const i = e.it, r = i.rot * Math.PI / 180, fx = -Math.sin(r), fz = Math.cos(r), b = { x: i.x - fx * i.d / 2, y: i.y - fz * i.d / 2 }, face = fx * Math.sin(a) + fz * Math.cos(a)
        // Tall pieces that stood against a wall now taken away would show only their backs.
        if (i.h > 150 && i.elev < 50 && face < 0 && this.walls.some(w => !w.g.visible && w.level === e.level && project(b, w.a, w.b).d < 60)) { e.g.visible = false; s -= 1.5; continue }
        s += (face > 0 ? 1 : -.4) * Math.min(2.5, i.w * Math.max(i.h, 40) / 9000) * (DEF[i.kind].flat || i.kind === 'curtain' ? .3 : /^bed/.test(i.kind) ? 2.2 : /^sofa/.test(i.kind) ? 1.6 : 1)
      }
      // Walls that were given a design are worth showing.
      for (const w of this.doc.levels[this.level].faces ?? []) if (w.room === f.room!.id && w.n.x * Math.sin(a) + w.n.y * Math.cos(a) > 0) s += 1.2 * Math.min(1.5, w.parts.reduce((q, p) => q + (p.look ? (p.x1 - p.x0) * (p.y1 - p.y0) : 0), 0))
      return s
    }
    const order = [0, 1, 2, 3].map(k => ({ k, s: go(k) })).sort((a, b) => b.s - a.s); go(order[angle % 4].k); this.cutaway = went; this.whole = false; this.cutHold = true; this.wake(4); return 4
  }
  cutHold = false
  /** Where the camera is, so a photo session can put everything back. */
  pose() { const c = this.camera, a = { p: c.position.clone(), t: this.orbit.target.clone(), pos: this.pos.clone(), yaw: this.yaw, pitch: this.pitch, fov: c.fov, mode: this.mode }; return () => { if (this.mode !== a.mode) return; this.pos.copy(a.pos); this.yaw = a.yaw; this.pitch = a.pitch; c.fov = a.fov; this.orbit.target.copy(a.t); c.position.copy(a.p); c.updateProjectionMatrix(); this.wake(4) } }
  /** A quick picture in the shape the photo will have. */
  preview(aspect: number) {
    const r = this.renderer, w = 960, h = Math.round(w / aspect); if (this.mode === 'walk') this.step(0); this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); r.setPixelRatio(1); r.setSize(w, h, false); this.composer.setPixelRatio(1); this.composer.setSize(w, h)
    this.relit = true; this.relight(); this.gain = this.goal; this.expose(); r.shadowMap.needsUpdate = true; this.outline.visible = false; this.composer.render(); const u = r.domElement.toDataURL('image/jpeg', .9); this.outline.visible = true; this.resize(); return u
  }
  /**
   * Furniture that can make no difference to a photo taken from here: it stands in another room, and nothing in that room is in view.
   * Every piece is drawn in a colour of its own, and the colours that turn up are the pieces in view. Following light round the rest would only take time.
   */
  unseen() {
    const L = this.doc.levels[this.level], c = this.camera.position, here = faceAt(this.graph, { x: c.x * 100, y: c.z * 100 }), all = [...this.items.values()].filter(e => e.g.visible); if (!here || all.length > 60000) return []
    // Rooms that run into each other without a wall count as one.
    const keep = new Set([here]), joins = L.walls.filter(w => w.open).map(w => { const n = dist(w.a, w.b) || 1, x = (w.a.x + w.b.x) / 2, y = (w.a.y + w.b.y) / 2, u = -(w.b.y - w.a.y) / n * 12, v = (w.b.x - w.a.x) / n * 12; return [faceAt(this.graph, { x: x + u, y: y + v }), faceAt(this.graph, { x: x - u, y: y - v })] as const })
    const spread = () => { for (let n = 0; n < joins.length; n++) for (const [p, q] of joins) if (p && q && (keep.has(p) || keep.has(q))) { keep.add(p); keep.add(q) } }
    const w = 1200, h = Math.round(w / this.camera.aspect), rt = new THREE.WebGLRenderTarget(w, h), r = this.renderer, px = new Uint8Array(w * h * 4), wall = new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide }), own = new Map(all.map((e, i) => [e.g as THREE.Object3D, new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB((i + 1 & 255) / 255, (i + 1 >> 8) / 255, 0, THREE.LinearSRGBColorSpace), side: THREE.DoubleSide })]))
    const back: [THREE.Mesh, THREE.Mesh['material']][] = [], hid: THREE.Object3D[] = [], glass: THREE.Object3D[] = [], hide = (o: THREE.Object3D) => { o.visible = false; hid.push(o) }, seen = new Set<number>()
    const paint = (o: THREE.Object3D, m: THREE.Material) => {
      if (!o.visible) return; m = own.get(o) ?? m; const k = o as THREE.Mesh
      if (k.isMesh) { const clear = (Array.isArray(k.material) ? k.material : [k.material]).some(q => q.transparent || q.alphaTest > 0); back.push([k, k.material]); k.material = m; if (clear) { hide(k); if (m !== wall) glass.push(k); return } } else if ((o as THREE.Line).isLine || (o as THREE.Sprite).isSprite) return hide(o)
      for (const q of o.children) paint(q, m)
    }
    const bg = this.scene.background, env = this.scene.environment, sh = r.shadowMap.enabled, old = r.getClearColor(new THREE.Color()), al = r.getClearAlpha()
    const look = () => { r.setRenderTarget(rt); r.clear(); r.render(this.scene, this.camera); r.readRenderTargetPixels(rt, 0, 0, w, h, px); for (let i = 0; i < px.length; i += 4) if (px[i] || px[i + 1]) seen.add(px[i] + px[i + 1] * 256 - 1) }
    try {
      this.scene.background = null; this.scene.environment = null; r.shadowMap.enabled = false; r.setClearColor(0, 0); paint(this.scene, wall)
      look(); if (glass.length) { for (const g of glass) g.visible = true; look() } // what stands behind glass, then the glass itself
    } finally { for (const [m, q] of back) m.material = q; for (const q of hid) q.visible = true; this.scene.background = bg; this.scene.environment = env; r.shadowMap.enabled = sh; r.setRenderTarget(null); r.setClearColor(old, al); rt.dispose(); wall.dispose(); own.forEach(m => m.dispose()) }
    spread(); const room = (e: { it: Item }) => faceAt(this.graph, e.it); for (const i of seen) { const f = all[i] && room(all[i]); if (f) keep.add(f) } spread()
    return all.filter((e, i) => { const f = room(e); return !seen.has(i) && e.level === this.level && f && !keep.has(f) })
  }
  /** Ray-traced still: simulates bounced light, refining until `samples`. */
  async photo(width: number, samples: number, onProgress: (n: number, url?: string) => void, stop: () => boolean, lamps = true, aspect?: number, warm = .3) {
    const [{ WebGLPathTracer }, { sorter }] = await Promise.all([import('three-gpu-pathtracer'), import('./sort')]); if (PHONE) this.dim()
    if (this.mode === 'walk') this.step(0); if (aspect) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix() } this.camera.updateMatrixWorld()
    const open = this.gain; this.gain = 1; this.unveil(); this.quick()
    const r = this.renderer, pr = r.getPixelRatio(), exp = r.toneMappingExposure, walk = this.mode === 'walk', breath = () => new Promise<void>(q => setTimeout(q, 30)); this.busy = true; await breath(); const skip = walk ? this.unseen() : []; for (const e of skip) e.g.visible = false; let scene: THREE.Scene; try { scene = this.flatten() } finally { for (const e of skip) e.g.visible = true } const pt = new WebGLPathTracer(r); quickShade(pt)
    let dn: Denoiser | null = null, fine: Fine | null = null; await breath(); const lit = walk && this.portals(scene); if (walk && lamps) { for (const l of [...scene.children]) if ((l as THREE.PointLight).isPointLight) scene.remove(l); this.fittings(scene); glow.emissiveIntensity = 3.2 }
    // Rooms are lit by real bounces here, so expose for the window light instead of the flat fill.
    if (walk) { scene.environmentIntensity = lit ? 0 : scene.environmentIntensity * 2.2; r.toneMappingExposure = exp * lerp(2.6, 1.4, this.night()); scene.backgroundIntensity *= lerp(3.6, 1, this.night()); slats.forEach(m => { m.emissiveIntensity = lit ? .55 * (1 - this.night()) : 0 }) }
    // Renders larger than asked and shrinks, for clean edges; exposes itself like a camera set to the room, not the window.
    const out = document.createElement('canvas'), ox = out.getContext('2d')!
    // The graphics chip also draws the screen. Work goes to it in small pieces, and never more than three at a time, so everything else stays smooth.
    const gl = r.getContext() as WebGL2RenderingContext, sent: { f: WebGLSync; t: number }[] = [], tick = () => new Promise<void>(q => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); q() }; c.port2.postMessage(0) }), nap = (ms: number) => new Promise<void>(q => setTimeout(q, ms))
    let ended = performance.now(), cost = 0
    const send = () => { const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); if (f) sent.push({ f, t: performance.now() }) }
    const settle = async (left: number) => { while (sent.length > left) { const s = sent[0], v = gl.clientWaitSync(s.f, 0, 0); if (v === gl.TIMEOUT_EXPIRED && performance.now() - s.t < 20000) { await nap(2); continue } gl.deleteSync(s.f); sent.shift(); const now = performance.now(); cost = now - Math.max(ended, s.t); ended = now } }
    const rest = async () => { send(); await settle(0); await tick() }
    const jpeg = () => new Promise<string>((ok, no) => out.toBlob(b => { if (!b) return no(new Error('memory')); const f = new FileReader(); f.onload = () => ok(f.result as string); f.onerror = () => no(f.error); f.readAsDataURL(b) }, 'image/jpeg', .95)), whole = new THREE.Vector3(1, 1, 1)
    const show = async (n: number, last = false) => {
      await dn!.clean(pt.target.texture, n, rest); const ev = walk ? clamp(lerp(.34, .27, this.night()) / Math.max(.002, (r.toneMappingExposure = 1, await dn!.meter())), .3, 60) : r.toneMappingExposure
      await fine!.draw(dn!, { ev, bal: whole, n: last ? 10 : 3, film: walk, warm: walk ? warm : -1 }, rest, () => this.disposed); await rest(); fine!.onto(); ox.drawImage(r.domElement, 0, 0); if (walk) develop(ox, out.width, out.height); await nap(0); return jpeg()
    }
    try {
      // Light is followed on a smaller picture and the shapes are drawn sharp at full size, several times faster than following every point.
      const w = width, h = Math.round(width / this.camera.aspect), few = Math.min(1, Math.sqrt((w > 2000 ? 2.2e6 : w > 1400 ? 1.1e6 : 6e5) / (w * h))); out.width = w; out.height = h; if (walk) r.toneMapping = TONE; r.setPixelRatio(1); r.setSize(w, h, false); pt.renderScale = few; await breath()
      const cam = this.camera.clone() as THREE.PerspectiveCamera; dn = new Denoiser(r, Math.floor(w * few), Math.floor(h * few), scene, cam, true); fine = new Fine(r, w, h, scene, cam); r.setRenderTarget(null); await breath()
      pt.bounces = walk ? 8 : 4; pt.filterGlossyFactor = .7; pt.tiles.set(4, 4); pt.renderToCanvas = false; pt.minSamples = 0; pt.renderDelay = 0; pt.fadeDuration = 0; pt.rasterizeScene = false; pt.dynamicLowRes = false; pt.textureSize.set(1024, 1024)
      onProgress(0); await new Promise(q => setTimeout(q, 40)); pt.setBVHWorker(sorter as never); await pt.setSceneAsync(scene, this.camera); await rest(); let shown = 0, took = 0, parts = 0
      while (pt.samples < samples && !stop() && !this.disposed) {
        pt.renderSample(); send(); await settle(2); took += cost; parts++; if (parts % 4 === 0) await tick(); const n = Math.floor(pt.samples + 1e-6)
        if (n > shown) {
          // Pieces are cut to suit this computer: about a thirtieth of a second each. Much smaller ones feel no smoother and take twice as long in all.
          const each = took / parts, k = each > 45 || each < 18 ? clamp(Math.round(pt.tiles.x * Math.sqrt(clamp(each / 30, .4, 4))), 3, 24) : pt.tiles.x; pt.tiles.set(k, k); took = parts = 0; shown = n; onProgress(n, (n === 4 || n === 12 || n === 30) && n < samples ? await show(n) : undefined)
        }
      }
      await settle(0); return await show(shown, true)
    } finally {
      for (const s of sent) gl.deleteSync(s.f)
      try { pt.dispose() } catch { /* library frees what it created */ }
      slats.forEach(m => { m.emissiveIntensity = 0 }); dn?.dispose(); fine?.dispose(); scene.traverse(o => (o as THREE.Mesh).geometry?.dispose()); r.toneMappingExposure = exp; r.toneMapping = TONE; r.setPixelRatio(pr); r.setRenderTarget(null); this.busy = false; this.gain = open; this.resize(); this.light()
    }
  }
}
/** The ray tracer turns lacquered paint black, so photos use the same colour as a plain polished surface. */
const polished = new Map<THREE.Material, THREE.Material>()
const forPhoto = (m: THREE.Material) => { const p = m as THREE.MeshPhysicalMaterial; if (!p.isMeshPhysicalMaterial || !p.clearcoat) return m; let q = polished.get(m); if (!q) polished.set(m, q = new THREE.MeshStandardMaterial({ color: p.color, map: p.map, roughness: .12, metalness: 0, side: p.side })); return q }
/** The last touches a real lens and sensor add: a little glow round bright windows and lamps, and darker corners. Grain is added by `Fine`. */
export function develop(x: CanvasRenderingContext2D, w: number, h: number) {
  const c = document.createElement('canvas'), k = 6; c.width = Math.ceil(w / k); c.height = Math.ceil(h / k); const y = c.getContext('2d')!; y.filter = 'brightness(1.0) contrast(3.2) brightness(.62)'; y.drawImage(x.canvas, 0, 0, c.width, c.height)
  const d = document.createElement('canvas'); d.width = c.width; d.height = c.height; const z = d.getContext('2d')!; z.filter = `blur(${w / k / 55}px)`; z.drawImage(c, 0, 0)
  x.save(); x.globalCompositeOperation = 'screen'; x.globalAlpha = .13; x.drawImage(d, 0, 0, w, h); x.restore()
  x.save(); x.globalCompositeOperation = 'multiply'; const g = x.createRadialGradient(w / 2, h / 2, h * .45, w / 2, h / 2, Math.hypot(w, h) * .56); g.addColorStop(0, '#fff'); g.addColorStop(1, '#d9d6d3'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.restore()
}
let skyP: Promise<THREE.Texture> | null = null
export const loadSky = () => skyP ??= new HDRLoader().loadAsync(assetUrl(skyUrl)).then(t => { t.mapping = THREE.EquirectangularReflectionMapping; return t as THREE.Texture })
/** Small product pictures for the catalogue, rendered once in the current palette. */
let thumbR: THREE.WebGLRenderer | null = null
export function thumbnail(it: Item, pal: Doc['style'], sky: THREE.Texture, w = 220, h = 180, light = DEF[it.kind]?.mine ? .78 : .9) {
  const r = thumbR ??= new THREE.WebGLRenderer({ antialias: true, alpha: true }); r.setSize(w, h); r.toneMapping = TONE; r.toneMappingExposure = light; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap
  const s = new THREE.Scene(); s.environment = sky; s.environmentIntensity = .8; const o = build(it, pal); s.add(o)
  const b = new THREE.Box3().setFromObject(o); if (b.isEmpty()) return ''
  const c = b.getCenter(new THREE.Vector3()), R = b.getSize(new THREE.Vector3()).length() / 2, cam = new THREE.PerspectiveCamera(22, w / h, .01, 100), D = (R / Math.sin(.19)) * .98
  // Studio light: one big soft lamp from the front left, a little fill, and a real shadow on the floor.
  const l = new THREE.DirectionalLight('#fffaf3', 2.1), q = l.shadow.camera, k = R * 1.7; l.position.set(c.x - R * 1.2, c.y + R * 4, c.z + R * 1.6); l.target.position.copy(c); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.radius = 6; l.shadow.normalBias = R * .012; q.left = q.bottom = -k; q.right = q.top = k; q.near = .01; q.far = R * 9; q.updateProjectionMatrix(); s.add(l, l.target)
  const hangs = DEF[it.kind]?.mount || DEF[it.kind]?.lamp === 1, floor = new THREE.Mesh(new THREE.PlaneGeometry(R * 12, R * 12), new THREE.ShadowMaterial({ opacity: .18 })); floor.rotation.x = -Math.PI / 2; floor.position.y = b.min.y - .001; floor.receiveShadow = true; if (!hangs) s.add(floor)
  cam.position.set(c.x + D * .42, c.y + D * (it.h < 5 ? .7 : .3), c.z + D * .85); cam.lookAt(c); plainly(() => r.render(s, cam)); l.dispose(); floor.geometry.dispose(); floor.material.dispose(); return r.domElement.toDataURL('image/webp', .88)
}
