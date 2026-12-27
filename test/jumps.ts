// Somebody watches a raw exchange feed and only taps bubbles where the price has just jumped. How much do they get back?
// usage: node --experimental-strip-types test/jumps.ts prices.jsonl sol|btc
import { readFileSync } from 'node:fs'
import { Blender, Speed, SMOOTH, rng } from '../src/feed.ts'
import { chance, likely, touch, setBlend, aimed, MARKET, payOne, type Shape } from '../src/odds.ts'
import { PX_PER_ROOT } from '../src/field.ts'
const coin = process.argv[3] as 'sol' | 'btc', DT = 0.05, px = readFileSync(process.argv[2], 'utf8').trim().split('\n').flatMap(l => { try { return [JSON.parse(l)] } catch { return [] } }).filter(r => r[2] === coin.toUpperCase() && r[1] !== 'open' && r[1] !== 'close')
setBlend(MARKET[coin]); const t0 = px[0][0] / 1000, end = px.at(-1)[0] / 1000 - t0, bl = new Blender(), L: [number, number, number][] = [], r = rng(3); let i = 0, out = 0, sp!: Speed
for (let k = 0; k * DT < end; k++) { const t = k * DT; while (i < px.length && px[i][0] / 1000 - t0 <= t) { bl.push(px[i][1], px[i][3], t); i++ } const v = bl.read(t); if (!out) { out = v; sp = new Speed(v, coin === 'sol' ? 4e-5 : 2.5e-5) } out += (v - out) * (1 - Math.exp(-DT / SMOOTH)); if (k % 20 === 0) sp.second(out); L.push([out, v, sp.vol]) }
for (const smart of [false, true]) {
  let n = 0, back = 0; const moments = new Set<number>()
  for (let k = 1800; k < L.length - 450; k += 2) {
    const [l, v, s] = L[k], gap = v - l; if (Math.abs(gap) < 0.1 * s) continue; moments.add(Math.floor(k / 100))
    for (let q = 0; q < 6; q++) {
      const u = s / PX_PER_ROOT, rad = 24 + r() * 8, now = k * DT, b: Shape = { t: now + 1.2 + r() * 6 + rad / 30, p: l + Math.sign(gap) * r() * 320 * u, rt: rad / 30, rp: rad * u }
      const x = payOne(smart ? likely(b, now, aimed(coin, l, v, s, l - L[k - 20][0])) : chance(b, now, l, s)); if (x < 1.5) continue; n++
      for (let j = Math.floor((b.t - b.rt) / DT); j * DT < b.t + b.rt; j++) if (touch(b, j * DT, L[j][0], (j + 1) * DT, L[j + 1][0]) >= 0) { back += Math.min(60, x); break } // capped, so one lucky giant does not decide the result
    }
  }
  console.log(coin, smart ? 'with aim   ' : 'without aim', `returns ${(back / n * 100).toFixed(0)}%  (${n} taps in ${moments.size} moments)`)
}
