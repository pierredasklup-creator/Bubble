import { setBlend, MARKET, WAVES, likely, likelyAll, ladder, payOne, payString, nearby, touch, EDGE_STRING, MAX_X, MIN_X, tidy } from './odds'
import { Field, SPAN, PX_PER_ROOT, type Bubble } from './field'
import { LiveFeed, SimFeed, rng, type Coin, type Feed } from './feed'
import { me, save, today, week, keepBest, points, pays, SOL } from './store'
import { SKINS } from './looks'

/** The private preview runs in a closed frame: no exchanges, no downloads. */
export const PREVIEW = !!import.meta.env.VITE_PREVIEW
export const now = () => performance.now() / 1000
export const LOCK = 1.2          // a bubble closes this long before the line reaches it
/** How many of the bubbles are there at all, by multiplier: every low one, fewer high ones, and none that would hit the ceiling. */
const kept = (x: number) => x >= MAX_X ? 0 : x >= 40 ? 0.02 : x >= 20 ? 0.05 : x >= 10 ? 0.14 : 1
export const DIVE_SECS = 75, DIVE_TAPS = 12
export interface Who { id: string; name: string; skin: string; bot: boolean }
export interface Ticket { id: number; who: Who; legs: Bubble[]; hit: number; x: number; stake: number; state: 'open' | 'won' | 'lost' | 'cashed' | 'void'; at: number; cash: number; cashAt: number; line?: [number, number][]; mode: Mode }
export type Mode = 'live' | 'dive'
type Ev = { pop: [Bubble, Ticket | null, boolean]; won: [Ticket, number]; lost: [Ticket]; placed: [Ticket]; cashed: [Ticket, number]; voided: [number]; live: []; state: []; dive: [number] ; near: [Ticket] }

const move = (n: number) => { me.coins += n; me.day.net += n }
export class Bus { private m = new Map<string, Function[]>(); on<K extends keyof Ev>(k: K, f: (...a: Ev[K]) => void) { this.m.set(k, [...(this.m.get(k) ?? []), f]) } emit<K extends keyof Ev>(k: K, ...a: Ev[K]) { for (const f of this.m.get(k) ?? []) f(...a) } }
export const bus = new Bus()

interface Bot extends Who { nerve: number; next: number; score: number[] }
const NAMES = ['sir plops', 'mochi', 'brine', 'big gulp', 'tuna turner', 'kelpie', 'gary', 'bloop', 'squish', 'anchovy', 'miso', 'dr. drip']

export class Game {
  mode: Mode = 'live'; feed!: Feed; field!: Field
  line: [number, number][] = []; price = 0; u = 0; tickets: Ticket[] = []; bots: Bot[] = []
  ok = true; paused = 0; waitUntil = 0; combo = 0
  dive = { left: DIVE_TAPS, score: 0, ends: 0, ranked: false }
  private n = 1; private quoted = 0; private last = 0; private began = 0; private r = Math.random
  view = { lo: 0, hi: 0, until: 0 }

  constructor() {
    // Computer players. Their season scores grow through the week from a seed, so they are the same on every visit.
    const r = rng(week() * 77 + 5), gone = ((Date.now() / 864e5 + 3) % 7) / 7
    this.bots = NAMES.map((name, i) => {
      const nerve = r(), score = Array.from({ length: 10 }, () => tidy(1.6 + (r() ** 4) * (12 + nerve * 150) * (0.35 + gone)))
      return { id: `bot${i}`, name, bot: true, skin: SKINS[Math.floor(r() * SKINS.length)].id, nerve, next: 0, score: score.sort((a, b) => b - a) }
    })
    this.live(me.coin)
  }
  get you(): Who { return { id: 'you', name: me.name, skin: me.skin, bot: false } }
  private reset(feed: Feed, seed: number) {
    this.feed?.stop(); this.refundOpen(); this.feed = feed; setBlend(feed.live ? MARKET[me.coin] : WAVES); this.field = new Field(seed, now()); this.line = []; this.price = 0; this.u = 0; this.tickets = []; this.began = now(); this.combo = 0; this.last = 0
    this.bots.forEach(b => b.next = now() + 3 + Math.random() * 8); bus.emit('state')
  }
  live(coin: Coin) { this.dropSpare(); this.mode = 'live'; me.coin = coin; save(); this.reset(PREVIEW ? new SimFeed(coin, Math.random() * 1e9 | 0) : new LiveFeed(coin), Math.random() * 1e9 | 0) }
  private spare: LiveFeed | null = null
  private dropSpare() { this.spare?.stop(); this.spare = null }
  startDive() {
    this.dropSpare()
    const seed = +today().replaceAll('-', ''), t = now()
    this.mode = 'dive'; this.reset(new SimFeed('daily', seed), seed)
    this.field.t0 = t; this.field.anchor = 100; const ranked = me.daily.day !== today()
    this.dive = { left: DIVE_TAPS, score: 0, ends: t + DIVE_SECS, ranked }
    if (ranked) { me.daily = { day: today(), score: 0, left: 0 }; save() }
    bus.emit('state')
  }
  endDive() {
    const s = Math.round(this.dive.score * 10) / 10
    if (this.dive.ranked) { me.daily = { day: today(), score: s, left: 0 }; me.stats.dives++; save() }
    this.live(me.coin); bus.emit('dive', s)
  }
  /** Real tickets on a line that stopped: everybody gets their stake back. */
  private refundOpen() {
    let back = 0
    for (const t of this.tickets) if (t.state === 'open') { t.state = 'void'; t.at = now(); if (!t.who.bot && t.mode === 'live') { back += t.stake; move(t.stake) } }
    if (back) { save(); bus.emit('voided', back) }
  }

