// Packs dist/one into one self-contained HTML file. Models and textures go in as inert text, decoded on first use.
import fs from 'fs'; import path from 'path'
const dir = 'dist/one', A = path.join(dir, 'assets'), type = { '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.hdr': 'application/octet-stream', '.woff2': 'font/woff2' }
let html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), css = '', js = '', data = ''
for (const f of fs.readdirSync(A)) {
  const p = path.join(A, f), x = path.extname(f)
  if (x === '.css') css += fs.readFileSync(p, 'utf8').replace(/url\(["']?(?:\.\/|\.\.\/assets\/)?([^"')]+\.woff2)["']?\)/g, (_, n) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(A, path.basename(n))).toString('base64')})`)
  else if (x === '.js' ) js += fs.readFileSync(p, 'utf8')
  else if (x !== '.woff2' && x !== '.mjs') { if (!type[x]) throw Error('Unknown asset ' + f); data += `<script type="text/plain" data-asset="${f}" data-type="${type[x]}">${fs.readFileSync(p).toString('base64')}</script>\n` }
}
if (fs.readdirSync(A).filter(f => f.endsWith('.js')).length !== 1) throw Error('Expected one script')
html = html.replace(/<script type="module"[^>]*><\/script>/, '').replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css.replace(/<\/style/gi, '<\\/style')}</style>`)
// Several homes can go in, separated by |. The first one opens.
const homes = a => { const F = a.split('|').map(f => fs.readFileSync(f, 'utf8')); return F.length > 1 ? `{"homes":[${F.join(',')}]}` : F[0] }
const pre = process.argv[2] ? `<script id="preload" type="application/json">${homes(process.argv[2]).replace(/</g, '\\u003c')}</script>\n<meta id="has-3d">\n` : '' // a file with homes in it is made for a computer that already has the photo tool
html = html.replace('</body>', () => `${pre}${data}<script type="module">${js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}</script>\n</body>`)
fs.mkdirSync('dist', { recursive: true }); fs.writeFileSync(process.argv[3] ?? 'dist/Myflat101.html', html); console.log(process.argv[3] ?? 'dist/Myflat101.html', (html.length / 1e6).toFixed(1) + ' MB', 'code ' + (js.length / 1e6).toFixed(1) + ' MB')
