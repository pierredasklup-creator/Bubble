/** The owner's desk: large withdrawals wait here for a yes or a no. The key stays in this tab and is gone when it closes. */
import '@fontsource-variable/hanken-grotesk/wght.css'
import './desk.css'
import { SOL } from './odds.ts'

interface Row { id: string; state: 'review' | 'queued' | 'sending' | 'sent' | 'refused'; amount: number; to: string; at: number; decided: number | null; sig: string | null; name: string; player: string; joined: number; bal: number; added: number; taken: number; bets: number; staked: number; paid: number; others: number }
interface Data { no?: string; done?: boolean; net: 'devnet' | 'mainnet'; list: Row[]; books: { players: number; owed: number; off: number; leaving: number; risk: number; staked: number; paid: number }; vault: { address: string | null; have: number | null }; dayMax: number; reviewOver: number }
type Kid = Node | string | null | false
const h = (tag: string, attrs: Record<string, unknown> = {}, ...kids: Kid[]) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener); else if (v !== false && v != null) e.setAttribute(k, String(v)); e.append(...kids.filter(k => k !== null && k !== false) as (Node | string)[]); return e }
const sol = (n: number) => (n / SOL).toLocaleString('en-US', { maximumFractionDigits: 4 }), when = (t: number) => new Date(t * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }), short = (a: string) => `${a.slice(0, 5)}…${a.slice(-5)}`
const root = document.getElementById('desk')!, KEY = 'blubb-desk'
let key = sessionStorage.getItem(KEY) ?? '', data: Data | null = null, busy = false, word = '', armed = ''

