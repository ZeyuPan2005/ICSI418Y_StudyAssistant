import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
export function appConfig(role, port) {
  const root = fileURLToPath(new URL(`./${role}/`, import.meta.url))
  const shared = fileURLToPath(new URL('../', import.meta.url))
  return defineConfig({ root, envDir: shared, esbuild: { jsx: 'automatic' },
    server: { host: 'localhost', port, strictPort: true, fs: { allow: [shared] }, proxy: { '/api': 'http://127.0.0.1:9000' } },
    preview: { host: 'localhost', port, strictPort: true, proxy: { '/api': 'http://127.0.0.1:9000' } },
    build: { outDir: 'dist' } })
}
