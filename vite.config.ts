import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
// One stamp per build, in the app and in version.json, so an open app can tell when a newer one is live.
const BUILD = new Date().toISOString().slice(0, 19) + 'Z';
const versionFile: Plugin = { name: 'version', apply: 'build', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ v: BUILD }) }); } };
export default defineConfig({ plugins: [react(), versionFile], base: './', define: { __BUILD__: JSON.stringify(BUILD) } });
