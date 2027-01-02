import type { Tour } from './tour'
import { box } from './boxes'
// The 360° tours kept in this browser, one for each home.
const run = box('myflat101-tours', 'tours', 'doc')
export const keepTour = (t: Tour) => run('readwrite', s => s.put(t))
export const findTour = (doc: string) => run<Tour | undefined>('readonly', s => s.get(doc)).catch(() => undefined)
export const dropTour = (doc: string) => run('readwrite', s => s.delete(doc))
