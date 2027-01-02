import { useFlow } from './flow'
import { placeOn, plans } from './Steps'
import { onWall } from './carpentry'
import { runs } from './faces'
import { arcs, plan as make2d, sane, SHUT } from './make'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from './store'
import { bends, stick } from './carpentry'
import { along as at, resize, wardrobe, bounds, clamp, clearSides, clipped, dist, extent, faceAt, lowered, metres, OPENING, project, roomFloor, spans, type Span, snapToWalls, uid, type Graph, type Item, type Level, type OpeningKind, type Pt, type Wall } from './model'
import { walled } from './flow'
import { build, magnet, normal, shotOf, square } from './moving'
import { settleWalls, slideTo } from './App'
import { DEF } from './catalog'
import { around, judge } from './gaps'
import { held, wantsOf } from './wants'
import { putWant, wantItem } from './Fit'
import { isOuter, clash, fit, join, LEAST, panes, part, runAt, moved, settleAll, straighten } from './walls'

const m = (cm: number) => (cm / 100).toFixed(2)
/** The uprights inside a built piece, seen from above, each `deep` cm long. */
const posts = (q: ReturnType<typeof make2d>, X: number, Y: number, deep: (x: number) => number) => q.xs.slice(1, -1).map((x, i) => q.boxes.some(b => (b.c === i || b.c === i + 1) && b.is !== 'gap') ? `M${X + x} ${Y}v${deep(x)}` : '').join('')
/** Architectural top-view symbols. Local origin is the item's centre; its back is at -d/2. */
type Drawn = Pick<Item, 'kind' | 'w' | 'd'> & Partial<Item>
/** Drawn again only when the piece itself changes. Where it stands is set around it, so moving one costs nothing here. */
const alike = ({ it: a }: { it: Drawn }, { it: b }: { it: Drawn }) => a === b || [...new Set([...Object.keys(a), ...Object.keys(b)])].every(k => k === 'x' || k === 'y' || a[k as keyof Drawn] === b[k as keyof Drawn])
export const Symbol = memo(function Symbol({ it }: { it: Drawn }) {
  const { w, d, kind: k } = it, X = -w / 2, Y = -d / 2
  const R = (x: number, y: number, a: number, b: number, r = 2) => <rect x={x} y={y} width={Math.max(0, a)} height={Math.max(0, b)} rx={r} />
  if ((k === 'made' || k === 'boxup') && it.curve) { const [l, r] = k === 'made' ? arcs({ w, d, h: it.h ?? 80, curve: it.curve, bend: it.bend }, sane(it.make)) : bends({ w, d, curve: it.curve, bend: it.bend, oval: it.oval }), rd = Math.min(r, d), ld = Math.min(l, d), outline = <path d={`M${X} ${Y}h${w}v${d - rd}${r ? `a${r} ${rd} 0 0 1 ${-r} ${rd}` : ''}h${-(w - l - r)}${l ? `a${l} ${ld} 0 0 1 ${-l} ${-ld}` : ''}z`} />
    if (k === 'boxup') return outline; const q = make2d(sane(it.make), { w, d, h: it.h ?? 80 }); return <>{outline}<path d={posts(q, X, Y, x => d - (x < l || x > w - r ? Math.max(l, r) * .5 : 0))} /></> }
  const body = R(X, Y, w, d, k.startsWith('sofa') || k.startsWith('bed') || k === 'armchair' || k === 'lounge' ? 7 : 1.5)
  if ((k === 'sofa2' || k === 'sofa3') && it.end) { const n = w > 190 ? w > 345 ? 4 : 3 : 2, s = (w - 16) / n, o = Math.min(80, w * .22); return <g transform={it.end === 'left' ? 'scale(-1 1)' : undefined}>{body}{R(X + 16, Y, w - 16 - o, 20, 4)}{Array.from({ length: n }, (_, i) => <g key={i}>{R(X + 16 + s * i, Y + 20, s, d - 22, 5)}</g>)}</g> }
  if (k === 'sofa2' || k === 'sofa3') { const n = w > 190 ? 3 : 2, s = (w - 30) / n; return <>{body}{R(X + 15, Y, w - 30, 20, 4)}{Array.from({ length: n }, (_, i) => <g key={i}>{R(X + 15 + s * i, Y + 20, s, d - 22, 5)}</g>)}</> }
  if (k === 'sofaL' && it.corner) { const b = Math.min(98, d * .48, w * .48), n = Math.max(1, Math.round((w - 15 - b) / 80)), s = (w - 15 - b) / n, m = Math.max(1, Math.round((d - 15 - b) / 80)), t = (d - 15 - b) / m; return <g transform={it.side === 'left' ? 'scale(-1 1)' : undefined}><path d={`M${X} ${Y}h${w}v${d}h${-b}v${-(d - b)}h${-(w - b)}z`} />{Array.from({ length: n }, (_, i) => <g key={i}>{R(X + 15 + s * i, Y + 20, s, b - 22, 5)}</g>)}{R(-X - b, Y + 20, b - 20, b - 22, 5)}{Array.from({ length: m }, (_, i) => <g key={'r' + i}>{R(-X - b + 2, Y + b + t * i, b - 22, t, 5)}</g>)}</g> }
  if (k === 'sofaL') { const b = Math.min(95, d * .58), c = (w - 30) / 3; return <g transform={it.side === 'left' ? 'scale(-1 1)' : undefined}><path d={`M${X} ${Y}h${w}v${d}h${-(c + 15)}v${-(d - b)}h${-(w - c - 15)}z`} />{R(X + 15, Y + 20, c, b - 22, 5)}{R(X + 15 + c, Y + 20, c, b - 22, 5)}{R(X + 15 + 2 * c, Y + 20, c, d - 22, 5)}</g> }
  if (k === 'sofaC') { const b = d * .315, c = w * .392; return <g transform={it.side === 'left' ? 'scale(-1 1)' : undefined}><path d={`M${X} ${Y}h${w}v${d}h${-c}v${-(d - b)}h${-(w - c)}z`} /><path d={`M${X + 14} ${Y + b}V${Y + 22}H${-X - 22}V${-Y - 14}h${22 - c}M${-X - c} ${Y + b}h${c - 22}M${-X - c} ${Y + b + (d - b - 14) / 2}h${c - 22}`} fill="none" /></g> }
  if (k.startsWith('bed')) return <>{body}{k === 'bedS' ? R(-28, Y + 14, 56, 36, 7) : <>{R(-w / 4 - w * .2, Y + 14, w * .4, 36, 7)}{R(w / 4 - w * .2, Y + 14, w * .4, 36, 7)}</>}<path d={`M${X} ${Y + 66}h${w}`} /></>
  if (['tableR', 'coffeeR', 'coffeeT', 'drum', 'pendantD', 'tablelampC', 'rugR', 'stool', 'pendant', 'ceiling', 'floorlamp', 'tablelamp', 'vase', 'pampas', 'branch', 'bowl', 'tray'].includes(k)) return <><ellipse rx={w / 2} ry={d / 2} />{DEF[k].lamp && <path d={`M${X * .6} 0H${-X * .6}M0 ${Y * .6}V${-Y * .6}`} />}</>
  if (k === 'chair' || k === 'armchair' || k === 'armchairW' || k === 'lounge' || k === 'task' || k === 'taskC' || k === 'chairD' || k === 'chairW') return <>{body}{R(X + 3, Y + 1, w - 6, d * .18, 3)}</>
  if (k === 'db') return <>{body}<path d={`M${X} ${-Y - 5}h${w}`} /><text className="mark" y={Math.min(6, d * .2)} textAnchor="middle" fontSize={Math.min(17, d * .62)} fontWeight={700} stroke="none" fill="#3b3e46" transform={it.rot === 180 ? 'rotate(180)' : undefined}>DB</text></>
  if (k === 'toilet') return <>{R(X, Y, w, 18, 3)}<ellipse cy={9} rx={w * .45} ry={d / 2 - 10} /></>
  if (k === 'vanity' || k === 'sink') return <>{body}<rect x={-w * .28} y={-d * .25} width={w * .56} height={d * .55} rx={9} /></>
  if (k === 'hob') return <>{body}{[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => <circle key={a + '' + b} cx={a * w * .22} cy={b * d * .2} r={9} />)}</>
  if (k === 'shower') return <>{body}<path d={`M${X} ${Y}L${-X} ${-Y}M${-X} ${Y}L${X} ${-Y}`} /><circle r={4} /></>
  if (k === 'bath') return <>{body}{R(X + 6, Y + 6, w - 12, d - 12, 18)}</>
  if (k === 'fan') return <><circle r={9} />{[0, 120, 240].map(a => <ellipse key={a} cx={w * .28} rx={w * .22} ry={8} transform={`rotate(${a + 20})`} />)}</>
  if (k === 'made') { const q = make2d(sane(it.make), { w, d, h: it.h ?? 80 }); return <>{body}<path d={posts(q, X, Y, () => d) + q.boxes.filter(b => SHUT(b.is)).map(b => `M${X + b.x0 + 2} ${-Y - 3}H${X + b.x1 - 2}`).join('')} /></> }
  if (k === 'builtin') { const q = wardrobe(it), r = q.at === 'right', x = r ? X + w - q.bay : X + q.bay, x0 = r ? X : x; return <>{body}<path d={(q.bay ? `M${x} ${Y}v${d}M${r ? x + 4 : X + 4} 0h${q.bay - 8}` + (q.opens !== 'front' ? `M${r ? -X - 4 : X + 4} ${Y + 4}v${d - 8}` : '') : '') + Array.from({ length: q.doors - 1 }, (_, i) => `M${x0 + (q.dw * (i + 1)) / q.doors} ${-Y - 5}v5`).join('')} /></> }
  if (k === 'wardrobe' || k === 'tall' || k === 'upper') return <>{body}<path d={`M${X} ${Y}L${-X} ${-Y}`} /></>
  if (k === 'washer') return <>{body}<circle r={w * .33} /></>
  if (k === 'stairs') return <>{body}<path d={Array.from({ length: 13 }, (_, i) => `M${X} ${Y + (d * (i + 1)) / 14}h${w}`).join('') + `M0 ${-Y - 8}V${Y + 8}m-8 9l8 -9l8 9`} /></>
  if (k.startsWith('plant')) return <>{Array.from({ length: 7 }, (_, i) => <ellipse key={i} cx={0} cy={-d * .25} rx={w * .11} ry={d * .24} transform={`rotate(${i * 51.4})`} />)}<circle r={w * .12} /></>
  return body
}, alike)
export const FLOOR_TINT = (c: string) => `color-mix(in srgb, ${c} 26%, white)`

