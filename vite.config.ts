import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

/** Puts the stylesheet inside the page, so a lost request can never leave the game unstyled. */
const cssInPage = (): Plugin => ({
  name: 'css-in-page', apply: 'build', enforce: 'post',
  transformIndexHtml: { order: 'post', handler(html, ctx) {
    let done = 0
    const out = html.replace(/<link rel="stylesheet"[^>]*href="\.\/([^"]+\.css)"[^>]*>/g, (tag, file) => {
      const f = ctx.bundle?.[file]; if (!f || f.type !== 'asset') return tag
      done++
      return `<style>${String(f.source).replace(/url\((["']?)\.\//g, 'url($1./assets/')}</style>`
    })
    if (!done) throw new Error('css-in-page: no stylesheet found')
    return out
  } },
})
export default defineConfig({
  base: './',
  plugins: process.env.SINGLE ? [viteSingleFile()] : [cssInPage()],
  // The minifier dropped rules the game needs (translate next to transform, unprefixed backdrop-filter), so css ships as written.
  build: { target: 'es2022', cssMinify: false, assetsInlineLimit: process.env.SINGLE ? 1e8 : 2048, rollupOptions: process.env.SINGLE ? {} : { input: ['index.html', 'desk.html'] } },
})
