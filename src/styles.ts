import type { Palette } from './model'
const s = (id: string, name: string, note: string, wall: string, floor: string, floorKind: Palette['floorKind'], wet: string, wetKind: Palette['wetKind'], wood: string, fabric: string, accent: string, stone: string, metal: string, door: string): Palette =>
  ({ id, name, note, wall, floor, floorKind, wet, wetKind, wood, fabric, accent, stone, metal, door })
export const STYLES: Palette[] = [
  s('calm', 'Calm grey', 'White, oak and concrete-look tile', '#f4f3f1', '#cbc9c5', 'slab', '#cbc9c5', 'slab', '#b28d69', '#85878a', '#c4a888', '#dedcd8', '#1b1c1e', '#8f6243'),
  s('quiet', 'Quiet oak', 'Pale oak, linen and soft clay', '#f1eee8', '#c9a67c', 'wood', '#d8d3c9', 'tile', '#c39a6b', '#d9d2c5', '#a8674a', '#e6e2da', '#4a4845', '#d6b48a'),
  s('scandi', 'Nordic light', 'White walls, birch and slate blue', '#f7f7f5', '#dcc3a0', 'wood', '#e4e6e6', 'tile', '#dcbc92', '#aeb7bd', '#4c6a85', '#f0f0ee', '#2d2f33', '#f4f3f0'),
  s('black', 'Black oak', 'Dark timber, warm white and brass', '#ece7df', '#8a5f42', 'wood', '#5b5d60', 'tile', '#2e2a27', '#8d8880', '#b08d4c', '#3a3b3e', '#b5924f', '#2e2a27'),
  s('gallery', 'Gallery', 'Concrete, white and one strong red', '#f6f6f6', '#b9b8b5', 'concrete', '#d5d5d4', 'terrazzo', '#eceae6', '#6b6e73', '#c2352b', '#dededc', '#8d9094', '#f0f0f0'),
  s('loft', 'Loft', 'Tan leather, walnut and steel', '#dcd8d2', '#8c8a86', 'concrete', '#77787a', 'concrete', '#77502f', '#a5683c', '#40464d', '#8b8b89', '#26282b', '#3b3d40'),
  s('peranakan', 'Straits', 'Jade, teak and patterned terrazzo', '#f3efe4', '#a8693d', 'herringbone', '#cfe0d6', 'terrazzo', '#8a5230', '#2f7f6e', '#d98a8f', '#e9efe9', '#b48a48', '#2f7f6e'),
  s('mid', 'Mid-century', 'Walnut, mustard and forest', '#f2ede2', '#9d6a42', 'herringbone', '#d9d4c6', 'terrazzo', '#7d4e2d', '#35584a', '#d09a2e', '#e8e3d7', '#a88748', '#7d4e2d'),
  s('resort', 'Resort', 'Light stone, teak and sage', '#f5f2ea', '#ddd5c7', 'marble', '#d2cabb', 'marble', '#a87647', '#ebe5d8', '#7f9478', '#e4dccd', '#8f7a57', '#b98a5b'),
]
export const SWATCHES = ['#f4f2ee', '#d9d2c5', '#c39a6b', '#8a5230', '#2e2a27', '#8d9094', '#aeb7bd', '#4c6a85', '#1f3a5f', '#2f7f6e', '#7f9478', '#35584a', '#d09a2e', '#a8674a', '#c2352b', '#d98a8f']
