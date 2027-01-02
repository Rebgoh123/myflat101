import { useEffect, useRef, useState } from 'react'
import * as I from 'lucide-react'
import { assetUrl } from './files'
import { useAsk } from './Offer'
import room from './assets/shown/front.webp?url'
import still from './assets/tex/home_room.webp?url'
import hotel from './assets/tex/theme_hotel.webp?url'
import japandi from './assets/tex/theme_japandi.webp?url'
import mid from './assets/tex/theme_mid.webp?url'
import scandi from './assets/tex/theme_scandi.webp?url'
import minimal from './assets/tex/theme_minimal.webp?url'
import flat from './assets/tex/home_flat.webp?url'

/** Pictures for the first page, of a made-up flat. The drawing below is the plan of the one in the photograph. */
const THICK = 'M0 0V700M1000 0V700M430 0V360', THIN = 'M0 0H1000M690 0V360M430 360H577M663 360H717M803 360H1000M430 460H722M798 460H882M958 460H1000M430 460V520M430 620V700M680 460V700M840 460V700M0 700H52M148 700H1000'
const door = (x: number, y: number, w: number, up: 1 | -1) => `M${x} ${y}v${-w * up}A${w} ${w} 0 0 ${up > 0 ? 1 : 0} ${x + w} ${y}`
export const UploadPic = () => <span className="waypic" aria-hidden>
  <img src={assetUrl(flat)} alt="" />
  <svg viewBox="-90 -110 1160 890"><path d={THIN} strokeWidth="12" /><path d={THICK} strokeWidth="30" /><path d={door(577, 360, 86, 1) + door(717, 360, 86, 1) + door(722, 460, 76, -1) + door(882, 460, 76, -1) + door(52, 700, 96, 1)} strokeWidth="5" />
    <path d="M75 0H355M475 0H645M780 0H910M490 700H630" stroke="#fff" strokeWidth="6" /><path d="M0 -62H1000M0 -78V-46M430 -78V-46M690 -78V-46M1000 -78V-46" strokeWidth="5" />
    <g stroke="none" fontSize="42" textAnchor="middle">{([[215, 330, 'LIVING'], [560, 200, 'BED'], [845, 200, 'BED'], [555, 600, 'KITCHEN'], [760, 620, 'WC'], [920, 620, 'WC']] as const).map(([x, y, t], i) => <text key={i} x={x} y={y}>{t}</text>)}</g></svg>
</span>
/** Which way the picture faces at first: the sofa and the window. */
const LOOK = .8
/** A finished room to look around in by dragging. It stays still until somebody does. A still picture stands in until it is ready, and stays where the browser cannot draw it. */
export function Room() {
  const at = useRef<HTMLCanvasElement>(null), [on, setOn] = useState(false)
  useEffect(() => { let off = () => {}, dead = false; const c = at.current!, i = new Image(); i.src = assetUrl(room)
    Promise.all([import('./blender'), i.decode()]).then(([m]) => { if (dead) return; off = m.lookAround(c, i, m.FRAG, { x: LOOK, draw: () => {} }); c.onwheel = null /* the wheel scrolls the page here */; setOn(true) }).catch(e => console.warn('The sample room stays a still picture', e)); return () => { dead = true; off() } }, [])
  return <div className={'room360' + (on ? ' on' : '')}><img src={assetUrl(still)} alt="A finished living room with a tan leather sofa, a round table and a window onto trees" /><canvas ref={at} tabIndex={on ? 0 : -1} aria-label="Finished living room in 360 degrees. Drag or use the arrow keys to look around." />{on && <span aria-hidden>Drag to look around</span>}<div className="room-go"><button onClick={() => useAsk.setState({ open: 'see', home: 'wabi', back: false })}><I.Footprints size={17} />Walk through this home</button><button aria-label="Walk through a mid-century home" onClick={() => useAsk.setState({ open: 'see', home: 'mid', back: false })}>Mid-century</button></div></div>
}
export const ThemePics = () => <span className="waypic four" aria-hidden>{[minimal, japandi, mid, hotel].map(u => <img key={u} src={assetUrl(u)} alt="" loading="lazy" />)}</span>
/** Made in the app itself, so it promises no more than the free walk shows. */
export const WalkPic = () => <span className="waypic full" aria-hidden><img src={assetUrl(scandi)} alt="" loading="lazy" /></span>
