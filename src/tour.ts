import { dist, faceAt, inside, project, type Pt } from './model'
import type { Engine } from './engine'
import type { Kept } from './scene'
import { lookAround, studio, FRAG, type Told } from './blender'

/** A walk through the finished home: one 360 picture for each standing spot, joined at the doorways. */
export type Spot = { id: string; room: string; name: string; x: number; y: number; yaw: number }
export type Way = { a: string; b: string; /** Where one steps through, in cm. */ at: Pt }
export type Route = { spots: Spot[]; ways: Way[]; map: { name: string; poly: Pt[] }[] }
export type Link = { to: string; x: number; y: number }
export type Tour = { doc: string; /** What the home looked like, to notice later changes. */ sig: string; light: string; grade: string; made: number; route: Route; pics: Record<string, Blob> }
export type Shown = { title: string; map: Route['map']; spots: (Spot & { url: string; links: Link[] })[] }

/** Where to stand in every room that can be walked to, and which spots lead to which. */
export function plotRoute(e: Engine): Route {
  const g = e.graph, L = e.doc.levels[e.level], rooms = g.faces.filter(f => f.room && f.area > 12000), spots: Spot[] = [], ways: Way[] = []
  for (const f of rooms) {
    const r = f.room!, a = e.openSpot(r.id); if (!a) continue; const add = (p: { x: number; y: number; yaw: number }, n: number, name: string) => spots.push({ id: r.id + '_' + n, room: r.id, name, ...p }); const b = f.area > 170000 ? e.openSpot(r.id, a) : undefined
    add(a, 1, r.name); if (b) add(b, 2, r.name + ', other side')
  }
  const W = e.solids, things = e.solid(), room = (p: number, q: Pt) => Math.min(...W.map(w => project(q, w.a, w.b).d - w.wall.t / 2)) >= p
  /** Nothing solid in between. Doors in the far wall itself do not count. */
  const clear = (a: Pt, b: Pt) => { const n = Math.ceil(dist(a, b) / 10); for (let i = 1; i < n; i++) if (!room(1, { x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n })) return false; return true }
  // Each room opens on its best view: far to look, with furniture in it, and not on a blank wall.
  for (const s of spots) {
    const free = (a: number) => { let d = 20; for (; d < 520 && room(1, { x: s.x - Math.sin(a) * d, y: s.y - Math.cos(a) * d }); d += 20); return d }, its = L.items.filter(i => !/^(patch|rug|curtain|blind|ac|ceiling)/.test(i.kind) && faceAt(g, i)?.room?.id === s.room), rays = Array.from({ length: 36 }, (_, i) => free(i * Math.PI / 18)); let best = -1
    for (let k = 0; k < 36; k++) {
      const a = k * Math.PI / 18; let q = 0; for (let j = -4; j <= 4; j++) q += rays[(k + j + 36) % 36] / 9
      for (const i of its) { const dx = i.x - s.x, dy = i.y - s.y, n = Math.hypot(dx, dy), c = (-Math.sin(a) * dx - Math.cos(a) * dy) / (n || 1); if (n > 70 && c > .8) q += (c - .6) * 2.5 * Math.min(140, Math.sqrt(i.w * Math.max(i.h, 40)) * .7) * (/^(sofa|bed|table|my_)/.test(i.kind) ? 1.5 : 1) }
      if (q > best) { best = q; s.yaw = a }
    }
  }
  const doors: { at: Pt; sides: [Pt, Pt] }[] = [], across = (a: Pt, b: Pt, m: Pt, off: number) => { const n = dist(a, b) || 1, x = -(b.y - a.y) / n * off, y = (b.x - a.x) / n * off; doors.push({ at: m, sides: [{ x: m.x + x, y: m.y + y }, { x: m.x - x, y: m.y - y }] }) }
  for (const o of L.openings) { if (o.kind === 'window' || o.kind === 'half' || o.sill > 20) continue; const w = L.walls.find(w => w.id === o.wall); if (!w) continue; const n = dist(w.a, w.b) || 1; across(w.a, w.b, { x: w.a.x + (w.b.x - w.a.x) * o.at / n, y: w.a.y + (w.b.y - w.a.y) * o.at / n }, w.t / 2 + 14) }
  for (const d of g.edges) if (d.wall.open) across(d.a, d.b, { x: (d.a.x + d.b.x) / 2, y: (d.a.y + d.b.y) / 2 }, 14)
  // A long hallway needs a stop of its own, or its doors could only be reached from far away.
  for (const f of rooms) for (let k = 0; k < 3; k++) {
    const id = f.room!.id, here = spots.filter(s => s.room === id), far = doors.flatMap(d => d.sides.some(p => faceAt(g, p)?.room?.id === id) && d.sides.some(p => { const o = faceAt(g, p)?.room?.id; return o && o !== id }) ? d.sides.filter(p => faceAt(g, p)?.room?.id === id) : []).filter(p => !here.some(s => dist(s, p) < 330 && clear(s, p))); if (!here.length || !far.length) break
    const xs = f.poly.map(p => p.x), ys = f.poly.map(p => p.y); let best: Pt | undefined, bs = 0
    for (let x = Math.min(...xs) + 20; x < Math.max(...xs); x += 20) for (let y = Math.min(...ys) + 20; y < Math.max(...ys); y += 20) { const p = { x, y }; if (!inside(p, f.poly) || !room(38, p) || things(p, 15)) continue; const got = far.filter(q => dist(p, q) < 330 && clear(p, q)); if (!got.length) continue; const s = got.length * 10 - got.reduce((n, q) => n + dist(p, q), 0) / got.length / 100 + (room(48, p) ? .5 : 0); if (s > bs) { bs = s; best = p } }
    if (!best) break; const to = here.sort((a, b) => dist(a, best!) - dist(b, best!))[0]; spots.push({ id: id + '_' + (here.length + 1), room: id, name: room(80, best) ? f.room!.name + ', near the doors' : k ? 'Hallway ' + (k + 1) : 'Hallway', ...best, yaw: Math.atan2(to.x - best.x, to.y - best.y) })
  }
  const near = (id: string, p: Pt, q: Pt) => { const all = spots.filter(s => s.room === id).sort((a, b) => dist(a, p) - dist(b, p)); return all.find(s => clear(s, q)) ?? all[0] }
  const join = (p: Pt, q: Pt, at: Pt) => { const A = faceAt(g, p)?.room?.id, B = faceAt(g, q)?.room?.id; if (!A || !B || A === B) return; const a = near(A, at, p), b = near(B, at, q); if (a && b && !ways.some(w => w.a === a.id && w.b === b.id || w.a === b.id && w.b === a.id)) ways.push({ a: a.id, b: b.id, at }) }
  for (const s of spots) { const mine = spots.filter(t => t !== s && t.room === s.room).sort((a, b) => dist(a, s) - dist(b, s)), seen = mine.filter(t => clear(s, t)); for (const t of seen.length ? seen : mine.slice(0, 1)) if (!ways.some(w => w.a === t.id && w.b === s.id)) ways.push({ a: s.id, b: t.id, at: { x: (s.x + t.x) / 2, y: (s.y + t.y) / 2 } }) }
  for (const d of doors) join(...d.sides, d.at)
  // Only what can really be walked to, starting from the biggest room.
  const start = [...spots].sort((a, b) => area(b.room) - area(a.room))[0], seen = new Set<string>(); function area(id: string) { return rooms.find(f => f.room!.id === id)!.area }
  for (const q = start ? [start.id] : []; q.length;) { const s = q.shift()!; if (seen.has(s)) continue; seen.add(s); for (const w of ways) { if (w.a === s) q.push(w.b); if (w.b === s) q.push(w.a) } }
  const order = [...seen]; return { spots: order.map(i => spots.find(s => s.id === i)!), ways: ways.filter(w => seen.has(w.a) && seen.has(w.b)), map: rooms.map(f => ({ name: f.room!.name, poly: f.poly })) }
}
/** The spots one can step to from here. Spots without a picture are passed straight through. */
export function linksFrom(r: Route, id: string, have: (id: string) => boolean): Link[] {
  const out: Link[] = [], seen = new Set([id]), q: { id: string; at?: Pt }[] = [{ id }]
  while (q.length) { const c = q.shift()!; for (const w of r.ways) { const n = w.a === c.id ? w.b : w.b === c.id ? w.a : ''; if (!n || seen.has(n)) continue; seen.add(n); const s = r.spots.find(s => s.id === n)!, here = r.spots.find(s => s.id === id)!, at = c.at ?? (s.room === here.room ? s : w.at); if (have(n)) out.push({ to: n, x: at.x, y: at.y }); else q.push({ id: n, at }) } }
  return out
}
export const signature = (d: { levels: unknown[]; style: unknown }, level: number) => { const l = d.levels[level] as Record<string, unknown>, s = JSON.stringify([l.walls, l.openings, l.items, l.faces, (l.rooms as object[]), d.style]); let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + s.length }
export const SIZES: Record<string, [number, number]> = { draft: [4096, 32], good: [6144, 64], best: [8192, 128] }

