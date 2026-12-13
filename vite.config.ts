import { defineConfig, type PluginOption } from 'vite';
import { visualizer } from 'rollup-plugin-visualizer';

export default defineConfig(({ mode }) => {
  const plugins: PluginOption[] = [];
  if (mode === 'analyze') {
    plugins.push(
      visualizer({ filename: 'stats.html', gzipSize: true, brotliSize: true }) as unknown as PluginOption
    );
  }
  return {
    plugins,
    base: './',
    build: {
      target: 'es2022',
      sourcemap: false,
      reportCompressedSize: true,
      assetsInlineLimit: 0,
      rollupOptions: { output: { manualChunks: undefined } }
    },
    server: { port: 5173 },
    preview: { port: 4173 }
  };
});
