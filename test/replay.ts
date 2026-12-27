// Plays recorded exchange prices through the real blender, speed gauge and bubbles, and checks how often bubbles really pop.
// usage: node --experimental-strip-types test/replay.ts prices.jsonl
import { readFileSync } from 'node:fs'
import { Blender, Speed, SMOOTH, rng } from '../src/feed.ts'
import { chance, touch, payOne, payString, nearby, likely, likelyAll, MARKET, MIN_X, aimed, setBlend, type Shape, type Blend } from '../src/odds.ts'
import { PX_PER_ROOT } from '../src/field.ts'
const rows = readFileSync(process.argv[2], 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(r => r[1] !== 'open' && r[1] !== 'close')
const DT = 0.05
const lead0 = (gap: number, vol: number) => Math.abs(gap) > 0.1 * vol ? Math.sign(gap) : 0
for (const [coin, rel] of [['SOL', 4e-5], ['BTC', 2.5e-5]] as const) {
  const px = rows.filter(r => r[2] === coin), t0 = px[0][0] / 1000, end = px.at(-1)[0] / 1000 - t0
  const tries: [string, Blend, boolean][] = [['shipped', MARKET[coin === 'SOL' ? 'sol' : 'btc'], true], ['no aim', MARKET[coin === 'SOL' ? 'sol' : 'btc'], false]]
  const bl = new Blender(); let i = 0, out = 0, sp!: Speed
  const line: number[] = [], vol: number[] = [], raw: number[] = []
  for (let k = 0; k * DT < end; k++) {
    const t = k * DT; while (i < px.length && px[i][0] / 1000 - t0 <= t) { bl.push(px[i][1], px[i][3], t); i++ }
    const v = bl.read(t); if (!out) { out = v; sp = new Speed(v, rel) }
    out += (v - out) * (1 - Math.exp(-DT / SMOOTH)); if (k % 20 === 0) sp.second(out); line.push(out); raw.push(v); vol.push(sp.vol)
  }
  console.log(`\n${coin}: ${(end / 60).toFixed(1)} min, ${px.length} quotes, speed ${(vol.reduce((a, b) => a + b) / vol.length / line[0] * 1e5).toFixed(2)}e-5`)
  const aim = (k: number) => aimed(coin === 'SOL' ? 'sol' : 'btc', line[k], raw[k], vol[k], line[k] - line[k - 20])
  for (const [name, blend, lead] of tries) {
    setBlend(blend); const r = rng(7), bins: Record<string, [number, number, number, number]> = {}, peek = [0, 0]
    for (let k = 1200; k < line.length - 25 / DT; k += 10) for (let q = 0; q < 6; q++) {
      const u = vol[k] / PX_PER_ROOT, rad = 19 + r() * 7, wait = 2 + r() * 20, now = k * DT
      const b: Shape = { t: now + wait + rad / 30, p: line[k] + (r() - 0.5) * 600 * u, rt: rad / 30, rp: rad * u }
      const gap = lead0(raw[k] - line[k], vol[k]), c = lead ? likely(b, now, aim(k)) : chance(b, now, line[k], vol[k]), x = payOne(c); if (x < MIN_X) continue
      let hit = false
      for (let j = Math.floor((b.t - b.rt) / DT); j * DT < b.t + b.rt && j + 1 < line.length; j++) if (touch(b, j * DT, line[j], (j + 1) * DT, line[j + 1]) >= 0) { hit = true; break }
      const g = x < 1.5 ? 'a under 1.5x' : x < 2 ? 'b 1.5-2x' : x < 3 ? 'c 2-3x' : x < 5 ? 'd 3-5x' : x < 10 ? 'e 5-10x' : x < 20 ? 'f 10-20x' : x < 40 ? 'g 20-40x' : 'h over 40x'
      const z = bins[g] ??= [0, 0, 0, 0]; z[3] += hit ? x : 0; z[0]++; z[1] += c; z[2] += hit ? 1 : 0; if (gap && Math.sign(b.p - line[k]) === gap && wait < 6) { peek[0]++; if (hit) peek[1] += Math.min(60, x) }
    }
    console.log(' ', name.padEnd(8), Object.entries(bins).sort().map(([g, [n, e, h, w]]) => `${g.slice(2)}: said ${(e / n * 100).toFixed(1)}% was ${(h / n * 100).toFixed(1)}%, returns ${(w / n * 100).toFixed(0)}%`).join(' | '), `\n           watching an exchange and only tapping where it already went returns (wins counted up to 60x) ${(peek[1] / peek[0] * 100).toFixed(0)}% (${peek[0]} taps)`)
    if (!lead) continue
    // strings of two bubbles close to the line, the ones that pop most
    let n = 0, back = 0, won = 0
    for (let k = 1200; k < line.length - 25 / DT; k += Math.ceil(line.length / 900)) {
      const u = vol[k] / PX_PER_ROOT, now = k * DT, at = aim(k)
      const legs: Shape[] = [3, 7].map(w => { const rad = 22 + r() * 4; return { t: now + w + r() + rad / 30, p: line[k] + (r() - 0.5) * 90 * u, rt: rad / 30, rp: rad * u } })
      const x = payString(likelyAll(legs, now, at), nearby(legs.map(b => likely(b, now, at)))); if (x < MIN_X) continue
      const all = legs.every(b => { for (let j = Math.floor((b.t - b.rt) / DT); j * DT < b.t + b.rt && j + 1 < line.length; j++) if (touch(b, j * DT, line[j], (j + 1) * DT, line[j + 1]) >= 0) return true; return false })
      n++; if (all) { won++; back += x }
    }
    console.log(`           strings of two close to the line: ${(won / n * 100).toFixed(0)}% popped, returns ${(back / n * 100).toFixed(0)}% (${n} strings)`)
  }
}
