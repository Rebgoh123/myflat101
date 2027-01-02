import { useEffect, useRef, useState } from 'react'
import * as I from 'lucide-react'
import { Modal } from './App'
import { customise, home, useFlow } from './flow'
import { useStore } from './store'
import { tap } from './tap'

/** The lessons, in the order a renovation is done: what this is, a ceiling, try others, build something, change it, add furniture, move it, the end. */
const HI = 0, CEIL = 1, MORE = 2, BUILD = 3, TUNE = 4, FURNISH = 5, MOVE = 6, END = 7, STEP: Record<number, number> = { [CEIL]: 3, [BUILD]: 4, [FURNISH]: 5 }, NAME: Record<number, string> = { [CEIL]: 'Add a false ceiling', [BUILD]: 'Build carpentry', [FURNISH]: 'Add furniture' }
const SEEN = 'pf-try', seen = () => { try { return !!localStorage.getItem(SEEN) } catch { return false } }
/** Starts the lessons, from the ready screen. */
export const showAround = () => { const s = useStore.getState(); customise(false); home(); s.set({ view: '3d', toast: '' }); useFlow.setState({ tour: HI }) }
/** Starts them again. */
export const Around = () => <button className="link more" onClick={showAround}><I.GraduationCap size={17} />Learn by doing, in 3 minutes</button>

