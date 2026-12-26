// After an upload: one question at a time, from a drawing to a home that is ready to design.
import { useEffect, useRef, useState } from 'react'
import * as I from 'lucide-react'
import { Crop, readPlan } from './App'
import { begun } from './flow'
import { analyse, syncRooms, type Graph } from './model'
import { call, guess, readNames, unnamed, useOf, USES } from './rooms'
import { useStore } from './store'
import { loadPlan, crop } from './trace'
import { split } from './walls'

/** Goes to the question about rooms, with a guess already filled in. */
export function askRooms(graph: Graph): boolean {
  const s = useStore.getState(), T = structuredClone(s.doc!.levels[s.level]), walls = T.walls.length, read = readNames(T, syncRooms, split), g = read ? analyse(T) : graph, G = guess(T, g); for (const [id, u] of G) call(T, id, u)
  if (read || G.size) s.edit(l => { if (T.walls.length !== walls) l.walls = T.walls; l.rooms = T.rooms }, { live: true })
  s.set({ panel: 'plan', stage: 'names', view: 'plan', sel: null, tool: 'select', toast: '' }); return read > 0 && !G.size
}
/** The plan is right. Names printed on it are used as they are; only rooms the app had to guess are asked about. */
export const next = (graph: Graph) => { if (!graph.faces.some(f => f.room && unnamed(f.room)) || askRooms(graph)) begun() }

function OtherPicture() {
  const file = useRef<HTMLInputElement>(null), [cut, setCut] = useState<{ src: string; w: number; h: number } | null>(null), s = useStore.getState()
  return <><button className="wide" onClick={() => file.current!.click()}><I.Upload size={17} />Upload a different picture</button><input ref={file} id="again-file" type="file" hidden accept=".pdf,image/*" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) try { setCut(await loadPlan(f)) } catch { s.say('That file could not be opened. Use a PDF, JPG or PNG.') } }} />
    {cut && <Crop {...cut} close={() => setCut(null)} done={async r => { const c = await crop(cut.src, r); s.edit(l => { l.underlay = { src: c.src, x: 0, y: 0, w: 1200, h: (1200 * c.h) / c.w, opacity: .75, visible: true } }); s.set({ stage: 'reading', tool: 'select' }) }} />}</>
}
const Draw = () => <button className="wide" onClick={() => useStore.setState({ stage: null, tool: 'wall' })}><I.PencilRuler size={17} />Draw the walls myself</button>

