import { useEffect, useRef, useState, type ReactNode } from 'react'
import * as I from 'lucide-react'
import { bends, canHole, curveMax, dropPart, fillHole, heights, isHole, join, LEAST, lines, lineUpDoor, makeHole, moveCurve, moveLine, moveRow, panelAt, panels, resize, setHeight, setLeaf, setWidth, slide, slides, splitSide, splitUp, squareEnd, widths, type Panel } from './carpentry'
import { plan, sane, SHUT } from './make'
import type { Item } from './model'
import { Step } from './App'
import { doorsOf, opens, setDoors, type Which } from './opens'
import { useStore } from './store'

type Up = (f: (i: Item) => void) => void
/** Which door was clicked on, kept with the choice of the piece. */
export function touched(it: Item | undefined, on: [number, number, number]) { const p = it?.kind === 'boxup' && it.front === 'doors' && panelAt(it, ...on); return p ? { leaf: [(p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2] as [number, number] } : {} }
const NAME = { door: 'Door', drawer: 'Drawers', open: 'Shelves', fixed: 'Fixed' }
const METALS = [['Black', '#2a2a2b'], ['Brass', '#a88748'], ['Steel', '#a9adb1'], ['White', '#efeeeb']]

const racksOf = (p: Panel) => p.racks ?? Math.min(9, Math.max(0, Math.round((p.y1 - p.y0) / 36) - 1))
/** What the front is made of, drawn as designers do: dashed lines meet at the hinge, and the bar is the handle. */
export function Fronts({ it, on, pick }: { it: Item; on?: Panel | null; pick?: (at: [number, number]) => void }) {
  const Y = (y: number) => it.h - y, u = Math.max(it.w / 300, it.h / 260), same = (p: Panel) => !!on && on.x0 === p.x0 && on.y0 === p.y0
  return <>{panels(it).map((p, i) => { const w = p.x1 - p.x0, h = p.y1 - p.y0, m = (p.x0 + p.x1) / 2, left = p.hinge === 'left', a = left ? p.x0 : p.x1, z = left ? p.x1 : p.x0, s = left ? -1 : 1, gx = z + s * Math.min(6 * u, w * .2), up0 = p.is === 'drawer' ? p.deck : p.y0, dk = p.deck - p.y0, gy = up0 > p.y0 ? up0 + 22 : p.y0 > 120 ? p.y0 + h * .2 : Math.min(p.y0 + h * .8, Math.max(p.y0 + h * .2, 105)), go = pick && !p.tiny ? () => pick([m, (p.y0 + p.y1) / 2]) : undefined
    return <g key={i} className={`leaf ${p.is}${p.tiny ? ' tiny' : ''}${same(p) ? ' on' : ''}`} role={go && 'button'} tabIndex={go && 0} aria-pressed={go && same(p)} aria-label={`${p.curve ? 'Curved end, ' : ''}${NAME[p.is]}, ${Math.round(w)} by ${Math.round(h)} cm`} onClick={go} onKeyDown={e => { if (go && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go() } }}>
      <rect x={p.x0} y={Y(p.y1)} width={w} height={h} />
      {(p.is === 'door' || p.deck < p.y1 - 1) && <><path className="swing" d={`M${z} ${Y(p.y1)}L${a} ${Y((up0 + p.y1) / 2)}L${z} ${Y(up0)}`} />{up0 > p.y0 && <line x1={p.x0} x2={p.x1} y1={Y(up0)} y2={Y(up0)} />}{!it.plain && (it.pull === 'knob' ? <circle className="knob" cx={gx} cy={Y(gy)} r={2.6 * u} /> : <line className="pull" x1={gx} x2={gx} y1={Y(gy - Math.min(15, h * .15))} y2={Y(gy + Math.min(15, h * .15))} />)}</>}
      {p.is === 'drawer' && Array.from({ length: p.n }, (_, k) => { const y = p.y0 + dk * (k + 1) / p.n, d = Math.min(7 * u, dk / p.n / 2); return <g key={k}>{k < p.n - 1 && <line x1={p.x0} x2={p.x1} y1={Y(y)} y2={Y(y)} />}{!it.plain && (it.pull === 'knob' ? <circle className="knob" cx={m} cy={Y(y - d)} r={2.6 * u} /> : <line className="pull" x1={m - w * .2} x2={m + w * .2} y1={Y(y - d)} y2={Y(y - d)} />)}</g> })}
      {p.is === 'open' && Array.from({ length: racksOf(p) }, (_, k, A = racksOf(p)) => <line key={k} x1={p.x0} x2={p.x1} y1={Y(p.y0 + h * (k + 1) / (A + 1))} y2={Y(p.y0 + h * (k + 1) / (A + 1))} />)}
      {same(p) && <rect className="ring" x={p.x0} y={Y(p.y1)} width={w} height={h} />}
      {pick && !p.tiny && h > 22 * u && <text x={m} y={Y(p.y0 + Math.min(h * .14, 22 * u))} fontSize={Math.min(13 * u, w / 3.7)} strokeWidth={4 * u}>{p.is === 'open' && !racksOf(p) ? 'Open' : NAME[p.is]}</text>}</g> })}</>
}
/** Every door in the home at once. */
export function AllDoors() {
  const { doc, level, edit } = useStore(), [on, show] = useState(false), box = useRef<HTMLDivElement>(null), q = doorsOf(doc!.levels[level]), sum = { all: q.cupboards.all + q.rooms.all, open: q.cupboards.open + q.rooms.open }
  useEffect(() => { if (!on) return; const off = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) show(false) }; addEventListener('pointerdown', off, true); addEventListener('keydown', off); return () => { removeEventListener('pointerdown', off, true); removeEventListener('keydown', off) } }, [on])
  if (!sum.all) return null
  const rows: [string, typeof sum, Which[]][] = [['Every door', sum, ['cupboards', 'rooms']], ['Cupboards and drawers', q.cupboards, ['cupboards']], ['Room doors', q.rooms, ['rooms']]]
  return <div className="alldoors" ref={box}><button className="dimbtn" aria-expanded={on} onClick={() => show(!on)}><I.DoorOpen size={16} />Doors</button>
    {on && <div className="doorbox" role="group" aria-label="Open or close doors">{rows.filter(r => r[1].all).map(([n, c, w]) => <div key={n}><span>{n}</span><button aria-label={`Open: ${n}`} aria-pressed={c.open === c.all} onClick={() => edit((_, d) => setDoors(d, level, w, true))}>Open</button><button aria-label={`Close: ${n}`} aria-pressed={!c.open} onClick={() => edit((_, d) => setDoors(d, level, w, false))}>Close</button></div>)}</div>}</div>
}
/** The one button a ready-made cupboard needs. */
export const ReadyDoors = ({ it, up }: { it: Item; up: Up }) => it.kind !== 'made' && opens(it) ? <Opener it={it} up={up} what="its doors" /> : null
const Opener = ({ it, up, what }: { it: Item; up: Up; what: string }) => <button className="wide" aria-pressed={!!it.ajar} onClick={() => up(i => { if (i.ajar) delete i.ajar; else i.ajar = true })}>{it.ajar ? <I.DoorClosed size={17} /> : <I.DoorOpen size={17} />}{it.ajar ? 'Close ' : 'Open '}{what}</button>

