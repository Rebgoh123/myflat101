// Reads a floor plan picture, checks the result against the names printed on it, and looks again at another size when the two do not fit.
import { readLengths, type Ink } from './dims'
import { findDB, findToilets, insideOf } from './fixtures'
import { analyse, dist, emptyLevel, faceAt, inside, project, syncRooms, uid, type Edge, type Face, type Graph, type Item, type Level, type Opening, type Wall } from './model'
import { readNames } from './rooms'
import { darker, penGain, readInk, resize, sized, sizeOf, spread, traceWalls } from './trace'
import { hack, offHome, split } from './walls'
import { readWords, type Word } from './words'

/** One reading. Lengths are in cm; words are placed from 0 to 1 across the picture. */
export type Look = { w: number; h: number; walls: Wall[]; openings: Opening[]; wc: Item[]; db: Item[]; words: Word[]; ink?: Ink }
/** Nothing could be measured, so the person is asked for one length. */
export const NO_SCALE = 'scale'

export async function look(src: string, /** Cm across the whole picture, once known. */ wide?: number): Promise<Look | null> {
  const im = await sizeOf(src), first = await readInk(src), d = readLengths(first); if (!d.cmPerPx && !wide) return null
  const from = d.faint ? await darker(src, penGain(first)) : src, ink = d.faint ? await readInk(from) : first, k = d.cmPerPx && !(wide && Math.abs((d.cmPerPx * ink.w) / wide - 1) > .03) ? (d.cmPerPx * ink.w) / im.width : wide! / im.width
  const r = await traceWalls(from, k, d.faint ? d.dims.map(q => { const up = Math.max(1, Math.min(3, k / .62)), z = (n: number) => n * up; return { ...q, c: z(q.c), a: z(q.a), b: z(q.b), box: q.box.map(z) as typeof q.box } }) : undefined, !!d.faint, !!d.faint)
  // Small pictures are read once more at a larger size, where thin lettering and toilets are clearer.
  const big = await readInk(from, Math.max(1, Math.min(3, 2600 / Math.max(im.width, im.height)))); const wc = findToilets(ink, (im.width * k) / ink.w, r.walls)
  // Pale or blurred bowls close up at one size and not at another.
  for (const p of big.w > ink.w * 1.1 ? [big, resize(ink, Math.round((ink.w + big.w) / 2), Math.round((ink.h + big.h) / 2))] : [resize(ink, Math.round(ink.w * .7), Math.round(ink.h * .7))]) for (const i of findToilets(p, (im.width * k) / p.w, r.walls)) if (!wc.some(o => dist(o, i) < 130)) wc.push(i)
  const db = findDB(ink, (im.width * k) / ink.w, r.walls, r.openings)
  for (const b of db) { const not = insideOf(b, r.walls); r.walls = r.walls.filter(w => !not.includes(w.id)); r.openings = r.openings.filter(o => !not.includes(o.wall)) }
  const plain = d.faint ? await readInk(src, big.w / im.width) : big, seen = readWords(plain); if (d.faint) for (const w of readWords({ ...plain, d: plain.d.map(v => Math.min(255, v * 1.5)) })) if (!seen.some(o => Math.abs(o.y - w.y) < plain.h * .015 && Math.abs(o.x - w.x) < plain.w * .04)) seen.push(w)
  return { w: im.width * k, h: im.height * k, walls: r.walls, openings: r.openings, wc, db, words: seen.map(w => ({ ...w, x: w.x / big.w, y: w.y / big.h })), ink }
}

