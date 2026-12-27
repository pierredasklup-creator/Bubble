/** Plays against the real server code and a real Postgres, with a price we steer. usage: PG=postgres://… node --experimental-strip-types test/house.test.ts */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { randomUUID as uuid } from 'node:crypto'
import pg from 'pg'
import { WebSocket } from 'ws'
import { fakedb } from './fakedb.ts'
import { Books } from '../server/books.ts'
import { House, type Settings } from '../server/house.ts'
import { clock, type Price } from '../server/engine.ts'
import { Field } from '../src/field.ts'
import { aimed, MIN_X } from '../src/odds.ts'
const PG = process.env.PG!, root = new pg.Pool({ connectionString: PG }), db = fakedb(PG, 8899), books = new Books('http://127.0.0.1:8899', 'x', 'testkey')
/** a price that goes where the test wants it */
class Steer implements Price { p = 100; to = 100; raw = 100; moved = 0; good = true; private t = clock(); read(now: number) { this.p += (this.to - this.p) * Math.min(1, (now - this.t) * 6); this.t = now; return this.raw = this.p } ready() { return true } ok() { return this.good } vol() { return 0.005 } aim() { return aimed('sol', this.p, this.p, 0.005, 0) } sources() { return 3 } stop() {} }
await root.query('truncate house.withdrawals, house.bets, house.ledger, house.players'); const steer = { sol: new Steer(), btc: new Steer() }
const base: Settings = { net: 'devnet', books, chain: null, gift: 8_300_000_000, licence: '', closed: new Set(['US']), dayMax: 10e9, reviewOver: 2e9, life: 0, feeds: c => steer[c] }
const house = new House(base), server = createServer(); house.attach(server); await new Promise<void>(r => server.listen(8898, r))
async function join(port = 8898, code?: string, headers = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/api/live`, { headers: { 'x-forwarded-for': uuid(), ...headers } }), got: any[] = []; let wake = () => {}; let field!: Field, tick: any
  ws.on('message', d => { const m = JSON.parse(String(d)); if (m.sea) { field = new Field(m.sea.seed, m.sea.t0); field.served = true; for (const [c, b, u, price] of m.sea.cols) field.cols.set(c, { base: b, u, price, rows: new Map() }); tick = m.sea.t } if ('t' in m) { tick = m.t; for (const [c, b, u, price] of m.c ?? []) field.cols.set(c, { base: b, u, price, rows: new Map() }) } else got.push(m); wake() })
  await new Promise((r, j) => { ws.on('open', r); ws.on('error', j) }); const send = (m: object) => ws.send(JSON.stringify(m)); send({ hi: { code, name: 'tester', coin: 'sol' } })
  const wait = async (k: string, ms = 9000, f = (_: any) => true) => { const end = Date.now() + ms; for (;;) { const i = got.findIndex(m => k in m && f(m[k])); if (i >= 0) return got.splice(i, 1)[0][k]; if (Date.now() > end) throw new Error(`no ${k}, got ${JSON.stringify(got).slice(0, 300)}`); await new Promise<void>(r => { wake = r; setTimeout(r, 100) }) } }
  const hello = await wait('hello'), me = await wait('me'); while (!tick) await new Promise(r => setTimeout(r, 50))
  let seen = 0; const at = () => seen = tick?.[0] ?? seen
  /** a bubble the line will pass at this price in a few seconds */
  const find = (from: number, to: number, side = 0) => { for (const c of [...field.cols.keys()].sort((a, b) => a - b)) for (let r = -9; r <= 9; r++) { const b = field.one(c, r, at()); if (b && b.t - b.rt - at() > from && b.t < at() + to && (side ? (b.p - 100) * side > b.rp * 1.3 : true) && Math.abs(b.p - 100) < 0.05) return b } throw new Error('no bubble') }
  const bet = (b: any | any[], stake = 5e6, x = 1) => { const id = uuid(); send({ bet: { id, coin: 'sol', stake, x, legs: [b].flat().map((q: any) => [q.col, q.row]) } }); return id }
  return { ws, send, wait, hello, me, find, bet, got, at, field: () => field }
}
const row = async (q: string, a: any[] = []) => (await root.query(q, a)).rows[0]
let failed = 0; const only = process.argv[2]
const test = async (name: string, f: () => Promise<void>) => { if (only && !name.includes(only)) return; steer.sol.to = steer.sol.p = 100; steer.sol.good = true; try { await f(); console.log('ok  ', name) } catch (e: any) { failed++; console.log('FAIL', name, '\n    ', String(e.stack).split('\n').slice(0, 5).join('\n     ')) } }

await test('a new player gets test SOL and a code, and the code brings them back', async () => {
  const a = await join(); assert.equal(a.me.bal, 8.3e9); assert.match(a.hello.code, /^[0-9A-Z]{26}$/); assert.equal(a.me.free, 0); a.ws.close()
  const b = await join(8898, a.hello.code); assert.equal(b.me.id, a.me.id); b.ws.close(); assert.equal((await row('select count(*)::int n from house.players where code_hash like $1', [`%${a.hello.code}%`])).n, 0)
})
await test('winning pays what was promised, losing pays nothing', async () => {
  const a = await join(), b = a.find(1.6, 5, 1), id = a.bet(b); const p = await a.wait('placed'); assert.equal(p.bal, 8.295e9); assert.ok(p.x >= MIN_X); steer.sol.to = b.p
  const e = await a.wait('end'); assert.equal(e.id, id); assert.equal(e.how, 'won'); assert.equal(e.pay, Math.floor(5e6 * p.x + 1e-6)); assert.equal(e.bal, 8.295e9 + e.pay)
  steer.sol.to = 100; await new Promise(r => setTimeout(r, 1500)); const c = a.find(1.6, 5, 1); a.bet(c); await a.wait('placed'); steer.sol.to = 99.8; const f = await a.wait('end'); assert.equal(f.how, 'lost'); assert.equal(f.bal, 8.29e9 + e.pay); a.ws.close()
})
await test('a string wins only when all pop, and can be taken early once', async () => {
  const a = await join(), b = a.find(1.6, 4, 1); steer.sol.to = b.p; let c: any; for (let k = b.col + 3; !c && k < b.col + 9; k++) for (let r = -6; r <= 6 && !c; r++) { const q = a.field().one(k, r, a.at()); if (q && Math.abs(q.p - b.p) < 0.03) c = q }
  const id = a.bet([b, c]), p = await a.wait('placed'); const until = Date.now() + 9000; let done: any; await new Promise(r => setTimeout(r, (b.t + b.rt - a.at()) * 1000 + 100)); a.send({ cash: { id, want: 1 } }); a.send({ cash: { id, want: 1 } }); done = await a.wait('end', until - Date.now()); assert.equal(done.how, 'cashed'); assert.ok(done.pay > 0 && done.pay < 5e6 * p.x)
  await new Promise(r => setTimeout(r, 400)); assert.equal(a.got.filter(m => m.end).length, 0); assert.equal(done.bal, 8.295e9 + done.pay); a.ws.close()
})
await test('cheating does not work', async () => {
  const a = await join(), b = a.find(2, 9, 1), bad = async (m: object, why: RegExp) => { a.send({ bet: { id: uuid(), coin: 'sol', stake: 5e6, x: 1, legs: [[b.col, b.row]], ...m } }); assert.match((await a.wait('refused')).why, why) }
  await bad({ stake: 5e9 }, /enough/); await bad({ stake: -5e6 }, /enough/); await bad({ x: 150 }, /price moved/); await bad({ legs: [[b.col - 400, 0]] }, /closed/); await bad({ legs: [[b.col, b.row], [b.col, b.row]] }, /closed/); await bad({ legs: 'x' }, /closed/); await bad({ coin: 'btc' }, /closed/)
  await bad({ legs: [[a.field().colAt(a.at()), 0]] }, /late|closed/); await bad({ legs: [[b.col + 3, 900]] }, /closed|table/)
  const id = a.bet(b); await a.wait('placed'); a.send({ bet: { id, coin: 'sol', stake: 5e6, x: 1, legs: [[b.col, b.row]] } }); await new Promise(r => setTimeout(r, 400)); assert.equal(JSON.stringify(a.got.filter(m => !m.sea)), '[]'); assert.equal((await row(`select count(*)::int n from house.bets where player = $1 and state = 'open'`, [a.me.id])).n, 1); assert.equal(Number((await row('select balance from house.players where id = $1', [a.me.id])).balance), 8.295e9); a.ws.send('{"__proto__":1}'); a.ws.send('garbage'); a.ws.close()
})
await test('two screens cannot spend the same money twice', async () => {
  const a = await join(); await root.query(`select house.move($1, 'test', $2, -8295000000)`, [a.me.id, uuid()]); const s = await Promise.all([join(8898, a.hello.code), join(8898, a.hello.code), join(8898, a.hello.code)]); for (const q of s) q.bet(q.find(2.5, 9))
  await new Promise(r => setTimeout(r, 900)); assert.equal(s.flatMap(q => q.got).filter(m => m.placed).length, 1); assert.equal(s.flatMap(q => q.got).filter(m => m.refused).length, 2); for (const q of [a, ...s]) q.ws.close()
})
await test('hanging up does not save a losing bet', async () => {
  const a = await join(), b = a.find(1.6, 5, 1), id = a.bet(b); await a.wait('placed'); a.ws.close(); steer.sol.to = 99.8; await new Promise(r => setTimeout(r, (b.t + b.rt - a.at()) * 1000 + 600)); assert.equal((await row('select state from house.bets where player = $1', [a.me.id])).state, 'lost')
})
await test('when the price stops, stakes come back', async () => {
  const a = await join(), id = a.bet(a.find(3, 9)); await a.wait('placed'); steer.sol.good = false; const e = await a.wait('end'); assert.equal(e.id, id); assert.equal(e.how, 'void'); assert.equal(e.bal, 8.3e9); a.bet(a.find(3, 9)); assert.match((await a.wait('refused')).why, /waiting/); a.ws.close()
})
await test('the daily limit and a break are kept by the house', async () => {
  const a = await join(); a.send({ set: { limit: 7_000_000 } }); assert.equal((await a.wait('me')).limit, 7e6); a.bet(a.find(3, 9)); await a.wait('placed'); a.bet(a.find(4, 12)); assert.match((await a.wait('refused')).why, /limit/)
  a.send({ set: { limit: 0 } }); const l = await a.wait('me'); assert.equal(l.limit, 7e6); assert.equal(l.next_limit, 0); a.send({ set: { break_hours: 24 } }); assert.ok((await a.wait('me')).break_until); a.bet(a.find(3, 9), 1e6); assert.match((await a.wait('refused')).why, /break/); a.ws.close()
})
await test('money: a deposit counts once, a withdrawal leaves once, welcome SOL stays', async () => {
  const a = await join(), id = a.me.id, T = 'So11111111111111111111111111111111111111112'
  assert.deepEqual(await Promise.all([1, 2, 3].map(() => books.deposit(id, 'sig' + id, 3e9))).then(r => r.sort()), [false, false, true]); assert.equal((await books.me(id)).free, 3e9)
  assert.match((await books.take(id, uuid(), 4e9, T, 10e9, 2e9) as any).no, /welcome/); const w = uuid(); const r = await Promise.all([1, 2, 3].map(() => books.take(id, w, 1e9, T, 10e9, 2e9))); assert.ok(r.every((x: any) => x.free === 2e9)); assert.match((await books.take(id, uuid(), 1.5e9, T, 2e9, 2e9) as any).no, /one day/)
  const o = (await Promise.all([1, 2, 3].map(() => books.outNext('devnet')))).filter(Boolean); assert.equal(o.length, 1); assert.equal(await books.outMark(w, 'queued', 'sending', 's1', 'tx', 5), true); assert.equal(await books.outMark(w, 'queued', 'sending', 's2', 'tx', 5), false); assert.equal(await books.outMark(w, 'sending', 'sent', 's1', 'tx', 5), true); assert.equal(await books.outMark(w, 'sending', 'refused', 's1', 'tx', 5), false); assert.equal((await books.me(id)).free, 2e9)
  const z = uuid(); await books.take(id, z, 1e9, T, 10e9, 2e9); assert.equal(await books.outMark(z, 'queued', 'refused', null, null, null), true); assert.equal((await books.me(id)).free, 2e9); a.ws.close()
})
await test('the database only listens to the house', async () => {
  const thief = new Books('http://127.0.0.1:8899', 'x', 'wrong'); await assert.rejects(thief.all('devnet')); const c = await db.pool.connect(); await assert.rejects(c.query('select * from house.players')); await assert.rejects(c.query('select house.move(gen_random_uuid(), $1, $2, 5)', ['x', 'y'])); c.release()
})
await test('real SOL: closed countries and unconfirmed age are refused', async () => {
  const h2 = new House({ ...base, net: 'mainnet', gift: 0, licence: 'x' }), s2 = createServer(); h2.attach(s2); await new Promise<void>(r => s2.listen(8897, r))
  const us = await join(8897, undefined, { 'x-vercel-ip-country': 'US' }); assert.equal(us.hello.shut, true); assert.equal(us.me.bal, 0); us.bet(us.find(3, 9)); assert.match((await us.wait('refused')).why, /isn’t open/); const none = await join(8897); assert.equal(none.hello.shut, true); const ok = await join(8897, undefined, { 'x-vercel-ip-country': 'CR' }); ok.bet(ok.find(3, 9)); assert.match((await ok.wait('refused')).why, /18/); for (const q of [us, none, ok]) q.ws.close(); await h2.close(0); s2.close()
})
await test('the books add up', async () => { await new Promise(r => setTimeout(r, 300)); const b = await books.all('devnet'); console.log('    ', JSON.stringify(b)); assert.equal(b.off, 0); assert.equal(b.leaving, 0) })
await house.close(0); server.close(); await db.stop(); await root.end(); process.exit(failed ? 1 : 0)
