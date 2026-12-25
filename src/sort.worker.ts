// Sorts a home's surfaces for ray tracing, away from the page so that the page never stops.
import { BufferAttribute, BufferGeometry } from 'three'
import { MeshBVH, type MeshBVHOptions } from 'three-mesh-bvh'

onmessage = ({ data }: MessageEvent<{ index: Uint32Array | null; position: Float32Array; options: MeshBVHOptions }>) => {
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(data.position, 3)); if (data.index) g.setIndex(new BufferAttribute(data.index, 1))
  const s = MeshBVH.serialize(new MeshBVH(g, data.options), { cloneBuffers: false }) as unknown as { roots: ArrayBuffer[]; index: unknown; indirectBuffer?: { buffer: ArrayBuffer } }
  ;(postMessage as (m: unknown, t: Transferable[]) => void)(s, [...s.roots, ...(s.indirectBuffer ? [s.indirectBuffer.buffer] : [])])
}
