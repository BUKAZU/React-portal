import { resolve } from 'path';
import { defineConfig } from 'vite';

/**
 * The 3D campground map for the website bundle, as a script of its own: it
 * carries a 3D engine that is about as large as the rest of the portal, and
 * only a campground with a 3D model needs it. `portal.website.js` loads it from
 * its own folder (see `src/_lib/map3d_loader.ts`), so the two are deployed
 * together.
 *
 * Output: build/bukazu-map3d.js (IIFE, sets the `BukazuMap3d` global)
 */
export default defineConfig({
  define: {
    'process.env.NODE_ENV': JSON.stringify('production')
  },
  build: {
    outDir: 'build',
    emptyOutDir: false,
    reportCompressedSize: true,
    minify: 'terser',
    lib: {
      entry: resolve(__dirname, 'src/components/MapPage/map3d.ts'),
      name: 'BukazuMap3d',
      formats: ['iife'],
      fileName: () => 'bukazu-map3d.js'
    }
  }
});