/** Lines between doors that can be dragged, with a dot to hold. */
function Grips({ it, on, up, pick }: { it: Item; on: Panel | null; up: (f: (i: Item) => void) => void; pick: (at?: [number, number]) => void }) {
  const { begin } = useStore(), u = Math.max(it.w / 300, it.h / 260), Y = (y: number) => it.h - y, P = panels(it), [bl, br] = bends(it), high = 24 * u
  const drag = (flat: boolean, at: number, move: (i: Item, to: number) => void) => (e: React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation(); const el = e.currentTarget as SVGElement, svg = el.ownerSVGElement!, M = svg.getScreenCTM()!.inverse(), pt = (v: PointerEvent | React.PointerEvent) => { const p = new DOMPoint(v.clientX, v.clientY).matrixTransform(M); return flat ? it.h - p.y : p.x }, s = pt(e), was = structuredClone(it), k = on ? P.findIndex(p => p.x0 === on.x0 && p.y0 === on.y0) : -1; let first = true
    // The part that was being changed stays the one being changed.
    const go = (v: PointerEvent) => { const n = pt(v) - s; if (first) { if (Math.abs(n) < 1.5) return; begin(); first = false } const c = structuredClone(was); move(c, Math.round(at + n)); up(i => resize(i, c)); const q = panels(c)[k]; if (q) pick([(q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2]) }
    const end = () => { removeEventListener('pointermove', go); removeEventListener('pointerup', end); removeEventListener('pointercancel', end) }; addEventListener('pointermove', go); addEventListener('pointerup', end); addEventListener('pointercancel', end)
  }
  const post = (key: string, x: number, name: string, move: (i: Item, to: number) => void) => { const Q = P.filter(p => Math.abs(p.x1 - x) < .2 || Math.abs(p.x0 - x) < .2), y0 = Math.min(...Q.map(p => p.y0)), y1 = Math.max(...Q.map(p => p.y1)); return <g key={key} className="grip x" onPointerDown={drag(false, x, move)} aria-label={name}><line x1={x} x2={x} y1={Y(y1)} y2={Y(y0)} strokeWidth={9 * u} /><circle cx={x} cy={Y(y1 - Math.min(high, (y1 - y0) / 2))} r={5 * u} /></g> }
  return <>{lines(it).map((x, i) => post('x' + i, x, `Line ${i + 1} between doors`, (c, to) => moveLine(c, x, to)))}
    {bl > 0 && post('l', bl, 'Edge of the left curved end', (c, to) => moveCurve(c, Math.max(LEAST, to)))}{br > 0 && post('r', it.w - br, 'Edge of the right curved end', (c, to) => moveCurve(c, Math.max(LEAST, it.w - to)))}
    {it.rows?.map((r, i) => { const p = P.find(p => Math.abs(p.y1 - r.y) < .2 && r.x * it.w > p.x0 && r.x * it.w < p.x1); return p && <g key={'y' + i} className="grip y" onPointerDown={drag(true, r.y, (c, to) => moveRow(c, i, to))} aria-label={`Level line ${i + 1}`}><line x1={p.x0 + 5 * u} x2={p.x1 - 5 * u} y1={Y(r.y)} y2={Y(r.y)} strokeWidth={9 * u} /><circle cx={(p.x0 + p.x1) / 2} cy={Y(r.y)} r={5 * u} /></g> })}</>
}
/** Takes a door out of a cupboard. False when there is nothing beside it to fill the space. */
export function removePart(it: Item, p: Panel) {
  const s = useStore.getState(), c = structuredClone(it); const hole = isHole(it, p); if (!(hole ? fillHole(c, p) : dropPart(c, p))) return false
  s.edit(l => { const i = l.items.find(i => i.id === it.id)!; resize(i, c) }); s.set({ sel: { type: 'item', id: it.id } }); s.say(hole ? 'Hole closed.' : `${p.is === 'door' ? 'Door' : 'Part'} removed. The one next to it fills the space.`, true); return true
}
/** The Delete key takes the picked door only, never the whole cupboard. */
export function dropPicked() { const s = useStore.getState(), q = s.sel, it = q?.type === 'item' && q.leaf ? s.doc!.levels[s.level].items.find(i => i.id === q.id) : undefined, P = it && panels(it).filter(p => !p.tiny), p = it && it.kind === 'boxup' && it.front === 'doors' && !it.lock && panelAt(it, ...q!.leaf!); if (!p || P!.length < 2) return false; if (!removePart(it!, p)) s.say(p.curve ? 'To take off the curve, press Make this end straight.' : 'This part cannot go on its own. To remove the whole cupboard, use Remove at the bottom of the panel.'); return true }
/** One small button with a picture. */
const Act = ({ name, short, icon, bad, off, go }: { name: string; short: string; icon: ReactNode; bad?: boolean; off?: boolean; go: () => void }) => <button className={bad ? 'danger' : ''} aria-label={name} title={name} disabled={off} onClick={go}>{icon}<span>{short}</span></button>
/** Everything about the doors of a box-up. Click one, then say what it is. */
export function Doors({ it, up, at, pick, behind }: { behind: [number, number][]; it: Item; up: Up; at?: [number, number]; pick: (at?: [number, number]) => void }) {
  const P = panels(it), on = at ? panelAt(it, ...at) : null, m = Math.max(it.w, it.h) * .01, set = (to: Parameters<typeof setLeaf>[2]) => up(i => setLeaf(i, on!, to)), some = P.some(p => p.is === 'door' || p.is === 'drawer'), box = useRef<HTMLDivElement>(null), above = !!on && on.is === 'drawer' && on.deck < on.y1 - 1, wide = on && widths(it, on), tall = on && heights(it, on), edit = useStore(s => s.edit), curved = bends(it)[0] + bends(it)[1], holes = !!it.cuts?.length, count = !holes || it.seams?.length ? lines(it).length + 1 : it.doors ?? Math.max(1, Math.round(it.w / 50))
  const real = on && on.y0 < 5 ? [...behind].sort((a, b) => Math.abs(a[0] + a[1] - on.x0 - on.x1) - Math.abs(b[0] + b[1] - on.x0 - on.x1))[0] : undefined, fits = !!on && !!real && on.x0 < real[0] + 6 && on.x1 > real[1] - 6
  /** Back to doors of one size. The curved end is not counted as one. */
  const even = (n: number) => { tap(); up(i => { delete i.seams; delete i.span; delete i.rows; i.doors = holes ? n : Math.max(1, Math.round(n * i.w / Math.max(1, i.w - curved))); i.leaves = i.leaves?.map(({ hinge, ...l }) => l) }) }
  /** Changes sizes, then keeps hold of the same door. */
  const size = (f: (i: Item) => void, same: (q: Panel) => number) => { const c = structuredClone(it); f(c); up(i => { resize(i, c) }); const q = panels(c).filter(q => !q.tiny).sort((a, b) => same(a) - same(b))[0]; tap(q && [(q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2]) }
  const by = (q: Panel) => Math.min(Math.abs(q.x0 - on!.x0), Math.abs(q.x1 - on!.x1)) + Math.min(Math.abs(q.y0 - on!.y0), Math.abs(q.y1 - on!.y1)) + (Math.abs(q.x0 - on!.x0) + Math.abs(q.x1 - on!.x1) + Math.abs(q.y0 - on!.y0) + Math.abs(q.y1 - on!.y1)) / 1e4
  /** The drawing never moves under the mouse. Only a click in the 3D view may bring it into sight. */
  const wrap = useRef<HTMLDivElement>(null), art = useRef<HTMLDivElement>(null), here = useRef(false), tap = (q?: [number, number]) => { here.current = true; pick(q) }, hole = !!on && isHole(it, on)
  useEffect(() => { const own = here.current, pane = wrap.current?.closest('.inspect'); here.current = false; if (!pane) return; const v = pane.getBoundingClientRect(), a = art.current!.getBoundingClientRect(); if (own) { if (a.top < v.top - 2) art.current!.scrollIntoView({ block: 'start' }); return } if (!at) return; const b = box.current?.getBoundingClientRect(); if (a.top < v.top - 2 || a.bottom > v.bottom || b && b.top > v.bottom - 150) wrap.current!.scrollIntoView({ block: 'start' }) }, [at?.join()])
  return <><div className={'opening' + (on ? ' one' : '')} ref={wrap}>
    <div className="art" ref={art}><svg className="doorset" viewBox={`${-m} ${-m} ${it.w + m * 2} ${it.h + m * 2}`} role="group" aria-label="The front of this cupboard"><Fronts it={it} on={on} pick={tap} /><Grips it={it} on={on} pick={tap} up={f => edit(l => f(l.items.find(i => i.id === it.id)!), { live: true })} /></svg></div>
    {!on && <p className="note">Click a part to change it. Drag a dot to resize it.</p>}
    {on && <div className="leafset" ref={box}><div className="leafhead"><h3>{hole ? 'This hole' : on.curve ? 'The curved end' : 'This part'}, {Math.round(on.x1 - on.x0)} cm wide</h3><button className="link" onClick={() => tap()}>Whole cupboard<I.ChevronRight size={16} /></button></div>
      <div className={'cards4 kinds' + (on.curve ? ' three' : '')}>{([['door', 'Door', <I.DoorClosed size={18} />], ['drawer', 'Drawers', <I.Archive size={18} />], ['open', hole ? 'Open' : 'Shelves', <I.Rows3 size={18} />], ['fixed', 'Fixed', <I.Square size={18} />]] as const).filter(([k]) => !(on.curve && k === 'drawer')).map(([k, n, i]) => <button key={k} aria-pressed={on.is === k} onClick={() => set({ is: k })}>{i}<span>{n}</span></button>)}</div>
      <div className={'pairs' + (on.is === 'drawer' && wide && tall ? ' trio' : '')}>
        {on.curve ? <Step id="lf-c" label="Width" by={5} v={on.x1 - on.x0} min={LEAST} max={Math.round(curveMax(it))} on={n => size(i => moveCurve(i, n), by)} /> : wide && wide.max > LEAST + 1 && <Step id="lf-w" label="Width" by={5} v={on.x1 - on.x0} min={LEAST} max={Math.round(wide.max)} on={n => size(i => setWidth(i, on, n), by)} />}
        {tall && <Step id="lf-h" label="Height" by={5} v={on.y1 - on.y0} min={LEAST} max={Math.round(tall.max)} on={n => size(i => setHeight(i, on, n), by)} />}
        {hole && <Step id="lf-y" label="From the bottom" by={5} v={on.y0} min={Math.round(slides(it, on)[0])} max={Math.round(slides(it, on)[1])} on={n => size(i => slide(i, on, n), by)} />}
        {on.is === 'open' && <Step id="lf-s" label="Shelves inside" unit="" by={1} v={racksOf(on)} min={0} max={Math.min(9, Math.max(0, Math.floor((on.y1 - on.y0) / 15) - 1))} on={n => set({ racks: Math.round(n) })} />}
        {on.is === 'drawer' && <Step id="lf-n" label="Drawers" unit="" by={1} v={on.n} min={1} max={8} on={n => set({ n: Math.round(n) })} />}
        {(on.is === 'door' || above) && <div className="num"><span>{it.plain ? 'It opens from the' : 'Handle on the'}</span><div className="row two"><button aria-pressed={on.hinge === 'right'} onClick={() => set({ hinge: 'right' })}>Left</button><button aria-pressed={on.hinge === 'left'} onClick={() => set({ hinge: 'left' })}>Right</button></div></div>}
        {(on.is === 'door' || above) && !on.curve && on.y1 - on.y0 > 80 && it.d > 32 && <div className="num"><span>Inside</span><div className="row two three"><button aria-pressed={!on.rail && !on.bare} onClick={() => up(i => { setLeaf(i, on, { rail: false, bare: false }); i.ajar = true })}>Shelves</button><button aria-label="Hanging rail" aria-pressed={on.rail} onClick={() => up(i => { setLeaf(i, on, { rail: true, bare: false }); i.ajar = true })}>Rail</button>{on.is === 'door' && <button title="No shelves and no back" aria-pressed={!!on.bare} onClick={() => up(i => { setLeaf(i, on, { rail: false, bare: true }); i.ajar = true })}>Empty</button>}</div></div>}
      </div>
      {on.bare && (!real ? <p className="note">No shelves and no back, so you see the wall behind.</p> : fits ? <p className="note">Opens onto the real door behind.</p> : <div className="behind"><p className="note">The real door behind does not line up with this part.</p><button onClick={() => size(i => lineUpDoor(i, on, real), q => (q.bare ? 0 : 1e4) + Math.abs(q.x0 + q.x1 - real[0] - real[1]))}>Line up</button></div>)}
      <div className="acts">
        {!hole && <Act name="Make a hole in the middle" short="Hole" icon={<I.SquareDashed size={18} />} off={!canHole(on)} go={() => size(i => { makeHole(i, on) }, q => Math.abs((q.x0 + q.x1 - on.x0 - on.x1) / 2) * 10 + (q.is === 'open' ? 0 : 500) + Math.abs(q.y0 + q.y1 - on.y0 - on.y1) / 2)} />}
        {!hole && !on.curve && <Act name="Split in two" short="Split" icon={<I.Columns2 size={18} />} off={on.x1 - on.x0 < LEAST * 2 + 1} go={() => size(i => splitSide(i, on), by)} />}
        {!hole && <Act name="Top and bottom" short="Top and bottom" icon={<I.Rows2 size={18} />} off={on.y1 - on.y0 < LEAST * 3} go={() => size(i => splitUp(i, on), q => by(q) + (q.y0 > on.y0 + 1 ? 1 : 0))} />}
        {!hole && wide && <Act name={`Join with the door on the ${wide.right ? 'right' : 'left'}`} short={`Join ${wide.right ? 'right' : 'left'}`} icon={<I.TableCellsMerge size={18} />} go={() => size(i => join(i, on, 'side'), by)} />}
        {!hole && tall && <Act name={`Join ${tall.up ? 'above' : 'below'}`} short={`Join ${tall.up ? 'above' : 'below'}`} icon={<I.TableCellsMerge size={18} />} go={() => size(i => join(i, on, 'up'), by)} />}
        {!!on.curve && <Act name="Make this end straight" short="Straight end" icon={<I.Square size={18} />} go={() => size(i => squareEnd(i, on.curve as -1 | 1), by)} />}
        {(wide || tall) && <Act name={`Remove this ${hole ? 'hole' : on.is === 'door' ? 'door' : 'part'}`} short={`Remove ${hole ? 'hole' : on.is === 'door' ? 'door' : 'part'}`} icon={<I.Trash2 size={18} />} bad go={() => { here.current = true; removePart(it, on) }} />}
      </div></div>}</div>
    {!on && <>
    {some && <><h3>Handles</h3><div className="chips">{([['bar', 'Bars'], ['knob', 'Knobs'], ['none', 'None']] as const).map(([k, n]) => <button key={k} aria-pressed={(it.plain ? 'none' : it.pull ?? 'bar') === k} onClick={() => up(i => { delete i.plain; delete i.pull; if (k === 'none') i.plain = true; if (k === 'knob') i.pull = 'knob' })}>{n}</button>)}</div>
      {it.plain ? <p className="note">Push a door to open it.</p> : <div className="woods">{METALS.map(([n, c]) => <button key={c} aria-pressed={it.color2 === c} onClick={() => up(i => { i.color2 = c })}><i style={{ background: c }} /><span>{n}</span></button>)}</div>}</>}
    <Step id="bx-n" label="Doors across" unit="" by={1} v={count} min={1} max={Math.max(1, Math.floor((it.w - curved) / 20))} on={n => even(Math.round(n))} />
    {!!(it.seams?.length || it.rows?.length) && <button className="wide" onClick={() => even(count)}><I.Equal size={17} />Make all doors the same size</button>}
    <Step id="bx-t" label="Separate row along the top, 0 for none" by={5} v={it.top ?? 0} min={0} max={Math.max(0, it.h - 60)} on={n => up(i => { if (n < 10) delete i.top; else i.top = n })} /></>}</>
}
/** The quick choices for furniture made of sections; the rest is in its design. */
export function OwnDoors({ it, up }: { it: Item; up: Up }) {
  const m = sane(it.make), P = plan(m, it).boxes; if (!P.some(b => SHUT(b.is) && b.is !== 'hidden')) return null
  return <><Opener it={it} up={up} what="its doors and drawers" /><h3>Handles</h3><div className="chips">{([['line', 'Slim line'], ['none', 'None'], ['bar', 'Bars'], ['knob', 'Knobs']] as const).map(([k, n]) => <button key={k} aria-pressed={m.pull === k} onClick={() => up(i => { i.make = { ...sane(i.make), pull: k } })}>{n}</button>)}</div></>
}
