/** The fabric library, and which parts of the scanned pieces can take a new colour. Colours only: nothing here needs 3D. */
export type Cloth = 'linen' | 'boucle' | 'velvet' | 'wool' | 'leather'
/** Name, main colour, and a second thread for two-tone weaves. */
export type Swatch = [string, string, string?]
export const CLOTHS: [Cloth, string, Swatch[]][] = [
  ['linen', 'Fabric', [['Chalk', '#eceae4'], ['Oat', '#ddd3c0'], ['Sand', '#c6b497'], ['Taupe', '#9c8f86'], ['Stone', '#b5b2ad'], ['Fog', '#a9b4bc'], ['Slate', '#5d646b'], ['Denim', '#6f8bb0', '#3e5677'], ['Navy', '#2b4560'], ['Ink', '#23262b'], ['Sage', '#8f9f86'], ['Olive', '#6b6b47'], ['Forest', '#33503f'], ['Clay', '#b56f4f'], ['Ochre', '#c3923c']]],
  ['boucle', 'Boucle', [['Ivory', '#efebe2'], ['Cream', '#e2d8c4'], ['Dove', '#b9b6b1'], ['Mushroom', '#a4968a'], ['Cloud', '#d9d6d0', '#8f8a84'], ['Pepper', '#cfccc6', '#2c2b2d'], ['Ash', '#8a8a8a', '#4a4a4c'], ['Charcoal', '#4b4b4d'], ['Moss', '#7d8664', '#4b5238'], ['Teal', '#3f6a68', '#1f3a3c'], ['Caramel', '#a9743f', '#6e4522'], ['Rust', '#9e4f30'], ['Blush', '#d3b0a4'], ['Sky', '#a7b8c9', '#6b7f95'], ['Midnight', '#2d3a4f']]],
  ['velvet', 'Velvet', [['Pearl', '#d8d2c8'], ['Champagne', '#c9b38f'], ['Silver', '#a3a6aa'], ['Graphite', '#4a4c50'], ['Black', '#1f1f21'], ['Emerald', '#1f5a47'], ['Bottle', '#24443a'], ['Peacock', '#1f5a6b'], ['Royal', '#2d4a86'], ['Navy', '#1f2f4c'], ['Plum', '#5b3350'], ['Rose', '#b9808a'], ['Terracotta', '#a5553a'], ['Mustard', '#b98526'], ['Cocoa', '#5e4133']]],
  ['wool', 'Wool', [['Natural', '#e4ddcf'], ['Oatmeal', '#cdbfa8', '#93836b'], ['Salt and pepper', '#dcdad6', '#3a3a3c'], ['Light grey', '#bdbdbb'], ['Mid grey', '#87898b'], ['Dark grey', '#4c4e51'], ['Tweed brown', '#a88a66', '#4e3a28'], ['Camel', '#b98d57'], ['Heather blue', '#8ea3b8', '#4d6076'], ['Indigo', '#34456a'], ['Lichen', '#a3a883', '#626746'], ['Pine', '#3b5546'], ['Wine', '#6d2b33'], ['Rust fleck', '#b0623c', '#5d2f1c'], ['Black fleck', '#4a4a4c', '#151516']]],
  ['leather', 'Leather', [['White', '#e9e6e0'], ['Bone', '#d6cab6'], ['Tan', '#b27a48'], ['Cognac', '#93522a'], ['Chestnut', '#6e3b24'], ['Chocolate', '#432c22'], ['Black', '#1d1c1c'], ['Smoke', '#77757a'], ['Taupe', '#93867a'], ['Olive', '#59593d'], ['Racing green', '#26403a'], ['Navy', '#27364d'], ['Oxblood', '#5a2426'], ['Blush', '#c9a090'], ['Sand', '#c4a880']]],
]
export const clothOf = (color?: string, fleck?: string, cloth?: string) => { for (const [k, n, S] of CLOTHS) if (k === cloth) return { type: n, name: S.find(s => s[1] === color && s[2] === fleck)?.[0] ?? 'Your own colour' }; return null }
/** Pieces with a cover, and the cloth they come in. */
export const COVERED: Record<string, Cloth> = { sofa2: 'linen', sofa3: 'linen', sofaL: 'linen', armchair: 'leather', lounge: 'leather', chair: 'linen', stool: 'linen', bedK: 'linen', bedQ: 'linen', bedS: 'linen', task: 'linen', rug: 'wool', rugR: 'wool' }

/** Hue 0 to 360, saturation and brightness 0 to 1 of a scanned pixel. */
type Test = (h: number, s: number, v: number) => boolean
export type Part = { label: string; now: string; is: Test; /** Only this material of the scan. */ mat?: string; /** Swap the whole cover for a cloth. */ cover?: boolean }
const wood: Test = (h, s, v) => h > 8 && h < 55 && s > .22 && v > .06, rest: Test = (h, s, v) => !wood(h, s, v), any: Test = () => true
export const PARTS3D: Record<string, [Part, Part?]> = {
  modern_arm_chair_01: [{ label: 'Cover', now: '#1b1b1b', is: any, mat: 'pillow', cover: true }, { label: 'Wood colour', now: '#8a5c37', is: any, mat: 'legs' }],
  mid_century_lounge_chair: [{ label: 'Leather colour', now: '#4e2f28', is: (h, s, v) => (h < 50 || h > 340) && s > .3 && s < .535 && v < .45 }, { label: 'Wood colour', now: '#734a24', is: (h, s) => h < 50 && s >= .535 }],
  coffee_table_round_01: [{ label: 'Top colour', now: '#c4c9dc', is: (_, __, v) => v > .5 }, { label: 'Base colour', now: '#262626', is: (_, __, v) => v <= .5 }],
  desk_lamp_arm_01: [{ label: 'Lamp colour', now: '#ef5a12', is: (h, s) => h < 40 && s > .5 }],
  drawer_cabinet: [{ label: 'Wood colour', now: '#ad8455', is: wood }, { label: 'Frame colour', now: '#2a2a34', is: (h, s, v) => !wood(h, s, v) && v < .5 }],
  modern_ceiling_lamp_01: [{ label: 'Shade colour', now: '#e8e5df', is: (_, s, v) => v > .72 && s < .15 }],
  modern_coffee_table_01: [{ label: 'Wood colour', now: '#a2713c', is: any }],
  modern_wooden_cabinet: [{ label: 'Wood colour', now: '#3e2415', is: (h, s, v) => h < 50 && s > .25 && v < .52 && v > .04 }],
  potted_plant_02: [{ label: 'Pot colour', now: '#b26c4b', is: (h, s, v) => h < 30 && s > .3 && v > .35, mat: 'pot' }],
  ceramic_vase_01: [{ label: 'Colour', now: '#d6d3cc', is: any }], ceramic_vase_03: [{ label: 'Colour', now: '#e2cfc7', is: any }],
  side_table_01: [{ label: 'Wood colour', now: '#99652f', is: wood }, { label: 'Metal colour', now: '#33343a', is: rest }],
  steel_frame_shelves_03: [{ label: 'Wood colour', now: '#7a5434', is: wood }, { label: 'Frame colour', now: '#232325', is: rest }],
  wall_clock: [{ label: 'Frame colour', now: '#a9b9c9', is: (h, s) => h > 170 && h < 260 && s > .08 }],
  wooden_table_02: [{ label: 'Wood colour', now: '#7c4122', is: any }],
}
