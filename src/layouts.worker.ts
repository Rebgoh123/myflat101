// Works out layouts away from the page, so that the page never stops.
import { DEF } from './catalog'
import { layouts, wishes } from './layouts'
import type { Level } from './model'

onmessage = async ({ data }: MessageEvent<{ start: Level; room?: string; defs: typeof DEF }>) => { try { Object.assign(DEF, data.defs); for await (const one of data.room ? wishes(data.start, data.room) : layouts(data.start)) postMessage({ one }); postMessage({ end: true }) } catch (e) { postMessage({ bad: String(e) }) } }
