import { useRef, useState, useEffect } from 'react'
import * as I from 'lucide-react'
import { uid, type FloorKind, type Pattern, type Doc } from './model'
import { PAINTS } from './paints'
import { oneStep, useStore } from './store'
import { Step } from './App'

const hex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')
/** Understands #C8B79F, C8B79F, #CBA, "200, 183, 159" and a Nippon paint code. */
export function readColour(t: string): string | null {
  const s = t.trim().toLowerCase(), six = /^#?([0-9a-f]{6})$/.exec(s), three = /^#?([0-9a-f]{3})$/.exec(s), rgb = /^(?:rgb\()?\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*\)?$/.exec(s)
  if (six) return '#' + six[1]; if (rgb && rgb.slice(1).every(v => +v < 256)) return '#' + rgb.slice(1).map(v => hex(+v)).join('')
  const code = s.replace(/[\s-]/g, ''), p = /\d/.test(code) ? PAINTS.find(p => p[1].toLowerCase().replace(/[\s-]/g, '') === code) : undefined; if (p) return p[2]
  return three ? '#' + [...three[1]].map(c => c + c).join('') : null
}
/** The computer's own colour picker. Dragging in it shows the colour as you go, only as often as the home can keep up, and counts as one step for Undo. */
export function Dye({ id, label, v, on }: { id?: string; label: string; v: string; on: (c: string) => void }) {
  const [t, setT] = useState<string | null>(null), el = useRef<HTMLInputElement>(null), r = useRef({ on, next: null as string | null, busy: false, run: { past: null as Doc[] | null } }); r.current.on = on
  const go = () => { const q = r.current, c = q.next; if (c === null) { q.busy = false; return } q.next = null; q.busy = true; const t0 = performance.now(); oneStep(q.run, () => q.on(c)); requestAnimationFrame(() => setTimeout(() => setTimeout(go, Math.min(1500, Math.max(90, 2 * (performance.now() - t0)))))) }
  // The last colour always counts, also when the picker closes in between.
  useEffect(() => { const i = el.current!, q = r.current, end = () => { const c = q.next; q.next = null; if (c !== null) oneStep(q.run, () => q.on(c)); q.run = { past: null }; setT(null) }; i.addEventListener('change', end); return () => { i.removeEventListener('change', end); end() } }, [])
  return <input ref={el} id={id} type="color" aria-label={label} value={t ?? v} onChange={e => { setT(e.target.value); r.current.next = e.target.value; if (!r.current.busy) go() }} />
}
/** A name being typed. All of it is one step for Undo. */
export function Typed({ on, ...o }: { on: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'onBlur'>) { const run = useRef({ past: null as Doc[] | null }); return <input {...o} onChange={e => { const v = e.target.value; oneStep(run.current, () => on(v)) }} onBlur={() => { run.current = { past: null } }} /> }
/** A box to type or paste a colour code into. */
export function Code({ id, v, on }: { id: string; v?: string; on: (c: string) => void }) {
  const [t, setT] = useState(''), [bad, setBad] = useState(false), use = () => { const c = readColour(t); setBad(!c); if (c) { on(c); setT('') } }
  return <div className="code"><div><i style={{ background: v ?? '#fff' }} /><input id={id} aria-label="Colour code" placeholder="Colour code, like #C8B79F" value={t} onChange={e => { setT(e.target.value); setBad(false) }} onKeyDown={e => { if (e.key === 'Enter') use() }} /><button disabled={!t.trim()} onClick={use}>Use</button></div>{bad && <p className="bad" role="alert">That is not a colour code. It looks like #C8B79F.</p>}</div>
}
/** Shrinks a picture so the home file stays small, and finds its average colour for the plan. */
async function takePicture(f: File): Promise<{ src: string; w: number; h: number; color: string }> {
  const u = URL.createObjectURL(f); try { const im = new Image(); im.src = u; await im.decode(); if (!im.naturalWidth) throw new Error('empty'); const k = Math.min(1, 1024 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k)); const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height)
    const s = document.createElement('canvas'); s.width = s.height = 16; const y = s.getContext('2d')!; y.drawImage(c, 0, 0, 16, 16); const D = y.getImageData(0, 0, 16, 16).data, m = [0, 0, 0]; for (let i = 0; i < D.length; i += 4) for (let q = 0; q < 3; q++) m[q] += D[i + q] / 256
    return { src: c.toDataURL('image/jpeg', .88), w: c.width, h: c.height, color: '#' + m.map(hex).join('') } } finally { URL.revokeObjectURL(u) }
}
/** Your own floor: a typed colour, or a picture of the pattern with its real size. */
export function OwnFloor({ id, kind, color, on }: { id: string; kind: FloorKind; color: string; on: (k: FloorKind, c: string) => void }) {
  const file = useRef<HTMLInputElement>(null), pats = useStore(s => s.doc!.patterns) ?? [], now = pats.find(p => 'own_' + p.id === kind), { edit, say } = useStore.getState()
  const take = async (f?: File) => { if (!f) return; try { const q = await takePicture(f), p: Pattern = { id: uid(), name: f.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'My pattern', src: q.src, w: 60, h: 60 * q.h / q.w, color: q.color }; (await import('./materials')).ownFloors([p]); edit((_, d) => { (d.patterns ??= []).push(p) }, { live: true }); on(`own_${p.id}`, q.color) } catch { say('That picture could not be opened. Use a JPG or PNG.') } }
  return <div className="own2"><h3>Use your own</h3><Code id={id + '-code'} v={color} on={c => on(now ? 'tile' : kind, c)} />
    {!!pats.length && <div className="floorgrid">{pats.map(p => <button key={p.id} aria-pressed={'own_' + p.id === kind} onClick={() => { if ('own_' + p.id !== kind) on(`own_${p.id}`, p.color) }}><i style={{ backgroundImage: `url(${p.src})` }} /><span>{p.name}</span></button>)}</div>}
    <button className="wide" onClick={() => file.current!.click()}><I.ImageUp size={17} />Upload a floor pattern</button><input ref={file} id={id + '-pattern'} type="file" hidden accept="image/*" onChange={e => { take(e.target.files?.[0]); e.target.value = '' }} />
    {now && <><Step id={id + '-size'} label="How wide is this picture in real life?" by={10} v={now.w} min={5} max={600} on={n => edit((_, d) => { const p = d.patterns!.find(p => p.id === now.id)!; p.h *= n / p.w; p.w = n })} /><small className="note">One 60 cm tile in the picture means 60.</small></>}</div>
}
