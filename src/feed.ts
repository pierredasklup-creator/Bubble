/** Where the price comes from. Live: three exchanges blended into one line. Otherwise: a made-up current, always labelled. */
import { aimed, type Aim } from './odds.ts'
export type Coin = 'sol' | 'btc'
export const rng = (seed: number) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }

/** Blends several sources without ever jumping when one joins, leaves or trades at a slightly different level. */
export class Blender {
  private src = new Map<string, { mid: number; ratio: number; at: number }>()
  value = 0
  push(name: string, mid: number, now: number) {
    if (!(mid > 0)) return
    const s = this.src.get(name)
    if (!s || now - s.at > 12) {
      this.src.set(name, { mid, ratio: this.value ? this.value / mid : 1, at: now })
      if (!this.value) this.value = mid
    } else { s.mid = mid; s.at = now }
  }
  /** the exchange is still talking to us, its price just has not changed */
  alive(name: string, now: number) { const s = this.src.get(name); if (s && now - s.at <= 12) s.at = now }
  fresh(now: number) { let n = 0; for (const s of this.src.values()) if (now - s.at < 12) n++; return n }
  newest() { let a = -1e9; for (const s of this.src.values()) a = Math.max(a, s.at); return a }
  read(now: number) {
    const vals: number[] = []
    for (const s of this.src.values()) if (now - s.at < 12) vals.push(s.mid * s.ratio)
    if (vals.length) this.value = vals.reduce((a, b) => a + b, 0) / vals.length
    // ratios drift slowly to the blend, so a lasting gap between exchanges closes by itself
    for (const s of this.src.values()) s.ratio += (this.value / s.mid - s.ratio) * 0.0004
    return this.value
  }
}

/** How fast the line moves right now, in price per sqrt(second). */
export class Speed {
  private hist: number[] = []
  private a: number; private b: number; private slow: number
  floor: number
  constructor(price: number, rel = 4e-5) { const v = (price * rel) ** 2; this.a = this.b = this.slow = v; this.floor = price * 1.2e-5 }
  /** call once a second */
  second(p: number) {
    const h = this.hist; h.push(p); if (h.length > 11) h.shift(); const n = h.length
    const mix = (old: number, x: number, half: number) => old + (x - old) * (1 - 0.5 ** (1 / half))
    if (n > 3) this.a = mix(this.a, (p - h[n - 4]) ** 2 / 3, 45)
    if (n > 10) { this.b = mix(this.b, (p - h[0]) ** 2 / 10, 75); this.slow = mix(this.slow, (p - h[0]) ** 2 / 10, 500) }
  }
  get vol() { return Math.max(this.floor, Math.sqrt(0.35 * this.a + 0.35 * this.b + 0.3 * this.slow)) }
}

export interface Feed { live: boolean; coin: Coin | 'daily'; start: number; ok(now: number): boolean; read(now: number): number; /** price and speed to work out odds from, see aimed() */ aim(): Aim; vol(): number; stop(): void; ready(now: number): boolean; sources(now: number): number }

const wall = () => performance.now() / 1000
export const SMOOTH = 0.25

export class LiveFeed implements Feed {
  live = true; start = wall()
  private blend = new Blender(); private speed: Speed | null = null
  raw = 0; out = 0; moved = 0; private last = 0; private sec = 0; private dead = false; private socks = new Set<WebSocket>()
  coin: Coin
  constructor(coin: Coin) {
    this.coin = coin
    const C = coin.toUpperCase()
    this.open('coinbase', 'wss://ws-feed.exchange.coinbase.com', { type: 'subscribe', product_ids: [`${C}-USD`], channels: ['ticker', 'heartbeat'] }, m => m.type === 'ticker' ? (+m.best_bid + +m.best_ask) / 2 : 0)
    this.open('binance', `wss://data-stream.binance.vision/ws/${coin}usdt@bookTicker`, null, m => m.b ? (+m.b + +m.a) / 2 : 0)
    this.open('kraken', 'wss://ws.kraken.com/v2', { method: 'subscribe', params: { channel: 'ticker', symbol: [`${C}/USD`], event_trigger: 'bbo' } }, m => m.channel === 'ticker' ? (m.data[0].bid + m.data[0].ask) / 2 : 0)
  }
  private open(name: string, url: string, hello: unknown, mid: (m: any) => number, tries = 0) {
    if (this.dead) return
    let w: WebSocket
    try { w = new WebSocket(url) } catch { return }
    this.socks.add(w)
    w.onopen = () => { tries = 0; if (hello) w.send(JSON.stringify(hello)) }
    w.onmessage = e => { try { const p = mid(JSON.parse(e.data)); if (p) this.blend.push(name, p, wall()); else this.blend.alive(name, wall()) } catch { /* not a price */ } }
    w.onclose = () => { this.socks.delete(w); if (!this.dead) setTimeout(() => this.open(name, url, hello, mid, tries + 1), Math.min(20000, 800 * 2 ** tries)) }
  }
  ready() { return this.blend.value > 0 }
  ok(now: number) { return now - this.blend.newest() < 5 }
  sources(now: number) { return this.blend.fresh(now) }
  read(now: number) {
    const v = this.raw = this.blend.read(now)
    if (!this.out) { this.out = v; this.last = now; this.speed = new Speed(v, this.coin === 'btc' ? 2.5e-5 : 4e-5); this.sec = now }
    this.out += (v - this.out) * (1 - Math.exp(-(now - this.last) / SMOOTH)); this.last = now
    if (now - this.sec >= 1) { this.speed!.second(this.out); this.sec = now - this.sec > 3 ? now : this.sec + 1 }
    this.past.push([now, this.out]); while (this.past.length > 1 && this.past[1][0] <= now - 1) this.past.shift()
    this.moved = this.out - this.past[0][1]; return this.out
  }
  private past: [number, number][] = [] // the line over the last second
  aim() { return aimed(this.coin === 'btc' ? 'btc' : 'sol', this.out, this.raw, this.vol(), this.moved) }
  vol() { return this.speed?.vol ?? 0 }
  stop() { this.dead = true; for (const w of this.socks) w.close() }
}

/** A made-up current. Same seed, same waves: the daily dive uses the date as its seed. */
export class SimFeed implements Feed {
  live = false; coin: Coin | 'daily'; start: number
  private r: () => number; private p: number; private n = 0; private prev: number; private mood = 1; private base: number
  constructor(coin: Coin | 'daily', seed: number, at = wall()) {
    this.coin = coin; this.start = at; this.r = rng(seed); this.p = this.prev = coin === 'btc' ? 64000 : 100; this.base = this.p * (coin === 'btc' ? 2.5e-5 : 5e-5)
  }
  private tick() {
    const g = Math.sqrt(-2 * Math.log(1 - this.r())) * Math.cos(2 * Math.PI * this.r())
    if (this.n % 40 === 0) this.mood = Math.min(1.7, Math.max(0.55, this.mood * Math.exp((this.r() - 0.5) * 0.7)))
    this.prev = this.p; this.p += g * this.base * this.mood * Math.sqrt(0.05); this.n++
  }
  ready() { return true }
  ok() { return true }
  sources() { return 0 }
  read(now: number) {
    const f = Math.max(0, (now - this.start) / 0.05)
    while (this.n < f) this.tick()
    return this.now = this.prev + (this.p - this.prev) * Math.min(1, Math.max(0, f - this.n + 1))
  }
  private now = 0
  aim(): Aim { return { at: [this.now], vol: this.base } }
  vol() { return this.base }
  stop() {}
}
