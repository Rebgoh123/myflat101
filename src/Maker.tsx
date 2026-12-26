import { useEffect, useState } from 'react'
import * as I from 'lucide-react'
import { Look360, Modal, engineRef } from './App'
import { assetUrl } from './files'
import living from './assets/tex/tour_living.webp?url'
import { useStore } from './store'
import { change, check, FINISHES, HOSTED, installed, kindOf, removePiece, setupFile, useMaker, type Piece } from './pieces'

const LINE = 'bash ~/Downloads/myflat101-3d-setup.sh'
/** Chrome and Edge ask first and then allow it. */
const chromium = /Chrome\//.test(navigator.userAgent)
const mac = /Mac/.test(navigator.platform) && navigator.maxTouchPoints < 2

/** A larger picture of a piece, drawn as it will look in a room. */
function Picture({ p }: { p: Piece }) {
  const pal = useStore(s => s.doc!.style), [src, setSrc] = useState('')
  useEffect(() => { let off = false; (async () => { const [{ thumbnail, loadSky }, { loadModel }, { texturesReady }] = await Promise.all([import('./engine'), import('./furniture'), import('./materials')]); await loadModel(kindOf(p)); const sky = engineRef.current?.env ?? await loadSky(), it = { id: 't', x: 0, y: 0, rot: 0, elev: 0, kind: kindOf(p), w: p.w, d: p.d, h: p.h }; thumbnail(it, pal, sky, 660, 380, .74); await texturesReady(); if (!off) setSrc(thumbnail(it, pal, sky, 660, 380, .74)) })().catch(console.error); return () => { off = true } }, [p.id, p.finish, p.finish2, p.turn, p.w, p.d, p.h, p.color, pal])
  return <div className="mk-pic">{src ? <img src={src} alt={p.name + ' in 3D'} /> : <I.LoaderCircle className="spin" size={26} />}</div>
}
/** Everything a person needs before they begin, so nobody finds out halfway. */
const Needs = () => <div className="needs"><h3>What you need</h3><ul>
  <li><I.Box size={18} /><div><b>Blender, a free program</b><small>The set-up below installs it for you. The download is about 0.4 GB.</small></div></li>
  <li className={mac ? '' : 'no'}><I.Laptop size={18} /><div><b>A Mac with an Apple chip</b><small>{mac ? 'M1 or newer. To check, open the Apple menu and choose About This Mac.' : 'M1 or newer. This computer is not a Mac, so it cannot make these.'}</small></div></li>
  <li><I.HardDrive size={18} /><div><b>3 GB of free space</b><small>Only for the set-up. Your home is not sent anywhere.</small></div></li>
  {HOSTED && <li className={chromium ? '' : 'no'}><I.Globe size={18} /><div><b>Chrome or Edge</b><small>{chromium ? 'You are using one now.' : 'This browser may not let a website connect to a program on your computer.'}</small></div></li>}
  <li><I.Clock size={18} /><div><b>Some time</b><small>Each picture can take several minutes.</small></div></li></ul></div>