const DETAILS = ['.tabs4 button:nth-child(3)', 'Press Details. That is where you make this home yours.']
/** What to press next, going by where somebody is. They can wander off: the hint follows, and always leads back. */
function hint(step: number, at: string, more: boolean, panel: string | null, picked: boolean): string[] {
  if (picked) return ['.pick .fin', 'Press Done to go on.']
  if (panel !== 'do') return ['.panel>.back', 'Press Back to go on.']
  if (at === 'home') return !more ? DETAILS : [`.dos.order .do:nth-child(${STEP[step]})`, `Press ${NAME[step]}.`]
  if (step === CEIL) { if (at === 'ceil') return ['.roomlinks', 'Pick a room. The living room is a good first one.']; if (at === 'ceil2') return ['.picks', 'Pick a ceiling and look up to see it.'] }
  else if (step === BUILD) { if (at === 'carp') return ['.picks', 'Pick what to build. A TV wall is a good first one.']; if (at === 'shape') return ['.picks', 'Straight or curved? Pick one.']; if (at === 'place') return ['', 'Click a wall. Your piece fits itself to the space.'] }
  else { if (at === 'furn') return ['.roomlinks', 'Pick a room.']; if (at === 'furn2') return ['.panel .items-grid', 'Pick one piece to add.'] }
  return DETAILS
}
/** Lessons done by doing them, not by reading. One line above the picture says what to do; what to press has a ring round it. */
export function Guided() {
  const { at, more, tour, fresh } = useFlow(), s = useStore(), { panel, view, sel, level } = s, items = s.doc!.levels[level].items, tops = JSON.stringify(s.doc!.levels[level].rooms.map(r => r.ceiling ?? 0)), mine = items.some(i => !i.lock)
  const ready = at === 'home' && !fresh && panel === 'do' && view === '3d' && mine && !sel
  const had = useRef(new Set<string>()), top = useRef(''), [it, setIt] = useState<{ id: string; was: string } | null>(null), [ring, setRing] = useState<DOMRect | null>(null)
  const now = it ? items.find(i => i.id === it.id) : undefined, changed = !!now && JSON.stringify(now) !== it!.was
  const to = (n: number) => { if (n === CEIL) top.current = tops; if (n === BUILD || n === FURNISH) { had.current = new Set(useStore.getState().doc!.levels[useStore.getState().level].items.map(i => i.id)); setIt(null) } useFlow.setState({ tour: n }) }
  const end = () => { useFlow.setState({ tour: undefined }); setIt(null); try { localStorage.setItem(SEEN, '1') } catch { /* private window */ } }
  // Starts by itself once, the first time a home is ready.
  useEffect(() => { if (!ready || tour !== undefined || seen()) return; const t = setInterval(() => { if (!document.querySelector('dialog[open]')) useFlow.setState({ tour: HI }) }, 900); return () => clearInterval(t) }, [ready, tour])
  useEffect(() => () => useFlow.setState({ tour: undefined }), [])
  // Something new stands in the home, so that lesson worked.
  useEffect(() => { if (tour !== BUILD && tour !== FURNISH) return; const n = items.filter(i => !i.lock && !had.current.has(i.id)); if (!n.length) return; const q = n.find(i => i.id === sel?.id) ?? n[n.length - 1]; setIt({ id: q.id, was: JSON.stringify(q) }); useFlow.setState({ tour: tour + 1 }) }, [items, tour])
  useEffect(() => { if (tour === CEIL && at === 'ceil2' && tops !== top.current) useFlow.setState({ tour: MORE }) }, [tops, tour, at])
  // Taken away again, by Undo or Delete: back one step.
  useEffect(() => { if ((tour === TUNE || tour === MOVE) && it && !now) to(tour - 1) }, [now, tour])
  const next = () => { if (tour === MORE) { home(); customise(true); s.set({ view: '3d' }); to(BUILD) } else if (tour === TUNE) { home(); customise(true); to(FURNISH) } else if (tour === MOVE) { s.set({ sel: null }); useFlow.setState({ tour: END }) } }
  const [find, say] = tour === CEIL || tour === BUILD || tour === FURNISH ? hint(tour, at, more, panel, !!sel && view !== 'walk' && at !== 'place' && at !== 'furn' && at !== 'ceil') : tour === MORE ? ['', 'That is your new ceiling. Try another one, or press Next.'] : tour === TUNE ? ['', changed ? 'Nice. Change as much as you like, then press Next.' : sel ? 'You built this. Now change its size, doors or colour.' : 'Click it to change it again, or press Next.'] : tour === MOVE ? ['', changed ? 'That is how you move anything. Press Next.' : 'Now drag it to where you want it.'] : ['', '']
  useEffect(() => { setRing(null); if (!find) return; let was = '', shown = false
    const look = () => {
      const e = document.querySelector<HTMLElement>(find), box = e?.closest<HTMLElement>('.panel'), ok = !!e?.getBoundingClientRect().width && !document.querySelector('dialog[open]')
      // One button is brought to the middle. A whole list starts at its top, so nothing in it hides under the tabs.
      if (ok && !shown) { shown = true; if (box) e!.offsetHeight < box.clientHeight * .6 ? e!.scrollIntoView({ block: 'center' }) : box.scrollTop = 0 }
      let b = ok ? e!.getBoundingClientRect() : null; if (b && box) { const p = box.getBoundingClientRect(), y = Math.max(b.top, p.top + 4), z = Math.min(b.bottom, p.bottom - 4); b = z - y > 12 ? new DOMRect(b.x, y, b.width, z - y) : null }
      const k = b ? [b.x, b.y, b.width, b.height].map(Math.round).join() : ''; if (k !== was) { was = k; setRing(b) } }
    look(); const t = setInterval(look, 120); return () => clearInterval(t) }, [find, at, tour])
  if (tour === undefined) return null
  if (tour === HI) return <Modal title="This is only the start" close={end}><p>The layout and theme fill your home so you don’t begin with empty rooms. The best part is making it yours. Try three things:</p>
    <ul className="lessons"><li><I.Lamp size={24} /><span><b>Choose a false ceiling</b><small>Flat, or with soft hidden lights</small></span></li><li><I.Hammer size={24} /><span><b>Design your own built-in</b><small>A TV wall, wardrobe or cabinet, to your size</small></span></li><li><I.Sofa size={24} /><span><b>Place your own furniture</b><small>Add a piece, then drag it where you like</small></span></li></ul>
    <p className="note">About 3 minutes, in your own home. Undo takes anything back.</p><div className="row end"><button onClick={end}>Skip</button><button className="primary" onClick={() => to(CEIL)}>Let’s try it</button></div></Modal>
  if (tour === END) return <Modal title="You can design your home now" close={end}>
    <ul className="lessons"><li><I.MousePointerClick size={24} /><span><b>{tap('Click anything to change it')}</b><small>Walls, doors, floors and every piece</small></span></li><li><I.Undo2 size={24} /><span><b>You cannot break anything</b><small>Undo takes back your last change, and it saves by itself</small></span></li><li><I.Footprints size={24} /><span><b>See it from inside</b><small>Walk inside puts you in the rooms</small></span></li></ul>
    <div className="row end"><button onClick={() => { end(); s.set({ view: 'walk', sel: null }) }}>Walk inside</button><button className="primary" onClick={() => { end(); home(); customise(true) }}>Keep designing</button></div></Modal>
  const part = tour <= MORE ? 1 : tour <= TUNE ? 2 : 3
  return <><div className="coach" role="status"><small>{part} of 3<b>{['', 'False ceiling', 'Design a built-in', 'Place furniture'][part]}</b></small><p>{tap(say)}</p>{tour === MORE || tour === TUNE || tour === MOVE ? <button className={changed || tour === MORE ? 'primary' : ''} onClick={next}>Next</button> : null}<button className="icon" aria-label="Stop the lesson" title="Stop the lesson" onClick={end}><I.X size={17} /></button></div>
    {ring && <i className="ring" aria-hidden="true" style={{ left: ring.left - 4, top: ring.top - 4, width: ring.width + 8, height: ring.height + 8 }} />}</>
}
