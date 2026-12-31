import * as THREE from 'three'
/** The room being stood in, as a box in metres, and where its light was sampled. Walls, floors and furniture then take the light that reaches their own spot, and not one average for the whole room. */
export const room = { lo: { value: new THREE.Vector3() }, hi: { value: new THREE.Vector3() }, eye: { value: new THREE.Vector3() }, on: { value: 0 } }
const OLD = THREE.ShaderChunk.envmap_physical_pars_fragment
const swap = (s: string, a: string, b: string) => { if (!s.includes(a)) throw new Error('This version of three.js lights rooms differently'); return s.replace(a, b) }
let s = swap(OLD, '#ifdef USE_ENVMAP', `#ifdef USE_ENVMAP
	uniform vec3 roomLo, roomHi, roomEye; uniform float roomOn;
	// Where a line from this spot meets the walls, seen from the middle of the room.
	vec3 fromHere( const in vec3 dir, const in float much ) {
		if ( roomOn < .5 ) return dir;
		vec3 at = cameraPosition + ( vec4( - vViewPosition, 0. ) * viewMatrix ).xyz, off = max( roomLo - at, at - roomHi );
		float near = much * ( 1. - smoothstep( .15, .6, max( off.x, max( off.y, off.z ) ) ) );
		if ( near <= 0. ) return dir;
		at = clamp( at, roomLo + .02, roomHi - .02 );
		vec3 d = mix( dir, vec3( 1e-4 ), vec3( lessThan( abs( dir ), vec3( 1e-4 ) ) ) ), far = max( ( roomLo - at ) / d, ( roomHi - at ) / d );
		return normalize( mix( dir, normalize( at + d * min( far.x, min( far.y, far.z ) ) - roomEye ), near ) );
	}`)
s = swap(s, 'envMapRotation * worldNormal', 'envMapRotation * fromHere( worldNormal, .6 )')
// The picture of the room is small, so even a mirror shows it softly and never in blocks.
s = swap(s, 'envMapRotation * reflectVec, roughness', 'envMapRotation * fromHere( reflectVec, 1. ), max( roughness, .2 * roomOn )')
THREE.ShaderChunk.envmap_physical_pars_fragment = s
THREE.MeshStandardMaterial.prototype.onBeforeCompile = function (q) { Object.assign(q.uniforms, { roomLo: room.lo, roomHi: room.hi, roomEye: room.eye, roomOn: room.on }) }
/** Runs something with the room's own light set aside. */
export const plainly = <T,>(f: () => T): T => { const o = room.on.value; room.on.value = 0; try { return f() } finally { room.on.value = o } }
/** How bright a room is, from six pictures looking out from its middle. Very bright spots, such as the sky, count for little. */
export function meter(r: THREE.WebGLRenderer, t: THREE.WebGLCubeRenderTarget) {
  const n = t.width, b = new Uint16Array(n * n * 4), H = THREE.DataUtils.fromHalfFloat; let sum = 0, k = 0
  for (let f = 0; f < 6; f++) { r.readRenderTargetPixels(t, 0, 0, n, n, b, f); for (let i = 0; i < b.length; i += 4 * 7) { sum += Math.log(Math.min(1.2, Math.max(.004, H(b[i]) * .3 + H(b[i + 1]) * .59 + H(b[i + 2]) * .11))); k++ } }
  return Math.exp(sum / k)
}
/** The grain of the corner shading turned a little further each time, so it blends away in a still picture. */
export function grains(t: THREE.DataTexture, n = 8) {
  return Array.from({ length: n }, (_, k) => { if (!k) return t
    const d = t.image.data as Uint8Array, o = new Uint8Array(d.length), a = k * 2.39996, c = Math.cos(a), s = Math.sin(a)
    for (let i = 0; i < d.length; i += 4) { const x = d[i] / 127.5 - 1, y = d[i + 1] / 127.5 - 1; o[i] = Math.round((x * c - y * s + 1) * 127.5); o[i + 1] = Math.round((x * s + y * c + 1) * 127.5); o[i + 2] = d[i + 2]; o[i + 3] = d[i + 3] }
    const q = new THREE.DataTexture(o, t.image.width, t.image.height); q.wrapS = q.wrapT = THREE.RepeatWrapping; q.needsUpdate = true; return q })
}
