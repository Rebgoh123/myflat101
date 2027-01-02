import { lazy, Suspense, type ReactNode } from 'react'
import { create } from 'zustand'
import offer from './offer.json'
/** Shown only on the site itself, once there is somewhere to send a request to. Other people's copies ask nobody anything. */
export const OFFER = !!import.meta.env?.DEV || !!offer.send && location.hostname === offer.site
export const useAsk = create<{ open: '' | 'ask' | 'see'; about: '' | 'tour' | 'other'; /** Which finished home is being looked at. */ home: 'wabi' | 'mid'; /** The example was opened from the form, so closing it goes back there. */ back: boolean }>(() => ({ open: '', about: '', home: 'wabi', back: false }))
const Ask = lazy(() => import('./Ask').then(m => ({ default: m.Ask }))), See = lazy(() => import('./Ask').then(m => ({ default: m.See })))
/** The last line of the first page. The app comes first, so nothing is for sale here. */
export const Foot = ({ children }: { children?: ReactNode }) => <footer className="foot"><button className="link" onClick={() => useAsk.setState({ open: 'see', back: false })}>Look around a finished home in 360°</button>{OFFER && <button className="link" onClick={() => useAsk.setState({ open: 'ask', about: 'other' })}>Questions or ideas? Write to me</button>}{children}</footer>
export function Asking() { const { open } = useAsk(); return <Suspense>{open === 'see' ? <See /> : open === 'ask' ? <Ask /> : null}</Suspense> }
