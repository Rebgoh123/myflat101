import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { baked } from './bounce'
import { PHONE } from './tap'

/**
 * Real light for the whole floor, kept for walking. While somebody stands still, light is followed from thousands of spots in the air and on the floors and ceilings,
 * with the same rays as the still picture. The moving view then only looks the answer up, which costs next to nothing.
 */
const CELL = PHONE ? .42 : .3, TILE = PHONE ? .09 : .055, SOFT = .2, HIGH = PHONE ? 7 : 9, WIDE = 512
export type Place = { x0: number; z0: number; x1: number; z1: number; y0: number; H: number }
const SPOT = `
	uniform ivec3 bakeN3; uniform ivec2 bakeN2, bakeNs; uniform vec3 bakeLo, bakeStep; uniform vec2 bakeSize; uniform float bakeTop; uniform int bakeRound;
	vec3 bakeRnd( uvec3 v ) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3( v & 0xffffffu ) / 16777216.0; }
	// Evenly spread from round to round, and different from spot to spot.
	vec2 bakeSpread( uint k ) { return fract( bakeRnd( uvec3( gl_FragCoord.xy, k ) ).xy + float( bakeRound ) * vec2( .7548776662, .5698402910 ) ); }
	int bakeKind = 0; // 0: all light, 1: straight from windows and lamps, 2: bounced light only
	bool bakeSpot( out vec3 P, out vec3 N ) {
		int i = int( gl_FragCoord.y ) * ${WIDE} + int( gl_FragCoord.x ), all = bakeN3.x * bakeN3.y * bakeN3.z;
		vec2 j = bakeSpread( 77u ) - .5;
		if ( i < all * 6 ) {
			int s = i / all, p = i - s * all; vec3 c = vec3( p % bakeN3.x, ( p / bakeN3.x ) % bakeN3.y, p / ( bakeN3.x * bakeN3.y ) );
			P = bakeLo + ( c + vec3( j.x, 0., j.y ) * .3 ) * bakeStep; N = vec3( 0. ); N[ s / 2 ] = s % 2 == 0 ? 1. : - 1.; return true;
		}
		i -= all * 6; ivec2 g = bakeN2; int f = g.x * g.y; bakeKind = 1;
		if ( i >= f * 2 ) { i -= f * 2; g = bakeNs; f = g.x * g.y; bakeKind = 2; if ( i >= f * 2 ) return false; }
		bool up = i < f; if ( ! up ) i -= f; vec2 c = ( vec2( i % g.x, i / g.x ) + .5 + j ) / vec2( g );
		P = vec3( bakeLo.x + c.x * bakeSize.x, up ? bakeLo.y : bakeTop, bakeLo.z + c.y * bakeSize.y ); N = vec3( 0., up ? 1. : - 1., 0. ); return true;
	}
`
const START = `vec3 bakeP, bakeN; if ( ! bakeSpot( bakeP, bakeN ) ) { gl_FragColor = vec4( 0. ); return; }
	float bakeBack = 0.; bool bakeSeen = false; Ray ray; { vec2 u = bakeSpread( 3u ); float r = sqrt( u.x ), a = 6.2831853 * u.y; ray.direction = normalize( getBasisFromNormal( bakeN ) * vec3( r * cos( a ), r * sin( a ), sqrt( max( 0., 1. - u.x ) ) ) ); ray.origin = bakeP; }`
const LAMPS = `state.transmissiveTraversals = transmissiveBounces; state.accumulatedRoughness = .5;
	// Every window and lamp is asked directly. The sun is left out, since the moving view draws its own sharp sunlight.
	if ( bakeKind != 2 ) for ( uint k = 0u; k < lights.count; k ++ ) {
		Light L = readLightInfo( lights.tex, k ); if ( L.type == DIR_LIGHT_TYPE ) continue;
		LightRecord rec = randomAreaLightSample( L, bakeP, bakeSpread( 100u + k ) ); float c = dot( rec.direction, bakeN ); if ( c <= 0. || rec.pdf <= 0. ) continue;
		vec3 add = rec.emission * c / ( PI * rec.pdf ); if ( max( add.r, max( add.g, add.b ) ) < 2e-4 ) continue;
		Ray to; to.origin = bakeP; to.direction = rec.direction; vec3 through; if ( ! attenuateHit( state, to, rec.dist - .002, through ) ) gl_FragColor.rgb += min( add, vec3( 30. ) ) * through;
	}
	if ( bakeKind == 1 ) { bakeSeen = true; SurfaceHit h; if ( traceScene( ray, state.fogMaterial, h ) == SURFACE_HIT && h.side < 0. ) bakeBack = 1.; gl_FragColor.a = bakeBack; return; }`
