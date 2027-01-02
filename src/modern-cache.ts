import type * as THREE from 'three'
/** Shapes are kept for reuse, up to a few hundred, so changing theme or size again costs nothing. */
const kept = new Map<string, THREE.BufferGeometry>()
export function capped(k: string, make: () => THREE.BufferGeometry) { let g = kept.get(k); if (g) { kept.delete(k); kept.set(k, g); return g } g = make(); kept.set(k, g); if (kept.size > 400) { const [q, v] = kept.entries().next().value!; kept.delete(q); v.dispose() } return g }
