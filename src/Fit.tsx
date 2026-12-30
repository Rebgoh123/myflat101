import { useMemo, useRef, useState, type ReactNode } from 'react'
import * as I from 'lucide-react'
import { DEF, nameOf } from './catalog'
import { kindOf } from './catalogue'
import { home } from './flow'
import { footprint, judge, type Verdict } from './gaps'
import { dist, faceAt, overlap, uid, type Graph, type Item, type Level, type Pt } from './model'
import { Symbol } from './Plan'
import { useStore } from './store'
import { fromSheet, held, LEAST, MOST, placedOn, readSize, toSheet, wantsOf, type Want } from './wants'

const TYPES: [string, string][] = [['sofa3', 'Sofa'], ['sofaL', 'Corner sofa'], ['armchair', 'Armchair'], ['coffee', 'Coffee table'], ['coffeeR', 'Round coffee table'], ['side', 'Side table'], ['tvunit', 'TV console'], ['table', 'Dining table'], ['tableR', 'Round dining table'], ['chair', 'Dining chair'], ['sideboard', 'Sideboard'], ['bedQ', 'Bed'], ['night', 'Bedside table'], ['wardrobe', 'Wardrobe'], ['dresser', 'Chest of drawers'], ['shelf', 'Shelves'], ['desk', 'Desk'], ['task', 'Office chair'], ['fridge', 'Fridge'], ['washer', 'Washing machine'], ['rug', 'Rug'], ['made', 'Something else']]
const OTHER = 'made', typeOf = (k: string) => TYPES.find(t => t[0] === k)?.[1] ?? DEF[k]?.name ?? 'Something else'
/** What a piece is, from its name. "Sofa bed" is a sofa to look at, so it is asked first. */
const guess = (name: string, w?: number) => { const k = kindOf('', /sofa\s?bed/i.test(name) ? 'sofa' : name, w); return DEF[k] && !DEF[k].mount && DEF[k].lamp !== 1 ? k : '' }
/** A wanted piece as something that can stand in the home. */
export const wantItem = (q: Want): Partial<Item> & { kind: string; w: number; d: number; h: number } => ({ kind: DEF[q.kind] ? q.kind : OTHER, title: q.name, want: q.id, w: q.w, d: q.d, h: q.h, ...(q.kind === 'sofaL' ? { side: q.side ?? 'right' } : {}) })
/** Puts a piece from the list in the home, or moves it there if it already is. */
export function putWant(id: string, p?: Pt, rot?: number) {
  const s = useStore.getState(), q = wantsOf(s.doc).find(w => w.id === id); if (!q) return; const was = placedOn(s.doc!.levels[s.level].items, id)
  // On another floor: go and look at it there, or bring it here when this is where it was put.
  if (!was) { const n = s.doc!.levels.findIndex(l => placedOn(l.items, id)); if (n >= 0 && !p) { s.set({ level: n, sel: { type: 'item', id: placedOn(s.doc!.levels[n].items, id)!.id } }); return } if (n >= 0) { const it = placedOn(s.doc!.levels[n].items, id)!; s.edit((l, d) => { d.levels[n].items = d.levels[n].items.filter(i => i.id !== it.id); l.items.push({ ...it, x: p!.x, y: p!.y }) }); s.set({ sel: { type: 'item', id: it.id }, tool: 'select' }); return } }
  if (was) { s.edit(l => { const i = l.items.find(i => i.id === was.id)!; if (p) { i.x = p.x; i.y = p.y } if (rot !== undefined) i.rot = rot }); s.set({ sel: { type: 'item', id: was.id }, tool: 'select' }); return }
  const { kind, ...like } = wantItem(q); s.addItem(kind, p && { x: p.x, y: p.y }, { ...like, ...(rot !== undefined ? { rot } : {}) })
}

