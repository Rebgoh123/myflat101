import type { BufferGeometry, WebGLRenderer } from 'three'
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
/**
 * The ray tracer keeps every copy it makes of a home on its way to the graphics chip: hundreds of MB that are never read again.
 * `merged` lets go of the separate pieces once they are one, and `sent` of the rest once the chip has its own copy.
 * A changed home is prepared from the start, so nothing here is needed later.
 */
export const slim = {
  /** The ray tracer works out the same fine speckle for each of its two halves, in one go. It is made once here, and both use it. */
  speckle(Mat: new () => any) {
    const m = new Mat(), t = m.uniforms?.stratifiedOffsetTexture?.value, P = t && Object.getPrototypeOf(t), made = t?.image; m.dispose(); if (!made?.data || typeof P.update !== 'function' || P.shared) return
    const old = P.update; P.shared = true; P.update = function (this: any) { if (this.size !== t.size || this.channels !== t.channels) return old.call(this); this.image.width = made.width; this.image.height = made.height; this.image.data = made.data; this.format = t.format; this.needsUpdate = true }
  },
  merged(pt: any) { pt?._generator?.staticGeometryGenerator?._intermediateGeometry?.clear() },
  /** Packs the home for the graphics chip layer by layer with a breath in between. The ray tracer would do it all in one go, so its own turn is skipped once. */
  async pack(pt: any, b: MeshBVH, g: BufferGeometry, rest: () => Promise<void>) {
    const m = pt?._pathTracer?.material, A = m?.attributesArray, T = g.attributes, L = [T.normal, T.tangent, T.uv, T.color]; if (!m?.bvh || !m.materialIndexAttribute || A?._textures?.length !== 4 || !T.materialIndex || L.some(a => a?.count !== T.position.count)) return
    m.bvh.updateFrom(b); await rest(); A._textures[0].updateFrom(T.normal); const { width, height } = A._textures[0].image; Object.assign(A.image, { width, height, depth: 4, data: new Float32Array(width * height * 16) }); await rest()
    for (const [i, a] of L.entries()) { A.updateAttribute(i, a); /* Packed, so neither copy is read again. */ A._textures[i].image.data = null; (a as { array: unknown }).array = new Float32Array(0); await rest() } m.materialIndexAttribute.updateFrom(T.materialIndex); await rest()
    for (const o of [m.bvh, A, m.materialIndexAttribute]) o.updateFrom = () => { delete o.updateFrom }
  },
  async sent(pt: any, r: WebGLRenderer, rest: () => Promise<void>) {
    const m = pt?._pathTracer?.material; if (!m?.bvh?.position || !m.attributesArray || !m.materialIndexAttribute) return
    for (const t of m.attributesArray._textures ?? []) t.image.data = null
    for (const t of [m.bvh.index, m.bvh.position, m.bvh.bvhBounds, m.bvh.bvhContents, m.attributesArray, m.materialIndexAttribute]) { if (!t.image?.data) continue; r.initTexture(t); await rest(); t.image.data = null }
    m.bvh._cachedIndexAttr = null; pt._generator = new pt._generator.constructor()
  },
}
