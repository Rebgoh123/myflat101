import * as THREE from 'three'
/** A shape from its points, its picture places and, if it has them, its triangles and the way each point faces. */
export function shapeOf(pos: number[], uv: number[], ix?: number[], nor?: number[]) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (ix) g.setIndex(ix); if (!nor) g.computeVertexNormals(); return g
}
/** The triangles of a sheet with `rows` × `across` squares, its first point being number `from`. */
export function weave(ix: number[], rows: number, across: number, from = 0) { for (let j = 0; j < rows; j++) for (let i = 0; i < across; i++) { const a = from + j * (across + 1) + i, b = a + across + 1; ix.push(a, b, a + 1, a + 1, b, b + 1) } }
