import type { Item, Slab } from './model'
/** Worktops, with the colours each is usually sold in. */
export const TOPS: { id: Slab; name: string; note: string; tones: [string, string][] }[] = [
  { id: 'sintered', name: 'Sintered stone', note: 'Matt, and takes heat and scratches well', tones: [['Grey', '#77736e'], ['Warm white', '#e6e1d8'], ['Sand', '#c9bca8'], ['Charcoal', '#3d3d3f'], ['Black', '#222224']] },
  { id: 'quartz', name: 'Quartz', note: 'Smooth, with fine specks', tones: [['White', '#ecebe7'], ['Cream', '#e2d9c8'], ['Light grey', '#bdbcb8'], ['Grey', '#85837f'], ['Black', '#2a2a2c']] },
  { id: 'marble', name: 'Marble', note: 'Veined and polished', tones: [['White', '#f0eeea'], ['Cream', '#e8dcc8'], ['Grey', '#b9b8b6'], ['Green', '#38504a'], ['Black', '#26262a']] },
  { id: 'granite', name: 'Granite', note: 'Polished, with bold grains', tones: [['White', '#d8d5cf'], ['Grey', '#8d8a86'], ['Brown', '#6d5546'], ['Black', '#2b2b2d']] },
  { id: 'wood', name: 'Solid wood', note: 'Warm; needs oiling', tones: [['Oak', '#b88f64'], ['Pale oak', '#d2b48e'], ['Teak', '#96653c'], ['Walnut', '#6b4630']] }]
/** Pieces whose top can be picked. Taller ones have a top nobody sees. */
export const topped = (i: Pick<Item, 'kind' | 'h'>) => ['counter', 'base', 'sink', 'hob', 'gas', 'island', 'vanity'].includes(i.kind) || i.kind === 'made' && i.h <= 130
export const topName = (i: Pick<Item, 'slab' | 'slabc' | 'kind' | 'h'>) => { const t = topped(i) && TOPS.find(t => t.id === i.slab), c = t && t.tones.find(q => q[1] === i.slabc)?.[0]; return t ? `${t.name} top${c ? `, ${c.toLowerCase()}` : i.slabc ? ` ${i.slabc}` : ''}` : '' }
