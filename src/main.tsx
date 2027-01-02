import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist'
import './app.css'
import './phone.css'
import App from './App'
import { Guard } from './Guard'
import { useStore } from './store'
import { count } from './count'
// A part that loads later can fail when the internet drops, or when the site was updated while this page was open.
addEventListener('vite:preloadError', () => useStore.getState().say('Part of Myflat101 could not load. Check your internet, then reload the page.'))
count('opened')
// The address with #360 at the end is only a finished home to walk through, with nothing of the app round it. It can be sent to anyone. #360-mid is the mid-century one.
const ONLY = /#360(-mid)?$/, only = ONLY.exec(location.hash)
if (only) { const mid = !!only[1]; document.title = `Walk through a ${mid ? 'mid-century' : 'wabi-sabi'} home`; const at = document.getElementById('root')!; at.className = 'only360'; import('./finished').then(m => m.finished(at, mid ? 'mid' : 'wabi')) }
else createRoot(document.getElementById('root')!).render(<Guard><App /></Guard>)
addEventListener('hashchange', e => { if (ONLY.test(e.newURL) || ONLY.test(e.oldURL)) location.reload() })
