import set from './count.json'
// Two plain numbers for the person who runs the site: how often Myflat101 was opened, and how often a home was started.
// Off until a GoatCounter code is filled in, and only on the site itself: saved copies and other people's copies count nothing. No cookies, and nothing about the home is sent.
export const COUNTS = !!set.code && location.hostname === set.site
const done = new Set<string>()
/** Adds one, at most once per visit. */
export function count(what: 'opened' | 'started-a-home') {
  if (!COUNTS || done.has(what) || navigator.webdriver) return; done.add(what)
  const i = new Image(); i.referrerPolicy = 'no-referrer'; i.src = `https://${set.code}.goatcounter.com/count?p=${what}&e=true&rnd=${Math.random().toString(36).slice(2, 8)}`
}
