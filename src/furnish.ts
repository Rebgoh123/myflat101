import { DEF } from './catalog'
import { missingDoor } from './entrance'
import { analyse, corners, dist, inside, overlap, project, uid, type Face, type Item, type Level, type Pt, type Rect } from './model'
type Side = { a: Pt; b: Pt; L: number; n: Pt; u: Pt; rot: number; open: boolean; T: number; win: boolean; door: boolean }
/** Rule-based furnishing: places pieces against walls, keeps doors and walkways clear, reports what could not fit. */
export function furnishRoom(level: Level, face: Face, kept: Item[] = [], /** An arrangement to stay away from, for a second idea. */ not?: Item[]): { items: Item[]; missed: string[] } {
  const g = analyse(level), poly = face.poly, type = face.room?.type ?? 'other', out: Item[] = [], missed: string[] = [], keep: Rect[] = []
  const sides: Side[] = poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length], L = dist(a, b), u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L }, n = { x: -u.y, y: u.x }
    const E = g.edges.filter(e => project(e.a, a, b).d < 3 && project(e.b, a, b).d < 3), ops = level.openings.filter(o => { const w = level.walls.find(w => w.id === o.wall)!; const p = at(w, o.at); return project(p, a, b).d < 3 })
    return { a, b, L, n, u, rot: (Math.round((Math.atan2(-n.x, n.y) * 180) / Math.PI) + 360) % 360, open: E.length > 0 && E.every(e => e.wall.open), T: Math.max(8, ...E.map(e => e.wall.t)), win: ops.some(o => o.kind === 'window'), door: ops.some(o => o.kind !== 'window') }
  })
  function at(w: { a: Pt; b: Pt }, t: number) { const l = dist(w.a, w.b) || 1; return { x: w.a.x + ((w.b.x - w.a.x) * t) / l, y: w.a.y + ((w.b.y - w.a.y) * t) / l } }
  const doors: Rect[] = [], wins: Rect[] = []
  for (const o of level.openings) {
    const w = level.walls.find(w => w.id === o.wall); if (!w) continue
    const p = at(w, o.at), rot = (Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI
    if (o.kind === 'window' && o.sill >= 140 && face.room?.type === 'bath') continue; if (o.kind === 'window' || o.kind === 'half') wins.push({ ...p, w: o.w, d: w.t + 30, rot }); else doors.push({ ...p, w: o.w + 8, d: o.kind === 'door' ? o.w * 1.9 : 150, rot })
  }
  const way = missingDoor(level, g); if (way) doors.push(way.r)
  // Every real wall, also the end of one that sticks out into the room and is no side of it.
  const X = poly.map(p => p.x), Y = poly.map(p => p.y), lo = { x: Math.min(...X), y: Math.min(...Y) }, hi = { x: Math.max(...X), y: Math.max(...Y) }, near = (w: { a: Pt; b: Pt; t: number }) => Math.max(w.a.x, w.b.x) + w.t > lo.x && Math.min(w.a.x, w.b.x) - w.t < hi.x && Math.max(w.a.y, w.b.y) + w.t > lo.y && Math.min(w.a.y, w.b.y) - w.t < hi.y
  const real: Rect[] = level.walls.filter(w => !w.open && dist(w.a, w.b) > 1 && near(w) && !sides.some(s => project(w.a, s.a, s.b).d < 3 && project(w.b, s.a, s.b).d < 3 && s.T >= w.t)).map(w => ({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2, w: dist(w.a, w.b) + 1, d: w.t, rot: (Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI })), hits = (r: Rect) => real.some(w => overlap(r, w, -.5))
  const old = (r: string) => not?.find(i => i.kind.startsWith(r))?.rot, oldBed = old('bed'), oldTv = old('tvunit')
  const has = (k: string) => kept.find(i => i.kind === k), solids = () => [...kept, ...out].filter(i => !DEF[i.kind].flat && i.elev < 60)
  // Test corners and mid-sides, and the walls themselves, so nothing pokes through an inner corner.
  const inRoom = (r: Rect) => { const c = corners(r, -1); return c.every((p, i) => { const q = c[(i + 1) % 4]; return inside(p, poly) && inside({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, poly) }) && sides.every(s => !overlap(r, { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2, w: s.L, d: s.T, rot: s.rot })) && !hits(r) }
  const ok = (r: Rect, clear = 0, tall = false) => {
    if (!inRoom(r)) return false
    if (doors.some(d => overlap(r, d)) || keep.some(k => overlap(r, k)) || solids().some(i => overlap(r, i))) return false
    if (tall && wins.some(w => overlap(r, w))) return false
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
  function open(w: number, d: number, pref: (p: Pt) => number = () => 0): Rect | null {
    const xs = poly.map(p => p.x), ys = poly.map(p => p.y); let best: Rect | null = null, bs = -1e9
    for (const rot of [0, 90]) for (let x = Math.min(...xs) + 40; x < Math.max(...xs); x += 12) for (let y = Math.min(...ys) + 40; y < Math.max(...ys); y += 12) {
      const r = { x, y, w, d, rot }; if (!ok(r)) continue; const s = pref(r); if (s > bs) { bs = s; best = r }
    } return best
  }
  const area = face.area / 10000, H = level.height, lamp = (p: Pt, kind = 'ceiling') => put(kind, { x: p.x, y: p.y }, { elev: H - DEF[kind].h })
  const roomy = (r: Pt) => Math.min(...sides.map(s => project(r, s.a, s.b).d - s.T / 2), ...solids().map(i => dist(r, i) - Math.hypot(i.w, i.d) / 2.6))
  const curtains = () => { for (const o of level.openings) if (o.kind === 'window' && o.w >= 100 || o.kind === 'sliding') { const w = level.walls.find(w => w.id === o.wall)!, p = at(w, o.at), s = sides.find(s => project(p, s.a, s.b).d < 3); if (s) { const t = (p.x - s.a.x) * s.u.x + (p.y - s.a.y) * s.u.y, W = Math.min(o.w + 36, s.L - s.T - 4); const c = Math.min(Math.max(t, W / 2 + s.T / 2 + 2), s.L - W / 2 - s.T / 2 - 2); put('curtain', along(s, c, W, 12), { h: Math.min(250, H - 6) }) } } }
  const blinds = () => { for (const o of level.openings) if (o.kind === 'window' && o.w >= 50) { const w = level.walls.find(w => w.id === o.wall)!, p = at(w, o.at), s = sides.find(s => project(p, s.a, s.b).d < 3); if (s) { const t = (p.x - s.a.x) * s.u.x + (p.y - s.a.y) * s.u.y, W = Math.min(o.w + 14, s.L - s.T), c = Math.min(Math.max(t, W / 2 + s.T / 2), s.L - W / 2 - s.T / 2), lo = Math.max(2, o.sill - 7); put('blind', along(s, c, W, 7), { elev: lo, h: Math.min(H - 4, o.sill + o.h + 10) - lo }) } } }
  const over = (it: Rect, kind: string, x = 0, extra: Partial<Item> = {}) => { const d = DEF[kind], p = local(it, x, -it.d / 2 + d.d / 2); if (!wins.some(w => overlap({ ...p, w: d.w, d: d.d + 20, rot: it.rot }, w))) put(kind, { ...p, rot: it.rot }, extra) }

  if (type === 'bedroom') {
    const want = face.room?.want, kinds = want === 'twin' || want === 'desk' && area < 10 ? ['bedS'] : want ? ['bedQ', 'bedS'] : area > 13.5 ? ['bedK', 'bedQ', 'bedS'] : area > 8 ? ['bedQ', 'bedS'] : ['bedS']; let bed = null as Item | null
    // Try every wall for every bed size, and keep the arrangement that also leaves room for a wardrobe.
    let top = -1e9, plan: Item[] = []
    for (const [rank, k] of kinds.entries()) for (const only of sides) {
      out.length = 0
      const b = wall(k, { clear: 45, quiet: true, test: (_r, s) => s === only, score: (s, t) => -(k === 'bedS' ? Math.min(t, s.L - t) : Math.abs(t - s.L / 2)) }); if (!b) continue
      const two = want === 'twin' ? wall('bedS', { clear: 45, quiet: true, score: (s, t, r) => (s === only ? 60 : 0) + corner(s, t, r) }) : want === 'desk' ? [150, 130, 110].reduce<Item | null>((q, w) => q ?? wall('desk', { w, clear: 60, quiet: true, score: (s, t, r) => corner(s, t, r) + (s.win ? 30 : 0) }), null) : null
      const wd = wall('builtin', { w: 240, clear: 55, score: corner, quiet: true, extra: { h: H - 2 } }) ?? wall('builtin', { w: 190, clear: 55, score: corner, quiet: true, extra: { h: H - 2 } }) ?? wall('builtin', { w: 145, clear: 55, score: corner, quiet: true, extra: { h: H - 2 } }) ?? wall('wardrobe', { w: 95, clear: 50, score: corner, quiet: true })
      const off = Math.abs((b.x - only.a.x) * only.u.x + (b.y - only.a.y) * only.u.y - only.L / 2), sc = -rank * 45 + (wd ? 60 + wd.w / 6 : 0) - (only.door ? 25 : 0) - (only.win ? 50 : 0) + (two ? 140 : 0) - (k === 'bedS' ? 0 : off * .5) - (oldBed === only.rot ? 150 : 0)
      if (sc > top) { top = sc; plan = [...out]; bed = b }
    }
    out.length = 0; out.push(...plan); if (bed && !plan.some(i => i.kind === 'wardrobe' || i.kind === 'builtin')) missed.push('wardrobe'); if (want && !plan.some(i => want === 'desk' ? i.kind === 'desk' : i.kind === 'bedS' && i !== bed)) missed.push(want === 'desk' ? 'desk' : 'second bed')
    if (bed) {
      let nights = 0; for (const x of bed.kind === 'bedS' ? [1] : [-1, 1]) { const d = DEF.night, r = { ...local(bed, x * (bed.w / 2 + d.w / 2 + 3), -bed.d / 2 + d.d / 2), w: d.w, d: d.d, rot: bed.rot }; const r2 = ok(r) ? r : null; if (r2) { put('night', r2); if (nights++) put('tablelamp', { ...r2, w: 28, d: 28 }); else { put('pampas', { ...local(r2, -x * 9, Math.max(-7, 17 - d.d / 2)), rot: r2.rot }, { w: 32, d: 32, h: 46 }); put('bookstack', { ...local(r2, x * 8, 9), rot: r2.rot + 12 }) } } }
      { const dk = plan.find(i => i.kind === 'desk') ?? (want || area <= 8.5 ? null : wall('desk', { w: 110, clear: 55, quiet: true, score: (s, t, r) => corner(s, t, r) + (s.win ? 30 : 0) })); if (dk) put('task', { ...local(dk, 0, dk.d / 2 + 12), rot: dk.rot + 180 }) }
      const rd = DEF.rug, rp = local(bed, 0, bed.d * .2), rr = { ...rp, w: Math.min(rd.w, bed.w + 70), d: 170, rot: bed.rot }; if (inRoom(rr)) out.unshift({ id: uid(), kind: 'rug', h: rd.h, elev: 0, ...rr })
      over(bed, 'art', 0, { elev: 135, w: 90, h: 65 })
    } else missed.push('bed')
    lamp(face.label, H >= 240 ? 'fan' : 'ceiling'); blinds()
  } else if (type === 'living' || type === 'dining') {
    let sofa: Item | null = null, tv: Item | null = null
    if (type === 'living') {
      type Pair = { s: Rect; t: Rect; k: string }; let best = null as Pair | null, bs = -1e9
      for (const [k, near] of [['sofa3', 140], ['sofa2', 140], ['sofa2', 105]] as const) { for (const s of sides) if (!s.open) for (let t = 75; t < s.L - 74; t += 10) for (const tw of [200, 150]) {
        const u = along(s, t, tw, 45); if (!ok(u, 0, false) || bare(u)) continue; if (wins.some(w => overlap({ ...u, d: 60 }, w))) continue
        for (let gap = near; gap <= 310; gap += 6) { const d = DEF[k], p = local(u, 0, 22 + gap + d.d / 2), so = { ...p, w: d.w, d: d.d, rot: (u.rot + 180) % 360 }; if (!ok(so)) continue
          const back = Math.min(...sides.filter(q => Math.abs(q.n.x * s.n.x + q.n.y * s.n.y + 1) < .01).map(q => project(so, q.a, q.b)).filter(q => q.t > 0 && q.t < 1).map(q => q.d - d.d / 2)), sc = (back < 25 ? 120 : back < 75 ? -60 : 0) + (tw > 160 ? 25 : 0) + (k === 'sofa3' ? 40 : 0) - Math.abs(gap - 230) * .3 - Math.abs(t - s.L / 2) * .12 + (back < 25 ? 0 : -20) - (oldTv === s.rot ? 260 : 0)
          if (sc > bs) { bs = sc; best = { s: so, t: u, k } } }
      } if (best) break }
      if (best) {
        tv = put('tvunit', best.t); sofa = put(best.k, best.s); over(tv, 'tv', 0, { elev: 78, w: best.t.w > 160 ? 145 : 122, h: best.t.w > 160 ? 83 : 70 })
        const gap = dist(tv, sofa) - tv.d / 2 - sofa.d / 2, mid = local(sofa, 0, sofa.d / 2 + Math.min(75, gap * .4)), rr = { ...mid, w: 230, d: 160, rot: sofa.rot }
        if (inRoom(rr)) out.unshift({ id: uid(), kind: 'rug', h: 1.5, elev: 0, ...rr }); if (gap >= 135) { put(gap > 210 ? 'coffee' : 'coffeeR', { ...mid, rot: sofa.rot })
        if (gap < 200) out[out.length - 1].w = out[out.length - 1].d = 70
        put('tray', { ...mid, rot: sofa.rot }, { elev: gap > 210 ? 39 : 40, w: 32, d: 21, h: 12 }) } put('pampas', { ...local(tv, -tv.w / 2 + 17, -2), rot: tv.rot }, { elev: tv.h, w: 30, d: 30 })
        for (const x of [-1, 1]) { const r = { ...local(sofa, x * (sofa.w / 2 + 26), -sofa.d / 2 + 24), w: 42, d: 42, rot: 0 }; if (ok(r)) { put('floorlamp', r); break } }
        const ac = { ...local(sofa, x0(sofa), sofa.d / 2 + 60), w: 72, d: 80, rot: (sofa.rot + 90) % 360 }; if (ok(ac)) put('armchair', ac)
        keep.push({ ...front(tv, 55) }); lamp(mid)
      } else missed.push('sofa facing a TV')
    }
    if (type === 'dining' || area > 11) {
      let done = false
      for (const [k, w, d, seats] of [['table', 160, 85, 4], ['table', 130, 80, 4], ['tableR', 90, 90, 3]] as const) {
        const r = open(w + 40, d + 110, p => roomy(p) - (sofa ? Math.max(0, 230 - dist(p, sofa)) * .5 : 0)); if (!r) continue
        const t = put(k, { x: r.x, y: r.y, w, d, rot: r.rot })
        if (k === 'tableR') for (let i = 0; i < seats; i++) { const a = (i / seats) * 360 + r.rot, q = (a * Math.PI) / 180; put('chair', { x: r.x + Math.sin(q) * 52, y: r.y - Math.cos(q) * 52, rot: a }) }
        else for (const x of [-1, 1]) for (const y of [-1, 1]) put('chair', { ...local(t, x * w * .24, y * (d / 2 + 9)), rot: (t.rot + (y < 0 ? 0 : 180)) % 360 })
        if (t.w > 120) put('barlight', { x: t.x, y: t.y, rot: t.rot }, { w: Math.min(130, t.w - 20), elev: H - 95 }); else lamp(t, 'pendant'); put('vase', local(t, -20, -8), { h: 30, w: 15, d: 15 }); put('tray', { ...local(t, 14, 4), rot: t.rot + 8 }); done = true; break
      } if (!done && (type === 'dining' || area > 15)) missed.push('dining table')
      if (area > 24) { const sb = wall('sideboard', { quiet: true, clear: 60 }); if (sb) { over(sb, 'art', 0, { elev: 118, w: 100, h: 70 }); put('pampas', { ...local(sb, -sb.w / 2 + 24, 0), rot: sb.rot }, { elev: sb.h }); put('bookstack', { ...local(sb, sb.w / 2 - 26, 0), rot: sb.rot }, { elev: sb.h }) } }
    }
    wall('plant', { quiet: true, score: (s, t, r) => corner(s, t, r) + (s.win ? 40 : 0) }); curtains()
  } else if (type === 'kitchen') {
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
    if (!runs.length || need.length) missed.push(...(runs.length ? need.map(k => DEF[k].name.toLowerCase()) : ['kitchen counter'])); if (area > 16) { const r = open(270, 200); if (r) put('island', r) }
    lamp(face.label)
  } else if (type === 'bath') {
    for (const i of kept) if (i.kind === 'toilet' || i.kind === 'vanity') keep.push({ ...front(i, 50), w: i.w - 4 })
    const sh = wall('shower', { quiet: true, w: 85, score: corner }) ?? wall('shower', { quiet: true, w: 75, score: corner }); if (!sh) missed.push('shower screen')
    if (!has('toilet')) wall('toilet', { clear: 35 }); const v = has('vanity') ?? wall('vanity', { w: area > 4 ? 80 : 60, clear: 40, quiet: true }) ?? wall('vanity', { w: 50, clear: 25 }); if (v) { over(v, 'mirror', 0, { w: v.w - 10 }); put('soap', { ...local(v, v.w / 2 - 11, -v.d / 2 + 9), rot: v.rot }) } lamp(face.label)
  } else if (type === 'study') { const k = wall('desk', { clear: 60, score: (s, t) => (s.win ? 60 : 0) + centred(s, t) }); if (k) put('task', { ...local(k, 0, k.d / 2 + 14), rot: k.rot + 180 }); wall('shelf', { quiet: true, clear: 40 }) ?? wall('tower', { clear: 40 }); wall('plant', { quiet: true }); lamp(face.label, H >= 240 ? 'fan' : 'ceiling'); blinds() }
  else if (/walk-in/i.test(face.room?.name ?? '')) { for (const w of [240, 200, 160, 130, 100]) if (wall('builtin', { w, clear: 60, score: centred, quiet: true, extra: { h: H - 2 } })) break; for (const w of [240, 200, 160, 130, 100]) if (wall('builtin', { w, clear: 60, score: centred, quiet: true, extra: { h: H - 2 } })) break; if (!out.length) missed.push('wardrobe'); lamp(face.label) }
  else if (type === 'utility') { wall('washer', { clear: 45 }); wall('tall', { clear: 40, quiet: true }); lamp(face.label) }
  else if (type === 'balcony') { const a = wall('armchair', { score: corner }); if (a) wall('side', { quiet: true, score: (_s, _t, r) => -dist(r, a) }); wall('plant', { quiet: true, score: corner }) }
  else lamp(face.label)
  function x0(s: Item) { return s.w / 2 + 18 }
  return { items: out, missed: [...new Set(missed)] }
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
