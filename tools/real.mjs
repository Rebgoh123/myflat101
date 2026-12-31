// Shrinks real-product models from Amazon Berkeley Objects (CC BY 4.0) for the app: smaller pictures, same shape, front facing forward, standing on the floor.
// usage: node tools/real.mjs <folder with name.glb files>
import fs from 'fs'; import sharp from 'sharp'
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { textureCompress, dedup, prune, weld } from '@gltf-transform/functions'
// Two of the woods are photographed far more orange than they are in a room.
const CALM = { sideboard: { saturation: .42, brightness: .95 }, dining: { saturation: .85 } }
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), dir = process.argv[2]
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.glb'))) { const d = await io.read(`${dir}/${f}`); await d.transform(dedup(), prune(), weld(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 80, slots: /baseColor|normal/ }), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 72, slots: /metallicRoughness|occlusion|emissive/ })); const calm = CALM[f.replace('.glb', '')]; if (calm) for (const m of d.getRoot().listMaterials()) { const t = m.getBaseColorTexture(); if (t) t.setImage(new Uint8Array(await sharp(Buffer.from(t.getImage())).modulate(calm).webp({ quality: 82 }).toBuffer())) }
  const to = `src/assets/models/real_${f}`; await io.write(to, d); console.log(f, (fs.statSync(to).size / 1e6).toFixed(2), 'MB') }
