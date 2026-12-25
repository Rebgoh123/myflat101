import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// Two builds: "web" is a folder for hosting, where each part loads when needed; "one" feeds tools/pack.mjs, which makes the single file.
export default defineConfig(({ mode }) => ({
  base: './', plugins: [react()],
  build: { outDir: mode === 'one' ? 'dist/one' : 'dist/web', chunkSizeWarningLimit: 5000, assetsInlineLimit: 0, cssCodeSplit: false, modulePreload: { polyfill: false }, ...(mode === 'one' ? { rollupOptions: { output: { inlineDynamicImports: true } } } : {}) },
}))
