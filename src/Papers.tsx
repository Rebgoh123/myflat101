import { topName } from './tops'
// The drawing set: measured plan, every wall seen straight on, lists and pictures, as pages to print or save as a PDF.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import * as I from 'lucide-react'
import { album, engineRef } from './App'
import { DEF, nameOf } from './catalog'
import { faceOf, lookName, partArea, runs, type Run } from './faces'
import { analyse, dist, faceAt, inside, lowered, OPENING, roomFloor, signedArea, type Face, type Graph, type Item, type Level } from './model'
import { paintOf } from './paints'
import { useStore } from './store'
import { WallFront } from './WallDesign'
import { plan, sane } from './make'
import { Fronts } from './Doors'

const FLOOR: Record<string, string> = { wood: 'Timber', herringbone: 'Herringbone timber', tile: 'Tiles, 60 × 60 cm', marble: 'Stone tile', terrazzo: 'Terrazzo, 20 × 20 cm', concrete: 'Cement', slab: 'Concrete-look tiles, 60 × 120 cm', vinyl: 'Vinyl planks, 18 × 122 cm', polished: 'Marble, 60 × 120 cm' }
const mm = (cm: number) => String(Math.round(cm * 10))
/** Furniture standing or hanging against a wall, as it looks from the front. */
function against(L: Level, f: Face, r: Run) {
  const out: { it: Item; x0: number; x1: number; d: number }[] = []
  for (const it of L.items) {
    const D = DEF[it.kind]; if (!inside(it, f.poly) || D.flat || it.kind === 'patch' || it.w < 20 || it.h < 12 || /^(ceiling|fan|downlight|track)/.test(it.kind)) continue
    const a = it.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => ({ x: it.x + u * it.w / 2 * c - v * it.d / 2 * s - r.a.x, y: it.y + u * it.w / 2 * s + v * it.d / 2 * c - r.a.y })), X = q.map(p => p.x * r.r.x + p.y * r.r.y), d = Math.min(...q.map(p => p.x * r.n.x + p.y * r.n.y))
    const x0 = Math.max(0, Math.min(...X)), x1 = Math.min(r.len, Math.max(...X)); if (d < 22 && x1 - x0 > 12) out.push({ it, x0, x1, d: Math.max(...q.map(p => p.x * r.n.x + p.y * r.n.y)) })
  }
  return out.sort((a, b) => a.d - b.d)
}
/** One dimension chain in millimetres, drawn in centimetre space. */
const Chain = ({ at, y, v }: { at: number[]; y: number; v?: boolean }) => <g className="chain">{at.slice(0, -1).map((a, i) => { const b = at[i + 1], l = b - a; if (l < 1) return null; const T = (p: number, q: number) => v ? { x: q, y: p } : { x: p, y: q }, p = T(a, y), q = T(b, y), m = T((a + b) / 2, y - 5); return <g key={i}><line x1={p.x} y1={p.y} x2={q.x} y2={q.y} />{[p, q].map((e, j) => <path key={j} d={`M${e.x - 3} ${e.y + 3}L${e.x + 3} ${e.y - 3}`} />)}{l >= 16 && <text x={m.x} y={m.y} transform={v ? `rotate(-90 ${m.x} ${m.y})` : undefined}>{mm(l)}</text>}</g> })}</g>
const near = (V: number[]) => V.sort((a, b) => a - b).reduce<number[]>((o, v) => o.length && v - o[o.length - 1] < 1 ? o : [...o, v], [])
export function Elevation({ L, g, f, r, base, scale }: { L: Level; g: Graph; f: Face; r: Run; base: string; scale: number }) {
  const H = L.height, W = r.len, w = faceOf(L, g, r), parts = w?.parts ?? [{ id: 'x', x0: 0, x1: 1, y0: 0, y1: 1 }], I0 = against(L, f, r), holes = r.holes.filter(h => h.kind !== 'open'), l = 34, t = 22, b = 52
  const xs = near([0, W, ...holes.flatMap(h => [h.x0, h.x1]), ...parts.filter(p => p.look).flatMap(p => [p.x0 * W, p.x1 * W])]), ys = near([0, H, ...parts.flatMap(p => [p.y0 * H, p.y1 * H]), ...holes.flatMap(h => [h.y0, Math.min(H, h.y1)])])
  return <svg className="elev" viewBox={`${-l} ${-t} ${W + l + 8} ${H + t + b}`} style={{ width: (W + l + 8) * 10 / scale + 'mm', height: (H + t + b) * 10 / scale + 'mm' }}>
    <svg x={0} y={0} width={W} height={H} viewBox={`0 0 ${W} ${H}`}><WallFront run={r} H={H} parts={parts} base={base} /></svg>
    {I0.map(({ it, x0, x1 }) => { const y = H - it.elev - it.h, h = Math.min(it.h, H - it.elev); return <g key={it.id} className="stand"><rect x={x0} y={Math.max(0, y)} width={x1 - x0} height={h} />{it.make && Math.abs(x1 - x0 - it.w) < 3 && plan(sane(it.make), it).boxes.map(b => <rect key={b.c + '-' + b.k} x={x0 + b.x0} y={y + it.h - b.y1} width={b.x1 - b.x0} height={b.y1 - b.y0} strokeDasharray={b.is === 'gap' ? '4 3' : undefined} />)}{it.kind === 'boxup' && it.front === 'doors' && Math.abs(x1 - x0 - it.w) < 3 && <g transform={`translate(${x0} ${y})`}><Fronts it={it} /></g>}{(x1 - x0) > 48 && h > 24 && <text x={(x0 + x1) / 2} y={Math.max(0, y) + h / 2 + 3}>{nameOf(it)}</text>}</g> })}
    <rect x={0} y={0} width={W} height={H} className="outline" /><Chain at={xs} y={H + 20} />{xs.length > 2 && <Chain at={[0, W]} y={H + 40} />}<Chain at={ys.map(y => H - y).sort((a, b) => a - b)} y={-14} v /></svg>
}
/** A small outline of the room with its walls numbered. */
const Key = ({ f, all, on }: { f: Face; all: Run[]; on: Run[] }) => { const X = f.poly.map(p => p.x), Y = f.poly.map(p => p.y), x = Math.min(...X), y = Math.min(...Y), w = Math.max(...X) - x, h = Math.max(...Y) - y, k = Math.max(w, h) / 100; return <svg className="key" viewBox={`${x - 6 * k} ${y - 6 * k} ${w + 12 * k} ${h + 12 * k}`} aria-label="Where each wall is">{all.map((r, i) => { const q = on.includes(r); return <g key={i} opacity={q ? 1 : .35}><line x1={r.a.x} y1={r.a.y} x2={r.b.x} y2={r.b.y} strokeWidth={2.2 * k} /><text x={(r.a.x + r.b.x) / 2 + r.n.x * 7 * k} y={(r.a.y + r.b.y) / 2 + r.n.y * 7 * k + 3 * k} fontSize={8.5 * k}>{i + 1}</text></g> })}</svg> }
type Page = { name: string; note?: string; body: ReactNode; full?: boolean }
export function Papers({ close }: { close: () => void }) {
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }; window.addEventListener('keydown', f, true); return () => window.removeEventListener('keydown', f, true) }, [close])
  const doc = useStore(s => s.doc)!, level = useStore(s => s.level), set = useStore.getState().set, L = doc.levels[level], g = useMemo(() => analyse(L), [L]), [plan, setPlan] = useState(''), [shot, setShot] = useState(''), [ready, setReady] = useState(false), [want, setWant] = useState({ walls: true, lists: true, pics: true })
  useEffect(() => { const was = useStore.getState(), wait = (n: number) => new Promise(r => setTimeout(r, n)); let off = false; (async () => {
    set({ view: 'plan', sel: null, focus: null }); for (let i = 0; i < 30 && !document.querySelector('.plan:not(.mini) svg[data-tool]'); i++) await wait(60); await wait(200); const svg = document.querySelector<SVGSVGElement>('.plan:not(.mini) svg[data-tool]'); if (svg) { const p = await (await import('./scene')).planPicture(svg, 4, L, true); if (!off) setPlan(p.url) }
    if (off) return; set({ view: '3d' }); for (let i = 0; i < 60 && !engineRef.current; i++) await wait(100); await wait(500); const e = engineRef.current; if (e && !off) { e.frame(); await wait(300); setShot(e.snapshot()) } if (!off) setReady(true) })().catch(console.error)
    return () => { off = true; set({ view: was.view, focus: was.focus, sel: was.sel }) } }, [])
  const rooms = g.faces.filter(f => f.room).sort((a, b) => b.area - a.area), date = new Date().toLocaleDateString('en-SG', { day: 'numeric', month: 'long', year: 'numeric' }), pages: Page[] = []
  const pics = album.filter(s => s.kind !== '360' && s.doc === doc.id)
  pages.push({ name: doc.name, full: true, body: <div className="cover">{(pics.length || shot) && <img src={pics.length ? pics[pics.length - 1].url : shot} alt="" />}<div><h1>{doc.name}</h1><p>Interior drawings</p><p>{date}</p></div></div> })
  pages.push({ name: 'Floor plan', note: 'Dimensions in millimetres. Not to scale: use the numbers.', body: plan ? <img className="planimg" src={plan} alt="Measured floor plan" /> : null })
  if (want.walls) for (const f of rooms) {
    const R = runs(L, g, f).filter(r => r.len > 45), base = f.room!.wall ?? (f.room!.style ?? doc.style).wall, big = Math.max(...R.map(r => r.len)), scale = big > 580 ? 75 : 50; let sheet: Run[] = [], n = 0, x = 0, rows = 1; const each: Run[][] = [], fit = 277, high = Math.floor(166 / ((L.height + 74) * 10 / scale + 9))
    for (const r of R) { const w = (r.len + 42) * 10 / scale + 8; if (x + w > (rows >= high ? fit - 52 : fit) && x) { x = 0; rows++ } if (rows > high) { each.push(sheet); sheet = []; rows = 1; x = 0 } sheet.push(r); x += w } if (sheet.length) each.push(sheet)
    each.forEach((S, i) => pages.push({ name: `${f.room!.name}: walls${each.length > 1 ? ` ${i + 1} of ${each.length}` : ''}`, note: `Scale 1:${scale} when printed on A4 at 100%. Millimetres. Walls go round the room in order.`, body: <div className="elevs">{S.map(r => { const k = ++n, w = faceOf(L, g, r); return <figure key={k}><Elevation L={L} g={g} f={f} r={r} base={base} scale={scale} /><figcaption><b>Wall {k}</b> {w ? [...new Set(w.parts.filter(p => p.look).map(p => lookName(p.look, p.color)))].join('; ') : ''}</figcaption></figure> })}<Key f={f} all={R} on={S} /></div> }))
  }
  const table = (name: string, head: string[], rows: (string | ReactNode)[][], note?: string) => { const of = Math.max(1, Math.ceil(rows.length / 20)), per = Math.max(1, Math.ceil(rows.length / of)); for (let i = 0; i < Math.max(1, rows.length); i += per) pages.push({ name: of > 1 ? `${name}, ${i / per + 1} of ${of}` : name, note, body: <table><thead><tr>{head.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.slice(i, i + per).map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table> }) }
  if (want.lists) {
    const dot = (c: string) => <i className="dot" style={{ background: c }} />, fin: ReactNode[][] = []
    for (const f of rooms) { const r = f.room!, fl = roomFloor(doc, r), base = r.wall ?? (r.style ?? doc.style).wall, sum = new Map<string, { n: string; c: string; a: number }>(); fin.push([r.name, 'Floor', <>{dot(fl.color)}{FLOOR[fl.kind] ?? (doc.patterns?.find(p => 'own_' + p.id === fl.kind)?.name ?? 'Own pattern')}</>, (f.area / 1e4).toFixed(1)])
      { const z = lowered(g, f, L.height), k = r.ceiling?.kind; if (z && k) fin.push([r.name, 'Ceiling', `${{ flat: 'Flat false ceiling', cove: 'False ceiling with hidden lights all round', side: 'False ceiling with hidden lights on one side', box: 'Boxed strip for pipes' }[k]}, ${((L.height - z.drop) / 100).toFixed(2)} m from the floor`, (z.areas.reduce((s, a) => s + Math.abs(signedArea(a.out)) - (a.hole ? Math.abs(signedArea(a.hole)) : 0), 0) / 1e4).toFixed(1)]) }
      for (const q of runs(L, g, f)) for (const p of faceOf(L, g, q)?.parts ?? [{ id: '', x0: 0, x1: 1, y0: 0, y1: 1 }]) { const c = p.look ? p.color! : base, now = paintOf(base), n = p.look ? lookName(p.look, p.color) : `Paint, ${now ? `${now[0]} (Nippon ${now[1]})` : base}`, o = sum.get(n) ?? { n, c, a: 0 }; o.a += partArea(p, q, L.height); sum.set(n, o) }
      for (const o of [...sum.values()].sort((a, b) => b.a - a.a)) fin.push([r.name, 'Walls', <>{dot(o.c)}{o.n}</>, o.a.toFixed(1)]) }
    table('Finishes', ['Room', 'Where', 'Finish', 'Area, m²'], fin, 'Areas leave out doors and windows. Allow extra for cutting and waste.')
    const M = new Map<string, [string, string, string, number]>(); for (const i of L.items) { if (i.kind === 'patch') continue; const v: [string, string, string] = [faceAt(g, i)?.room?.name ?? 'Unplaced', nameOf(i) + (topName(i) ? `, ${topName(i).toLowerCase()}` : ''), [i.w, i.d, i.h].map(q => Math.round(q)).join(' × ')], k = v.join('|'), o = M.get(k); o ? o[3]++ : M.set(k, [...v, 1]) }
    table('Furniture and fittings', ['Room', 'Item', 'Width × depth × height, cm', 'Number'], [...M.values()].sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1])).map(v => v.map(String)))
    table('Doors and windows', ['Type', 'Between', 'Width × height, mm', 'Height from floor, mm'], L.openings.map(o => { const w = L.walls.find(w => w.id === o.wall); if (!w) return null; const l = dist(w.a, w.b) || 1, u = { x: (w.b.x - w.a.x) / l, y: (w.b.y - w.a.y) / l }, p = { x: w.a.x + u.x * o.at, y: w.a.y + u.y * o.at }, side = (s: number) => faceAt(g, { x: p.x - u.y * s * (w.t / 2 + 5), y: p.y + u.x * s * (w.t / 2 + 5) })?.room?.name; return [OPENING[o.kind].name, [side(1), side(-1)].map(n => n ?? 'Outside').join(' and '), o.kind === 'half' ? `${mm(o.w)} × ${mm(o.sill)}` : `${mm(o.w)} × ${mm(o.h)}`, o.kind === 'half' ? '0' : mm(o.sill)] }).filter(r => !!r))
  }
  if (want.pics) for (const s of pics) pages.push({ name: s.name, body: <img className="picimg" src={s.url} alt={s.name} /> })
  const tick = (k: keyof typeof want, n: string) => <label className="check"><input type="checkbox" checked={want[k]} onChange={e => setWant({ ...want, [k]: e.target.checked })} />{n}</label>
  return <div className="papers" role="dialog" aria-label="Drawing set"><header><h2>Drawing set</h2>{tick('walls', 'Every wall')}{tick('lists', 'Lists')}{tick('pics', `Pictures${pics.length ? ` (${pics.length})` : ''}`)}<span className="note">{ready ? `${pages.length} pages, A4` : 'Drawing your pages…'}</span><button className="primary" disabled={!ready} onClick={() => window.print()}><I.Printer size={16} />Print or save as PDF</button><button className="icon" aria-label="Close" onClick={close}><I.X size={18} /></button></header>
    {want.pics && !pics.length && <p className="papertip">To add pictures, take some in Photo first, then open this again.</p>}
    <div className="stack">{pages.map((p, i) => <section key={i} className={'sheet' + (p.full ? ' full' : '')}>{!p.full && <h2>{p.name}</h2>}<div className="paper">{p.body}</div><footer><b>{doc.name}</b><span>{p.name}</span><span className="grow">{p.note ?? ''}</span><span>{date}</span><span>{i + 1} / {pages.length}</span></footer></section>)}</div><p className="papertip">These drawings come from your plan and your choices. Measure on site before ordering or building.{rooms.length ? '' : ' Draw some rooms first.'}</p></div>
}
