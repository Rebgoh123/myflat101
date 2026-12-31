// Shrinks real-product models from Amazon Berkeley Objects (CC BY 4.0) for the app: smaller pictures, fewer triangles, front facing forward, standing on the floor.
// usage: node tools/real.mjs <folder with name.glb files>
import fs from 'fs'; import sharp from 'sharp'; import { MeshoptSimplifier } from 'meshoptimizer'
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { textureCompress, dedup, prune, weld, compactPrimitive } from '@gltf-transform/functions'
// Some of the woods are photographed far more orange than they are in a room.
const CALM = { sideboard: { saturation: .42, brightness: .95 }, dining: { saturation: .85 }, desk: { saturation: .62, brightness: .92 }, bedside: { saturation: .68 }, chest: { saturation: .78 } }
// The heaviest shapes, and how many thousand triangles they keep.
const KEEP = { lsofa: 26, lowsofa: 15, armchair: 13, wishbone: 11, office: 17, platbed: 14, padbed: 26, bedside: 9, roundtable: 7, desk: 9, tablelamp: 11, dome: 10, chest: 12 }
/** The lamp comes with a coil of cable beside it, which would make it twice as wide. Any loose part that reaches out that far goes. */
const cable = d => { for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const a = p.getAttribute('POSITION').getArray(), ix = p.getIndices().getArray(), at = new Map(), up = [], root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }, id = new Int32Array(a.length / 3)
  for (let i = 0; i < id.length; i++) { const k = [0, 1, 2].map(j => a[i * 3 + j].toFixed(4)).join(); if (!at.has(k)) { at.set(k, up.length); up.push(up.length) } id[i] = at.get(k) }
  for (let i = 0; i < ix.length; i += 3) for (const j of [1, 2]) up[root(id[ix[i + j]])] = root(id[ix[i]])
  const far = new Set(); for (let i = 0; i < id.length; i++) if (Math.hypot(a[i * 3], a[i * 3 + 2]) > .16) far.add(root(id[i]))
  p.getIndices().setArray(new Uint32Array([...ix].filter((_, i) => !far.has(root(id[ix[i - i % 3]])))))
  // The shade becomes a part of its own, so it can glow in the evening.
  const low = new Map(); for (let i = 0; i < id.length; i++) { const r = root(id[i]); low.set(r, Math.min(low.get(r) ?? 9, a[i * 3 + 1])) }
  const now = p.getIndices().getArray(), side = up => new Uint32Array([...now].filter((_, i) => low.get(root(id[now[i - i % 3]])) > .15 === up)), q = p.clone(), t = p.getMaterial().clone().setName('shade'); q.setIndices(p.getIndices().clone().setArray(side(true))).setMaterial(t); p.getIndices().setArray(side(false)); m.addPrimitive(q); return } }
/** Fewer triangles, keeping the way each surface faces, so flat tops stay flat and smooth. */
const thin = (d, share) => { for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const f = n => new Float32Array(p.getAttribute(n).getArray()), ix = new Uint32Array(p.getIndices().getArray()), [out] = MeshoptSimplifier.simplifyWithAttributes(ix, f('POSITION'), 3, f('NORMAL'), 3, [.6, .6, .6], null, Math.floor(ix.length * share / 3) * 3, .01); p.getIndices().setArray(out) } }
/** A shorter cord for our ceilings. The shade keeps its shape. */
const cord = d => { for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const a = p.getAttribute('POSITION'), q = [0, 0, 0], top = -.06, low = -1.05, cut = .55; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, q); if (q[1] >= top) q[1] -= cut; else if (q[1] > low) { const k = (q[1] - low) / (top - low); q[1] = low + k * (top - low - cut) } a.setElement(i, q) } } }
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), dir = process.argv[2]; await MeshoptSimplifier.ready; MeshoptSimplifier.useExperimentalFeatures = true
const tris = d => d.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((s, p) => s + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0)
await Promise.all(fs.readdirSync(dir).filter(f => f.endsWith('.glb')).map(async f => { const n = f.replace('.glb', ''), d = await io.read(`${dir}/${f}`); await d.transform(dedup(), weld()); if (n === 'tablelamp') cable(d); if (n === 'dome') cord(d)
  const from = tris(d), keep = KEEP[n] * 1000; if (keep && from > keep) thin(d, keep / from)
  for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) compactPrimitive(p)
  await d.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 80, slots: /baseColor|normal/ }), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 72, slots: /metallicRoughness|occlusion|emissive/ }))
  for (const m of d.getRoot().listMaterials()) { const t = m.getBaseColorTexture(); if (m.getAlphaMode() === 'BLEND') m.setAlphaMode('OPAQUE'); if (CALM[n] && t) t.setImage(new Uint8Array(await sharp(Buffer.from(t.getImage())).modulate(CALM[n]).webp({ quality: 82 }).toBuffer())) }
  const to = `src/assets/models/real_${f}`; await io.write(to, d); console.log(f, from, '->', Math.round(tris(d)), 'triangles', (fs.statSync(to).size / 1e6).toFixed(2), 'MB') }))