/** Step by step: install Blender, switch the photo tool on, connect it, make a tour. */
export function Setup({ here }: { here?: boolean }) {
  const [copied, setCopied] = useState(false), [asking, setAsking] = useState(false), [failed, setFailed] = useState(false), known = installed(), link = useMaker(m => m.link), save = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(setupFile()); a.download = 'myflat101-3d-setup.sh'; a.click() }
  useEffect(() => { const t = setInterval(() => { check() }, 3000); return () => clearInterval(t) }, [])
  const connect = async () => { setFailed(false); setAsking(true); const ok = await check(true); setAsking(false); setFailed(!ok) }
  const intro = <><div className={here ? 'need2' : 'need1'}><figure className="mk-demo"><Look360 url={assetUrl(living)} /><figcaption><I.Move3d size={16} />Drag to look around. This is what Blender makes from a home designed here.</figcaption></figure><Needs /></div>
    {!here && <div className="mk-off" role="status"><I.Rotate3d size={22} /><div><b>Optional: everything else works without this</b><small>Realistic 360° tours, 4K pictures and cutaways are made by Blender, a free program, on your own computer. Your home is not sent anywhere.</small></div></div>}</>
  if (!mac) return <>{intro}<p className="note"><b>You need a Mac with an Apple chip (M1 or newer).</b> Open Myflat101 on a Mac like that to set it up. On this computer you can still take normal photos and walk inside.</p></>
  if (HOSTED && !chromium) return <>{intro}<p className="note"><b>Please open this page in Chrome or Edge.</b> This browser may not let a website connect to a program on your computer.</p></>
  return <>{intro}
    <details open={!known}><summary>1. Install Blender, once</summary><ol className="mk-steps">
      <li><div><b>Get the setup file</b><small>It lands in your Downloads folder.</small></div><button className="primary" onClick={save}><I.Download size={16} />Download</button></li>
      <li><div><b>Open Terminal</b><small>Press ⌘ and Space together, type Terminal, then press Return.</small></div></li>
      <li><div><b>Paste this line and press Return</b><code>{LINE}</code></div><button onClick={() => navigator.clipboard.writeText(LINE).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) }).catch(() => {})}>{copied ? <I.Check size={16} /> : <I.Copy size={16} />}{copied ? 'Copied' : 'Copy'}</button></li>
      <li><div><b>Type y and press Return, then wait</b><small>It downloads Blender, about 0.4 GB, and needs 3 GB of free space. If your Mac asks to install Apple’s developer tools, press Install, then paste the line again.</small></div></li></ol></details>
    <details open><summary>2. Switch on the photo tool</summary><p className="note">{known ? 'It is installed, but switched off now. To switch it on:' : 'It is already on after installing. Next time:'}</p><ol className="mk-steps">
      <li><div><b>Open the folder “Myflat101 3D”</b><small>In Finder, press ⇧⌘H to see your home folder. It is in there, unless you moved it.</small></div></li>
      <li><div><b>Double-click the file that begins with Start</b><small>A window opens. Keep it open while you make pictures.</small></div></li></ol></details>
    <details open><summary>3. Connect it to Myflat101</summary>{HOSTED ? <><ol className="mk-steps"><li><div><b>Press Connect</b><small>Your browser asks whether this site may reach apps on this device. Press Allow.</small></div><button className="primary" disabled={asking} onClick={connect}>{asking ? <I.LoaderCircle className="spin" size={16} /> : <I.Link size={16} />}{asking ? 'Looking' : 'Connect'}</button></li></ol>
      {failed && <p className="alert" role="alert">No answer yet. Check that the tool’s window is open. If you pressed Block, click the icon left of the web address and allow it. If you installed it some time ago, do step 1 again to update it.</p>}</> : link === 'ask' ? <><ol className="mk-steps"><li><div><b>Press Connect</b><small>Your Mac asks whether Myflat101 may use the photo tool. Press Allow.</small></div><button className="primary" disabled={asking} onClick={connect}>{asking ? <I.LoaderCircle className="spin" size={16} /> : <I.Link size={16} />}{asking ? 'Waiting for you' : 'Connect'}</button></li></ol>{failed && <p className="alert" role="alert">Not connected. Press Connect again, then Allow. If your Mac no longer asks, close the tool’s window and start it again.</p>}</> : <p className="note" role="status"><I.LoaderCircle className="spin" size={14} /> Looking for it. This screen changes by itself when it is found.</p>}</details>
    {!here && <details open><summary>4. Make your tour</summary><p className="note">Open your home, then choose <b>Take a photo</b>, <b>360° tour</b> and <b>Make tour</b>. Each stop can take several minutes. <b>Save to share</b> gives you one file that opens on any computer, without Blender.</p></details>}</>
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
  return <Modal title={made ? made.name : pro ? 'Realistic pictures' : 'Set up realistic 360° tours'} close={close}><div className="maker">{made ? <Made /> : link === 'checking' ? <div className="mk-pic"><I.LoaderCircle className="spin" size={26} /></div> : pro ? <><div className="mk-off" role="status"><I.CircleCheck size={22} /><div><b>Connected</b><small>Open your home, then choose Take a photo, 360° tour and Make tour.</small></div></div><button className="primary big wide" onClick={close}>Done</button></> : <Setup />}</div></Modal>
}
