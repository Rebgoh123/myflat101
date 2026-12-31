import { few } from './files'
import { useEffect, useRef, useState } from 'react'
import * as I from 'lucide-react'
import { Modal, engineRef } from './App'
import { build as buildOwn } from './Builder'
import { AddCatalogue } from './AddCatalogue'
import { DEF } from './catalog'
import { FOLDER, toFile } from './catalogue'
import { dropLook, dropSet, nameLook, own, READY, ROOMS, SAVED, shopLooks, SHOPS, sized, useLibrary, type Look } from './looks'
import { MINE } from './pieces'
import { added } from './flow'
import { useStore } from './store'

const pics = few<string>(400)
/** Ready-made furniture to pick from, with a proper picture of each. */
export function Library() {
  const { open, saved, shop, sets } = useLibrary(), of = useStore(s => s.doc?.looks), [adding, setAdding] = useState(false), [start, setStart] = useState('All'), close = () => { setAdding(false); setStart('All'); useLibrary.setState({ open: false }) }
  if (!open) return null
  if (adding) return <AddCatalogue back={() => setAdding(false)} done={n => { setStart(n); setAdding(false) }} />
  const shops = new Map([...sets.flatMap(s => s.looks), ...FOLDER, ...SHOPS, ...(of ? shopLooks(of) : shop)].map(l => [l.id, l])); return <Shelves key={start} start={start} saved={saved} shop={[...shops.values()]} close={close} grow={() => setAdding(true)} />
}
function Shelves({ saved, shop, close, start, grow }: { saved: Look[]; shop: Look[]; close: () => void; start: string; grow: () => void }) {
  const pal = useStore(s => s.doc!.style), mine = own(), rooms = ['All', ...(mine.length ? [MINE] : []), ...(saved.length ? [SAVED] : []), ...new Set(shop.map(l => l.shop!)), ...ROOMS], [room, setRoom] = useState(start), [q, setQ] = useState(''), [, tick] = useState(0), [ask, setAsk] = useState(''), [edit, setEdit] = useState(''), grid = useRef<HTMLDivElement>(null)
  const at = rooms.includes(room) ? room : 'All', all = [...mine, ...saved, ...shop, ...READY].filter(l => DEF[l.kind] && !DEF[l.kind].missing), list = all.filter(l => q ? (l.name + ' ' + (l.shop ?? '') + ' ' + l.room + ' ' + DEF[l.kind].name).toLowerCase().includes(q.trim().toLowerCase()) : at === 'All' || l.room === at || l.shop === at)
  const set = useLibrary(s => s.sets).find(s => s.name === at), [gone, setGone] = useState(false); useEffect(() => setGone(false), [at])
  const share = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([toFile(set!.name, set!.looks)], { type: 'application/json' })); a.download = `${set!.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'My'} catalogue.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) }
  const key = (l: Look) => pal.id + JSON.stringify(pal) + l.kind + JSON.stringify(l.like) + (DEF[l.kind].finish ?? '') + (DEF[l.kind].finish2 ?? '') + (DEF[l.kind].turn ?? '')
  // Pictures are drawn only for what is on screen, one at a time, and kept.
  useEffect(() => {
    let off = false, going = false; const want = new Set<string>(), io = new IntersectionObserver(es => { for (const e of es) { const k = (e.target as HTMLElement).dataset.look!; e.isIntersecting ? want.add(k) : want.delete(k) } run() }, { root: grid.current, rootMargin: '160px' }); grid.current!.querySelectorAll('[data-look]').forEach(b => io.observe(b))
    const run = async () => { if (going) return; going = true; try { for (;;) {
      const l = all.find(l => want.has(l.id) && !pics.has(key(l))); if (!l || off) break; const [{ thumbnail, loadSky }, { loadModel, SIM }, { texturesReady }] = await Promise.all([import('./engine'), import('./furniture'), import('./materials')]), md = DEF[l.kind].model ?? SIM[l.kind]; if (md) try { await loadModel(md); if (DEF[l.kind].model && SIM[l.kind]) await loadModel(SIM[l.kind]) } catch { pics.set(key(l), 'none'); tick(n => n + 1); continue }
      const sky = engineRef.current?.env ?? await loadSky(), it = { id: 't', x: 0, y: 0, rot: 0, elev: 0, kind: l.kind, ...l.like, ...sized(l) }; thumbnail(it, pal, sky, 330, 250); await texturesReady(); if (off) break; pics.set(key(l), thumbnail(it, pal, sky, 330, 250)); tick(n => n + 1); await new Promise(r => setTimeout(r, 16)) } } catch (e) { console.error(e) } finally { going = false } }
    return () => { off = true; io.disconnect() }
  }, [list.map(l => l.id).join(), pal])
  const add = (l: Look) => { const ok = useStore.getState().addItem(l.kind, undefined, l.like); close(); added(l.name, ok) }
  return <Modal title="Furniture library" close={close} wide><div className="lib-top"><div className="lib-line"><label className="search" htmlFor="find-look"><I.Search size={16} /><input id="find-look" placeholder="Search, for example boucle, walnut or lamp" value={q} onChange={e => setQ(e.target.value)} /></label><button onClick={() => { close(); buildOwn() }}><I.Hammer size={16} />Build your own</button><button onClick={grow}><I.Plus size={16} />Add from a shop or photo</button></div>{!q && [['Room', ['All', ...ROOMS]], ['Shop', rooms.filter(r => r !== 'All' && !(ROOMS as readonly string[]).includes(r))]].map(([t, l]) => !!l.length && <div className="chips labelled" key={t as string}><span>{t === 'Shop' ? 'Shop or mine' : t}</span>{(l as string[]).map(r => <button key={r} aria-pressed={r === at} onClick={() => { setRoom(r); grid.current?.scrollTo(0, 0) }}>{r}</button>)}</div>)}{set && !q && <div className="lib-ask">{gone ? <><span>Remove {set.name}? Pieces already in your home stay.</span><button className="danger" onClick={() => dropSet(set.id).then(() => setRoom('All')).catch(() => useStore.getState().say('That could not be removed. Try again.'))}>Remove</button><button onClick={() => setGone(false)}>Keep</button></> : <><button className="link" onClick={share}>Save as a file to share</button><button className="link" onClick={() => setGone(true)}>Remove this catalogue</button></>}</div>}</div>
    <div className="lib" ref={grid}>{list.map(l => { const z = sized(l), src = pics.get(key(l)); return <div key={l.id} className="lib-card" data-look={l.id}><button className="lib-add" onClick={() => add(l)} aria-label={`Add ${l.name}`}><span className="pic">{src === 'none' ? <I.ImageOff size={18} /> : src ? <img src={src} alt="" /> : <I.LoaderCircle className="spin" size={18} />}</span>{edit !== l.id && <b>{l.name}</b>}<small>{Math.round(z.w)} × {Math.round(z.d)} × {Math.round(z.h)} cm</small></button>{l.shop && <small className="lib-shop">{[l.shop, l.price].filter(Boolean).join(' · ')}{l.url && <a href={l.url} target="_blank" rel="noreferrer noopener">See it<I.ExternalLink size={12} /></a>}</small>}
      {edit === l.id && <input aria-label="Name" autoFocus maxLength={40} defaultValue={l.name} onBlur={e => { nameLook(l.id, e.target.value).catch(() => {}); setEdit('') }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />}
      {l.saved && (ask === l.id ? <div className="lib-ask"><button className="danger" onClick={() => { dropLook(l.id).catch(() => useStore.getState().say('That could not be removed. Try again.')); setAsk('') }}>Remove</button><button onClick={() => setAsk('')}>Keep</button></div> : <div className="lib-ask"><button className="link" onClick={() => setEdit(l.id)}>Rename</button><button className="link" onClick={() => setAsk(l.id)}>Remove</button></div>)}</div> })}{!list.length && <p className="note">Nothing matches “{q}”. Try “sofa”, “oak” or “rug”.</p>}</div>
    {shop.some(l => l.shop === at) && <small className="note">{!SHOPS.some(l => l.shop === at) ? 'Shapes are simplified. Check sizes and prices with the shop before you buy.' : 'True sizes, close colours, simplified shapes. Prices are from December 2026 and may change. Myflat101 is not affiliated with these shops.'}</small>}<small className="note">Click a piece to put it in your home. You can change its size and colours after.</small></Modal>
}
