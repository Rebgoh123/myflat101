import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
// Two builds: "web" is a folder for hosting, where each part loads when needed; "one" feeds tools/pack.mjs, which makes the single file.
// A published page may only use what it brings along, and the photo tool on this computer. A project file from somebody else cannot make it call anywhere.
const { code } = JSON.parse(readFileSync(new URL('./src/count.json', import.meta.url), 'utf8')), TALLY = code ? ` https://${code}.goatcounter.com` : ''
const { send } = JSON.parse(readFileSync(new URL('./src/offer.json', import.meta.url), 'utf8')), MAIL = send ? ' ' + new URL(send).origin : ''
const RULES = `default-src 'self' data: blob:; img-src 'self' data: blob:${TALLY}; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' data: blob: http://127.0.0.1:47821${MAIL}; object-src 'none'; base-uri 'none'; form-action 'none'`
const rules = { name: 'rules', apply: 'build' as const, transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: RULES }, injectTo: 'head-prepend' as const }] }
export default defineConfig(({ mode }) => ({
  base: './', plugins: [react(), rules],
  server: { port: 5188 },
  build: { outDir: mode === 'one' ? 'dist/one' : 'dist/web', chunkSizeWarningLimit: 5000, assetsInlineLimit: 0, cssCodeSplit: false, modulePreload: { polyfill: false }, ...(mode === 'one' ? { rollupOptions: { output: { inlineDynamicImports: true } } } : {}) },
}))
