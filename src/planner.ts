import { DEF } from './catalog'
import { layouts, learn, type Layout } from './layouts'
import Planner from './layouts.worker?worker&inline'
import type { Level } from './model'

/** Hands over each result as soon as it is there. Where a browser does not allow work in the background, it happens here instead. */
async function* ask<T>(start: Level, here: () => AsyncGenerator<T>): AsyncGenerator<T> {
  const got: T[] = []; let w: Worker | undefined, end = false, bad = '', wake = () => {}, sent = 0
  try {
    try { w = new Planner(); w.onmessage = ({ data }: MessageEvent<{ one?: T; end?: boolean; done?: boolean; bad?: string; rooms?: Parameters<typeof learn>[0] }>) => { if (data.rooms) learn(data.rooms); if (data.one) got.push(data.one); if (data.end) end = true; if (data.done) w?.terminate(); if (data.bad) bad = data.bad; wake() }; w.onerror = e => { bad = e.message || 'no worker'; wake() }; const { underlay: _, ...rest } = start; w.postMessage(JSON.parse(JSON.stringify({ start: rest, /* Furniture somebody added is only known here. */ defs: Object.fromEntries(start.items.map(i => [i.kind, DEF[i.kind]])) }))) } catch (e) { bad = String(e) }
    while (!bad) { if (sent < got.length) yield got[sent++]; else if (end) return; else await new Promise<void>(r => { wake = r }) }
    console.warn('Working it out on the page instead', bad); let n = 0; for await (const one of here()) if (n++ >= sent) yield one
  } finally { /* The background goes on preparing rooms for a moment after the last idea, and then stops by itself. */ if (!end) w?.terminate() }
}
export const planLayouts = (start: Level) => ask<Layout>(start, () => layouts(start))
