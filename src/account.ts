/**
 * The player's account: one balance you play from, so a bet never waits for a transaction.
 * Today it holds TEST SOL only. Nothing here can create, sign or send a transaction, and no
 * deposit address is ever shown, because real SOL sent to a made-up address would be lost.
 */
import { me, save, SOL } from './store'

const ABC = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
/** A Solana address is 32 bytes in base58. */
export function isAddress(s: string) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) return false
  let n = 0n; for (const c of s) n = n * 58n + BigInt(ABC.indexOf(c))
  let bytes = 0; for (; n > 0n; n >>= 8n) bytes++
  for (const c of s) { if (c !== '1') break; bytes++ }
  return bytes === 32
}
/** What somebody typed, in lamports. NaN if it is not a plain amount. */
export function parse(s: string) {
  const m = /^(\d{0,7})(?:[.,](\d{0,9}))?$/.exec(s.trim()); if (!m || !(m[1] || m[2])) return NaN
  return Number(m[1] || 0) * SOL + Number((m[2] || '').padEnd(9, '0'))
}
const note = (kind: 'in' | 'out', n: number, to = '') => { me.moves.unshift({ kind, n, to, at: Date.now() }); me.moves.length = Math.min(me.moves.length, 12); save() }
export const MAX_BALANCE = 1000 * SOL
export function add(n: number) { if (!(n > 0) || me.coins + n > MAX_BALANCE) return 'that is plenty of test SOL already'; me.coins += n; note('in', n); return '' }
/** Why it can't be taken out, or an empty string when it is done. */
export function takeOut(n: number, to: string) {
  if (!Number.isSafeInteger(n) || n <= 0) return 'type how much you want to take out'
  if (n > me.coins) return 'you don’t have that much'
  if (!isAddress(to.trim())) return 'that is not a solana address'
  me.coins -= n; note('out', n, to.trim()); return ''
}
export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`
