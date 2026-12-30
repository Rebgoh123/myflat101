import type { Doc, Item } from './model'
/** A piece the person is thinking of buying: its real size, before or after it is tried in the home. Kept with the home. */
export type Want = { id: string; name: string; kind: string; w: number; d: number; h: number; /** A corner sofa's long seat, as you face it. */ side?: 'left' | 'right'; price?: string; link?: string }
export const MOST = 1000, LEAST = 3
/** The piece being dragged from the list. Browsers do not tell the plan what is over it until it is dropped. */
export const held: { id: string } = { id: '' }

const text = (v: unknown, n: number) => typeof v === 'string' || typeof v === 'number' ? String(v).replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, n) : ''
const web = (v: unknown) => { const s = text(v, 500); return /^https?:\/\/[^\s"<>]+$/i.test(s) ? s : undefined }
const size = (v: unknown) => { const n = typeof v === 'number' ? v : parseFloat(text(v, 20).replace(/,(?=\d{3})/g, '').replace(',', '.')); return n >= LEAST && n <= MOST ? Math.round(n * 10) / 10 : 0 }
/** Only what a list may hold, whatever a file says. */
export const cleanWants = (v: unknown): Want[] | undefined => {
  if (!Array.isArray(v)) return; const seen = new Set<string>(), out: Want[] = []
  for (const o of v.slice(0, 300)) { const w = size(o?.w), d = size(o?.d), h = size(o?.h), id = text(o?.id, 40), kind = text(o?.kind, 48); if (!w || !d || !h || !id || !kind || seen.has(id)) continue; seen.add(id); const price = text(o.price, 30), link = web(o.link); out.push({ id, kind, name: text(o.name, 60) || 'Piece', w, d, h, ...(o.side === 'left' || o.side === 'right' ? { side: o.side } : {}), ...(price ? { price } : {}), ...(link ? { link } : {}) }) }
  return out.length ? out : undefined
}
/** Reads a size the way shops write it: "234 x 99 x 87 cm", "L76 x D87 x H100", "2340 x 990 mm", "W 80" D 35"". Everything comes back in cm. */
export function readSize(raw: string): { w: number; d: number; h?: number; rest: string } | null {
  const s = raw.replace(/(\d),(?=\d{3}\b)/g, '$1'), N = String.raw`(\d+(?:\.\d+)?)`, U = String.raw`\s*(?:cm|mm|m\b|inches|inch|in\b|"|″|”)?\s*`, got: Record<string, number> = {}; let cut = ''
  const plain = new RegExp(N + U + '[x×*]' + `\\s*${N}` + U + `(?:[x×*]\\s*${N}` + U + ')?', 'i').exec(s)
  if (plain) { got.w = +plain[1]; got.d = +plain[2]; if (plain[3]) got.h = +plain[3]; cut = plain[0] }
  else {
    const before = [...s.matchAll(new RegExp(String.raw`(?:^|[^a-z])(width|depth|height|length|[wdhl])\s*[:=]?\s*` + N, 'gi'))].map(m => [m[1], m[2], m[0]]), after = [...s.matchAll(new RegExp(N + U + String.raw`(width|depth|height|length|[wdhl])(?![a-z])`, 'gi'))].map(m => [m[2], m[1], m[0]]), all = after.length > before.length ? after : before
    const by: Record<string, number> = {}; for (const [k, v] of all) by[k[0].toLowerCase()] ??= +v; if (all.length < 2) return null
    // Many shops write length, width and height, where the width is front to back.
    if (by.l && by.w && !by.d) { got.w = by.l; got.d = by.w } else { got.w = by.w ?? by.l; got.d = by.d ?? (by.w ? by.l : 0) } if (by.h) got.h = by.h
    const a = s.indexOf(all[0][2]), z = all[all.length - 1][2]; cut = s.slice(a, s.lastIndexOf(z) + z.length)
  }
  if (!got.w || !got.d) return null
  const big = Math.max(got.w, got.d, got.h ?? 0), k = /\d\s*mm\b/i.test(s) ? .1 : /\d\s*cm\b/i.test(s) ? 1 : /\d\s*(?:"|″|”|in\b|inch)/i.test(s) ? 2.54 : /\d\s*m\b/i.test(s) || big < 8 ? 100 : big > 700 ? .1 : 1, r = (n: number) => Math.round(n * k * 10) / 10
  if ([got.w, got.d, got.h ?? 50].some(n => n * k < LEAST || n * k > MOST)) return null
  return { w: r(got.w), d: r(got.d), ...(got.h ? { h: r(got.h) } : {}), rest: s.replace(cut, ' ').replace(/\b(?:cm|mm|size|dimensions?|\(cm\))\b|[():,–-]+\s*$/gi, ' ').replace(/\(\s*\)/g, ' ').replace(/\s+/g, ' ').trim() }
}

const HEAD = ['Name', 'Type', 'Width (cm)', 'Depth (cm)', 'Height (cm)', 'Price', 'Link', 'Room', 'Does it fit?']
/** Rows for a spreadsheet. A leading sign would make a sheet run the cell as a sum, so it is turned into words. */
const cell = (v: unknown) => { const t = String(v ?? '').replace(/[\t\r\n]+/g, ' '); return /^[=+\-@]/.test(t) ? "'" + t : t }
export const toSheet = (rows: (Want & { type: string; room?: string; fits?: string })[]) => [HEAD, ...rows.map(r => [r.name, r.type, r.w, r.d, r.h, r.price, r.link, r.room, r.fits])].map(r => r.map(cell).join('\t')).join('\n')
const split = (t: string) => { // Rows of a sheet as copied (tabs), or of a CSV file.
  const by = t.includes('\t') ? '\t' : ',', out: string[][] = [[]]; let c = '', q = false
  for (let i = 0; i < t.length; i++) { const x = t[i]; if (q) { if (x === '"') { if (t[i + 1] === '"') { c += x; i++ } else q = false } else c += x } else if (x === '"' && !c) q = true; else if (x === by) { out[out.length - 1].push(c); c = '' } else if (x === '\n' || x === '\r') { if (x === '\r' && t[i + 1] === '\n') i++; out[out.length - 1].push(c); c = ''; out.push([]) } else c += x }
  out[out.length - 1].push(c); return out.map(r => r.map(v => v.trim().replace(/^'(?=[=+\-@])/, ''))).filter(r => r.some(Boolean))
}
/** Reads rows back from a sheet. Columns are found by their names, in any order; without names they are taken in order. */
export function fromSheet(t: string): { rows: (Omit<Want, 'id' | 'kind'> & { type: string })[]; bad: string[] } {
  const all = split(t.slice(0, 200000)).slice(0, 301), KEYS: [string, RegExp][] = [['name', /name|item|piece|product|furniture/i], ['type', /type|kind|category/i], ['w', /width|^w\b|length|^l\b/i], ['d', /depth|^d\b/i], ['h', /height|^h\b/i], ['price', /price|cost/i], ['link', /link|url|web/i], ['size', /size|dimension/i]], at: Record<string, number> = {}
  const top = all[0] ?? [], named = top.length > 1 && !top.some(c => /^\d/.test(c)) && top.filter(c => KEYS.some(([, r]) => r.test(c))).length > 1
  if (named) top.forEach((c, i) => { const k = KEYS.find(([k, r]) => at[k] === undefined && r.test(c)); if (k) at[k[0]] = i }); else HEAD.slice(0, 7).forEach((_, i) => { at[['name', 'type', 'w', 'd', 'h', 'price', 'link'][i]] = i })
  const rows: (Omit<Want, 'id' | 'kind'> & { type: string })[] = [], bad: string[] = []
  for (const r of named ? all.slice(1) : all) {
    const g = (k: string) => at[k] === undefined ? '' : r[at[k]] ?? '', one = readSize(g('size') || (size(g('w')) && size(g('d')) ? '' : r.join(' '))), w = size(g('w')) || one?.w || 0, d = size(g('d')) || one?.d || 0, h = size(g('h')) || one?.h || 0, name = text(one && !named ? readSize(r[0])?.rest || r[0] : g('name'), 60)
    if (!w || !d) { bad.push(name || r.join(' ').slice(0, 40)); continue }
    const price = text(named || !one ? g('price') : '', 30), link = web(named || !one ? g('link') : ''); rows.push({ name: name || 'Piece', type: named || !one ? text(g('type'), 40) : '', w, d, h, ...(price ? { price } : {}), ...(link ? { link } : {}) })
  }
  return { rows, bad }
}
/** Where a wanted piece stands, if it has been put in the home. */
export const placedOn = (items: Item[], id: string) => items.find(i => i.want === id)
export const wantsOf = (d: Doc | null) => d?.wants ?? []
