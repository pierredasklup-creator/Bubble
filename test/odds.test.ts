import assert from 'node:assert/strict'
import { chance, ladder, touch, payOne, payString, BLEND, tidy, type Shape } from '../src/odds.ts'
let s = 12345
const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd())
const speed = () => { let r = rnd(); for (const b of BLEND) if ((r -= b[2]) < 0) return b; return BLEND[0] }
const vol = 0.01
function sim(legs: Shape[], n: number) {
  let won = 0; const end = Math.max(...legs.map(b => b.t + b.rt)), dt = 0.01
  for (let i = 0; i < n; i++) {
    const [far, near] = speed(), v = vol * near * Math.sqrt(dt); let p = 0, done = 0, held = 0
    let t = 0
    for (const b of legs) { // jump straight to the bubble, then walk through it in tiny steps
      const wait = b.t - b.rt - t; p += vol * Math.sqrt(far * far * wait + held) * gauss(); t += wait; held = Math.max(0, far * far - near * near) * 2 * b.rt
      let hit = false
      for (; t < b.t + b.rt; t += dt) { const q = p + v * gauss(); if (!hit && touch(b, t, p, t + dt, q) >= 0) { hit = true; if (b === legs.at(-1)) break } p = q }
      if (!hit) break
      done++
    }
    if (done === legs.length) won++
  }
  return won / n
}
const u = vol / 22 // price per pixel
const at = (sec: number, px: number, r: number): Shape => ({ t: sec, p: px * -u * -1, rt: r / 30, rp: r * u })
console.log('one bubble:      table   ladder  replayed   pays   returns')
for (const b of [at(5, 0, 40), at(5, 60, 40), at(10, 90, 30), at(18, 140, 45), at(8, 120, 30)]) {
  const c = chance(b, 0, 0, vol), l = ladder([b], 0, 0, vol), n = 40000, m = sim([b], n), se = Math.sqrt(m * (1 - m) / n)
  console.log(`  ${b.t}s ${(b.p / u).toFixed(0).padStart(4)}px   ${c.toFixed(4)}  ${l.toFixed(4)}  ${m.toFixed(4)}  ${payOne(c)}x  ${(m * payOne(c) * 100).toFixed(1)}%`)
  assert.ok(Math.abs(c - m) < 4 * se + 0.03 * m, 'table disagrees with replay'); assert.ok(Math.abs(l - m) < 4 * se + 0.04 * m, 'ladder disagrees with replay')
}
console.log('strings:')
for (const legs of [[at(5, 10, 40), at(9, 20, 40)], [at(5, 30, 35), at(9, 60, 40), at(13, 40, 40)], [at(5, 40, 40), at(9, -20, 40)]]) {
  const l = ladder(legs, 0, 0, vol), n = 40000, m = sim(legs, n), se = Math.sqrt(m * (1 - m) / n), t0 = performance.now(); ladder(legs, 0, 0, vol)
  console.log(`  ${legs.length} bubbles  ${l.toFixed(4)}  replayed ${m.toFixed(4)}  ${payString(l)}x  returns ${(m * payString(l) * 100).toFixed(1)}%  (${(performance.now() - t0).toFixed(1)}ms)`)
  assert.ok(Math.abs(l - m) < 4 * se + 0.04 * m, 'string disagrees with replay')
}
assert.equal(tidy(12.39), 12.3); assert.equal(touch(at(5, 0, 40), 0, 0, 1, 0), -1); assert.ok(touch(at(1, 0, 40), 0, -1e-3, 2, 1e-3) >= 0)
console.log('all good')
