import { useEffect, useState } from 'react'
import * as I from 'lucide-react'
import { Modal, engineRef } from './App'
import { useStore } from './store'
import { change, check, FINISHES, installed, kindOf, removePiece, setupFile, useMaker, type Piece } from './pieces'

const LINE = 'bash ~/Downloads/myflat101-3d-setup.sh'
const mac = /Mac/.test(navigator.platform) && navigator.maxTouchPoints < 2

/** A larger picture of a piece, drawn as it will look in a room. */
function Picture({ p }: { p: Piece }) {
  const pal = useStore(s => s.doc!.style), [src, setSrc] = useState('')
  useEffect(() => { let off = false; (async () => { const [{ thumbnail, loadSky }, { loadModel }, { texturesReady }] = await Promise.all([import('./engine'), import('./furniture'), import('./materials')]); await loadModel(kindOf(p)); const sky = engineRef.current?.env ?? await loadSky(), it = { id: 't', x: 0, y: 0, rot: 0, elev: 0, kind: kindOf(p), w: p.w, d: p.d, h: p.h }; thumbnail(it, pal, sky, 660, 380, .74); await texturesReady(); if (!off) setSrc(thumbnail(it, pal, sky, 660, 380, .74)) })().catch(console.error); return () => { off = true } }, [p.id, p.finish, p.finish2, p.turn, p.w, p.d, p.h, p.color, pal])
  return <div className="mk-pic">{src ? <img src={src} alt={p.name + ' in 3D'} /> : <I.LoaderCircle className="spin" size={26} />}</div>
}
export function Setup() {
  const [copied, setCopied] = useState(false), known = installed(), save = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(setupFile()); a.download = 'myflat101-3d-setup.sh'; a.click() }
  useEffect(() => { const t = setInterval(check, 3000); return () => clearInterval(t) }, [])
  const start = <><h3>{known ? 'Switch it on' : 'Already installed? Switch it on'}</h3><ol className="mk-steps">
    <li><div><b>Open the photo tool’s folder</b><small>In Finder, press ⇧⌘H to see your home folder. It is in there, unless you moved it.</small></div></li>
    <li><div><b>Double-click the file that begins with Start</b><small>Keep the window that opens. This one changes by itself in a few seconds.</small></div></li></ol></>
  const steps = <ol className="mk-steps">
    <li><div><b>Get the setup file</b><small>It lands in your Downloads folder.</small></div><button className="primary" onClick={save}><I.Download size={16} />Download</button></li>
    <li><div><b>Open Terminal</b><small>Press ⌘ and Space together, type Terminal, then press Return.</small></div></li>
    <li><div><b>Paste this line and press Return</b><code>{LINE}</code></div><button onClick={() => navigator.clipboard.writeText(LINE).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) }).catch(() => {})}>{copied ? <I.Check size={16} /> : <I.Copy size={16} />}{copied ? 'Copied' : 'Copy'}</button></li>
    <li><div><b>Type y and press Return, then wait</b><small>It downloads Blender, about 0.4 GB. This window changes by itself when it is ready.</small></div></li></ol>
  return <><div className="mk-off" role="status">{known ? <I.Power size={22} /> : <I.CircleSlash size={22} />}<div><b>{known ? 'Myflat101 3D is switched off' : 'Not set up on this computer yet'}</b><small>{known ? 'It is installed on this computer, and needs switching on each time you want to use it.' : '4K pictures, 360° tours and cutaways are made by Blender, a free program, on your own computer. The rest of Myflat101 works without it.'}</small></div></div>
    {!mac ? <p className="note">It works on a Mac with an Apple chip (M1 or newer). Open Myflat101 on a Mac like that to use it.</p> : known ? <>{start}<details><summary>Can’t find the folder? Install it</summary>{steps}</details></> : <>{start}<h3>First time? Set it up once</h3>{steps}</>}
    <small className="note">Needs a Mac with an Apple chip and 3 GB of free space. Your home stays on this computer.</small></>
}
function Made() {
  const { made, set, error } = useMaker(), p = made!, [sure, setSure] = useState(false), doc = useStore(s => s.doc), used = !!doc?.levels.some(l => l.items.some(i => i.kind === kindOf(p)))
  return <><Picture p={p} />{error && <p className="alert">{error}</p>}
    <label className="num" htmlFor="mk-name2"><span>Name</span><input id="mk-name2" maxLength={40} value={p.name} onChange={e => change(p, { name: e.target.value || 'My piece' })} /></label>
    <div className="num"><span>{p.color2 ? 'Main material' : 'What is it made of? Pick the closest match.'}</span><div className="chips">{FINISHES.map(([k, n]) => <button key={n} aria-pressed={p.finish === k} onClick={() => change(p, { finish: k })}>{n}</button>)}</div></div>
    {p.color2 && <div className="num"><span>Other part, such as the top or legs</span><div className="chips">{FINISHES.map(([k, n]) => <button key={n} aria-pressed={p.finish2 === k} onClick={() => change(p, { finish2: k })}>{n}</button>)}</div></div>}
    <button className="primary big wide" onClick={() => { useStore.getState().addItem(kindOf(p)); set({ open: false, made: undefined }) }}><I.Plus size={18} />Put it in my home</button>
    <div className="row"><button onClick={() => change(p, { turn: ((p.turn ?? 0) + 90) % 360 })}><I.RotateCw size={16} />Turn it round</button></div>
    {sure ? <div className="tipbox lock"><div><b>Delete “{p.name}”?</b><small>{used ? 'Rooms that use it will show a plain block instead. ' : ''}It cannot be undone.</small></div><button className="danger" onClick={() => removePiece(p.id).then(() => set({ made: undefined, open: false }))}>Delete</button></div> : <button className="link" onClick={() => setSure(true)}>Delete this piece</button>}</>
}
export function Maker() {
  const { open, link, pro, made } = useMaker(), close = () => useMaker.setState({ open: false, made: undefined, error: undefined }); useEffect(() => { if (open) check() }, [open]); if (!open) return null
  return <Modal title={made ? made.name : 'Set up better pictures'} close={close}><div className="maker">{made ? <Made /> : link === 'checking' ? <div className="mk-pic"><I.LoaderCircle className="spin" size={26} /></div> : pro ? <><div className="mk-off" role="status"><I.CircleCheck size={22} /><div><b>Ready</b><small>4K pictures, 360° tours and cutaways now work in Photo.</small></div></div><button className="primary big wide" onClick={close}>Done</button></> : <Setup />}</div></Modal>
}
