import { useMemo, useRef, useState, type ReactNode } from 'react'
import * as I from 'lucide-react'
import { clamp, metres, uid, type Cut, type Graph, type Item, type Level } from './model'
import { another, bends, cells, clash, cutsOf, hides, onRun, SHAPES, shapeUp, stick, stretch, wallOf } from './carpentry'
import type { Run } from './faces'
import { useStore } from './store'

type Grab = { t: 'move' | 'l' | 'r' | 't' | 'cut' | 'size'; id?: string; sx?: number; sy?: number; px: number; py: number; it: Item; at: number; first: boolean }
const DOT = 5.5
/** The opening's outline, drawn from its top left. */
const outline = (c: Cut, x: number, y: number) => {
  const { w, h } = c, r = c.shape === 'soft' ? Math.min(14, w / 2, h / 2) : 0, a = Math.min(w / 2, h)
  return c.shape === 'round' ? `M${x} ${y + h / 2}a${w / 2} ${h / 2} 0 0 1 ${w} 0a${w / 2} ${h / 2} 0 0 1 ${-w} 0z` : c.shape === 'arch' ? `M${x} ${y + h}V${y + a}a${w / 2} ${a} 0 0 1 ${w} 0V${y + h}z` : r ? `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z` : `M${x} ${y}h${w}v${h}h${-w}z`
}
/** A box-up on its wall, seen straight on. Drag it, its edges, or the openings in it. */
export function BoxFront({ L, graph, it, on, pick }: { L: Level; graph: Graph; it: Item; on: string; pick: (id: string) => void }) {
  const { edit, begin } = useStore(), ref = useRef<SVGSVGElement>(null), grab = useRef<Grab | null>(null), [held, hold] = useState<[number, number] | null>(null)
  const on_ = wallOf(L, graph, it), run = on_?.run, len = run?.len ?? it.w, at = on_?.at ?? it.w / 2, x0 = at - it.w / 2, H = L.height, cuts = cutsOf(it)
  const view: [number, number] = held ?? (len <= 420 ? [0, len] : (() => { const w = Math.min(len, Math.max(320, it.w * 1.25)), a = clamp(at - w / 2, 0, len - w); return [a, a + w] })()), W = view[1] - view[0], u = Math.max(W, H * 1.1) / 260, top = H - it.elev - it.h
  const pt = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: view[0] + ((e.clientX - r.x) / r.width) * W, y: (1 - (e.clientY - r.y) / r.height) * H } }
  const start = (g: Pick<Grab, 't' | 'id' | 'sx' | 'sy'>) => (e: React.PointerEvent) => { e.stopPropagation(); ref.current!.setPointerCapture(e.pointerId); const p = pt(e); grab.current = { ...g, px: p.x, py: p.y, it: { ...it, cuts }, at, first: true }; hold(view); pick(g.id ?? '') }
  const five = (n: number, marks: number[]) => { const m = marks.find(m => Math.abs(m - n) < 5); return m ?? Math.round(n / 5) * 5 }
  const move = (e: React.PointerEvent) => {
    const g = grab.current; if (!g) return; const p = pt(e), dx = p.x - g.px, dy = p.y - g.py, o = g.it; if (g.first) { if (Math.hypot(dx, dy) < u * 2.5) return; begin(); g.first = false }
    edit(l => { const i = l.items.find(q => q.id === it.id)!, a = g.at - o.w / 2, b = g.at + o.w / 2, edges = run ? [0, len, ...run.holes.flatMap(h => [h.x0, h.x1])] : []
      const snapW = (n: number, from: number, s: number) => edges.find(m => Math.abs(m - n) < 5) ?? from + s * Math.round(Math.abs(n - from) / 5) * 5
      const wide = (s: number, n: number) => { if (run) Object.assign(i, onRun(run, (s + n) / 2, n - s, i.d)); else i.w = n - s }
      if (g.t === 'move') { if (run) Object.assign(i, stick(l, graph, { ...i, w: o.w }, onRun(run, clamp(g.at + dx, o.w / 2, len - o.w / 2), o.w, o.d))) }
      if (g.t === 'r') { const n = clamp(snapW(b + dx, a, 1), a + 20, run ? len : a + 800); wide(a, n) }
      if (g.t === 'l') { const n = clamp(snapW(a + dx, b, -1), run ? 0 : b - 800, b - 20); wide(n, b); i.cuts = o.cuts!.map(c => ({ ...c, x: c.x + a - n })).filter(c => c.x + c.w > 5).map(c => c.x < 0 ? { ...c, w: c.w + c.x, x: 0 } : c) }
      if (g.t === 't') i.h = clamp(five(o.h + dy, [H - o.elev]), 20, H - o.elev)
      if (g.t === 'cut' || g.t === 'size') {
        const was = o.cuts!.find(c => c.id === g.id)!, now = cutsOf(i), c = { ...was }
        if (g.t === 'cut') { c.x = clamp(five(was.x + dx, [0, i.w - c.w, (i.w - c.w) / 2]), 0, i.w - c.w); c.y = clamp(five(was.y + dy, [0, i.h - c.h]), 0, i.h - c.h) }
        else {
          if (g.sx! > 0) c.w = clamp(five(was.x + was.w + dx, [i.w]), was.x + 10, i.w) - was.x; if (g.sx! < 0) { const n = clamp(five(was.x + dx, [0]), 0, was.x + was.w - 10); c.w = was.x + was.w - n; c.x = n }
          if (g.sy! > 0) c.h = clamp(five(was.y + was.h + dy, [i.h]), was.y + 10, i.h) - was.y; if (g.sy! < 0) { const n = clamp(five(was.y + dy, [0]), 0, was.y + was.h - 10); c.h = was.y + was.h - n; c.y = n }
        }
        if (!clash(now, c)) i.cuts = now.map(k => k.id === c.id ? c : k)
      }
    }, { live: true })
  }
  const end = () => { grab.current = null; hold(null) }, sel = cuts.find(c => c.id === on), Y = (y: number) => H - it.elev - y, body = it.color ?? '#efeeeb'
  const dot = (x: number, y: number, g: Parameters<typeof start>[0], cur: string, name: string) => <g key={name} className="bxdot" style={{ cursor: cur }} onPointerDown={start(g)} aria-label={name}><circle cx={x} cy={y} r={u * 10} fill="transparent" stroke="none" /><circle cx={x} cy={y} r={u * DOT} strokeWidth={u * 1.4} /></g>
  const shapes = useMemo(() => cells(it.w, it.h, cuts.map(c => ({ x0: c.x, x1: c.x + c.w, y0: c.y, y1: c.y + c.h }))), [it.w, it.h, it.cuts])
  return <svg ref={ref} className="front boxfront" style={{ aspectRatio: `${W} / ${H}` }} viewBox={`${view[0]} 0 ${W} ${H}`} role="group" aria-label={`Front of the box-up, ${metres(it.w)} wide and ${metres(it.h)} high`} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
    <rect x={view[0]} y={0} width={W} height={H} fill="#e6e4df" />
    {run?.holes.map((h, i) => <g key={i} className="hole"><rect x={h.x0} y={H - h.y1} width={h.x1 - h.x0} height={h.y1 - h.y0} />{h.kind === 'door' && <circle cx={h.x1 - 9} cy={H - 100} r={3} />}</g>)}
    <g className="bxbody" style={{ cursor: run ? 'move' : 'default' }} onPointerDown={start({ t: 'move' })}>{shapes.map((c, i) => <rect key={i} x={x0 + c.x0} y={Y(c.y1)} width={c.x1 - c.x0} height={c.y1 - c.y0} fill={body} />)}
      {it.front === 'doors' && shapes.filter(c => c.x1 - c.x0 > 60).flatMap((c, i) => { const n = Math.round((c.x1 - c.x0) / 50); return Array.from({ length: Math.max(0, n - 1) }, (_, k) => { const x = x0 + c.x0 + ((c.x1 - c.x0) * (k + 1)) / n; return <path key={i + '-' + k} d={`M${x} ${Y(c.y1)}V${Y(c.y0)}`} stroke="#0003" strokeWidth={u * .7} /> }) })}</g>
    {bends(it).map((r, e) => r > 0 && shapes.filter(c => e ? c.x1 > it.w - .1 : c.x0 < .1).map((c, k) => Array.from({ length: 5 }, (_, n) => { const x = Math.min(r * (1 - Math.sqrt(n / 5)), c.x1 - c.x0); return <rect key={e + '-' + k + '-' + n} x={e ? x0 + it.w - x : x0} y={Y(c.y1)} width={x} height={c.y1 - c.y0} fill="#000" fillOpacity={.09} pointerEvents="none" /> })))}
    <rect x={x0} y={top} width={it.w} height={it.h} fill="none" stroke="#161616" strokeWidth={u * 1.2} strokeDasharray={cuts.some(c => c.through) ? `${u * 3} ${u * 3}` : undefined} pointerEvents="none" />
    {cuts.map((c, n) => <g key={c.id} className={'bxcut' + (c.id === on ? ' on' : '')} role="button" tabIndex={0} aria-label={`Opening ${n + 1}, ${Math.round(c.w)} by ${Math.round(c.h)} centimetres`} onPointerDown={start({ t: 'cut', id: c.id })} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(c.id) } }}>
      {c.shape && <rect x={x0 + c.x} y={Y(c.y + c.h)} width={c.w} height={c.h} fill={body} />}<path d={outline(c, x0 + c.x, Y(c.y + c.h))} fill={c.through ? '#e6e4df' : c.tone === 'wood' ? '#a8845c' : c.tone === 'dark' ? '#3a3938' : '#c9c5bd'} stroke={c.id === on ? 'var(--blue)' : '#161616'} strokeWidth={u * (c.id === on ? 2.4 : 1)} />
      {!c.through && Array.from({ length: c.shelves ?? 0 }, (_, k) => { const y = Y(c.y + (c.h * (k + 1)) / ((c.shelves ?? 0) + 1)); return <path key={k} d={`M${x0 + c.x} ${y}h${c.w}`} stroke="#fff" strokeWidth={u * 1.4} /> })}{c.light && <path d={`M${x0 + c.x + c.w * .2} ${Y(c.y + c.h) + u * 4}h${c.w * .6}`} stroke="#ffd48a" strokeWidth={u * 2.4} />}
      {c.w > 28 * u && c.h > 14 * u && <text x={x0 + c.x + c.w / 2} y={Y(c.y + c.h / (c.through ? 2 : 2 * ((c.shelves ?? 0) + 1)))} fontSize={u * 10.5} textAnchor="middle" dominantBaseline="middle" fill={c.tone && !c.through ? '#fff' : '#161616'}>{Math.round(c.w)} × {Math.round(c.h)}</text>}</g>)}
    {sel ? ([[-1, 0], [1, 0], [0, -1], [0, 1]] as const).map(([a, b]) => dot(x0 + sel.x + sel.w * (a + 1) / 2, Y(sel.y + sel.h * (b + 1) / 2), { t: 'size', id: sel.id, sx: a, sy: b }, a ? 'ew-resize' : 'ns-resize', a ? (a < 0 ? 'Left side of the opening' : 'Right side of the opening') : b < 0 ? 'Bottom of the opening' : 'Top of the opening'))
      : <>{dot(clamp(x0, view[0] + u * 6, view[1]), Y(it.h / 2), { t: 'l' }, 'ew-resize', 'Left side')}{dot(clamp(x0 + it.w, view[0], view[1] - u * 6), Y(it.h / 2), { t: 'r' }, 'ew-resize', 'Right side')}{dot(at, Math.max(top, u * 6), { t: 't' }, 'ns-resize', 'Top')}</>}
  </svg>
}
const FORMS: [Cut['shape'], string, ReactNode][] = [[undefined, 'Square', <I.Square size={20} />], ['soft', 'Soft', <I.Squircle size={20} />], ['arch', 'Arch', <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 21V11a7 7 0 0 1 14 0v10z" /></svg>], ['round', 'Round', <I.Circle size={20} />]]
/** Says so when a box-up stands over a door or window, with the one-press fix. */
export function Covers({ L, graph, it, up }: { L: Level; graph: Graph; it: Item; up: (f: (i: Item) => void) => void }) { const w = wallOf(L, graph, it), hid = w && hides(it, w.run, w.at); return hid ? <div className="alert"><p><b>This covers a {hid.y < 5 ? 'door' : 'window'}.</b></p><button onClick={() => up(i => { i.cuts = [...cutsOf(i), hid] })}>Cut an opening for it</button></div> : null }
export function BoxShape({ L, graph, it, up, step, look }: { look?: (r: Run) => void; L: Level; graph: Graph; it: Item; up: (f: (i: Item) => void) => void; step: (o: { id: string; label: string; v: number; by?: number; min: number; max: number; unit?: string; on: (n: number) => void }) => ReactNode }) {
  const [on, pick] = useState(''), say = useStore(s => s.say), cuts = cutsOf(it), sel = cuts.find(c => c.id === on), w = wallOf(L, graph, it), span = w && stretch(w.run, w.at, it.w), full = !span || span[1] - span[0] - it.w < 1
  const cut = (f: (c: Cut) => void) => up(i => { const A = cutsOf(i).map(c => ({ ...c })), c = A.find(c => c.id === on)!; f(c); c.x = clamp(c.x, 0, i.w - c.w); c.y = clamp(c.y, 0, i.h - c.h); if (clash(A, c)) { say('That would run into another opening.'); return } i.cuts = A })
  const add = (through?: boolean) => { const c = another(it, through); if (!c) { say('There is no space left for another opening.'); return } up(i => { i.cuts = [...cutsOf(i), c] }); pick(c.id) }
  return <><BoxFront L={L} graph={graph} it={it} on={on} pick={pick} />{w && look && <button className="wide" onClick={() => look(w.run)}><I.Eye size={16} />See it straight on</button>}
    <p className="note">{sel ? 'Drag the opening to move it, or a dot to resize it.' : cuts.length ? 'Click an opening to change it. Drag a dot to resize the box-up.' : it.loose ? 'Drag a dot to resize it.' : 'Drag it along the wall, or drag a dot to resize it.'}</p>
    {sel ? <div className="bxsel"><h3>This opening</h3><div className="cards4">{FORMS.map(([k, n, i]) => <button key={n} aria-pressed={sel.shape === k} onClick={() => cut(c => { if (k) c.shape = k; else delete c.shape })}>{i}<span>{n}</span></button>)}</div>
      <div className="row two"><button aria-pressed={!sel.through} onClick={() => cut(c => { delete c.through })}>With a back</button><button aria-pressed={!!sel.through} onClick={() => cut(c => { c.through = true; delete c.tone; delete c.shelves })}>Cut right through</button></div>
      <button className="wide" aria-pressed={!!sel.light} onClick={() => cut(c => { if (c.light) delete c.light; else c.light = true })}><I.Lightbulb size={16} />{sel.light ? 'Light strip is on' : 'Add a light strip'}</button>
      {!sel.through && <><div className="chips">{([[undefined, 'Same colour'], ['wood', 'Wood inside'], ['dark', 'Dark inside']] as const).map(([k, n]) => <button key={n} aria-pressed={sel.tone === k} onClick={() => cut(c => { if (k) c.tone = k; else delete c.tone })}>{n}</button>)}</div>{step({ id: 'ct-s', label: 'Shelves inside', unit: '', by: 1, v: sel.shelves ?? 0, min: 0, max: Math.min(8, Math.max(0, Math.floor(sel.h / 15) - 1)), on: n => cut(c => { c.shelves = Math.round(n) }) })}</>}
      {step({ id: 'ct-w', label: 'Opening width', by: 5, v: sel.w, min: 10, max: it.w, on: n => cut(c => { c.x += (c.w - n) / 2; c.w = n }) })}{step({ id: 'ct-h', label: 'Opening height', by: 5, v: sel.h, min: 10, max: it.h, on: n => cut(c => { c.h = n }) })}{step({ id: 'ct-y', label: 'Up from the bottom', by: 5, v: sel.y, min: 0, max: it.h - sel.h, on: n => cut(c => { c.y = n }) })}
      <div className="row two"><button onClick={() => cut(c => { c.x = (it.w - c.w) / 2 })}><I.AlignCenterVertical size={16} />Centre it</button><button className="danger" onClick={() => { up(i => { i.cuts = cutsOf(i).filter(c => c.id !== on) }); pick('') }}><I.Trash2 size={16} />Remove</button></div><button className="primary wide" onClick={() => pick('')}>Done</button></div>
    : <><div className="row two"><button onClick={() => add()}><I.Plus size={16} />Add a niche</button><button onClick={() => add(true)}><I.Scissors size={16} />Cut a hole</button></div>
      <h3>Ready shapes</h3><div className="layouts">{SHAPES.map(s => <button key={s.id} title={s.name} onClick={() => { up(i => shapeUp(i, s.id, !!w && w.run.free[0] && !w.run.free[1])); pick('') }}><svg viewBox="0 0 40 28" aria-hidden><rect className="main" x=".5" y=".5" width="39" height="27" />{s.make(200, 260).map((c, k) => <path key={k} d={outline({ ...c, id: uid(), x: 0, y: 0, w: c.w / 200 * 39, h: c.h / 260 * 27 }, .5 + c.x / 200 * 39, .5 + (1 - (c.y + c.h) / 260) * 27)} fill="#fff" stroke="#a9a59d" strokeWidth=".8" />)}{s.dress?.curve && [3, 2, 1].map(n => <rect key={'c' + n} x={39.5 - n * 1.4} y=".5" width={n * 1.4} height="27" fill="#000" fillOpacity=".1" stroke="none" />)}</svg><span>{s.name}</span></button>)}</div>
      {!full && <button className="wide" onClick={() => up(i => { Object.assign(i, onRun(w!.run, (span![0] + span![1]) / 2, span![1] - span![0], i.d)) })}><I.MoveHorizontal size={16} />Fill this wall</button>}</>}</>
}
