/** Deposits and withdrawals through Solana's own transaction engine, behind a stand-in node that can also lose things. usage: PG=… node … test/chain.test.ts */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createHash, randomBytes, randomUUID as uuid } from 'node:crypto'
import { LiteSVM, FailedTransactionMetadata } from 'litesvm'
import web3 from '@solana/web3.js'
import pg from 'pg'
import { fakedb } from './fakedb.ts'
import { Books } from '../server/books.ts'
import { Chain } from '../server/chain.ts'
import { b58 } from '../server/solana.ts'
const PG = process.env.PG!, root = new pg.Pool({ connectionString: PG }), db = fakedb(PG, 8896), books = new Books('http://127.0.0.1:8896', 'x', 'testkey')
await root.query('truncate house.withdrawals, house.bets, house.ledger, house.players')
const svm = new LiteSVM(), log = new Map<string, any>(), old = new Set<string>(); let height = 1000, swallow = 0, hide = 0, sends = 0
const bal = (a: string) => Number(svm.getBalance(new web3.PublicKey(a)) ?? 0n)
function run(raw: string) {
  const tx = web3.Transaction.from(Buffer.from(raw, 'base64')), keys = tx.compileMessage().accountKeys.map(k => k.toBase58()), sig = b58(tx.signature!); if (log.has(sig)) return sig
  if (old.has(tx.recentBlockhash!)) throw new Error('Blockhash not found'); const pre = keys.map(bal), r = svm.sendTransaction(tx); if (r instanceof FailedTransactionMetadata) throw new Error('simulation failed ' + r.err()); log.set(sig, { sig, keys, pre, post: keys.map(bal) }); return sig
}
const rpc: Record<string, (p: any[]) => any> = {
  getBalance: ([a]) => ({ value: bal(a) }), getLatestBlockhash: () => ({ value: { blockhash: svm.latestBlockhash(), lastValidBlockHeight: height + 150 } }), getBlockHeight: () => height,
  sendTransaction: ([raw]) => { sends++; if (swallow > 0) { swallow--; return 'lost' } return run(raw) },
  getSignatureStatuses: ([[s]]) => ({ value: [log.has(s) && !(hide-- > 0) ? { err: null, confirmationStatus: 'finalized' } : null] }),
  getSignaturesForAddress: ([a, o]) => { const all = [...log.values()].filter(t => t.keys.includes(a)).reverse(), i = o.until ? all.findIndex(t => t.sig === o.until) : -1; return (i < 0 ? all : all.slice(0, i)).map(t => ({ signature: t.sig, err: null })) },
  getTransaction: ([s]) => { const t = log.get(s); return t && { meta: { preBalances: t.pre, postBalances: t.post }, transaction: { message: { accountKeys: t.keys.map((pubkey: string) => ({ pubkey })) } } } },
}
const node = createServer(async (q, r) => { let t = ''; for await (const c of q) t += c; const j = JSON.parse(t); try { r.end(JSON.stringify({ result: rpc[j.method](j.params) })) } catch (e: any) { r.end(JSON.stringify({ error: { message: e.message } })) } }).listen(8895)
const chain = new Chain('http://127.0.0.1:8895', randomBytes(32).toString('hex'), books), rich = web3.Keypair.generate(); svm.airdrop(rich.publicKey, 100_000_000_000n)
const pay = (to: string, n: number) => { svm.expireBlockhash(); const tx = new web3.Transaction({ feePayer: rich.publicKey, blockhash: svm.latestBlockhash(), lastValidBlockHeight: 1 }).add(web3.SystemProgram.transfer({ fromPubkey: rich.publicKey, toPubkey: new web3.PublicKey(to), lamports: n })); tx.sign(rich); return run(tx.serialize().toString('base64')) }
const nap = (ms: number) => new Promise(r => setTimeout(r, ms)), player = async () => { const id = uuid(); await books.join(createHash('sha256').update(id).digest('hex'), id, 'x', 'devnet', 0, true); return books.set(id, { address: chain.address(id) }) }
const state = async (w: string) => (await root.query('select state, sig, tries from house.withdrawals where id = $1', [w])).rows[0], again = () => root.query(`update house.withdrawals set touched_at = now() - interval '1 minute'`)
let failed = 0; const test = async (name: string, f: () => Promise<void>) => { try { await f(); console.log('ok  ', name) } catch (e: any) { failed++; console.log('FAIL', name, String(e.stack).split('\n').slice(0, 4).join('\n  ')) } }
const p = await player(), wallet = web3.Keypair.generate().publicKey.toBase58()
await test('a deposit is counted once and swept into the vault', async () => {
  pay(p.address!, 2e9); pay(p.address!, 5e8); assert.deepEqual(await Promise.all([chain.look(p), chain.look(p)]), [2.5e9, 2.5e9]); await nap(200); assert.equal((await books.me(p.id)).bal, 2.5e9); assert.equal(bal(p.address!), 0); assert.equal(bal(chain.vault.address), 2.5e9 - 5000)
  assert.equal(await chain.look(await books.me(p.id)), 0); const forgot = { ...await books.me(p.id), last_sig: null }; assert.equal(await chain.look(forgot), 0); assert.equal((await books.me(p.id)).bal, 2.5e9)
})
await test('somebody else’s deposit is not mine', async () => { const q = await player(); assert.notEqual(q.address, p.address); assert.equal(await chain.look(q), 0) })
await test('a withdrawal arrives, exactly once', async () => {
  const w = uuid(); await books.take(p.id, w, 1e9, wallet, 10e9, 2e9); await Promise.all([chain.payOut('devnet'), new Chain('http://127.0.0.1:8895', chain['seed'], books).payOut('devnet')]); assert.equal((await state(w)).state, 'sent'); assert.equal(bal(wallet), 1e9); await again(); await chain.payOut('devnet'); assert.equal(bal(wallet), 1e9); assert.equal((await books.me(p.id)).bal, 1.5e9)
})
await test('it went out but we crashed before hearing back: not paid twice', async () => {
  const w = uuid(), before = bal(wallet); await books.take(p.id, w, 1e8, wallet, 10e9, 2e9); const o = (await books.outNext('devnet'))!, { transfer } = await import('../server/solana.ts'); svm.expireBlockhash(); const t = transfer(chain.vault, o.address, o.amount, svm.latestBlockhash()); await books.outMark(w, 'queued', 'sending', t.sig, t.raw, height + 150); run(t.raw)
  await again(); await chain.payOut('devnet'); assert.equal((await state(w)).state, 'sent'); assert.equal(bal(wallet) - before, 1e8)
})
await test('a lost transaction is only signed again once the old one can never land', async () => {
  const w = uuid(), before = bal(wallet); svm.expireBlockhash(); await books.take(p.id, w, 1e8, wallet, 10e9, 2e9); swallow = 1; let first = ''; const job = chain.payOut('devnet'); await nap(700); first = (await state(w)).sig; swallow = 99; old.add(svm.latestBlockhash()); height += 100; await nap(1700); assert.equal((await state(w)).state, 'sending'); assert.equal((await state(w)).sig, first); height += 200; await job; swallow = 0
  assert.equal((await state(w)).state, 'queued'); svm.expireBlockhash(); await again(); await chain.payOut('devnet'); const s = await state(w); assert.equal(s.state, 'sent'); assert.notEqual(s.sig, first); assert.equal(bal(wallet) - before, 1e8)
})
await test('an empty vault pays nobody, and the withdrawal waits', async () => { const w = uuid(); await books.deposit(p.id, 'made up', 50e9); await books.take(p.id, w, 5e9, wallet, 10e9, 9e9); const n = sends; await chain.payOut('devnet'); assert.equal(sends, n); assert.equal((await state(w)).state, 'queued') })
await test('the books add up', async () => { assert.equal((await books.all('devnet')).off, 0) })
node.close(); node.closeAllConnections(); await db.stop(); await root.end(); process.exit(failed ? 1 : 0)
