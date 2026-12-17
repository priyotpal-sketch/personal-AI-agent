import { build } from 'vite';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('.', import.meta.url));
await build({
  root,
  configFile: false,
  css: { postcss: { plugins: [] } },
  build: { outDir: 'web', chunkSizeWarningLimit: 6400 },
});
