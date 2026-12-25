// Packs the simulated beds small. usage: node tools/beds.mjs <folder with bedK.glb bedQ.glb bedS.glb>
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { quantize, weld, prune, dedup } from '@gltf-transform/functions'
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
for (const n of ['bedK', 'bedQ', 'bedS']) { const d = await io.read(`${process.argv[2]}/${n}.glb`); await d.transform(dedup(), weld(), quantize({ pattern: /^(POSITION|NORMAL)$/, quantizePosition: 13, quantizeNormal: 8 }), prune()); await io.write(`src/assets/models/${n}.glb`, d); console.log(n, d.getRoot().listNodes().map(x => x.getName()).join(' ')) }
