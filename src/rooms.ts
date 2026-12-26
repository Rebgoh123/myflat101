// Works out what each room probably is, so a person only has to correct the odd one.
import { analyse, dist, faceAt, inside, type Face, type Graph, type Level, type RoomType } from './model'
/** What a person can say a room is, with the name it gets. */
export const USES: [string, RoomType, string][] = [['livdin', 'living', 'Living and dining'], ['living', 'living', 'Living room'], ['dining', 'dining', 'Dining'], ['main', 'bedroom', 'Main bedroom'], ['bed', 'bedroom', 'Bedroom'], ['kitchen', 'kitchen', 'Kitchen'], ['bath', 'bath', 'Bathroom'], ['study', 'study', 'Study'], ['yard', 'utility', 'Service yard'], ['balcony', 'balcony', 'Balcony'], ['shelter', 'other', 'Bomb shelter'], ['store', 'other', 'Store room'], ['', 'other', 'Something else']]
export const useOf = (r: { name: string; type: RoomType }) => r.type === 'other' ? /shelter|bomb/i.test(r.name) ? 'shelter' : /store/i.test(r.name) ? 'store' : '' : r.type === 'living' ? /din/i.test(r.name) ? 'livdin' : 'living' : r.type === 'bedroom' ? /main|master/i.test(r.name) ? 'main' : 'bed' : r.type === 'utility' ? 'yard' : r.type
export const unnamed = (r: { name: string; type: RoomType }) => r.type === 'other' && /^(New room|Room)( \d+)?$/.test(r.name)
/** Gives a room a use, and a name no other room has. */
export function call(L: Level, id: string, use: string, name?: string) {
  const r = L.rooms.find(r => r.id === id), u = USES.find(u => u[0] === use); if (!r || !u) return; r.type = u[1]
  const base = name ?? (use ? u[2] : 'Room'), taken = new Set(L.rooms.filter(q => q.id !== id).map(q => q.name)); let n = base, k = 2; while (taken.has(n)) n = `${base} ${k++}`; r.name = n
}
type Said = { use: string; name?: string; /** Where the words that say so are. */ at: { x: number; y: number } }
/** What the words printed inside one area say it is. More than one answer means that rooms run into each other. */
function said(L: Level, f: Face): Said[] {
  const U = L.underlay; if (!U?.words) return []; const W = U.words.map(w => ({ ...w, x: U.x + w.x * U.w, y: U.y + w.y * U.h })).filter(w => inside(w, f.poly)), out: Said[] = [], find = (r: RegExp) => W.filter(w => r.test(w.t)), add = (use: string, w: Said['at'], name?: string) => { out.push({ use, at: { x: w.x, y: w.y }, ...(name ? { name } : {}) }) }
  const lord = find(/^(MAIN|MASTER)$/)
  for (const w of [...find(/^(BEDROOM|BEDRM)$/), ...find(/^ROOM$/).filter(w => w.n)]) { const main = lord.some(m => Math.hypot(m.x - w.x, m.y - w.y) < 90); add(main ? 'main' : 'bed', w, !main && w.n ? 'Bedroom ' + w.n : undefined) }
  if (lord[0] && !out.length) add('main', lord[0])
  const k = find(/^KITCHEN$/)[0]; if (k) add('kitchen', k)
  const both = find(/^LIVING\/DINING$/)[0], l = find(/^LIVING$/)[0], d = find(/^DINING$/)[0]; if (both || (l && d)) add('livdin', both ?? l); else if (l) add('living', l); else if (d) add('dining', d)
  const wc = find(/^(WC|W\.C\.|TOILET)$/)[0], b = find(/^(BATH|BATHROOM|BATH\/WC|SHOWER)$/)[0]; if (wc || b) { const n = (wc ?? b)!.n; add('bath', (b ?? wc)!, n ? 'Bath ' + n : undefined) }
  const one = (r: RegExp, use: string) => { const w = find(r)[0]; if (w) add(use, w) }; one(/^(YARD|SERVICE|UTILITY|LAUNDRY)$/, 'yard'); one(/^(SHELTER|HOUSEHOLD|HOLD)$/, 'shelter'); one(/^STORE$/, 'store'); one(/^STUDY$/, 'study'); one(/^BALCONY$/, 'balcony')
  return out
}
/** Can this room still be given a name by the plan? Baths found by their toilets only have a working name. */
const free = (r: { name: string; type: RoomType }) => unnamed(r) || (r.type === 'bath' && /^Bath \d+$/.test(r.name))
/** Names rooms by what is printed in them. An open kitchen first becomes an area of its own. Returns how many were read. */
export function readNames(L: Level, syncRooms: (l: Level) => void, split: (l: Level, f: Face, apart: [Said['at'], Said['at']]) => string | null): number {
  const LIVE = ['livdin', 'living', 'dining']
  for (const f of analyse(L).faces) { const S = said(L, f), k = S.find(s => s.use === 'kitchen'), l = S.find(s => LIVE.includes(s.use)); if (k && l && f.room && free(f.room) && split(L, f, [k.at, l.at])) syncRooms(L) }
  // Every home has a living room: where only DINING could be read, the two share a space.
  const lone = !(L.underlay?.words ?? []).some(w => /^LIVING/.test(w.t))
  let n = 0; const todo = analyse(L).faces.flatMap(f => { const S = said(L, f); return f.room && free(f.room) && S.length ? [{ id: f.room.id, s: S.find(s => LIVE.includes(s.use)) ?? S[0] }] : [] })
  for (const t of todo) L.rooms.find(r => r.id === t.id)!.name = 'Room'; for (const t of todo) { call(L, t.id, lone && t.s.use === 'dining' ? 'livdin' : t.s.use, t.s.name); n++ } return n
}
export function guess(L: Level, g: Graph): Map<string, string> {
  const out = new Map<string, string>(), F = g.faces.filter(f => f.room), left = new Set(F.filter(f => unnamed(f.room!))), say = (f: Face | undefined, u: string) => { if (f && left.delete(f)) out.set(f.room!.id, u) }, m2 = (f: Face) => f.area / 1e4
  const next = new Map<Face, Set<Face>>(), wins = new Map<Face, number>(); for (const f of F) { next.set(f, new Set()); wins.set(f, 0) }
  for (const o of L.openings) {
    const w = L.walls.find(w => w.id === o.wall); if (!w) continue; const n = dist(w.a, w.b) || 1, u = { x: (w.b.x - w.a.x) / n, y: (w.b.y - w.a.y) / n }, c = { x: w.a.x + u.x * o.at, y: w.a.y + u.y * o.at }, [a, b] = [1, -1].map(k => faceAt(g, { x: c.x - u.y * k * (w.t / 2 + 8), y: c.y + u.x * k * (w.t / 2 + 8) }))
    if (o.kind === 'window') { for (const f of [a, b]) if (f && wins.has(f)) wins.set(f, wins.get(f)! + 1) } else if (a && b && a !== b) { next.get(a)?.add(b); next.get(b)?.add(a) }
  }
  // Some drawings show no windows at all, so then size alone has to do.
  const blind = !L.openings.some(o => o.kind === 'window')
  const thick = (f: Face) => { let all = 0, hard = 0; f.poly.forEach((a, i) => { const b = f.poly[(i + 1) % f.poly.length], l = dist(a, b), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; all += l; if (g.edges.some(e => e.wall.fixed && dist(e.a, e.b) > 1 && near(mid, e.a, e.b))) hard += l }); return hard / (all || 1) }
  const near = (p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => { const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2, t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2)); return Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y)) < 4 }
  for (const f of F) if (L.items.some(i => i.kind === 'toilet' && faceAt(g, i) === f)) say(f, 'bath')
  for (const f of [...left]) if (m2(f) > 1.4 && m2(f) < 7 && !wins.get(f) && thick(f) > .7) say(f, 'shelter')
  const bath = (f: Face) => out.get(f.room!.id) === 'bath' || f.room!.type === 'bath', big = [...left].sort((a, b) => b.area - a.area)[0], has = (t: RoomType) => F.some(f => f.room!.type === t); if (big && !has('living')) say(big, m2(big) > 20 ? 'livdin' : 'living')
  // The kitchen is the one with a small yard behind it, or the one that is open to the living room.
  const live = F.find(f => f === big || f.room!.type === 'living'), small = (f: Face) => m2(f) < 6.5, yards = (f: Face) => [...next.get(f)!].filter(q => left.has(q) && small(q) && next.get(q)!.size === 1)
  if (!has('kitchen')) { const C = [...left].filter(f => m2(f) >= 3.5 && m2(f) < 20), open = (f: Face) => L.openings.some(o => o.kind === 'gap' && live && next.get(f)!.has(live) && touches(L, g, o, f, live)), k = C.filter(f => yards(f).length).sort((a, b) => +open(b) - +open(a))[0] ?? C.filter(open)[0] ?? (C.length > 2 ? C.filter(f => !blind || m2(f) >= 6.5).sort((a, b) => a.area - b.area)[0] : undefined); if (k) { const Y = yards(k); say(k, 'kitchen'); for (const y of Y) say(y, 'yard') } }
  const beds = [...left].filter(f => m2(f) >= 6.5 && (wins.get(f) || blind || !live)).sort((a, b) => +[...next.get(b)!].some(bath) - +[...next.get(a)!].some(bath) || b.area - a.area)
  beds.forEach((f, i) => say(f, i || F.some(f => useOf(f.room!) === 'main') ? 'bed' : 'main')); if (blind && !F.some(bath)) for (const f of [...left].filter(f => m2(f) > 2.4 && m2(f) < 6).sort((a, b) => b.area - a.area).slice(0, 2)) say(f, 'bath')
  for (const f of [...left]) say(f, 'store'); return out
}
function touches(L: Level, g: Graph, o: Level['openings'][number], f: Face, live: Face) { const w = L.walls.find(w => w.id === o.wall)!, n = dist(w.a, w.b) || 1, u = { x: (w.b.x - w.a.x) / n, y: (w.b.y - w.a.y) / n }, c = { x: w.a.x + u.x * o.at, y: w.a.y + u.y * o.at }, S = [1, -1].map(k => faceAt(g, { x: c.x - u.y * k * (w.t / 2 + 8), y: c.y + u.x * k * (w.t / 2 + 8) })); return S.includes(f) && S.includes(live) }
