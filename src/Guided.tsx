import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import * as I from 'lucide-react'
import { customise, useFlow } from './flow'
import { useStore } from './store'
import { tap } from './tap'

/** What the tour points at, in order. Kept short, so people finish it. */
const STOPS: [find: string, title: string, text: string][] = [
  ['.panel .dos', 'Start here', 'Walk inside, or try another layout or theme. Click one and watch your home change.'],
  ['.stage', 'Click anything to change it', 'Click a wall, a door or a piece of furniture. Drag to turn your home around.'],
  ['.stagehead .seg', 'Three ways to look', '2D is your floor plan. 3D is from above. Walk inside puts you in the rooms.'],
  ['[data-tour=custom]', 'Want to change more?', 'Customise has walls, carpentry, ceilings, colours and furniture.'],
  ['[aria-label=Undo]', 'You cannot break anything', 'Undo takes back your last change. Your home is saved by itself.'],
]
const SEEN = 'pf-tour', seen = () => { try { return !!localStorage.getItem(SEEN) } catch { return false } }
/** Shows somebody around, from the ready screen. */
export const showAround = () => { const s = useStore.getState(); s.set({ sel: null, panel: 'do', view: '3d', focus: null, toast: '' }); customise(false); useFlow.setState({ at: 'home', hist: [], room: null, tour: 0 }) }
/** Points at one thing at a time and says what it is for. Starts by itself once, the first time a home is ready. */
export function Guided() {
  const { at, more, tour, fresh } = useFlow(), panel = useStore(s => s.panel), view = useStore(s => s.view), items = useStore(s => s.doc!.levels[s.level].items.some(i => !i.lock)), [box, setBox] = useState<DOMRect | null>(null), card = useRef<HTMLDivElement>(null), [tall, setTall] = useState(190), was = useRef<HTMLElement | null>(null)
  const ready = at === 'home' && !more && !fresh && panel === 'do' && view === '3d' && items, stop = tour === undefined ? undefined : STOPS[tour]
  useEffect(() => { if (!ready || tour !== undefined || seen()) return; const t = setInterval(() => { if (!document.querySelector('dialog[open]')) showAround() }, 900); return () => clearInterval(t) }, [ready, tour])
  const end = () => { useFlow.setState({ tour: undefined }); try { localStorage.setItem(SEEN, '1') } catch { /* private window */ } was.current?.focus?.() }
  const move = (k: number) => { if (tour === undefined) return; if (tour + k >= STOPS.length) end(); else useFlow.setState({ tour: Math.max(0, tour + k) }) }
  useLayoutEffect(() => { if (!stop) { setBox(null); return }
    const measure = () => { const e = document.querySelector(stop[0]); e?.scrollIntoView({ block: 'nearest' }); setBox(e?.getBoundingClientRect() ?? null); if (card.current) setTall(card.current.offsetHeight) }
    measure(); const t = setTimeout(measure, 350); addEventListener('resize', measure); return () => { clearTimeout(t); removeEventListener('resize', measure) } }, [tour])
  useEffect(() => { if (tour === undefined) return; if (tour === 0) was.current = document.activeElement as HTMLElement; card.current?.querySelector<HTMLElement>('.primary')?.focus() }, [tour])
  if (!stop) return null
  const W = 330, vw = innerWidth, vh = innerHeight, b = box ?? new DOMRect(vw / 2, vh / 2, 0, 0), big = b.width > vw / 2, m = 14, keep = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
  // Beside the thing when there is room, otherwise under or over it. A large area gets the card in its middle.
  const place = big ? { left: b.left + b.width / 2 - W / 2, top: vw > 800 ? b.top + b.height / 2 - tall / 2 : b.top > tall + m * 2 ? b.top - tall - m : keep(b.bottom + m, m, vh - tall - m) } : b.right + W + m * 2 < vw && b.left < vw / 3 ? { left: b.right + m, top: keep(b.top, m, vh - tall - m) } : { left: keep(b.left + b.width / 2 - W / 2, m, vw - W - m), top: b.bottom + tall + m * 2 < vh ? b.bottom + m : Math.max(m, b.top - tall - m) }
  return <div className="around" onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') end(); if (e.key === 'ArrowRight') move(1); if (e.key === 'ArrowLeft') move(-1)
    if (e.key === 'Tab') { const f = [...card.current!.querySelectorAll<HTMLElement>('button')], i = f.indexOf(document.activeElement as HTMLElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus() } }}>
    <i style={{ left: b.left - 6, top: b.top - 6, width: b.width + 12, height: b.height + 12 }} />
    <div ref={card} role="dialog" aria-modal="true" aria-labelledby="around-t" aria-describedby="around-d" style={{ ...place, width: W }}>
      <small>{tour! + 1} of {STOPS.length}</small><h3 id="around-t">{tap(stop[1])}</h3><p id="around-d">{tap(stop[2])}</p>
      <div className="row">{tour! + 1 < STOPS.length && <button className="link" onClick={end}>Skip</button>}<span />{tour! > 0 && <button onClick={() => move(-1)}>Back</button>}<button className="primary" onClick={() => move(1)}>{tour! + 1 < STOPS.length ? 'Next' : 'Got it'}</button></div></div>
  </div>
}
/** Starts the tour again. */
export const Around = () => <button className="link more" onClick={showAround}><I.Signpost size={16} />Show me around</button>
