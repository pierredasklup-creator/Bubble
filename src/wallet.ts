/**
 * Wallets. Signing in proves an address is yours by signing a line of text.
 * There is no code in this app that can build, sign or send a transaction.
 */
interface Std { name: string; icon?: string; chains?: readonly string[]; features: Record<string, any>; accounts: readonly { address: string; publicKey: Uint8Array }[] }
export interface Found { name: string; icon: string; connect(): Promise<{ address: string; key: Uint8Array; sign(m: Uint8Array): Promise<Uint8Array> }> }
const std = new Map<string, Std>(), subs = new Set<() => void>()
const reg = (...ws: Std[]) => { for (const w of ws) if (w.features['standard:connect'] && w.features['solana:signMessage'] && w.chains?.some(c => c.startsWith('solana:'))) std.set(w.name, w); subs.forEach(f => f()); return () => {} }
addEventListener('wallet-standard:register-wallet', (e: any) => { try { e.detail({ register: reg }) } catch { /* a broken extension is not our problem */ } })
dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: { register: reg } }))
export const onWallets = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }

export function wallets(): Found[] {
  const w = window as any, list: Found[] = [...std.values()].map(s => ({
    name: s.name, icon: /^data:image\//.test(s.icon ?? '') ? s.icon! : '', connect: async () => {
      const r = await s.features['standard:connect'].connect(), a = r.accounts?.[0] ?? s.accounts[0]; if (!a) throw new Error('no account was shared')
      return { address: a.address, key: new Uint8Array(a.publicKey), sign: async m => (await s.features['solana:signMessage'].signMessage({ account: a, message: m }))[0].signature }
    },
  }))
  const old: [string, any][] = [['Phantom', w.phantom?.solana], ['Solflare', w.solflare?.isSolflare && w.solflare], ['Backpack', w.backpack?.isBackpack && w.backpack]]
  for (const [name, p] of old) if (p && !list.some(l => l.name === name)) list.push({ name, icon: '', connect: async () => { const r = await p.connect(), k = r?.publicKey ?? p.publicKey; return { address: k.toString(), key: k.toBytes(), sign: async m => { const s = await p.signMessage(m, 'utf8'); return s.signature ?? s } } } })
  return list
}
export async function signIn(w: Found) {
  const c = await w.connect(), nonce = [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('')
  const text = `blubb\n\nsign in to keep your name and looks.\nthis moves no money.\n\nsite: ${location.host || 'preview'}\naddress: ${c.address}\ntime: ${new Date().toISOString()}\ncode: ${nonce}`
  const msg = new TextEncoder().encode(text), sig = new Uint8Array(await c.sign(msg))
  if (!await verify(c.key, sig, msg)) throw new Error('that signature does not match the address')
  return c.address
}
async function verify(key: Uint8Array, sig: Uint8Array, msg: Uint8Array) {
  if (key.length !== 32 || sig.length !== 64) return false
  let k: CryptoKey
  try { k = await crypto.subtle.importKey('raw', key as BufferSource, { name: 'Ed25519' }, false, ['verify']) } catch { throw new Error('this browser is too old to check a signature') }
  return crypto.subtle.verify('Ed25519', k, sig as BufferSource, msg as BufferSource)
}
export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`
export const openInPhantom = () => `https://phantom.app/ul/browse/${encodeURIComponent(location.href)}?ref=${encodeURIComponent(location.origin)}`
