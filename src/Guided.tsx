import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import * as I from 'lucide-react'
import { engineRef, Modal } from './App'
import { DEF } from './catalog'
import { runs } from './faces'
import { customise, home, useFlow } from './flow'
import { analyse, overlap, type Item, type Level, type Pt } from './model'
import { useStore } from './store'
import { tap } from './tap'

/** The lessons, in the order a renovation is done: what this is, a ceiling, try others, build something, change it, add furniture, move it, the end. */
const HI = 0, CEIL = 1, MORE = 2, BUILD = 3, TUNE = 4, FURNISH = 5, MOVE = 6, END = 7, STEP: Record<number, number> = { [CEIL]: 3, [BUILD]: 4, [FURNISH]: 5 }, NAME: Record<number, string> = { [CEIL]: 'Add a false ceiling', [BUILD]: 'Build carpentry', [FURNISH]: 'Add furniture' }
/** The parts of changing what was built: handles, open the designer, drawers, use it, finished. */
const HANDLES = 0, OPEN = 1, DRAWERS = 2, USE = 3, BUILT = 4
const LESSONS = [[CEIL, I.Lamp, 'Choose a false ceiling', 'Flat, or with soft hidden lights'], [BUILD, I.Hammer, 'Build your own cabinet', 'Pick it, place it, choose what goes inside'], [FURNISH, I.Sofa, 'Place your own furniture', 'Add a piece, then drag it where you like']] as const
const SEEN = 'pf-try', seen = () => { try { return !!localStorage.getItem(SEEN) } catch { return false } }
/** Starts the lessons, from the ready screen. */
export const showAround = () => { const s = useStore.getState(); customise(false); home(); s.set({ view: '3d', toast: '', sel: null }); useFlow.setState({ tour: HI }) }
/** Starts them again. Large, because somebody who is lost looks for it. */
export const Around = () => <button className="showme" onClick={showAround}><I.GraduationCap size={26} strokeWidth={1.7} /><span><b>Show me how</b><small>Step by step, in your own home</small></span><I.ChevronRight size={20} /></button>

type Find = string | (() => Element | DOMRect | null)
type Say = { /** Changes when the thing to press does. */ key: string; find?: Find; say: string; why?: string; n?: number; of?: number; next?: string; /** The rest stays bright, because the whole picture is needed. */ bright?: boolean }
const withText = (where: string, text: string) => () => [...document.querySelectorAll<HTMLElement>(where)].find(b => b.innerText.trim().startsWith(text)) ?? null
const label = (q: string) => { const e = document.querySelector<HTMLElement>(q); return (e?.querySelector('b') ?? e)?.innerText.trim().split('\n')[0] ?? '' }