export default function Plan({ level, graph, onWalker }: { level: Level; graph: Graph; onWalker?: (p: Pt) => void }) {
  const s = useStore(), { doc, sel, tool, set, edit, begin } = s, mini = !!onWalker
  const what = useFlow(f => f.what), step = useFlow(f => f.at), placing = !mini && s.panel === 'do' && step === 'place' && !!what
  /** While furniture is being tried, only that piece is measured. Rooms are measured when Dimensions is on and nothing is picked. */
  const fitting = !mini && s.panel === 'do' && step === 'fit', sized = s.dims, [over, setOver] = useState<Pt | null>(null)
  const hacking = !mini && s.panel === 'do' && step === 'wall'
  /** Outside walls stay put while designing. They only move while the floor plan itself is being corrected. */
  const rimmed = (w: Wall, at?: number) => s.panel !== 'plan' && isOuter(level, graph, w.id, at)
  const ref = useRef<SVGSVGElement>(null), [size, setSize] = useState({ w: 800, h: 600 }), [v, setV] = useState({ x: 0, y: 0, k: .7 }), vr = useRef(v); vr.current = v
  const [draft, setDraft] = useState<Pt | null>(null), [cur, setCur] = useState<Pt | null>(null), [ghost, setGhost] = useState<{ wall: Wall; at: number } | null>(null), [scale, setScale] = useState<[Pt, Pt] | null>(null), [len, setLen] = useState('')
  const drag = useRef<any>(null), touches = useRef(new Map<number, Pt>())
  const only = !mini && s.focus ? graph.faces.find(f => f.room?.id === s.focus) ?? null : null
  const frame = (w = size.w, h = size.h) => { const b = only ? extent(only.poly) : bounds(level), phone = innerWidth <= 800, pad = mini ? 8 : phone ? s.dims ? 34 : 14 : w < 600 ? 44 : 70, side = !mini && w > 900 ? 270 : 0, foot = !mini && !phone && w < 600 && h > 600 ? h * .42 : 0, W = w - side, H = h - foot, k = Math.min((W - pad * 2) / (b.x1 - b.x0 + 20), (H - pad * 2 - (foot ? 20 : 0)) / (b.y1 - b.y0 + 20)); setV({ k, x: W / 2 - ((b.x0 + b.x1) / 2) * k, y: H / 2 + (foot ? 14 : 0) - ((b.y0 + b.y1) / 2) * k }) }
  useEffect(() => { const el = ref.current!, ro = new ResizeObserver(() => { const w = el.clientWidth, h = el.clientHeight; if (w && h) { setSize({ w, h }); frame(w, h) } }); ro.observe(el); return () => ro.disconnect() }, [doc?.id, level.id, !!level.underlay, level.underlay?.w])
  const first = useRef(true); useEffect(() => { if (first.current) { first.current = false; return } if (!mini) frame() }, [only?.room?.id])
  useEffect(() => { setDraft(null); setScale(null); setGhost(null) }, [tool])
  useEffect(() => {
    const el = ref.current!, f = (e: WheelEvent) => { if (mini) return; e.preventDefault(); const r = el.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, o = vr.current
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= 80 && !e.deltaX) { const k = clamp(o.k * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016)), .08, 6), q = k / o.k; setV({ k, x: px - (px - o.x) * q, y: py - (py - o.y) * q }) } else setV({ ...o, x: o.x - e.deltaX, y: o.y - e.deltaY }) }
    el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f)
  }, [])
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter') { if (draft) { setDraft(null); edit(() => {}, { live: true, sync: true }) } else if (e.key === 'Escape') set({ tool: 'select', sel: null }) } }; if (!mini) window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [draft])
  const pt = (e: { clientX: number; clientY: number }): Pt => { const r = ref.current!.getBoundingClientRect(); return { x: (e.clientX - r.left - v.x) / v.k, y: (e.clientY - r.top - v.y) / v.k } }
  /** Snaps to corners, then walls, then straight lines, then a 5 cm grid. */
  const snap = (p: Pt, from?: Pt | null, free = false, skip?: (q: Pt) => boolean): Pt => {
    const tol = 12 / v.k, ends = level.walls.flatMap(w => [w.a, w.b]).filter(q => !skip?.(q))
    const c = ends.map(q => ({ q, d: dist(p, q) })).sort((a, b) => a.d - b.d)[0]; if (c && c.d < tol) return { ...c.q }
    let r = { ...p }; if (from && !free) { const a = Math.round(Math.atan2(p.y - from.y, p.x - from.x) / (Math.PI / 2)) * (Math.PI / 2), l = (p.x - from.x) * Math.cos(a) + (p.y - from.y) * Math.sin(a); r = { x: from.x + Math.cos(a) * l, y: from.y + Math.sin(a) * l } }
    for (const w of level.walls) { if (skip && (skip(w.a) || skip(w.b))) continue; const q = project(r, w.a, w.b); if (q.d < tol) { r = q.q; break } }
    const ax = ends.find(q => Math.abs(q.x - r.x) < tol * .6), ay = ends.find(q => Math.abs(q.y - r.y) < tol * .6), hor = from && Math.abs(r.y - from.y) < .01, ver = from && Math.abs(r.x - from.x) < .01
    if (!ver) r.x = ax ? ax.x : Math.round(r.x / 5) * 5; if (!hor) r.y = ay ? ay.y : Math.round(r.y / 5) * 5; return r
  }
  const nearWall = (p: Pt) => { const h = level.walls.filter(w => !w.open).map(w => ({ w, r: project(p, w.a, w.b) })).sort((a, b) => a.r.d - b.r.d)[0]; return h && h.r.d < 26 / v.k + h.w.t / 2 ? { wall: h.w, at: h.r.t * dist(h.w.a, h.w.b) } : null }
  /** The wall nearest to the pointer, in the room the pointer is in. */
  const spot = (p: Pt) => { const near = nearWall(p), f = faceAt(graph, p) ?? (near && [1, -1].map(k => { const l = dist(near.wall.a, near.wall.b) || 1, z = near.wall.t / 2 + 4; return faceAt(graph, { x: p.x - (near.wall.b.y - near.wall.a.y) / l * z * k, y: p.y + (near.wall.b.x - near.wall.a.x) / l * z * k }) }).find(Boolean)); if (!f) return null; const r = runs(level, graph, f).map(run => ({ run, d: project(p, run.a, run.b).d, x: (p.x - run.a.x) * run.r.x + (p.y - run.a.y) * run.r.y })).filter(q => q.run.len > 40).sort((a, b) => a.d - b.d)[0]; return r ? { run: r.run, x: clamp(r.x, 0, r.run.len) } : null }
  /** The way a new wall takes from where it started: straight, with a square corner if it needs one. Shift allows a slant. */
  const lead = (q: Pt, free = false) => free || !draft ? [draft ?? q, q] : square(shotOf(level), draft, q)
  const slant = useRef(false)
  const isOpening = (t: string): t is OpeningKind => t in OPENING
  const down = (e: React.PointerEvent) => {
    const p = pt(e); ref.current!.setPointerCapture(e.pointerId); touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (mini) { onWalker!(p); return }
    if (touches.current.size === 2) { drag.current = { t: 'pinch' }; return }
    if (e.button === 1 || e.button === 2) { drag.current = { t: 'pan', x: e.clientX, y: e.clientY, v }; return }
    if (tool === 'wall') { const q = snap(p, draft, e.shiftKey); if (draft) { if (dist(draft, q) < 5) { setDraft(null); return } const way = lead(q, e.shiftKey), to = way[way.length - 1], closes = level.walls.some(w => project(to, w.a, w.b).d < w.t / 2 + 1); let id: string | null = null; edit(l => { id = build(l, way) }, { sync: true }); setDraft(closes ? null : to); if (closes && id) walled(id) } else setDraft(q); return }
    if (tool === 'room') { const q = snap(p); setDraft(q); setCur(q); drag.current = { t: 'rect' }; return }
    if (tool === 'scale' || tool === 'measure') { const q = tool === 'measure' ? snap(p, draft, true) : p; if (draft && !scale && dist(draft, q) < 8) return; if (draft && !scale) { setScale([draft, q]); setLen('') } else { setScale(null); setDraft(q) } return }
    if (isOpening(tool)) { const h = nearWall(p); if (h) s.put(tool, h.wall.id, h.at); else s.say('Click on a grey wall.'); return }
    if (placing) { const q = spot(p); if (q) placeOn(q.run, q.x); else s.say('Click a wall, or the floor next to it.'); return }
    const h = (e.target as Element).closest('[data-h]')?.getAttribute('data-h')?.split(':'), base = { x: e.clientX, y: e.clientY, p, moved: false }
    if (!h) { drag.current = { ...base, t: 'pan', v, bg: true }; return }
    const [t, id] = h
    if (t === 'item' || t === 'rot' || t === 'size') { const it = level.items.find(i => i.id === id)!; set({ sel: { type: 'item', id } }); if (it.lock) { drag.current = { ...base, t: 'pan', v }; return } drag.current = { ...base, t, id, off: { x: it.x - p.x, y: it.y - p.y }, it } }
    else if (t === 'wall') { const w = level.walls.find(w => w.id === id)!, was = sel?.type === 'wall' && sel.id === id; set({ sel: { type: 'wall', id, at: project(p, w.a, w.b).t * dist(w.a, w.b), side: (p.y - w.a.y) * (w.b.x - w.a.x) - (p.x - w.a.x) * (w.b.y - w.a.y) >= 0 ? 1 : -1, ...(sel?.type === 'wall' && sel.design ? { design: true } : {}) } }); if (w.fixed || !was || rimmed(w)) { drag.current = { ...base, t: 'pan', v }; return } drag.current = { ...base, t, id, was: level.walls, shot: w.open ? null : shotOf(level), a: { ...w.a }, b: { ...w.b }, ends: level.walls.filter(k => !k.fixed && !rimmed(k)).map(k => ({ id: k.id, a: dist(k.a, w.a) < 3 ? 'a' : dist(k.a, w.b) < 3 ? 'b' : '', b: dist(k.b, w.a) < 3 ? 'a' : dist(k.b, w.b) < 3 ? 'b' : '' })) } }
    else if (t === 'end') { const w = level.walls.find(w => w.id === id)!, q = { ...w[h[2] as 'a' | 'b'] }; drag.current = { ...base, t, q, hits: level.walls.filter(k => !k.fixed && !rimmed(k)).flatMap(k => (['a', 'b'] as const).filter(x => dist(k[x], q) < 3).map(x => [k.id, x])) } }
    else if (t === 'edge') { drag.current = { ...base, t, id, end: h[2] === 'b' ? 1 : -1 } }
    else if (t === 'opening') { const o = level.openings.find(o => o.id === id)!, w = level.walls.find(w => w.id === o.wall)!; set({ sel: { type: 'opening', id } }); drag.current = w.fixed || rimmed(w, o.at) ? { ...base, t: 'pan', v } : { ...base, t, id, off: project(p, w.a, w.b).t * dist(w.a, w.b) - o.at } }
    else if (t === 'room') { drag.current = { ...base, t: 'pan', v, room: id } }
  }
  const move = (e: React.PointerEvent) => {
    const p = pt(e); if (mini) { if (touches.current.has(e.pointerId)) onWalker!(p); return }
    if (tool === 'wall') { slant.current = e.shiftKey; setCur(snap(p, draft, e.shiftKey)) } else if (tool === 'room') setCur(snap(p)); else if (tool === 'scale') setCur(p); else if (tool === 'measure') setCur(snap(p, draft, true)); else if (isOpening(tool)) setGhost(nearWall(p)); if (placing && !drag.current) setCur(p)
    const d = drag.current; if (!d) return
    if (d.t === 'pinch') { const q = touches.current.get(e.pointerId); if (!q) return; const o = [...touches.current].find(([i]) => i !== e.pointerId)?.[1]; if (!o) return; const v = vr.current, r = ref.current!.getBoundingClientRect(), k = clamp(v.k * dist({ x: e.clientX, y: e.clientY }, o) / (dist(q, o) || 1), .08, 6), z = k / v.k, cx = (o.x + e.clientX) / 2 - r.left, cy = (o.y + e.clientY) / 2 - r.top; setV(vr.current = { k, x: cx - (cx - v.x) * z + (e.clientX - q.x) / 2, y: cy - (cy - v.y) * z + (e.clientY - q.y) / 2 }); touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); return }
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 3) { d.moved = true; if (['item', 'rot', 'size', 'wall', 'end', 'opening', 'edge'].includes(d.t)) begin() }
    if (!d.moved) return; const live = { live: true }
    if (d.t === 'pan') setV({ ...v, x: d.v.x + e.clientX - d.x, y: d.v.y + e.clientY - d.y })
    if (d.t === 'item') { const q = { x: p.x + d.off.x, y: p.y + d.off.y }; edit(l => { const it = l.items.find(i => i.id === d.id)!; if (it.kind === 'boxup' && !e.altKey) { d.wide ??= it.w; Object.assign(it, stick(l, graph, { ...it, w: d.wide }, q)); return } const r = e.altKey ? { ...it, ...q } : snapToWalls(graph, { ...it, ...q }, !!DEF[it.kind].wall, wallT(graph, q)); it.x = r.x; it.y = r.y; it.rot = r.rot }, live) }
    if (d.t === 'rot') edit(l => { const it = l.items.find(i => i.id === d.id)!; let a = (Math.atan2(p.y - it.y, p.x - it.x) * 180) / Math.PI + 90; const q = Math.round(a / 45) * 45; a = Math.abs(a - q) < 6 && !e.shiftKey ? q : Math.round(a); it.rot = (a + 360) % 360 }, live)
    if (d.t === 'size') edit(l => { const it = l.items.find(i => i.id === d.id)!, o = d.it as Item, a = (o.rot * Math.PI) / 180, dx = p.x - d.p.x, dy = p.y - d.p.y, lx = dx * Math.cos(a) + dy * Math.sin(a), ly = -dx * Math.sin(a) + dy * Math.cos(a), w = Math.max(10, Math.round(o.w + lx)), h = Math.max(4, Math.round(o.d + ly)); it.w = w; it.d = h; const ox = (w - o.w) / 2, oy = (h - o.d) / 2; it.x = o.x + ox * Math.cos(a) - oy * Math.sin(a); it.y = o.y + ox * Math.sin(a) + oy * Math.cos(a) }, live)
    if (d.t === 'end') { const q = snap(p, null, true, x => dist(x, d.last ?? d.q) < 3); d.last = q; edit(l => { for (const [id, k] of d.hits) l.walls.find(w => w.id === id)![k as 'a' | 'b'] = { ...q } }, live) }
    if (d.t === 'wall' && d.shot) { const n = normal(d.shot.walls.find((w: Wall) => w.id === d.id)); slideTo(d.shot, d.id, magnet(d.shot, d.id, (p.x - d.p.x) * n.x + (p.y - d.p.y) * n.y), true); return }
    if (d.t === 'wall') { const L = dist(d.a, d.b), n = { x: -(d.b.y - d.a.y) / L, y: (d.b.x - d.a.x) / L }, o = Math.round(((p.x - d.p.x) * n.x + (p.y - d.p.y) * n.y) / 5) * 5, to = { a: { x: d.a.x + n.x * o, y: d.a.y + n.y * o }, b: { x: d.b.x + n.x * o, y: d.b.y + n.y * o } } as Record<string, Pt>; edit(l => { for (const h of d.ends) { const w = l.walls.find(w => w.id === h.id)!; if (h.a) w.a = { ...to[h.a] }; if (h.b) w.b = { ...to[h.b] } } }, live) }
    if (d.t === 'opening') edit(l => { const o = l.openings.find(o => o.id === d.id)!, h = nearWall(p); if (!h || h.wall.fixed || rimmed(h.wall, h.at)) return; const x = h.wall.id === o.wall ? h.at - d.off : h.at, r = runAt(l, h.wall.id, x, o.w - .5, o.id); if (!r) return; o.wall = h.wall.id; o.at = clamp(Math.round(x), r[0] + o.w / 2, Math.max(r[0] + o.w / 2, r[1] - o.w / 2)) }, live)
    // Pulling one edge leaves the other where it is, and stops at the next door, corner or wall.
    if (d.t === 'edge') edit(l => { const o = l.openings.find(o => o.id === d.id)!, w = l.walls.find(w => w.id === o.wall)!, r = runAt(l, o.wall, o.at, 1, o.id); if (!r) return; const n = dist(w.a, w.b), t = clamp(((p.x - w.a.x) * (w.b.x - w.a.x) + (p.y - w.a.y) * (w.b.y - w.a.y)) / n, r[0], r[1]), keep = o.at - (d.end * o.w) / 2, k = d.end > 0 ? t : keep, z = d.end > 0 ? keep : t; if (k - z < Math.min(o.w, LEAST[o.kind])) return; const W = clamp(Math.round(k - z), 1, r[1] - r[0]); o.w = W; o.at = keep + (d.end * W) / 2 }, live)
  }
  const up = (e: React.PointerEvent) => {
    touches.current.delete(e.pointerId); const d = drag.current; drag.current = null; if (!d) return
    if (d.t === 'rect' && draft && cur) { const { x: a, y: b } = draft, { x: c, y: f } = cur; setDraft(null); if (Math.abs(a - c) > 40 && Math.abs(b - f) > 40) edit(l => { const P = [{ x: a, y: b }, { x: c, y: b }, { x: c, y: f }, { x: a, y: f }]; P.forEach((q, i) => { const r = P[(i + 1) % 4]; if (!l.walls.some(w => project(q, w.a, w.b).d < 2 && project(r, w.a, w.b).d < 2)) l.walls.push({ id: uid(), a: { ...q }, b: { ...r }, t: 10 }) }) }, { sync: true }) }
    if (d.t === 'wall' && d.shot && d.moved) { settleWalls(); return }
    if ((d.t === 'wall' || d.t === 'end') && d.moved) edit(l => {
      const w = l.walls.find(w => w.id === d.id); straighten(l)
      // A dividing line always ends on walls. Dropped somewhere impossible, it goes back.
      if (w?.open) { const seeds = l.rooms.map(r => ({ x: r.x, y: r.y })); if (!moved(l, w.open, d.was)) { l.walls = JSON.parse(JSON.stringify(d.was)); l.rooms.forEach((r, i) => Object.assign(r, seeds[i])) } }
      else settleAll(l)
    }, { live: true, sync: true })
    if ((d.t === 'opening' || d.t === 'edge') && d.moved) edit(l => join(l, d.id), { live: true })
    if (d.t === 'pan' && !d.moved && (d.bg || d.room)) set({ sel: d.room ? { type: 'room', id: d.room } : null })
  }
  const applyScale = () => { // Nobody has a wall of 3.2 cm, so a small number is in metres.
    const t = parseFloat(len.replace(',', '.')), n = t < 20 ? t * 100 : t; if (!scale || !(n > 0) || !level.underlay) return; const f = n / dist(scale[0], scale[1]), b = bounds(level), wide = (level.walls.length ? Math.max(b.x1 - b.x0, b.y1 - b.y0) : level.underlay.w) * f
    if (wide > 8000 || wide < 150) { s.say(`That would make the home ${wide > 8000 ? Math.round(wide / 100) + ' m' : Math.round(wide) + ' cm'} long. Check the number, and type it in cm.`); return }
    edit(l => resize(l, f)); set({ tool: 'select', ...(level.walls.length ? s.stage ? { stage: 'check' as const } : {} : { stage: 'reading' as const }) }); if (level.walls.length) s.say(`Size set. Your home is now ${((b.x1 - b.x0) * f / 100).toFixed(1)} m wide.`, true) }
  const dims = useMemo(() => { const b = bounds(level); return level.walls.length ? b : null }, [level.walls])
  if (!doc) return null
  const lay = placing && cur ? (() => { const q = spot(cur); if (!q) return null; const w = plans(what!, level.height), f = onWall(level, graph, q.run, q.x, w.w, w.d); return f && { ...f, d: w.d, kind: w.kind, make: w.make } })() : null
  const bad = clash(level), hv = !mini && ghost && isOpening(tool) ? ((f, on) => ({ wall: ghost.wall, bad: ghost.wall.fixed || rimmed(ghost.wall, ghost.at) || !f && !on, ...(on ? { at: on.at, w: on.w } : f ?? { at: ghost.at, w: 60 }) }))(ghost.wall.fixed ? null : fit(level, ghost.wall.id, ghost.at, tool), level.openings.find(o => o.wall === ghost.wall.id && Math.abs(o.at - ghost.at) < o.w / 2)) : null
  const pv = !mini && s.preview && level.walls.find(w => w.id === s.preview!.wall), show = pv ? { wall: pv, at: s.preview!.at, w: s.preview!.w, bad: s.preview!.kind === 'hack' } : hv
  const px = 1 / v.k, selW = sel?.type === 'wall' && level.walls.find(w => w.id === sel.id), selO = sel?.type === 'opening' && level.openings.find(o => o.id === sel.id), selOW = selO && level.walls.find(w => w.id === selO.wall), selI = sel?.type === 'item' && level.items.find(i => i.id === sel.id), U = level.underlay, /* The uploaded picture is never touched up: it shows as it is, and only when asked for or needed. */ under = !!U && !mini && (U.visible || !level.walls.length || tool === 'scale'), selP = selW && sel?.at !== undefined && !mini ? part(level, selW.id, sel.at) : null
  /** Where the room names are written, so sizes keep clear of them. */
  const here = fitting && selI ? faceAt(graph, selI) : undefined, across = useMemo(() => sized && !mini && !selI && !only ? graph.faces.map(f => f.room && f.area > 9000 ? spans(clearSides(graph, f).poly) : []) : [], [graph, sized, mini, !selI, !only])
  const titles: Box[] = across.length ? graph.faces.flatMap(f => f.room && f.area > 9000 ? [{ x: f.label.x, y: f.label.y + 2 / v.k, w: Math.max(f.room.name.length * 7.2, 56) / v.k, h: 38 / v.k }] : []) : [], tapes = across.map(s => measures(s, 1 / v.k, titles))
  const near = fitting && selI ? selI.id : '', room = near && selI ? faceAt(graph, selI)?.room?.id ?? '' : '', now = useRef(level), whole = useRef(true)
  now.current = level
  // Move in on the room of the piece being tried, and back out afterwards. Never in the middle of a drag.
  useEffect(() => {
    if (!near && whole.current) return; let raf = 0, wait: ReturnType<typeof setTimeout>
    const move = () => { if (drag.current) { wait = setTimeout(move, 120); return } const it = near && now.current.items.find(i => i.id === near), f = it && faceAt(graph, it), b = f ? extent(f.poly) : bounds(level), pad = f ? 90 : 70, to = Math.min((size.w - pad * 2) / (b.x1 - b.x0), (size.h - pad * 2) / (b.y1 - b.y0), f ? 1.7 : 9), end = { k: to, x: size.w / 2 - (b.x0 + b.x1) / 2 * to, y: size.h / 2 - (b.y0 + b.y1) / 2 * to }, from = vr.current, t0 = performance.now(); whole.current = !near
      const step = () => { const q = Math.min(1, (performance.now() - t0) / 260), e = 1 - (1 - q) ** 3; setV({ k: from.k + (end.k - from.k) * e, x: from.x + (end.x - from.x) * e, y: from.y + (end.y - from.y) * e }); if (q < 1) raf = requestAnimationFrame(step) }; step() }
    move(); return () => { cancelAnimationFrame(raf); clearTimeout(wait) }
  }, [near, room])
  const order = [...level.items].sort((a, b) => (a.kind === 'patch' ? -1 : a.kind === 'db' ? 999 : DEF[a.kind].flat ? 0 : 1 + a.elev) - (b.kind === 'patch' ? -1 : b.kind === 'db' ? 999 : DEF[b.kind].flat ? 0 : 1 + b.elev))
  const box = scale && { left: ((scale[0].x + scale[1].x) / 2) * v.k + v.x, top: ((scale[0].y + scale[1].y) / 2) * v.k + v.y }
  /** Where a piece from the list lands: flush to a wall when it is let go near one. */
  const land = (id: string, p: Pt): Item | null => { const q = wantsOf(doc).find(w => w.id === id); if (!q) return null; const was = level.items.find(i => i.want === id), it = { ...wantItem(q), id: was?.id ?? 'new', rot: was?.rot ?? 0, elev: was?.elev ?? 0, x: p.x, y: p.y } as Item; return { ...it, ...snapToWalls(graph, it, !!DEF[it.kind].wall, wallT(graph, p)) } }
  const drop = (e: React.DragEvent) => { const wish = e.dataTransfer.getData('want'); setOver(null); if (wish) { e.preventDefault(); const r = land(wish, pt(e)); if (r) putWant(wish, r, r.rot); return } const k = e.dataTransfer.getData('kind'); if (k) { e.preventDefault(); s.addItem(k, pt(e)) } }
  return <div className={'plan' + (mini ? ' mini' : '')}>
    <svg ref={ref} data-tool={mini ? 'jump' : tool} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={e => e.preventDefault()} onDragOver={e => { e.preventDefault(); if (held.id) setOver(pt(e)) }} onDragLeave={() => setOver(null)} onDrop={drop} onDoubleClick={() => { if (tool === 'wall') setDraft(null) }}>
      <g transform={`translate(${v.x} ${v.y}) scale(${v.k})`}>
        {!mini && <Grid v={v} size={size} />}
        {U && under && <image href={U.src} x={U.x} y={U.y} width={U.w} height={U.h} opacity={U.visible ? U.opacity : .6} preserveAspectRatio="none" />}
        {graph.faces.map((f, i) => <polygon key={f.room?.id ?? i} data-h={f.room && tool === 'select' ? 'room:' + f.room.id : undefined} points={f.poly.map(p => p.x + ',' + p.y).join(' ')} fill={FLOOR_TINT(roomFloor(doc, f.room).color)} fillOpacity={under ? .45 : 1} className={sel?.type === 'room' && sel.id === f.room?.id ? 'room on' : 'room'} strokeWidth={2.5 * px} />)}
        {!mini && graph.faces.map(f => { const z = f.room?.ceiling && lowered(graph, f, level.height); return z ? <g key={'c' + f.room!.id} className="soffit" strokeWidth={1.4 * px} strokeDasharray={`${7 * px} ${5 * px}`} pointerEvents="none">{z.areas.map((a, i) => <polygon key={i} points={(a.hole ?? a.out).map(p => p.x + ',' + p.y).join(' ')} />)}</g> : null })}
        <g className="items" strokeWidth={Math.max(.8 * px, .7)} opacity={U?.visible && !level.walls.length ? .3 : tapes.length && !mini ? .35 : 1}>{order.filter(it => !fitting || DEF[it.kind]?.lamp !== 1 && it.kind !== 'curtain' && it.kind !== 'blind').map(it => <g key={it.id} data-h={'item:' + it.id} transform={`translate(${it.x} ${it.y}) rotate(${it.rot})`} className={(it.kind === 'patch' ? 'patch ' : DEF[it.kind].flat ? 'flat ' : it.elev > 60 ? 'high ' : '') + (selI && selI.id === it.id ? 'on' : '')}>{it.kind === 'patch' ? <polygon points={clipped(it, faceAt(graph, it)?.poly).map(p => p.x + ',' + p.y).join(' ')} fill={FLOOR_TINT(it.color ?? '#d2b48e')} strokeWidth={1.5 * px} /> : <Symbol it={it} />}</g>)}</g>
        <g>{level.walls.filter(w => w.open).map(w => <g key={w.id} data-h={'wall:' + (level.walls.some(v => v.id === w.open) ? w.open : w.id)} className={'divide' + (selW && selW.open === w.open ? ' on' : '')}><line x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} stroke="transparent" strokeWidth={22 * px} /><line x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} strokeWidth={2.5 * px} strokeDasharray={`${9 * px} ${6 * px}`} /></g>)}{level.walls.filter(w => !w.open).sort((a, b) => +!!a.fixed - +!!b.fixed).map(w => <line key={w.id} data-h={'wall:' + w.id} x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} strokeWidth={w.t} strokeLinecap="square" strokeDasharray={undefined} className={'wall' + (w.fixed ? ' fixed' : '') + (selW && selW.id === w.id && !selP ? ' on' : '')} />)}{hacking && graph.edges.filter(e => !e.wall.open && !e.wall.fixed && !isOuter(level, graph, e.wall.id, (e.from + e.to) / 2)).map((e, i) => <line key={'g' + i} data-h={'wall:' + e.wall.id} className="wall can" x1={e.a.x} y1={e.a.y} x2={e.b.x} y2={e.b.y} strokeWidth={e.wall.t} />)}{selW && !selW.open && selP && (() => { const a = at(selW, selP[0]), b = at(selW, selP[1]); return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={selW.t} className="wall on" pointerEvents="none" /> })()}</g>
        {level.openings.map(o => { const w = level.walls.find(w => w.id === o.wall); if (!w) return null; const p = at(w, o.at), a = (Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI, h = o.w / 2, t = w.t + .6, fs = o.flip ? -1 : 1, hs = o.hinge ? 1 : -1
          return <g key={o.id} data-h={'opening:' + o.id} transform={`translate(${p.x} ${p.y}) rotate(${a})`} className={'opening' + (sel?.type === 'opening' && sel.id === o.id ? ' on' : '') + (bad?.id === o.id ? ' bad' : '')} strokeWidth={Math.max(1.1 * px, 1)}>
            <rect x={-h} y={-t / 2} width={o.w} height={t} className={o.kind === 'half' ? 'hole low' : 'hole'} />{o.kind === 'half' ? <path d={`M${-h} ${-t / 2}H${h}M${-h} ${t / 2}H${h}M${-h} ${-t / 2}v${t}M${h} ${-t / 2}v${t}`} /> : o.kind === 'gap' ? <path d={`M${-h} ${-t / 2}v${t}M${h} ${-t / 2}v${t}`} /> : o.kind === 'door' ? <><path d={`M${-h} ${-t / 2}v${t}M${h} ${-t / 2}v${t}`} /><path d={o.shut || o.closed ? `M${-h} ${fs * (t / 2 - 2)}h${o.w}` : `M${hs * h} ${fs * t / 2}v${fs * o.w}`} strokeWidth={3} /><path d={o.shut || o.closed ? '' : `M${hs * h} ${fs * (t / 2 + o.w)}A${o.w} ${o.w} 0 0 ${hs * fs > 0 ? 1 : 0} ${-hs * h} ${fs * t / 2}`} className="thin" /></> : <><rect x={-h} y={-t / 2} width={o.w} height={t} fill="none" /><path d={o.kind === 'sliding' ? Array.from({ length: panes(o) }, (_, i) => { const n = panes(o), k = o.w / n; return `M${-h + k * i - (i ? 3 : 0)} ${i % 2 ? 1.6 : -1.6}h${k + (i ? 3 : 0) + (i < n - 1 ? 3 : 0)}` }).join('') : `M${-h} 0H${h}` + Array.from({ length: (o.panels ?? 1) - 1 }, (_, i) => `M${-h + (o.w * (i + 1)) / o.panels!} ${-t / 2}v${t}`).join('')} /></>}
          </g> })}
        {only && <><mask id="one-room"><rect x={-1e4} y={-1e4} width={3e4} height={3e4} fill="#fff" /><polygon points={only.poly.map(p => p.x + ',' + p.y).join(' ')} fill="#000" stroke="#000" strokeWidth={2 * Math.max(...graph.edges.filter(e => only.poly.some(p => project(p, e.a, e.b).d < 2)).map(e => e.wall.t / 2 + 1), 6)} strokeLinejoin="miter" /></mask><rect x={-1e4} y={-1e4} width={3e4} height={3e4} className="veil" mask="url(#one-room)" /></>}
        {!mini && graph.faces.map((f, i) => f.room && !(fitting && selI && f === here) && (!only || f === only) && f.area > 9000 && <g key={i} transform={`translate(${f.label.x} ${f.label.y}) scale(${px * clamp((Math.sqrt(f.area) * v.k) / (f.room.name.length * 6.6), .42, 1) * (innerWidth <= 800 ? clamp(girth(f.poly, f.label) * v.k / (f.room.name.length * 7.4), .5, 1) : 1)})`} className="tag" pointerEvents="none"><text y={-2}>{f.room.name}</text><text y={15} className="sub">{(f.area / 10000).toFixed(1)} m²</text></g>)}
        {dims && !mini && sized && !only && <Dims b={dims} px={px} />}{only && sized && <Sides g={graph} f={only} px={px} />}
        {selW && !selW.open && !mini && !pv && <><Tag a={selP ? at(selW, selP[0]) : selW.a} b={selP ? at(selW, selP[1]) : selW.b} px={px} k={selW.fixed || rimmed(selW) ? .5 : .24} />{!selW.fixed && !selW.open && !rimmed(selW) && (['a', 'b'] as const).map(k => <circle key={k} data-h={`end:${selW.id}:${k}`} cx={selW[k].x} cy={selW[k].y} r={7 * px} className="knob" strokeWidth={2 * px} />)}{!selW.fixed && !rimmed(selW) && (() => { const c = selP ? at(selW, (selP[0] + selP[1]) / 2) : at(selW, dist(selW.a, selW.b) / 2), r = (Math.atan2(selW.b.y - selW.a.y, selW.b.x - selW.a.x) * 180) / Math.PI, h = selW.t / 2 / px; return <g data-h={'wall:' + selW.id} className="slider" transform={`translate(${c.x} ${c.y}) rotate(${r}) scale(${px})`}><path d={`M0 ${-h - 6}v-16M-7 ${-h - 16}l7 -9 7 9M0 ${h + 6}v16M-7 ${h + 16}l7 9 7 -9`} /><rect x={-14} y={-h - 28} width={28} height={2 * h + 56} fill="transparent" stroke="none" /></g> })()}</>}
        {selI && !mini && <g transform={`translate(${selI.x} ${selI.y}) rotate(${selI.rot})`}><rect x={-selI.w / 2} y={-selI.d / 2} width={selI.w} height={selI.d} className="selbox" strokeWidth={1.8 * px} pointerEvents="none" />{!selI.lock && <><path d={`M0 ${-selI.d / 2}v${-26 * px}`} className="selbox" strokeWidth={1.5 * px} /><circle data-h={'rot:' + selI.id} cy={-selI.d / 2 - 26 * px} r={7 * px} className="knob" strokeWidth={2 * px} />{!selI.want && <rect data-h={'size:' + selI.id} x={selI.w / 2 - 6 * px} y={selI.d / 2 - 6 * px} width={12 * px} height={12 * px} rx={2 * px} className="knob" strokeWidth={2 * px} />}</>}</g>}
        {tapes.map((r, i) => !!r.length && <Tape key={i} list={r} px={px} />)}
        {(sized || fitting) && selI && !mini && <Size it={selI} k={v.k} />}
        {(sized || fitting) && selI && !mini && selI.kind !== 'patch' && !DEF[selI.kind].flat && DEF[selI.kind].lamp !== 1 && <Around L={level} it={selI} px={px} />}
        {over && held.id && (() => { const r = land(held.id, over); if (!r) return null; const j = judge(level, graph, r); return <><g className={'trying' + (j.state === 'no' ? ' bad' : '')} transform={`translate(${r.x} ${r.y}) rotate(${r.rot})`} strokeWidth={2 * px} pointerEvents="none"><Symbol it={r} /></g><Size it={r} k={v.k} />{j.state !== 'no' && <Around L={level} it={r} px={px} />}</> })()}
        {show && (() => { const p = at(show.wall, show.at), a = (Math.atan2(show.wall.b.y - show.wall.a.y, show.wall.b.x - show.wall.a.x) * 180) / Math.PI, t = show.wall.t + 8 * px; return <><rect transform={`translate(${p.x} ${p.y}) rotate(${a})`} x={-show.w / 2} y={-t / 2} width={show.w} height={t} className={show.bad ? 'ghost bad' : 'ghost'} strokeWidth={2 * px} pointerEvents="none" />{!show.bad && <Tag a={at(show.wall, show.at - show.w / 2)} b={at(show.wall, show.at + show.w / 2)} px={px} />}</> })()}
        {selO && selOW && !mini && !selOW.fixed && !rimmed(selOW, selO.at) && !pv && <>{selO.w * v.k > 84 && <Tag a={at(selOW, selO.at - selO.w / 2)} b={at(selOW, selO.at + selO.w / 2)} px={px} />}{(['a', 'b'] as const).map(k => { const q = at(selOW, selO.at + (k === 'a' ? -1 : 1) * selO.w / 2); return <circle key={k} data-h={`edge:${selO.id}:${k}`} cx={q.x} cy={q.y} r={9 * px} className="knob" strokeWidth={2.5 * px} /> })}</>}
        {lay && <g className="lay" transform={`translate(${lay.x} ${lay.y}) rotate(${lay.rot})`} strokeWidth={2 * px} pointerEvents="none"><Symbol it={{ ...lay, curve: useFlow.getState().curve, bend: lay.kind === 'boxup' ? 32 : undefined }} /></g>}
        {tool === 'wall' && cur && <><circle cx={cur.x} cy={cur.y} r={5 * px} className="dot" />{draft && <>{((W: Pt[]) => <><polyline points={W.map(p => p.x + ',' + p.y).join(' ')} fill="none" strokeWidth={10} className="ghostline" />{W.slice(1).map((p, i) => <Tag key={i} a={W[i]} b={p} px={px} />)}</>)(lead(cur, slant.current))}</>}</>}
        {tool === 'room' && draft && cur && <><rect x={Math.min(draft.x, cur.x)} y={Math.min(draft.y, cur.y)} width={Math.abs(cur.x - draft.x)} height={Math.abs(cur.y - draft.y)} className="ghost" /><Tag a={draft} b={{ x: cur.x, y: draft.y }} px={px} /><Tag a={{ x: cur.x, y: draft.y }} b={cur} px={px} /></>}
        {(tool === 'scale' || tool === 'measure') && draft && (scale?.[1] ?? cur) && (() => { const q = scale?.[1] ?? cur!; return <><line x1={draft.x} y1={draft.y} x2={q.x} y2={q.y} className="ruler" strokeWidth={2 * px} /><circle cx={draft.x} cy={draft.y} r={5 * px} className="dot" /><circle cx={q.x} cy={q.y} r={5 * px} className="dot" />{tool === 'measure' && <Tag a={draft} b={q} px={px} />}</> })()}
        {mini && <Walker px={px} />}
      </g>
    </svg>
    {box && tool === 'scale' && <form className="scalebox" style={box} onSubmit={e => { e.preventDefault(); applyScale() }}><label htmlFor="scale-len">How long is this in real life?</label><div><input id="scale-len" autoFocus inputMode="decimal" value={len} onChange={e => setLen(e.target.value)} placeholder="320" /><span>cm</span><button className="primary">Set size</button></div></form>}
    {!mini && <div className="zoom"><button aria-label="Zoom out" onClick={() => zoomBy(.8)}>−</button><button aria-label="Fit plan to view" onClick={() => frame()}>{Math.round(v.k * 100)}%</button><button aria-label="Zoom in" onClick={() => zoomBy(1.25)}>+</button></div>}
  </div>
  function zoomBy(q: number) { setV({ k: v.k * q, x: size.w / 2 - (size.w / 2 - v.x) * q, y: size.h / 2 - (size.h / 2 - v.y) * q }) }
}
export const wallT = (g: Graph, p: Pt) => g.edges.map(e => ({ t: e.wall.t, d: project(p, e.a, e.b).d })).sort((a, b) => a.d - b.d)[0]?.t ?? 10
function Grid({ v, size }: { v: { x: number; y: number; k: number }; size: { w: number; h: number } }) {
  const st = v.k > .35 ? 50 : 100, x0 = Math.floor(-v.x / v.k / st) * st, y0 = Math.floor(-v.y / v.k / st) * st, nx = Math.ceil(size.w / v.k / st) + 2, ny = Math.ceil(size.h / v.k / st) + 2
  if (nx * ny > 40000) return null; let a = '', b = ''; for (let i = 0; i < nx; i++) { const x = x0 + i * st, p = `M${x} ${y0}v${ny * st}`; x % 500 ? (a += p) : (b += p) } for (let i = 0; i < ny; i++) { const y = y0 + i * st, p = `M${x0} ${y}h${nx * st}`; y % 500 ? (a += p) : (b += p) }
  return <g className="grid" strokeWidth={1 / v.k} pointerEvents="none"><path d={a} /><path d={b} className="major" /></g>
}
/** The dot on the small plan moves by itself, so walking never redraws the rest of the interface. */
export const walkAt = { x: 0, y: 0, yaw: 0, on: () => {}, move(p: { x: number; y: number; yaw: number }) { Object.assign(walkAt, p); walkAt.on() } }
function Walker({ px }: { px: number }) {
  const g = useRef<SVGGElement>(null)
  useEffect(() => { const f = walkAt.on = () => g.current?.setAttribute('transform', `translate(${walkAt.x} ${walkAt.y}) rotate(${(-walkAt.yaw * 180) / Math.PI}) scale(${px})`); f(); return () => { walkAt.on = () => {} } }, [px])
  return <g ref={g} className="walker"><path d="M0 0L-15 -30A34 34 0 0 1 15 -30Z" /><circle r={6} /></g>
}
/** Every side of one room, wall face to wall face. */
function Sides({ g, f, px }: { g: Graph; f: Graph['faces'][number]; px: number }) {
  const { poly, sides } = clearSides(g, f), sg = poly.reduce((n, p, i) => { const q = poly[(i + 1) % poly.length]; return n + p.x * q.y - q.x * p.y }, 0) > 0 ? 1 : -1, o = 15 * px * sg
  return <g pointerEvents="none">{sides.filter(s => s.len > 30).map((s, i) => { const u = { x: (s.b.x - s.a.x) / s.len, y: (s.b.y - s.a.y) / s.len }, a = { x: s.a.x - u.y * o, y: s.a.y + u.x * o }, b = { x: s.b.x - u.y * o, y: s.b.y + u.x * o }, t = metres(s.len), w = t.length * 7.4 + 10; return <g key={i}><path className="ruler" strokeWidth={1.3 * px} d={`M${a.x} ${a.y}L${b.x} ${b.y}M${a.x - u.y * 5 * px} ${a.y + u.x * 5 * px}l${u.y * 10 * px} ${-u.x * 10 * px}M${b.x - u.y * 5 * px} ${b.y + u.x * 5 * px}l${u.y * 10 * px} ${-u.x * 10 * px}`} /><g className="len" transform={`translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2}) scale(${px})`}><rect x={-w / 2} y={-10} width={w} height={20} rx={5} /><text y={4.5}>{t}</text></g></g> })}</g>
}
/** How wide a room is where its name stands. */
const girth = (P: Pt[], c: Pt) => { let l = -Infinity, r = Infinity; P.forEach((a, i) => { const b = P[(i + 1) % P.length]; if (a.y > c.y === b.y > c.y) return; const x = a.x + (b.x - a.x) * (c.y - a.y) / (b.y - a.y); if (x < c.x) l = Math.max(l, x); else r = Math.min(r, x) }); return isFinite(r - l) ? 2 * Math.min(c.x - l, r - c.x) : 0 }
type Box = { x: number; y: number; w: number; h: number }
const touch = (a: Box, b: Box) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2
/** One measure: an arrow from end to end, with its length on it. */
type Measure = { a: Pt; b: Pt; at: Pt; t: string }
const wide = (t: string) => t.length * 7.4 + 10
/** The measures across and down one room, beside its name and clear of each other. */
function measures(S: Span[], px: number, names: Box[]): Measure[] {
  const out: Measure[] = [], taken = [...names]
  for (const s of S) {
    const len = s.to - s.from, t = metres(len), w = wide(t) * px, h = 20 * px; if (len < w) continue; let best: Measure | undefined, over: Measure | undefined
    for (const e of [16, -16, 30, -30, 50, -50, 80, -80, 11, -11]) for (const f of [.5, .3, .7]) { if (best || (s.hi - s.lo) < Math.abs(e) * px + 10 * px) continue
      const v = e > 0 ? s.lo + e * px : s.hi + e * px, u = s.from + len * f, on = (n: number): Pt => s.across ? { x: n, y: v } : { x: v, y: n }, at = on(u), box = s.across ? { ...at, w, h } : { ...at, w: h, h: w }; if (Math.abs(u - s.from) < w / 2 || Math.abs(s.to - u) < w / 2 || taken.some(q => touch(q, box))) continue
      // A line through the room's name is only for when there is no other place.
      const r = { a: on(s.from), b: on(s.to), at, t }, line = s.across ? { x: (s.from + s.to) / 2, y: v, w: len, h: 2 * px } : { x: v, y: (s.from + s.to) / 2, w: 2 * px, h: len }; if (names.some(q => touch(q, line))) over ??= r; else best = r }
    const r = best ?? over; if (r) { out.push(r); const flat = r.a.y === r.b.y; taken.push({ ...r.at, w: flat ? w : h, h: flat ? h : w }) }
  }
  return out
}
/** Draws measures as arrows, the way a tape is laid. */
function Tape({ list, px, cls = '' }: { list: Measure[]; px: number; cls?: string }) {
  return <g className={'tape ' + cls} pointerEvents="none">{list.map((r, i) => { const l = dist(r.a, r.b) || 1, x = (r.b.x - r.a.x) / l * px, y = (r.b.y - r.a.y) / l * px, w = wide(r.t), tip = (p: Pt, k: number) => `M${p.x + (x * 7 - y * 4) * k} ${p.y + (y * 7 + x * 4) * k}L${p.x} ${p.y}L${p.x + (x * 7 + y * 4) * k} ${p.y + (y * 7 - x * 4) * k}`; return <g key={i}><path strokeWidth={1.5 * px} d={`M${r.a.x} ${r.a.y}L${r.b.x} ${r.b.y}${tip(r.a, 1)}${tip(r.b, -1)}`} /><g transform={`translate(${r.at.x} ${r.at.y}) rotate(${Math.abs(y) > Math.abs(x) ? -90 : 0}) scale(${px})`}><rect x={-w / 2} y={-9} width={w} height={18} rx={4} /><text y={4.5}>{r.t}</text></g></g> })}</g>
}
/** How big a piece is, along two of its own sides: just inside it, or just outside when it is small. */
function Size({ it, k }: { it: Item; k: number }) {
  const d = DEF[it.kind]; if (!d || it.kind === 'patch' || d.lamp === 1 || d.mount) return null
  const px = 1 / k, up = Math.abs(Math.sin((it.rot * Math.PI) / 180)) > .7, a = up ? it.d : it.w, b = up ? it.w : it.d, x = it.x - a / 2, y = it.y - b / 2, out = Math.min(a, b) * k < 80, A = Math.round(a) + ' cm', B = Math.round(b) + ' cm', v = y + (out ? b + 13 * px : 14 * px), u = x + (out ? a + 13 * px : 14 * px)
  return <Tape px={px} cls="mine" list={[{ a: { x, y: v }, b: { x: x + a, y: v }, at: { x: it.x, y: v }, t: A }, { a: { x: u, y }, b: { x: u, y: y + b }, at: { x: u, y: it.y + (out ? 0 : 10 * px) }, t: B }]} />
}
/** Free space around a piece, in cm, straight out to what is there. Each label takes the first spot by its line that is still free. */
function Around({ L, it, px }: { L: Level; it: Item; px: number }) {
  const up = Math.abs(Math.sin((it.rot * Math.PI) / 180)) > .7, box = (x: number, y: number, w: number, h: number) => ({ x, y, w: w * px, h: h * px }), X = up ? it.d : it.w, Y = up ? it.w : it.d, small = Math.min(X, Y) / px < 80, taken = [box(it.x, it.y + (small ? Y / 2 + 13 * px : 14 * px - Y / 2), 66, 20), box(it.x + (small ? X / 2 + 13 * px : 14 * px - X / 2), it.y, 20, 66)]
  return <g pointerEvents="none">{around(L, it).filter((r, _, all) => r.cm >= 3 && !all.some(q => q !== r && q.dir === r.dir && q.cm < r.cm)).map((r, i) => {
    const l = dist(r.a, r.b) || 1, u = { x: (r.b.x - r.a.x) / l, y: (r.b.y - r.a.y) / l }, k = 5 * px, t = `${Math.round(r.cm)} cm`, w = t.length * 7.2 + 8, flat = Math.abs(u.x) > .7, short = l / px < (flat ? w : 20) + 6, side = (flat ? 17 : w / 2 + 8) * px, tight = r.dir === 'front' && r.cm < (r.item && /^(coffee|side|ottoman)/.test(r.item.kind) ? 30 : 60)
    const spots = [.5, .3, .7, .15, .85].flatMap(f => (short ? [1, -1] : [0, 1, -1]).map(o => box(r.a.x + (r.b.x - r.a.x) * f + (flat ? 0 : o * side), r.a.y + (r.b.y - r.a.y) * f - (flat ? o * side : 0), w, 20))), at = spots.find(s => !taken.some(q => Math.abs(s.x - q.x) < (s.w + q.w) / 2 && Math.abs(s.y - q.y) < (s.h + q.h) / 2)) ?? spots[0]; taken.push(at)
    return <g key={i} className={'around' + (tight ? ' tight' : '')}><path strokeWidth={1.6 * px} d={`M${r.a.x} ${r.a.y}L${r.b.x} ${r.b.y}M${r.a.x - u.y * k} ${r.a.y + u.x * k}l${u.y * 2 * k} ${-u.x * 2 * k}M${r.b.x - u.y * k} ${r.b.y + u.x * k}l${u.y * 2 * k} ${-u.x * 2 * k}`} /><g transform={`translate(${at.x} ${at.y}) scale(${px})`}><rect x={-w / 2} y={-10} width={w} height={20} rx={4} /><text y={4.5}>{t}</text></g></g> })}</g>
}
function Tag({ a, b, px, k = .5 }: { a: Pt; b: Pt; px: number; k?: number }) { const L = dist(a, b); if (L < 5) return null; const t = m(L) + ' m', w = t.length * 7.4 + 12; return <g transform={`translate(${a.x + (b.x - a.x) * k} ${a.y + (b.y - a.y) * k}) scale(${px})`} className="len" pointerEvents="none"><rect x={-w / 2} y={-11} width={w} height={22} rx={5} /><text y={4.5}>{t}</text></g> }
function Dims({ b, px }: { b: { x0: number; y0: number; x1: number; y1: number }; px: number }) {
  const o = 34 * px, k = 5 * px; return <g className="dims" strokeWidth={px} pointerEvents="none"><path d={`M${b.x0} ${b.y0 - o}H${b.x1}M${b.x0} ${b.y0 - o - k}v${2 * k}M${b.x1} ${b.y0 - o - k}v${2 * k}M${b.x0 - o} ${b.y0}V${b.y1}M${b.x0 - o - k} ${b.y0}h${2 * k}M${b.x0 - o - k} ${b.y1}h${2 * k}`} />
    <g transform={`translate(${(b.x0 + b.x1) / 2} ${b.y0 - o - 8 * px}) scale(${px})`}><text>{m(b.x1 - b.x0)} m</text></g><g transform={`translate(${b.x0 - o - 8 * px} ${(b.y0 + b.y1) / 2}) rotate(-90) scale(${px})`}><text>{m(b.y1 - b.y0)} m</text></g></g>
}
