import type { BufferGeometry } from 'three'
import { MeshBVH, type MeshBVHOptions } from 'three-mesh-bvh'
import Sorter from './sort.worker?worker&inline'

/** Prepares surfaces for ray tracing in the background. Where a browser does not allow that, it happens here instead. */
export const sorter = {
  async generate(g: BufferGeometry, { onProgress: _, ...options }: MeshBVHOptions): Promise<MeshBVH> {
    let w: Worker | undefined
    try {
      w = new Sorter(); const s = await new Promise((ok, no) => { const t = setTimeout(() => no(new Error('slow')), 20000); w!.onmessage = e => { clearTimeout(t); ok(e.data) }; w!.onerror = e => { clearTimeout(t); no(new Error(e.message)) }; w!.postMessage({ index: g.index?.array ?? null, position: g.attributes.position.array, options }) })
      return MeshBVH.deserialize(s as Parameters<typeof MeshBVH.deserialize>[0], g, { setIndex: false })
    } catch (e) { console.warn('Sorting on the page instead', e); return new MeshBVH(g, options) } finally { w?.terminate() }
  },
}
