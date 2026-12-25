import { useEffect, useMemo, useRef, useState } from 'react'
import * as I from 'lucide-react'
import { clamp, metres, uid, type Doc, type Graph, type Level } from './model'
import { faceOf, GROUPS, LAYOUTS, lines, LOOK, lookName, LOOKS, openFace, runs, slide, whole, type Look, type Part, type Run } from './faces'
import { PAINTS, paintOf } from './paints'
import { useStore } from './store'
import { Code } from './Own'

const pic = (look: string, color: string) => import('./materials').then(m => m.lookPic(look, color))
const usePic = (look?: string, color?: string) => { const [u, set] = useState(''); useEffect(() => { let off = false; set(''); if (look && color && look !== 'paint') pic(look, color).then(v => { if (!off) set(v) }).catch(() => {}); return () => { off = true } }, [look, color]); return u }
const Tile = ({ look, color, name, on, pick }: { look: string; color: string; name: string; on: boolean; pick: () => void }) => { const u = usePic(look, color); return <button aria-pressed={on} title={name} onClick={pick}><i style={{ background: u ? `url(${u}) center/cover` : color }} /><span>{name}</span></button> }
/** Every Nippon colour on the card, by name or code. */
export function Paints({ v, on }: { v?: string; on: (c: string) => void }) {
  const [q, setQ] = useState(''), t = q.trim().toLowerCase(), L = t ? PAINTS.filter(p => p[0].toLowerCase().includes(t) || p[1].toLowerCase().replace(' ', '').includes(t.replace(/\s/g, ''))) : PAINTS, now = paintOf(v)
  return <div className="paints"><label className="search"><I.Search size={16} /><input aria-label="Find a paint colour" placeholder="Name or code, such as NP 8208" value={q} onChange={e => setQ(e.target.value)} /></label>
    {L.length ? <div className="paintgrid">{L.map(p => <button key={p[1]} aria-label={`${p[0]}, ${p[1]}`} title={`${p[0]} · ${p[1]}`} aria-pressed={v?.toLowerCase() === p[2]} style={{ background: p[2] }} onClick={() => on(p[2])} />)}</div> : <p className="note">No colour matches “{q}”.</p>}
    <div className="clothnow"><span>{now ? <><b>{now[0]}</b> Nippon Paint {now[1]}</> : v ? 'Your own colour' : 'Pick a colour'}</span><Code id="pt-code" v={v} on={on} /><label className="own"><i style={{ background: v ?? '#fff' }} /><I.Pipette size={14} />Any colour<input type="color" aria-label="Any paint colour" value={v ?? '#ffffff'} onChange={e => on(e.target.value)} /></label></div>
    <p className="note">From Nippon’s 2024 Malaysia card. Screens shift colours, so check a real card before you buy.</p></div>
}
/** A wall seen straight on, in centimetres. */
export function WallFront({ run, H, parts, base, on, pick, drag }: { run: Run; H: number; parts: Part[]; base: string; on?: string; pick?: (id: string) => void; drag?: (k: 'x' | 'y', was: number, to: number, first: boolean) => number }) {
  const W = run.len, ref = useRef<SVGSVGElement>(null), hold = useRef<{ k: 'x' | 'y'; at: number; first: boolean } | null>(null), px = Math.max(W, H) / 260, id = useMemo(uid, [])
  const move = (e: React.PointerEvent) => { const h = hold.current; if (!h || !drag) return; const r = ref.current!.getBoundingClientRect(), v = h.k === 'x' ? (e.clientX - r.x) / r.width : 1 - (e.clientY - r.y) / r.height; h.at = drag(h.k, h.at, clamp(v, 0, 1), h.first); h.first = false }
  return <svg ref={ref} className="front" style={{ aspectRatio: `${W} / ${H}` }} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`Wall, ${metres(W)} wide and ${metres(H)} high`} onPointerMove={move} onPointerUp={() => { hold.current = null }}>
    {parts.map((p, i) => <Bit key={p.id} p={p} W={W} H={H} base={base} n={i} id={id} on={on === p.id} px={px} pick={pick && (() => pick(p.id))} />)}
    {run.holes.map((h, i) => <g key={i} className="hole"><rect x={h.x0} y={H - h.y1} width={h.x1 - h.x0} height={h.y1 - h.y0} />{h.kind === 'window' && <path d={`M${(h.x0 + h.x1) / 2} ${H - h.y1}V${H - h.y0}`} />}{h.kind === 'door' && <circle cx={h.x1 - 9} cy={H - 100} r={3} />}</g>)}
    {on && parts.filter(p => p.id === on).map(p => <rect key="on" className="sel" x={p.x0 * W + px} y={(1 - p.y1) * H + px} width={Math.max(1, (p.x1 - p.x0) * W - 2 * px)} height={Math.max(1, (p.y1 - p.y0) * H - 2 * px)} strokeWidth={px * 2.6} />)}
    {drag && lines(parts).map((l, i) => { const v = l.x !== undefined, q = v ? { x1: l.x! * W, x2: l.x! * W, y1: (1 - l.to) * H, y2: (1 - l.from) * H } : { x1: l.from * W, x2: l.to * W, y1: (1 - l.y!) * H, y2: (1 - l.y!) * H }, mx = (q.x1 + q.x2) / 2, my = (q.y1 + q.y2) / 2; return <g key={i} className={'cutline ' + (v ? 'v' : 'h')} onPointerDown={e => { ref.current!.setPointerCapture(e.pointerId); hold.current = { k: v ? 'x' : 'y', at: v ? l.x! : l.y!, first: true } }}><line {...q} strokeWidth={px * 14} stroke="transparent" /><line {...q} strokeWidth={px * 1.4} stroke="#fff" /><circle cx={mx} cy={my} r={px * 5.5} strokeWidth={px * 1.4} /></g> })}
  </svg>
}
function Bit({ p, W, H, base, on, px, pick, n, id }: { p: Part; W: number; H: number; base: string; on: boolean; px: number; pick?: () => void; n: number; id: string }) {
  const u = usePic(p.look, p.color), k = `pt-${id}-${n}`, x = p.x0 * W, w = (p.x1 - p.x0) * W, h = (p.y1 - p.y0) * H, y = (1 - p.y1) * H
  return <g>{u && <pattern id={k} patternUnits="userSpaceOnUse" x={x} y={y + h - 90} width={135} height={90}><image href={u} width={135} height={90} preserveAspectRatio="none" /></pattern>}<rect x={x} y={y} width={w} height={h} fill={u ? `url(#${k})` : p.color ?? base} stroke="#0002" strokeWidth={px * .5} onClick={pick} style={pick && { cursor: 'pointer' }} role={pick && 'button'} tabIndex={pick && 0} aria-pressed={pick && on} aria-label={pick && `Section ${n + 1}: ${lookName(p.look, p.color)}`} onKeyDown={e => { if (pick && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick() } }} /></g>
}
/** Paint and finishes for one wall: split it up, pick a section, pick a finish. */
export function WallDesign({ L, doc, graph, run, back, close, flip }: { L: Level; doc: Doc; graph: Graph; run: Run; back: () => void; close: React.ReactNode; flip?: () => void }) {
  const { edit, begin, say } = useStore(), f = faceOf(L, graph, run), blank = useMemo(() => [whole()], [run.room, run.a.x, run.a.y, run.b.x, run.b.y]), parts = f?.parts ?? blank, [cur, setCur] = useState(''), P = parts.find(p => p.id === cur) ?? parts[0], H = L.height, room = L.rooms.find(r => r.id === run.room), base = room?.wall ?? (room?.style ?? doc.style).wall
  const look = P.look ? LOOK[P.look] : undefined, [tab, setTab] = useState<string>(look?.group ?? 'Paint'), [kind, setKind] = useState(look?.id ?? 'paint'), shown = LOOKS.filter(l => l.group === tab), K = shown.find(l => l.id === kind) ?? shown[0]
  useEffect(() => { if (look) { setTab(look.group); setKind(look.id) } }, [P.id])
  const change = (fn: (P: Part[]) => Part[] | void, live = false) => edit(l => { const w = openFace(l, run, f?.id); if (!f) w.parts = blank.map(p => ({ ...p })); const r = fn(w.parts); if (r) w.parts = r; if (w.parts.length === 1 && !w.parts[0].look) l.faces = l.faces!.filter(q => q.id !== w.id) }, { live })
  const wear = (l: string, c: string) => change(A => { const p = A.find(p => p.id === P.id)!; p.look = l; p.color = c })
  const lay = (id: string) => { const R = LAYOUTS.find(l => l.id === id)!.make(run, H), main = uid(); change(A => { const k = A.find(p => p.id === P.id && p.look) ?? A.find(p => p.look), rest = A.find(p => p.look && p !== k); return R.map((r, i) => { const s = i ? rest : k; return { id: i ? uid() : main, x0: r[0], x1: r[1], y0: r[2], y1: r[3], ...(s?.look ? { look: s.look, color: s.color } : {}) } }) }); setCur(main) }
  const w = (P.x1 - P.x0) * run.len, h = (P.y1 - P.y0) * H, cut = (k: 'x' | 'y') => change(A => { const p = A.find(p => p.id === P.id)!, a = k === 'x' ? 'x0' : 'y0', b = k === 'x' ? 'x1' : 'y1', m = (p[a] + p[b]) / 2; A.push({ ...p, id: uid(), [a]: m }); p[b] = m })
  const everywhere = () => { if (!P.look) return; const F = graph.faces.find(q => q.room?.id === run.room); if (!F) return; const all = runs(L, graph, F), had = all.map(r => faceOf(L, graph, r)?.id); edit(l => { all.forEach((r, i) => { openFace(l, r, had[i]).parts = [{ ...whole(), look: P.look, color: P.color }] }) }); setCur(''); say(`Every wall in ${room?.name ?? 'this room'} now matches.`, true) }
  const bare = parts.length === 1 && !parts[0].look, tone = (l: Look) => l.tones.some(t => t[1] === P.color) ? P.color! : l.tones[0]?.[1]
  return <aside className="inspect design"><header><button className="icon" aria-label="Back" onClick={back}><I.ArrowLeft size={16} /></button><h2>Design this wall</h2>{close}</header>
    <WallFront run={run} H={H} parts={parts} base={base} on={parts.length > 1 ? P.id : undefined} pick={setCur} drag={(k, was, to, first) => { if (first) begin(); const min = 12 / (k === 'x' ? run.len : H), full = k === 'x' ? run.len : H, snap = Math.round(to * full / 5) * 5 / full; let v = was; change(A => { v = slide(A, k, was, snap, min) }, true); return v }} />
    <p className="note">{room?.name ? `${room.name}, ` : ''}{metres(run.len)} wide. {parts.length > 1 ? <>This section is <b>{Math.round(w)} × {Math.round(h)} cm</b>. Drag a line to resize.</> : 'Split it into sections, or decorate all of it.'}</p>
    <h3>1. Split the wall</h3><div className="layouts">{LAYOUTS.map(l => <button key={l.id} title={l.name} onClick={() => lay(l.id)}><svg viewBox="0 0 40 28" aria-hidden>{l.make(run, H).map((r, i) => <rect key={i} x={r[0] * 40 + .5} y={(1 - r[3]) * 28 + .5} width={(r[1] - r[0]) * 40 - 1} height={(r[3] - r[2]) * 28 - 1} className={i ? '' : 'main'} />)}</svg><span>{l.name}</span></button>)}</div>
    <div className="row two"><button disabled={w < 26} onClick={() => cut('x')}><I.SplitSquareHorizontal size={16} />Split across</button><button disabled={h < 26} onClick={() => cut('y')}><I.SplitSquareVertical size={16} />Split up</button></div>
    <h3>2. Pick a finish{parts.length > 1 ? ' for the outlined section' : ''}</h3><div className="chips">{GROUPS.map(g => <button key={g} aria-pressed={g === tab} onClick={() => { setTab(g); setKind(LOOKS.find(l => l.group === g)!.id) }}>{g}</button>)}</div>
    {shown.length > 1 && <div className="looks">{shown.map(l => l.id === 'paint' ? <button key="paint" aria-pressed={K.id === 'paint'} onClick={() => setKind('paint')}><i style={{ background: look?.id === 'paint' ? P.color : '#d6c9b4' }} /><span>Paint</span></button> : <Tile key={l.id} look={l.id} color={tone(l)} name={l.name} on={K.id === l.id} pick={() => { setKind(l.id); wear(l.id, tone(l)) }} />)}</div>}
    {K.id === 'paint' ? <Paints v={look?.id === 'paint' ? P.color : undefined} on={c => wear('paint', c)} /> : <><p className="note">Colour</p><div className="looks tones">{K.tones.map(t => <Tile key={t[1]} look={K.id} color={t[1]} name={t[0]} on={look?.id === K.id && P.color === t[1]} pick={() => wear(K.id, t[1])} />)}</div></>}
    {P.look && <p className="note"><b>{lookName(P.look, P.color)}</b></p>}
    <div className="row two"><button disabled={!P.look} onClick={() => change(A => { const p = A.find(p => p.id === P.id)!; delete p.look; delete p.color })}>Clear section</button><button disabled={!P.look} onClick={everywhere}>Use on all walls</button></div>
    {flip && <button className="wide" onClick={flip}><I.FlipHorizontal2 size={16} />Other side of this wall</button>}
    {!bare && <button className="link" onClick={() => { edit(l => { l.faces = l.faces?.filter(q => q.id !== f?.id) }); say('Back to a plain wall.', true) }}>Back to a plain wall</button>}</aside>
}
