import { lazy, Suspense } from 'react'
import { create } from 'zustand'
import * as I from 'lucide-react'
import offer from './offer.json'
/** Shown only on the site itself, once there is somewhere to send a request to. Other people's copies ask nobody anything. */
export const OFFER = !!import.meta.env?.DEV || !!offer.send && location.hostname === offer.site
export const useAsk = create<{ open: '' | 'ask' | 'see'; about: '' | 'tour' | 'other'; /** Which finished home is being looked at. */ home: 'wabi' | 'mid'; /** The example was opened from the form, so closing it goes back there. */ back: boolean }>(() => ({ open: '', about: '', home: 'wabi', back: false }))
const Ask = lazy(() => import('./Ask').then(m => ({ default: m.Ask }))), See = lazy(() => import('./Ask').then(m => ({ default: m.See })))
/** A realistic 360° tour, made by a person and asked for with a short form. */
export function Offer() {
  if (!OFFER) return null
  return <div className="offer"><I.Rotate3d size={24} strokeWidth={1.6} /><div><b>Want a realistic 360° tour of your home?</b><small>I make it from your design. {offer.price} for an HDB flat, with {offer.changes} rounds of changes. Myflat101 itself stays free.</small></div>
    <div className="offer-do"><button onClick={() => useAsk.setState({ open: 'ask', about: 'tour' })}><I.Mail size={17} />Contact me</button></div></div>
}
export function Asking() { const { open } = useAsk(); return <Suspense>{open === 'see' ? <See /> : open === 'ask' ? <Ask /> : null}</Suspense> }
