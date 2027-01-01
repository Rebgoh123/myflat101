import * as THREE from 'three'
import type { Engine } from './engine'
import { Denoiser } from './denoise'
import { Fine } from './fine'
import { glow, slats } from './materials'
import { develop, TONE } from './engine'
import { clamp } from './model'
import { quickShade } from './shade'
import { PHONE, SMALL } from './tap'

const lerp = THREE.MathUtils.lerp, nap = (ms: number) => new Promise<void>(q => setTimeout(q, ms)), clones = new Map<THREE.Material, THREE.MeshStandardMaterial>()
/** Nobody is looking at the room: the tab is hidden or a window such as Take a photo is open over it. */
export const away = () => document.hidden || !!document.querySelector('dialog[open], .papers')
/**
 * A phone that runs out of memory reloads the page by itself. If that happened while real light was being worked out,
 * it stays off until the page is opened again, so the same thing cannot happen over and over.
 */
const KEY = 'pf-light', note = (on: boolean) => { if (PHONE) try { on ? sessionStorage.setItem(KEY, '1') : sessionStorage.removeItem(KEY) } catch { /* private window */ } }
const tooMuch = (() => { try { return PHONE && sessionStorage.getItem(KEY) === '1' } catch { return false } })()
addEventListener('pagehide', () => { if (!tooMuch) note(false) })
/** Points followed for light. The picture itself is drawn larger, by `Fine`. */
const LIGHT = 5.5e5
/**
 * Real light while you stand still inside. Light is followed as it bounces round the room and the result fades in over the live view.
 * It has its own drawing surface, so the live view never waits for it: on the first step it is simply hidden.
 */
