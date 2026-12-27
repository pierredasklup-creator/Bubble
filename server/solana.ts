/** The little bit of Solana the house needs, without any packages: keys, one kind of transaction (a plain transfer), and questions to a node. */
import { createPrivateKey, createPublicKey, sign } from 'node:crypto'
const ABC = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
export function b58(b: Uint8Array) { let n = BigInt('0x' + (Buffer.from(b).toString('hex') || '0')), s = ''; for (; n > 0n; n /= 58n) s = ABC[Number(n % 58n)] + s; for (const x of b) { if (x) break; s = '1' + s } return s }
export function un58(s: string) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) return null
  let n = 0n; for (const c of s) n = n * 58n + BigInt(ABC.indexOf(c)); if (n >> 256n) return null
  const b = Buffer.from(n.toString(16).padStart(64, '0'), 'hex'); return b58(b) === s ? b : null
}
const P = 2n ** 255n - 19n, pow = (a: bigint, e: bigint) => { let r = 1n; for (a %= P; e; e >>= 1n, a = a * a % P) if (e & 1n) r = r * a % P; return r }, D = (P - 121665n) * pow(121666n, P - 2n) % P
/** Is it the address of somebody who can hold a key? Programs and token accounts are not: SOL sent there can be lost. */
export function isWallet(a: string) {
  const b = un58(a); if (!b) return false; const y = BigInt('0x' + Buffer.from(b).reverse().toString('hex')) & (2n ** 255n - 1n); if (y >= P || y < 2n) return false
  const x2 = (y * y - 1n + P) % P * pow(D * y % P * y + 1n, P - 2n) % P; return pow(x2, (P - 1n) / 2n) === 1n
}
export interface Key { address: string; raw: Buffer; sign(m: Uint8Array): Buffer }
export function keyFrom(seed: Buffer): Key {
  const k = createPrivateKey({ key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed]), format: 'der', type: 'pkcs8' }), raw = createPublicKey(k).export({ format: 'der', type: 'spki' }).subarray(-32)
  return { address: b58(raw), raw, sign: m => sign(null, m, k) }
}
/** A signed transfer, ready to send, and its signature. */
export function transfer(from: Key, to: string, lamports: number, blockhash: string) {
  if (!Number.isSafeInteger(lamports) || lamports <= 0) throw new Error('bad amount'); const dest = un58(to), hash = un58(blockhash); if (!dest || !hash || dest.equals(from.raw)) throw new Error('bad address')
  const data = Buffer.alloc(12); data.writeUInt32LE(2); data.writeBigUInt64LE(BigInt(lamports), 4)
  const msg = Buffer.concat([Buffer.from([1, 0, 1, 3]), from.raw, dest, Buffer.alloc(32), hash, Buffer.from([1, 2, 2, 0, 1, 12]), data]), sig = from.sign(msg)
  return { sig: b58(sig), raw: Buffer.concat([Buffer.from([1]), sig, msg]).toString('base64') }
}
export class Node {
  private url: string; constructor(url: string) { this.url = url }
  async ask<T>(method: string, params: unknown[]): Promise<T> {
    for (let n = 1; ; n++) {
      const r = await fetch(this.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(10000) })
      if (r.status === 429 && n < 4) { await new Promise(q => setTimeout(q, 700 * n)); continue }
      const j: any = await r.json().catch(() => ({ error: { message: `status ${r.status}` } })); if (j.error) throw new Error(`${method}: ${j.error.message}`); return j.result
    }
  }
  async balance(a: string) { return (await this.ask<{ value: number }>('getBalance', [a, { commitment: 'finalized' }])).value }
  async block(commitment: string) { return (await this.ask<{ value: { blockhash: string; lastValidBlockHeight: number } }>('getLatestBlockhash', [{ commitment }])).value }
  height() { return this.ask<number>('getBlockHeight', [{ commitment: 'finalized' }]) }
  async status(sig: string) { return (await this.ask<{ value: ({ err: unknown; confirmationStatus: string } | null)[] }>('getSignatureStatuses', [[sig], { searchTransactionHistory: true }])).value[0] }
  send(raw: string, skipPreflight = false) { return this.ask<string>('sendTransaction', [raw, { encoding: 'base64', skipPreflight, maxRetries: 3 }]) }
}
