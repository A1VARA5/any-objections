import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import wasm from 'vite-plugin-wasm';
import topLevelAwait from 'vite-plugin-top-level-await';
import { nodePolyfills } from 'vite-plugin-node-polyfills';
// The Midnight libraries are WebAssembly and still ask for a few Node things. Only the worker loads them, the page itself stays small.
const node = () => nodePolyfills({ include: ['buffer', 'process', 'util', 'crypto', 'stream'], globals: { Buffer: true, process: true } });
const at = fileURLToPath(new URL('./public/managed', import.meta.url)), files = existsSync(at) ? (readdirSync(at, { recursive: true }) as string[]).filter((f) => statSync(`${at}/${f}`).isFile()) : [];
export default defineConfig({
  define: { FILES: JSON.stringify(Object.fromEntries(files.map((f) => [f, createHash('sha256').update(readFileSync(`${at}/${f}`)).digest('hex')]))) }, // see worker.ts
  worker: { format: 'es', plugins: () => [wasm(), topLevelAwait(), node()] },
  server: { proxy: { '/api': { target: 'http://127.0.0.1:8082', ws: true } } },
  build: { target: 'esnext', assetsInlineLimit: 0, modulePreload: { polyfill: false } }, // the page only allows files from our own server
});
