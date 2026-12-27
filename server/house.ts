/** Players connect here. Everything a browser sends is a request; prices, multipliers, wins and balances are decided on this side. */
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { IncomingMessage, Server } from 'node:http'
import { WebSocketServer, type WebSocket } from 'ws'
import { Books, type Player } from './books.ts'
import { Chain } from './chain.ts'
import { Engine, clock, type Bet, type End, type Price } from './engine.ts'
import { pays, SOL } from '../src/odds.ts'
import type { Coin } from '../src/feed.ts'

export const STAKES = [1, 2, 5].map(n => n * SOL / 1000)
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
/** Places where offering this for money needs a local licence, or is not allowed at all. Used for real SOL only. */
const CLOSED = 'US,GB,FR,NL,DE,ES,IT,BE,PT,DK,SE,PL,CZ,GR,RO,HU,CH,AT,AU,SG,TR,CN,HK,IL,CW,KP,IR,SY,CU,RU,BY,MM'
export interface Settings { net: 'devnet' | 'mainnet'; books: Books; chain: Chain | null; gift: number; licence: string; closed: Set<string>; dayMax: number; reviewOver: number; /** seconds a connection may last, 0 for ever */ life: number; feeds?: (c: Coin) => Price }

export function settings(env: Record<string, string | undefined>, life = 0): Settings {
  const need = (k: string) => { const v = env[k]; if (!v) throw new Error(`${k} is not set`); return v }
  const net = env.SOLANA_NET === 'mainnet' ? 'mainnet' : 'devnet', seed = need('HOUSE_SEED'); if (!/^[0-9a-f]{64}$/.test(seed)) throw new Error('HOUSE_SEED has to be 64 hex characters')
  const licence = env.LICENCE ?? ''; if (net === 'mainnet' && !licence) throw new Error('real SOL needs LICENCE: the name and number of the gambling licence, it is shown to players')
  const books = new Books(need('SUPABASE_URL'), need('SUPABASE_KEY'), need('HOUSE_KEY'))
  return { net, books, licence, life, gift: net === 'devnet' ? 8_300_000_000 : 0, chain: new Chain(env.SOLANA_RPC || (net === 'mainnet' ? need('SOLANA_RPC') : 'https://api.devnet.solana.com'), seed, books), closed: new Set((env.CLOSED_COUNTRIES ?? CLOSED).split(',')), dayMax: Number(env.DAY_MAX_SOL || 10) * SOL, reviewOver: Number(env.REVIEW_OVER_SOL || 2) * SOL }
}

export class House {
  private s: Settings; private engines = new Map<Coin, Engine>(); private joins = new Map<string, number[]>(); private room = { at: 0, left: 0 }; private pending = new Set<Promise<unknown>>()
  private wss = new WebSocketServer({ noServer: true, maxPayload: 4096 }); private closing = false; private timer: ReturnType<typeof setInterval>; private online = 0; private lines = new Map<string, number>()
  /** lets a host that stops idle programs know that a player still has bets running */
  onSession: (done: Promise<void>) => void = () => {}
  constructor(s: Settings) { this.s = s; this.timer = setInterval(() => { if (this.online || !s.life) this.chores() }, 15000) }
  attach(server: Server) {
    server.on('request', (req, res) => { if (req.url === '/api/desk') return; res.setHeader('content-type', 'application/json'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify({ ok: true, net: this.s.net, vault: this.s.chain?.vault.address ?? null })) })
    server.on('upgrade', (req, sock, head) => this.wss.handleUpgrade(req, sock, head, ws => this.meet(ws, req)))
  }
  private chores() { this.track(this.s.books.stale().catch(e => console.error('stale', String(e).slice(0, 200)))); this.payOut() }
  private payOut() { if (this.s.chain) this.track(this.s.chain.payOut(this.s.net).catch(e => console.error('payout', String(e).slice(0, 200)))) }
  private track(p: Promise<unknown>) { this.pending.add(p); void p.finally(() => this.pending.delete(p)) }
  engine(c: Coin) { let e = this.engines.get(c); if (!e) { e = new Engine(c, this.s.feeds?.(c)); this.engines.set(c, e) } return e }
  /** With real SOL, the house only takes a bet it could pay on top of everything it already owes. */
  private async canPay(pay: number) {
    if (this.s.net !== 'mainnet') return true
    if (Date.now() - this.room.at > 10000) { const [have, b] = await Promise.all([this.s.chain!.vaultBalance(), this.s.books.all(this.s.net)]); this.room = { at: Date.now(), left: have - b.owed - b.leaving - b.risk } }
    if (this.room.left < pay) return false; this.room.left -= pay; return true
  }