/** A good place for a first cabinet: a free stretch of wall, away from doors and windows, with room to stand in front. */
function spot(L: Level, w = 160, d = 40): { p: Pt; n: Pt; r: Pt; w: number } | null {
  const g = analyse(L), rank = (t?: string) => t === 'living' || t === 'dining' ? 0 : t === 'bedroom' || t === 'study' ? 1 : 9, its = L.items.filter(i => !DEF[i.kind].flat && i.elev < 95)
  const doors = L.openings.filter(o => o.kind === 'door' || o.kind === 'sliding' || o.kind === 'half'); let best: { s: number; p: Pt; n: Pt; r: Pt; w: number } | null = null
  for (const f of g.faces) { const k = rank(f.room?.type); if (k > 1) continue
    for (const q of runs(L, g, f)) for (let x = w / 2 + 5; x <= q.len - w / 2 - 5; x += 10) {
      if (q.holes.some(h => h.x1 > x - w / 2 - 15 && h.x0 < x + w / 2 + 15 && h.y0 < 95)) continue
      const at = (deep: number, off = 0) => ({ x: q.a.x + q.r.x * x + q.n.x * (off + deep / 2), y: q.a.y + q.r.y * x + q.n.y * (off + deep / 2), w, d: deep, rot: Math.atan2(q.r.y, q.r.x) * 180 / Math.PI })
      const hit = its.filter(i => overlap(i, at(d))).length, front = its.filter(i => overlap(i, at(55, d))).length, door = doors.some(o => { const a = L.walls.find(a => a.id === o.wall); if (!a) return false; const l = Math.hypot(a.b.x - a.a.x, a.b.y - a.a.y) || 1, c = at(d); return Math.hypot(a.a.x + (a.b.x - a.a.x) * o.at / l - c.x, a.a.y + (a.b.y - a.a.y) * o.at / l - c.y) < w / 2 + 50 })
      const s = k * 3 + hit * 8 + front * 2 + (door ? 5 : 0) + Math.abs(x - q.len / 2) / 2000
      if (!best || s < best.s) best = { s, p: { x: q.a.x + q.r.x * x, y: q.a.y + q.r.y * x }, n: q.n, r: q.r, w } } }
  return best
}
/** That stretch of wall, as it is on the screen now. Its middle is just inside the room, so a click there chooses the right side. */
const onPlan = (q: NonNullable<ReturnType<typeof spot>>) => () => {
  const m = document.querySelector<SVGGElement>('.plan:not(.mini) svg[data-tool]>g[transform]')?.getScreenCTM(); if (!m) return null
  const c = { x: q.p.x - q.n.x * 2, y: q.p.y - q.n.y * 2 }, P = [-1, 1].map(k => new DOMPoint(c.x + q.r.x * q.w / 2 * k, c.y + q.r.y * q.w / 2 * k).matrixTransform(m)), x = Math.min(P[0].x, P[1].x), y = Math.min(P[0].y, P[1].y), w = Math.abs(P[0].x - P[1].x), h = Math.abs(P[0].y - P[1].y), W = Math.max(w, 30), H = Math.max(h, 30)
  return new DOMRect(x + w / 2 - W / 2, y + h / 2 - H / 2, W, H)
}
/** A piece, as it is in the 3D picture now. */
const in3d = (i: Item) => () => {
  const e = engineRef.current, b = document.querySelector('.view3d canvas')?.getBoundingClientRect(); if (!e || !b?.width) return null; const a = i.rot * Math.PI / 180, X: number[] = [], Y: number[] = []
  for (const u of [-.5, .5]) for (const v of [-.5, .5]) for (const h of [0, 1]) { const q = e.camera.position.clone().set((i.x + Math.cos(a) * i.w * u - Math.sin(a) * i.d * v) / 100, (i.elev + i.h * h) / 100, (i.y + Math.sin(a) * i.w * u + Math.cos(a) * i.d * v) / 100).project(e.camera); if (q.z > 1) return null; X.push(b.x + (q.x + 1) / 2 * b.width); Y.push(b.y + (1 - q.y) / 2 * b.height) }
  const x = Math.max(b.left + 8, Math.min(...X)), y = Math.max(b.top + 8, Math.min(...Y)), r = Math.min(b.right - 8, Math.max(...X)), z = Math.min(b.bottom - 8, Math.max(...Y)); return r - x > 20 && z - y > 20 ? new DOMRect(x, y, r - x, z - y) : null
}