/** The uploaded picture exactly as it is, beside the walls that were read from it. */
function Original() {
  const s = useStore(), L = s.doc!.levels[s.level], U = L.underlay; if (!U || !L.walls.length) return null
  const X = L.walls.flatMap(w => [w.a.x, w.b.x]), Y = L.walls.flatMap(w => [w.a.y, w.b.y]), m = 170, x0 = Math.max(U.x, Math.min(...X) - m), y0 = Math.max(U.y, Math.min(...Y) - m), x1 = Math.min(U.x + U.w, Math.max(...X) + m), y1 = Math.min(U.y + U.h, Math.max(...Y) + m)
  return <figure className="original"><figcaption>Your plan</figcaption><svg viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0}`} role="img" aria-label="The floor plan you uploaded"><image href={U.src} x={U.x} y={U.y} width={U.w} height={U.h} preserveAspectRatio="none" /></svg>
    <button className="wide" aria-pressed={U.visible} onClick={() => s.edit(l => { l.underlay!.visible = !U.visible; l.underlay!.opacity = Math.max(.4, U.opacity) }, { live: true })}><I.Layers size={17} />{U.visible ? 'Hide my plan' : 'Lay my plan under the walls'}</button></figure>
}
export function Setup({ graph }: { graph: Graph }) {
  const s = useStore(), { doc, level, stage, tool, set, edit } = s, L = doc!.levels[level], n = (k: (o: typeof L.openings[number]) => boolean) => L.openings.filter(k).length, many = (c: number, one: string) => `${c} ${one}${c === 1 ? '' : 's'}`
  useEffect(() => { if (stage !== 'reading') return; const t = setTimeout(() => readPlan().catch(e => { console.error(e); useStore.setState({ stage: 'none' }) }), 80); return () => clearTimeout(t) }, [stage])
  if (stage === 'reading') return <><h2>Reading your plan</h2><div className="reading" role="status"><I.LoaderCircle className="spin" size={30} /><p>Finding the walls, doors, windows and toilets. This takes a few seconds.</p></div></>
  if (stage === 'scale') return <><h2>How big is your home?</h2><p className="note">{L.walls.length ? 'Show the app one length you know. The whole plan changes to fit.' : 'This plan has no lengths the app could read, so show it one.'}</p>
    <ol className="show"><li>Click <b>one end</b> of a wall you know the length of.</li><li>Click the <b>other end</b>.</li><li>Type its length in cm.</li></ol><p className="note">Not sure? A main door is about 90 cm wide, so you can click across that. You can fix the size later.</p>
    {tool !== 'scale' && <button className="primary wide" onClick={() => set({ tool: 'scale' })}><I.Ruler size={17} />Start measuring</button>}<h3>Or</h3>{L.walls.length ? <button className="wide" onClick={() => set({ stage: 'check', tool: 'select' })}><I.ChevronLeft size={17} />Keep the size it has</button> : <><OtherPicture /><Draw /></>}</>
  if (stage === 'none') return <><h2>No walls found</h2><p className="note">The app could not see a floor plan in this picture. It works best with a clean, straight drawing, such as the one from HDB, and not a photo taken at an angle.</p><OtherPicture /><Draw /></>
  if (stage === 'check') return <><p className="stepno">Step 1 of 3</p><h2>Does this match your plan?</h2><p className="note">Found {many(L.walls.filter(w => !w.open).length, 'wall')}, {many(n(o => o.kind === 'window'), 'window')}, {many(n(o => o.kind !== 'window'), 'door')}{L.items.some(i => i.kind === 'toilet') ? ` and ${many(L.items.filter(i => i.kind === 'toilet').length, 'toilet')}` : ''}.</p>
    <ul className="key"><li><i className="k1" />Thick: structural, cannot be hacked</li><li><i className="k2" />Thin: can be hacked, with HDB approval</li></ul>
    <Original /><div className="tipbox"><I.MousePointerClick size={22} /><p><b>Something wrong?</b> Click that wall, door or window to fix it.</p></div>
    <button className="wide" aria-pressed={tool === 'wall'} onClick={() => set({ tool: tool === 'wall' ? 'select' : 'wall', sel: null })}><I.Plus size={17} />Add a missing wall</button><button className="link" onClick={() => set({ stage: 'scale', tool: 'scale', sel: null })}>The size is wrong</button>
    <button className="primary wide last" onClick={() => next(graph)}>Yes, it matches</button></>
  const F = graph.faces.filter(f => f.room).sort((a, b) => b.area - a.area)
  return <><p className="stepno">Step 1 of 3</p><h2>What is each room?</h2><p className="note">{L.underlay?.words?.length ? 'Read from the names on your plan. Check them, change any that are wrong, then press Next.' : 'These are guesses. Change any that are wrong, then press Next.'}</p>
    <Original />
    <div className="uses">{F.map(f => { const r = f.room!; return <label key={r.id} htmlFor={'use-' + r.id}><span><b>{r.name}</b><small>{(f.area / 1e4).toFixed(1)} m²</small></span><select id={'use-' + r.id} aria-label={`What ${r.name} is`} value={useOf(r)} onChange={e => edit(l => call(l, r.id, e.target.value))}>{USES.map(([k, , t]) => <option key={k} value={k}>{t}</option>)}</select></label> })}</div>
    <button className="link" onClick={() => set({ stage: 'check' })}><I.ChevronLeft size={16} />Back to the walls</button><button className="primary wide last" onClick={begun}>Next</button></>
}