  private meet(ws: WebSocket, req: IncomingMessage) {
    const head = (k: string) => String(req.headers[k] ?? '').split(',')[0].trim(), ip = head('x-real-ip') || head('x-forwarded-for') || req.socket.remoteAddress || '', land = head('x-vercel-ip-country') || head('cf-ipcountry')
    const real = this.s.net === 'mainnet', shut = real && (!land || this.s.closed.has(land)), until = this.s.life ? clock() + this.s.life : Infinity
    const mine = new Map<string, Engine>(), refs = new Map<string, string>(); let me: Player | null = null, eng: Engine | null = null, coin: Coin = 'sol', joining = false, looked = 0, spent = 0, since = clock(), taking = false, gone = false, free = () => {}
    // one address gets 40 lines, and who says nothing for 15 seconds is hung up on
    const open = this.lines.get(ip) ?? 0; if (open >= 40) { ws.on('error', () => {}); ws.close(1013); return } this.lines.set(ip, open + 1); const mute = setTimeout(() => { if (!me && !joining) ws.terminate() }, 15000)
    this.online++; this.onSession(new Promise<void>(r => { free = r }))
    const say = (m: object) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)) }, no = (why: string) => say({ no: why })
    const maybeFree = () => { if (gone && !mine.size) void Promise.allSettled([...this.pending]).then(() => free()) }
    const onTick = (t: any, c: any[]) => { if (ws.bufferedAmount < 200_000) say(c.length ? { t, c } : { t }); else ws.terminate() }
    const watch = (c: Coin) => { eng?.listeners.delete(onTick); coin = c; eng = this.engine(c); say({ sea: { coin: c, seed: eng.seed, t0: eng.t0, now: clock(), cols: eng.columns(), t: eng.ok ? eng.tick : null } }); eng.listeners.add(onTick) }
    const show = (p: Player) => { me = p; const { last_sig, ...rest } = p; void last_sig; say({ me: rest }) }
    const work: Record<string, (d: any) => Promise<void> | void> = {
      hi: async d => {
        if (joining || me) return; joining = true
        const known = typeof d.code === 'string' && /^[0-9A-HJKMNP-TV-Z]{26}$/.test(d.code) ? d.code as string : '', hash = (c: string) => createHash('sha256').update(c).digest('hex'), name = typeof d.name === 'string' ? d.name.slice(0, 18) : ''
        let code = known, p = known ? await this.s.books.join(hash(known), randomUUID(), name, this.s.net, 0, false) : null
        if (!p) {
          if (known && d.only) { joining = false; say({ badcode: 1 }); return }
          const seen = (this.joins.get(ip) ?? []).filter(t => Date.now() - t < 6e5); if (seen.length >= 10) { joining = false; no('too many new accounts from here, try again in ten minutes'); return } this.joins.set(ip, [...seen, Date.now()])
          code = newCode(); p = await this.s.books.join(hash(code), randomUUID(), name, this.s.net, this.s.gift, true)
        }
        say({ hello: { code, net: this.s.net, shut, licence: this.s.licence, until: until === Infinity ? null : until, now: clock(), dayMax: this.s.dayMax, reviewOver: this.s.reviewOver } }); show(p!); watch(d.coin === 'btc' ? 'btc' : 'sol')
        if (p!.address && this.s.chain) void look()
      },
      coin: d => { if (me && (d === 'sol' || d === 'btc')) watch(d) },
      bet: async d => {
        const id = String(d?.id), ref = randomUUID(); if (!me || !eng || !UUID.test(id) || mine.has(id)) return // the browser's id is only for talking; the books get our own
        const back = (why: string, money: object = {}) => say({ refused: { id, why, ...money } }), e = eng
        if (shut) return back('blubb isn’t open where you are'); if (real && !me.adult) return back('say that you’re 18 or older first, in your account')
        if (this.closing || !STAKES.includes(d.stake) || mine.size >= 25) return back('that’s enough bets at once'); if (d.coin !== coin) return back('that one just closed')
        const legs = e.pick(d.legs, until - 4); if (typeof legs === 'string') return back(legs)
        const x = e.quote(legs); if (!x) return back('too easy, that one is off the table'); if (x < Number(d.x) * 0.92) return back('the price moved, so that one changed')
        mine.set(id, e); let counts = false // held from now on, so nobody slips past the limit while the books are being written
        try {
          if (!await this.canPay(pays(d.stake, x))) return back('the house is full right now, try a smaller one')
          const r = await this.s.books.bet(me.id, ref, coin, d.stake, x, legs.length, { legs, aim: e.tick })
          if ('no' in r) return back(r.no)
          const bet: Bet = { id: ref, stake: d.stake, x, legs, hit: 0, end: (how, pay, at) => this.track(this.settle(ref, how, pay).then(m => say({ end: { id, how, pay, at, ...m } })).finally(() => { mine.delete(id); refs.delete(id); maybeFree() })) }
          counts = true; say({ placed: { id, x, ...r } })
          // the books took too long and the line is already there, or the price stopped meanwhile: the bet never counted
          if (!e.ok || legs[0].t - legs[0].rt <= clock() || this.closing) bet.end('void', d.stake, clock()); else { e.bets.set(ref, bet); refs.set(id, ref) }
        } catch (err) {
          // no answer from the books: whatever they did, undo it. If even that fails, the bet is given back after four minutes.
          console.error('bet', String(err).slice(0, 200)); back('that didn’t get through, nothing was taken'); this.track(this.settle(ref, 'void', 0).then(m => say({ bal: m })).catch(() => {}))
        } finally { if (!counts) { mine.delete(id); maybeFree() } }
      },
      cash: d => { const e = mine.get(String(d?.id)), k = e?.bets.get(refs.get(String(d?.id)) ?? ''); if (!e || !k) return; const pay = e.offer(k); if (!pay) return no('nothing to take yet'); if (pay < Number(d.want) * 0.92) return no('the price moved, look again'); e.cash(k.id, pay) },
      look: () => look(true),
      sync: async () => { if (me) show(await this.s.books.me(me.id)) },
      take: async d => {
        if (!me || !this.s.chain || taking) return; const n = d?.amount, to = String(d?.to).trim(); taking = true
        try {
          if (!UUID.test(String(d?.id)) || !Number.isSafeInteger(n) || n < SOL / 100) return no('the smallest amount is 0.01 SOL')
          if (!Chain.valid(to) || to === me.address || to === this.s.chain.vault.address) return no('that is not a wallet address')
          const r = await this.s.books.take(me.id, d.id, n, to, this.s.dayMax, this.s.reviewOver); if ('no' in r) return no(r.no); show(r); say({ took: { n, wait: r.moves.some(m => m.kind === 'out' && m.state === 'review') } }); this.payOut()
        } finally { taking = false }
      },
      set: async d => {
        if (!me || !d) return; const w: Record<string, unknown> = {}
        if (typeof d.name === 'string') w.name = d.name.slice(0, 18); if (d.adult === true) w.adult = true; if (Number.isSafeInteger(d.limit) && d.limit >= 0) w.limit = d.limit; if ([24, 168, 720, 4320].includes(d.break_hours)) w.break_hours = d.break_hours
        if (Object.keys(w).length) show(await this.s.books.set(me.id, w))
      },
    }
    const look = async (make = false) => {
      if (!me || !this.s.chain || clock() - looked < 4) return; looked = clock()
      if (!me.address) { if (!make || shut || (real && !me.adult)) return; show(await this.s.books.set(me.id, { address: this.s.chain.address(me.id) })) }
      const n = await this.s.chain.look(me).catch(e => { console.error('look', String(e).slice(0, 160)); return 0 }), p = await this.s.books.me(me.id), changed = p.v !== me.v || JSON.stringify(p.moves) !== JSON.stringify(me.moves)
      if (changed) show(p); if (n) say({ came: n })
    }
    ws.on('message', async raw => {
      if (clock() - since > 1) { since = clock(); spent = 0 } if (++spent > 40) { ws.terminate(); return }
      let m: any; try { m = JSON.parse(String(raw)) } catch { return } if (!m || typeof m !== 'object') return
      for (const k of Object.keys(m).slice(0, 1)) if (Object.hasOwn(work, k)) try { await work[k](m[k]) } catch (e) { console.error(k, String(e).slice(0, 200)); joining = false; if (k === 'hi') ws.close(1013); else no('something went wrong on our side, try again') }
    })
    const beat = setInterval(() => { if (clock() > until) ws.close(1012); else ws.ping() }, 5000)
    ws.on('error', () => {}); ws.on('close', () => { gone = true; this.online--; clearTimeout(mute); const n = (this.lines.get(ip) ?? 1) - 1; if (n) this.lines.set(ip, n); else this.lines.delete(ip); clearInterval(beat); eng?.listeners.delete(onTick); maybeFree() })
  }
  /** Writes down how a bet ended, however long that takes. Safe to repeat. */
  private async settle(id: string, how: End, pay: number) { for (let n = 0; ; n++) try { return await this.s.books.end(id, how, pay) } catch (e) { console.error('end', id, how, pay, String(e).slice(0, 120)); if (n > 20) throw e; await new Promise(r => setTimeout(r, 5000)) } }
  /** Takes no new bets, lets the open ones finish, then stops. */
  async close(wait = 25) { this.closing = true; const end = clock() + wait; while (clock() < end && [...this.engines.values()].some(e => e.bets.size)) await new Promise(r => setTimeout(r, 200)); for (const e of this.engines.values()) e.stop(); clearInterval(this.timer); await Promise.allSettled([...this.pending]); for (const c of this.wss.clients) c.close(1012) }
}
/** 130 random bits, in letters and digits that can't be mixed up. */
const newCode = () => { const A = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; return [...randomBytes(26)].map(b => A[b & 31]).join('') }