/** What to press next, going by where somebody is. They can wander off: the note follows, and always leads back. */
function hint(step: number, at: string, more: boolean, panel: string | null, picked: boolean, place: ReturnType<typeof spot>): Say {
  const of = step === CEIL ? 5 : step === BUILD ? 9 : 5
  if (picked) return { key: 'done', find: '.pick .fin', say: 'Press Done to go on.' }
  if (panel !== 'do') return { key: 'back', find: '.panel>.back', say: 'Press Back to go on.' }
  if (at === 'home') return !more ? { key: 'details', find: '.tabs4 button:nth-child(3)', say: 'Press Details.', why: 'This is where you make the home yours.', n: 1, of } : { key: 'do', find: `.dos.order .do:nth-child(${STEP[step]})`, say: `Press ${NAME[step]}.`, why: step === BUILD ? 'Carpentry is anything made to fit your home: cabinets, wardrobes, TV walls.' : undefined, n: step === CEIL ? 2 : 1, of }
  if (step === CEIL) {
    if (at === 'ceil') { const q = '.roomlinks button:first-child', r = label(q); return { key: 'room', find: q, say: r ? `Press ${r}.` : 'Pick a room.', why: 'Or pick any other room.', n: 3, of } }
    if (at === 'ceil2') { const q = [3, 2].map(k => `.picks.tops button:nth-child(${k})[aria-pressed=false]`).find(q => document.querySelector(q)) ?? '.picks.tops', r = q === '.picks.tops' ? '' : label(q); return { key: q, find: q, say: r ? `Press ${r}.` : 'Pick a ceiling.', why: 'You will look up and see it straight away.', n: 4, of } } }
  else if (step === BUILD) {
    if (at === 'carp') return { key: 'what', find: withText('.picks button', 'Low cabinet'), say: 'Press Low cabinet.', why: 'An easy first one. The others work the same way.', n: 2, of }
    if (at === 'shape') return { key: 'shape', find: '.picks button:first-child', say: 'Press Straight.', why: 'Or give it a curved end.', n: 3, of }
    if (at === 'place') return place ? { key: 'wall', find: onPlan(place), say: 'Click this wall.', why: 'Your cabinet goes here. Any other wall works too.', n: 4, of } : { key: 'wall', say: 'Click a wall.', why: 'Your cabinet goes where you click.', n: 4, of } }
  else {
    if (at === 'furn') { const q = '.roomlinks button:first-child', r = label(q); return { key: 'room', find: q, say: r ? `Press ${r}.` : 'Pick a room.', why: 'Or pick any other room.', n: 2, of } }
    if (at === 'furn2') { const q = '.panel .items-grid button:nth-child(3)', r = label(q); return { key: 'piece', find: q, say: r ? `Press ${r}.` : 'Pick one piece.', why: 'Or pick any other piece.', n: 3, of } } }
  return { key: 'details', find: '.tabs4 button:nth-child(3)', say: 'Press Details to go on.' }
}
/** Lessons done by doing them, not by reading. The thing to press stays bright while the rest goes dim, with a note right beside it. */
export function Guided() {
  const { at, more, tour, fresh } = useFlow(), s = useStore(), { panel, view, sel, level } = s, L = s.doc!.levels[level], items = L.items, tops = JSON.stringify(L.rooms.map(r => r.ceiling ?? 0)), mine = items.some(i => !i.lock)
  const ready = at === 'home' && !fresh && panel === 'do' && view === '3d' && mine && !sel
  const had = useRef(new Set<string>()), top = useRef(''), card = useRef<HTMLDivElement>(null), [it, setIt] = useState<{ id: string; was: string } | null>(null), [sub, setSub] = useState(HANDLES), [look, setLook] = useState<{ ring: DOMRect | null; x: number; y: number; side: string; tip: number; box: Element | null } | null>(null), [, again] = useState(0)
  const now = it ? items.find(i => i.id === it.id) : undefined, changed = !!now && JSON.stringify(now) !== it!.was
  const to = (n: number) => { if (n === CEIL) top.current = tops; if (n === BUILD || n === FURNISH) { had.current = new Set(useStore.getState().doc!.levels[useStore.getState().level].items.map(i => i.id)); setIt(null); setSub(HANDLES) } useFlow.setState({ tour: n }) }
  const begin = (n: number) => { home(); if (n !== CEIL) customise(true); s.set({ view: '3d', sel: null, toast: '' }); to(n) }
  const end = () => { useFlow.setState({ tour: undefined }); setIt(null); try { localStorage.setItem(SEEN, '1') } catch { /* private window */ } }
  // Starts by itself once, the first time a home is ready.
  useEffect(() => { if (!ready || tour !== undefined || seen()) return; const t = setInterval(() => { if (!document.querySelector('dialog[open]')) useFlow.setState({ tour: HI }) }, 900); return () => clearInterval(t) }, [ready, tour])
  useEffect(() => () => useFlow.setState({ tour: undefined }), [])
  // Something new stands in the home, so that lesson worked.
  useEffect(() => { if (tour !== BUILD && tour !== FURNISH) return; const n = items.filter(i => !i.lock && !had.current.has(i.id)); if (!n.length) return; const q = n.find(i => i.id === sel?.id) ?? n[n.length - 1]; setIt({ id: q.id, was: JSON.stringify(q) }); setSub(HANDLES); useFlow.setState({ tour: tour + 1 }) }, [items, tour])
  useEffect(() => { if (tour === CEIL && at === 'ceil2' && tops !== top.current) useFlow.setState({ tour: MORE }) }, [tops, tour, at])
  // Taken away again, by Undo or Delete: back one step.
  useEffect(() => { if ((tour === TUNE || tour === MOVE) && it && !now) { home(); customise(true); to(tour - 1) } }, [now, tour])
  // The designer is a window of its own, so what happens in it is read from the screen.
  useEffect(() => { if (tour !== TUNE || sub === BUILT) return; const t = setInterval(() => {
    const open = !!document.querySelector('dialog[open] .mb'), drawers = withText('dialog[open] .mb-fills button', 'Drawers')()?.getAttribute('aria-pressed') === 'true', design = now?.kind === 'made'
    setSub(q => open ? q < DRAWERS || q === DRAWERS && drawers ? drawers ? USE : DRAWERS : q : q >= DRAWERS ? changed && now!.make?.cols.some(c => c.cells.some(k => k.is === 'drawer')) ? BUILT : OPEN : q === HANDLES && changed ? design ? OPEN : BUILT : q) }, 150); return () => clearInterval(t) }, [tour, sub, now, changed])
  const next = () => { if (tour === MORE) begin(BUILD); else if (tour === TUNE) { if (sub === HANDLES && now?.kind === 'made') setSub(OPEN); else begin(FURNISH) } else if (tour === MOVE) { s.set({ sel: null }); useFlow.setState({ tour: END }) } }
  const place = tour === BUILD && at === 'place' ? spot(L) : null
  const tune = (): Say => {
    const of = 9; if (sub === BUILT) return { key: 'built', say: 'You built your own cabinet.', why: 'Change it any time: click it in your home.', n: 9, of, next: 'Next: furniture', bright: true }
    if (sub === DRAWERS) return { key: 'drawers', find: withText('dialog[open] .mb-fills button', 'Drawers'), say: 'Press Drawers.', why: 'The doors turn into drawers. Every section can hold something different.', n: 7, of }
    if (sub === USE) return { key: 'use', find: 'dialog[open] .mb-foot .primary', say: 'Press Use this design.', why: 'Or change more first: its size and colours are in the tabs above.', n: 8, of }
    if (!sel) return { key: 'again', find: now && view !== 'plan' ? in3d(now) : undefined, say: 'Click your cabinet.', why: 'Clicking anything opens its choices.', n: 5, of, next: 'Skip' }
    if (sub === HANDLES && withText('.pick .chips button', 'Bars')()) return { key: 'bars', find: withText('.pick .chips button', 'Bars'), say: 'Press Bars.', why: 'Your cabinet is up. Now give it handles.', n: 5, of }
    if (now?.kind === 'made') return { key: 'design', find: withText('.pick button', 'Change the design'), say: 'Press Change the design.', why: 'Here you choose what goes inside.', n: 6, of }
    return { key: 'free', say: 'You built this.', why: 'Change its size, doors or colour on the left.', n: 9, of, next: 'Next: furniture', bright: true } }
  const say: Say | null = tour === CEIL || tour === BUILD || tour === FURNISH ? hint(tour, at, more, panel, !!sel && view !== 'walk' && at !== 'place' && at !== 'furn' && at !== 'ceil', place) : tour === MORE ? { key: 'more', say: 'That is your new ceiling.', why: 'Try the others, or go on.', n: 5, of: 5, next: 'Next: build a cabinet', bright: true } : tour === TUNE ? tune() : tour === MOVE ? changed ? { key: 'moved', say: 'That is how you move anything.', n: 5, of: 5, next: 'Finish', bright: true } : { key: 'drag', find: now && view === '3d' ? in3d(now) : undefined, say: 'Drag it where you want it.', why: 'Hold it, move it, let go.', n: 4, of: 5, next: 'Skip', bright: true } : null
  const find = useRef<Find | undefined>(undefined); find.current = say?.find; const key = say ? tour + say.key : ''
  // Words taken from the buttons are only there once the buttons are.
  useEffect(() => { const t = setTimeout(() => again(n => n + 1), 60); return () => clearTimeout(t) }, [at, tour, sub, tops])
  useEffect(() => { setLook(null); if (!key) return; let was = '', shown = false
    const go = () => {
      const q = find.current, f = typeof q === 'string' ? document.querySelector(q) : q?.() ?? null, e = f instanceof Element ? f : null, dialog = document.querySelector('dialog[open]'), box = e?.closest<HTMLElement>('.panel,.pick>.inspect,.mb-side') ?? null
      if (dialog && !(e && dialog.contains(e))) { if (was !== 'off') { was = 'off'; setLook(null) } return }
      if (e && box && !shown && e.getBoundingClientRect().width) { shown = true; e.scrollIntoView({ block: 'center' }) }
      let b = f instanceof DOMRect ? f : e ? e.getBoundingClientRect() : null; if (b && !b.width) b = null
      if (b && box) { const p = box.getBoundingClientRect(), y = Math.max(b.top, p.top), z = Math.min(b.bottom, p.bottom); b = z - y > 12 ? new DOMRect(b.x, y, b.width, z - y) : null }
      const c = card.current, W = c?.offsetWidth ?? 330, H = c?.offsetHeight ?? 130, gap = 20, m = 10, st = document.querySelector('.stagecard main')?.getBoundingClientRect(), mid = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v)); let x = 0, y = 0, side = ''
      if (b) { const cx = b.x + b.width / 2, cy = b.y + b.height / 2
        side = innerWidth - b.right > W + gap + m ? 'right' : b.left > W + gap + m ? 'left' : innerHeight - b.bottom > H + gap + m ? 'below' : 'above'
        x = side === 'right' ? b.right + gap : side === 'left' ? b.left - gap - W : mid(cx - W / 2, m, innerWidth - W - m); y = side === 'below' ? b.bottom + gap : side === 'above' ? Math.max(m, b.top - gap - H) : mid(cy - H / 2, m, innerHeight - H - m) }
      else if (st) { x = st.x + st.width / 2 - W / 2; y = st.y + 14 }
      const tip = b ? side === 'left' || side === 'right' ? mid(b.y + b.height / 2 - y, 20, H - 20) : mid(b.x + b.width / 2 - x, 20, W - 20) : 0, k = [b?.x, b?.y, b?.width, b?.height, x, y, tip, !!dialog, !!c].map(v => typeof v === 'number' ? Math.round(v) : v).join(); if (k !== was) { was = k; setLook({ ring: b, x, y, side, tip, box: dialog }) } }
    go(); const t = setInterval(go, 100); return () => clearInterval(t) }, [key])
  if (tour === undefined) return null
  if (tour === HI) return <Modal title="Make this home yours" close={end}><p>The layout and theme are only a start. Learn to change things in your own home, one press at a time.</p>
    <div className="lessons pick3">{LESSONS.map(([n, Icon, t, d], i) => <button key={n} onClick={() => begin(n)}><Icon size={24} /><span><b>{i + 1}. {t}</b><small>{d}</small></span><I.ChevronRight size={20} /></button>)}</div>
    <p className="note">About 3 minutes for all three. Undo takes anything back.</p><div className="row end"><button onClick={end}>Not now</button><button className="primary" onClick={() => begin(CEIL)}>Start from 1</button></div></Modal>
  if (tour === END) return <Modal title="You can design your home now" close={end}>
    <ul className="lessons"><li><I.MousePointerClick size={24} /><span><b>{tap('Click anything to change it')}</b><small>Walls, doors, floors and every piece</small></span></li><li><I.Undo2 size={24} /><span><b>You cannot break anything</b><small>Undo takes back your last change, and it saves by itself</small></span></li><li><I.Footprints size={24} /><span><b>See it from inside</b><small>Walk inside puts you in the rooms</small></span></li></ul>
    <div className="row end"><button onClick={() => { end(); s.set({ view: 'walk', sel: null }) }}>Walk inside</button><button className="primary" onClick={() => { end(); home(); customise(true) }}>Keep designing</button></div></Modal>
  const part = tour <= MORE ? 0 : tour <= TUNE ? 1 : 2, r = look?.ring
  const body = <>{r && <i className={'ring' + (say!.bright ? '' : ' dim')} aria-hidden="true" style={{ left: r.left - 5, top: r.top - 5, width: r.width + 10, height: r.height + 10 }} />}
    <div ref={card} className={'coach ' + (look?.side ?? '')} role="status" style={{ left: look?.x ?? 0, top: look?.y ?? 0, visibility: look ? 'visible' : 'hidden', ['--tip' as string]: (look?.tip ?? 0) + 'px' }}>
      <div className="coach-top"><small>{['False ceiling', 'Build a cabinet', 'Place furniture'][part]}{say!.n && <> · Step {say!.n} of {say!.of}</>}</small><button className="icon" aria-label="Stop the lesson" title="Stop the lesson" onClick={end}><I.X size={18} /></button></div>
      <p>{tap(say!.say)}</p>{say!.why && <span>{tap(say!.why)}</span>}{say!.next && <button className={'next' + (say!.next === 'Skip' ? ' skip' : '')} onClick={next}>{say!.next}</button>}</div></>
  return look?.box ? createPortal(body, look.box) : body
}
