import { defineConfig } from 'vite';

// VITE_BASE sets the path the client is served from, e.g. /play/tantrum/ behind the launcher.
// `vite build --mode mockup` builds the standalone playable mockup (practice vs bots only) into dist-mockup/,
// with every asset inlined so scripts/inline-mockup.mjs can turn it into one HTML file.
export default defineConfig(({ mode }) => ({
  base: mode === 'mockup' ? './' : process.env.VITE_BASE || '/',
  server: { port: 5173, host: true },
  // The mockup has no server and no voice, so it swaps those two libraries for tiny stand-ins.
  resolve: mode === 'mockup' ? { alias: { 'colyseus.js': '/src/mockup-stubs/colyseus.ts', 'livekit-client': '/src/mockup-stubs/livekit.ts' } } : {},
  build: mode === 'mockup'
    ? { target: 'es2022', outDir: 'dist-mockup', assetsInlineLimit: 100_000_000, cssCodeSplit: false, modulePreload: false }
    : { target: 'es2022', chunkSizeWarningLimit: 1500 },
}));
