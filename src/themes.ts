import { DEF, type Role } from './catalog'
import { STYLES } from './styles'
import type { Doc, Item, Palette } from './model'

/** Themes for suggested furniture. Each one has its own colours, fabrics and kinds of pieces; where things stand stays the same. */
type Dress = Partial<Pick<Item, 'kind' | 'w' | 'd' | 'h' | 'elev' | 'color' | 'color2' | 'color3' | 'fabric' | 'fleck' | 'grain' | 'bay'>>
export type Theme = { id: string; name: string; note: string; /** Its colours in a few words. */ tones?: string; pal: Palette; dress: Record<string, Dress>; /** Pieces this theme does without. */ without?: string }
const pal = (id: string, over: Partial<Palette> = {}): Palette => ({ ...STYLES.find(s => s.id === id)!, ...over })
/** Every size of sofa or bed in one go. */
const all = (kinds: string, d: Dress) => Object.fromEntries(kinds.split(' ').map(k => [k, d]))
const SOFA = 'sofa2 sofa3 sofaL', BED = 'bedK bedQ bedS', KIT = 'base sink hob upper tall'
export const THEMES: Theme[] = [
  { id: 'modern', name: 'Modern', note: 'Grey, oak and black', tones: 'Light grey and oak', pal: pal('calm'), dress: {} },
  { id: 'japandi', name: 'Japandi', note: 'Pale wood, linen, low and calm', tones: 'Cream and pale wood', pal: pal('quiet'), dress: {
    ...all(SOFA, { fabric: 'linen', color: '#ddd3c0', color2: '#c39a6b', color3: '#a4968a' }), armchair: { fabric: 'boucle', color: '#e2d8c4', color2: '#c39a6b' }, coffee: { color: '#d6b48a' }, coffeeR: { color: '#e6e2da', color2: '#b28d69' }, tvunit: { color: '#c9a67c' },
    rug: { fabric: 'wool', color: '#e4ddcf', color2: '#cdbfa8' }, table: { kind: 'tableC', color: '#c9a67c' }, chair: { kind: 'chairR', color: '#e2d8c4', color2: '#c39a6b' }, barlight: { kind: 'bells' }, pendant: { color: '#e8e5df' }, vase: { color: '#a8674a' }, plant: { color: '#e8e5df' },
    ...all(BED, { color: '#ddd3c0', color2: '#a4968a' }), builtin: { color: '#e6dfd2', color2: '#c39a6b', bay: 'left' }, curtain: { color: '#ddd3c0' }, blind: { color: '#c9a67c' }, art: { color: '#a4968a' } } },
  { id: 'minimal', name: 'Minimalist', note: 'White, plain and only what you need', tones: 'All white', pal: pal('calm', { id: 'minimal', name: 'Minimalist', wall: '#f8f7f5', floor: '#e6e3de', floorKind: 'slab', wet: '#e6e3de', wetKind: 'slab', wood: '#e3d5c0', fabric: '#e9e6e0', accent: '#c9c5be', stone: '#f0eeea', metal: '#c9c7c3', door: '#f4f3f0' }), without: 'rug rugR tray pampas bookstack art sideboard armchair plant board soap', dress: {
    ...all(SOFA, { fabric: 'linen', color: '#e9e6e0', color2: '#e3d5c0', color3: '#dcd8d1' }), coffee: { kind: 'coffeeR', w: 75, d: 75, elev: 0, color: '#f4f3f0', color2: '#e3d5c0' }, coffeeR: { color: '#f4f3f0', color2: '#e3d5c0' }, tvunit: { color: '#e3d5c0' }, table: { color: '#f4f3f0', color2: '#f4f3f0', grain: false }, chair: { fabric: 'linen', color: '#e9e6e0', color2: '#e3d5c0' }, barlight: { kind: 'pendant', color: '#f0eeea' },
    ...all(BED, { color: '#f4f3f0', color2: '#dcd8d1' }), builtin: { color: '#f4f3f0', color2: '#e3d5c0', bay: 'none' }, ...all(KIT, { color: '#f4f3f0', color2: '#f0eeea', grain: false }), curtain: { color: '#f4f3f0' }, task: { fabric: 'linen', color: '#eceae4', color2: '#c9c7c3' }, night: { color: '#f4f3f0', grain: false } } },
  { id: 'wabi', name: 'Wabi-sabi', note: 'Earthy plaster, raw wood and pottery', tones: 'Clay and dark wood', pal: pal('quiet', { id: 'wabi', name: 'Wabi-sabi', wall: '#d8cbb9', floor: '#a99d8d', floorKind: 'concrete', wet: '#a99d8d', wetKind: 'concrete', wood: '#7a5f49', fabric: '#b3a390', accent: '#8a5a41', stone: '#b5a996', metal: '#3b3632', door: '#7a5f49', skirt: '#d8cbb9' }), dress: {
    ...all(SOFA, { fabric: 'boucle', color: '#cdbfa8', color2: '#5b4636', color3: '#8a5a41' }), armchair: { fabric: 'wool', color: '#a88a66', fleck: '#4e3a28', color2: '#5b4636' }, coffee: { color: '#5b4636' }, coffeeR: { color: '#b5a996', color2: '#5b4636' }, tvunit: { color: '#7a5f49' }, rug: { fabric: 'wool', color: '#cdbfa8', color2: '#a4968a', fleck: '#93836b' },
    table: { kind: 'tableC', color: '#7a5f49' }, chair: { kind: 'chairR', color: '#b3a390', color2: '#5b4636' }, barlight: { kind: 'bells', color: '#a8876a' }, pendant: { color: '#b5a996' }, vase: { color: '#8a5a41' }, pampas: { color: '#9a8570', color2: '#cdb48c' }, plant: { color: '#8a6a52' },
    ...all(BED, { color: '#d6c8b4', color2: '#8a6a52' }), builtin: { color: '#cbbca7', color2: '#7a5f49', bay: 'left' }, ...all('base sink hob tall', { color: '#7a5f49', color2: '#b5a996' }), upper: { color: '#cbbca7', color2: '#7a5f49', grain: false }, curtain: { color: '#cdbfa8' }, blind: { color: '#7a5f49' }, art: { color: '#a08468' } } },
  { id: 'scandi', name: 'Scandinavian', note: 'White, birch and soft blue', tones: 'White and soft blue', pal: pal('scandi'), dress: {
    ...all(SOFA, { fabric: 'wool', color: '#8ea3b8', fleck: '#4d6076', color2: '#dcbc92', color3: '#f0f0ee' }), armchair: { fabric: 'wool', color: '#dcdad6', color2: '#dcbc92' }, coffee: { kind: 'coffeeR', w: 80, d: 80, elev: 0, color: '#efeeeb', color2: '#dcbc92' }, coffeeR: { color: '#efeeeb', color2: '#dcbc92' }, tvunit: { color: '#dcbc92' },
    rug: { fabric: 'wool', color: '#f0eee8', color2: '#aeb7bd' }, table: { color: '#efeeeb', color2: '#dcbc92', grain: false }, chair: { fabric: 'wool', color: '#a9b4bc', color2: '#dcbc92' }, barlight: { kind: 'pendant', color: '#4c6a85' }, plant: { color: '#e8e5df' },
    ...all(BED, { color: '#eceae4', color2: '#6f8bb0' }), builtin: { color: '#efeeeb', color2: '#dcbc92', bay: 'none' }, ...all(KIT, { color: '#efeeeb', color2: '#dcc3a0', grain: false }), curtain: { color: '#f0f0ee' }, art: { color: '#4c6a85' } } },
  { id: 'hotel', name: 'Hotel', note: 'Dark wood, velvet and brass', tones: 'Charcoal and brass', pal: pal('black', { fabric: '#4a4c50' }), dress: {
    ...all(SOFA, { fabric: 'velvet', color: '#4a4c50', color2: '#b5924f', color3: '#c9b38f' }), armchair: { fabric: 'velvet', color: '#1f5a47', color2: '#2e2a27' }, coffee: { kind: 'coffeeR', w: 80, d: 80, elev: 0, color: '#3a3b3e', color2: '#a88748' }, coffeeR: { color: '#3a3b3e', color2: '#a88748' }, tvunit: { color: '#2e2a27' },
    rug: { fabric: 'wool', color: '#cdbfa8', color2: '#4b4b4d' }, table: { color: '#2e2a27', color2: '#a88748' }, chair: { fabric: 'velvet', color: '#c9b38f', color2: '#2e2a27' }, barlight: { color2: '#a88748' }, pendant: { color: '#a88748' }, vase: { color: '#2a2a2b' }, plant: { color: '#3a3b3e' },
    bedQ: { kind: 'bedU', h: DEF.bedU.h, color: '#eceae4', color2: '#4a4c50' }, bedK: { fabric: 'velvet', color: '#d8d2c8', color2: '#1f5a47' }, bedS: { fabric: 'velvet', color: '#d8d2c8', color2: '#1f5a47' }, builtin: { color: '#4a3f37', color2: '#b5924f', bay: 'none' }, ...all(KIT, { color: '#2e2a27', color2: '#e6e2da' }), curtain: { color: '#4b4b4d' }, blind: { color: '#4a3527' }, mirror: { color: '#a88748' } } },
  { id: 'luxury', name: 'Luxury', note: 'Marble, brass and dark walnut', tones: 'Marble white and brass', pal: pal('resort', { id: 'luxury', name: 'Luxury', wall: '#efe9e0', floor: '#ebe7e0', floorKind: 'marble', wet: '#e6e2da', wetKind: 'marble', wood: '#5b4030', fabric: '#e6ddcf', accent: '#24483f', stone: '#f0ede8', metal: '#b5924f', door: '#5b4030' }), dress: {
    ...all(SOFA, { fabric: 'velvet', color: '#e2d8c8', color2: '#b5924f', color3: '#24483f' }), armchair: { fabric: 'velvet', color: '#24483f', color2: '#4a3426' }, coffee: { kind: 'coffeeR', w: 85, d: 85, elev: 0, color: '#f0ede8', color2: '#b5924f' }, coffeeR: { color: '#f0ede8', color2: '#b5924f' }, tvunit: { color: '#5b4030' },
    rug: { fabric: 'wool', color: '#e9e2d6', color2: '#b8a98f' }, table: { color: '#f0ede8', color2: '#4a3426', grain: false }, chair: { fabric: 'velvet', color: '#24483f', color2: '#4a3426' }, barlight: { color2: '#b5924f' }, pendant: { color: '#b5924f' }, vase: { color: '#b5924f' }, plant: { color: '#f0ede8' },
    bedQ: { kind: 'bedU', h: DEF.bedU.h, color: '#f1ede6', color2: '#d8cbb5' }, bedK: { fabric: 'velvet', color: '#f1ede6', color2: '#b8a98f' }, bedS: { fabric: 'velvet', color: '#f1ede6', color2: '#b8a98f' }, builtin: { color: '#e9e2d6', color2: '#b5924f', bay: 'none' }, ...all('base sink hob tall', { color: '#5b4030', color2: '#f0ede8' }), upper: { color: '#e9e2d6', color2: '#b5924f', grain: false }, curtain: { color: '#e2d8c8' }, blind: { color: '#5b4030' }, mirror: { color: '#b5924f' }, art: { color: '#b5924f' } } },
  { id: 'industrial', name: 'Industrial', note: 'Leather, walnut and steel', tones: 'Rust and steel grey', pal: pal('loft'), dress: {
    ...all(SOFA, { fabric: 'leather', color: '#6e3b24', color2: '#26282b', color3: '#40464d' }), armchair: { kind: 'lounge', w: 72, d: 80, h: 92, color: '#1d1c1c' }, coffee: { color: '#4a3527' }, coffeeR: { color: '#8b8b89', color2: '#26282b' }, tvunit: { color: '#4a3527' },
    rug: { fabric: 'wool', color: '#4a4a4c', color2: '#2e2f31', fleck: '#151516' }, table: { color: '#77502f', color2: '#1b1c1e' }, chair: { fabric: 'leather', color: '#1d1c1c', color2: '#1b1c1e' }, pendant: { color: '#2a2a2b' }, vase: { color: '#2a2a2b' }, plant: { color: '#3a3b3e' },
    ...all(BED, { color: '#b5b2ad', color2: '#93522a' }), builtin: { color: '#4b4b4d', color2: '#77502f', bay: 'right' }, ...all(KIT, { color: '#4b4b4d', color2: '#8b8b89', grain: false }), upper: { color: '#77502f', color2: '#1b1c1e' }, curtain: { color: '#77757a' }, blind: { color: '#2a2a2b' }, mirror: { color: '#1b1c1e' }, art: { color: '#26282b' } } },
  { id: 'mid', name: 'Mid-century', note: 'Walnut, mustard and forest green', tones: 'Walnut and green', pal: pal('mid'), dress: {
    ...all(SOFA, { fabric: 'velvet', color: '#33503f', color2: '#7d4e2d', color3: '#c3923c' }), armchair: { fabric: 'wool', color: '#b98526', color2: '#77502f' }, coffee: { color: '#77502f' }, coffeeR: { color: '#e8e3d7', color2: '#77502f' }, tvunit: { color: '#77502f' },
    rug: { fabric: 'wool', color: '#e4ddcf', color2: '#c3923c' }, table: { color: '#77502f', color2: '#77502f' }, chair: { fabric: 'linen', color: '#c3923c', color2: '#77502f' }, barlight: { kind: 'bells', color: '#d09a2e' }, pendant: { color: '#a88748' }, vase: { color: '#b56f4f' },
    ...all(BED, { color: '#e4ddcf', color2: '#33503f' }), builtin: { color: '#efe8da', color2: '#77502f', bay: 'left' }, ...all('base sink hob', { color: '#7f9478', color2: '#e6e2da', grain: false }), curtain: { color: '#d8cba8' }, blind: { color: '#77502f' } } },
]
/** One theme's furniture in another theme's colours. */
export function mixed(shape: Theme, tone: Theme): Theme {
  if (shape === tone) return shape
  const dress: Record<string, Dress> = {}; for (const k of new Set([...Object.keys(shape.dress), ...Object.keys(tone.dress)])) { const { color: _a, color2: _b, color3: _c, fleck: _d, grain: _e, ...form } = shape.dress[k] ?? {}, { color, color2, color3, fleck, grain } = tone.dress[k] ?? {}; dress[k] = { ...form, ...Object.fromEntries(Object.entries({ color, color2, color3, grain, ...(form.fabric === 'wool' ? { fleck } : {}) }).filter(e => e[1] !== undefined)) } }
  return { id: `${shape.id}+${tone.id}`, name: `${shape.name} in ${tone.name} colours`, note: '', pal: tone.pal, dress, without: shape.without }
}
export const themeOf = (p: Palette) => { const [a, b] = (p.theme ?? '').split('+').map(id => THEMES.find(t => t.id === id)); return a && b ? mixed(a, b) : a }
/** Changes suggested pieces to suit a theme. A swapped piece never takes more floor than the one it replaces, so doors and walkways stay clear. */
export const dressed = (items: Item[], t: Theme | undefined, H: number): Item[] => !t ? items : items.filter(i => !t.without?.split(' ').includes(i.kind)).map(i => {
  const { kind = i.kind, ...o } = t.dress[i.kind] ?? {}, it = { ...i, ...o, kind }; if (kind === i.kind) return it
  const was = DEF[i.kind], d = DEF[kind]; if (d.lamp) Object.assign(it, { w: d.w, d: d.d, h: d.h, elev: H - d.h }); else if (!o.w) { it.w = i.w * Math.min(1, d.w / was.w); it.d = i.d * Math.min(1, d.d / was.d); it.h = o.h ?? d.h }
  return it
})
const FURNITURE = ['wood', 'fabric', 'accent', 'stone', 'metal'] as const
/** The colours of the home before a theme was tried, so another one can start from the same place. */
export type Before = { style: Palette; rooms: Record<string, Pick<Doc['levels'][0]['rooms'][0], 'style' | 'wall' | 'floor' | 'floorKind'>> }
export const before = (d: Doc): Before => ({ style: d.style, rooms: Object.fromEntries(d.levels.flatMap(l => l.rooms).map(({ id, style, wall, floor, floorKind }) => [id, { style, wall, floor, floorKind }])) })
/** Has anyone chosen walls or floors here already? */
export const chosen = (b: Before, room: string | null) => room ? Object.values(b.rooms[room] ?? {}).some(Boolean) : !(b.style.id === STYLES[0].id || b.style.theme && b.style.id !== 'custom') || Object.values(b.rooms).some(r => Object.values(r).some(Boolean))
/** Puts a theme's colours on the whole home or one room. Without `shell` the walls, floors and doors keep theirs. */
export function recolour(d: Doc, b: Before, t: Theme, shell: boolean, room: string | null) {
  const mix = (p: Palette): Palette => shell ? { ...t.pal, theme: t.id } : { ...p, ...Object.fromEntries(FURNITURE.map(k => [k, t.pal[k]])), id: 'custom', name: p.name, theme: t.id }
  const set = (o: object, k: string, v: unknown) => { if (v === undefined) delete (o as Record<string, unknown>)[k]; else (o as Record<string, unknown>)[k] = v }
  if (!room) d.style = mix(b.style)
  for (const r of d.levels.flatMap(l => l.rooms)) { const w = b.rooms[r.id]; if (!w || (room && r.id !== room)) continue; for (const k of ['wall', 'floor', 'floorKind'] as const) set(r, k, shell ? undefined : w[k]); set(r, 'style', room ? mix(w.style ?? b.style) : w.style && !shell ? mix(w.style) : undefined) }
}
/** Built and fixed pieces keep the colour they have now, even when they were only following the home's colours. */
export function hold(i: Item, p: Palette) { const d = DEF[i.kind], own = (r: Role) => (FURNITURE as readonly string[]).includes(r) ? p[r as 'wood'] : undefined; if (!i.color && own(d.main)) i.color = own(d.main); if (!i.color2 && own(d.second)) i.color2 = own(d.second) }
