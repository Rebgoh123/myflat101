import type { Item } from './model'
import { TOPS } from './tops'
import { Code } from './Own'

/** What the top of a counter or low cabinet is made of. */
export function TopPick({ it, up }: { it: Item; up: (f: (i: Item) => void) => void }) {
  const t = TOPS.find(t => t.id === it.slab), now = it.slabc ?? t?.tones[0][1]
  return <><h3>Top</h3><div className="woods">{it.kind === 'made' && <button aria-pressed={!t} onClick={() => up(i => { delete i.slab; delete i.slabc })}><i style={{ background: it.color ?? '#c39a6b' }} /><span>Same as cabinet</span></button>}{TOPS.map(q => <button key={q.id} aria-pressed={it.slab === q.id} onClick={() => up(i => { i.slab = q.id; i.slabc = q.tones[0][1] })}><i className={'slab ' + q.id} style={{ backgroundColor: q.tones[0][1] }} /><span>{q.name}</span></button>)}</div>
    {t && <><p className="note">{t.note}.</p><div className="sws">{t.tones.map(([n, c]) => <button key={c} aria-label={n} title={n} aria-pressed={now === c} style={{ background: c }} onClick={() => up(i => { i.slabc = c })} />)}</div><Code id="top-code" v={now} on={c => up(i => { i.slabc = c })} /></>}</>
}
