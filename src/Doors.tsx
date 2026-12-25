import { useEffect, useRef } from 'react'
import * as I from 'lucide-react'
import { panelAt, panels, setLeaf, type Panel } from './carpentry'
import { plan, sane, SHUT } from './make'
import type { Item } from './model'
import { Step } from './App'

type Up = (f: (i: Item) => void) => void
/** Which door was clicked on, kept with the choice of the piece. */
export function touched(it: Item | undefined, on: [number, number, number]) { const p = it?.kind === 'boxup' && it.front === 'doors' && panelAt(it, ...on); return p ? { leaf: [(p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2] as [number, number] } : {} }
const NAME = { door: 'Door', drawer: 'Drawers', open: 'Shelves', fixed: 'Fixed' }
const METALS = [['Black', '#2a2a2b'], ['Brass', '#a88748'], ['Steel', '#a9adb1'], ['White', '#efeeeb']]

/** What the front is made of, drawn as designers do: dashed lines meet at the hinge, and the bar is the handle. */
export function Fronts({ it, on, pick }: { it: Item; on?: Panel | null; pick?: (at: [number, number]) => void }) {
  const Y = (y: number) => it.h - y, u = Math.max(it.w / 300, it.h / 260), same = (p: Panel) => !!on && on.x0 === p.x0 && on.y0 === p.y0
  return <>{panels(it).map((p, i) => { const w = p.x1 - p.x0, h = p.y1 - p.y0, m = (p.x0 + p.x1) / 2, left = p.hinge === 'left', a = left ? p.x0 : p.x1, z = left ? p.x1 : p.x0, s = left ? -1 : 1, gx = z + s * Math.min(6 * u, w * .2), up0 = p.is === 'drawer' ? p.deck : p.y0, dk = p.deck - p.y0, gy = up0 > p.y0 ? up0 + 22 : p.y0 > 120 ? p.y0 + h * .2 : Math.min(p.y0 + h * .8, Math.max(p.y0 + h * .2, 105)), go = pick && !p.tiny ? () => pick([m, (p.y0 + p.y1) / 2]) : undefined
    return <g key={i} className={`leaf ${p.is}${p.tiny ? ' tiny' : ''}${same(p) ? ' on' : ''}`} role={go && 'button'} tabIndex={go && 0} aria-pressed={go && same(p)} aria-label={`${p.curve ? 'Curved end, ' : ''}${NAME[p.is]}, ${Math.round(w)} by ${Math.round(h)} cm`} onClick={go} onKeyDown={e => { if (go && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go() } }}>
      <rect x={p.x0} y={Y(p.y1)} width={w} height={h} />
      {(p.is === 'door' || p.deck < p.y1 - 1) && <><path className="swing" d={`M${z} ${Y(p.y1)}L${a} ${Y((up0 + p.y1) / 2)}L${z} ${Y(up0)}`} />{up0 > p.y0 && <line x1={p.x0} x2={p.x1} y1={Y(up0)} y2={Y(up0)} />}{!it.plain && (it.pull === 'knob' ? <circle className="knob" cx={gx} cy={Y(gy)} r={2.6 * u} /> : <line className="pull" x1={gx} x2={gx} y1={Y(gy - Math.min(15, h * .15))} y2={Y(gy + Math.min(15, h * .15))} />)}</>}
      {p.is === 'drawer' && Array.from({ length: p.n }, (_, k) => { const y = p.y0 + dk * (k + 1) / p.n, d = Math.min(7 * u, dk / p.n / 2); return <g key={k}>{k < p.n - 1 && <line x1={p.x0} x2={p.x1} y1={Y(y)} y2={Y(y)} />}{!it.plain && (it.pull === 'knob' ? <circle className="knob" cx={m} cy={Y(y - d)} r={2.6 * u} /> : <line className="pull" x1={m - w * .2} x2={m + w * .2} y1={Y(y - d)} y2={Y(y - d)} />)}</g> })}
      {p.is === 'open' && Array.from({ length: Math.max(1, Math.round(h / 36) - 1) }, (_, k, A = Math.max(1, Math.round(h / 36) - 1)) => <line key={k} x1={p.x0} x2={p.x1} y1={Y(p.y0 + h * (k + 1) / (A + 1))} y2={Y(p.y0 + h * (k + 1) / (A + 1))} />)}
      {same(p) && <rect className="ring" x={p.x0} y={Y(p.y1)} width={w} height={h} />}
      {pick && !p.tiny && h > 22 * u && <text x={m} y={Y(p.y0 + Math.min(h * .14, 22 * u))} fontSize={Math.min(13 * u, w / 3.7)} strokeWidth={4 * u}>{NAME[p.is]}</text>}</g> })}</>
}
const Opener = ({ it, up, what }: { it: Item; up: Up; what: string }) => <button className="wide" aria-pressed={!!it.ajar} onClick={() => up(i => { if (i.ajar) delete i.ajar; else i.ajar = true })}>{it.ajar ? <I.DoorClosed size={17} /> : <I.DoorOpen size={17} />}{it.ajar ? 'Close ' : 'Open '}{what}</button>

/** Everything about the doors of a box-up. Click one, then say what it is. */
export function Doors({ it, up, at, pick }: { it: Item; up: Up; at?: [number, number]; pick: (at?: [number, number]) => void }) {
  const P = panels(it), on = at ? panelAt(it, ...at) : null, m = Math.max(it.w, it.h) * .01, set = (to: Parameters<typeof setLeaf>[2]) => up(i => setLeaf(i, on!, to)), some = P.some(p => p.is === 'door' || p.is === 'drawer'), loose = P.filter(p => p.curve && !p.tiny && p.is === 'fixed').length > 0, box = useRef<HTMLDivElement>(null), above = !!on && on.is === 'drawer' && on.deck < on.y1 - 1
  // The choices come into view when a door is clicked in the 3D view.
  useEffect(() => { box.current?.scrollIntoView({ block: 'nearest' }) }, [at?.join()])
  return <><h3>What opens</h3><p className="note">{on ? 'Now choose what this part is.' : `Click any part, here or in the 3D view, to change it.${loose ? ' The curved end can open too.' : ''}`}</p>
    <svg className="doorset" viewBox={`${-m} ${-m} ${it.w + m * 2} ${it.h + m * 2}`} role="group" aria-label="The front of this cupboard">{<Fronts it={it} on={on} pick={pick} />}</svg>
    {on && <div className="leafset" ref={box}><h3>{on.curve ? 'The curved end' : 'This part'}, {Math.round(on.x1 - on.x0)} cm wide</h3>
      <div className="cards2">{([['door', 'Door', <I.DoorClosed size={20} />], ['drawer', 'Drawers', <I.Archive size={20} />], ['open', 'Open shelves', <I.Rows3 size={20} />], ['fixed', 'Fixed panel', <I.Square size={20} />]] as const).filter(([k]) => !(on.curve && k === 'drawer')).map(([k, n, i]) => <button key={k} aria-pressed={on.is === k} onClick={() => set({ is: k })}>{i}<span>{n}</span></button>)}</div>
      {on.is === 'fixed' && <p className="note">Does not open.</p>}
      {on.is === 'drawer' && <Step id="lf-n" label="Drawers" unit="" by={1} v={on.n} min={1} max={8} on={n => set({ n: Math.round(n) })} />}{above && <p className="note">The space above the drawers gets a door.</p>}
      {(on.is === 'door' || above) && <><div className="num"><span>{it.plain ? 'It opens from the' : 'Handle on the'}</span><div className="row two"><button aria-pressed={on.hinge === 'right'} onClick={() => set({ hinge: 'right' })}>Left</button><button aria-pressed={on.hinge === 'left'} onClick={() => set({ hinge: 'left' })}>Right</button></div></div>
        {!on.curve && on.y1 - on.y0 > 80 && it.d > 32 && <div className="num"><span>Inside</span><div className="row two"><button aria-pressed={!on.rail} onClick={() => up(i => { setLeaf(i, on, { rail: false }); i.ajar = true })}>Shelves</button><button aria-pressed={on.rail} onClick={() => up(i => { setLeaf(i, on, { rail: true }); i.ajar = true })}>Hanging rail</button></div></div>}</>}
      <button className="wide" onClick={() => pick()}>Done with this part</button></div>}
    {some && <Opener it={it} up={up} what="everything" />}
    {some && <><h3>Handles</h3><div className="chips">{([['bar', 'Bars'], ['knob', 'Knobs'], ['none', 'None']] as const).map(([k, n]) => <button key={k} aria-pressed={(it.plain ? 'none' : it.pull ?? 'bar') === k} onClick={() => up(i => { delete i.plain; delete i.pull; if (k === 'none') i.plain = true; if (k === 'knob') i.pull = 'knob' })}>{n}</button>)}</div>
      {it.plain ? <p className="note">Push a door to open it.</p> : <div className="woods">{METALS.map(([n, c]) => <button key={c} aria-pressed={it.color2 === c} onClick={() => up(i => { i.color2 = c })}><i style={{ background: c }} /><span>{n}</span></button>)}</div>}</>}
    {!it.seams?.length && <Step id="bx-n" label="Doors across" unit="" by={1} v={it.doors ?? Math.max(1, Math.round(it.w / 50))} min={1} max={Math.max(1, Math.floor(it.w / 20))} on={n => { pick(); up(i => { i.doors = Math.round(n) }) }} />}
    <details><summary>Door sizes</summary><button className="wide" aria-pressed={!!it.seams?.length} onClick={() => up(i => { if (i.seams?.length) delete i.seams; else { const n = i.doors ?? Math.max(1, Math.round(i.w / 50)); i.seams = Array.from({ length: Math.max(1, n - 1) }, (_, k) => Math.round(i.w * (k + 1) / Math.max(2, n))) } })}>Different door widths</button>{it.seams?.map((v, k, A) => <Step key={k} id={`bx-s${k}`} label={`Door ${k + 1} ends at`} v={v} min={(A[k - 1] ?? 0) + 15} max={(A[k + 1] ?? it.w) - 15} on={n => up(i => { i.seams![k] = n })} />)}<Step id="bx-t" label="Separate row on top, 0 for none" by={5} v={it.top ?? 0} min={0} max={Math.max(0, it.h - 60)} on={n => up(i => { if (n < 10) delete i.top; else i.top = n })} /></details></>
}
/** The quick choices for furniture made of sections; the rest is in its design. */
export function OwnDoors({ it, up }: { it: Item; up: Up }) {
  const m = sane(it.make), P = plan(m, it).boxes; if (!P.some(b => SHUT(b.is) && b.is !== 'hidden')) return null
  return <><Opener it={it} up={up} what="its doors and drawers" /><h3>Handles</h3><div className="chips">{([['bar', 'Bars'], ['knob', 'Knobs'], ['none', 'None']] as const).map(([k, n]) => <button key={k} aria-pressed={m.pull === k} onClick={() => up(i => { i.make = { ...sane(i.make), pull: k } })}>{n}</button>)}</div></>
}
