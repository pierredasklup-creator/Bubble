/** The desk: where the owner looks at large withdrawals and says yes or no. Only for who has ADMIN_KEY. */
import { createHash, timingSafeEqual } from 'node:crypto'
import { UUID, type Settings } from './house.ts'

export interface Answer { status: number; body: object; /** sending what was approved, may outlive the answer */ after?: Promise<unknown> }
const hash = (s: string) => createHash('sha256').update(s).digest()
export function desk(s: Settings, key = '') {
  const wrong = new Map<string, number[]>(), lock = hash(key)
  return async (method: string, auth: string, text: string, ip: string): Promise<Answer> => {
    if (method !== 'POST') return { status: 405, body: { no: 'post only' } }
    if (key.length < 32) return { status: 503, body: { no: 'ADMIN_KEY is not set, or shorter than 32 characters' } }
    const bad = (wrong.get(ip) ?? []).filter(t => Date.now() - t < 6e5); if (bad.length >= 10) return { status: 429, body: { no: 'too many wrong keys, try again in ten minutes' } }
    if (!timingSafeEqual(hash(auth.replace(/^Bearer /, '')), lock)) { wrong.set(ip, [...bad, Date.now()]); return { status: 401, body: { no: 'that is not the key' } } }
    let d: any; try { d = JSON.parse(text) } catch { return { status: 400, body: { no: 'not readable' } } }
    let after: Promise<unknown> | undefined, done: boolean | undefined
    if (d?.do === 'yes' || d?.do === 'no') {
      if (!UUID.test(String(d.id))) return { status: 400, body: { no: 'no such withdrawal' } }
      done = await s.books.decide(s.net, d.id, d.do === 'yes')
      if (done) console.log(`desk: ${d.do} to withdrawal ${d.id}`)
    }
    // also pushes along anything that got stuck, for when nobody is playing
    if (s.chain) after = s.chain.payOut(s.net).catch(e => console.error('payout', String(e).slice(0, 200)))
    const [list, books, vault] = await Promise.all([s.books.reviews(s.net), s.books.all(s.net), s.chain ? s.chain.vaultBalance().catch(() => null) : null])
    return { status: 200, body: { done, net: s.net, list, books, vault: { address: s.chain?.vault.address ?? null, have: vault }, dayMax: s.dayMax, reviewOver: s.reviewOver }, after }
  }
}
