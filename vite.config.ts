import { resolve } from 'path';
import { defineConfig } from 'vite';
import { visualizer } from 'rollup-plugin-visualizer';

const analyze = process.env.ANALYZE === 'true';

export default defineConfig({
  plugins: [
    ...(analyze
      ? [
          visualizer({
            filename: 'build/stats.html',
            open: true,
            gzipSize: true,
            brotliSize: true
          })
        ]
      : [])
  ],
  resolve: {
    mainFields: ['module', 'browser', 'main']
  },
  server: {
    host: true
  },
  build: {
    outDir: 'build',
    reportCompressedSize: true,
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true,
        drop_debugger: true,
        pure_funcs: ['console.log', 'console.info', 'console.debug']
      },
      mangle: {
        safari10: true
      }
    },
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      formats: ['es'],
      fileName: () => 'portal.es.js',
      cssFileName: 'index'
    },
    rolldownOptions: {
      external: ['react']
    }
  }
});
