import { doorFor, missingDoor } from './entrance'
import { tap } from './tap'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as I from 'lucide-react'
import { analyse, dist, faceAt, overlap, uid, clamp, isWet, lowered, metres, roomFloor, type Ceiling, type Graph, type Item, type Level, type Room, type RoomType } from './model'
import { DEF, nameOf } from './catalog'
import { useMaker } from './pieces'
import { Around, showAround } from './Guided'
import { back, customise, go, home, useFlow, type Gap, type At, type Build, type Curve } from './flow'
import { arcs, STARTS, type Make } from './make'
import { placeShelter, build as buildOwn } from './Builder'
import { concealing, shelterDoor } from './conceal'
import { READY, SHOPS, useLibrary } from './looks'
import { Paints } from './WallDesign'
import { Code } from './Own'
import { everywhere, engineRef, Floors, Pieces, Step } from './App'
import { runAt, type Run } from './faces'
import { askRooms } from './Setup'
import { unnamed } from './rooms'
import { assetUrl } from './files'
import { before, chosen, mixed, THEMES } from './themes'
import { onWalls, samePlan, startOf, walkIn, type Layout, wishful, type Wish } from './layouts'
import { planLayouts, planWishes } from './planner'
import { Symbol } from './Plan'
import { Fit } from './Fit'
import { useStore } from './store'

const ICON: Record<string, string> = { wall: 'M4 27 15 16M13 8l11 11M16 5l11 11-4 4L12 9z', carp: 'M5 4h22v24H5zM16 4v24M12 15v4M20 15v4', ceil: 'M3 5h26M7 5v6h18V5M16 11v5M10 24l2-4M16 26v-5M22 24l-2-4', paint: 'M5 5h17v8H5zM22 9h5v8H15v4M13 21h4v7h-4z', furn: 'M7 15V9h18v6M3 15h5v5h16v-5h5v10H3zM7 25v3M25 25v3', photo: 'M4 9h6l2-3h8l2 3h6v17H4zM21 17a5 5 0 1 1-10 0a5 5 0 1 1 10 0' }
const HOME: [At | 'photo', string, string][] = [['wall', 'Change a wall', 'Hack one, add one, or put in a door or window'], ['carp', 'Build carpentry', 'Cabinets and box-ups, straight or curved'], ['ceil', 'Add a false ceiling', 'Flat, or with hidden lights'], ['paint', 'Floor and colours', 'Ready ones, or your own code and pattern'], ['furn', 'Add furniture', 'By room, from a shop, or by its size'], ['photo', 'Take a photo', 'See it like the real thing']]

const cabinet: Make = { cols: [{ w: 1, cells: [{ h: 1, is: 'door', n: 4 }] }], base: 'plinth', lift: 8, pull: 'none' }
/** What gets built for each choice, before it is fitted to its wall. */
export const plans = (what: Build, roof: number): Partial<Item> & { kind: string; w: number; d: number; h: number } => {
  if (what === 'boxup') return { kind: 'boxup', w: 200, d: 40, h: roof, front: 'panel', grain: true, color: '#b88f64' }
  if (what === 'cabinet') return { kind: 'made', w: 160, d: 40, h: 90, make: { ...cabinet, name: 'Cabinet' }, color: '#c39a6b', color2: '#2a2a2b' }
  const s = STARTS.find(s => s.id === what)!; return { kind: 'made', ...s.size, h: Math.min(s.size.h, roof), make: { ...structuredClone(s.make), name: s.name }, color: s.color, color2: s.color2, ...(s.color3 ? { color3: s.color3 } : {}) }
}
const NAMES: [Build, string][] = [['wardrobe', 'Wardrobe'], ['tvwall', 'TV wall'], ['cabinet', 'Cabinet'], ['boxup', 'Box-up'], ['conceal', 'Hide the shelter']]
const nameOfBuild = (b?: Build) => NAMES.find(n => n[0] === b)?.[1] ?? ''

/** Small pictures of the pieces themselves, drawn once. */
const shots = new Map<string, string>()
function Shot({ it }: { it: Partial<Item> & { kind: string; w: number; d: number; h: number } }) {
  const pal = useStore(s => s.doc!.style), key = JSON.stringify([it, pal.wood, pal.metal]), [src, setSrc] = useState(shots.get(key) ?? '')
  useEffect(() => { const have = shots.get(key); if (have) { setSrc(have); return } let off = false; const t = setTimeout(async () => { try { const [{ thumbnail, loadSky }, { texturesReady }] = await Promise.all([import('./engine'), import('./materials')]), sky = engineRef.current?.env ?? await loadSky(), full = { id: 't', x: 0, y: 0, rot: 0, elev: 0, ...it } as Item; if (off) return; thumbnail(full, pal, sky, 330, 220); await texturesReady(); if (off) return; const u = thumbnail(full, pal, sky, 330, 220); shots.set(key, u); setSrc(u) } catch (e) { console.error(e) } }, 60); return () => { off = true; clearTimeout(t) } }, [key])
  return <span className="pic">{src ? <img src={src} alt="" /> : <I.LoaderCircle className="spin" size={18} />}</span>
}
/** Ends seen from above. The grey bar is the wall. */
const Top = ({ c }: { c?: Curve }) => <svg className="pic" viewBox="0 0 160 84" aria-hidden><rect x="6" y="10" width="148" height="10" fill="#6a6864" /><path d={c === 'both' ? 'M22 21H138V24Q138 60 102 60H58Q22 60 22 24z' : c ? 'M22 21H138V24Q138 60 102 60H22z' : 'M22 21H138V60H22z'} fill="#c39a6b" stroke="#5d4430" strokeWidth="2" /></svg>
const room3 = <><rect x="6" y="8" width="148" height="7" fill="#6a6864" /><path d="M10 15V92H150V15" fill="none" stroke="#c9c6bf" strokeWidth="3" /></>
const SIDE: Record<string, ReactNode> = { none: null, flat: <rect x="12" y="26" width="136" height="6" fill="#161616" />, cove: <><path d="M12 30h38v-9h4v15H12z" fill="#161616" /><path d="M54 24l34-8v14z" fill="#f2b84b" opacity=".75" /><path d="M148 30h-38v-9h-4v15h42z" fill="#161616" /><path d="M106 24l-34-8v14z" fill="#f2b84b" opacity=".75" /></>, side: <><path d="M12 30h38v-9h4v15H12z" fill="#161616" /><path d="M54 24l34-8v14z" fill="#f2b84b" opacity=".75" /></>, box: <rect x="112" y="15" width="36" height="22" fill="#161616" /> }
const CEIL: [Ceiling['kind'] | 'none', string][] = [['none', 'Leave it bare'], ['flat', 'Flat'], ['cove', 'Lights all round'], ['side', 'Lights on one side'], ['box', 'Box for the aircon pipe']]
const DROP = { flat: 15, cove: 15, side: 15, box: 20 }

