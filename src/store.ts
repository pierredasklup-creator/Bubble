export interface Move { kind: 'in' | 'out'; n: number; to: string; at: number }
export interface Save {
  name: string; coins: number; stake: number; skin: string; trail: string; pop: string; owned: string[]; seen: string[]
  stats: { pops: number; bets: number; best: number; streak: number; bestStreak: number; strings: number; longString: number; won: number; staked: number; dives: number; replays: number; refills: number }
  season: { week: number; hits: number[] }; daily: { day: string; score: number; left: number }; muted: boolean; calm: boolean
  day: { day: string; net: number }; limit: number; moves: Move[]; solPx: number; coin: 'sol' | 'btc'; met: boolean; strung: boolean
}
const KEY = 'blubb-3', OLD = 'blubb-2'
/** Money is counted in lamports, whole numbers only: a billion of them are one SOL. */
export const SOL = 1e9
export const START = 8_300_000_000
const A = ['sleepy', 'salty', 'wobbly', 'tiny', 'fizzy', 'cosmic', 'soggy', 'loud', 'shy', 'crispy', 'dizzy', 'lucky', 'grumpy', 'velvet'], B = ['noodle', 'pickle', 'otter', 'dumpling', 'kelp', 'shrimp', 'waffle', 'clam', 'pebble', 'squid', 'olive', 'turnip', 'prawn', 'puddle']
export const anyName = () => `${A[Math.floor(Math.random() * A.length)]} ${B[Math.floor(Math.random() * B.length)]}`
export const today = () => new Date().toISOString().slice(0, 10)
/** Weeks start on monday, 00:00 UTC. */
export const week = (t = Date.now()) => Math.floor((t / 864e5 + 3) / 7)
export const weekEnds = () => (week() + 1) * 7 * 864e5 - 3 * 864e5
const fresh = (): Save => ({
  name: anyName(), coins: START, stake: SOL / 1000, skin: 'pin', trail: 'mint', pop: 'drops', owned: ['pin', 'mint', 'drops'], seen: [],
  stats: { pops: 0, bets: 0, best: 0, streak: 0, bestStreak: 0, strings: 0, longString: 0, won: 0, staked: 0, dives: 0, replays: 0, refills: 0 },
  season: { week: week(), hits: [] }, daily: { day: '', score: 0, left: 0 }, muted: false, calm: false, day: { day: today(), net: 0 }, limit: 0, moves: [], solPx: 0, coin: 'sol', met: false, strung: false,
})
let s: Save
try {
  const f = fresh(), raw = JSON.parse(localStorage.getItem(KEY) || 'null'), old = raw ? null : JSON.parse(localStorage.getItem(OLD) || 'null')
  s = raw ? { ...f, ...raw, stats: { ...f.stats, ...raw.stats } } : f
  // from the days of play dollars: your name, looks and season stay, the money starts over
  if (old) { for (const k of ['name', 'skin', 'trail', 'pop', 'owned', 'season', 'daily', 'muted', 'calm', 'coin', 'met', 'strung'] as const) if (old[k] !== undefined) (s as any)[k] = old[k]; s.stats = { ...f.stats, ...old.stats, won: 0, staked: 0, refills: 0 } }
} catch { s = fresh() }
const roll = () => { if (s.season.week !== week()) s.season = { week: week(), hits: [] }; if (s.day.day !== today()) s.day = { day: today(), net: 0 } }
roll()
let timer = 0
export const me = s
export const save = () => { roll(); clearTimeout(timer); timer = window.setTimeout(flush, 200) }
const flush = () => { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private window: play on without saving */ } }
addEventListener('pagehide', flush)
export const points = (hits: number[]) => Math.floor(hits.reduce((a, b) => a + b, 0))
export const keepBest = (hits: number[], x: number) => { hits.push(x); hits.sort((a, b) => b - a); hits.length = Math.min(10, hits.length) }
export const fmt = (n: number) => Math.floor(n).toLocaleString('en-US')
/** 0.001, 8.3, 12.0456. Rounded down, so it never shows more than there is. */
export const sol = (n: number) => { const d = n < SOL / 10 ? 1e5 : 1e4; return (Math.floor(n / SOL * d + 1e-6) / d).toLocaleString('en-US', { maximumFractionDigits: 5 }) }
/** What a win pays, in whole lamports, rounded down. */
export const pays = (stake: number, x: number) => Math.floor(stake * x + 1e-6)
export const dollars = (n: number) => me.solPx ? `$${(n / SOL * me.solPx).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : ''
