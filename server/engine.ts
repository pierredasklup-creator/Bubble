/** One coin's price, sea and bets. The server's line is the only one that counts; browsers just draw it. */
import { LiveFeed, type Coin } from '../src/feed.ts'
import { Field, PX_PER_ROOT, SPAN } from '../src/field.ts'
import { MARKET, MAX_X, MIN_X, EDGE_STRING, setBlend, likely, likelyAll, ladder, payOne, payString, touch, pays, type Aim, type Shape } from '../src/odds.ts'

export const clock = () => performance.now() / 1000
export const TICK = 0.05, AHEAD = 45, LOCK = 0.9
export type Tick = [t: number, line: number, raw: number, vol: number, moved: number]
export type Column = [c: number, base: number, u: number, price: number]
export type End = 'won' | 'lost' | 'cashed' | 'void'
export interface Bet { id: string; stake: number; x: number; legs: Shape[]; hit: number; end: (how: End, pay: number, at: number) => void }
export interface Price { read(now: number): number; ready(now: number): boolean; ok(now: number): boolean; vol(): number; aim(): Aim; raw: number; moved: number; sources(now: number): number; stop(): void }

export class Engine {
  readonly coin: Coin; readonly seed = Math.random() * 1e9 | 0; readonly t0 = clock()
  feed: Price; field: Field; bets = new Map<string, Bet>(); ok = false; tick: Tick | null = null
  listeners = new Set<(tick: Tick | null, cols: Column[]) => void>()
  private last: [number, number] | null = null; private u = 0; private made = -1; private timer: ReturnType<typeof setInterval>
  constructor(coin: Coin, feed: Price = new LiveFeed(coin)) { this.coin = coin; this.feed = feed; this.field = new Field(this.seed, this.t0); this.timer = setInterval(() => this.step(), TICK * 1000) }
  columns(): Column[] { const now = this.field.colAt(clock()); return [...this.field.cols].filter(([c]) => c >= now - 8).map(([c, k]) => [c, k.base, k.u, k.price]) }
  step() {
    const t = clock(), f = this.feed; if (!f.ready(t)) return
    const slept = this.last && t - this.last[0] > 3
    if (!f.ok(t) || slept) { if (this.ok || slept) { this.ok = false; this.voidAll(t); for (const l of this.listeners) l(null, []) } this.last = null; if (!f.ok(t)) return }
    const p = f.read(t), want = f.vol() / PX_PER_ROOT; this.ok = true
    if (!this.u || Math.abs(Math.log(want / this.u)) > 0.22) this.u = want
    this.field.fill(t, t + AHEAD, p, p, p, this.u)
    const fresh: Column[] = []; for (const [c, k] of this.field.cols) if (c > this.made) fresh.push([c, k.base, k.u, k.price]); this.made = Math.max(this.made, this.field.colAt(t + AHEAD))
    if (this.last) this.settle(this.last[0], this.last[1], t, p)
    this.last = [t, p]; this.tick = [t, p, f.raw, f.vol(), f.moved]
    for (const l of this.listeners) l(this.tick, fresh)
  }
  private settle(t0: number, p0: number, t1: number, p1: number) {
    for (const k of this.bets.values()) for (let i = k.hit; i < k.legs.length; i++) {
      const b = k.legs[i]; if (b.t - b.rt > t1) break
      const a = b.t + b.rt < t0 ? -1 : touch(b, t0, p0, t1, p1)
      if (a >= 0) { if (++k.hit === k.legs.length) this.finish(k, 'won', pays(k.stake, k.x), t1) }
      else { if (b.t + b.rt < t1) this.finish(k, 'lost', 0, t1); break }
    }
  }
  private finish(k: Bet, how: End, pay: number, at: number) { this.bets.delete(k.id); k.end(how, pay, at) }
  voidAll(at = clock()) { for (const k of [...this.bets.values()]) this.finish(k, 'void', k.stake, at) }
  private aim(): Aim { setBlend(MARKET[this.coin]); return this.feed.aim() }
  /** The bubbles somebody tapped, or why not. Only places are taken from the browser; every number is worked out here. */
  pick(spots: [number, number][], until = Infinity): Shape[] | string {
    const t = clock(), out: Shape[] = []; if (!this.ok || !this.last) return 'waiting for the price'
    if (!Array.isArray(spots) || !spots.length || spots.length > 5) return 'that one just closed'
    let before = -1
    for (const s of spots) {
      if (!Array.isArray(s) || !Number.isInteger(s[0]) || !Number.isInteger(s[1]) || Math.abs(s[1]) > 1e5 || s[0] <= before) return 'that one just closed'
      const b = this.field.one(s[0], s[1], t); before = s[0]; if (!b) return 'that one just closed'
      if (b.t - b.rt - t < LOCK) return 'too late for that one'
      if (b.t + b.rt > until) return 'that one is too far away for now'
      out.push({ t: b.t, p: b.p, rt: b.rt, rp: b.rp })
    }
    return out
  }
  /** What it pays right now, or 0 if it can't be bet on. */
  quote(legs: Shape[]) {
    const t = clock(), a = this.aim(), each = legs.map(b => payOne(likely(b, t, a)))
    if (each.some(x => x < MIN_X || x >= MAX_X)) return 0
    const x = legs.length === 1 ? each[0] : payString(likelyAll(legs, t, a)); return x < MIN_X ? 0 : x
  }
  offer(k: Bet) { if (!this.ok || k.legs.length < 2 || !k.hit) return 0; const a = this.aim(); return pays(k.stake, k.x * ladder(k.legs.slice(k.hit), clock(), a.at.at(-1)!, a.vol) * (1 - EDGE_STRING)) }
  cash(id: string, pay: number) { const k = this.bets.get(id); if (k) this.finish(k, 'cashed', pay, clock()) }
  stop() { clearInterval(this.timer); this.voidAll(); this.feed.stop() }
}
export { SPAN }