export class Still {
  out = document.createElement('canvas'); r?: THREE.WebGLRenderer; pt?: any; scene?: THREE.Scene; dn?: Denoiser; fine?: Fine; made = -1; run = 0; on = false; ev = 0; slow = false; busy = false
  /** For checking speed: how long the slowest step held up the page, and one round over the picture. */
  held = 0; each = 0; rounds = 0
  constructor(public e: Engine) { this.out.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0'; this.out.dataset.still = ''; this.out.setAttribute('aria-hidden', 'true'); e.el.appendChild(this.out) }
  hide() { if (!this.on && !this.busy) return; this.run++; this.on = false; this.out.style.transition = 'opacity .12s'; this.out.style.opacity = '0' }
  log: [string, number][] = []; marks: [string, number][] = []
  private mark(n: string) { this.marks.push([n, Math.round(performance.now())]) }
  private step<T>(f: () => T, n = '') { const t = performance.now(), v = f(), d = performance.now() - t; this.held = Math.max(this.held, d); if (d > 15) this.log.push([n, Math.round(d)]); return v }
  async start() {
    const e = this.e; if (this.on || this.busy || this.slow || tooMuch || e.mode !== 'walk') return; this.busy = this.on = true; note(true); const me = ++this.run, gone = () => me !== this.run || e.disposed || away()
    try {
      const [{ WebGLPathTracer }, { sorter }] = await Promise.all([import('three-gpu-pathtracer'), import('./sort')]); if (gone()) return
      this.marks = []; this.mark('begin')
      const day = 1 - e.night(), cam = e.camera.clone() as THREE.PerspectiveCamera; cam.updateMatrixWorld()
      if (!this.r) { this.r = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); if (PHONE) this.r.capabilities.maxTextureSize = SMALL; this.r.toneMapping = TONE; this.r.domElement.addEventListener('webglcontextlost', () => { this.slow = true; this.hide() }) }
      const r = this.r, W = e.el.clientWidth, H = e.el.clientHeight, k = Math.min(2, Math.sqrt(1.5e6 / (W * H))), w = Math.round(W * k), h = Math.round(H * k); r.setPixelRatio(1); r.setSize(w, h, false)
      const fresh = this.made !== e.version
      if (fresh) {
        this.drop(); const s = this.scene = this.step(() => e.flatten(), 'flatten'); await nap(30); if (gone()) return
        for (const o of [...s.children]) { if ((o as THREE.PointLight).isPointLight) s.remove(o); const m = o as THREE.Mesh, a = m.material as THREE.MeshStandardMaterial; if (m.isMesh && (a === glow || slats.has(a))) { let c = clones.get(a); if (!c) clones.set(a, c = a.clone()); c.emissiveIntensity = a === glow ? 3.2 : .55 * day; m.material = c } }
      }
      this.mark('copied'); const s = this.scene!; for (const o of [...s.children]) if ((o as THREE.RectAreaLight).isRectAreaLight) s.remove(o)
      const lit = this.step(() => { const l = e.portals(s); e.fittings(s); return l }, 'lights'); s.environmentIntensity = lit ? 0 : lerp(2.75, .15, 1 - day); s.backgroundIntensity = lerp(1.1, .025, 1 - day) * lerp(1, 3.6, day)
      if (!this.pt) quickShade(this.pt = new WebGLPathTracer(r)); const pt = this.pt; pt.bounces = 6; pt.filterGlossyFactor = .7; pt.renderToCanvas = false; pt.minSamples = 0; pt.renderDelay = 0; pt.fadeDuration = 0; pt.rasterizeScene = false; pt.dynamicLowRes = false; pt.textureSize.setScalar(PHONE ? 512 : 1024); pt.tiles.set(3, 3); pt.renderScale = Math.min(1, Math.sqrt(LIGHT / (w * h)))
      // Surface pictures go to the graphics chip one at a time, with a breath in between, while the shapes are sorted in the background.
      const load = async () => { const T = new Set<THREE.Texture>(); s.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m) for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.emissiveMap]) if (t?.image) T.add(t) }); for (const t of T) { if (gone()) return; this.step(() => r.initTexture(t), 'picture'); await nap(8) } }
      // Handing the home to the graphics chip takes a moment in one go. If a window has opened over the room meanwhile, that waits until it closes.
      const calm = { generate: async (...a: Parameters<typeof sorter.generate>) => { const b = await sorter.generate(...a); while (away() && !e.disposed) await nap(200); return b } }
      if (fresh) { pt.setBVHWorker(calm); const t = performance.now(); await Promise.all([pt.setSceneAsync(s, cam), load()]); this.log.push(['setScene (waits)', Math.round(performance.now() - t)]); this.made = e.version; if (gone()) return } else this.step(() => { pt.setCamera(cam); pt.updateLights(); pt.updateEnvironment(); pt.reset() }, 'reset')
      this.mark('sorted'); this.dn?.dispose(); this.fine?.dispose(); const dn = this.dn = this.step(() => new Denoiser(r, Math.floor(pt.renderScale * w), Math.floor(pt.renderScale * h), s, cam, true), 'denoiser'), fine = this.fine = new Fine(r, w, h, s, cam); r.setRenderTarget(null)
      // Small pieces, one waiting at most, so the first step away is never held up.
      const gl = r.getContext() as WebGL2RenderingContext, rest = async () => { const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!; gl.flush(); const t = performance.now(); while (gl.clientWaitSync(f, 0, 0) === gl.TIMEOUT_EXPIRED && performance.now() - t < 8000) await nap(1); gl.deleteSync(f) }
      const goal = 60, show = async (n: number) => {
        await dn.clean(pt.target.texture, n, rest); if (gone()) return; r.toneMappingExposure = 1; const seen = await dn.meter(); if (gone()) return; if (!(seen > 1e-5)) throw new Error('empty picture'); const ev = clamp(lerp(.27, .34, day) / Math.max(.002, seen), .3, 60); this.ev = ev; const bal = await Fine.balance(dn); if (gone() || !await fine.draw(dn, { ev, bal, n: n < 16 ? 4 : n < goal ? 6 : 12, film: true, warm: .3 }, rest, gone)) return
        await rest(); if (gone()) return
        this.mark('drawn ' + n); this.step(() => { this.out.width = w; this.out.height = h; const x = this.out.getContext('2d')!; x.drawImage(r.domElement, 0, 0); develop(x, w, h) }, 'show'); if (this.out.style.opacity !== '1') { this.out.style.transition = 'opacity .7s'; this.out.style.opacity = '1' }
      }
      const wait: WebGLSync[] = [], send = async (left: number) => { wait.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!); gl.flush(); while (wait.length > left) { const f = wait[0], t = performance.now(); while (gl.clientWaitSync(f, 0, 0) === gl.TIMEOUT_EXPIRED && performance.now() - t < 8000) await nap(0); gl.deleteSync(f); wait.shift() } }
      await rest(); this.mark('ready'); const at = new Set([6, 16, 34, goal]); let seen = 0, t0 = performance.now(), t1 = t0
      while (seen < goal && !gone()) {
        this.step(() => pt.renderSample(), 'sample'); await send(1); const n = Math.floor(pt.samples + 1e-6), now = performance.now(), ms = now - t1; t1 = now
        if (n > seen) { if (n < 9) this.mark('round ' + n); seen = this.rounds = n; this.each = (now - t0) / n; const c = clamp(Math.round(pt.tiles.x * Math.sqrt(clamp(ms / 26, .4, 4))), 2, 24); if (c !== pt.tiles.x) pt.tiles.set(c, c)
          // A computer that needs over two seconds a round would only get hot.
          if (n === 2 && this.each > 2000) { this.slow = true; this.hide(); return }
          if (at.has(n)) { await send(0); await show(n); t1 = performance.now() } }
      }
    } catch (x) { console.warn('Real light is not available here', x); this.slow = true; this.out.style.opacity = '0' } finally { this.busy = false; note(false); if (away()) this.hide(); if (me !== this.run) this.e.wake(1) }
  }
  private drop() { this.scene?.traverse(o => (o as THREE.Mesh).geometry?.dispose()); this.scene = undefined; this.made = -1 }
  dispose() { this.run++; this.drop(); try { this.pt?.dispose() } catch { /* frees itself */ } this.fine?.dispose(); this.dn?.dispose(); this.r?.dispose(); this.r?.forceContextLoss(); this.r = this.pt = this.dn = this.fine = undefined; this.out.remove() }
}
