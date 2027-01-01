import { create } from 'zustand'
import { analyse, faceAt, type Pt } from './model'
import { useStore } from './store'

/** Which question the left side is asking. */
export type At = 'home' | 'theme' | 'wall' | 'newwall' | 'carp' | 'shape' | 'place' | 'ceil' | 'ceil2' | 'paint' | 'floor' | 'walls' | 'onewall' | 'joinery' | 'doors' | 'furn' | 'furn2' | 'more' | 'done' | 'want' | 'want2' | 'fit'
export type Build = 'wardrobe' | 'tvwall' | 'cabinet' | 'boxup' | 'conceal'
export type Curve = 'left' | 'right' | 'both'
export type Gap = { a: Pt; b: Pt; t: number; /** Something stands at this end to build against. */ held: [boolean, boolean] }
type Flow = { at: At; hist: At[]; what?: Build; curve?: Curve; room: string | null; /** What was just finished, for the last screen. */ said: string; /** Where a wall was just hacked, for building in its place. */ gap?: Gap; /** The room shown alone only while a piece just built in it is being changed. */ close?: boolean; /** The list of things to change is open. Kept, so someone in the middle of customising finds it again. */ more: boolean; /** The choices are folded away, on a phone. */ folded?: boolean; /** On the way from a new plan to a furnished home. */ fresh?: boolean; /** Whether the layouts or the themes come first. */ page?: 'lay' | 'look'; /** Which stop of the guided tour is showing. */ tour?: number }
const opened = () => { try { return localStorage.getItem('pf-more') === '1' } catch { return false } }
export const useFlow = create<Flow>(() => ({ at: 'home', hist: [], room: null, said: '', more: opened() }))
/** Opens or closes the list of things to change. */
export const customise = (more: boolean) => { useFlow.setState({ more }); try { localStorage.setItem('pf-more', more ? '1' : '0') } catch { /* private window */ } }
/** Screens that wait for a click on the plan or in 3D. */
export const WAITS: Partial<Record<At, string>> = { wall: 'Click a green wall', place: 'Click where it goes', ceil: 'Click a room', furn: 'Click a room', want: 'Click a room', onewall: 'Click the wall to change' }
/** What the picture shows when a screen opens, so the thing being asked about is always in view. */
const VIEW: Partial<Record<At, 'plan' | '3d'>> = { wall: 'plan', newwall: 'plan', place: 'plan', ceil: 'plan', furn: 'plan', want: 'plan', fit: 'plan', onewall: '3d', floor: '3d', walls: '3d', joinery: '3d', doors: '3d', furn2: '3d', theme: '3d', want2: '3d' }
/** Set when a screen switched to the plan by itself, so leaving it can switch back. */
let lent = false
/** The time of day before the ceiling screen, so looking at hidden lights does not leave the home in the dark. */
let clock: number | null = null
const arrive = (at: At, p: Partial<Flow>) => {
  useFlow.setState({ close: false }); const s = useStore.getState(), v = VIEW[at] ?? (lent && s.view === 'plan' && (at === 'home' || at === 'furn2' || at === 'carp' || at === 'shape') ? '3d' : undefined), room = p.room === undefined ? useFlow.getState().room : p.room
  if (v === 'plan' && s.view !== 'plan') lent = true; else if (v === '3d') lent = false
  if (at === 'ceil2') clock ??= s.hour; else if (clock !== null) { s.set({ hour: clock }); clock = null }
  s.set({ sel: null, tool: at === 'newwall' ? 'wall' : 'select', preview: null, panel: 'do', stage: null, focus: at === 'furn2' ? room : at === 'newwall' || at === 'home' || at === 'done' ? null : WAITS[at] ? null : s.focus, ...(v && !(v === '3d' && s.view === 'split') && !(v === 'plan' && s.view === 'split') ? { view: v } : {}) })
}
export const go = (at: At, p: Partial<Flow> = {}) => { const f = useFlow.getState(); arrive(at, p); useFlow.setState({ hist: [...f.hist, f.at], ...p, at }) }
export const back = () => { const f = useFlow.getState(), at = f.hist[f.hist.length - 1] ?? 'home'; arrive(at, {}); useFlow.setState({ hist: f.hist.slice(0, -1), at }) }
export const home = () => { arrive('home', { room: null }); useFlow.setState({ at: 'home', hist: [], room: null, what: undefined, curve: undefined, gap: undefined, fresh: false, page: undefined }) }
export const finish = (said: string, gap?: Gap) => { arrive('done', {}); useFlow.setState({ at: 'done', hist: [], said, gap }) }
/** A new wall has reached another one, so it is finished: back to where they were, with the wall ready to change. */
export const walled = (id: string) => { if (useFlow.getState().at !== 'newwall') return; home(); const s = useStore.getState(); s.set({ sel: { type: 'wall', id } }); s.say('Wall added.', true) }
/** The plan is right. An empty home goes on to its layout and theme; one with furniture is ready. */
export const begun = () => { home(); const s = useStore.getState(); if (s.doc?.levels[s.level].underlay?.visible) s.edit(l => { l.underlay!.visible = false }, { live: true }); if (s.doc && s.doc.levels[s.level].items.every(i => i.lock)) { customise(false); go('theme', { room: null, fresh: true }) } }
/** Says where a new piece went, and shows its room alone in 3D so it is never hidden behind a wall. */
export const added = (name: string, clear: boolean) => {
  const s = useStore.getState(), it = s.sel?.type === 'item' && s.doc!.levels[s.level].items.find(i => i.id === (s.sel as { id: string }).id), room = it && faceAt(analyse(s.doc!.levels[s.level]), it)?.room
  if (room && s.view === '3d' && !s.focus) { useFlow.setState({ close: true }); s.set({ focus: room.id }) }
  s.say(clear ? `${name} added${room ? ` in ${room.name}` : ''}. Drag it to move it.` : `${name} added, but there is no clear space for it${room ? ` in ${room.name}` : ''}. Drag it, or take something away.`, true)
}
