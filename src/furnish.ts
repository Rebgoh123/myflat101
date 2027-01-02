import { DEF } from './catalog'
import { frontDoor, missingDoor } from './entrance'
import { analyse, corners, dist, faceAt, inside, overlap, project, uid, type Face, type Item, type Level, type Pt, type Rect } from './model'
import { CORNER, bath, bedroom, counter, halfIsland, kitchen, shoes, slideTo, walkIn, ways, type Kit, type Side } from './recipes'
/** Rule-based furnishing: places pieces against walls, keeps doors and walkways clear, reports what could not fit. */
/** The outline of a bedroom that has just joined the living room: the dining table goes there, so that it is not left empty. */
export const joined: { room: Pt[] | null } = { room: null }
export function furnishRoom(level: Level, face: Face, kept: Item[] = [], /** An arrangement to stay away from, for a second idea. */ not?: Item[]): { items: Item[]; missed: string[]; /** How far it is from the rules; lower is better. */ cost: number } {
  const g = analyse(level), poly = face.poly, type = face.room?.type ?? 'other', out: Item[] = [], missed: string[] = [], keep: Rect[] = []
  const sides: Side[] = poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length], L = dist(a, b), u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L }, n = { x: -u.y, y: u.x }
    const E = g.edges.filter(e => project(e.a, a, b).d < 3 && project(e.b, a, b).d < 3), ops = level.openings.filter(o => { const w = level.walls.find(w => w.id === o.wall)!; const p = at(w, o.at); return project(p, a, b).d < 3 })
    return { a, b, L, n, u, rot: (Math.round((Math.atan2(-n.x, n.y) * 180) / Math.PI) + 360) % 360, open: E.length > 0 && E.every(e => e.wall.open), T: Math.max(8, ...E.map(e => e.wall.t)), win: ops.some(o => o.kind === 'window'), door: ops.some(o => o.kind !== 'window') }
  })
  function at(w: { a: Pt; b: Pt }, t: number) { const l = dist(w.a, w.b) || 1; return { x: w.a.x + ((w.b.x - w.a.x) * t) / l, y: w.a.y + ((w.b.y - w.a.y) * t) / l } }
  const doors: Rect[] = [], wins: Rect[] = [], views: Rect[] = [], arcs: { x: number; y: number; u: Pt; v: Pt; w: number }[] = []
  for (const o of level.openings) {
    const w = level.walls.find(w => w.id === o.wall); if (!w) continue
    const p = at(w, o.at), rot = (Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI
    if (o.shut) continue; if (o.kind === 'window' && o.sill >= 140 && face.room?.type === 'bath') continue; if (o.kind === 'window' || o.kind === 'half') { wins.push({ ...p, w: o.w, d: w.t + 30, rot }); views.push({ ...p, w: o.w - 16, d: w.t + 100, rot }) } else {
      doors.push({ ...p, w: o.w + 8, d: o.kind === 'door' ? o.w * 1.9 : 150, rot })
      // Where the leaf itself sweeps: a quarter circle round its hinge, which reaches further than the floor kept free above.
      if (o.kind === 'door') { const a = rot * Math.PI / 180, f = o.flip ? -1 : 1, e = o.hinge ? 1 : -1, u = { x: Math.cos(a), y: Math.sin(a) }, v = { x: -u.y * f, y: u.x * f }; arcs.push({ x: p.x + u.x * e * o.w / 2 + v.x * w.t / 2, y: p.y + u.y * e * o.w / 2 + v.y * w.t / 2, u: { x: -u.x * e, y: -u.y * e }, v, w: o.w }) }
    }
  }
  // A single sliding door hangs on the walk-in's or the living room's side, and that stretch of wall stays empty.
  if (type === 'living' || type === 'dining' || type === 'other') for (const o of level.openings) if (o.kind === 'sliding' && (o.panels ?? 1) < 2 && !o.shut) { const z = slideTo(level, o); if (z) doors.push(z) }
  const way = missingDoor(level, g); if (way) doors.push(way.r)
  // Every real wall, also the end of one that sticks out into the room and is no side of it.
  const X = poly.map(p => p.x), Y = poly.map(p => p.y), lo = { x: Math.min(...X), y: Math.min(...Y) }, hi = { x: Math.max(...X), y: Math.max(...Y) }, near = (w: { a: Pt; b: Pt; t: number }) => Math.max(w.a.x, w.b.x) + w.t > lo.x && Math.min(w.a.x, w.b.x) - w.t < hi.x && Math.max(w.a.y, w.b.y) + w.t > lo.y && Math.min(w.a.y, w.b.y) - w.t < hi.y
  const real: Rect[] = level.walls.filter(w => !w.open && dist(w.a, w.b) > 1 && near(w) && !sides.some(s => project(w.a, s.a, s.b).d < 3 && project(w.b, s.a, s.b).d < 3 && s.T >= w.t)).map(w => ({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2, w: dist(w.a, w.b) + 1, d: w.t, rot: (Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI })), hits = (r: Rect) => real.some(w => overlap(r, w, -.5))
  const old = (r: string) => not?.find(i => i.kind.startsWith(r))?.rot, oldBed = old('bed'), oldTv = old('tvunit')
  const has = (k: string) => kept.find(i => i.kind === k), solids = () => [...kept, ...out].filter(i => !DEF[i.kind].flat && i.elev < 60)
  // Test corners and mid-sides, and the walls themselves, so nothing pokes through an inner corner.
  const inRoom = (r: Rect) => { const c = corners(r, -1); return c.every((p, i) => { const q = c[(i + 1) % 4]; return inside(p, poly) && inside({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, poly) }) && sides.every(s => !overlap(r, { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2, w: s.L, d: s.T, rot: s.rot })) && !hits(r) }
  const swept = (r: Rect) => arcs.some(q => { if (dist(r, q) > q.w + Math.hypot(r.w, r.d) / 2) return false; const a = r.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) { const X = (i / 12 - .5) * r.w, Y = (j / 12 - .5) * r.d, x = r.x + X * c - Y * s - q.x, y = r.y + X * s + Y * c - q.y; if (x * q.u.x + y * q.u.y > 0 && x * q.v.x + y * q.v.y > 1 && Math.hypot(x, y) < q.w - 4) return true } return false })
  const ok = (r: Rect, clear = 0, tall = false) => {
    if (!inRoom(r)) return false
    if (doors.some(d => overlap(r, d)) || keep.some(k => overlap(r, k)) || solids().some(i => overlap(r, i)) || swept(r)) return false
    if (tall && views.some(w => overlap(r, w))) return false
    if (clear) { const a = (r.rot * Math.PI) / 180, f = { ...r, x: r.x - Math.sin(a) * (r.d / 2 + clear / 2), y: r.y + Math.cos(a) * (r.d / 2 + clear / 2), d: clear }; if (!inRoom({ ...f, w: f.w * .8 }) || solids().some(i => overlap(f, i))) return false }
    return true
  }
  const put = (kind: string, r: Partial<Rect> & Pt, o: Partial<Item> = {}) => { const d = DEF[kind]; const it: Item = { id: uid(), kind, w: d.w, d: d.d, h: d.h, elev: d.elev ?? 0, rot: 0, ...r, ...o }; out.push(it); return it }
  const local = (r: Rect, x: number, y: number): Pt => { const a = (r.rot * Math.PI) / 180; return { x: r.x + x * Math.cos(a) - y * Math.sin(a), y: r.y + x * Math.sin(a) + y * Math.cos(a) } }
  const front = (r: Rect, d: number) => { const a = (r.rot * Math.PI) / 180; return { ...r, x: r.x - Math.sin(a) * (r.d / 2 + d / 2), y: r.y + Math.cos(a) * (r.d / 2 + d / 2), d } }
  const along = (s: Side, t: number, w: number, d: number): Rect => ({ x: s.a.x + s.u.x * t + s.n.x * (s.T / 2 + d / 2 + 1), y: s.a.y + s.u.y * t + s.n.y * (s.T / 2 + d / 2 + 1), w, d, rot: s.rot })
  // Where one area runs into the next there is nothing to stand against, even if real wall carries on beside it.
  const lines = g.edges.filter(e => e.wall.open).map(e => ({ x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2, w: dist(e.a, e.b), d: 4, rot: (Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x) * 180) / Math.PI })), bare = (r: Rect) => lines.some(l => overlap({ ...r, w: r.w - 6, d: r.d + 24 }, l))
  function wall(kind: string, o: { w?: number; clear?: number; score?: (s: Side, t: number, r: Rect) => number; extra?: Partial<Item>; test?: (r: Rect, s: Side) => boolean; quiet?: boolean } = {}): Item | null {
    const d = DEF[kind], w = o.w ?? d.w; let best: Rect | null = null, bs = -1e9
    for (const s of sides) if (!s.open) for (let t = w / 2 + 4; t <= s.L - w / 2 - 4 + .01; t += Math.max(4, Math.min(10, (s.L - w - 8) / 2 || 10))) {
      const r = along(s, t, w, d.d); if (!ok(r, o.clear ?? 0, d.h > 110) || bare(r) || (o.test && !o.test(r, s))) continue
      const sc = o.score ? o.score(s, t, r) : -Math.min(t - w / 2, s.L - t - w / 2); if (sc > bs) { bs = sc; best = r }
    }
    if (best) return put(kind, best, o.extra); if (!o.quiet) missed.push(d.name.toLowerCase()); return null
  }
  const centred = (s: Side, t: number) => -Math.abs(t - s.L / 2), corner = (s: Side, t: number, r: Rect) => -Math.min(t - r.w / 2, s.L - t - r.w / 2)
  /** Free-standing spot with the most breathing space. */
  function open(w: number, d: number, pref: (p: Pt) => number = () => 0, fits: (r: Rect) => boolean = () => true): Rect | null {
    const xs = poly.map(p => p.x), ys = poly.map(p => p.y); let best: Rect | null = null, bs = -1e9
    for (const rot of [0, 90]) for (let x = Math.min(...xs) + 40; x < Math.max(...xs); x += 12) for (let y = Math.min(...ys) + 40; y < Math.max(...ys); y += 12) {
      // Asking first whether a place could be the best is far quicker than checking that everything fits there.
      const r = { x, y, w, d, rot }, s = pref(r); if (s > bs && ok(r) && fits(r)) { bs = s; best = r }
    } return best
  }
  const area = face.area / 10000, H = level.height, lamp = (p: Pt, kind = 'ceiling') => put(kind, { x: p.x, y: p.y }, { elev: H - DEF[kind].h })
  const roomy = (r: Pt) => Math.min(...sides.map(s => project(r, s.a, s.b).d - s.T / 2), ...solids().map(i => dist(r, i) - Math.hypot(i.w, i.d) / 2.6))
  // What makes a part of a room good to live in: how wide it is, how near its windows are, and how far the kitchen is.
  const away = (p: Pt, P: Pt[]) => Math.min(...P.map((a, i) => project(p, a, P[(i + 1) % P.length]).d)), cooks = g.faces.filter(f => f !== face && f.room?.type === 'kitchen').map(f => f.poly)
  const toKitchen = (p: Pt) => cooks.length ? Math.min(...cooks.map(k => away(p, k))) : 0, light = level.openings.filter(o => o.kind === 'window' || o.kind === 'sliding').flatMap(o => { const w = level.walls.find(w => w.id === o.wall); if (!w) return []; const p = at(w, o.at); return away(p, poly) < 3 ? [p] : [] }), toLight = (p: Pt) => light.length ? Math.min(...light.map(q => dist(p, q))) : 0
  const width = (p: Pt) => { const go = (k: 'x' | 'y', o: 'x' | 'y') => { let lo = -1e4, hi = 1e4; poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; if ((a[o] > p[o]) === (b[o] > p[o])) return; const d = a[k] + ((b[k] - a[k]) * (p[o] - a[o])) / (b[o] - a[o]) - p[k]; if (d < 0) lo = Math.max(lo, d); else hi = Math.min(hi, d) }); return hi - lo }; return Math.min(go('x', 'y'), go('y', 'x')) }
  const bright = (p: Pt) => Math.min(toKitchen(p), 300) * .15 - Math.min(toLight(p), 500) * .12, homely = (p: Pt) => Math.min(width(p), 480) * .6 + bright(p)
  /** Curtains belong on glass to the outside, not on a door to the kitchen. */
  const outside = (o: Level['openings'][number]) => { const w = level.walls.find(w => w.id === o.wall); if (!w) return false; const p = at(w, o.at), l = dist(w.a, w.b) || 1, k = w.t / 2 + 14; return ![1, -1].some(s => { const f = faceAt(g, { x: p.x - (w.b.y - w.a.y) / l * k * s, y: p.y + (w.b.x - w.a.x) / l * k * s }); return !!f?.room && f.room.id !== face.room?.id && f.room.type !== 'balcony' }) }
  const curtains = () => { for (const o of level.openings) if ((o.kind === 'window' && o.w >= 100 || o.kind === 'sliding') && outside(o)) { const w = level.walls.find(w => w.id === o.wall)!, p = at(w, o.at), s = sides.find(s => project(p, s.a, s.b).d < 3); if (s) { const t = (p.x - s.a.x) * s.u.x + (p.y - s.a.y) * s.u.y, W = Math.min(o.w + 36, s.L - s.T - 4); const c = Math.min(Math.max(t, W / 2 + s.T / 2 + 2), s.L - W / 2 - s.T / 2 - 2); put('curtain', along(s, c, W, 12), { h: Math.min(250, H - 6) }) } } }
  const blinds = () => { for (const o of level.openings) if (o.kind === 'window' && o.w >= 50) { const w = level.walls.find(w => w.id === o.wall)!, p = at(w, o.at), s = sides.find(s => project(p, s.a, s.b).d < 3); if (s) { const t = (p.x - s.a.x) * s.u.x + (p.y - s.a.y) * s.u.y, W = Math.min(o.w + 14, s.L - s.T), c = Math.min(Math.max(t, W / 2 + s.T / 2), s.L - W / 2 - s.T / 2), lo = Math.max(2, o.sill - 7); put('blind', along(s, c, W, 7), { elev: lo, h: Math.min(H - 4, o.sill + o.h + 10) - lo }) } } }
  const over = (it: Rect, kind: string, x = 0, extra: Partial<Item> = {}) => { const d = DEF[kind], p = local(it, x, -it.d / 2 + d.d / 2); if (!wins.some(w => overlap({ ...p, w: d.w, d: d.d + 20, rot: it.rot }, w))) put(kind, { ...p, rot: it.rot }, extra) }

  const K: Kit = { level, g, face, sides, doors, swept, wins, views, real, out, missed, H, area, solids, inRoom, ok, bare, along, local, put, wall }; let cost = 0
  if (type === 'bedroom') {
    const r = bedroom(K, oldBed), bed = r.bed; cost = r.cost
    if (bed) {
      // Side tables and everything after them stay out of the way of wardrobe doors.
      for (const i of out) if (i.kind === 'builtin' && i.title !== CORNER) keep.push(front(i, i.sliding ? 62 : i.w / (i.doors ?? 1) + 31))
      let nights = 0; for (const x of bed.kind === 'bedS' ? [1, -1] : [-1, 1]) { if (bed.kind === 'bedS' && nights) break; const d = DEF.night, r = { ...local(bed, x * (bed.w / 2 + d.w / 2 + 3), -bed.d / 2 + d.d / 2), w: d.w, d: d.d, rot: bed.rot }; if (ok(r)) { put('night', r); if (!nights++) put('tablelamp', { ...r, w: 28, d: 28 }) } }
      const dk = out.find(i => i.kind === 'desk'); if (dk) put('task', { ...local(dk, 0, dk.d / 2 + 12), rot: dk.rot + 180 })
      const rd = DEF.rug, rp = local(bed, 0, bed.d * .2), rr = { ...rp, w: Math.min(rd.w, bed.w + 70), d: 170, rot: bed.rot }; if (inRoom(rr)) out.unshift({ id: uid(), kind: 'rug', h: rd.h, elev: 0, ...rr })
    }
    // Nothing hangs over whoever sleeps: no picture above the head, and the light is past the foot of the bed.
    const past = bed && local(bed, 0, bed.d / 2 + 45); lamp(past && inside(past, poly) ? past : face.label); blinds()
  } else if (type === 'living' || type === 'dining') {
    let sofa: Item | null = null, tv: Item | null = null; const reach = ways(K), come = frontDoor(level, g); if (come?.room === face.room?.id) shoes(K, come!.at, reach); const base = reach(solids()); let slim = false; const narrow = ways(K, 54); const tableAt = (w: number, d: number, by: Item | null, /** How good each place is, kept between table sizes. */ seen = new Map<string, number>()) => open(w + (w === d ? 68 : 40), d + 110, p => { const k = p.x + ' ' + p.y; let v = seen.get(k); if (v === undefined) seen.set(k, v = roomy(p) + (joined.room && inside(p, joined.room) ? 400 : 0) - (by ? Math.max(0, 230 - dist(p, by)) * .5 : 0) - Math.min(toKitchen(p), 600) * .3); return v }, r => slim ? narrow([...solids(), { ...r, w, d: d + 30 }]) <= narrow(solids()) : reach([...solids(), { ...r, w, d: d + 40 }]) <= base)
    // A six-seat table where there is plenty of floor, as long as it does not have to go further from the kitchen for it.
    const MEALS = [['table', 200, 95, 6], ['table', 180, 90, 6], ['table', 160, 85, 4], ['table', 130, 80, 4], ['tableR', 90, 90, 3]] as const, mealAt = (by: Item | null) => { const seen = new Map<string, number>(); let big = null as { r: Rect; m: (typeof MEALS)[number] } | null; for (const m of MEALS) { if (m[3] === 6 && area < 28) continue; const r = tableAt(m[1], m[2], by, seen); if (!r) continue; if (m[3] === 6) { big ??= { r, m }; continue } return big && toKitchen(big.r) < toKitchen(r) + 60 ? big : { r, m } } return big }
    if (type === 'living') {
      // A second idea turns the sofa round, but never moves it next to the kitchen or away from the windows.
      const oldT = not?.find(i => i.kind === 'tvunit'), oldS = not?.find(i => i.kind.startsWith('sofa')), was = oldT && oldS ? bright({ x: (oldT.x + oldS.x) / 2, y: (oldT.y + oldS.y) / 2 }) : -1e9
      type Pair = { s: Rect; t: Rect; k: string; side?: 'left' | 'right' }; let best = null as Pair | null, top = -1e9
      // The biggest sofa the room carries: a corner sofa in a wide, large room, a wide one in a good-sized room, and smaller ones where it is tight.
      for (const group of [[['sofaL', 280, 165, 130, 45], ['sofa3', 260, 95, 150, 25], ['sofa3', 220, 92, 140, 0]], [['sofa2', 160, 88, 140, 0]], [['sofa2', 160, 88, 105, 0]]] as const) { const tops = new Map<string, { sc: number; p: Pair }>(); for (const [k, W, D, near, more] of group) { if (more && area < (k === 'sofaL' ? 28 : 20)) continue; for (const s of sides) if (!s.open) for (let t = 75; t < s.L - 74; t += 10) for (const tw of [200, 150]) {
        const u = along(s, t, tw, 45); if (!ok(u, 0, false) || bare(u)) continue; if (wins.some(w => overlap({ ...u, d: 60 }, w))) continue
        for (let gap = near; gap <= 310; gap += 6) { const p = local(u, 0, 22 + gap + D / 2), so = { ...p, w: W, d: D, rot: (u.rot + 180) % 360 }; if (!ok(so)) continue; /* No wall or column may stand between the sofa and the TV. */ if (!inRoom({ ...local(u, 0, 22 + gap / 2), w: W + 16, d: gap - 4, rot: u.rot })) continue; if (more && width({ x: (u.x + so.x) / 2, y: (u.y + so.y) / 2 }) < (k === 'sofaL' ? 440 : 340)) continue
          const back = Math.min(...sides.filter(q => Math.abs(q.n.x * s.n.x + q.n.y * s.n.y + 1) < .01).map(q => project(so, q.a, q.b)).filter(q => q.t > 0 && q.t < 1).map(q => q.d - D / 2)), at = { x: (u.x + so.x) / 2, y: (u.y + so.y) / 2 }, sc = homely(at) - Math.max(0, was - 15 - bright(at)) * 8 + (back < 25 ? 120 : back < 75 ? -60 : width(at) > 440 ? 170 : 20) + (tw > 160 ? 25 : 0) + more - Math.abs(gap - (k === 'sofaL' ? 170 : 230)) * .3 - Math.abs(t - s.L / 2) * .12 - (oldTv === s.rot ? 260 : 0)
          const id = `${s.rot} ${back < 75} ${k}${W} ${Math.round(t / 50)}`; if (sc > (tops.get(id)?.sc ?? -1e9)) tops.set(id, { sc, p: { s: so, t: u, k } }) }
      } }
        // The sofa is chosen together with a dining table, so the best seat never leaves nowhere to eat.
        let clear = false, tried = 0; for (const { sc, p } of [...tops.values()].sort((a, b) => b.sc - a.sc)) { if (tried > 11) break; const over = reach([...solids(), p.s, p.t]) - base; if (over > 0 && best) continue; tried++; const n = out.length; put('tvunit', p.t); const so = put(p.k, p.s); keep.push(front(p.t, 55)); const r = area > 11 ? mealAt(so)?.r : null, cut = (r || area <= 11 ? 0 : .6) + reach([...solids(), ...(r ? [{ ...r, w: r.w - 40, d: r.d - 70 }] : [])]); out.length = n; keep.pop(); const all = sc - (cut - base) * 400 + (area > 11 ? r ? -Math.min(toKitchen(r), 600) * .3 : -250 : 0); if (all > top) { top = all; best = p; clear = cut <= base } }
        // A smaller sofa is tried when the bigger ones stand in somebody's way.
        if (best && clear) break }
      if (best) {
        tv = put('tvunit', best.t); sofa = put(best.k, best.s)
        // The table's place is kept free of a lamp or an armchair. The long seat of a corner sofa goes on the side away from the table.
        keep.push(front(tv, 55)); const eat = area > 11 ? mealAt(sofa)?.r ?? null : null; keep.pop(); const L = best.k === 'sofaL', far = (x: number) => { const p = local(sofa!, x * sofa!.w / 2, 0); return eat ? dist(p, eat) : toKitchen(p) }, m = L && far(-1) > far(1) ? -1 : 1; if (L) sofa.side = m < 0 ? 'left' : 'right'
        const seat = L ? 95 : sofa.d, slip0 = L ? -m * 42 : 0; over(tv, 'tv', 0, { elev: 78, w: best.t.w > 160 ? 145 : 122, h: best.t.w > 160 ? 83 : 70 })
        const gap = dist(tv, sofa) - tv.d / 2 + sofa.d / 2 - seat, deep = seat - sofa.d / 2 + Math.min(75, gap * .4), mid = local(sofa, inRoom({ ...local(sofa, slip0, deep), w: 124, d: 64, rot: sofa.rot }) ? slip0 : slip0 / 2, deep), rug = local(sofa, 0, seat - sofa.d / 2 + Math.min(75, gap * .4)), rr = [[sofa.w + 40, 200], [230, 160]].map(([w, d]) => ({ ...rug, w, d, rot: sofa!.rot })).find((q, i) => (i || sofa!.w > 230) && inRoom(q))
        if (rr) out.unshift({ id: uid(), kind: 'rug', h: 1.5, elev: 0, ...rr }); const cw = gap > 210 ? DEF.coffee.w : gap < 200 ? 70 : DEF.coffeeR.w; if (gap >= 135 && inRoom({ ...mid, w: cw, d: gap > 210 ? DEF.coffee.d : cw, rot: sofa.rot })) { put(gap > 210 ? 'coffee' : 'coffeeR', { ...mid, rot: sofa.rot })
        if (gap < 200) out[out.length - 1].w = out[out.length - 1].d = 70
        put('tray', { ...mid, rot: sofa.rot }, { elev: gap > 210 ? 39 : 40, w: 32, d: 21, h: 12 }) } 
        for (const x of [-1, 1]) { const r = { ...local(sofa, x * (sofa.w / 2 + 26), -sofa.d / 2 + 24), w: 42, d: 42, rot: 0 }; if (ok(r) && !(eat && overlap(r, eat)) && reach([...solids(), r]) <= base) { put('floorlamp', r); break } }
        const ac = { ...local(sofa, (L ? -m : 1) * x0(sofa), seat - sofa.d / 2 + 60), w: 72, d: 80, rot: (sofa.rot + (L && m > 0 ? 270 : 90)) % 360 }; if (ok(ac) && !(eat && overlap(ac, eat)) && reach([...solids(), ac]) <= base) put('armchair', ac)
        keep.push({ ...front(tv, 55) }); lamp(mid)
      } else missed.push('sofa facing a TV')
    }
    if (type === 'dining' || area > 11) {
      let done = false
      // With no place for a table beside a full walkway, one that leaves a narrower way past is better than nowhere to eat.
      let meal = mealAt(sofa); if (!meal) { slim = true; meal = mealAt(sofa); slim = false } if (meal) {
        const { r, m: [k, w, d, seats] } = meal
        const t = put(k, { x: r.x, y: r.y, w, d, rot: r.rot })
        if (k === 'tableR') for (let i = 0; i < seats; i++) { const a = (i / seats) * 360 + r.rot, q = (a * Math.PI) / 180; put('chair', { x: r.x + Math.sin(q) * 52, y: r.y - Math.cos(q) * 52, rot: a }) }
        else for (const x of seats === 6 ? [-1.3, 0, 1.3] : [-1, 1]) for (const y of [-1, 1]) put('chair', { ...local(t, x * w * .24, y * (d / 2 + 9)), rot: (t.rot + (y < 0 ? 0 : 180)) % 360 })
        if (t.w > 120) put('barlight', { x: t.x, y: t.y, rot: t.rot }, { w: Math.min(130, t.w - 20), elev: H - 95 }); else lamp(t, 'pendant'); put('vase', local(t, -20, -8), { h: 30, w: 15, d: 15 }); put('tray', { ...local(t, 14, 4), rot: t.rot + 8 }); done = true
      } if (!done && (type === 'dining' || area > 15)) missed.push('dining table')
      // A slim cupboard for the kettle and plates, only on the wall right beside the table and only where people can still pass.
      const t = out.find(i => i.kind.startsWith('table') && i.kind !== 'tablelamp'), was = reach(solids()); if (t && area > 24) { const sb = wall('sideboard', { quiet: true, clear: 85, test: r => dist(r, t) < 260 && reach([...solids(), r]) <= was, score: (_s, _t, r) => -dist(r, t) }); if (sb) over(sb, 'art', 0, { elev: 118, w: 100, h: 70 }) }
    }
    { if (sofa) keep.push(front(sofa, 70)); const was = reach(solids()); wall('plant', { quiet: true, test: r => toLight(r) < 260 && reach([...solids(), r]) <= was, score: (s, t, r) => corner(s, t, r) + (s.win ? 40 : 0) }) } curtains()
  } else if (type === 'kitchen') {
    const come = frontDoor(level, g); if (come?.room === face.room?.id) shoes(K, come!.at, ways(K), [100, 80, 60])
    if (kitchen(K)) { if (!halfIsland(K)) counter(K) } else {
    // One continuous run on the best wall, then a second if there is room.
    const runs = sides.filter(s => !s.open).map(s => { let best = [0, 0], cur = -1; for (let t = s.T / 2 + 2; t <= s.L; t += 5) { const free = t < s.L - s.T / 2 - 2 && ok({ ...along(s, t, 4, 60) }) && !bare(along(s, t, 8, 60)); if (free && cur < 0) cur = t; if (!free && cur >= 0) { if (t - 5 - cur > best[1] - best[0]) best = [cur, t - 5]; cur = -1 } } return { s, from: best[0], len: best[1] - best[0] } }).filter(r => r.len >= 120).sort((a, b) => b.len - a.len)
    const need = ['fridge', 'sink', 'hob']
    for (const [i, run] of runs.slice(0, 2).entries()) {
      let t = run.from + 1, end = run.from + run.len; const units: [string, number][] = []
      if (i === 0) { const L = run.len; units.push(['fridge', 70]); need.shift(); units.push(['base', Math.min(60, Math.max(0, L - 240))]); if (L >= 160) { units.push(['sink', 90]); need.shift() } if (L >= 240) { units.push(['base', Math.max(0, L - 300 - 2)]); units.push(['hob', 80]); need.shift() } }
      else for (const k of need.splice(0)) units.push(['base', 45], [k, DEF[k].w], ['base', 45])
      // The fridge is the deepest, so a door beside this end can rule it out. Then the whole row runs the other way.
      if (i === 0 && !ok(along(run.s, t + 35, 70, DEF.fridge.d)) && ok(along(run.s, end - 36, 70, DEF.fridge.d))) { units.reverse(); t = Math.max(t, end - 1 - units.filter(u => u[1] >= 25).reduce((n, u) => n + u[1], 0)) }
      for (const [k, w] of units) { if (w < 25 || t + w > end + 2) continue; const r = along(run.s, t + w / 2, w, DEF[k].d); if (ok(r, i ? 70 : 0)) { put(k, r); if (k !== 'fridge') { const up = along(run.s, t + w / 2, w, 35); if (!wins.some(q => overlap(up, q)) && k !== 'hob') put('upper', up, { h: Math.min(75, H - 160) }) } } t += w }
    }
    const bs = out.filter(i => i.kind === 'base' && i.w >= 48).sort((a, b) => b.w - a.w)[0]; if (bs) put('board', { ...local(bs, 0, -bs.d / 2 + 11), rot: bs.rot })
    if (runs.length && !out.some(i => i.kind === 'fridge')) missed.push('fridge')
    if (!runs.length || need.length) missed.push(...(runs.length ? need.map(k => DEF[k].name.toLowerCase()) : ['kitchen counter'])); }
    lamp(face.label)
  } else if (type === 'bath') {
    const v = bath(K, kept.filter(i => i.kind === 'toilet' || i.kind === 'vanity')); if (v) { over(v, 'mirror', 0, { w: v.w - 10 }); put('soap', { ...local(v, v.w / 2 - 11, -v.d / 2 + 9), rot: v.rot }) } lamp(face.label)
  } else if (type === 'study') { const k = wall('desk', { clear: 60, score: (s, t) => (s.win ? 60 : 0) + centred(s, t) }); if (k) put('task', { ...local(k, 0, k.d / 2 + 14), rot: k.rot + 180 }); wall('shelf', { quiet: true, clear: 40 }) ?? wall('tower', { clear: 40 }); wall('plant', { quiet: true }); lamp(face.label, H >= 240 ? 'fan' : 'ceiling'); blinds() }
  else if (/walk-in/i.test(face.room?.name ?? '')) { const r = walkIn(K); cost = r.cost; if (r.desk) put('task', { ...local(r.desk, 0, r.desk.d / 2 + 14), rot: r.desk.rot + 180 }); lamp(face.label); blinds() }
  else if (type === 'utility') { const reach = ways(K), was = reach(solids()), test = (r: Rect) => reach([...solids(), r]) <= was, wash = (s: Side, t: number, r: Rect) => corner(s, t, r) * .3 - Math.min(toKitchen(r), 400) * .2; if (!wall('washer', { clear: 60, quiet: true, test, score: wash })) wall('washer', { clear: 45, score: wash }); wall('tall', { clear: 60, quiet: true, test, score: corner }); lamp(face.label) }
  else if (type === 'balcony') { const a = wall('armchair', { score: corner }); if (a) wall('side', { quiet: true, score: (_s, _t, r) => -dist(r, a) }); wall('plant', { quiet: true, score: corner }) }
  else lamp(face.label)
  function x0(s: Item) { return s.w / 2 + 18 }
  return { items: out, missed: [...new Set(missed)], cost }
}
/** A clear place for one new piece: back to a wall if it belongs there, away from doors and other furniture. */
export function clearSpot(L: Level, f: Face, it: Rect & { kind: string; h: number; elev: number }, /** What a place by a wall costs; Infinity rules it out. */ want?: (r: Rect) => number): Rect | null {
  const d = DEF[it.kind], poly = f.poly, g = analyse(L), solid = L.items.filter(i => !DEF[i.kind].flat && DEF[i.kind].lamp !== 1 && i.elev < it.elev + it.h && i.elev + i.h > it.elev), real = g.edges.filter(e => !e.wall.open), box = (e: { a: Pt; b: Pt }, t: number): Rect => ({ x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2, w: dist(e.a, e.b), d: t, rot: (Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x) * 180) / Math.PI })
  const ops = L.openings.flatMap(o => { const w = L.walls.find(w => w.id === o.wall); if (!w || o.kind === 'half') return []; const l = dist(w.a, w.b) || 1, r = { x: w.a.x + ((w.b.x - w.a.x) * o.at) / l, y: w.a.y + ((w.b.y - w.a.y) * o.at) / l, w: o.w, rot: (Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI }; return o.kind === 'window' ? it.elev + it.h > 100 ? [{ ...r, d: w.t + 30 }] : [] : [{ ...r, w: o.w + 8, d: o.kind === 'door' ? o.w * 1.9 : 120 }] })
  const way = missingDoor(L, g); if (way) ops.push(way.r)
  const ok = (r: Rect) => { const c = corners(r, -1); return c.every(p => inside(p, poly)) && !real.some(e => overlap(r, box(e, e.wall.t))) && !ops.some(o => overlap(r, o)) && !solid.some(i => overlap(r, i)) }
  let best: Rect | null = null, cost = Infinity; const take = (r: Rect, c: number) => { if (want) c = want(r); if (c < cost && ok(r)) { best = r; cost = c } }
  if (d.wall || it.kind === 'made') poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], l = dist(a, b), u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l }, n = { x: -u.y, y: u.x }, E = real.filter(e => project(e.a, a, b).d < 3 && project(e.b, a, b).d < 3); if (!E.length || l < it.w) return; const off = Math.max(...E.map(e => e.wall.t)) / 2 + it.d / 2 + .5, rot = (Math.round((Math.atan2(-n.x, n.y) * 180) / Math.PI) + 360) % 360
    for (let t = it.w / 2; t <= l - it.w / 2; t += 10) take({ x: a.x + u.x * t + n.x * off, y: a.y + u.y * t + n.y * off, w: it.w, d: it.d, rot }, Math.abs(t - l / 2) - l / 4) })
  if (best || want) return best
  const X = poly.map(p => p.x), Y = poly.map(p => p.y); for (let x = Math.min(...X); x <= Math.max(...X); x += 20) for (let y = Math.min(...Y); y <= Math.max(...Y); y += 20) for (const rot of [0, 90]) take({ x, y, w: it.w, d: it.d, rot }, Math.hypot(x - f.label.x, y - f.label.y) + rot / 90)
  return best
}