const order = (g: Graph) => g.faces.filter(f => f.room).sort((a, b) => +(b.room!.type === 'living') - +(a.room!.type === 'living') || b.area - a.area)
const Rooms = ({ g, pick }: { g: Graph; pick: (id: string) => void }) => <div className="roomlinks">{order(g).map(f => <button key={f.room!.id} className="wide" onClick={() => pick(f.room!.id)}>{f.room!.name}</button>)}</div>
/** Which rooms a floor or colour goes to. */
const Where = ({ g, all }: { g: Graph; all: string }) => { const room = useFlow(f => f.room); return <label className="num" htmlFor="st-where"><span>Where</span><select id="st-where" value={room ?? ''} onChange={e => useFlow.setState({ room: e.target.value || null })}><option value="">{all}</option>{order(g).map(f => <option key={f.room!.id} value={f.room!.id}>{f.room!.name}</option>)}</select></label> }

/** Puts the chosen carpentry on a wall and opens it for changes. */
export function placeOn(run: Run, x: number) {
  const s = useStore.getState(), f = useFlow.getState(); if (!f.what) return; const L = s.doc!.levels[s.level], p = plans(f.what, L.height), { kind, ...like } = p
  if (s.boxOn(run, x, { kind, ...like, ...(f.curve ? { curve: f.curve, ...(kind === 'boxup' ? { bend: 32 } : {}) } : {}) })) { useFlow.setState({ at: 'home', hist: [], close: true }); s.set({ focus: run.room, ...(s.view !== 'split' ? { view: '3d' as const } : {}) }); closer(run) }
}
/** Brings the 3D view in front of a wall once it is on screen. */
const closer = (run: Run) => { let n = 0; const t = setInterval(() => { const e = engineRef.current; if (e?.mode === 'orbit' && e.graph) { clearInterval(t); setTimeout(() => engineRef.current?.faceWall(run, true), 250) } else if (++n > 50) clearInterval(t) }, 100) }
type Stand = 'counter' | 'cabinet' | 'boxup'
const stand = (k: Stand, roof: number) => k === 'counter' ? { kind: 'counter', w: 220, d: 60, h: 90, color: '#7c4632', slab: 'sintered' as const, slabc: '#77736e', curve: 'right' as const, bend: 14 } : plans(k, roof)
/** Carpentry in the place of a wall: against one end of the gap, leaving a way past at the other. */
function fill(g: Gap, k: Stand) {
  const s = useStore.getState(), L = s.doc!.levels[s.level], p = stand(k, L.height), len = dist(g.a, g.b), swap = !g.held[0] && g.held[1], [a, b] = swap ? [g.b, g.a] : [g.a, g.b], r = { x: (b.x - a.x) / len, y: (b.y - a.y) / len }
  const w = Math.round(Math.min(p.w, len >= 170 ? len - 90 : len)), it: Item = { id: uid(), elev: 0, ...p, w, x: a.x + r.x * w / 2, y: a.y + r.y * w / 2, rot: Math.round(Math.atan2(r.y, r.x) * 1800 / Math.PI) / 10, ...(k === 'boxup' ? { loose: true } : {}) }
  const gone = L.items.filter(i => !i.lock && !DEF[i.kind].flat && DEF[i.kind].lamp !== 1 && i.elev < it.h && overlap(i, it, -2)), room = faceAt(analyse(L), it)
  s.edit(l => { l.items = l.items.filter(i => !gone.some(q => q.id === i.id)); l.items.push(it) }); s.set({ sel: { type: 'item', id: it.id }, tool: 'select', preview: null })
  s.say(gone.length ? `Built. Taken away to make room: ${[...new Set(gone.map(q => nameOf(q).toLowerCase()))].join(', ')}.` : 'Built where the wall was. Drag it to move it.', true)
  // Seen from the side with more room in front of it.
  const n = { x: -r.y, y: r.x }, c = room?.label ?? it, k2 = (c.x - it.x) * n.x + (c.y - it.y) * n.y < 0 ? -1 : 1
  useFlow.setState({ at: 'home', hist: [], gap: undefined, close: true }); s.set({ focus: room?.room?.id ?? null, ...(s.view !== 'split' ? { view: '3d' as const } : {}) }); closer({ a, b, r, n: { x: n.x * k2, y: n.y * k2 }, len, holes: [], room: room?.room?.id ?? '' })
}
/** Turns a click into an answer while a screen is waiting for one. Returns true when the click was used. */
export function useAnswers(L: Level, graph: Graph) {
  const at = useFlow(f => f.at), sel = useStore(s => s.sel)
  useEffect(() => { if (!sel) return; const s = useStore.getState(), drop = () => s.set({ sel: null })
    if (at === 'ceil' || at === 'furn' || at === 'want') { const it = sel.type === 'item' && L.items.find(i => i.id === sel.id), id = sel.type === 'room' ? sel.id : it ? faceAt(graph, it)?.room?.id : undefined; if (id) { if (at === 'want') { const r = L.rooms.find(r => r.id === id); if (r && wishful(r)) go('want2', { room: id }); else { drop(); s.say('Pick a bedroom, the kitchen or the living room.') } } else go(at === 'ceil' ? 'ceil2' : 'furn2', { room: id }) } else drop() }
    else if (at === 'floor' || at === 'walls') { const it = sel.type === 'item' && L.items.find(i => i.id === sel.id), id = sel.type === 'room' ? sel.id : it ? faceAt(graph, it)?.room?.id : undefined; if (id) useFlow.setState({ room: id }); drop() }
    else if (at === 'wall') { if (sel.type !== 'wall' && sel.type !== 'opening') drop() }
    else if (at === 'onewall') { const w = sel.type === 'wall' && L.walls.find(w => w.id === sel.id), run = w && !w.open && runAt(L, graph, w.id, sel.at ?? 0, sel.side); if (run) { if (!sel.design) { s.set({ sel: { ...sel, side: sel.side ?? 1, design: true } }); setTimeout(() => engineRef.current?.faceWall(run), 120) } } else drop() }
    else if (at === 'place') { const w = sel.type === 'wall' && L.walls.find(w => w.id === sel.id); if (w && !w.open) { const l = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1, t = sel.at ?? l / 2, run = runAt(L, graph, w.id, t, sel.side), p = { x: w.a.x + (w.b.x - w.a.x) * t / l, y: w.a.y + (w.b.y - w.a.y) * t / l }; drop(); if (run) placeOn(run, clamp((p.x - run.a.x) * run.r.x + (p.y - run.a.y) * run.r.y, 0, run.len)) } else drop() }
  }, [sel, at])
}

