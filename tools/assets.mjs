// Turns downloaded Poly Haven (CC0) sources into small, tintable textures and compact models.
// usage: node tools/assets.mjs <download folder>
import sharp from 'sharp'
import fs from 'fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { textureCompress, dedup, prune, weld, simplify } from '@gltf-transform/functions'
const dl = process.argv[2]
const T = { laminate_floor_02: ['planks', 1, 1], herringbone_parquet: ['herring', 1, 1], smooth_concrete_floor: ['concrete', 0, .35], marble_01: ['stone', .4, .7], terrazzo_tiles: ['terrazzo', 0, 1.1], large_floor_tiles_02: ['tile', 0, .45], white_oak_veneer: ['oak', 1, 1], walnut_veneer: ['walnut', 1, 1], rough_linen: ['linen', 0, 1.6], velour_velvet: ['velvet', 0, 1], brown_leather: ['leather', 0, .8], poly_wool_herringbone: ['wool', 0, 1.2], painted_plaster_wall: ['plaster', 0, .15] }
await Promise.all(Object.entries(T).map(async ([src, [name, chroma, contrast]]) => {
  const { data, info } = await sharp(`${dl}/t/${src}_diff.jpg`).resize(1024, 1024).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const m = [0, 0, 0], n = data.length / 3
  for (let i = 0; i < data.length; i++) m[i % 3] += data[i] / n
  // Divide out the average colour so the app can tint every material to any swatch.
  for (let i = 0; i < data.length; i += 3) {
    const r = [0, 1, 2].map(c => data[i + c] / m[c]), l = (r[0] + r[1] + r[2]) / 3
    for (let c = 0; c < 3; c++) data[i + c] = Math.max(0, Math.min(255, 200 * (1 + (l + (r[c] - l) * chroma - 1) * contrast)))
  }
  await sharp(data, { raw: info }).webp({ quality: 74 }).toFile(`src/assets/tex/${name}_d.webp`)
  await sharp(`${dl}/t/${src}_nor.jpg`).resize(1024, 1024).webp({ quality: 72 }).toFile(`src/assets/tex/${name}_n.webp`)
  await sharp(`${dl}/t/${src}_rough.jpg`).resize(512, 512).webp({ quality: 65 }).toFile(`src/assets/tex/${name}_r.webp`)
}))
fs.copyFileSync(`${dl}/h/kloofendal_48d_partly_cloudy_puresky.hdr`, 'src/assets/sky.hdr')
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const M = 'modern_arm_chair_01 mid_century_lounge_chair modern_coffee_table_01 coffee_table_round_01 side_table_01 modern_wooden_cabinet wooden_table_02 modern_ceiling_lamp_01 ceramic_vase_01 ceramic_vase_03 drawer_cabinet steel_frame_shelves_03 desk_lamp_arm_01 wall_clock potted_plant_01 potted_plant_02'.split(' ')
await Promise.all(M.map(async n => {
  const doc = await io.read(`${dl}/m/${n}/${n}.gltf`)
  await doc.transform(dedup(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [768, 768], quality: 74 }))
  await io.write(`src/assets/models/${n}.glb`, doc)
}))
