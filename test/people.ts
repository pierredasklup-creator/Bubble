// Plays the way people do: taps bubbles coming up soon, wherever they look easiest. How often do they win, what do they get back?
// usage: node --experimental-strip-types test/people.ts prices.jsonl sol|btc
import { readFileSync } from 'node:fs'
import { Blender, Speed, SMOOTH, rng } from '../src/feed.ts'
import { likely, touch, setBlend, aimed, MARKET, MIN_X, payOne, type Shape } from '../src/odds.ts'
import { PX_PER_ROOT } from '../src/field.ts'
const coin = process.argv[3] as 'sol' | 'btc', DT = 0.05, px = readFileSync(process.argv[2], 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(r => r[2] === coin.toUpperCase() && r[1] !== 'open' && r[1] !== 'close')
setBlend(MARKET[coin]); const t0 = px[0][0] / 1000, end = px.at(-1)[0] / 1000 - t0, bl = new Blender(), L: [number, number, number][] = [], r = rng(5); let i = 0, out = 0, sp!: Speed
for (let k = 0; k * DT < end; k++) { const t = k * DT; while (i < px.length && px[i][0] / 1000 - t0 <= t) { bl.push(px[i][1], px[i][3], t); i++ } const v = bl.read(t); if (!out) { out = v; sp = new Speed(v, coin === 'sol' ? 4e-5 : 2.5e-5) } out += (v - out) * (1 - Math.exp(-DT / SMOOTH)); if (k % 20 === 0) sp.second(out); L.push([out, v, sp.vol]) }
const said: string[] = []
for (const [name, side, wide] of [['closest to the line', 0, 80], ['where it is heading', 1, 100], ['where it came from ', -1, 100]] as const) {
  let n = 0, won = 0, back = 0; const by: Record<string, [number, number]> = {}
  for (let k = 1800; k < L.length - 450; k += 10) for (let q = 0; q < 4; q++) {
    const [l, v, s] = L[k], u = s / PX_PER_ROOT, go = Math.sign(l - L[k - 20][0]); if (side && Math.abs(l - L[k - 20][0]) < 0.3 * s) continue
    const rad = 27 + r() * 5, now = k * DT, b: Shape = { t: now + 1 + r() * 4 + rad / 30, p: l + (side ? side * go * r() : r() * 2 - 1) * wide * u, rt: rad / 30, rp: rad * u }, x = payOne(likely(b, now, aimed(coin, l, v, s, l - L[k - 20][0]))); if (x < MIN_X || x > 10) continue; n++; const z = by[x < 2 ? '1.5-2x' : x < 3 ? '2-3x' : x < 5 ? '3-5x' : '5-10x'] ??= [0, 0]; z[0]++
    for (let j = Math.floor((b.t - b.rt) / DT); j * DT < b.t + b.rt; j++) if (touch(b, j * DT, L[j][0], (j + 1) * DT, L[j + 1][0]) >= 0) { won++; back += x; z[1] += x; break }
  }
  said.push(`${name}: wins ${(won / n * 100).toFixed(0)}%, gets back ${(back / n * 100).toFixed(0)}% (${Object.entries(by).sort().map(([g, z]) => `${g} ${(z[1] / z[0] * 100).toFixed(0)}`).join(', ')})`)
}
console.log(coin, (end / 60).toFixed(0) + ' min', said.join(' | '))
