import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { FILM, type Denoiser } from './denoise'

/**
 * Sharp picture from soft light. The slow part, following light, is done on a smaller picture; shapes, edges and surface patterns are drawn here at full size.
 * Everything is drawn several times, each a fraction of a pixel apart, and averaged after exposure, which is what makes edges clean even against a bright window.
 */
export class Fine {
  geo: THREE.WebGLRenderTarget; alb: THREE.WebGLRenderTarget; sum: THREE.WebGLRenderTarget; A = new THREE.Scene(); B = new THREE.Scene(); quad = new FullScreenQuad(); mats: THREE.Material[] = []; mix: THREE.ShaderMaterial; last: THREE.ShaderMaterial
  constructor(public r: THREE.WebGLRenderer, public w: number, public h: number, scene: THREE.Scene, public cam: THREE.PerspectiveCamera) {
    const o = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const
    this.geo = new THREE.WebGLRenderTarget(w, h, { ...o, count: 2, type: THREE.FloatType }); this.geo.textures[1].type = THREE.HalfFloatType; this.alb = new THREE.WebGLRenderTarget(w, h, { ...o, type: THREE.HalfFloatType }); this.sum = new THREE.WebGLRenderTarget(w, h, { ...o, type: THREE.HalfFloatType, depthBuffer: false })
    const seen = new Map<THREE.Material, [THREE.Material, THREE.Material]>()
    for (const c of scene.children) { const k = c as THREE.Mesh; if (!k.isMesh) continue; const m = k.material as THREE.MeshStandardMaterial; let p = seen.get(m)
      if (!p) {
        // Mirrors and lamps keep the light as it was followed; the same rule as the smoothing step.
        const keep = (m.metalness > .6 && !m.metalnessMap && m.roughness < .25) || (m.emissiveIntensity > 1.5 && m.emissive?.getHex()) || (m.roughness < .1 && !m.roughnessMap) ? .5 : 1
        const g = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: m.side, uniforms: { map: { value: m.map }, cut: { value: m.map && (m.alphaTest || m.transparent) ? Math.max(m.alphaTest, .5) : 0 }, keep: { value: keep } },
          vertexShader: 'out vec3 P, N; out vec2 U; void main(){ U = uv; N = normal; P = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(P,1.); }',
          fragmentShader: 'in vec3 P, N; in vec2 U; uniform sampler2D map; uniform float cut, keep; layout(location=0) out vec4 a; layout(location=1) out vec4 b; void main(){ if (cut > 0. && texture(map, U).a < cut) discard; a = vec4(P, keep); b = vec4(normalize(N) * (gl_FrontFacing ? 1. : -1.), 1.); }' })
        seen.set(m, p = [g, new THREE.MeshBasicMaterial({ color: m.color, map: m.map, side: m.side, alphaTest: m.alphaTest, transparent: m.transparent, opacity: m.opacity })]); this.mats.push(...p)
      }
      this.A.add(new THREE.Mesh(k.geometry, p[0])); this.B.add(new THREE.Mesh(k.geometry, p[1])) }
    const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', u = (...n: string[]) => Object.fromEntries(n.map(n => [n, { value: null as unknown }]))
    this.mix = new THREE.ShaderMaterial({ vertexShader: vs, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, toneMapped: false, uniforms: u('li', 'lp', 'ln', 'hp', 'hn', 'ha', 'size', 'off', 'ev', 'bal', 'part', 'film'),
      fragmentShader: `varying vec2 vUv; uniform sampler2D li, lp, ln, hp, hn, ha; uniform vec2 size, off; uniform float ev, part, film; uniform vec3 bal; float lum(vec3 c){ return dot(c, vec3(.3,.59,.11)); } ${FILM}
      vec3 tone(vec3 c){ float x = min(c.r, min(c.g, c.b)); c -= x < .08 ? x - 6.25*x*x : .04; float p = max(c.r, max(c.g, c.b)); if (p < .76) return c; float d = .24, q = 1. - d*d/(p + d - .76); c *= q/p; return mix(c, vec3(q), 1. - 1./(.15*(p - q) + 1.)); }
      void main(){ vec4 P = texture2D(hp, vUv); vec3 N = texture2D(hn, vUv).xyz, s = vec3(0.); vec2 f = (vUv + off)*size - .5, b = floor(f); float t = 0.;
        // Light comes from the nearest small-picture points on the same surface, so nothing leaks over an edge. In a seam or a tight fold there may be none; then the closest point in the room will do.
        for (int i = -1; i <= 2; i++) for (int j = -1; j <= 2; j++) { vec2 p = b + vec2(float(i), float(j)), d = f - p, q = clamp((p + .5)/size, vec2(0.), vec2(1.)); vec4 Q = texture2D(lp, q), L = texture2D(li, q); float w = exp(-dot(d, d)*1.1)*max(L.a, .02);
          float near = 0., same = abs(Q.a - P.a) < .2 ? 1. : 0.; if (same > .5 && P.a > .2) near = 2e-3*exp(-distance(Q.xyz, P.xyz)/.05)*(.1 + max(dot(N, texture2D(ln, q).xyz), 0.)); if (same > .5 && P.a > .2) same = exp(-abs(dot(N, Q.xyz - P.xyz))/.02)*exp(-distance(Q.xyz, P.xyz)/.4)*pow(max(dot(N, texture2D(ln, q).xyz), 0.), 12.); w *= same + near + 1e-6; s += min(L.rgb, vec3(500.))*w; t += w; }
        vec3 c = s/max(t, 1e-9); if (P.a > .75) c *= max(texture2D(ha, vUv).rgb, vec3(.02)); gl_FragColor = vec4(clamp(film > .5 ? develop(max(c, 0.)*bal) : tone(max(c, 0.)*bal*ev), 0., 1.)*part, part); }` })
    this.last = new THREE.ShaderMaterial({ vertexShader: vs, depthTest: false, depthWrite: false, toneMapped: false, uniforms: u('img', 'warm'), fragmentShader: `varying vec2 vUv; uniform sampler2D img; uniform float warm; float rnd(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
      // Fine grain and a touch of warmth, as a sensor adds.
      void main(){ gl_FragColor = vec4(texture2D(img, vUv).rgb, 1.); \n#include <colorspace_fragment>\n if (warm >= 0.) gl_FragColor.rgb = gl_FragColor.rgb*vec3(1. + warm*.02, 1., 1. - warm*.045) + (rnd(gl_FragCoord.xy) - .5)*5./255.; }` })
  }
  /** Average colour of the light, half corrected, the way a camera settles its white balance. */
  static async balance(dn: Denoiser) {
    const d = new Float32Array(96 * 54 * 4), s = [0, 0, 0]; await dn.r.readRenderTargetPixelsAsync(dn.small, 0, 0, 96, 54, d); for (let i = 0; i < d.length; i += 4) { const l = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; if (l > 1e-4 && Number.isFinite(l)) for (let k = 0; k < 3; k++) s[k] += d[i + k] / l }
    const m = Math.max(1e-6, s[1]), f = (v: number, p: number) => THREE.MathUtils.clamp(Math.pow(m / Math.max(1e-6, v), p), .8, 1.35); return new THREE.Vector3(f(s[0], .4), 1, f(s[2], .4))
  }
  /** Draws the finished picture on the page's own surface, `n` times over for clean edges. `rest` lets the screen in between. */
  async draw(dn: Denoiser, o: { ev: number; bal: THREE.Vector3; n: number; film: boolean; warm: number }, rest: () => Promise<void>, gone: () => boolean) {
    const { ev, bal, n, film, warm } = o, strips = Math.max(1, Math.round(this.w * this.h / 1.6e6))
    const { r, w, h, cam } = this, U = this.mix.uniforms, q = (m: THREE.Material, to: THREE.WebGLRenderTarget | null) => { this.quad.material = m; r.setRenderTarget(to); this.quad.render(r) }, halton = (i: number, b: number) => { let f = 1, v = 0; while (i) { f /= b; v += f * (i % b); i = Math.floor(i / b) } return v - .5 }
    const auto = r.autoClear, tm = r.toneMapping; r.toneMapping = THREE.NoToneMapping; r.setClearColor(0, 0); this.sum.scissorTest = false; r.setRenderTarget(this.sum); r.clear()
    try {
      for (let i = 1; i <= n; i++) {
        const x = halton(i, 2), y = halton(i, 3); cam.setViewOffset(w, h, x, y, w, h); r.autoClear = true; r.setRenderTarget(this.geo); r.render(this.A, cam); r.setRenderTarget(this.alb); r.render(this.B, cam); cam.clearViewOffset(); r.autoClear = false
        const v: Record<string, unknown> = { li: dn.done!.texture, lp: dn.pos.texture, ln: dn.nrm.texture, hp: this.geo.textures[0], hn: this.geo.textures[1], ha: this.alb.texture, size: new THREE.Vector2(dn.w, dn.h), off: new THREE.Vector2(x / w, -y / h), ev, bal, part: 1 / n, film: film ? 1 : 0 }; for (const k in v) U[k].value = v[k]
        // A 4K picture goes in strips, so the screen is never kept waiting.
        for (let k = 0; k < strips; k++) { const y0 = Math.floor(h * k / strips); this.sum.scissorTest = true; this.sum.scissor.set(0, y0, w, Math.floor(h * (k + 1) / strips) - y0); q(this.mix, this.sum); await rest(); if (gone()) return false }
      }
      this.last.uniforms.img.value = this.sum.texture; this.last.uniforms.warm.value = warm; this.onto(); return true
    } finally { r.autoClear = auto; r.toneMapping = tm; r.setRenderTarget(null) }
  }
  /** Puts the finished picture on the page's surface. A browser may wipe that surface at any pause, so whoever copies it calls this right before. */
  onto() { const { r } = this, auto = r.autoClear, tm = r.toneMapping; r.autoClear = false; r.toneMapping = THREE.NoToneMapping; this.quad.material = this.last; r.setRenderTarget(null); this.quad.render(r); r.autoClear = auto; r.toneMapping = tm }
  dispose() { for (const t of [this.geo, this.alb, this.sum]) t.dispose(); for (const m of [...this.mats, this.mix, this.last]) m.dispose(); this.quad.dispose() }
}