/** Furniture for every room whose use is known, or for one room. First the rooms need names, then a theme is picked. */
function suggest(g: Graph, room: string | null = null) { if (!room && g.faces.some(f => f.room && unnamed(f.room))) askRooms(g); else go('theme', { room, page: room ? 'look' : 'lay' }) }
const PICS = import.meta.glob('./assets/tex/theme_*.webp', { query: '?url', eager: true, import: 'default' }) as Record<string, string>
/** First a layout, for the whole home, then a look: furniture and colours, together or mixed. Everything shows at once, and trying another starts again from how the home was. */
function Themes({ graph, room, sub }: { graph: Graph; room: Room | null; sub: string }) {
  const s = useStore(), L = s.doc!.levels[s.level], [was] = useState(() => before(s.doc!)), [shell, setShell] = useState(() => !chosen(was, room?.id ?? null)), [built, setBuilt] = useState(true), [on, setOn] = useState<string | null>(null), [tone, setTone] = useState<string | null>(null), [page, setPage] = useState<'lay' | 'look'>(room ? 'look' : useFlow.getState().page ?? 'lay'), fresh = useFlow(f => f.fresh)
  const now = () => { const l = useStore.getState().doc!.levels[useStore.getState().level]; return { ...l } }, [from, setFrom] = useState(() => room ? now() : startOf(now())), [lays, setLays] = useState<Layout[] | null>(null), [ready, setReady] = useState(false), [lay, setLay] = useState<Layout | null>(null), put = useRef<unknown>(null)
  const has = !on && L.items.some(i => !i.lock && i.kind !== 'boxup' && i.kind !== 'made' && (!room || faceAt(graph, i)?.room?.id === room.id))
  useEffect(() => { if (room) return; let live = true; setLays(null); setReady(false); (async () => { await new Promise(r => setTimeout(r, 60)); try { for await (const l of planLayouts(from)) { if (!live) return; setLays(q => [...(q ?? []), l]) } } catch (e) { console.error(e) } if (live) setReady(true) })(); return () => { live = false } }, [from])
  // Undo takes the choice away, so none is marked any more. Walls somebody changed meanwhile are what the ideas start from next.
  useEffect(() => { if (s.future.length) { setOn(null); setTone(null); setLay(null); put.current = null } }, [s.future.length])
  const changed = useMemo(() => !room && !!L.first && !samePlan(L.first.own, from), [L.first, from])
  const theme = (id: string | null) => THEMES.find(t => t.id === id) ?? THEMES[0]
  const wear = (o: { id?: string; tone?: string | null; shell?: boolean; built?: boolean; lay?: Layout } = {}) => {
    const id = o.id ?? on ?? THEMES[0].id, c = o.tone === undefined ? tone : o.tone, t = mixed(theme(id), theme(c ?? id)), q = o.lay ?? lay, cur = now(), touched = put.current !== null && cur.walls !== put.current
    if (touched && !room) { setFrom(cur); setLay(null) }
    const use = touched && !o.lay ? null : q, rooms = use ? use.plan.rooms : cur.rooms, ids = room ? [room.id] : rooms.filter(r => r.type !== 'other' || walkIn(r)).map(r => r.id)
    s.furnish(ids, { t, was, shell: o.shell ?? shell, built: o.built ?? built, room: room?.id ?? null, ...(room ? {} : { lay: { plan: use?.plan ?? null, turned: !!use?.turned, base: from } }) }); setOn(id); if (o.tone !== undefined) setTone(o.tone); if (o.lay) setLay(o.lay); if (use) put.current = now().walls
    const z = useStore.getState(), no = room ? z.notes[room.id] ?? [] : []; z.say(`${o.lay ? o.lay.name + '.' : t.name + ' it is.'}${no.length ? ` No space for: ${no.join(', ')}.` : o.lay ? ' Try another, or press Next.' : ' Try another, or press Done.'}`, true)
  }
  // Somebody new sees a furnished home at once, without having to choose first.
  const shown = useRef(false); useEffect(() => { if (fresh && lays?.length && !shown.current && !on) { shown.current = true; if (L.items.every(i => i.lock)) wear({ lay: lays[0] }) } }, [lays])
  // Without a front door the home cannot be furnished sensibly around it, so the likeliest place is offered here.
  const lost = useMemo(() => room ? null : missingDoor(from), [from]), again = useRef<{ name: string; door: string } | null>(null)
  const addDoor = () => { const o = doorFor(lost!); again.current = { name: lay?.name ?? '', door: o.id }; useStore.getState().edit(l => { if (l.walls.some(w => w.id === o.wall)) l.openings.push(o) }); setFrom({ ...from, openings: [...from.openings, o] }); s.say('Front door added. Click it to move it or change it.', true) }
  useEffect(() => { const q = again.current; if (!q || !lays?.length || !lays[0].plan.openings.some(o => o.id === q.door)) return; const l = lays.find(l => l.name === q.name) ?? (ready ? lays[0] : null); if (l) { again.current = null; if (on) wear({ lay: l }) } }, [lays, ready])
  const empty = () => { useStore.getState().edit((l, d) => { l.items = l.items.filter(i => i.lock); l.walls = from.walls; l.openings = from.openings; l.rooms = from.rooms; d.style = was.style }); customise(true); home() }
  // Built pieces take up floor and hide doors, so they are chosen with the layout. Someone who only changes the theme finds the choice there.
  const carpentry = <label className="tick" htmlFor="th-built"><input id="th-built" type="checkbox" checked={built} onChange={e => { const add = e.target.checked; setBuilt(add); if (on) { wear({ built: add }); s.say(add ? 'Built-in carpentry added where it fits.' : 'Built-in carpentry taken out.', true) } }} /><span>Add built-in carpentry<small>TV wall, bomb shelter cover and shoe cabinet, where they fit. To remove just one, click it and press Delete.</small></span></label>
  const Back = (to: () => void) => <button className="link back" onClick={to}><I.ChevronLeft size={18} />Back</button>
  if (page === 'lay') return <>{fresh ? <p className="stepno">Step 2 of 3</p> : Back(back)}<h2>Pick a layout</h2><p className="note">Ideas for your own home. Click one to see it, furniture and all.</p>{lost && <div className="tipbox warn" role="status"><I.DoorOpen size={22} /><div><b>No front door found</b><small>We left space where it probably is.</small></div><button onClick={addDoor}>Add it</button></div>}{carpentry}
    {changed && !lay && <div className="tipbox under"><I.Undo2 size={22} /><div><b>You changed some walls</b><small>These ideas start from your walls as they are now.</small></div><button onClick={() => { put.current = null; setFrom(onWalls(now(), L.first!.own)) }}>Use my original walls</button></div>}
    {has && !lay && <p className="note">This replaces the furniture you have now. Things you built stay.</p>}
    <div className="lays">{lays?.map(l => <button key={l.id} aria-pressed={lay?.id === l.id} onClick={() => wear({ lay: l })}><LayoutPic l={l} height={from.height} /><b>{l.name}{lay?.id === l.id && <I.Check size={16} />}</b><small>{l.note}</small></button>)}{!ready && <div className="wait" role="status"><I.LoaderCircle className="spin" size={22} /><small>Working out ideas</small></div>}</div>
    {lays?.some(l => l.up.length || l.down.length) && <p className="laykey">{lays.some(l => l.up.length) && <span><i className="up" />New wall</span>}{lays.some(l => l.down.length) && <span><i className="down" />Wall taken down</span>}</p>}
    {lays?.some(l => l.down.length || l.up.length) && <p className="note">Taking down or putting up walls needs <a href="https://www.hdb.gov.sg/managing-my-home/renovation-and-maintenance/renovation/renovation-guidelines/building-works" target="_blank" rel="noreferrer">HDB approval</a>. Structural walls are never touched.</p>}
    {fresh && <button className="link" onClick={empty}>Start with empty rooms</button>}<button className="primary wide last" onClick={() => setPage('look')}>{lay ? 'Next' : 'Skip, keep my walls'}</button></>
  return <>{Back(() => room || useFlow.getState().page === 'look' ? back() : setPage('lay'))}{fresh && <p className="stepno">Step 3 of 3</p>}<h2>Pick a theme</h2><p className="note">{sub}</p>{has && <p className="note">This replaces the furniture {room ? 'in this room' : 'you have now'}. Things you built stay.</p>}
    <div className="themes">{THEMES.map(t => <button key={t.id} aria-pressed={!!on && on === t.id} onClick={() => wear({ id: t.id })}><img src={assetUrl(PICS[`./assets/tex/theme_${t.id}.webp`])} alt="" /><b>{t.name}{on === t.id && <I.Check size={16} />}</b><small>{t.note}</small></button>)}</div>
    <details className="mix"><summary>More choices</summary><h3>Colours from another theme</h3><div className="themes tones"><button className="same" aria-pressed={!tone} onClick={() => wear({ tone: null })}><b>Same as the furniture{!tone && <I.Check size={16} />}</b><small>{theme(on).name} colours</small></button>{THEMES.map(t => <button key={t.id} aria-pressed={tone === t.id} onClick={() => wear({ tone: t.id })}><span className="sw">{[t.pal.wall, t.pal.floor, t.pal.wood, t.pal.fabric, t.pal.accent].map((c, i) => <i key={i} style={{ background: c }} />)}</span><b>{t.name}{tone === t.id && <I.Check size={16} />}</b><small>{t.tones}</small></button>)}</div>
    <label className="tick" htmlFor="th-shell"><input id="th-shell" type="checkbox" checked={shell} onChange={e => { setShell(e.target.checked); if (on) wear({ shell: e.target.checked }) }} />Change walls and floors to match</label>
    </details>
    {(room ? room.type === 'living' || room.type === 'dining' : useFlow.getState().page === 'look') && carpentry}
    {on && <button className="primary wide last" onClick={home}>Done</button>}</>
}
/** A small plan of one idea: new walls in green, walls taken down as a dashed red line. */
function LayoutPic({ l, height, of }: { l: Layout; height: number; /** Only this part of the home. */ of?: { x: number; y: number }[] }) {
  const { walls, openings } = l.plan, X = of?.map(p => p.x) ?? walls.flatMap(w => [w.a.x, w.b.x]), Y = of?.map(p => p.y) ?? walls.flatMap(w => [w.a.y, w.b.y]), x = Math.min(...X) - 30, y = Math.min(...Y) - 30, on = (p: { x: number; y: number }[], c: string, k: number) => <line key={c + k} className={c} x1={p[0].x} y1={p[0].y} x2={p[1].x} y2={p[1].y} />
  return <svg className="laypic" viewBox={`${x} ${y} ${Math.max(...X) + 30 - x} ${Math.max(...Y) + 30 - y}`} aria-hidden="true">
    <g className="things">{l.items.filter(i => i.elev < height - 60 && DEF[i.kind].lamp === undefined && !['art', 'tv', 'mirror', 'upper', 'curtain', 'blind', 'tray', 'vase', 'pampas', 'bookstack', 'soap', 'board', 'db'].includes(i.kind)).sort((a, b) => +!!DEF[b.kind].flat - +!!DEF[a.kind].flat).map(i => <g key={i.id} transform={`translate(${i.x} ${i.y}) rotate(${i.rot})`}><Symbol it={i} /></g>)}</g>
    {walls.filter(w => !w.open).map(w => <line key={w.id} className="w" x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} strokeWidth={Math.max(w.t, 12)} />)}{l.up.map((p, k) => on(p, 'up', k))}{l.down.map((p, k) => on(p, 'down', k))}
    {openings.map(o => { const w = walls.find(w => w.id === o.wall); if (!w) return null; const n = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1, u = { x: (w.b.x - w.a.x) / n, y: (w.b.y - w.a.y) / n }, p = (t: number) => ({ x: w.a.x + u.x * t, y: w.a.y + u.y * t }), a = p(o.at - o.w / 2), b = p(o.at + o.w / 2); return <line key={o.id} className={'hole ' + o.kind} x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={Math.max(w.t, 12) + 2} /> })}
  </svg>
}
/** What one room should have. Everything shows at once, and trying another starts again from how the home was. */
function Wishes({ graph, room }: { graph: Graph; room: Room }) {
  const s = useStore(), now = () => { const { doc, level } = useStore.getState(); return doc!.levels[level] }, [from, setFrom] = useState(now), [list, setList] = useState<Wish[] | null>(null), [ready, setReady] = useState(false), [on, setOn] = useState<string | null>(null), put = useRef<unknown>(null), poly = useMemo(() => graph.faces.find(f => f.room?.id === room.id)?.poly, [from])
  useEffect(() => { let live = true; setList(null); setReady(false); (async () => { await new Promise(r => setTimeout(r, 60)); try { for await (const w of planWishes(from, room.id)) { if (!live) return; setList(q => [...(q ?? []), w]) } } catch (e) { console.error(e) } if (live) setReady(true) })(); return () => { live = false } }, [from])
  useEffect(() => { if (s.future.length) { setOn(null); put.current = null; setFrom(now()) } }, [s.future.length])
  // Something was changed by hand since the last choice, so the next one starts from there.
  useEffect(() => { if (put.current && now() !== put.current) { put.current = null; setOn(null); setFrom(now()) } }, [s.doc])
  const wear = (w: Wish) => { put.current = null; s.furnish(w.ids, undefined, { start: from, plan: w.plan, turned: w.turned }); put.current = now(); setOn(w.id); const z = useStore.getState(), no = z.notes[room.id] ?? []; z.say(`${w.name}.${no.length ? ` No space for: ${no.join(', ')}.` : ''} Try another, or press Done.`, true) }
  return <><button className="link back" onClick={back}><I.ChevronLeft size={18} />Back</button><h2>{room.name}</h2><p className="note">What do you want in this room? Click one to see it.</p>
    <div className="lays">{list?.map(w => <button key={w.id} aria-pressed={on === w.id} onClick={() => wear(w)}><LayoutPic l={w} height={from.height} of={poly} /><b>{w.name}{on === w.id && <I.Check size={16} />}</b><small>{w.note}</small></button>)}{!ready && <div className="wait" role="status"><I.LoaderCircle className="spin" size={22} /><small>Working out ideas</small></div>}</div>
    {ready && (list?.length ?? 0) < 2 && <p className="note">Nothing else fits in this room. You can still change its walls and furniture yourself.</p>}
    {list?.some(l => l.up.length || l.down.length) && <p className="note">Taking down or putting up walls needs <a href="https://www.hdb.gov.sg/managing-my-home/renovation-and-maintenance/renovation/renovation-guidelines/building-works" target="_blank" rel="noreferrer">HDB approval</a>. Structural walls are never touched.</p>}
    <button className="wide" onClick={() => go('theme', { room: room.id, page: 'look' })}><I.Palette size={17} />Give this room its own theme</button>
    <button className="primary wide last" onClick={home}>Done</button></>
}
const Do = ({ i, n, t, on }: { i: ReactNode; n: string; t: string; on: () => void }) => <button className="do" onClick={on}>{i}<span><b>{n}</b><small>{t}</small></span></button>
export function Steps({ graph, photo }: { graph: Graph; photo: (room: string | null, evening: boolean) => void }) {
  const f = useFlow(), s = useStore(), { doc, level, edit, set } = s, L = doc!.levels[level], room = L.rooms.find(r => r.id === f.room), face = graph.faces.find(q => q.room && q.room.id === f.room)
  const Head = useMemo(() => ({ t, sub }: { t: string; sub?: ReactNode }) => <>{f.at !== 'home' && f.at !== 'done' && <button className="link back" onClick={back}><I.ChevronLeft size={18} />Back</button>}<h2>{tap(t)}</h2>{sub && <p className="note">{typeof sub === 'string' ? tap(sub) : sub}</p>}</>, [f.at])
  const done = <button className="primary wide last" onClick={home}>Done</button>
  // A ceiling is only seen from below, so step inside and look up at it.
  useEffect(() => { if (f.at !== 'ceil2' || !f.room) return; set({ view: 'walk' }); const id = f.room; let n = 0; const t = setInterval(() => { const e = engineRef.current; if (e?.mode === 'walk' && e.graph) { clearInterval(t); setTimeout(() => engineRef.current?.lookUp(id), 120) } else if (++n > 60) clearInterval(t) }, 100); return () => clearInterval(t) }, [f.at, f.room])
  // Escape or Finish puts the wall tool away, which ends this screen too.
  useEffect(() => { if (f.at === 'newwall' && s.tool !== 'wall') home() }, [f.at, s.tool])
  // Undoing the hack brings the wall back, so there is nothing left to ask.
  useEffect(() => { if (f.at === 'done' && s.future.length) home() }, [s.future.length])
  switch (f.at) {
    case 'home': {
      if (f.more) return <><button className="link back" onClick={() => customise(false)}><I.ChevronLeft size={18} />Back</button><Head t="What do you want to do?" /><div className="dos">{HOME.map(([k, n, t]) => <button key={k} className="do" onClick={() => k === 'photo' ? photo(s.focus, false) : go(k, k === 'paint' ? { room: null } : {})}><svg viewBox="0 0 32 32" aria-hidden><path d={ICON[k]} /></svg><span><b>{n}</b><small>{t}</small></span></button>)}</div><p className="note">Or click anything in your home to change it.</p><button className="link more" onClick={() => go('more')}>More tools<I.ChevronRight size={16} /></button></>
      const bare = !L.items.some(i => !i.lock), named = !graph.faces.some(q => q.room && unnamed(q.room))
      const fits = <Do i={<I.Ruler />} n="Will it fit?" t="Try furniture you want to buy, by its size" on={() => go('fit')} />
      const own = <button className="wide" data-tour="custom" onClick={() => customise(true)}><I.SlidersHorizontal size={17} />Customise</button>, hint = <p className="note">Customise has walls, carpentry, ceilings, colours and furniture. You can also click anything in your home to change it.</p>
      if (bare) return <><Head t="Start with a layout" sub="Pick a layout and a theme, and see your home furnished. You can change every piece after." /><button className="primary wide" onClick={() => suggest(graph)}><I.WandSparkles size={17} />Suggest a layout</button><div className="dos">{fits}</div>{own}{hint}</>
      return <><Head t="Your home is ready" /><div className="dos"><Do i={<I.Footprints />} n="Walk inside" t="Look around room by room" on={() => set({ view: 'walk', sel: null })} /><Do i={<I.Camera />} n="Take a photo" t="See it like the real thing" on={() => photo(null, false)} />{fits}<Do i={<I.LayoutDashboard />} n="Change the layout" t="Other ideas for your walls and furniture" on={() => suggest(graph)} />{named && <Do i={<I.Palette />} n="Change the theme" t="Furniture, colours and floors together" on={() => go('theme', { room: null, page: 'look' })} />}{L.rooms.some(wishful) && <Do i={<I.BedDouble />} n="Choose for one room" t="Walk-in wardrobe, study corner, open kitchen" on={() => go('want', { room: null })} />}</div>{own}{hint}<Around /></> }
    case 'theme': return <Themes key={room?.id ?? 'home'} graph={graph} room={room ?? null} sub={room ? `See ${room.name} change as you click.` : 'See your home change as you click.'} />
    case 'want': return <><Head t="Which room?" sub="Click it on the plan, or pick it here." /><div className="roomlinks">{order(graph).filter(q => wishful(q.room!)).map(q => <button key={q.room!.id} className="wide" onClick={() => go('want2', { room: q.room!.id })}>{q.room!.name}</button>)}</div></>
    case 'want2': return room ? <Wishes key={room.id} graph={graph} room={room} /> : <><Head t="Which room?" /><Rooms g={graph} pick={id => useFlow.setState({ room: id })} /></>
    case 'more': return <><Head t="More tools" /><div className="roomlinks">{L.items.some(i => !i.lock) && <button className="wide" onClick={showAround}>Show me around</button>}<button className="wide" onClick={() => suggest(graph)}>Suggest furniture for every room</button>{L.items.some(i => !i.lock) && <button className="wide" onClick={() => { edit(l => { l.items = l.items.filter(i => i.lock) }); home(); s.say('Every room is empty now.', true) }}>Empty every room</button>}<button className="wide" onClick={() => set({ panel: 'style' })}>Ready-made looks</button><button className="wide" onClick={() => set({ panel: 'rooms' })}>Rooms and names</button><button className="wide" onClick={() => set({ panel: 'plan', view: 'plan' })}>Draw walls, or change the floor plan</button><button className="wide" onClick={() => buildOwn()}>Design a piece from scratch</button><button className="wide" onClick={() => useMaker.setState({ open: true })}>Set up realistic 360° tours</button></div></>
    case 'wall': return <><Head t="Click a wall" sub="Green walls can be hacked. The others are outside walls or hold up the building, so they stay." /><div className="tipbox"><I.MousePointerClick size={22} /><p>To change a door or window that is already there, click it.</p></div><button className="wide" onClick={() => go('newwall')}><I.Plus size={17} />Add a new wall</button></>
    case 'newwall': return <><Head t="Add a new wall" /><ol className="drawn"><li>Click where the wall starts.</li><li>Click where it ends.</li></ol><p className="note">It is always straight. If the two spots do not line up, it turns a square corner by itself.</p><p className="note">The length shows as you go. You can move it or change its size afterwards.</p>{done}</>
    case 'carp': return <><Head t="What are you building?" /><div className="picks">{NAMES.map(([k, n]) => <button key={k} onClick={() => { if (k !== 'conceal') { go('shape', { what: k, curve: undefined }); return } if (shelterDoor(L)) go('shape', { what: k, curve: undefined }); else s.say('No bomb shelter found. Click that room, open Name and type, and call it Bomb shelter.') }}><Shot it={k === 'conceal' ? { ...plans(k, L.height), make: { ...plans(k, L.height).make!, ajar: true } } : plans(k, L.height)} /><b>{n}</b></button>)}<button onClick={() => buildOwn()}><span className="pic"><I.Hammer size={30} /></span><b>Design it myself</b></button></div></>
    case 'shape': {
      const spot = f.what === 'conceal' ? shelterDoor(L) : null, hide = spot && concealing(spot, L.height), can = (c: Curve) => !hide || Math.max(...arcs({ ...hide, curve: c }, hide.make)) > 0
      const pick = (c?: Curve) => { if (!hide || !spot) { go('place', { curve: c }); return } const side = c === 'right' && !can('right') ? 'left' : c; placeShelter(spot, { ...plans('conceal', L.height), ...hide, ...(side ? { curve: side } : {}) } as never); useFlow.setState({ at: 'home', hist: [] }); if (s.view !== 'split') set({ view: '3d' }) }
      return <><Head t="Straight or curved?" sub={nameOfBuild(f.what)} /><div className="picks"><button onClick={() => pick()}><Top /><b>Straight</b></button>{(can('right') || can('left')) && <button onClick={() => pick('right')}><Top c="right" /><b>One curved end</b></button>}{can('both') && <button onClick={() => pick('both')}><Top c="both" /><b>Both ends curved</b></button>}</div><p className="note">Seen from above. The grey bar is your wall.</p></> }
    case 'place': return <><Head t="Click where it goes" sub={`${nameOfBuild(f.what)}${f.curve ? f.curve === 'both' ? ', both ends curved' : ', one curved end' : ''}`} /><div className="tipbox"><I.MousePointerClick size={22} /><p>Click a wall. It fits itself to the space, and you can change the size after.</p></div></>
    case 'ceil': return <><Head t="Which room?" /><Rooms g={graph} pick={id => go('ceil2', { room: id })} /></>
    case 'ceil2': {
      if (!room || !face) return <><Head t="Which room?" /><Rooms g={graph} pick={id => useFlow.setState({ room: id })} /></>
      const c = room.ceiling, z = lowered(graph, face, L.height), high = z ? L.height - z.drop : L.height, up = (g: (r: Room) => void) => edit(l => g(l.rooms.find(r => r.id === room.id)!))
      return <><Head t="Pick a ceiling" sub={room.name} /><div className="picks">{CEIL.map(([k, n]) => <button key={k} aria-pressed={(c?.kind ?? 'none') === k} onClick={() => up(r => { if (k === 'none') delete r.ceiling; else r.ceiling = { kind: k, drop: r.ceiling?.kind === k ? r.ceiling.drop : Math.min(DROP[k], Math.max(6, L.height - 240)) } })}><svg className="pic" viewBox="0 0 160 96" aria-hidden>{room3}{SIDE[k]}</svg><b>{n}</b></button>)}</div>
        {c && z && <><Step id="ce-drop" label="How far it comes down" by={5} v={c.drop} min={5} max={Math.max(10, L.height - 210)} on={n => up(r => { r.ceiling!.drop = n })} />{high < 240 && !['bath'].includes(room.type) ? <div className="tipbox warn"><I.TriangleAlert size={20} /><p>This leaves {metres(high)}. HDB asks for at least <b>2.40 m</b> under a false ceiling.</p></div> : <p className="note">Leaves {metres(high)} of height.</p>}{z.walls > 1 && <button className="wide" onClick={() => up(r => { r.ceiling!.side = ((r.ceiling!.side ?? 0) + 1) % z.walls })}><I.RotateCw size={16} />Move it to another wall</button>}{c.kind === 'cove' && z.full && <p className="note">This room is too narrow for lights all round, so it is shown flat.</p>}{(c.kind === 'cove' || c.kind === 'side') && <div className="row two"><button aria-pressed={s.hour < 18} onClick={() => set({ hour: 14 })}>Day</button><button aria-pressed={s.hour >= 18} onClick={() => set({ hour: 20 })}>Evening</button></div>}</>}{done}</> }
    case 'paint': return <><Head t="What do you want to change?" /><div className="roomlinks">{([['floor', 'Floor'], ['walls', 'Walls'], ['joinery', 'Carpentry'], ['doors', 'Doors']] as const).map(([k, n]) => <button key={k} className="wide" onClick={() => go(k)}>{n}</button>)}<button className="wide" onClick={() => set({ panel: 'style' })}>Everything, with a ready-made look</button></div></>
    case 'floor': { const fl = room ? roomFloor(doc!, room) : { kind: doc!.style.floorKind, color: doc!.style.floor }; return <><Head t="Pick a floor" /><Where g={graph} all="Every room, except wet ones" /><Floors kind={fl.kind} color={fl.color} on={(k, c) => edit((l, d) => { if (room) { const r = l.rooms.find(r => r.id === room.id)!; r.floorKind = k; r.floor = c } else everywhere(d, k, c) })} />{room && isWet(room.type) && room.type !== 'balcony' && /wood|herringbone/.test(fl.kind) && <p className="note"><b>Tip:</b> timber does not like wet rooms.</p>}{done}</> }
    case 'walls': { const v = room ? room.wall ?? (room.style ?? doc!.style).wall : doc!.style.wall; return <><Head t="Pick a wall colour" /><Where g={graph} all="Every room" /><Paints v={v} on={c => edit((l, d) => { if (room) l.rooms.find(r => r.id === room.id)!.wall = c; else { d.style = { ...d.style, wall: c }; for (const q of d.levels) for (const r of q.rooms) { delete r.wall; if (r.style) r.style = { ...r.style, wall: c } } } })} /><button className="wide" onClick={() => go('onewall')}><I.PaintRoller size={17} />Just one wall, or wood and stone</button>{done}</> }
    case 'onewall': return <><Head t="Click the wall to change" sub="Then pick paint, wood, stone or tiles for it." /></>
    case 'joinery': return <Joinery head={<Head t="Pick a carpentry colour" sub="For every cabinet, wardrobe and box-up. To change one only, click it." />} done={done} />
    case 'doors': return <><Head t="Pick a door colour" /><Sw list={['#efeeeb', '#ffffff', '#d2b48e', '#b88f64', '#7c4632', '#4a3a30', '#8f8a84', '#a9b8a2', '#2f4358', '#1f1f21', '#c7d2da', '#5f7a62']} v={doc!.style.door} on={c => edit((_, d) => { d.style = { ...d.style, door: c }; for (const q of d.levels) for (const r of q.rooms) if (r.style) r.style = { ...r.style, door: c } })} /><h3>Use your own</h3><Code id="dr-code" v={doc!.style.door} on={c => edit((_, d) => { d.style = { ...d.style, door: c }; for (const q of d.levels) for (const r of q.rooms) if (r.style) r.style = { ...r.style, door: c } })} />{done}</>
    case 'fit': return <Fit graph={graph} head={<Head t="Will it fit?" sub="Type the size from the shop, then drag the piece onto your plan." />} />
    case 'furn': return <><Head t="Which room?" /><Rooms g={graph} pick={id => go('furn2', { room: id })} /><button className="wide" onClick={() => go('fit')}><I.Ruler size={17} />Try a piece by its size</button></>
    case 'furn2': return room ? <><Head t={room.name} /><button className="primary wide" onClick={() => suggest(graph, room.id)}><I.WandSparkles size={17} />Furnish it for me</button><p className="note">Or add a piece.</p><Pieces list={FEW[room.type] ?? FEW.other} /><button className="wide" onClick={() => useLibrary.setState({ open: true })}><I.LibraryBig size={17} />Ready pieces and shops ({READY.length + SHOPS.length})</button><button className="wide" onClick={() => set({ panel: 'furniture' })}>See everything</button>{done}</> : <><Head t="Which room?" /><Rooms g={graph} pick={id => useFlow.setState({ room: id })} /></>
    case 'done': if (f.gap) { const g = f.gap; return <><Head t="What goes there now?" sub={`${f.said} You can undo it any time.`} /><div className="picks"><button onClick={home}><span className="pic"><I.MoveHorizontal size={30} /></span><b>Leave it open</b></button>{(['counter', 'cabinet', 'boxup'] as const).map(k => <button key={k} onClick={() => fill(g, k)}><Shot it={stand(k, L.height)} /><b>{k === 'counter' ? 'Counter' : k === 'cabinet' ? 'Cabinet' : 'Box-up'}</b></button>)}</div><p className="note">It stands where the wall was, with space left to walk past.</p>{done}</> }
      return <><Head t="Done" sub={`${f.said} You can undo it any time.`} /><button className="primary wide" onClick={home}>Do something else</button></>
  }
}
const FEW: Partial<Record<RoomType, string[]>> & { other: string[] } = { living: ['sofa3', 'sofaL', 'armchair', 'coffee', 'tvunit', 'rug'], dining: ['table', 'tableR', 'chair', 'sideboard', 'pendant', 'rug'], bedroom: ['bedQ', 'bedS', 'night', 'wardrobe', 'dresser', 'rug'], kitchen: ['base', 'upper', 'sink', 'hob', 'fridge', 'tall'], bath: ['vanity', 'shower', 'bath', 'mirror'], study: ['desk', 'task', 'shelf', 'floorlamp', 'rug'], utility: ['washer', 'tall', 'sink', 'upper'], balcony: ['plant', 'lounge', 'stool', 'tableR'], other: ['shelf', 'sideboard', 'plant', 'floorlamp', 'rug', 'chair'] }
const Sw = ({ list, v, on }: { list: string[]; v?: string; on: (c: string) => void }) => <div className="sws">{list.map(c => <button key={c} aria-label={'Colour ' + c} aria-pressed={v?.toLowerCase() === c} style={{ background: c }} onClick={() => on(c)} />)}</div>
const TIMBER = [['Pale oak', '#d2b48e'], ['Oak', '#b88f64'], ['Teak', '#96653c'], ['Red walnut', '#7c4632'], ['Walnut', '#6b4630'], ['Smoked', '#4a3a30']], SOLID = ['#efeeeb', '#f3f0e9', '#e4dccd', '#cfc6b8', '#8f8a84', '#a9b8a2', '#5f7a62', '#c7d2da', '#6f8798', '#2f4358', '#d3a08a', '#1f1f21']
function Joinery({ head, done }: { head: ReactNode; done: ReactNode }) {
  const { doc, level, edit, say } = useStore(), mine = (i: Item) => ['made', 'boxup', 'builtin', 'wardrobe'].includes(i.kind), one = doc!.levels[level].items.find(mine), now = one?.color ?? doc!.style.wood
  const all = (c: string, wood: boolean) => { edit((_, d) => { if (wood) d.style = { ...d.style, wood: c }; for (const l of d.levels) for (const i of l.items) if (mine(i)) { i.color = c; if (i.kind === 'boxup') { if (wood) i.grain = true; else delete i.grain } else if (wood) delete i.grain; else i.grain = false; if (i.make?.front) { i.color3 = c; i.make.front = wood ? 'wood' : 'paint' } } }); if (!one) say('Saved for the wood in your home. You have no carpentry yet.', true) }
  return <>{head}<h3>Wood</h3><div className="woods">{TIMBER.map(([n, c]) => <button key={c} aria-pressed={now === c} onClick={() => all(c, true)}><i style={{ background: c }} /><span>{n}</span></button>)}</div><h3>Painted</h3><Sw list={SOLID} v={now} on={c => all(c, false)} /><h3>Use your own</h3><Code id="jo-code" v={now} on={c => all(c, false)} />{done}</>
}
