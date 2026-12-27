// Fits the blend of speeds to recorded prices: how often is the market asleep, normal, or wild?
// usage: node --experimental-strip-types test/fit.ts prices.jsonl
import { readFileSync } from 'node:fs'
import { Blender, Speed, SMOOTH, rng } from '../src/feed.ts'
import { likely, touch, setBlend, aimed, type Shape } from '../src/odds.ts'
import { PX_PER_ROOT } from '../src/field.ts'
const rows = readFileSync(process.argv[2], 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(r => r[1] !== 'open' && r[1] !== 'close'), DT = 0.05
const M = [[0.1, 0.05], [0.4, 0.15], [0.8, 0.3], [1.3, 0.5], [2.2, 0.9], [5, 1.5]] as const, data: Record<string, { c: number[]; hit: boolean }[]> = {}
for (const [coin, rel] of [['SOL', 4e-5], ['BTC', 2.5e-5]] as const) {
  const px = rows.filter(r => r[2] === coin), t0 = px[0][0] / 1000, end = px.at(-1)[0] / 1000 - t0, bl = new Blender(), line: number[] = [], vol: number[] = [], raw: number[] = []
  let i = 0, out = 0, sp!: Speed
  for (let k = 0; k * DT < end; k++) { const t = k * DT; while (i < px.length && px[i][0] / 1000 - t0 <= t) { bl.push(px[i][1], px[i][3], t); i++ } const v = bl.read(t); if (!out) { out = v; sp = new Speed(v, rel) } out += (v - out) * (1 - Math.exp(-DT / SMOOTH)); if (k % 20 === 0) sp.second(out); line.push(out); raw.push(v); vol.push(sp.vol) }
  const r = rng(11), d = data[coin] = [] as { c: number[]; hit: boolean }[]
  for (let k = 1600; k < line.length - 25 / DT; k += 20) for (let q = 0; q < 5; q++) {
    const u = vol[k] / PX_PER_ROOT, rad = 24 + r() * 8, now = k * DT, b: Shape = { t: now + 2 + r() * 20 + rad / 30, p: line[k] + (r() - .5) * 700 * u, rt: rad / 30, rp: rad * u }
    const c = M.map(m => { setBlend([[m[0], m[1], 1]]); return likely(b, now, aimed(coin === 'SOL' ? 'sol' : 'btc', line[k], raw[k], vol[k], line[k] - line[k - 20])) }); let hit = false
    for (let j = Math.floor((b.t - b.rt) / DT); j * DT < b.t + b.rt && j + 1 < line.length; j++) if (touch(b, j * DT, line[j], (j + 1) * DT, line[j + 1]) >= 0) { hit = true; break }
    d.push({ c, hit })
  }
}
const em = (d: { c: number[]; hit: boolean }[]) => { let w = M.map(() => 1 / M.length); for (let n = 0; n < 400; n++) { const s = M.map(() => .5); for (const { c, hit } of d) { const l = c.map((x, i) => w[i] * (hit ? x : 1 - x)), t = l.reduce((a, b) => a + b) || 1; l.forEach((x, i) => s[i] += x / t) } const t = s.reduce((a, b) => a + b); w = s.map(x => x / t) } return w }
const test = (name: string, d: { c: number[]; hit: boolean }[], w: number[]) => { const b: Record<string, number[]> = {}; for (const { c, hit } of d) { const p = c.reduce((a, x, i) => a + x * w[i], 0), x = .96 / p; if (x < 1.05 || x > 1000) continue; const g = x < 2 ? '1 under 2x' : x < 5 ? '2 2-5x' : x < 15 ? '3 5-15x' : x < 60 ? '4 15-60x' : '5 over 60x', z = b[g] ??= [0, 0, 0]; z[0]++; z[1] += p; z[2] += +hit } console.log(name.padEnd(18), Object.entries(b).sort().map(([g, [n, p, h]]) => `${g.slice(2)} said ${(p / n * 100).toFixed(1)} was ${(h / n * 100).toFixed(1)}`).join(' | ')) }
const all = em([...data.SOL, ...data.BTC]), S = em(data.SOL), B = em(data.BTC); for (const [n, w] of [['sol', S], ['btc', B], ['both', all]] as const) console.log(n, w.map((x, i) => [x, M[i]] as const).filter(x => x[0] > .01).map(([x, m]) => `${m[0]}/${m[1].toFixed(2)}:${x.toFixed(2)}`).join('  '))
test('sol, fit on btc', data.SOL, B); test('btc, fit on sol', data.BTC, S); test('sol, fit on both', data.SOL, all); test('btc, fit on both', data.BTC, all)