/** Pieces that do the same job, so one can take the other's place. */
const JOBS = [/^sofa/, /^(armchair|lounge)/, /^coffee/, /^side(R|A)?$/, /^tvunit/, /^table/, /^bed/, /^night/, /^(wardrobe|builtin)$/, /^dresser/, /^desk/, /^fridge/, /^washer/, /^rug/, /^sideboard/, /^shelf/]
/** What the home has now that this piece would replace: the one it stands on first, then the nearest. */
function current(L: Level, it: Item) {
  const job = JOBS.find(j => j.test(it.kind)); if (!job) return; const mine = footprint(it), on = (i: Item) => footprint(i).some(a => mine.some(b => overlap(a, b, -1.5)))
  return L.items.filter(i => i.id !== it.id && !i.want && !i.lock && job.test(i.kind)).sort((a, b) => +on(b) - +on(a) || dist(a, it) - dist(b, it))[0]
}
function replace(it: Item, old: Item) {
  const s = useStore.getState(), a = (old.rot * Math.PI) / 180, k = (it.d - old.d) / 2; s.edit(l => { const i = l.items.find(i => i.id === it.id)!; i.rot = old.rot; i.x = old.x - Math.sin(a) * k; i.y = old.y + Math.cos(a) * k; l.items = l.items.filter(i => i.id !== old.id) }); s.say(`${nameOf(old)} was taken out.`, true)
}

const WORD = { ok: 'Fits', tight: 'Tight', no: 'Does not fit' }
type Draft = { id?: string; name: string; kind: string; /** Chosen by hand, so the name no longer changes it. */ set: boolean; w: string; d: string; h: string; side: 'left' | 'right'; price: string; link: string }
const blank: Draft = { name: '', kind: '', set: false, w: '', d: '', h: '', side: 'right', price: '', link: '' }
const num = (t: string) => { const n = parseFloat(t.replace(',', '.')); return n >= LEAST && n <= MOST ? Math.round(n * 10) / 10 : 0 }

