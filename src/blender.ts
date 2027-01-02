import skyUrl from './assets/sky.hdr?url'
import { assetUrl } from './files'
import { ask } from './pieces'
import type { Engine } from './engine'
import { sceneFor, type Kept } from './scene'
export type Kind = 'photo' | '360' | 'cut' | 'tour'
export type Told = { label: string; progress: number; left: number }
const nap = (ms: number) => new Promise(r => setTimeout(r, ms))
/** Has Blender, on this computer, take the picture. Gives back a JPEG, or nothing when stopped. */
export async function studio(e: Engine, kind: Kind, o: { width: number; samples: number; day: number; lampsOn: boolean; mood?: string; plan?: { url: string; at: number[] }; /** Holds the packed home between pictures of the same tour. */ kept?: { now?: Kept } }, tell: (t: Told) => void, stop: () => boolean): Promise<Blob | undefined> {
  tell({ label: 'Packing up your room', progress: .01, left: 0 }); await nap(30)
  const { glb, info } = await sceneFor(e, o.kept), files: Record<string, Blob> = { 'flat.glb': new Blob([glb]), 'sky.hdr': await (await fetch(assetUrl(skyUrl))).blob() }; if (kind === 'cut' && o.plan) files['plan.jpg'] = await (await fetch(o.plan.url)).blob(); if (stop()) return
  const head = new TextEncoder().encode(JSON.stringify({ width: o.width, samples: o.samples, files: Object.fromEntries(Object.entries(files).map(([k, b]) => [k, b.size])), info: { ...info, kind, day: o.day, lampsOn: o.lampsOn, mood: o.mood, plan: o.plan?.at } })), n = new DataView(new ArrayBuffer(4)); n.setUint32(0, head.length, true)
  const r = await ask('/render', { method: 'POST', body: new Blob([n.buffer, head, ...Object.values(files)]) }), j = await r.json(); if (!r.ok) throw new Error(j.error === 'busy' ? 'busy' : 'start')
  for (let lost = 0; ;) {
    await nap(600); if (stop()) { ask('/job/' + j.id, { method: 'DELETE' }).catch(() => {}); return }
    let s; try { const q = await ask('/job/' + j.id); if (q.status === 404) throw new Error('gone'); s = await q.json(); lost = 0 } catch { if (++lost > 5) throw new Error('gone'); continue }
    if (s.state === 'done') return await (await ask(`/job/${j.id}/picture`)).blob(); if (s.state === 'stopped') return; if (s.state === 'failed') throw new Error(s.error === 'memory' ? 'memory' : 'failed'); tell(s)
  }
}
/** Sides are drawn as if on a curved wall, so a wide view shows a whole room without stretching what is at its edges. Upright lines stay straight. */
export const FRAG = `precision highp float;varying vec2 p;uniform sampler2D t;uniform vec2 a;uniform vec2 v;void main(){float n=2.*atan(p.x*v.x*.5);vec3 d=normalize(vec3(sin(n),p.y*v.y*(1.+cos(n))*.5,-cos(n)));float c=cos(a.y),s=sin(a.y);d=vec3(d.x,c*d.y-s*d.z,s*d.y+c*d.z);c=cos(a.x);s=sin(a.x);d=vec3(c*d.x+s*d.z,d.y,-s*d.x+c*d.z);gl_FragColor=texture2D(t,vec2(atan(d.x,-d.z)/6.2831853+.5,.5-asin(clamp(d.y,-1.,1.))/3.1415927));}`
/** Lets someone look around a 360 picture by dragging. Plain code, so the same function also works in a saved page. */
export function lookAround(canvas: HTMLCanvasElement, img: HTMLImageElement | ImageBitmap, FRAG: string, o?: { x: number; /** How wide it looks. If not told, wider on an upright phone. */ f?: number; /** Turns slowly until touched. */ spin?: boolean; draw: (x: number, y: number, f: number, w: number, h: number) => void }) {
  const g = canvas.getContext('webgl', { preserveDrawingBuffer: true })!, sh = (t: number, s: string) => { const q = g.createShader(t)!; g.shaderSource(q, s); g.compileShader(q); return q }, P = g.createProgram()!; g.attachShader(P, sh(g.VERTEX_SHADER, 'attribute vec2 q;varying vec2 p;void main(){p=q;gl_Position=vec4(q,0.,1.);}')); g.attachShader(P, sh(g.FRAGMENT_SHADER, FRAG)); g.linkProgram(P); g.useProgram(P)
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); const l = g.getAttribLocation(P, 'q'); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 2, g.FLOAT, false, 0, 0)
  let dirty = true; g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE); const max = g.getParameter(g.MAX_TEXTURE_SIZE); const load = (img: HTMLImageElement | ImageBitmap) => { dirty = true; let src: TexImageSource = img; if (img.width > max) { const c = document.createElement('canvas'); c.width = max; c.height = max / 2; c.getContext('2d')!.drawImage(img, 0, 0, max, max / 2); src = c }
    g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, src) }
  g.bindTexture(g.TEXTURE_2D, g.createTexture()); load(img); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v)
  let x = o?.x ?? 0, y = 0, f = o?.f ?? (canvas.clientWidth < canvas.clientHeight ? 1.6 : 1), d: number[] | null = null, live = true, touched = !!o && !o.spin
  const draw = () => { const r = Math.min(devicePixelRatio || 1, Math.max(1, Math.sqrt(4.2e6 / (canvas.clientWidth * canvas.clientHeight || 1)))), w = Math.round(canvas.clientWidth * r), h = Math.round(canvas.clientHeight * r); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h } g.viewport(0, 0, w, h); g.uniform2f(g.getUniformLocation(P, 'a'), x, y); g.uniform2f(g.getUniformLocation(P, 'v'), f * w / h, f); g.drawArrays(g.TRIANGLES, 0, 3); o?.draw(x, y, f, canvas.clientWidth, canvas.clientHeight) }
  let seen = ''; const spin = () => { if (!live) return; if (!touched) x -= .0012; const now = [x, y, f, canvas.clientWidth, canvas.clientHeight].join(); if (dirty || now !== seen) { seen = now; dirty = false; draw() } requestAnimationFrame(spin) }
  canvas.onpointerdown = e => { touched = true; d = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId) }; canvas.onpointermove = e => { if (!d) return; const k = 2 * f / canvas.clientHeight; x += (e.clientX - d[0]) * k; y = Math.max(-1.45, Math.min(1.45, y + (e.clientY - d[1]) * k)); d = [e.clientX, e.clientY] }; canvas.onpointerup = canvas.onpointercancel = () => { d = null }
  canvas.onwheel = e => { e.preventDefault(); touched = true; f = Math.max(.3, Math.min(1.8, f * Math.exp(e.deltaY * .001))) }; canvas.onkeydown = e => { const s = ({ ArrowLeft: [.12, 0], ArrowRight: [-.12, 0], ArrowUp: [0, .1], ArrowDown: [0, -.1] } as Record<string, number[]>)[e.key]; if (s) { e.preventDefault(); touched = true; x += s[0]; y = Math.max(-1.45, Math.min(1.45, y + s[1])) } }
  spin(); return Object.assign(() => { live = false; g.getExtension('WEBGL_lose_context')?.loseContext() }, { go: (i: HTMLImageElement | ImageBitmap, a: number) => { load(i); x = a; y = 0; draw() } })
}
export const look360 = (c: HTMLCanvasElement, i: HTMLImageElement | ImageBitmap) => lookAround(c, i, FRAG)
/** One file anyone can open and look around in, without Myflat101. */
export const page360 = (title: string, url: string) => new Blob([`<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title.replace(/[<>&]/g, '')}</title><style>html,body{margin:0;height:100%;background:#111}canvas{width:100%;height:100%;display:block;cursor:grab;touch-action:none;outline:0}p{position:fixed;left:16px;bottom:12px;margin:0;color:#fff;font:14px system-ui;text-shadow:0 1px 3px #000}</style><canvas tabindex="0" aria-label="360 degree view. Drag or use the arrow keys to look around."></canvas><p>Drag to look around</p><script>const i=new Image();i.onload=()=>(${lookAround.toString()})(document.querySelector('canvas'),i,${JSON.stringify(FRAG)});i.src=${JSON.stringify(url)}</script></html>`], { type: 'text/html' })
