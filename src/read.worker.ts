// Reads a floor plan away from the page, so that the page never stops.
import type { Ink } from './dims'
import { readPicture } from './read'
import { hold } from './trace'

onmessage = async ({ data }: MessageEvent<{ ink: Ink; known?: number }>) => { try { postMessage({ ok: await readPicture(hold(data.ink), data.known, () => true) }) } catch (e) { postMessage({ bad: String(e) }) } }
