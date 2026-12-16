import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The page asks `api/…` and `static/…` relative to where it is served: FastAPI in development (`uv run lamina`, port
// 8000), or the Pyodide worker of static/browser.js where there is no server. Built, it is lamina/web/app/: its index.html is
// served as next.html beside the classic page's, its files under assets/, so every relative path resolves the same.
const server = 'http://127.0.0.1:8000'

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: { outDir: '../lamina/web/app', emptyOutDir: true },
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  server: {
    proxy: { '/api': server, '/jobs': server, '/static': server, '/changelog.md': server },
    fs: { allow: ['..'] },   // the catalogues are the repo's i18n/*.json
  },
})
