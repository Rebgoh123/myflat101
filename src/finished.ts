import { assetUrl } from './files'
import examples from './examples.json'
import { showTour, shown, type Route } from './tour'
const PICS = import.meta.glob('./assets/tours/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const at = (n: string) => assetUrl(PICS[`./assets/tours/${n}.webp`])
/** Puts a finished home into the page, to walk through. Each picture is fetched only when it is needed. Gives back how to take it away. */
export function finished(root: HTMLElement, home = 'wabi') {
  const all = examples as unknown as { id: string; name: string; route: Route }[], x = all.find(e => e.id === home) ?? all[0], n = (id: string) => `${x.id}_${x.route.spots.findIndex(s => s.id === id) + 1}`
  const t = shown({ route: x.route, pics: Object.fromEntries(x.route.spots.map(s => [s.id, true])) } as never, x.name, id => at(n(id)))
  t.plan = at(x.id + '_plan'); for (const s of t.spots) s.thumb = at(n(s.id) + '_s'); return showTour(root, t)
}
