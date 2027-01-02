import { useRef, useState } from 'react'
import { assetUrl } from './files'
import lookJapandi from './assets/shown/look_japandi.webp?url'
import lookMid from './assets/shown/look_mid.webp?url'
import lookMinimal from './assets/shown/look_minimal.webp?url'
import lookWabi from './assets/shown/look_wabi.webp?url'
import lookHotel from './assets/shown/look_hotel.webp?url'
import japandi from './assets/shown/look_japandi_s.webp?url'
import mid from './assets/shown/look_mid_s.webp?url'
import minimal from './assets/shown/look_minimal_s.webp?url'
import wabi from './assets/shown/look_wabi_s.webp?url'
import walk from './assets/shown/look_walk.webp?url'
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
/** One room in several themes. Each is a photo taken in the app itself, so it shows what anybody can make here for free. */
const LOOKS = [['Japandi', lookJapandi], ['Mid-century', lookMid], ['Minimalist', lookMinimal], ['Wabi-sabi', lookWabi], ['Hotel', lookHotel]] as const
export function Room() {
  const [n, setN] = useState(0), [name, src] = LOOKS[n], turn = useRef(0)
  // The picture changes once the next one is ready, so the room never blinks empty.
  const pick = (i: number) => { const t = ++turn.current, p = new Image(); p.src = assetUrl(LOOKS[i][1]); p.decode().catch(() => {}).then(() => { if (t === turn.current) setN(i) }) }
  return <div className="sameroom"><img src={assetUrl(src)} width={1440} height={960} alt={`A living and dining room in the ${name} theme, made in Myflat101`} fetchPriority="high" />
    <div><b>Same room, pick a theme</b><div role="group" aria-label="Theme">{LOOKS.map(([t], i) => <button key={t} aria-pressed={i === n} onClick={() => pick(i)}>{t}</button>)}</div></div></div>
}
export const ThemePics = () => <span className="waypic four" aria-hidden>{[japandi, mid, minimal, wabi].map(u => <img key={u} src={assetUrl(u)} alt="" loading="lazy" />)}</span>
/** Made in the app itself, so it promises no more than the free walk shows. */
export const WalkPic = () => <span className="waypic full" aria-hidden><img src={assetUrl(walk)} alt="" loading="lazy" /></span>