const swap = (s: string, a: string, b: string) => { if (!s.includes(a)) throw new Error('The ray tracer has changed'); return s.replace(a, b) }
/** At each bounce one lamp is asked. Near and strong ones are asked more often, which takes most of the grain away. */
const PICK = `
	LightRecord bakePick( vec3 from, vec3 N, vec3 ruv ) {
		float sum = 0., one = 0., u = ruv.x; uint at = 0u;
		for ( uint k = 0u; k < lights.count; k ++ ) {
			Light L = readLightInfo( lights.tex, k ); float w = max( L.color.r, max( L.color.g, L.color.b ) ) * L.intensity;
			if ( L.type != DIR_LIGHT_TYPE ) { vec3 d = L.position - from; float q = max( dot( d, d ), L.area * .25 ), face = max( .08, dot( normalize( cross( L.u, L.v ) ), d ) / sqrt( q ) ); w *= L.area * face / q * ( dot( d, N ) < - .5 * sqrt( L.area ) ? 0. : 1. ); } else w *= dot( L.u, N ) > 0. ? .3 : 0.;
			if ( w <= 0. ) continue; sum += w; float p = w / sum; if ( u < p ) { at = k; one = w; u /= p; } else u = ( u - p ) / ( 1. - p );
		}
		if ( sum <= 0. ) { LightRecord none; none.pdf = 0.; none.direction = N; none.dist = 1.; none.emission = vec3( 0. ); none.type = 0; return none; }
		LightRecord r = randomLightSample( lights.tex, iesProfiles, lights.count, from, vec3( ( float( at ) + .5 ) / float( lights.count ), ruv.yz ) );
		r.pdf *= one / sum * float( lights.count ); return r;
	}
	vec3 directLightContribution(`
