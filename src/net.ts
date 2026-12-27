/** The line to the house. With a house, this page only draws and asks: prices, wins and balances come from the server. */
import { aimed, type Aim } from './odds.ts'
import type { Coin, Feed } from './feed.ts'
import type { Field } from './field.ts'

/** Where the house is, or nothing: then the page plays by itself, with made-up money. */
export const HOUSE: string = (import.meta.env.DEV && new URLSearchParams(location.search).get('house')) || (import.meta.env.VITE_HOUSE ?? '')
export interface Me { id: string; bal: number; gift: number; free: number; address: string | null; adult: boolean; limit: number; next_limit: number | null; break_until: number | null; down: number; v: number; moves: { kind: 'in' | 'out'; n: number; at: number; to: string; state: string; sig?: string }[] }
export interface Hello { code: string; net: 'devnet' | 'mainnet'; shut: boolean; licence: string; until: number | null; now: number; dayMax: number; reviewOver: number }
export interface EndMsg { id: string; how: 'won' | 'lost' | 'cashed' | 'void'; pay: number; at: number; bal?: number; v?: number }
type Tick = [t: number, line: number, raw: number, vol: number, moved: number]
export interface Sea { coin: Coin; seed: number; t0: number; now: number; cols: [number, number, number, number][]; t: Tick | null }
const wall = () => performance.now() / 1000
/** The line is drawn this much late, so small hiccups on the way don't show. */
const DELAY = 0.15

/** The house's line. Its corners are kept exactly as they were sent, so a bubble pops here if and only if it popped there. */
export class HouseFeed implements Feed {
  live = true; coin: Coin; start = wall(); private off: number; private queue: (Tick | null)[] = []; private newest: Tick | null = null; private at: Tick | null = null; private heard = wall(); field: Field | null = null; dead = false
  constructor(sea: Sea) { this.coin = sea.coin; this.off = wall() - sea.now + DELAY; if (sea.t) this.push(sea.t) }
  local(server: number) { return server + this.off }
  push(t: Tick | null) { this.heard = wall(); this.queue.push(t); this.newest = t }
  /** the corners that are due by now, in this page's time; null where the line was cut */
  due(now: number) { const out: ([number, number] | null)[] = []; while (this.queue.length && (!this.queue[0] || this.local(this.queue[0][0]) <= now)) { const t = this.queue.shift()!; this.at = t; out.push(t && [this.local(t[0]), t[1]]) } return out }
  ready() { return !!this.at || !!this.queue.length }
  ok() { return !this.dead && !!this.newest && wall() - this.heard < 4 }
  read(now: number) { const a = this.at, b = this.queue[0]; if (!a) return b ? b[1] : 0; if (!b) return a[1]; const x = this.local(a[0]), y = this.local(b[0]); return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (now - x) / (y - x))) }
  aim(): Aim { const t = this.newest ?? this.at; return t ? aimed(this.coin, t[1], t[2], t[3], t[4]) : { at: [0], vol: 1 } }
  vol() { return (this.at ?? this.newest)?.[3] ?? 0 }
  sources() { return 3 }
  stop() { this.dead = true }
}

type On = { hello: Hello; me: Me; sea: Sea; tick: [Tick | null, Sea['cols']]; placed: { id: string; x: number; bal: number; v: number }; refused: { id: string; why: string }; end: EndMsg; no: string; came: number; took: { n: number; wait: boolean }; badcode: 1; bal: { bal: number; v: number }; down: null }
const CODE = 'blubb-code'
const read = () => { try { return localStorage.getItem(CODE) ?? '' } catch { return '' } }
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
export const niceCode = (s: string) => s.replace(/(.{5})(?=.)/g, '$1 ')
export class Link {
  code = read(); hello: Hello | null = null; me: Me | null = null; private ws: WebSocket | null = null; private tries = 0; private on = new Map<string, Function[]>(); private hi: () => object; private off = 0; asleep = false; private trying = ''
  constructor(hi: () => object) { this.hi = hi }
  when<K extends keyof On>(k: K, f: (d: On[K]) => void) { this.on.set(k, [...(this.on.get(k) ?? []), f]) }
  private emit(k: string, d: unknown) { for (const f of this.on.get(k) ?? []) f(d) }
  get up() { return this.ws?.readyState === 1 && !!this.hello }
  /** seconds until the house wants us to come in through a new door */
  get left() { return this.hello?.until ? this.hello.until + this.off - wall() : Infinity }
  open() {
    const old = this.ws; this.ws = null; old?.close(); this.asleep = false; this.hello = null
    const url = /^wss?:/.test(HOUSE) ? HOUSE : location.origin.replace(/^http/, 'ws') + HOUSE, w = this.ws = new WebSocket(url)
    w.onopen = () => w.send(JSON.stringify({ hi: { ...this.hi(), code: this.trying || this.code || undefined, only: !!this.trying } }))
    w.onmessage = e => {
      if (w !== this.ws) return; const m = JSON.parse(e.data)
      if ('t' in m) { this.emit('tick', [m.t, m.c ?? []]); return }
      const k = Object.keys(m)[0], d = m[k]
      if (k === 'hello') { this.tries = 0; this.trying = ''; this.hello = d; this.off = wall() - d.now; this.code = d.code; try { localStorage.setItem(CODE, d.code) } catch { /* private window */ } }
      if (k === 'badcode') this.trying = ''
      if (k === 'me') this.me = d
      this.emit(k, d); if (k === 'badcode') this.open()
    }
    w.onclose = () => { if (w !== this.ws) return; this.ws = null; this.hello = null; this.emit('down', null); if (!this.asleep) setTimeout(() => { if (!this.ws && !this.asleep) this.open() }, Math.min(15000, 400 * 2 ** this.tries++) * (0.7 + Math.random() * 0.6)) }
  }
  sleep() { this.asleep = true; this.ws?.close() }
  send(m: object) { if (this.ws?.readyState !== 1) return false; this.ws.send(JSON.stringify(m)); return true }
  /** come in as somebody else */
  login(code: string) { this.trying = code; this.open() }
}
