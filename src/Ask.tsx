import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { engineRef, MiniPlan, Modal } from './App'
import { assetUrl } from './files'
import { OFFER, useAsk } from './Offer'
import * as I from 'lucide-react'
import offer from './offer.json'
import { packDoc } from './pieces'
import { useStore } from './store'
import { tap } from './tap'

const close = () => { draft = { name: '', email: '', note: '' }; useAsk.setState({ open: '', back: false }) }
/** What was typed so far, kept while someone goes off to walk through the example. */
let draft = { name: '', email: '', note: '' }
const SHOWN = import.meta.glob('./assets/shown/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const shot = (id: string) => assetUrl(SHOWN[`./assets/shown/${id}.webp`])
const ROOMS = [['living', 'Living and dining'], ['kitchen', 'Kitchen'], ['bedroom', 'Main bedroom'], ['toilet', 'Main toilet'], ['plan', '2D plan']] as const
/** The finished homes there are to look at. */
const HOMES = [['wabi', 'Wabi-sabi', 'A typical 4-room HDB flat in a modern wabi-sabi style.'], ['mid', 'Mid-century', 'A 4-room HDB flat in a modern mid-century style.']] as const
const Homes = () => { const now = useAsk(s => s.home); return <div className="homes" role="group" aria-label="Which finished home?">{HOMES.map(([k, n]) => <button key={k} type="button" aria-pressed={k === now} onClick={() => useAsk.setState({ home: k })}>{n}</button>)}</div> }
/** A finished home, shown first and large, so people know what they would be paying for. */
function Example({ walk }: { walk: () => void }) {
  const [n, setN] = useState(0), [id, name] = ROOMS[n], home = useAsk(s => s.home), of = (k: string) => shot((home === 'mid' ? 'mid_' : '') + k)
  return <section className="eg"><Homes /><div className="eg-big"><img src={of(id)} width={1080} height={720} alt={`${name} of a finished home`} /><button type="button" onClick={walk}><I.Rotate3d size={20} />Walk through this home</button></div>
    <div className="eg-strip" role="group" aria-label="Pictures of the finished home">{ROOMS.map(([k, t], i) => <button key={k} type="button" aria-pressed={i === n} onClick={() => setN(i)}><img src={of(k + '_s')} alt="" /><span>{t}</span></button>)}</div>
    <p><b>{offer.price}</b><span>for an HDB flat</span></p><ul><li><I.Check size={17} />A 360° tour of every room, in your own design</li><li><I.Check size={17} />A 2D floor plan with the furniture in</li><li><I.Check size={17} />{offer.changes} rounds of changes</li></ul></section>
}
/** One finished home to walk through. Its pictures are fetched only when it is looked at. */
export function See() {
  const at = useRef<HTMLDivElement>(null), home = useAsk(s => s.home), doc = useStore(s => !!s.doc)
  useEffect(() => { let off = () => {}, dead = false; import('./finished').then(m => { if (!dead) off = m.finished(at.current!, home) }); return () => { dead = true; off() } }, [home])
  const view = <><Homes /><div className="shot"><div ref={at} className="look" /></div><small className="note">{HOMES.find(h => h[0] === home)![2]} {tap('Click an arrow on the floor to step into the next room.')}</small></>, shut = () => useAsk.getState().back ? useAsk.setState({ open: 'ask', about: 'tour', back: false }) : close()
  return <Modal title={OFFER && doc ? 'Example of a finished 360° tour' : 'Walk through a finished home'} close={shut} wide>{OFFER && doc ? <div className="see-two"><section>{view}</section><Order /></div> : view}</Modal>
}
/** Right beside the tour, so nobody has to go looking for it. */
function Order() {
  const at = useRef<HTMLElement>(null), f = useForm('tour', undefined, true), home = useAsk(s => s.home)
  // Came for this, not to look round: go straight to it. On a phone it is under the tour.
  useEffect(() => { if (useAsk.getState().about === 'tour') { const t = setTimeout(() => { at.current?.scrollIntoView({ block: 'start' }); at.current?.querySelector('input')?.focus({ preventScroll: true }) }, 60); return () => clearTimeout(t) } }, [])
  return <section ref={at} className="order">{f.state === 'sent' ? <><h3>Your message is sent</h3><Thanks f={f} /></> : <><h3>Turn your design into a tour like this</h3>
    <div className="becomes">{f.mine}<I.ArrowRight size={22} aria-label="becomes" /><figure><img src={shot(home === 'mid' ? 'mid_living' : 'living')} alt="" /><figcaption>Your 360° tour</figcaption></figure></div>
    <p>I make it from the home you designed here: your layout, your colours and your furniture.</p><p><b>{offer.price}</b> for an HDB flat, with a 2D plan and {offer.changes} rounds of changes. Optional, the app stays free.</p>{f.form}{f.larger}</>}</section>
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
const ABOUT = [['tour', 'A 360° tour of my home'], ['other', 'A question or idea']] as const
/** One short form for everything. The home goes along only for a tour, and only if the person leaves the box ticked. */
export function Ask() {
  const doc = useStore(s => s.doc), [about, setAbout] = useState<'tour' | 'other'>(() => useAsk.getState().about || (doc ? 'tour' : 'other')), tour = about === 'tour', f = useForm(about, <div className="about" role="group" aria-label="What is it about?">{ABOUT.map(([k, n]) => <button key={k} type="button" aria-pressed={about === k} onClick={() => setAbout(k)}>{n}</button>)}</div>)
  if (f.state === 'sent') return <Modal title="Your message is sent" close={close}><Thanks f={f} /><div className="row end"><button className="primary" onClick={close}>Done</button></div></Modal>
  return <Modal title={tour ? 'Get a 360° tour of your home' : 'Contact me'} close={close} wide={tour}><div className={tour ? 'ask-two' : ''}>{tour && <Example walk={() => { f.keep(); useAsk.setState({ open: 'see', back: true }) }} />}{f.form}</div>{f.larger}</Modal>
}
const Thanks = ({ f }: { f: ReturnType<typeof useForm> }) => <p>Thank you, {f.name.trim()}. I will write back to <b>{f.email.trim()}</b>.{f.tour && ' There is nothing to pay until we have agreed.'}</p>
function useForm(about: 'tour' | 'other', top?: ReactNode, /** The pictures of their design are shown somewhere else. */ apart = false) {
  const doc = useStore(s => s.doc), [share, setShare] = useState(true)
  const [pics, setPics] = useState<Pic[]>([]), [name, setName] = useState(draft.name), [email, setEmail] = useState(draft.email), [note, setNote] = useState(draft.note), [trap, setTrap] = useState(''), [big, setBig] = useState(''), [state, setState] = useState<'' | 'sending' | 'sent' | 'failed' | 'full'>('')
  const plan = useRef<HTMLDivElement>(null), home = useMemo(() => doc && { ...doc, levels: doc.levels.map(l => ({ ...l, underlay: undefined })) }, [doc]), tour = about === 'tour', along = tour && share && !!home
  useEffect(() => { if (!doc) return; let off = false; const t = setTimeout(() => onScreen().then(p => { if (!off) setPics(p) }).catch(() => {}), 350); return () => { off = true; clearTimeout(t) } }, [])
  const send = async () => { setState('sending'); try { const all = along ? [...await planPic(plan.current?.querySelector('svg')), ...pics] : [], r = await fetch(offer.send, { method: 'POST', body: JSON.stringify({ about, name, email, note, trap, home: along ? parcel() : '', title: along ? doc!.name : '', pics: all }), signal: AbortSignal.timeout(40000) }); setState(r.ok ? 'sent' : r.status === 429 ? 'full' : 'failed') } catch { setState('failed') } }
  const mine = home && <><figure ref={plan as never}><button type="button" className="openpic" aria-label="See your plan larger" onClick={() => setBig('Your plan')}><MiniPlan d={home} /><i><I.Maximize2 size={14} /></i></button><figcaption>Your plan</figcaption></figure>{pics.map(p => <figure key={p.name}><button type="button" className="openpic" aria-label={`See ${p.name.toLowerCase()} larger`} onClick={() => setBig(p.name)}><img src={p.url} alt="" /><i><I.Maximize2 size={14} /></i></button><figcaption>{apart && p.name === 'Your home in 3D' ? 'Your 3D home' : p.name}</figcaption></figure>)}</>
  // On top of the form, which stays as it is underneath.
  const pic = pics.find(p => p.name === big), larger = big && home && <Modal title="Your design" close={() => setBig('')} wide>{!!pics.length && <div className="homes" role="group" aria-label="Which picture?">{['Your plan', ...pics.map(p => p.name)].map(n => <button key={n} type="button" aria-pressed={n === big} onClick={() => setBig(n)}>{n}</button>)}</div>}<div className="bigpic">{pic ? <img src={pic.url} alt={pic.name} /> : <MiniPlan d={home} />}</div><div className="row end"><button type="button" onClick={() => setBig('')}><I.ArrowLeft size={17} />Back to the form</button></div></Modal>
  const form = <form className="ask" onSubmit={e => { e.preventDefault(); if (state !== 'sending') send() }}>
    {top}
    <div className="two"><label className="num"><span>Your name</span><input required maxLength={80} autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></label>
      <label className="num"><span>Your email</span><input required type="email" maxLength={200} autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label></div>
    <label className="num"><span>{tour ? 'Anything I should know? (optional)' : 'Your message'}</span><textarea rows={tour ? 2 : 4} required={!tour} maxLength={2000} placeholder={tour ? 'For example: evening light, or a darker floor' : ''} value={note} onChange={e => setNote(e.target.value)} /></label>
    <input className="trap" tabIndex={-1} autoComplete="off" aria-hidden="true" value={trap} onChange={e => setTrap(e.target.value)} />
    {tour && (home ? <><label className="tick"><input type="checkbox" checked={share} onChange={e => setShare(e.target.checked)} /><span>{apart ? 'Send this design with my message' : 'Send my home design too'}</span></label>{share && !apart && <div className="ask-pics">{mine}</div>}</> : <p className="note">No design yet? Write to me anyway. Or open your home first, and its design can be sent along.</p>)}
    {state === 'failed' && <p className="alert" role="alert">It could not be sent. Check your internet and press Send again. Nothing you typed is lost.</p>}
    {state === 'full' && <p className="alert" role="alert">I have had too many messages today. Please send this again tomorrow.</p>}
    <div className="row end ask-end"><small>I only use this to reply to you.{along && ' The floor plan picture you uploaded is not sent.'}</small><button className="primary" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send'}</button></div></form>
  return { form, mine, larger, state, name, email, tour, keep: () => { draft = { name, email, note } } }
}
