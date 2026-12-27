import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
export default defineConfig({
  base: './',
  plugins: process.env.SINGLE ? [viteSingleFile()] : [],
  // The minifier dropped rules the game needs (translate next to transform, unprefixed backdrop-filter), so css ships as written.
  build: { target: 'es2022', cssMinify: false, assetsInlineLimit: process.env.SINGLE ? 1e8 : 2048 },
})