// ---------- does it fit the names on the plan?
const USE: [RegExp, string][] = [[/^(BEDROOM|BEDRM|MAIN|MASTER)$/, 'bed'], [/^(BATH|BATHROOM|BATH\/WC|WC|W\.C\.|TOILET)$/, 'bath'], [/^KITCHEN$/, 'kitchen'], [/^(LIVING|DINING|LIVING\/DINING)$/, 'live'], [/^(SHELTER|HOUSEHOLD|HOLD)$/, 'shelter'], [/^(YARD|SERVICE)$/, 'yard'], [/^STORE$/, 'store']]
type Mark = { use: string; x: number; y: number }
/** One mark for every room that has its name printed, in cm. */
export function marks(words: Word[], w: number, h: number): Mark[] {
  const out: (Mark & { t: string })[] = []; for (const q of words) { const use = USE.find(u => u[0].test(q.t))?.[1]; if (!use) continue; const x = q.x * w, y = q.y * h; if (!out.some(o => o.use === use && Math.abs(o.y - y) < 70 && Math.abs(o.x - x) < 110 || o.use === use && use === 'live')) out.push({ use, x, y, t: q.t }) } return out
}
const LEDGE = /^(LEDGE|AIR-CON|AIRCON)$/
const beside = (g: Graph, e: Edge, gap = 5) => { const m = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }, n = dist(e.a, e.b) || 1, o = e.wall.t / 2 + gap; return [1, -1].map(k => faceAt(g, { x: m.x - ((e.b.y - e.a.y) / n) * o * k, y: m.y + ((e.b.x - e.a.x) / n) * o * k })) }
/** Is a yard's name printed in this area? */
const U0 = (L: Level, f?: Face) => { const U = L.underlay; return !!f && !!U?.words?.some(w => /^(YARD|SERVICE)$/.test(w.t) && inside({ x: U.x + w.x * U.w, y: U.y + w.y * U.h }, f.poly)) }
/** An air-con ledge is outside the home. Its own walls go; the wall it hangs on stays. */
export function noLedges(L: Level, /** Room names have been read, so a room without one can be told apart. */ named = false) {
  let gone = 0
  // Walls that no room touches and that meet no other wall belong to the neighbours, or are scraps of a ledge.
  { const g = analyse(L), whole = named && marks(L.underlay?.words ?? [], L.underlay?.w ?? 1, L.underlay?.h ?? 1).filter(m => faceAt(g, { x: m.x + L.underlay!.x, y: m.y + L.underlay!.y })).length >= Math.max(5, marks(L.underlay?.words ?? [], L.underlay?.w ?? 1, L.underlay?.h ?? 1).length), alone = L.walls.filter(w => { const n = dist(w.a, w.b) || 1; if ((w.fixed || !whole) && L.walls.some(o => o !== w && ([w.a, w.b].some(p => project(p, o.a, o.b).d < 4) || [o.a, o.b].some(p => project(p, w.a, w.b).d < 4)))) return false; for (let m = 2; m < n; m += 6) for (const z of [1, -1]) { const o = (w.t / 2 + 4) * z; if (faceAt(g, { x: w.a.x + ((w.b.x - w.a.x) * m - (w.b.y - w.a.y) * o) / n, y: w.a.y + ((w.b.y - w.a.y) * m + (w.b.x - w.a.x) * o) / n })) return false } return true }); if (g.faces.length > 2 && alone.length) { gone += alone.length; L.walls = L.walls.filter(w => !alone.includes(w)); L.openings = L.openings.filter(o => !alone.some(w => w.id === o.wall)) } }
  // A bathroom opens to a room of the home, never to the outside or to the next bathroom.
  if (named && L.rooms.some(r => r.type === 'living')) { const g = analyse(L), wrong = L.openings.filter(o => o.kind === 'door' && g.edges.some(e => { if (e.wall.id !== o.wall || o.at < e.from || o.at > e.to) return false; const S = beside(g, e), b = S.find(f => f?.room?.type === 'bath'); return !!b && S.every(f => f === b || !f || f.room?.type === 'bath') })); if (wrong.length) { gone += wrong.length; L.openings = L.openings.filter(o => !wrong.includes(o)) } }
  // Nor does a bedroom open to the open air: what looks like a door there is its window.
  if (named && L.rooms.some(r => r.type === 'living')) { const g = analyse(L); for (const o of L.openings) if (o.kind !== 'window' && g.edges.some(e => { if (e.wall.id !== o.wall || o.at < e.from || o.at > e.to) return false; const S = beside(g, e); return S.some(f => f?.room?.type === 'bedroom') && S.some(f => !f) })) { Object.assign(o, { kind: 'window', h: 120, sill: 90 }); gone++ } }
  // One way into a bathroom is enough: a second one, to the yard or the kitchen, is a vent.
  if (named) { const g = analyse(L), extra: Opening[] = []; for (const f of g.faces) { if (f.room?.type !== 'bath') continue; const D = g.edges.filter(e => beside(g, e).includes(f)).flatMap(e => L.openings.filter(o => o.kind === 'door' && o.wall === e.wall.id && o.at > e.from && o.at < e.to).map(o => ({ o, wet: ['utility', 'kitchen'].includes(beside(g, e).find(q => q !== f)?.room?.type ?? '') || (U0(L, beside(g, e).find(q => q !== f)))}))); if (D.some(d => !d.wet)) extra.push(...D.filter(d => d.wet).map(d => d.o)) } if (extra.length) { gone += extra.length; L.openings = L.openings.filter(o => !extra.includes(o)) } }
  // Glass between a bathroom without a door and a room beside it is a folding door.
  if (named) { const g = analyse(L); for (const f of g.faces) { if (f.room?.type !== 'bath') continue; const E = g.edges.filter(e => beside(g, e).includes(f)), on = (e: Edge) => L.openings.filter(o => o.wall === e.wall.id && o.at > e.from && o.at < e.to); if (E.some(e => e.wall.open || on(e).some(o => o.kind !== 'window'))) continue; const o = E.flatMap(e => { const q = beside(g, e).find(q => q !== f); return q && q.area > 2e4 ? on(e).filter(o => o.w > 50 && o.w < 110) : [] })[0]; if (o) { Object.assign(L.openings[L.openings.indexOf(o)], { kind: 'door', h: 210, sill: 0, panels: undefined }); gone++ } } }
  const g = analyse(L), U = L.underlay, W = (U?.words ?? []).map(w => ({ t: w.t, x: U!.x + w.x * U!.w, y: U!.y + w.y * U!.h }))
  const drop = g.faces.filter(f => {
    if (f.area > 6.5e4) return false; const inn = W.filter(w => inside(w, f.poly)); if (inn.some(w => USE.some(u => u[0].test(w.t)))) return false; if (inn.some(w => LEDGE.test(w.t))) return true
    if (!named || L.items.some(i => i.kind === 'toilet' && inside(i, f.poly))) return false
    // No name, no way in but through a bathroom, and a window of a room looks out on it. A yard is reached from the kitchen.
    let way = false, seen = false, cook = false
    for (const e of g.edges) { const S = beside(g, e); if (!S.includes(f)) continue; const other = S.find(q => q !== f); if (other?.room?.type === 'kitchen' || e.wall.open) cook = true; for (const o of L.openings) if (o.wall === e.wall.id && o.at > e.from && o.at < e.to) { if (o.kind !== 'window' && other && other.room?.type !== 'bath') way = true; else if (other) seen = true } }
    return seen && !way && !cook })
  if (!drop.length) return gone
  const cut = g.edges.filter(e => { const S = beside(g, e); return S.some(f => f && drop.includes(f)) && S.every(f => !f || drop.includes(f)) }).map(e => ({ x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2, n: dist(e.a, e.b) })).sort((a, b) => b.n - a.n)
  for (const m of cut) { const w = L.walls.map(w => ({ w, q: project(m, w.a, w.b) })).filter(o => o.q.d < 1.5 && o.q.t > 0 && o.q.t < 1).sort((a, b) => a.q.d - b.q.d)[0]; if (!w) continue; const at = w.q.t * dist(w.w.a, w.w.b), mine = L.openings.filter(o => o.wall === w.w.id && Math.abs(o.at - at) < m.n / 2); L.openings = L.openings.filter(o => !mine.includes(o)); hack(L, w.w.id, at); gone++ }
  syncRooms(L); return gone
}
/** The reading as a home, the way the app will show it. */
export function home(l: Look, words: Word[], wc: Item[]): Level {
  const L: Level = { ...emptyLevel(''), walls: structuredClone(l.walls), openings: structuredClone(l.openings), items: structuredClone(wc), underlay: { src: '', x: 0, y: 0, w: l.w, h: l.h, opacity: 1, visible: false, words } }
  offHome(L); syncRooms(L); noLedges(L); const g = analyse(L); let n = 0; for (const f of g.faces) if (f.room && wc.some(i => faceAt(g, i) === f)) { const r = L.rooms.find(r => r.id === f.room!.id)!; r.type = 'bath'; r.name = 'Bath ' + ++n }
  readNames(L, syncRooms, split); noLedges(L, true); return L
}
/** Points for every named room that stands on its own and can be entered. `full` when nothing is left to want. */
export function judge(l: Look, words: Word[]): { /** How many bedrooms can only be reached through another room. */ through: number; score: number; full: boolean; /** Every named room is there; at most a toilet is missing. */ sound: boolean; /** A bathroom or a shelter seems to have swallowed something. */ big: boolean } {
  const L: Level = { ...emptyLevel(''), walls: l.walls.map(w => ({ ...w, a: { ...w.a }, b: { ...w.b } })), openings: l.openings.map(o => ({ ...o })), items: l.wc, underlay: { src: '', x: 0, y: 0, w: l.w, h: l.h, opacity: 1, visible: false, words } }, M = marks(words, l.w, l.h)
  offHome(L); syncRooms(L); let g = analyse(L); for (const m of M) { const t = m.use === 'kitchen' ? 'kitchen' : m.use === 'bath' ? 'bath' : m.use === 'bed' ? 'bedroom' : m.use === 'live' ? 'living' : '', f = t && faceAt(g, m); if (f && f.room) L.rooms.find(r => r.id === f.room!.id)!.type = t as 'bath' }
  if (noLedges(L, true)) g = analyse(L); const own = new Map<Face, Mark[]>(); let score = 0, bad = 0, soft = 0, big = false
  for (const m of M) { const f = faceAt(g, m); if (!f) { bad++; score -= 10; continue } own.set(f, [...(own.get(f) ?? []), m]) }
  // A door of a room leads into the home, and most rooms are reached from the living room or its passage.
  const way = new Set<Face>(), hall = new Set<Face>(), live = [...own].find(o => o[1].some(m => m.use === 'live'))?.[0]
    // Its name could not be read: the largest space without another name is the living room.
    ?? g.faces.filter(f => f.room && (own.get(f) ?? []).every(m => m.use === 'kitchen')).sort((a, b) => b.area - a.area)[0]
  for (const e of g.edges) if (e.wall.open || L.openings.some(o => o.kind !== 'window' && o.at > e.from && o.at < e.to && o.wall === e.wall.id)) { const S = beside(g, e); if (S[0] && S[1] && S[0] !== S[1]) for (const f of S) { way.add(f!); if (S.includes(live)) hall.add(f!) }
    else if (!e.wall.open && S.some(f => f && own.get(f)?.some(m => ['bed', 'bath', 'shelter'].includes(m.use)))) score -= 4 }
  for (const [f, ms] of own) {
    // An open kitchen shares its space with the living room, and is parted from it later.
    const n = ms.filter(m => m.use !== 'kitchen' || !ms.some(q => q.use === 'live')).length; score += 10 * ms.length; if (n > 1) { score -= 20 * (n - 1); bad++ }
    if (!ms.some(m => m.use === 'live')) { if (way.has(f)) score += 4; else bad++; if (hall.has(f)) score += 3 }
    else if (ms.some(m => m.use === 'kitchen')) score += 7.5 // open to the living room is as good as closed
    if (n === 1 && ms[0].use === 'bath') { if (l.wc.some(i => faceAt(g, i) === f)) score += 1; else soft++ }
  }
  // A bathroom or a shelter as large as a bedroom has swallowed something.
  for (const [f, ms] of own) if (ms.length === 1 && (ms[0].use === 'bath' || ms[0].use === 'shelter') && f.area > 6.2e4) { score -= 4; soft++; big = true }
  const through = [...own].filter(([f, ms]) => ms.some(m => m.use === 'bed') && !hall.has(f)).length
  // A room of its own with a window and a door is a room, even if its name could not be read. Anything else without a name is a leftover.
  const glass = (f: Face) => g.edges.some(e => beside(g, e).includes(f) && L.openings.some(o => o.kind === 'window' && o.wall === e.wall.id && o.at > e.from && o.at < e.to)), rest = g.faces.filter(f => f.room && !own.has(f) && f.area > 1.2e4), rooms = rest.filter(f => f.area > 6e4 && f.area < 2.2e5 && way.has(f) && glass(f)).length, spare = rest.length - rooms; score += rooms * 8 - spare * 3
  return { score, full: M.length >= 5 && !bad && !soft && !spare && !through, sound: M.length >= 5 && !bad && !spare, big, through }
}
type Patch = { wall?: Wall; /** A short return, where the two ends are not quite in line. */ jog?: Wall; ops: Opening[]; /** Both faces of a wall are drawn all along it, so it is one. */ sure?: boolean; /** How far-fetched it is: the most doubtful is dropped first. */ doubt: number }
const flat = (w: Wall) => Math.abs(w.a.y - w.b.y) < 1, tall = (w: Wall) => Math.abs(w.a.x - w.b.x) < 1
/** How much of a line has something drawn along it, from 0 to 1. */
function drawn(l: Look, a: { x: number; y: number }, b: { x: number; y: number }, from = -11, to = 11) {
  const p = l.ink; if (!p) return 0; const K = p.w / l.w, n = dist(a, b) || 1, ux = (b.x - a.x) / n, uy = (b.y - a.y) / n; let k = 0, t = 0
  for (let m = 10; m < n - 10; m += 3) { t++; for (let z = from; z <= to; z++) { const x = Math.round((a.x + ux * m - uy * z) * K), y = Math.round((a.y + uy * m + ux * z) * K); if (x >= 0 && y >= 0 && x < p.w && y < p.h && p.d[y * p.w + x] > 70) { k++; break } } } return t ? k / t : 1
}
const fats = new WeakMap<Ink, Uint8Array>(), wide = (p: Ink, r: number) => { let f = fats.get(p); if (!f) fats.set(p, f = spread(p, r, 45)); return f }
/** Is a door swing drawn in the break from `a` to `b`? */
function swing(l: Look, a: { x: number; y: number }, b: { x: number; y: number }, offs = [0, 6, 12, 18], lifts = [0, 6, 12]): number {
  const p = l.ink; if (!p) return 0; let most = 0; const K = p.w / l.w, R = Math.max(1, Math.round(2 * K)), n = dist(a, b) || 1, ux = (b.x - a.x) / n, uy = (b.y - a.y) / n, fat = wide(p, R), hit = (x: number, y: number) => { x = Math.round(x * K); y = Math.round(y * K); return x >= 0 && y >= 0 && x < p.w && y < p.h && fat[y * p.w + x] === 1 }
  for (const [h, d] of [[a, 1], [b, -1]] as const) for (const side of [1, -1]) for (const off of offs) for (const lift of lifts) for (let r = 62; r <= Math.min(n, 105); r += 2.5) { let k = 0, m = 0; for (let i = 3; i < 23; i++) { const t = (i / 25) * Math.PI / 2, u = d * (off + Math.cos(t) * r), v = side * (lift + Math.sin(t) * r); if (hit(h.x + ux * u - uy * v, h.y + uy * u + ux * v)) k++; const u2 = d * (off + Math.cos(t) * r * .8), v2 = side * (lift + Math.sin(t) * r * .8); if (hit(h.x + ux * u2 - uy * v2, h.y + uy * u2 + ux * v2)) m++ } if (k > 16 && m < 9 && k - m > most) { let leaf = 0, z = 0; for (let u = off + 8; u < off + r - 6; u += 4) { z++; for (let v = -9; v <= 9; v += 2) if (hit(h.x + ux * u * d - uy * v, h.y + uy * u * d + ux * v)) { leaf++; break } } if (leaf < .8 * z) most = k - m } }
  return most
}
/** From 0, a door swing or a wall is drawn right there, to 400, nothing is. An open door leaf has a swing beside it too, but is a line itself. */
function unlikely(l: Look, a: { x: number; y: number }, b: { x: number; y: number }, g: number) { const d = drawn(l, a, b), s = g > 55 && g < 190 && swing(l, a, b) > 0; return s ? /* A swing that lines up only loosely may belong to a door beside this break. */ swing(l, a, b, [0, 6, 12], [0, 6]) > 0 ? 0 : 60 : 400 * (1 - d) }
/** Breaks between walls that a door may fill, and whatever other looks saw that this one did not. */
export function patches(l: Look, others: Look[]): Patch[] {
  // In a wide break the door goes where the least of a wall is drawn.
  const spot = (a: { x: number; y: number }, b: { x: number; y: number }, n: number, w: number) => { if (n < w + 60) return n / 2; let best = n / 2, low = 9; for (let m = w / 2 + 12; m <= n - w / 2 - 12; m += 6) { const q = (t: number) => ({ x: a.x + ((b.x - a.x) * t) / n, y: a.y + ((b.y - a.y) * t) / n }), A = q(m - w / 2), B = q(m + w / 2), v = drawn(l, A, B, -9, -3) + drawn(l, A, B, 3, 9); if (v < low - .05) { low = v; best = m } } return best }
  const out: Patch[] = [], W = l.walls.filter(w => flat(w) || tall(w)), door = (wall: string, at: number, w: number): Opening => ({ id: uid(), wall, kind: 'door', at, w, h: 210, sill: 0 })
  const add = (a: { x: number; y: number }, b: { x: number; y: number }, g: number, doubt: number, sure = false) => { if (out.some(o => o.wall && (near(o.wall.a, a, 6) && near(o.wall.b, b, 6) || near(o.wall.a, b, 6) && near(o.wall.b, a, 6)))) return; const n = dist(a, b), id = uid(), w = Math.min(g - 6, g > 205 ? 80 : g > 135 ? 110 : 90); const hor = Math.abs(b.x - a.x) > Math.abs(b.y - a.y), off = hor ? Math.abs(b.y - a.y) : Math.abs(b.x - a.x), e = off > 4 ? hor ? { x: b.x, y: a.y } : { x: a.x, y: b.y } : { ...b }; out.push({ ...(off > 4 ? { jog: { id: uid(), a: { ...e }, b: { ...b }, t: 10, fixed: false } as Wall } : {}), wall: { id, a: { ...a }, b: e, t: 10, fixed: false } as Wall, sure, ops: sure || g < 50 ? [] : [door(id, spot(a, e, n, w), w)], doubt }) }
  for (const w of W) for (const [p, q] of [[w.a, w.b], [w.b, w.a]] as const) {
    const free = !W.some(o => o !== w && project(p, o.a, o.b).d < 3), n = dist(p, q) || 1, out1 = { x: (p.x - q.x) / n, y: (p.y - q.y) / n }
    // A thin wall that carries on from the end of a thicker one, but along its face: join the two middles.
    if (free && !w.fixed) for (const o of W) { if (o === w || !o.fixed || flat(o) !== flat(w)) continue; const q = flat(w) ? { x: p.x, y: o.a.y } : { x: o.a.x, y: p.y }, off = dist(p, q), end = [o.a, o.b].sort((a, b) => dist(a, q) - dist(b, q))[0], past = project(q, o.a, o.b).d; if (off > 3 && off < o.t / 2 + w.t / 2 + 4 && past < 12) out.push({ wall: { id: uid(), a: { ...p }, b: past < 3 ? q : { ...end }, t: 10, fixed: false } as Wall, ops: [], doubt: 0, sure: true }) }
    for (const u of [out1, { x: -out1.y, y: out1.x }, { x: out1.y, y: -out1.x }]) {
      const on = u === out1; let hit: { d: number; g: number; b: { x: number; y: number } } | undefined
      for (const o of W) { if (o === w) continue; const across = u.x ? tall(o) : flat(o), d = across ? u.x ? (o.a.x - p.x) * u.x : (o.a.y - p.y) * u.y : 0
        if (across) { const m = u.x ? p.y : p.x, lo = u.x ? Math.min(o.a.y, o.b.y) : Math.min(o.a.x, o.b.x), hi = u.x ? Math.max(o.a.y, o.b.y) : Math.max(o.a.x, o.b.x); if (d < 4 || m < lo - 3 || m > hi + 3) continue; if (!hit || d < hit.d) hit = { d, g: d - o.t / 2 - (on ? 0 : w.t / 2), b: { x: p.x + u.x * d, y: p.y + u.y * d } } }
        else for (const e of [o.a, o.b]) { const v = (e.x - p.x) * u.x + (e.y - p.y) * u.y, side = Math.abs((e.x - p.x) * u.y - (e.y - p.y) * u.x); if (v > 4 && side < 14 && (!hit || v < hit.d)) hit = { d: v, g: v, b: { ...e } } } }
      if (hit && hit.d > 5 && (hit.g < 205 || hit.g < 340 && drawn(l, p, hit.b) > .5)) add(p, hit.b, hit.g, hit.g / 2 + (on ? 0 : free ? 20 : 40) + unlikely(l, p, hit.b, hit.g), on && free && hit.g > 25 && drawn(l, p, hit.b, -14, -3) > .92 && drawn(l, p, hit.b, 3, 14) > .92)
    }
  }
  // Door swings across a passage, between two walls that face each other. Either may be a break that is being filled.
  const all = [...W, ...out.flatMap(p => p.wall && p.doubt < 160 && (flat(p.wall) || tall(p.wall)) ? [p.wall] : [])]
  for (const v of all) for (const w of all) { const hor = flat(v); if (v === w || flat(w) !== hor) continue; const c = hor ? 'x' : 'y', k = hor ? 'y' : 'x', g = w.a[k] - v.a[k] - (w.t + v.t) / 2; if (g < 62 || g > 130) continue
    const lo = Math.max(Math.min(v.a[c], v.b[c]), Math.min(w.a[c], w.b[c])) + 8, hi = Math.min(Math.max(v.a[c], v.b[c]), Math.max(w.a[c], w.b[c])) - 8, at = (m: number, n: number) => hor ? { x: m, y: n } : { x: n, y: m }; const S: [number, number][] = []
    for (let m = lo; m <= hi; m += 4) { const a = at(m, v.a[k] + v.t / 2), b = at(m, w.a[k] - w.t / 2), s = swing(l, a, b, [0, 6, 12], [0]); if (s > 8) S.push([m, s]) }
    // The clearest swing of each cluster.
    for (const [m, s] of S) if (!S.some(q => Math.abs(q[0] - m) < 45 && (q[1] > s || q[1] === s && q[0] < m))) add(at(m, v.a[k]), at(m, w.a[k]), g, g / 2 + (20 - s) * 6) }
  for (const o of others) for (const w0 of o.walls) {
    const kx = l.w / o.w, ky = l.h / o.h, w: Wall = { ...w0, id: uid(), a: { x: w0.a.x * kx, y: w0.a.y * ky }, b: { x: w0.b.x * kx, y: w0.b.y * ky } }, hor = flat(w); if (!hor && !tall(w)) continue; const n = dist(w.a, w.b), ops = o.openings.filter(q => q.wall === w0.id)
    const at = (t: number) => ({ x: w.a.x + (w.b.x - w.a.x) * t, y: w.a.y + (w.b.y - w.a.y) * t }), under = (p: { x: number; y: number }) => W.find(v => flat(v) === hor && project(p, v.a, v.b).d < 14); let bare = 0; for (let i = 0; i <= 10; i++) if (!under(at(i / 10))) bare++
    if (bare < 3) { for (const q of ops) if (q.kind === 'door') { const p = at(q.at / n), v = under(p); if (!v) continue; const m = project(p, v.a, v.b).t * dist(v.a, v.b); if (!l.openings.some(z => z.wall === v.id && Math.abs(z.at - m) < (z.w + q.w) / 2)) out.push({ ops: [{ ...q, id: uid(), wall: v.id, at: m }], doubt: 60 }) } continue }
    // Let it meet the walls of this look exactly.
    const c = hor ? 'x' : 'y', k = hor ? 'y' : 'x', from = w.a[c]; for (const e of [w.a, w.b]) for (const v of W) if (flat(v) === hor && project(e, v.a, v.b).d < 14) { w.a[k] = w.b[k] = v.a[k]; break } else if (flat(v) !== hor) for (const z of [v.a, v.b]) if (Math.abs(z.x - e.x) < 12 && Math.abs(z.y - e.y) < 12) { w.a[k] = w.b[k] = z[k]; break }
    for (const e of [w.a, w.b]) { const v = W.filter(v => flat(v) !== hor && Math.abs(v.a[c] - e[c]) < 16 && project(e, v.a, v.b).d < 16).sort((p, q) => Math.abs(p.a[c] - e[c]) - Math.abs(q.a[c] - e[c]))[0]; if (v) e[c] = v.a[c] }
    if (dist(w.a, w.b) < 12) continue; const off = Math.abs(from - w.a[c]) * (from > w.a[c] ? 1 : -1) * (w.b[c] > w.a[c] ? 1 : -1); out.push({ wall: w, ops: ops.map(q => ({ ...q, id: uid(), wall: w.id, at: q.at + off })), doubt: 30 })
  }
  return out
}
/** Tries every patch at once, then takes away each one that the named rooms do not need. */
export function repair(l0: Look, words: Word[], others: Look[]): Look & { /** Patches with little on the drawing to back them. */ far?: number } {
  const all = patches(l0, others), put = (l: Look, P: Patch[]): Look => ({ ...l, walls: [...l.walls, ...P.flatMap(p => [...(p.wall ? [p.wall] : []), ...(p.jog ? [p.jog] : [])])], openings: [...l.openings, ...P.flatMap(p => p.ops)] }), sure = all.filter(p => p.sure), l = sure.length ? put(l0, sure) : l0
  const was = judge(l, words); if (was.sound && !was.big && !was.through) return l
  // A wall that is nothing but a doorway was itself a guess, so it has to earn its place again.
  const loose = l.walls.filter(w => { const n = dist(w.a, w.b), O = l.openings.filter(o => o.wall === w.id); return !w.fixed && n < 170 && O.length === 1 && O[0].kind === 'door' && O[0].w > n * .55 }), base: Look = { ...l, walls: l.walls.filter(w => !loose.includes(w)), openings: l.openings.filter(o => !loose.some(w => w.id === o.wall)) }
  let P = [...all.filter(p => !p.sure), ...loose.map(w => ({ wall: w, ops: l.openings.filter(o => o.wall === w.id), /* It was read, not guessed. */ doubt: unlikely(l, w.a, w.b, 80) + dist(w.a, w.b) / 2 - 40 }))].sort((a, b) => b.doubt - a.doubt), s = judge(put(base, P), words).score
  const every = P
  // Whole groups go at once where they can, so this takes a few dozen checks and not hundreds.
  const drop = (g: Patch[]): void => { const Q = P.filter(p => !g.includes(p)), n = judge(put(base, Q), words).score; if (n >= s) { P = Q; s = n; return } if (g.length > 1) { const h = g.length >> 1; drop(g.slice(0, h)); drop(g.slice(h)) } }
  if (P.length) drop(P); if (P.length > 1) for (const p of P.slice()) drop([p])
  // Two breaks can do the same job, one of them the wrong one: where bedrooms still lead into each other, try the other instead.
  if (judge(put(base, P), words).through) {
    const mid = (w: Wall) => ({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }), pairs = every.flatMap(p => !P.includes(p) && p.wall && p.ops.length && p.doubt < 170 ? P.flatMap(q => q.wall && dist(mid(p.wall!), mid(q.wall)) < 300 ? [{ p, q, d: p.doubt - q.doubt + dist(mid(p.wall!), mid(q.wall)) }] : []) : []).sort((a, b) => a.d - b.d).slice(0, 80)
    for (const { p, q } of pairs) { if (P.includes(p) || !P.includes(q)) continue; const Q = [...P.filter(o => o !== q), p], n = judge(put(base, Q), words).score; if (n > s) { P = Q; s = n; if (!judge(put(base, P), words).through) break } } }
  return s > was.score ? { ...put(base, P), far: P.filter(p => p.doubt > 270).length } : l
}
/** Nobody puts a toilet or another wall in front of a door: what looks like one there is a cistern or a frame. */
const noDoorBehind = (l: Look): Look => ({ ...l, openings: l.openings.filter(o => { const w = l.walls.find(w => w.id === o.wall); if (w && o.kind !== 'window') { const n = dist(w.a, w.b) || 1, at = (m: number) => ({ x: w.a.x + ((w.b.x - w.a.x) * m) / n, y: w.a.y + ((w.b.y - w.a.y) * m) / n }), hor = flat(w); if (l.walls.some(v => v !== w && flat(v) === hor && (hor || tall(v)) && [-.25, 0, .25].every(z => project(at(o.at + z * o.w), v.a, v.b).d < (v.t + w.t) / 2 + 6 && !l.openings.some(q => q.wall === v.id && q.kind !== 'window')))) return false } return !w || o.kind === 'window' || !l.wc.some(i => { const q = project(i, w.a, w.b); return q.d < w.t / 2 + i.d / 2 + 12 && Math.abs(q.t * dist(w.a, w.b) - o.at) < o.w / 2 + 5 }) }) })
/** Sizes at which the pen lines of most plans come out clean, in cm to a pixel. */
const SIZES = [1.7, 1.95, 1.5, 2.2, 1.3, 1.1]
const near = (a: { x: number; y: number }, b: { x: number; y: number }, r: number) => Math.abs(a.x - b.x) < r && Math.abs(a.y - b.y) < r
/** Of two openings that overlap in one wall, the larger stays; doors go before windows. */
const apart = (O: Opening[]) => { const out: Opening[] = []; for (const o of O.slice().sort((a, b) => +(b.kind === 'door') - +(a.kind === 'door') || b.w - a.w)) if (!out.some(q => q.wall === o.wall && Math.abs(q.at - o.at) < (q.w + o.w) / 2 - 1)) out.push(o); return out }
/** Words among the walls that any look found. Titles, notes and page footers say nothing about rooms. */
function within(words: Word[], looks: Look[]) {
  const P = looks.flatMap(l => l.walls.flatMap(w => [w.a, w.b].map(p => ({ x: p.x / l.w, y: p.y / l.h })))); if (P.length < 8) return words
  const at = (v: number[], q: number) => v[Math.round((v.length - 1) * q)], X = P.map(p => p.x).sort((a, b) => a - b), Y = P.map(p => p.y).sort((a, b) => a - b), m = 60 / looks[0].w, n = 60 / looks[0].h; return words.filter(w => w.x > at(X, .02) - m && w.x < at(X, .98) + m && w.y > at(Y, .02) - n && w.y < at(Y, .98) + n)
}
export async function readPicture(src: string, known: number | undefined, on: () => boolean): Promise<Look | typeof NO_SCALE | null> {
  const im = await sizeOf(src), looks: Look[] = []; let words: Word[] = []
  const add = (got: Look | null) => { if (!got) return; const l = noDoorBehind(got); looks.push(l); for (const w of l.words) { const o = words.find(o => o.t === w.t && near(o, w, .02)); if (!o) words = [...words.filter(q => !near(q, w, .012)), w, ...words.filter(q => near(q, w, .012))]; else if (!o.n && w.n) words = words.map(q => q === o ? { ...o, n: w.n } : q) } words = within(words, looks) }
  add(await look(src, known)); const tried = [im.width], fixed: { l: Look; score: number; full: boolean; sound: boolean; through: number }[] = []
  // Each look is mended once, with what the looks before it saw; the first ones get another go at the end if none came out whole.
  const mend = (l: Look) => { const m = repair(l, words, looks.filter(o => o !== l)), r = { ...noDoorBehind(m), far: m.far }, j = judge(r, words); return { l: r, ...j, full: j.full && !r.far, score: j.score - (r.far ?? 0) * 2.5 - (r.walls.length - l.walls.length) * .5 + (l === looks[0] ? 2 : 0) } }, top = () => fixed.reduce((a, b) => b.score > a.score ? b : a), pick = () => { fixed.push(mend(looks[looks.length - 1])); return top() }
  // Too small to make out the numbers: enlarge it first.
  for (const z of [1.5, 2, 2.6]) if (!looks.length && im.width * z < 3400) { const W = Math.round(im.width * z); tried.push(W); add(await look(await sized(src, W), known)); if (!on()) return null }
  if (!looks.length) return NO_SCALE; let best = pick()
  // Without names there is nothing to check a reading against, so the first one stands.
  const blind = marks(words, looks[0].w, looks[0].h).length < 3; if (blind) best = { ...best, l: looks[0] }
  else for (const s of SIZES) {
    if (best.full || best.sound && !best.through && looks.length > 2 || !on()) break; const W = Math.round(looks[0].w / s); if (W < 500 || W > im.width * 2.6 || W > 3400 || tried.some(t => Math.abs(t / W - 1) < .06)) continue; tried.push(W)
    await new Promise(r => setTimeout(r)); add(await look(await sized(src, W), looks[0].w)); best = pick()
  }
  if (!blind && !best.sound && looks.length > 1 && on()) { fixed[0] = mend(looks[0]); fixed[1] = mend(looks[1]); best = top() }
  // A window that most of the other looks saw in a wall belongs there.
  const rest = looks.filter(l => l.walls !== best.l.walls && l !== looks[fixed.findIndex(f => f.l === best.l)]); const more: Opening[] = []
  if (rest.length) for (const l of rest) for (const o of l.openings) { if (o.kind !== 'window') continue; const spot = (l: Look, o: Opening) => { const w = l.walls.find(w => w.id === o.wall)!, t = o.at / (dist(w.a, w.b) || 1); return { x: ((w.a.x + (w.b.x - w.a.x) * t) * best.l.w) / l.w, y: ((w.a.y + (w.b.y - w.a.y) * t) * best.l.h) / l.h, hor: flat(w) } }, p = spot(l, o)
    if (rest.filter(k => k.openings.some(q => q.kind === 'window' && dist(spot(k, q), p) < 25)).length < Math.max(1, Math.ceil(rest.length * .6))) continue
    const w = best.l.walls.find(w => flat(w) === p.hor && project(p, w.a, w.b).d < 14), n = w ? dist(w.a, w.b) : 0; if (!w) continue; const at = project(p, w.a, w.b).t * n; if (at - o.w / 2 < 0 || at + o.w / 2 > n || [...best.l.openings, ...more].some(q => q.wall === w.id && Math.abs(q.at - at) < (q.w + o.w) / 2 + 2)) continue; more.push({ ...o, id: uid(), wall: w.id, at }) }
  best = { ...best, l: { ...best.l, openings: apart([...best.l.openings, ...more]) } }
  // A toilet that another look found belongs in the bathroom that lacks one.
  const L = best.l, g = analyse(home(L, words, L.wc)), wc = [...L.wc]; for (const l of looks) for (const i of l.wc) { const q = { ...i, x: (i.x * L.w) / l.w, y: (i.y * L.h) / l.h }, f = faceAt(g, q); if (f && f.area < 9e4 && !wc.some(o => faceAt(g, o) === f)) wc.push(q) }
  return { ...L, words, wc, ink: undefined }
}
