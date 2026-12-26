import type { Look, NO_SCALE } from './read'
import Reader from './read.worker?worker&inline'
import { inkOf } from './trace'

type Result = Look | typeof NO_SCALE | null
/** Reads a plan in the background. Where a browser does not allow that, it happens here instead. */
export async function readPlanPicture(src: string, known: number | undefined, on: () => boolean): Promise<Result> {
  let w: Worker | undefined, t = 0
  try {
    const ink = await inkOf(src); w = new Reader()
    return await new Promise<Result>((ok, no) => {
      // Nobody waits for a plan that has been closed.
      t = window.setInterval(() => { if (!on()) ok(null) }, 300)
      w!.onmessage = ({ data }: MessageEvent<{ ok?: Result; bad?: string }>) => data.bad ? no(new Error(data.bad)) : ok(data.ok ?? null); w!.onerror = e => no(new Error(e.message)); w!.postMessage({ ink, known }, [ink.d.buffer]) })
  } catch (e) { console.warn('Reading on the page instead', e); const [{ readPicture }, { letGo }] = await Promise.all([import('./read'), import('./trace')]); try { return await readPicture(src, known, on) } finally { letGo() } } finally { clearInterval(t); w?.terminate() }
}
