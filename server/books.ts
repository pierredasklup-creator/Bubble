/** Talks to the ledger in the database (server/schema.sql). */
export interface Player { id: string; name: string; bal: number; gift: number; free: number; address: string | null; last_sig: string | null; adult: boolean; limit: number; next_limit: number | null; break_until: number | null; down: number; v: number; moves: { kind: 'in' | 'out'; n: number; at: number; to: string; state: string; sig?: string }[] }
export interface Out { id: string; player: string; amount: number; address: string; state: 'queued' | 'sending'; sig: string | null; tx: string | null; last_valid: number | null; tries: number }
export type No = { no: string }
export type Money = { bal: number; v: number }
export class Books {
  private url: string; private open: string; private key: string
  constructor(url: string, open: string, key: string) { this.url = url; this.open = open; this.key = key }
  private async call<T>(fn: string, args: object, tries = 1): Promise<T> {
    for (let n = 1; ; n++) try {
      const r = await fetch(`${this.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: this.open, 'content-type': 'application/json' }, body: JSON.stringify({ key: this.key, ...args }), signal: AbortSignal.timeout(8000) })
      const text = await r.text(); if (!r.ok) throw new Error(`${fn} ${r.status} ${text.slice(0, 200)}`); return text ? JSON.parse(text) : null as T
    } catch (e) { if (n >= tries) throw e; await new Promise(r => setTimeout(r, 250 * 2 ** n)) }
  }
  join(code: string, id: string, name: string, net: string, gift: number, make: boolean) { return this.call<Player | null>('h_join', { code, id_: id, name_: name, net_: net, gift_: gift, make }) }
  me(p: string) { return this.call<Player>('h_me', { p }, 3) }
  set(p: string, what: object) { return this.call<Player>('h_set', { p, what }) }
  bet(p: string, bet: string, coin: string, stake: number, x: number, legs: number, info: object) { return this.call<Money | No>('h_bet', { p, bet, coin_: coin, stake_: stake, x_: x, legs_: legs, info_: info }) }
  /** safe to repeat: a bet can only end once */
  end(bet: string, state: string, pay: number) { return this.call<Money>('h_end', { bet, state_: state, pay_: pay }, 6) }
  stale() { return this.call<number>('h_stale', {}) }
  deposit(p: string, sig: string, amount: number) { return this.call<boolean>('h_deposit', { p, sig, amount }, 3) }
  take(p: string, id: string, amount: number, to: string, dayMax: number, reviewOver: number) { return this.call<Player | No>('h_take', { p, id_: id, amount_: amount, to_: to, day_max: dayMax, review_over: reviewOver }, 3) }
  outNext(net: string) { return this.call<Out | null>('h_out_next', { net_: net }) }
  outMark(id: string, from: string, to: string, sig: string | null, tx: string | null, valid: number | null) { return this.call<boolean>('h_out_mark', { id_: id, from_: from, to_state: to, sig_: sig, tx_: tx, valid }, 4) }
  reviews(net: string) { return this.call<object[]>('h_reviews', { net_: net }) }
  /** safe to repeat: only the first answer counts */
  decide(net: string, id: string, yes: boolean) { return this.call<boolean>('h_decide', { net_: net, id_: id, yes }) }
  all(net: string) { return this.call<{ players: number; owed: number; balances: number; off: number; risk: number; leaving: number; staked: number; paid: number }>('h_books', { net_: net }) }
}
