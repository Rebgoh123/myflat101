// Works out layouts away from the page, so that the page never stops.
import { DEF } from './catalog'
import { cover } from './builtins'
import { joined } from './furnish'
import { arrange, layouts, learnt, type Layout } from './layouts'
import { analyse, faceAt, type Level } from './model'
import { THEMES } from './themes'

/** The same rooms once more with the bomb shelter cover in place, as they are when the layout is chosen. */
function covered(start: Level, { plan, turned, join }: Layout) {
  const L = { ...start, ...plan }, g = analyse(L), faces = g.faces.filter(f => f.room && f.room.type !== 'other'), base = { ...L, items: L.items.filter(i => !!i.lock || (i.kind === 'boxup' || i.kind === 'made') && !(i.auto && faces.some(f => f === faceAt(g, i)))) }, hid = cover(base, g, faces, () => THEMES[0].pal, THEMES[0]); joined.room = join ?? null
  try { for (const f of faces) { const mine = base.items.filter(i => f === faceAt(g, i)); if (hid?.face === f) mine.push(hid.it); arrange({ ...base, items: mine }, f, mine, turned) } } finally { joined.room = null }
}

onmessage = async ({ data }: MessageEvent<{ start: Level; defs: typeof DEF }>) => { try { Object.assign(DEF, data.defs); const seen = new Set<string>(); const all: Layout[] = []; for await (const one of layouts(data.start)) { postMessage({ one }); if (!all.length) covered(data.start, one); all.push(one); postMessage({ rooms: learnt(seen) }) } postMessage({ end: true }); for (const one of all) { covered(data.start, one); postMessage({ rooms: learnt(seen) }) } postMessage({ done: true }) } catch (e) { postMessage({ bad: String(e) }) } }