  step() {
    const t = now(), f = this.feed
    if (this.mode === 'live' && f.live && !f.ready(t) && t - this.began > 5) {
      // too slow to connect: play on a practice current, but keep trying, and go live as soon as we can
      const spare = f as LiveFeed; this.feed = new SimFeed(me.coin, 1); this.reset(new SimFeed(me.coin, Math.random() * 1e9 | 0), Math.random() * 1e9 | 0); this.spare = spare; return
    }
    if (this.spare?.ready() && this.spare.ok(t) && this.mode === 'live') { const s = this.spare; this.spare = null; this.reset(s, Math.random() * 1e9 | 0); bus.emit('live'); return }
    if (!f.ready(t)) return
    const ok = f.ok(t), slept = this.last && t - this.last > 3
    if (!ok || slept) {
      if (this.ok || slept) { this.ok = false; this.refundOpen(); bus.emit('state') }
      this.last = t; if (!ok) { this.line.push([t, this.price]); return }
    }
    if (!this.ok) { this.ok = true; bus.emit('state') }
    this.last = t
    const was = this.line.at(-1), p = f.read(t); this.price = p
    // Zoom follows how fast the market moves. New columns take the new zoom, bubbles already out there never change.
    const want = f.vol() / PX_PER_ROOT
    if (!this.u || Math.abs(Math.log(want / this.u)) > 0.22) this.u = want
    this.line.push([t, p]); if (this.line.length > 9000) this.line.splice(0, 3000)
    if (this.view.until) this.field.fill(t, Math.max(this.view.until, t + 14), p, this.view.lo, this.view.hi, this.u)
    if (was) this.settle(was[0], was[1], t, p)
    if (t - this.quoted > 0.2) { this.quoted = t; this.quote(t) }
    this.runBots(t)
    if (this.mode === 'dive' && (t > this.dive.ends || !this.dive.left) && !this.tickets.some(k => k.state === 'open' && !k.who.bot)) this.endDive()
  }
  private quote(t: number) {
    const aim = this.feed.aim()
    const taken = new Set(this.tickets.flatMap(k => k.state === 'open' ? k.legs : []))
    for (const b of this.field.all()) if (!b.gone && b.t - b.rt - t > 0) { b.chance = likely(b, t, aim); b.x = payOne(b.chance)
      if (this.mode !== 'live' || b.mine) continue // the daily dive stays whole, so it is the same for everybody
      if (b.asleep) b.asleep = b.seed >= kept(b.x * 1.15)
      else if (b.seed >= kept(b.x) && b.hot < 0.1 && !taken.has(b)) b.asleep = true // never one that somebody bet on or is pointing at
    }
    for (const k of this.tickets) if (k.state === 'open' && !k.who.bot && k.legs.length > 1 && k.hit > 0) {
      k.cash = pays(k.stake, k.x * ladder(k.legs.slice(k.hit), t, aim.at.at(-1)!, aim.vol) * (1 - EDGE_STRING)); k.cashAt = t
    }
  }
  /** At the ceiling a bubble would pay less than its odds deserve, so it can't be tapped. */
  open(b: Bubble, t = now()) { return this.ok && !b.gone && !b.asleep && b.x >= MIN_X && b.x < MAX_X && b.t - b.rt - t > LOCK && (this.mode === 'live' || b.t + b.rt < this.dive.ends) }
  /** Always worked out fresh, so a multiplier that is a moment old can't be picked off. */
  price4(legs: Bubble[]) { const t = now(), aim = this.feed.aim(); return legs.length === 1 ? payOne(likely(legs[0], t, aim)) : payString(likelyAll(legs, t, aim), nearby(legs.map(b => likely(b, t, aim)))) }
  /** Why a bet can't be placed, or an empty string. */
  why(stake: number) {
    if (this.mode === 'dive') return this.dive.left > 0 ? '' : 'no taps left in this dive'
    if (stake > me.coins) return 'not enough left for that'
    if (me.limit && me.day.net - stake < -me.limit) return 'that would pass your limit for today'
    return ''
  }
  place(legs: Bubble[], stake: number): Ticket | null {
    if (!legs.length || legs.some(b => !this.open(b) || b.mine)) return null
    const x = this.price4(legs); if (x < MIN_X || this.why(stake)) return null
    const dive = this.mode === 'dive'
    if (dive) this.dive.left--
    else { move(-stake); me.stats.staked += stake }
    me.stats.bets++; legs.forEach(b => b.mine = true)
    const k: Ticket = { id: this.n++, who: this.you, legs, hit: 0, x, stake: dive ? 0 : stake, state: 'open', at: now(), cash: 0, cashAt: 0, mode: this.mode }
    this.tickets.push(k); save(); bus.emit('placed', k); return k
  }
  cashOut(k: Ticket) {
    if (k.state !== 'open' || !k.cash || k.mode !== 'live' || !this.ok) return
    k.state = 'cashed'; k.at = now(); k.legs.forEach(b => b.mine = false)
    move(k.cash); me.stats.won += k.cash; save(); bus.emit('cashed', k, k.cash)
  }
  private settle(t0: number, p0: number, t1: number, p1: number) {
    for (const b of this.field.all()) {
      if (b.gone || b.t - b.rt > t1) continue
      const a = b.t + b.rt < t0 ? -1 : touch(b, t0, p0, t1, p1)
      if (a >= 0) { b.gone = 1; b.at = t0 + (t1 - t0) * a; if (!b.asleep) this.popped(b) }
      else if (b.t + b.rt < t1) { b.gone = 2; b.at = t1; this.missed(b) }
    }
    if (this.tickets.length > 60) this.tickets = this.tickets.filter(k => k.state === 'open' || t1 - k.at < 20)
  }
  private popped(b: Bubble) {
    let mine: Ticket | null = null, crowd = false
    for (const k of this.tickets) {
      if (k.state !== 'open' || !k.legs.includes(b)) continue
      k.hit++; if (k.who.bot) crowd = true; else mine = k
      if (k.hit < k.legs.length) continue
      k.state = 'won'; k.at = b.at
      const pay = pays(k.stake, k.x)
      if (k.who.bot) { const bot = this.bots.find(x => x.id === k.who.id)!; if (this.mode === 'live') keepBest(bot.score, k.x) }
      else {
        const s = me.stats; s.pops += k.legs.length; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak); s.best = Math.max(s.best, k.x)
        if (k.legs.length > 1) { s.strings++; s.longString = Math.max(s.longString, k.legs.length) }
        this.combo = s.streak
        if (k.mode === 'dive') this.dive.score += k.x
        else { move(pay); s.won += pay; keepBest(me.season.hits, k.x) }
        k.line = this.line.filter(q => q[0] > b.at - 14); save()
      }
      bus.emit('won', k, pay)
    }
    bus.emit('pop', b, mine, crowd)
  }
  private missed(b: Bubble) {
    for (const k of this.tickets) if (k.state === 'open' && k.legs.includes(b)) {
      k.state = 'lost'; k.at = now()
      if (!k.who.bot) { me.stats.streak = 0; this.combo = 0; k.legs.forEach(l => { if (!l.gone) l.mine = false }); save() }
      bus.emit('lost', k)
    }
  }
  private runBots(t: number) {
    if (this.mode !== 'live') return
    for (const b of this.bots) {
      if (t < b.next) continue
      b.next = t + 8 + Math.random() * 24
      const c = [...this.field.all()].filter(q => this.open(q, t) && !this.tickets.some(k => k.state === 'open' && k.legs.includes(q)) && q.x < 6 + b.nerve * 90 && q.t - t < 14 && q.p > this.view.lo && q.p < this.view.hi)
      const pick = c[Math.floor(this.r() * c.length)]; if (!pick) continue
      this.tickets.push({ id: this.n++, who: b, legs: [pick], hit: 0, x: pick.x, stake: [1, 2, 5][Math.floor(Math.random() * 3)] * SOL / 1000, state: 'open', at: t, cash: 0, cashAt: 0, mode: 'live' })
    }
  }
  table() {
    const rows = this.bots.map(b => ({ who: b as Who, pts: points(b.score) })); rows.push({ who: this.you, pts: points(me.season.hits) })
    return rows.sort((a, b) => b.pts - a.pts || (a.who.bot ? 1 : -1))
  }
}
export { SPAN }
