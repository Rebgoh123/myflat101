import { lazy, Suspense, type ReactNode } from 'react'
import * as I from 'lucide-react'
import { create } from 'zustand'
import mid from './assets/shown/mid_living.webp?url'
import wabi from './assets/shown/living.webp?url'
import { assetUrl } from './files'
import offer from './offer.json'
/** Shown only on the site itself, once there is somewhere to send a request to. Other people's copies ask nobody anything. */
export const OFFER = !!import.meta.env?.DEV || !!offer.send && location.hostname === offer.site
export const useAsk = create<{ open: '' | 'ask' | 'see'; about: '' | 'tour' | 'other'; /** Which finished home is being looked at. */ home: 'wabi' | 'mid'; /** The example was opened from the form, so closing it goes back there. */ back: boolean }>(() => ({ open: '', about: '', home: 'wabi', back: false }))
const Ask = lazy(() => import('./Ask').then(m => ({ default: m.Ask }))), See = lazy(() => import('./Ask').then(m => ({ default: m.See })))
/** Opens a finished home to walk through. Free, for anyone. */
export const stepInside = (home: 'wabi' | 'mid') => useAsk.setState({ open: 'see', home, back: false })
const Turn = () => <i className="deg"><I.Rotate3d size={18} />360°</i>
/** Right under the first buttons, so the tour is seen without scrolling. */
export const Peek = () => <button className="peek" onClick={() => stepInside('mid')}><span className="peekpic"><img src={assetUrl(mid)} alt="" /></span><span><b>Step inside a finished home</b><small>Free 360° tour</small></span><I.ArrowRight size={20} /></button>
/** Both finished homes, large. */
export const Inside = () => <section className="inside"><h2>Step inside a finished home</h2><p>Look all round each room, then tap an arrow on the floor to walk to the next.</p><div>{([['mid', mid, 'Mid-century'], ['wabi', wabi, 'Wabi-sabi']] as const).map(([k, src, n]) => <button key={k} onClick={() => stepInside(k)}><img src={assetUrl(src)} width={1080} height={720} loading="lazy" alt="" /><Turn /><span><b>{n} home</b>Step inside<I.ArrowRight size={18} /></span></button>)}</div></section>
/** In See it: the tour itself comes first. Having one made is a quiet line under it. */
export const TourCard = () => <div className="tourcard"><button onClick={() => stepInside('mid')}><img src={assetUrl(mid)} width={1080} height={720} alt="" /><Turn /><span><b>Step inside a finished home</b><I.ArrowRight size={18} /></span></button>{OFFER && <button className="link" onClick={() => useAsk.setState({ open: 'ask', about: 'tour' })}>Want one of your own home? Optional and paid</button>}</div>
/** The last line of the first page. The app comes first, so nothing is for sale here. */
export const Foot = ({ children }: { children?: ReactNode }) => <footer className="foot">{OFFER && <button className="link" onClick={() => useAsk.setState({ open: 'ask', about: 'other' })}>Questions or ideas? Write to me</button>}{children}</footer>
export function Asking() { const { open } = useAsk(); return <Suspense>{open === 'see' ? <See /> : open === 'ask' ? <Ask /> : null}</Suspense> }
