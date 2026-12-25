import { assetUrl } from './files'
import flat from './assets/tex/home_flat.webp?url'

/** Pictures for the two ways to begin, of a made-up flat. The drawing below is the plan of the one in the photograph. */
const THICK = 'M0 0V700M1000 0V700M430 0V360', THIN = 'M0 0H1000M690 0V360M430 360H577M663 360H717M803 360H1000M430 460H722M798 460H882M958 460H1000M430 460V520M430 620V700M680 460V700M840 460V700M0 700H52M148 700H1000'
const door = (x: number, y: number, w: number, up: 1 | -1) => `M${x} ${y}v${-w * up}A${w} ${w} 0 0 ${up > 0 ? 1 : 0} ${x + w} ${y}`
export const UploadPic = () => <span className="waypic" aria-hidden>
  <img src={assetUrl(flat)} alt="" />
  <svg viewBox="-90 -110 1160 890"><path d={THIN} strokeWidth="12" /><path d={THICK} strokeWidth="30" /><path d={door(577, 360, 86, 1) + door(717, 360, 86, 1) + door(722, 460, 76, -1) + door(882, 460, 76, -1) + door(52, 700, 96, 1)} strokeWidth="5" />
    <path d="M75 0H355M475 0H645M780 0H910M490 700H630" stroke="#fff" strokeWidth="6" /><path d="M0 -62H1000M0 -78V-46M430 -78V-46M690 -78V-46M1000 -78V-46" strokeWidth="5" />
    <g stroke="none" fontSize="42" textAnchor="middle">{([[215, 330, 'LIVING'], [560, 200, 'BED'], [845, 200, 'BED'], [555, 600, 'KITCHEN'], [760, 620, 'WC'], [920, 620, 'WC']] as const).map(([x, y, t], i) => <text key={i} x={x} y={y}>{t}</text>)}</g></svg>
</span>
/** Two rooms done and a third being dragged out, with its size. */
export const DrawPic = () => <span className="waypic draw" aria-hidden><svg viewBox="0 0 980 600">
  <g strokeWidth="16"><path d="M150 110H500V440H150ZM500 110H730V290H500" /></g><path d="M225 110H425M560 110H670" stroke="#fff" strokeWidth="7" />
  <rect x="500" y="290" width="290" height="190" className="now" /><path d="M500 522H790M500 508V536M790 508V536" className="size" />
  <g stroke="none" fontSize="27" textAnchor="middle"><text x="325" y="285">Living</text><text x="615" y="210">Bedroom</text><text x="645" y="566" className="cm">290 cm</text></g>
  <g transform="translate(790 480)"><circle r="9" className="dot" /><path d="M10 -10 22 -52 150 -180 180 -150 52 -22ZM22 -52 52 -22M128 -158 158 -128" className="pen" /></g></svg></span>