/** Furniture someone is thinking of buying: typed in by size, tried on their own plan, and kept as a list. */
export function Fit({ graph, head }: { graph: Graph; head: ReactNode }) {
  const s = useStore(), { doc, level, edit, set, sel } = s, L = doc!.levels[level], list = wantsOf(doc), [form, setForm] = useState<Draft | null>(list.length ? null : blank), [sheet, setSheet] = useState<'out' | 'in' | null>(null)
  const state = useMemo(() => new Map(list.map(q => { const it = placedOn(L.items, q.id); return [q.id, it ? { it, v: judge(L, graph, it), room: faceAt(graph, it)?.room?.name } : null] as const })), [L, graph, doc!.wants])
  const save = (f: Draft) => {
    const w = num(f.w), d = num(f.d), kind = f.kind || OTHER, q: Want = { id: f.id ?? uid(), name: f.name.trim() || typeOf(kind), kind, w, d, h: num(f.h) || DEF[kind].h, ...(kind === 'sofaL' ? { side: f.side } : {}), ...(f.price.trim() ? { price: f.price.trim().slice(0, 30) } : {}), ...(/^https?:\/\/\S+$/i.test(f.link.trim()) ? { link: f.link.trim() } : {}) }
    edit((_, doc) => { const l = doc.wants ??= [], n = l.findIndex(x => x.id === q.id); n < 0 ? l.push(q) : l[n] = q; for (const v of doc.levels) for (const i of v.items) if (i.want === q.id) { delete i.side; delete i.make; Object.assign(i, wantItem(q)) } }); setForm(null)
  }
  const old = (it: Item) => { const o = current(L, it); return o && <button className="wide" onClick={() => replace(it, o)}><I.ArrowLeftRight size={16} />Swap with the {nameOf(o).toLowerCase()}</button> }
  const drop = (q: Want) => { edit((_, d) => { d.wants = d.wants!.filter(w => w.id !== q.id); if (!d.wants.length) delete d.wants; for (const v of d.levels) v.items = v.items.filter(i => i.want !== q.id) }); set({ sel: null }); s.say(`${q.name} is off your list.`, true) }
  const far = (id: string) => doc!.levels.find(l => l !== L && placedOn(l.items, id))?.name
  if (form) return <Form key={form.id ?? 'new'} first={form} head={head} save={save} close={list.length ? () => setForm(null) : undefined} sheet={() => { setForm(null); setSheet('in') }} />
  if (sheet) return <Sheet way={sheet} back={() => { setSheet(null); if (!list.length) setForm(blank) }} rows={list.map(q => { const t = state.get(q.id); return { ...q, type: typeOf(q.kind), room: t?.room ?? far(q.id), fits: t ? [WORD[t.v.state], ...t.v.why].join('. ').replace(/\.\./g, '.') : far(q.id) ? '' : 'Not tried yet' } })} />
  return <>{head}<div className="wants">{list.map(q => { const t = state.get(q.id), on = !!t && sel?.type === 'item' && sel.id === t.it.id
    return <article key={q.id} className={'want' + (on ? ' on' : '')}><button className="want-top" draggable onDragStart={e => { held.id = q.id; e.dataTransfer.setData('want', q.id); e.dataTransfer.effectAllowed = 'copyMove' }} onDragEnd={() => { held.id = '' }} onClick={() => on ? set({ sel: null }) : t ? set({ sel: { type: 'item', id: t.it.id } }) : putWant(q.id)}><Top q={q} /><span><b>{q.name}</b><small>{q.w} wide, {q.d} deep, {q.h} high (cm){q.price && ' · ' + q.price}</small><em className={t ? t.v.state : ''}>{t ? <>{t.v.state === 'ok' ? <I.Check size={14} /> : <I.TriangleAlert size={14} />}{WORD[t.v.state]}{t.room ? ` in ${t.room}` : ''}</> : far(q.id) ? <><I.Layers size={14} />On {far(q.id)}</> : <><I.Move size={14} />Drag onto your plan, or click</>}</em></span></button>
      {on && <><Answer v={t.v} /><div className="want-do">{old(t.it)}<button onClick={() => edit(l => { const i = l.items.find(i => i.id === t.it.id)!; i.rot = (i.rot + 90) % 360 })}><I.RotateCw size={16} />Turn</button><button onClick={() => setForm({ ...blank, id: q.id, name: q.name, kind: q.kind, set: true, w: '' + q.w, d: '' + q.d, h: '' + q.h, side: q.side ?? 'right', price: q.price ?? '', link: q.link ?? '' })}><I.Pencil size={16} />Change</button><button onClick={s.remove}><I.Undo2 size={16} />Off the plan</button><button className="danger" onClick={() => drop(q)}><I.Trash2 size={16} />Delete</button></div>{q.link && <a href={q.link} target="_blank" rel="noreferrer noopener">See it in the shop<I.ExternalLink size={13} /></a>}</>}</article> })}</div>
    <button className="primary wide" onClick={() => setForm(blank)}><I.Plus size={17} />Add another piece</button>
    <h3>Keep your list</h3><p className="note">It is saved with this home. You can also keep it in a Google Sheet or Excel.</p><button className="wide" onClick={() => setSheet('out')}><I.Table size={16} />Copy my list to Google Sheets</button><button className="wide" onClick={() => setSheet('in')}><I.ClipboardPaste size={16} />Add many from Google Sheets</button>
    <p className="note">Sizes come from what you typed and your floor plan. Measure the room yourself before you buy.</p><button className="primary wide last" onClick={home}>Done</button></>
}
const Top = ({ q }: { q: Pick<Want, 'kind' | 'w' | 'd'> & { side?: 'left' | 'right' } }) => { const n = Math.max(q.w, q.d) * 1.1; return <svg className="want-pic" viewBox={`${-n / 2} ${-n / 2} ${n} ${n}`} aria-hidden strokeWidth={n / 42}><Symbol it={{ ...q, h: 80 }} /></svg> }
function Answer({ v }: { v: Verdict }) {
  return <div className={'want-say ' + v.state} role="status">{v.why.map(t => <p key={t}>{t}</p>)}{v.state === 'ok' && <p>There is room for it here.</p>}{v.tips.map(t => <p key={t}>{t}</p>)}</div>
}
function Form({ first, head, save, close, sheet }: { first: Draft; head: ReactNode; save: (f: Draft) => void; close?: () => void; sheet: () => void }) {
  const [f, setF] = useState(first), [asked, setAsked] = useState(false), kind = f.kind || OTHER, up = (p: Partial<Draft>) => setF(o => ({ ...o, ...p }))
  /** A whole size pasted or typed anywhere, such as "234 x 99 x 87", fills in every box. */
  const read = (t: string, name: boolean) => { const q = readSize(t); if (!q) return false; const n = name ? q.rest : f.name; up({ w: '' + q.w, d: '' + q.d, ...(q.h ? { h: '' + q.h } : {}), ...(name ? { name: n } : {}), ...(!f.set ? { kind: guess(n, q.w) } : {}) }); return true }
  const bad = { w: !num(f.w), d: !num(f.d), h: !!f.h.trim() && !num(f.h) }, box = (k: 'w' | 'd' | 'h', label: string, hint: string) => <label className="num" htmlFor={'fit-' + k}><span>{label}</span><div><input id={'fit-' + k} inputMode="decimal" value={f[k]} aria-invalid={asked && bad[k] || undefined} onChange={e => up({ [k]: e.target.value })} onPaste={e => { if (read(e.clipboardData.getData('text'), false)) e.preventDefault() }} onBlur={e => { read(e.target.value, false) }} /><i>cm</i></div><small>{hint}</small></label>
  const go = () => { setAsked(true); if (!bad.w && !bad.d && !bad.h) save(f) }
  return <form className="fitform" onSubmit={e => { e.preventDefault(); go() }}>{head}
    <label className="num" htmlFor="fit-name"><span>Name</span><input id="fit-name" autoFocus maxLength={90} value={f.name} placeholder="Grey sofa 234 x 99 x 87" onChange={e => up({ name: e.target.value, ...(!f.set ? { kind: guess(e.target.value, num(f.w)) } : {}) })} onBlur={e => { read(e.target.value, true) }} /></label>
    <div className="grid3">{box('w', 'Width', 'Left to right')}{box('d', 'Depth', 'Front to back')}{box('h', 'Height', 'If you know it')}</div>
    {asked && (bad.w || bad.d || bad.h) && <p className="cat-bad" role="alert">Type the width and depth in cm, from {LEAST} to {MOST}.</p>}
    <label className="num" htmlFor="fit-kind"><span>What is it?</span><select id="fit-kind" value={kind} onChange={e => up({ kind: e.target.value, set: true })}>{!TYPES.some(t => t[0] === kind) && <option value={kind}>{typeOf(kind)}</option>}{TYPES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
    {kind === 'sofaL' && <div className="num"><span>Long seat, as you face the sofa</span><div className="row two">{(['left', 'right'] as const).map(k => <button type="button" key={k} aria-pressed={f.side === k} onClick={() => up({ side: k })}>{k === 'left' ? 'On the left' : 'On the right'}</button>)}</div></div>}
    {!bad.w && !bad.d && <div className="fit-look"><Top q={{ kind, w: num(f.w), d: num(f.d), side: f.side }} /><p className="note">Seen from above, front at the bottom.</p></div>}
    <details open={!!(first.price || first.link) || undefined}><summary>Price and link</summary><label className="num" htmlFor="fit-price"><span>Price</span><input id="fit-price" maxLength={30} value={f.price} onChange={e => up({ price: e.target.value })} /></label><label className="num" htmlFor="fit-link"><span>Link to the shop</span><input id="fit-link" maxLength={500} value={f.link} placeholder="https://" onChange={e => up({ link: e.target.value })} /></label></details>
    <button className="primary wide">{f.id ? 'Save changes' : 'Add to my list'}</button>{close ? <button type="button" className="wide" onClick={close}>Cancel</button> : <button type="button" className="wide" onClick={sheet}><I.ClipboardPaste size={16} />Add many from Google Sheets</button>}</form>
}
function Sheet({ way, back, rows }: { way: 'in' | 'out'; back: () => void; rows: Parameters<typeof toSheet>[0] }) {
  const s = useStore(), [t, setT] = useState(''), [copied, setCopied] = useState<boolean | null>(null), area = useRef<HTMLTextAreaElement>(null), out = toSheet(rows), got = useMemo(() => t.trim() ? fromSheet(t) : null, [t]), mac = /Mac/.test(navigator.platform), key = mac ? '⌘ V' : 'Ctrl V'
  const copy = async () => { try { await navigator.clipboard.writeText(out); setCopied(true) } catch { setCopied(false); setTimeout(() => area.current?.select()) } }
  const add = () => { const n = got!.rows.length; s.edit((_, d) => { const l = d.wants ??= []; for (const { type, ...r } of got!.rows) { const was = l.find(w => w.name.toLowerCase() === r.name.toLowerCase()), k = TYPES.find(([, n]) => n.toLowerCase() === type.toLowerCase())?.[0] || was?.kind || guess(type, r.w) || guess(r.name, r.w) || OTHER, q: Want = { ...was, ...r, id: was?.id ?? uid(), kind: k, h: r.h || was?.h || DEF[k].h }; if (was) Object.assign(was, q); else if (l.length < 300) l.push(q); for (const v of d.levels) for (const i of v.items) if (i.want === q.id) Object.assign(i, wantItem(q)) } }); back(); s.say(`${n} ${n === 1 ? 'piece' : 'pieces'} on your list.`, true) }
  const Back = <button className="link back" onClick={back}><I.ChevronLeft size={18} />Back</button>
  if (way === 'out') return <>{Back}<h2>Copy my list to Google Sheets</h2><p className="note">Excel and Numbers work too.</p><button className="primary wide" onClick={copy}>{copied ? <I.Check size={17} /> : <I.Copy size={17} />}{copied ? 'Copied' : 'Copy my list'}</button>{copied === false && <><p className="note">Your browser did not allow copying. Copy this text instead.</p><textarea ref={area} readOnly rows={6} value={out} aria-label="Your list" /></>}<ol className="show"><li>Open a <a href="https://sheets.new" target="_blank" rel="noreferrer noopener">new Google Sheet</a>, or one you have.</li><li>Click the first box and press {key}.</li></ol><p className="note">Changed something in the sheet? Copy the rows there and use Add many from Google Sheets here. Pieces with the same name are updated.</p></>
  return <>{Back}<h2>Add many from Google Sheets</h2><p className="note">For when your shopping list is already in a sheet. It should look like this, in cm:</p><table className="eg"><thead><tr><th>Name</th><th>Width</th><th>Depth</th><th>Height</th></tr></thead><tbody><tr><td>Grey sofa</td><td>234</td><td>99</td><td>87</td></tr><tr><td>Oak table</td><td>160</td><td>80</td><td>75</td></tr></tbody></table><ol className="show"><li>In your sheet, select the rows, with the top row, and copy them.</li><li>Click the box below and press {key}.</li></ol><textarea autoFocus rows={7} value={t} onChange={e => setT(e.target.value)} aria-label="Rows from your sheet" placeholder="Paste here" />{got && <p className="note" role="status">{got.rows.length ? `Found ${got.rows.length}: ${got.rows.slice(0, 4).map(r => r.name).join(', ')}${got.rows.length > 4 ? '…' : ''}.` : 'No sizes found in this.'}{!!got.bad.length && ` Left out, no size: ${got.bad.slice(0, 3).join(', ')}${got.bad.length > 3 ? '…' : ''}.`}</p>}<button className="primary wide" disabled={!got?.rows.length} onClick={add}>Add to my list</button></>
}
