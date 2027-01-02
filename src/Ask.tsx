import { useEffect, useMemo, useRef, useState } from 'react'
import * as I from 'lucide-react'
import { engineRef, Look360, MiniPlan, Modal } from './App'
import living from './assets/tex/tour_living.webp?url'
import { assetUrl } from './files'
import { useAsk } from './Offer'
import offer from './offer.json'
import { packDoc } from './pieces'
import { useStore } from './store'
import examples from './examples.json'
import type { Route } from './tour'

const PICS = import.meta.glob('./assets/tours/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const close = () => useAsk.setState({ open: '' })
/** One finished tour. Its pictures are fetched only when it is looked at. */
function Example({ n }: { n: number }) {
  const at = useRef<HTMLDivElement>(null), x = examples[n] as { id: string; name: string; route?: Route }
  useEffect(() => { const route = x.route; if (!route) return; let off = () => {}, dead = false; import('./tour').then(m => { if (dead) return; off = m.showTour(at.current!, m.shown({ route, pics: Object.fromEntries(route.spots.map(s => [s.id, true])) } as never, x.name, id => assetUrl(PICS[`./assets/tours/${x.id}_${route.spots.findIndex(s => s.id === id) + 1}.webp`]))) }); return () => { dead = true; off() } }, [x])
  return x.route ? <div ref={at} className="look" /> : <Look360 url={assetUrl(living)} />
}
const Examples = () => { const [n, setN] = useState(0); return <><div className="chips" role="group" aria-label="Example">{examples.map((x, i) => <button key={x.id} aria-pressed={i === n} onClick={() => setN(i)}>{x.name}</button>)}</div><div className="shot"><Example key={n} n={n} /></div></> }
export function See() {
  const home = useStore(s => !!s.doc)
  return <Modal title="What a finished tour looks like" close={close} wide><Examples /><p className="note">Designed in Myflat101 on typical HDB floor plans. The walls, doors and windows are where the plan has them. Yours is made from your own design.</p>{home && <div className="row end"><button className="primary" onClick={() => useAsk.setState({ open: 'ask' })}>Get my tour</button></div>}</Modal>
}
/** What is on screen already, when that is the home in 3D. Nothing is loaded or walked through for it, so the form opens at once. */
async function onScreen(): Promise<Pic[]> {
  const e = engineRef.current, v = useStore.getState().view; if (v === 'plan' || !e?.doc) return []
  const i = new Image(); i.src = e.snapshot(); await i.decode(); return [{ name: v === 'walk' ? 'Inside your home' : 'Your home in 3D', url: small(i, i.width, i.height) }]
}
const small = (i: HTMLImageElement, w: number, h: number) => { const k = Math.min(1, 1100 / Math.max(w, h)), c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = w * k; c.height = h * k; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .82) }
/** The plan as a picture, for the email. */
async function planPic(svg: SVGSVGElement | null | undefined): Promise<Pic[]> {
  if (!svg) return []; try { const c = svg.cloneNode(true) as SVGSVGElement, { width: w, height: h } = svg.viewBox.baseVal, k = 1100 / Math.max(w, h); c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.setAttribute('width', '' + w * k); c.setAttribute('height', '' + h * k); const i = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent(c.outerHTML); await i.decode(); return [{ name: 'Plan', url: small(i, w * k, h * k) }] } catch { return [] }
}
type Pic = { name: string; url: string }
/** What gets sent: the home without the uploaded floor plan picture, which often has an address printed on it. */
const parcel = () => { const d = structuredClone(useStore.getState().doc!); for (const l of d.levels) delete l.underlay; const s = packDoc(d); return s.length < 3e6 ? s : JSON.stringify(d) }
export function Ask() {
  const [pics, setPics] = useState<Pic[]>([]), [see, setSee] = useState(false), [name, setName] = useState(''), [email, setEmail] = useState(''), [note, setNote] = useState(''), [trap, setTrap] = useState(''), [state, setState] = useState<'' | 'sending' | 'sent' | 'failed'>('')
  const plan = useRef<HTMLDivElement>(null), home = useMemo(() => { const d = { ...useStore.getState().doc! }; d.levels = d.levels.map(l => ({ ...l, underlay: undefined })); return d }, [])
  useEffect(() => { let off = false; const t = setTimeout(() => onScreen().then(p => { if (!off) setPics(p) }).catch(() => {}), 350); return () => { off = true; clearTimeout(t) } }, [])
  const send = async () => { setState('sending'); try { const all = [...await planPic(plan.current?.querySelector('svg')), ...pics], r = await fetch(offer.send, { method: 'POST', body: JSON.stringify({ name, email, note, trap, home: parcel(), title: useStore.getState().doc!.name, pics: all }), signal: AbortSignal.timeout(40000) }); setState(r.ok ? 'sent' : 'failed') } catch { setState('failed') } }
  if (state === 'sent') return <Modal title="Your request is sent" close={close}><p>Thank you, {name.trim()}. I will write to <b>{email.trim()}</b> about your tour. There is nothing to pay until then.</p><div className="row end"><button className="primary" onClick={close}>Back to my home</button></div></Modal>
  return <Modal title="Get a realistic 360° tour" close={close} wide><form className="ask" onSubmit={e => { e.preventDefault(); if (state !== 'sending') send() }}>
    <section><h3>Your home now</h3><div className="ask-pics"><figure ref={plan as never}><MiniPlan d={home} /><figcaption>Your plan</figcaption></figure>{pics.map(p => <figure key={p.name}><img src={p.url} alt={p.name} /><figcaption>{p.name}</figcaption></figure>)}</div>
      <p className="note"><b>{offer.price} for an HDB flat.</b> I turn your home into realistic pictures you can look around in. You start at the front door and go from room to room, through every room. {offer.changes} rounds of changes are included. One round is one list of changes.</p>
      {see ? <Examples /> : <button type="button" className="wide" onClick={() => setSee(true)}><I.Rotate3d size={17} />See finished examples</button>}</section>
    <section><h3>Where do I reach you?</h3>
      <label className="num"><span>Your name</span><input required maxLength={80} autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></label>
      <label className="num"><span>Your email</span><input required type="email" maxLength={200} autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label className="num"><span>Anything I should know? (optional)</span><textarea rows={3} maxLength={2000} placeholder="For example: evening light, or a darker floor" value={note} onChange={e => setNote(e.target.value)} /></label>
      <input className="trap" tabIndex={-1} autoComplete="off" aria-hidden="true" value={trap} onChange={e => setTrap(e.target.value)} />
      <p className="note"><b>Send shares these with me:</b> your home design, the pictures above, your name, email and message. I use them only to make your tour. The floor plan picture you uploaded is not sent.</p>
      {state === 'failed' && <p className="alert" role="alert">It could not be sent. Check your internet and press Send again. Nothing you typed is lost.</p>}
      <div className="row end"><button type="button" onClick={close}>Not now</button><button className="primary" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send my request'}</button></div></section></form></Modal>
}