export function bakeShader(s: string) {
  s = swap(s, 'vec3 directLightContribution(', PICK); s = swap(s, 'randomLightSample( lights.tex, iesProfiles, lights.count, rayOrigin, rand3( 6 ) )', 'bakePick( rayOrigin, surf.faceNormal, rand3( 6 ) )')
  s = swap(s, 'void main() {', SPOT + '\nvoid main() {'); s = swap(s, 'Ray ray = getCameraRay();', START)
  s = swap(s, 'state.transmissiveTraversals = transmissiveBounces;', LAMPS)
  s = swap(s, 'int hitType = traceScene( ray, state.fogMaterial, surfaceHit );', 'int hitType = traceScene( ray, state.fogMaterial, surfaceHit ); if ( ! bakeSeen ) { bakeSeen = true; if ( hitType == SURFACE_HIT && surfaceHit.side < 0. ) bakeBack = 1.; }')
  return swap(s, 'gl_FragColor.a *= opacity;', 'vec3 bakeC = gl_FragColor.rgb; if ( ! all( lessThan( abs( bakeC ), vec3( 1e6 ) ) ) ) bakeC = vec3( 0. ); gl_FragColor = vec4( min( bakeC, vec3( 8. ) ), bakeBack );')
}
/** Spots that sit inside something solid see nothing. They take the light of their nearest good neighbours, never through a wall. Then a gentle smoothing, room by room. */
function tidy(d: Float32Array, at: number, n: number[], zone: Int16Array, bad: (i: number) => boolean, smooth: number) {
  const [X, Y, Z] = n, N = X * Y * Z, XY = X * Y, ok = new Uint8Array(N), go = [1, -1, X, -X, XY, -XY]; for (let i = 0; i < N; i++) ok[i] = bad(i) ? 0 : 1
  const near = (i: number, f: (j: number) => void) => { const x = i % X, y = Math.floor(i / X) % Y, z = Math.floor(i / XY), a = zone[x + z * X + (Z === 1 ? y * X : 0)]; for (let q = 0; q < 6; q++) { if (q === 0 ? x === X - 1 : q === 1 ? x === 0 : q === 2 ? y === Y - 1 : q === 3 ? y === 0 : q === 4 ? z === Z - 1 : z === 0) continue; const j = i + go[q], xx = j % X, yy = Math.floor(j / X) % Y, zz = Math.floor(j / XY); if (zone[xx + zz * X + (Z === 1 ? yy * X : 0)] === a) f(j) } }
  for (let pass = 0; pass < 8; pass++) { const add: number[] = []; let left = 0
    for (let i = 0; i < N; i++) { if (ok[i]) continue; let r = 0, g = 0, b = 0, k = 0; near(i, j => { if (ok[j]) { const o = (at + j) * 4; r += d[o]; g += d[o + 1]; b += d[o + 2]; k++ } }); if (k) { const o = (at + i) * 4; d[o] = r / k; d[o + 1] = g / k; d[o + 2] = b / k; add.push(i) } else left++ }
    for (const i of add) ok[i] = 1; if (!left || !add.length) break }
  for (let pass = 0; pass < smooth; pass++) { const c = d.slice(at * 4, (at + N) * 4); for (let i = 0; i < N; i++) { let r = c[i * 4] * 2, g = c[i * 4 + 1] * 2, b = c[i * 4 + 2] * 2, k = 2; near(i, j => { r += c[j * 4]; g += c[j * 4 + 1]; b += c[j * 4 + 2]; k++ }); const o = (at + i) * 4; d[o] = r / k; d[o + 1] = g / k; d[o + 2] = b / k } }
}
export class Bake {
  mat: any; lamps: any; dice: any; quad: FullScreenQuad; rt: THREE.WebGLRenderTarget; n3: [number, number, number]; n2: [number, number]; ns: [number, number]; rounds = 0; rows = 0; tall: number; lo: THREE.Vector3; step: THREE.Vector3; busy = false; kept?: Float32Array
  constructor(public r: THREE.WebGLRenderer, pt: any, public at: Place, lamps: THREE.Light[], public zone: (x: number, z: number) => number) {
    const from = pt._pathTracer.material, m = this.mat = new THREE.ShaderMaterial({ vertexShader: from.vertexShader, fragmentShader: bakeShader(from.fragmentShader), uniforms: {} }), W = at.x1 - at.x0, D = at.z1 - at.z0, n = this.n3 = [Math.max(2, Math.ceil(W / CELL) + 1), HIGH, Math.max(2, Math.ceil(D / CELL) + 1)], f = this.n2 = [Math.ceil(W / TILE), Math.ceil(D / TILE)], g = this.ns = [Math.ceil(W / SOFT), Math.ceil(D / SOFT)]
    // The ray tracer's own things are shared; only the list of lamps, the settings and the dice are separate.
    from.onBeforeRender(); m.defines = { ...from.defines, CAMERA_TYPE: 0 }; for (const k in from.uniforms) m.uniforms[k] = { value: from.uniforms[k].value }
    const U = m.uniforms, own = (k: string, v: unknown) => { U[k] = { value: v } }; for (const l of lamps) l.updateMatrixWorld(true); this.lamps = new from.lights.constructor(); this.lamps.updateFrom(lamps); own('lights', this.lamps); this.dice = new from.stratifiedTexture.constructor(); own('stratifiedTexture', this.dice)
    own('bounces', 5); own('transmissiveBounces', 6); own('filterGlossyFactor', .7); own('resolution', new THREE.Vector2()); own('seed', 0); own('opacity', 1); own('backgroundMap', null); m.defines.FEATURE_BACKGROUND_MAP = 0
    this.lo = new THREE.Vector3(at.x0, at.y0 + .035, at.z0); const top = at.y0 + at.H - .03; this.step = new THREE.Vector3(W / (n[0] - 1), (top - this.lo.y) / (n[1] - 1), D / (n[2] - 1))
    Object.assign(m.uniforms, { bakeN3: { value: new THREE.Vector3(...n) }, bakeN2: { value: new THREE.Vector2(...f) }, bakeLo: { value: this.lo }, bakeStep: { value: this.step }, bakeNs: { value: new THREE.Vector2(...g) }, bakeSize: { value: new THREE.Vector2(W, D) }, bakeTop: { value: top }, bakeRound: { value: 0 } })
    this.tall = Math.ceil((n[0] * n[1] * n[2] * 6 + f[0] * f[1] * 2 + g[0] * g[1] * 2) / WIDE); this.rt = new THREE.WebGLRenderTarget(WIDE, this.tall, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false })
    Object.assign(m, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendSrcAlpha: THREE.ConstantAlphaFactor, blendDstAlpha: THREE.OneMinusConstantAlphaFactor, depthTest: false, depthWrite: false }); this.quad = new FullScreenQuad(m)
  }
  /** Gets the program ready in the background, in exactly the form it will be used. */
  async ready() { const { r } = this, mesh = (this.quad as any)._mesh as THREE.Mesh; r.setRenderTarget(this.rt); const p = r.compileAsync(mesh, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); r.setRenderTarget(null); await p.catch(() => {}) }
  /** One strip of one round. True when a round is complete. */
  strip(rows: number) {
    const { r, mat: m, rt } = this, auto = r.autoClear; if (!this.rows) { m.uniforms.resolution.value.set(WIDE, this.tall); this.dice.init(20, 16); this.dice.next(); m.uniforms.seed.value++; m.uniforms.bakeRound.value = this.rounds; m.blendAlpha = 1 / (this.rounds + 1) }
    const n = Math.min(rows, this.tall - this.rows); rt.scissorTest = true; rt.scissor.set(0, this.rows, WIDE, n); r.autoClear = false; r.setRenderTarget(rt); this.quad.render(r); r.setRenderTarget(null); r.autoClear = auto
    this.rows += n; if (this.rows >= this.tall) { this.rows = 0; this.rounds++; return true } return false
  }
  /** Hands what has been gathered so far to the moving view. */
  async give() {
    const { rt, n3: n, n2: f } = this, H = new Uint16Array(WIDE * this.tall * 4); await this.r.readRenderTargetPixelsAsync(rt, 0, 0, WIDE, this.tall, H); const d = new Float32Array(H.length); for (let i = 0; i < H.length; i++) d[i] = THREE.DataUtils.fromHalfFloat(H[i])
    const all = n[0] * n[1] * n[2], F = f[0] * f[1], back = (i: number) => { let s = 0; for (let k = 0; k < 6; k++) s += d[(k * all + i) * 4 + 3]; return s / 6 }, hid = Float32Array.from({ length: all }, (_, i) => back(i))
    const W = this.at.x1 - this.at.x0, D = this.at.z1 - this.at.z0, map = (a: number, b: number, edge: boolean) => { const z = new Int16Array(a * b); for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) z[x + y * a] = this.zone(this.at.x0 + (edge ? x / (a - 1) : (x + .5) / a) * W, this.at.z0 + (edge ? y / (b - 1) : (y + .5) / b) * D); return z }
    const Z = map(n[0], n[2], true), zf = map(f[0], f[1], false), zg = map(...this.ns, false), G = this.ns[0] * this.ns[1], [gx, gy] = this.ns, soft = all * 6 + F * 2
    const rest = () => new Promise(q => setTimeout(q, 2)); for (let k = 0; k < 6; k++, await rest()) tidy(d, k * all, n, Z, i => hid[i] > .3, this.rounds < 32 ? 2 : 1)
    for (let k = 0; k < 2; k++) { const A = all * 6 + k * F, B = soft + k * G; tidy(d, A, [f[0], f[1], 1], zf, i => d[(A + i) * 4 + 3] > .5, 1); tidy(d, B, [gx, gy, 1], zg, i => d[(B + i) * 4 + 3] > .5, this.rounds < 32 ? 4 : 3)
      // Bounced light is soft, so it was gathered coarsely. It is spread over the finer picture within each room.
      for (let y = 0; y < f[1]; y++) for (let x = 0; x < f[0]; x++) { const i = x + y * f[0], u = (x + .5) / f[0] * gx - .5, v = (y + .5) / f[1] * gy - .5, a = Math.floor(u), b = Math.floor(v); let r = 0, g = 0, l = 0, t = 0
        for (let q = 0; q < 4; q++) { const X = Math.min(gx - 1, Math.max(0, a + (q & 1))), Y = Math.min(gy - 1, Math.max(0, b + (q >> 1))), w = (q & 1 ? u - a : 1 - u + a) * (q >> 1 ? v - b : 1 - v + b) * (zg[X + Y * gx] === zf[i] ? 1 : 1e-4) + 1e-7, o = (B + X + Y * gx) * 4; r += d[o] * w; g += d[o + 1] * w; l += d[o + 2] * w; t += w }
        const o = (A + i) * 4; d[o] += r / t; d[o + 1] += g / t; d[o + 2] += l / t } }
    const half = THREE.DataUtils.toHalfFloat, pack = (a: number, m: number) => { const o = new Uint16Array(m * 4); for (let i = 0; i < o.length; i++) o[i] = half(d[a * 4 + i]); return o }
    const vol = new THREE.Data3DTexture(pack(0, all * 6), n[0], n[1], n[2] * 6), flat = new THREE.DataTexture(pack(all * 6, F * 2), f[0], f[1] * 2, THREE.RGBAFormat, THREE.HalfFloatType)
    vol.format = THREE.RGBAFormat; vol.type = THREE.HalfFloatType; for (const t of [vol, flat]) { t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.generateMipmaps = false; t.needsUpdate = true }
    baked.vol.value?.dispose(); baked.flat.value?.dispose(); baked.vol.value = vol; baked.flat.value = flat; baked.n.value.set(...n); baked.m.value.set(...f); baked.lo.value.copy(this.lo); baked.step.value.copy(this.step); baked.size.value.set(this.at.x1 - this.at.x0, this.at.z1 - this.at.z0); baked.top.value = this.at.y0 + this.at.H
  }
  dispose() { this.rt.dispose(); this.lamps.tex.dispose(); this.dice.dispose(); this.mat.dispose(); this.quad.dispose() }
}
