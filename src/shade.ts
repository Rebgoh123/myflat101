/**
 * A quicker way to tell whether a lamp or window reaches a point, for the light in photos and inside.
 * The ray tracer looks for the nearest thing in the whole home and reads everything about it. Here it is enough to know that something solid stands in between,
 * so the search ends at the first one and never goes past the lamp. Glass, sheer curtains and leaves still go the careful way, so the light comes out the same.
 */
const BLOCK = `
	// 0: nothing in between, 1: something solid, 2: something see-through, look closer
	int quickBlock( vec3 from, vec3 way, float far ) {

		int ptr = 0, seen = 0;
		uint stack[ BVH_STACK_DEPTH ];
		stack[ 0 ] = 0u;
		while ( ptr > - 1 && ptr < BVH_STACK_DEPTH ) {

			uint node = stack[ ptr ];
			ptr --;
			float near;
			if ( ! intersectsBVHNodeBounds( from, way, bvh.bvhBounds, node, near ) || near > far ) continue;
			uvec2 info = uTexelFetch1D( bvh.bvhContents, node ).xy;
			if ( bool( info.x & 0xffff0000u ) ) {

				for ( uint i = info.y, l = info.y + ( info.x & 0x0000ffffu ); i < l; i ++ ) {

					uvec3 k = uTexelFetch1D( bvh.index, i ).xyz;
					vec3 bary, norm;
					float dist, side;
					if ( intersectsTriangle( from, way, texelFetch1D( bvh.position, k.x ).rgb, texelFetch1D( bvh.position, k.y ).rgb, texelFetch1D( bvh.position, k.z ).rgb, bary, norm, dist, side ) && dist < far ) {

						uint m = uTexelFetch1D( materialIndexAttribute, k.x ).r * 45u;
						vec4 a = texelFetch1D( materials, m + 13u ), b = texelFetch1D( materials, m + 14u );
						if ( texelFetch1D( materials, m + 2u ).g > 0.0 || a.b != 0.0 || b.g == 0.0 || b.a != 0.0 || ( int( b.b ) & 4 ) != 0 ) seen = 2;
						else if ( a.a == 0.0 || side != a.a ) { seen = 1; ptr = - 2; break; }

					}

				}

			} else {

				bool ahead = way[ info.x & 0x0000ffffu ] >= 0.0;
				stack[ ++ ptr ] = ahead ? info.y : node + 1u;
				stack[ ++ ptr ] = ahead ? node + 1u : info.y;

			}

		}
		return seen;

	}
`
/** Call once for each ray tracer, before its first picture. If the library ever changes, it is left as it came. */
export function quickShade(pt: unknown) {
  const m = (pt as { _pathTracer?: { material?: { fragmentShader: string } } })._pathTracer?.material, s = m?.fragmentShader, head = 'bool attenuateHit(', first = 'color = vec3( 1.0 );', at = s?.indexOf(head) ?? -1, on = at < 0 ? -1 : s!.indexOf(first, at)
  if (!s || on < 0 || on - at > 1200 || !s.includes('index * 45u') || !s.includes('m.side = s13.a') || !s.includes('m.transparent = bool( s14.a )')) { console.warn('Following light the slower way'); return }
  m!.fragmentShader = s.slice(0, at) + BLOCK + s.slice(at, on) + first + ' int quick = quickBlock( ray.origin, ray.direction, rayDist ); if ( quick != 2 ) return quick == 1;' + s.slice(on + first.length)
}
