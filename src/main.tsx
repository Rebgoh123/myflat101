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
createRoot(document.getElementById('root')!).render(<Guard><App /></Guard>)
