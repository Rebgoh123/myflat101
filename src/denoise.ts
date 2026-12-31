import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
/**
 * Cleans a ray-traced image. Surface colour is divided out first, so only the light is smoothed, and
 * smoothing never crosses an edge because each step compares surface position and direction.
 */
/** Film, shared by photos and the view inside. */
export const FILM = `
      // Film: opens up the shadows, rolls bright windows off gently instead of clipping them, and keeps colour in the middle.
      vec3 roll(vec3 x){ return x * (1. + x / 60.) / (1. + x) * 1.27; }
      vec3 develop(vec3 c){ c *= ev * 1.22; float l = max(lum(c), 1e-4); c *= 1. + .5 * exp(-l * 7.); l = lum(c); vec3 a = c * (roll(vec3(l)).x / l), b = roll(c); c = clamp(mix(a, b, .55), 0., 1.); c = mix(c, c * c * (3. - 2. * c), .34); return c; }`
/** Points on the edge of something hold a blend of two surfaces' light. They are marked, so their neighbours count for more. */
const EDGE = `{ vec4 P = texture2D(pos, vUv); float e = 0.; for (int k=0;k<4;k++) { vec2 d = (k==0?vec2(1.,0.):k==1?vec2(-1.,0.):k==2?vec2(0.,1.):vec2(0.,-1.))*px; vec4 Q = texture2D(pos, vUv + d); if ((Q.a-P.a)*(Q.a-P.a) > .04 || (P.a > .2 && distance(Q.xyz, P.xyz) > .12)) e = 1.; } v = e > .5 ? .05 : 1.; }`
/** Once in a while a light path ends in something that is not a number. Such a point takes the average of the good ones round it. */
const MEND = `if (!good(c)) { vec3 s = vec3(0.); float n = 0.; for (int i=-2;i<=2;i++) for (int j=-2;j<=2;j++) { vec3 k = texture2D(img, vUv + vec2(float(i),float(j))*px).rgb; if (good(k)) { s += k; n += 1.; } } c = s / max(n, 1.); }`
/** How bright the surroundings are on the same surface. One noisy point is a poor judge of that. */
const LEVEL = `float level(vec4 P){ float s = 0., t = 0.; for (int i=-1;i<=1;i++) for (int j=-1;j<=1;j++) { vec2 q = vUv + vec2(float(i),float(j))*px; vec4 Q = texture2D(pos, q); if ((Q.a-P.a)*(Q.a-P.a) > .04 || distance(Q.xyz, P.xyz) > .1) continue; s += lum(texture2D(img, q).rgb); t += 1.; } return s / max(t, 1.); }`
/** Reflections in mirrors and polished metal get a light smoothing that keeps their shapes. */
const MIRROR = `if (P.a > .2 && P.a < .75 && step < 2.5) { float l = level(P), w0 = 0.; vec3 a = vec3(0.); for (int i=-2;i<=2;i++) for (int j=-2;j<=2;j++) { vec2 q = vUv + vec2(float(i),float(j))*px*step; vec4 Q = texture2D(pos, q); if (Q.a < .2 || Q.a > .75 || dot(texture2D(nrm, vUv).xyz, texture2D(nrm, q).xyz) < .98) continue; vec3 k = texture2D(img, q).rgb; float w = exp(-(lum(k)-l)*(lum(k)-l)/(.35*(l+.02)*(l+.02)))*exp(-float(i*i+j*j)*.2) + 1e-4; a += k*w; w0 += w; } if (w0 > 0.) c.rgb = a/w0; }`
export class Denoiser {
  pos: THREE.WebGLRenderTarget; nrm: THREE.WebGLRenderTarget; alb: THREE.WebGLRenderTarget; a: THREE.WebGLRenderTarget; b: THREE.WebGLRenderTarget
  vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'
  split: THREE.ShaderMaterial; blur: THREE.ShaderMaterial; tidy?: THREE.ShaderMaterial; join: THREE.ShaderMaterial; quad = new FullScreenQuad()
  constructor(public r: THREE.WebGLRenderer, public w: number, public h: number, scene: THREE.Scene, camera: THREE.Camera, trust = false) {
    const rt = (type: THREE.TextureDataType, samples = 0) => new THREE.WebGLRenderTarget(w, h, { type, samples, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
    this.pos = rt(THREE.FloatType); this.nrm = rt(THREE.HalfFloatType); this.alb = rt(THREE.HalfFloatType, 4); this.a = rt(THREE.HalfFloatType); this.b = rt(THREE.HalfFloatType)
    const tex = (n: string) => ({ [n]: { value: null } }), size = { px: { value: new THREE.Vector2(1 / w, 1 / h) } }, mk = (u: object, fs: string) => new THREE.ShaderMaterial({ vertexShader: this.vs, fragmentShader: 'varying vec2 vUv; uniform vec2 px;' + fs, uniforms: { ...size, ...u }, depthTest: false, depthWrite: false, blending: THREE.NoBlending })
    const L = 'float lum(vec3 c){ return dot(c, vec3(.3,.59,.11)); }'
    this.split = mk({ ...tex('img'), ...tex('alb'), ...tex('pos') }, `uniform sampler2D img, alb, pos; ${L} bool good(vec3 c){ return !(isnan(c.r) || isnan(c.g) || isnan(c.b) || isinf(c.r) || isinf(c.g) || isinf(c.b)); }
      void main(){ vec3 c = texture2D(img, vUv).rgb; ${trust ? MEND : ''} float v = texture2D(pos, vUv).a; if (v > ${trust ? '.2' : '.75'}) { float m = 0., m2 = 0.; for (int i=-1;i<=1;i++) for (int j=-1;j<=1;j++) { if (i==0&&j==0) continue; vec3 k = texture2D(img, vUv + vec2(i,j)*px).rgb; if (!good(k)) continue; float l = lum(k); if (l > m) { m2 = m; m = l; } else m2 = max(m2, l); }
        float l = lum(c); if (l > m2) c *= m2 / max(l, 1e-4); ${trust ? 'if (v > .75)' : ''} c /= max(texture2D(alb, vUv).rgb, vec3(.02)); } ${trust ? EDGE : ''} gl_FragColor = vec4(c, v); }`)
    this.blur = mk({ ...tex('img'), ...tex('pos'), ...tex('nrm'), step: { value: 1 }, sl: { value: 1 } }, `uniform sampler2D img, pos, nrm; uniform float step, sl; ${L} ${trust ? LEVEL : ''}
      void main(){ vec4 P = texture2D(pos, vUv); vec4 c = texture2D(img, vUv); ${trust ? MIRROR : ''} if (P.a < .75) { gl_FragColor = c; return; } vec3 N = texture2D(nrm, vUv).xyz; float l0 = lum(c.rgb); vec3 s = vec3(0.); float t = 0.; ${trust ? 'float own = c.a; l0 = level(P);' : ''}
        for (int i=-2;i<=2;i++) for (int j=-2;j<=2;j++) { vec2 q = vUv + vec2(i,j)*px*step; if (q.x<0.||q.y<0.||q.x>1.||q.y>1.) continue; vec4 Q = texture2D(pos, q); if (Q.a < .75) continue; vec3 k = texture2D(img, q).rgb; float gi = i==0?.375:(abs(i)==1?.25:.0625), gj = j==0?.375:(abs(j)==1?.25:.0625);
          float w = gi*gj * pow(max(dot(N, texture2D(nrm, q).xyz), 0.), 48.) * exp(-abs(dot(N, Q.xyz-P.xyz))/.012) * exp(-distance(Q.xyz,P.xyz)/.6) * ${trust ? 'mix(1., exp(-abs(lum(k)-l0)/(sl*(l0+.05))), own < .5 ? 0. : 1.) * max(texture2D(img, q).a, .01)' : 'exp(-abs(lum(k)-l0)/(sl*(l0+.05)))'}; s += k*w; t += w; }
        gl_FragColor = vec4(t > 0. ? s/t : c.rgb, ${trust ? 'max(own, min(1., t*4.))' : '1.'}); }`.replace(/abs\(i\)/g, '(i<0?-i:i)').replace(/abs\(j\)/g, '(j<0?-j:j)'))
    this.join = mk({ ...tex('img'), ...tex('alb'), ...tex('pos'), film: { value: 0 }, ev: { value: 1 } }, `uniform sampler2D img, alb, pos; uniform float film, ev; ${L}
      ${FILM}
      void pair(inout vec3 c, vec2 d){ if (texture2D(pos, vUv+d).a < .75 || texture2D(pos, vUv-d).a < .75) return; vec3 p = texture2D(img, vUv+d).rgb, q = texture2D(img, vUv-d).rgb; float l = lum(c), a = lum(p), b = lum(q); if (l < .8*min(a,b) || l > 1.25*max(a,b)) c = (p+q)*.5; }
      void main(){ vec3 c = texture2D(img, vUv).rgb; if (texture2D(pos, vUv).a > .75) { pair(c, vec2(px.x,0.)); pair(c, vec2(0.,px.y)); pair(c, vec2(2.*px.x,0.)); pair(c, vec2(0.,2.*px.y)); c *= max(texture2D(alb, vUv).rgb, vec3(.02)); } if (film > .5) { gl_FragColor = vec4(develop(c), 1.); \n#include <colorspace_fragment>\n return; } gl_FragColor = vec4(c, 1.); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }`)
    if (trust) this.tidy = mk({ ...tex('img'), ...tex('pos'), ...tex('nrm') }, `uniform sampler2D img, pos, nrm; ${L}
      // A stray spark is brighter than the whole ring of points round it on the same surface.
      void main(){ vec4 c = texture2D(img, vUv), P = texture2D(pos, vUv); if (P.a > .75) { vec3 N = texture2D(nrm, vUv).xyz; float m = 0., m2 = 0., n = 0.; for (int k=0;k<12;k++) { float a = float(k)*.5236; vec2 q = vUv + vec2(cos(a), sin(a))*3.5*px; vec4 Q = texture2D(pos, q); if (Q.a < .75 || dot(N, texture2D(nrm, q).xyz) < .8 || distance(Q.xyz, P.xyz) > .3) continue; float l = lum(texture2D(img, q).rgb); n += 1.; if (l > m) { m2 = m; m = l; } else m2 = max(m2, l); }
        float l = lum(c.rgb); if (n > 4.5 && l > m2*1.15) c.rgb *= m2*1.15/max(l, 1e-4); } gl_FragColor = c; }`)
    this.join.toneMapped = true; this.surfaces(scene, camera)
  }
  /** Records position, direction and plain colour for every pixel. */
  surfaces(scene: THREE.Scene, camera: THREE.Camera) {
    const S = new THREE.Scene(), items = scene.children.filter(o => (o as THREE.Mesh).isMesh) as THREE.Mesh[], tm = this.r.toneMapping, made: THREE.Material[] = []
    const pass = (rt: THREE.WebGLRenderTarget, f: (m: THREE.MeshStandardMaterial) => THREE.Material) => {
      S.clear(); for (const o of items) { const m = f(o.material as THREE.MeshStandardMaterial); made.push(m); S.add(new THREE.Mesh(o.geometry, m)) }
      const c = new THREE.Color(), a = this.r.getClearAlpha(); this.r.getClearColor(c); this.r.setClearColor(0, 0); this.r.setRenderTarget(rt); this.r.clear(); this.r.render(S, camera); this.r.setClearColor(c, a)
    }
    const g = (out: string) => (m: THREE.MeshStandardMaterial) => new THREE.ShaderMaterial({ side: m.side, uniforms: { map: { value: m.map }, cut: { value: m.map && (m.alphaTest || m.transparent) ? Math.max(m.alphaTest, .5) : 0 }, keep: { value: (m.metalness > .6 && !m.metalnessMap && m.roughness < .25) || (m.emissiveIntensity > 1.5 && m.emissive?.getHex()) || (m.roughness < .1 && !m.roughnessMap) ? .5 : 1 } },
      vertexShader: 'varying vec3 P, N; varying vec2 U; void main(){ U = uv; N = normal; P = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(P,1.); }', fragmentShader: `varying vec3 P, N; varying vec2 U; uniform sampler2D map; uniform float cut, keep; void main(){ if (cut > 0. && texture2D(map, U).a < cut) discard; ${out} }` })
    this.r.toneMapping = THREE.NoToneMapping; const sh = this.r.shadowMap.enabled; this.r.shadowMap.enabled = false
    pass(this.pos, g('gl_FragColor = vec4(P, keep);')); pass(this.nrm, g('gl_FragColor = vec4(normalize(N) * (gl_FrontFacing ? 1. : -1.), 1.);'))
    pass(this.alb, m => new THREE.MeshBasicMaterial({ color: m.color, map: m.map, side: m.side, alphaTest: m.alphaTest, transparent: m.transparent, opacity: m.opacity }))
    this.r.toneMapping = tm; this.r.shadowMap.enabled = sh; made.forEach(m => m.dispose())
  }
  /** Smooths the light. Between steps it waits for `rest`, so the screen is never kept waiting. The picture itself comes from `draw`. */
  async clean(src: THREE.Texture, samples: number, rest: () => Promise<void>) {
    const q = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, u: Record<string, unknown>) => { for (const k in u) m.uniforms[k].value = u[k]; this.quad.material = m; this.r.setRenderTarget(to); this.quad.render(this.r) }
    q(this.split, this.a, { img: src, alb: this.alb.texture, pos: this.pos.texture })
    let a = this.a, b = this.b; const sl = Math.max(.25, 9 / Math.sqrt(samples + 1)), n = samples > 200 ? 5 : 6
    for (let i = 0; i < n; i++) { q(this.blur, b, { img: a.texture, pos: this.pos.texture, nrm: this.nrm.texture, step: 1 << i, sl: sl / (1 + i * .5) }); [a, b] = [b, a]; await rest() }
    if (this.tidy) { q(this.tidy, b, { img: a.texture, pos: this.pos.texture, nrm: this.nrm.texture }); a = b; await rest() }
    this.done = a
  }
  done?: THREE.WebGLRenderTarget
  /** Puts surface colour back on the smoothed light, exposed as the camera is now. */
  draw(to: THREE.WebGLRenderTarget | null = null, film = false) {
    const m = this.join, u = { film: film ? 1 : 0, ev: this.r.toneMappingExposure, img: this.done!.texture, alb: this.alb.texture, pos: this.pos.texture } as Record<string, unknown>; for (const k in u) m.uniforms[k].value = u[k]; this.quad.material = m; this.r.setRenderTarget(to); this.quad.render(this.r)
  }
  small = new THREE.WebGLRenderTarget(96, 54, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  /** Average light in the scene, leaving out the brightest parts such as the view through a window. */
  async meter() {
    this.draw(this.small); const d = new Float32Array(96 * 54 * 4); await this.r.readRenderTargetPixelsAsync(this.small, 0, 0, 96, 54, d); const l: number[] = []
    for (let i = 0; i < d.length; i += 4) { const v = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; if (Number.isFinite(v)) l.push(v) }
    l.sort((a, b) => a - b); const k = l.slice(0, Math.ceil(l.length * .88)); return k.reduce((a, b) => a + b, 0) / Math.max(1, k.length)
  }
  dispose() { for (const t of [this.pos, this.nrm, this.alb, this.a, this.b, this.small]) t.dispose(); for (const m of [this.split, this.blur, this.join]) m.dispose(); this.tidy?.dispose(); this.quad.dispose() }
}
