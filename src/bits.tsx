// Small parts of the screen that more than one page uses.
import { engineRef } from './App'
import type { Hole } from './faces'
import type { Item, Palette } from './model'

/** A heading with a row of choices under it. */
export const Choose = <K extends string | undefined>({ title, of, is, on, off }: { title: string; of: readonly (readonly [K, string])[]; is: (k: K) => boolean; on: (k: K) => void; off?: (k: K) => boolean }) => <><h3>{title}</h3><div className="chips">{of.map(([k, n]) => <button key={n} aria-pressed={is(k)} disabled={off?.(k)} onClick={() => on(k)}>{n}</button>)}</div></>
/** Which ends of a cabinet are rounded. */
export const CURVES = [[undefined, 'None'], ['left', 'Left'], ['right', 'Right'], ['both', 'Both']] as const
/** Which way the long side of a sofa goes. */
export const Turns = ({ it, up }: { it: Item; up: (f: (i: Item) => void) => void }) => <div className="row two"><button aria-pressed={it.side === 'left'} onClick={() => up(i => { i.side = 'left' })}>Turns left</button><button aria-pressed={it.side !== 'left'} onClick={() => up(i => { delete i.side })}>Turns right</button></div>
/** The five main colours of a theme. */
export const Dots = ({ p, tall }: { p: Palette; tall?: boolean }) => <span className={tall ? 'sw tall' : 'sw'}>{[p.wall, p.floor, p.wood, p.fabric, p.accent].map((c, i) => <i key={i} style={{ background: c }} />)}</span>
/** A door or window on the drawing of a wall `H` high. */
export const HoleMark = ({ h, H, bars }: { h: Hole; H: number; bars?: boolean }) => <g className="hole"><rect x={h.x0} y={H - h.y1} width={h.x1 - h.x0} height={h.y1 - h.y0} />{bars && h.kind === 'window' && <path d={`M${(h.x0 + h.x1) / 2} ${H - h.y1}V${H - h.y0}`} />}{h.kind === 'door' && <circle cx={h.x1 - 9} cy={H - 100} r={3} />}</g>
/** A small picture of one piece. Drawn twice, as the first time its materials may still be loading. */
export async function picture(it: Item, pal: Palette, w: number, h: number, off: () => boolean) {
  const [{ thumbnail, loadSky }, { texturesReady }] = await Promise.all([import('./engine'), import('./materials')]), sky = engineRef.current?.env ?? await loadSky(); if (off()) return
  thumbnail(it, pal, sky, w, h); await texturesReady(); return off() ? undefined : thumbnail(it, pal, sky, w, h)
}
