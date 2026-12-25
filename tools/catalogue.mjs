// npm run catalogue               prints the format and rules for making a catalogue
// npm run catalogue <file.json>   checks a catalogue the same way the app does
import { readFileSync } from 'node:fs'
import { createServer } from 'vite'
const file = process.argv[2], v = await createServer({ cacheDir: 'node_modules/.vite-catalogue', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } })
try {
  const m = await v.ssrLoadModule('/src/catalogue.ts')
  if (!file) console.log(m.instructions(''))
  else {
    const r = m.readAnswer(readFileSync(file, 'utf8')), bad = r.rows.filter(q => !q.use)
    console.log(`${r.name || 'No catalogue name'}: ${r.rows.length} pieces, ${r.rows.length - bad.length} ready, ${bad.length} to fix${r.skipped ? `, ${r.skipped} unreadable` : ''}${r.cut ? ', and the file looks cut short' : ''}`)
    for (const q of r.rows) if (q.notes.length) console.log(`- ${q.name}: ${q.notes.join('. ')}`)
    if (bad.length || r.skipped || r.cut || !r.name) process.exitCode = 1
  }
} catch (e) { console.error(e.message); process.exitCode = 1 } finally { await v.close() }
