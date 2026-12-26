/** In the one-file build, models and textures sit in the page as inert text and are only decoded when first needed. */
const made = new Map<string, string>()
const packed = new Set([...document.querySelectorAll('script[data-asset]')].map(e => e.getAttribute('data-asset')!))
/** Whether this copy of the app carries a model; the shareable file leaves out personal ones. */
export const carries = (name: string) => !packed.size || [...packed].some(n => n.startsWith(name))
export function assetUrl(u: string): string {
  const n = u.split(/[?#]/)[0].split('/').pop()!, had = made.get(n); if (had) return had
  const el = document.querySelector(`script[data-asset="${CSS.escape(decodeURIComponent(n))}"]`); if (!el) return u
  const s = atob(el.textContent!.trim()), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i)
  const url = URL.createObjectURL(new Blob([b], { type: el.getAttribute('data-type') ?? '' })); el.remove(); made.set(n, url); return url
}
/** A list of made pictures or shapes that forgets the oldest one when it is full, so trying many things cannot fill the memory. */
export function few<T>(most: number, gone?: (v: T) => void) { const m = new Map<string, T>(), set = m.set.bind(m); m.set = (k, v) => { set(k, v); if (m.size > most) { const [old, was] = m.entries().next().value!; m.delete(old); gone?.(was) } return m }; return m }
