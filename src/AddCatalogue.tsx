import { useRef, useState } from 'react'
import * as I from 'lucide-react'
import { Modal } from './App'
import { DEF } from './catalog'
import { check, instructions, KINDS, readAnswer, toLook, type Read, type Row } from './catalogue'
import { ROOMS, SAVED, saveSet, useLibrary } from './looks'
import { MINE } from './pieces'
import { useStore } from './store'

const TAKEN = ['All', MINE, SAVED, ...ROOMS].map(s => s.toLowerCase())
/** Turns what a person's own AI answered into a catalogue. Nothing is sent anywhere from here. */
export function AddCatalogue({ back, done }: { back: () => void; done: (name: string) => void }) {
  const sets = useLibrary(s => s.sets), [src, setSrc] = useState(''), [text, setText] = useState(''), [copied, setCopied] = useState(false), [manual, setManual] = useState(false), [bad, setBad] = useState(''), [got, setGot] = useState<Read | null>(null), [name, setName] = useState(''), [busy, setBusy] = useState(false), file = useRef<HTMLInputElement>(null), box = useRef<HTMLTextAreaElement>(null)
  const copy = async () => { try { await navigator.clipboard.writeText(instructions(src)); setCopied(true); setManual(false) } catch { setManual(true); setTimeout(() => { box.current?.focus(); box.current?.select() }, 50) } }
  const read = (t: string) => { try { const r = readAnswer(t); setGot(r); setName(r.name); setBad('') } catch (e) { setBad((e as Error).message) } }
  const put = (key: string, c: Partial<Row>) => setGot(g => g && { ...g, rows: g.rows.map(r => { if (r.key !== key) return r; const q = { ...r, ...c }; if (!('use' in c)) { q.notes = check(q); q.use = !q.notes.length || r.use && !!DEF[q.kind] } return q }) })
  const rows = got?.rows ?? [], use = rows.filter(r => r.use && DEF[r.kind]), odd = rows.filter(r => r.notes.length).length, clean = name.trim().replace(/\s+/g, ' '), final = TAKEN.includes(clean.toLowerCase()) ? clean + ' catalogue' : clean, old = sets.find(s => s.name.toLowerCase() === final.toLowerCase())
  const add = async () => {
    setBusy(true); const id = old?.id ?? Math.random().toString(36).slice(2, 10) + Date.now().toString(36), label = old?.name ?? final, fresh = use.map(r => toLook(r, id, label)), names = new Set(fresh.map(l => l.name.toLowerCase()))
    try { await saveSet({ id, name: label, made: Date.now(), looks: [...(old?.looks ?? []).filter(l => !names.has(l.name.toLowerCase())), ...fresh] }); useStore.getState().say(`${fresh.length} ${fresh.length === 1 ? 'piece' : 'pieces'} added to ${label}.`); done(label) } catch { setBad('This browser could not save the catalogue. Private windows and full disks can cause that.'); setBusy(false) }
  }
  if (got) return <Modal title="Check the pieces" close={back} wide>
    <div className="cat-head"><label>Catalogue name<input id="cat-name" maxLength={40} value={name} placeholder="For example, the shop's name" onChange={e => setName(e.target.value)} /></label><p className="note">{rows.length} {rows.length === 1 ? 'piece' : 'pieces'} found.{odd ? ` ${odd} need${odd === 1 ? 's' : ''} a look, marked below.` : ' All sizes look sensible.'}{got.cut ? ' The answer was cut short, so the last pieces may be missing. Ask your AI to continue, then add those too.' : ''}{got.skipped ? ` ${got.skipped} could not be read.` : ''}{old ? ` These join your ${old.name} catalogue.` : ''}</p></div>
    <div className="cat-rows">{rows.map(r => <div key={r.key} className={'cat-row' + (r.use ? '' : ' off')}>
      <input type="checkbox" aria-label={`Use ${r.name}`} checked={r.use} disabled={!DEF[r.kind]} onChange={e => put(r.key, { use: e.target.checked })} />
      <span className="cat-dots"><i style={{ background: r.color ?? 'transparent' }} />{r.color2 && <i style={{ background: r.color2 }} />}</span>
      <div className="cat-name"><b>{r.name}</b><small>{[r.material, r.kind === 'builtin' && r.built && [r.built.doors && `${r.built.doors} doors`, r.built.bay !== 'none' && `open shelves on the ${r.built.bay}`].filter(Boolean).join(', '), r.price].filter(Boolean).join(' · ')}{r.url && <a href={r.url} target="_blank" rel="noreferrer noopener">See it<I.ExternalLink size={12} /></a>}</small>{r.notes.map(n => <small key={n} className="cat-warn"><I.TriangleAlert size={13} />{n}</small>)}</div>
      <select aria-label={`What ${r.name} is`} value={r.kind} onChange={e => put(r.key, { kind: e.target.value })}>{!r.kind && <option value="">Choose…</option>}{r.make && <option value="made">Built from sections</option>}{ROOMS.map(c => <optgroup key={c} label={c}>{KINDS.filter(k => k.cat === c).map(k => <option key={k.kind} value={k.kind}>{k.name}</option>)}</optgroup>)}</select>
      {(['w', 'd', 'h'] as const).map((k, i) => <label key={k} className="cat-num"><small>{['Width', 'Depth', 'Height'][i]}</small><input type="number" min={0.5} max={1200} defaultValue={r[k]} aria-label={`${['Width', 'Depth', 'Height'][i]} of ${r.name} in cm`} onBlur={e => { const v = parseFloat(e.target.value); if (v >= .5 && v <= 1200) { if (v !== r[k]) put(r.key, { [k]: v }) } else e.target.value = String(r[k]) }} /></label>)}
    </div>)}</div>
    {bad && <p className="cat-bad" role="alert">{bad}</p>}
    <div className="cat-foot"><button onClick={() => { setGot(null); setBad('') }}>Back</button><small className="note">Sizes in cm. AI can misread a page, so check the shop before you buy.</small><button className="primary" disabled={!use.length || !clean || busy} onClick={add}>{!clean ? 'Name the catalogue first' : `Add ${use.length} ${use.length === 1 ? 'piece' : 'pieces'}`}</button></div></Modal>
  return <Modal title="Add furniture from a shop or photo" close={back} wide>
    <p className="note">Use your own AI, such as Claude or ChatGPT, to turn a shop page, PDF or photo into furniture you can place in your home.</p>
    <ol className="cat-steps">
      <li><div><b>Copy the instructions</b><small>Add the shop link if you have one. With a PDF or photos, leave this empty.</small><div className="cat-line"><input id="cat-src" placeholder="Paste a shop link (optional)" maxLength={2000} value={src} onChange={e => { setSrc(e.target.value); setCopied(false) }} /><button className="primary" onClick={copy}>{copied ? <I.Check size={16} /> : <I.Copy size={16} />}{copied ? 'Copied' : 'Copy instructions'}</button></div>{manual && <><small>Your browser blocked copying. Press ⌘C or Ctrl+C to copy the selected text.</small><textarea ref={box} readOnly rows={4} aria-label="Instructions" value={instructions(src)} /></>}</div></li>
      <li><div><b>Paste them into your AI</b><small>Attach the PDF or photos there if you have them, then copy its whole answer.</small></div></li>
      <li><div><b>Paste the answer here</b><textarea id="cat-text" rows={7} aria-label="Answer from your AI" placeholder="Paste the whole answer" value={text} onChange={e => { setText(e.target.value); setBad('') }} />{bad && <p className="cat-bad" role="alert">{bad}</p>}</div></li>
    </ol>
    <div className="cat-foot"><button onClick={() => file.current!.click()}><I.FolderOpen size={16} />Open a catalogue file</button><input ref={file} type="file" hidden accept=".json,.txt,application/json,text/plain" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; if (f.size > 3e6) return setBad('That file is too big to be a catalogue.'); read(await f.text()) }} /><small className="note">For one a friend sent you.</small><button className="primary" disabled={!text.trim()} onClick={() => read(text)}>Check the pieces</button></div></Modal>
}
