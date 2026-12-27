/**
 * Solana. Every player has their own deposit address; what lands there is counted once, then swept into the vault.
 * All keys come from one secret, HOUSE_SEED. It is never logged, never sent and never stored anywhere but the server's settings.
 */
import { createHmac } from 'node:crypto'
import { Node, isWallet, keyFrom, transfer, type Key } from './solana.ts'
import type { Books, Out, Player } from './books.ts'

const FEE = 5000
export class Chain {
  private node: Node; private seed: string; private books: Books; readonly vault: Key; private busy = new Map<string, Promise<number>>(); private sending = false
  constructor(url: string, seed: string, books: Books) { this.node = new Node(url); this.seed = seed; this.books = books; this.vault = this.keys('vault') }
  private keys(path: string) { return keyFrom(createHmac('sha256', Buffer.from(this.seed, 'hex')).update(`blubb/${path}`).digest()) }
  address(player: string) { return this.keys(`deposit/${player}`).address }
  vaultBalance() { return this.node.balance(this.vault.address) }
  static valid = isWallet

  /** Looks for new deposits. Only finalized transactions count. Returns the lamports that were added. */
  look(p: Player) { let j = this.busy.get(p.id); if (!j) { j = this.scan(p).finally(() => this.busy.delete(p.id)); this.busy.set(p.id, j) } return j }
  private async scan(p: Player) {
    const kp = this.keys(`deposit/${p.id}`), me = kp.address, fresh: string[] = []; let before: string | undefined, added = 0
    for (;;) { const page = await this.node.ask<{ signature: string; err: unknown }[]>('getSignaturesForAddress', [me, { until: p.last_sig ?? undefined, before, limit: 200, commitment: 'finalized' }]); fresh.push(...page.filter(s => !s.err).map(s => s.signature)); if (page.length < 200) break; before = page.at(-1)!.signature }
    for (const sig of fresh.reverse()) {
      const tx = await this.node.ask<any>('getTransaction', [sig, { commitment: 'finalized', encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }]); if (!tx?.meta) throw new Error('transaction not readable yet')
      const i = tx.transaction.message.accountKeys.findIndex((k: any) => k.pubkey === me), n = i < 0 ? 0 : tx.meta.postBalances[i] - tx.meta.preBalances[i]
      if (n > 0 && await this.books.deposit(p.id, sig, n)) added += n
      await this.books.set(p.id, { last_sig: sig }); p.last_sig = sig // only after it is on the books
    }
    void this.sweep(kp).catch(e => console.error('sweep', String(e).slice(0, 160)))
    return added
  }
  private async sweep(from: Key) {
    const have = await this.node.balance(from.address); if (have < 1_000_000) return
    await this.node.send(transfer(from, this.vault.address, have - FEE, (await this.node.block('finalized')).blockhash).raw)
  }

  /** Pays what is waiting. A transaction is written down before it is sent, so a crash can never make it go out twice. */
  async payOut(net: string) {
    if (this.sending) return; this.sending = true
    try { for (let n = 0; n < 10; n++) { const w = await this.books.outNext(net); if (!w) break; await this.pay(w) } } finally { this.sending = false }
  }
  private async pay(w: Out) {
    if (w.state === 'queued') {
      if (await this.vaultBalance() < w.amount + 2_000_000) { console.warn('vault too low for a withdrawal'); return }
      const { blockhash, lastValidBlockHeight } = await this.node.block('confirmed'), { sig, raw } = transfer(this.vault, w.address, w.amount, blockhash)
      if (!await this.books.outMark(w.id, 'queued', 'sending', sig, raw, lastValidBlockHeight)) return
      w = { ...w, state: 'sending', sig, tx: raw, last_valid: lastValidBlockHeight }
    }
    const send = () => this.node.send(w.tx!, true).catch(() => '')
    await send()
    for (let n = 0; n < 12; n++) {
      await new Promise(r => setTimeout(r, 1500))
      const s = await this.node.status(w.sig!)
      if (s?.err) { if (s.confirmationStatus === 'finalized') await this.books.outMark(w.id, 'sending', 'refused', w.sig, w.tx, w.last_valid); return }
      if (s?.confirmationStatus === 'finalized') { await this.books.outMark(w.id, 'sending', 'sent', w.sig, w.tx, w.last_valid); return }
      if (!s) {
        // it can only be signed again once the old one can never land any more, judged by finalized blocks with room to spare
        if (await this.node.height() > w.last_valid! + 60) {
          const again = await this.node.status(w.sig!)
          if (!again) await this.books.outMark(w.id, 'sending', 'queued', null, null, null); return
        }
        await send()
      }
    }
  }
}