async function ask(what: object) {
  busy = true; draw()
  try {
    const r = await fetch('/api/desk', { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify(what) }), d = await r.json() as Data
    if (r.status === 401) { key = ''; data = null; sessionStorage.removeItem(KEY) }
    if (!r.ok) word = d.no ?? 'the server did not answer, try again'
    else { data = d; sessionStorage.setItem(KEY, key); word = d.done === false ? 'that one was already decided' : '' }
  } catch { word = 'no connection to the server. nothing is sure to have changed, check the list' }
  busy = false; draw()
}
function flags(w: Row) {
  const f: string[] = []
  if (w.others) f.push(`${w.others} other ${w.others === 1 ? 'player' : 'players'} took SOL out to this same address`)
  if (!w.bets) f.push('never made a bet')
  if (w.bets >= 20 && w.paid > w.staked * 1.5) f.push(`won back ${Math.round(w.paid / w.staked * 100)}% of what they bet, far more than usual`)
  if (w.at - w.joined < 86400) f.push('the account was less than a day old')
  return f
}
function card(w: Row, d: Data) {
  const link = (a: string) => `https://explorer.solana.com/address/${a}${d.net === 'devnet' ? '?cluster=devnet' : ''}`, poor = d.vault.have !== null && d.vault.have < w.amount + 2e6, f = flags(w)
  const act = (id: 'yes' | 'no', text: string, sure: string) => { const on = armed === id + w.id; return h('button', { class: `btn ${on ? 'sure' : id}`, disabled: busy || (id === 'yes' && poor), onclick: () => { if (!on) { armed = id + w.id; draw(); return } armed = ''; void ask({ do: id, id: w.id }) } }, on ? sure : text) }
  return h('article', { class: 'card' },
    h('div', { class: 'top' }, h('b', {}, `${sol(w.amount)} SOL`), h('span', {}, `for ${w.name || 'someone without a name'}`), h('span', { class: 'quiet' }, when(w.at))),
    h('div', {}, h('div', { class: 'quiet' }, 'to'), h('a', { href: link(w.to), target: '_blank', rel: 'noreferrer' }, h('code', {}, w.to))),
    h('dl', {}, ...([['added in total', `${sol(w.added)} SOL`], ['taken out before', `${sol(w.taken)} SOL`], ['still in balance', `${sol(w.bal)} SOL`], ['bets', w.bets.toLocaleString('en-US')], ['bet in total', `${sol(w.staked)} SOL`], ['won back', `${sol(w.paid)} SOL`], ['joined', new Date(w.joined * 1000).toLocaleDateString([], { dateStyle: 'medium' })]] as const).map(([a, b]) => h('div', {}, h('dt', {}, a), h('dd', {}, b)))),
    f.length > 0 && h('ul', { class: 'flags' }, ...f.map(t => h('li', {}, t))),
    poor && h('p', { class: 'bad' }, 'the house wallet holds too little to send this. top it up first.'),
    h('div', { class: 'acts' }, act('yes', 'approve', `send ${sol(w.amount)} SOL?`), act('no', 'refuse', 'give it back to their balance?')))
}
function draw() {
  const at = document.activeElement?.id
  if (!data) {
    const box = h('input', { id: 'key', type: 'password', autocomplete: 'current-password', 'aria-label': 'desk key', placeholder: 'desk key', required: true }) as HTMLInputElement
    root.replaceChildren(h('header', {}, h('h1', {}, 'blubb desk')), h('form', { onsubmit: (e: Event) => { e.preventDefault(); key = box.value.trim(); word = ''; void ask({ do: 'list' }) } }, h('p', {}, 'large withdrawals wait here until you approve them.'), box, h('button', { class: 'btn yes', disabled: busy }, busy ? 'one moment' : 'open'), h('p', { class: 'bad', role: 'alert' }, word))); if (!busy) box.focus(); return
  }
  const d = data, wait = d.list.filter(w => w.state === 'review').reverse(), rest = d.list.filter(w => w.state !== 'review'), need = d.books.owed + d.books.leaving, have = d.vault.have
  const says = { queued: 'waiting to be sent', sending: 'on its way', sent: 'sent', refused: 'refused, given back', review: '' }, num = (t: string, n: number | null) => h('div', {}, h('small', {}, t), h('b', { class: n !== null && n < 0 ? 'bad' : '' }, n === null ? '?' : sol(n)))
  const parts: Kid[] = [
    h('header', {}, h('h1', {}, 'blubb desk'), h('span', { class: `net ${d.net === 'mainnet' ? 'real' : ''}` }, d.net === 'mainnet' ? 'real SOL' : 'test SOL'), h('button', { class: 'btn', id: 'again', disabled: busy, onclick: () => ask({ do: 'list' }) }, busy ? 'one moment' : 'refresh'), h('button', { class: 'btn', onclick: () => { key = ''; data = null; word = ''; sessionStorage.removeItem(KEY); draw() } }, 'lock')),
    !!word && h('p', { class: 'warn', role: 'alert' }, word),
    h('section', {}, h('div', { class: 'money' }, num('in the house wallet', have), num('owed to players', d.books.owed), num('leaving now', d.books.leaving), num('house earned', d.books.staked - d.books.paid)),
      have !== null && have < need && h('p', { class: 'warn' }, `the house wallet is ${sol(need - have)} SOL short of what players could take out.`),
      d.books.off > 0 && h('p', { class: 'bad' }, `${d.books.off} balances do not match the ledger. stop withdrawals and look into it.`),
      d.vault.address && h('p', { class: 'quiet' }, 'house wallet ', h('code', {}, d.vault.address))),
    h('section', {}, h('h2', {}, wait.length ? `${wait.length} waiting for you` : 'nothing is waiting'), h('p', { class: 'quiet' }, `anything above ${sol(d.reviewOver)} SOL per player in 24 hours stops here. nobody can take out more than ${sol(d.dayMax)} SOL a day.`), ...wait.map(w => card(w, d))),
    rest.length > 0 && h('section', {}, h('h2', {}, 'on their way and done'), h('ol', { class: 'log' }, ...rest.map(w => h('li', {}, h('b', {}, `${sol(w.amount)} SOL`), h('span', {}, `${w.name || 'no name'}, to ${short(w.to)}`), h('span', { class: 'quiet' }, when(w.at)), h('span', { class: w.state === 'refused' ? 'warn' : '' }, w.sig ? h('a', { href: `https://explorer.solana.com/tx/${w.sig}${d.net === 'devnet' ? '?cluster=devnet' : ''}`, target: '_blank', rel: 'noreferrer' }, says[w.state]) : says[w.state]))))),
  ]
  root.replaceChildren(...parts.filter(k => k !== null && k !== false) as (Node | string)[])
  if (at) document.getElementById(at)?.focus()
}
draw(); if (key) void ask({ do: 'list' })
setInterval(() => { if (data && !busy && !armed && !document.hidden) void ask({ do: 'list' }) }, 20000)