/** Takes the pictures one spot after another. Each finished one is handed over at once, so stopping loses nothing. */
export async function makeTour(e: Engine, spots: Spot[], o: { grade: string; day: number; lampsOn: boolean; mood?: string }, tell: (i: number, t: Told) => void, done: (s: Spot, b: Blob) => Promise<void>, stop: () => boolean) {
  const kept: { now?: Kept } = {}, [width, samples] = SIZES[o.grade]
  for (const [i, s] of spots.entries()) { if (stop()) return; e.stand(s.x, s.y, 0); await new Promise(r => setTimeout(r, 120)); const b = await studio(e, '360', { width, samples, day: o.day, lampsOn: o.lampsOn, mood: o.mood, kept }, t => tell(i, t), stop); if (!b) return; await done(s, b) }
}

// ---------- kept in this browser, one tour for each project
const db = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('myflat101-tours', 1); r.onupgradeneeded = () => r.result.createObjectStore('tours', { keyPath: 'doc' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
const run = async <T>(m: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => { const d = await db(); try { return await new Promise<T>((ok, no) => { const t = d.transaction('tours', m), r = f(t.objectStore('tours')); t.oncomplete = () => ok(r.result); t.onabort = t.onerror = () => no(t.error ?? r.error) }) } finally { d.close() } }
export const keepTour = (t: Tour) => run('readwrite', s => s.put(t))
export const findTour = (doc: string) => run<Tour | undefined>('readonly', s => s.get(doc)).catch(() => undefined)

// ---------- looking at it
export const TOUR_CSS = `.tour{position:relative;width:100%;height:100%;min-height:300px;overflow:hidden;background:#15171c;color:#fff;font:14px 'Geist Variable',system-ui,sans-serif}.tour canvas{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab;touch-action:none;outline:0;transition:opacity .25s}.tour canvas:active{cursor:grabbing}.tour canvas:focus-visible{outline:2px solid #fff;outline-offset:-4px}.tour canvas.away{opacity:0}.tour button{font:inherit;color:inherit;border:0;cursor:pointer}.tour .pin{position:absolute;left:0;top:0;display:flex;align-items:center;gap:7px;height:38px;padding:0 15px 0 12px;background:#fff;color:#15171c;font-weight:500;white-space:nowrap;border-radius:19px;box-shadow:0 2px 10px #0006}.tour .pin:hover,.tour .pin:focus-visible{background:#15171c;color:#fff;outline:2px solid #fff}.tour .where{position:absolute;left:14px;top:12px;margin:0;font-size:17px;font-weight:600;text-shadow:0 1px 4px #000a;pointer-events:none}.tour .full{position:absolute;right:12px;top:12px;height:36px;padding:0 14px;background:#15171cc9;border-radius:0}.tour .map{position:absolute;right:12px;bottom:12px;width:min(230px,34%);max-height:46%;background:#ffffffeb;padding:8px;box-sizing:border-box}.tour .map polygon{fill:#eceae5;stroke:#6b6e75;stroke-width:9;stroke-linejoin:round}.tour .map .dot{fill:#6b6e75;cursor:pointer}.tour .map .dot:hover{fill:#15171c}.tour .map .dot.on{fill:#c2410c}.tour .map .see{fill:#c2410c;opacity:.28;pointer-events:none}.tour .tip{position:absolute;left:14px;bottom:12px;margin:0;text-shadow:0 1px 4px #000a;pointer-events:none}`
/** The viewer. Plain code with nothing from outside, so the same function also runs in a saved page. */
export function tourView(root: HTMLElement, T: Shown, look: typeof lookAround, frag: string, css: string) {
  const el = <K extends keyof HTMLElementTagNameMap>(t: K, c: string, s = '') => { const n = document.createElement(t); n.className = c; if (s) n.textContent = s; box.append(n); return n }, NS = 'http://www.w3.org/2000/svg'
  const box = document.createElement('div'); box.className = 'tour'; const st = document.createElement('style'); st.textContent = css; box.append(st); root.append(box)
  const cv = el('canvas', ''); cv.tabIndex = 0; cv.setAttribute('aria-label', 'Tour. Drag or use the arrow keys to look around.'); const pins = el('div', ''), where = el('p', 'where'); where.setAttribute('aria-live', 'polite'); el('p', 'tip', 'Drag to look around. Click a label to go there.')
  const full = el('button', 'full', 'Full screen'); full.onclick = () => { document.fullscreenElement ? document.exitFullscreen() : box.requestFullscreen?.() }; const fs = () => { full.textContent = document.fullscreenElement === box ? 'Leave full screen' : 'Full screen' }; document.addEventListener('fullscreenchange', fs)
  // The little plan: every room, a dot for each spot, and which way one is facing.
  const P = T.map.flatMap(m => m.poly), X = P.map(p => p.x), Y = P.map(p => p.y), x0 = Math.min(...X), y0 = Math.min(...Y), w = Math.max(...X) - x0, h = Math.max(...Y) - y0, R = Math.max(w, h) * .03, svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `${x0 - 12} ${y0 - 12} ${w + 24} ${h + 24}`); svg.setAttribute('class', 'map')
  const add = (t: string, a: Record<string, string | number>) => { const n = document.createElementNS(NS, t); for (const k in a) n.setAttribute(k, '' + a[k]); svg.append(n); return n }; for (const m of T.map) add('polygon', { points: m.poly.map(p => p.x + ',' + p.y).join(' ') })
  const see = add('path', { class: 'see', d: `M0 0L${-R * 3} ${-R * 4.5}L${R * 3} ${-R * 4.5}Z` }), dots = T.spots.map(s => { const d = add('circle', { class: 'dot', cx: s.x, cy: s.y, r: R, role: 'button', tabindex: 0, 'aria-label': 'Go to ' + s.name }) as SVGElement, t = document.createElementNS(NS, 'title'); t.textContent = s.name; d.append(t); d.onclick = () => go(s.id); d.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(s.id) } }; return d }); box.append(svg)
  let now = T.spots[0], view: ReturnType<typeof look> | undefined, turn = 0, live = true, buttons: { b: HTMLButtonElement; at: Link }[] = []
  const place = (x: number, y: number, f: number, W: number, H: number) => {
    see.setAttribute('transform', `translate(${now.x} ${now.y}) rotate(${-x * 180 / Math.PI})`); const c = Math.cos(x), s = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), put: { b: HTMLButtonElement; X: number; Y: number; w: number }[] = []
    for (const { b, at } of buttons) {
      const dx = (at.x - now.x) / 100, dz = (at.y - now.y) / 100, dy = -.55, X1 = c * dx - s * dz, Z1 = s * dx + c * dz, Y1 = cy * dy + sy * Z1, Z2 = -sy * dy + cy * Z1
      if (Z2 > -.05) { b.style.visibility = 'hidden'; continue } const px = (X1 / -Z2 / (f * W / H) + 1) * W / 2, py = (1 - Y1 / -Z2 / f) * H / 2, bw = b.offsetWidth; if (px < -bw || px > W + bw || py < -40 || py > H + 40) { b.style.visibility = 'hidden'; continue } put.push({ b, X: px - bw / 2, Y: py - 19, w: bw })
    }
    put.sort((a, b) => a.Y - b.Y); put.forEach((p, i) => { for (const q of put.slice(0, i)) if (p.X < q.X + q.w + 6 && q.X < p.X + p.w + 6 && Math.abs(p.Y - q.Y) < 44) p.Y = q.Y + 44; p.b.style.visibility = 'visible'; p.b.style.transform = `translate(${Math.round(p.X)}px,${Math.round(p.Y)}px)` })
  }
  const go = (id: string, yaw?: number) => {
    const s = T.spots.find(s => s.id === id)!, t = ++turn, im = new Image(); cv.classList.add('away'); buttons.forEach(q => { q.b.disabled = true })
    im.onload = () => { if (!live || t !== turn) return; now = s; where.textContent = s.name; dots.forEach((d, i) => d.classList.toggle('on', T.spots[i] === s)); pins.replaceChildren(); buttons = s.links.map(at => { const b = document.createElement('button'), n = T.spots.find(q => q.id === at.to)!; b.className = 'pin'; b.style.visibility = 'hidden'; b.textContent = '↑ ' + n.name; b.onclick = () => { go(at.to, n.room === s.room ? Math.atan2(-(at.x - s.x), -(at.y - s.y)) : undefined); cv.focus() }; pins.append(b); return { b, at } })
      if (view) view.go(im, yaw ?? s.yaw); else view = look(cv, im, frag, { x: yaw ?? s.yaw, draw: place }); cv.classList.remove('away') }
    im.src = s.url
  }
  if (now) go(now.id); return () => { live = false; view?.(); document.removeEventListener('fullscreenchange', fs); box.remove() }
}
export const showTour = (root: HTMLElement, t: Shown) => tourView(root, t, lookAround, FRAG, TOUR_CSS)
export const shown = (t: Tour, title: string, url: (id: string) => string): Shown => { const have = (id: string) => !!t.pics[id]; return { title, map: t.route.map, spots: t.route.spots.filter(s => have(s.id)).map(s => ({ ...s, url: url(s.id), links: linksFrom(t.route, s.id, have) })) } }
/** The whole tour as one page that anyone can open, without Myflat101. Pictures are made a little lighter for sending. */
export async function tourPage(t: Tour, title: string) {
  const urls: Record<string, string> = {}
  for (const [id, b] of Object.entries(t.pics)) { const m = await createImageBitmap(b), c = document.createElement('canvas'); c.width = Math.min(6144, m.width); c.height = c.width / 2; const x = c.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(m, 0, 0, c.width, c.height); m.close(); urls[id] = c.toDataURL('image/jpeg', .84); c.width = c.height = 0 }
  const safe = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c'), name = title.replace(/[<>&]/g, '')
  return new Blob([`<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${name}</title><style>html,body{margin:0;height:100%;background:#15171c}</style><body><script>(${tourView.toString()})(document.body,${safe(shown(t, title, id => urls[id]))},${lookAround.toString()},${safe(FRAG)},${safe(TOUR_CSS)})</script></body></html>`], { type: 'text/html' })
}
