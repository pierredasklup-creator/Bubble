export interface Save {
  name: string; coins: number; stake: number; skin: string; trail: string; pop: string; owned: string[]; seen: string[]
  stats: { pops: number; bets: number; best: number; streak: number; bestStreak: number; strings: number; longString: number; won: number; staked: number; dives: number; replays: number; refills: number }
  season: { week: number; hits: number[] }; daily: { day: string; score: number; left: number }; muted: boolean; calm: boolean
  day: { day: string; net: number }; limit: number; coin: 'sol' | 'btc'; met: boolean; strung: boolean; wallet: string
}
const KEY = 'blubb-2'
export const START = 500
const A = ['sleepy', 'salty', 'wobbly', 'tiny', 'fizzy', 'cosmic', 'soggy', 'loud', 'shy', 'crispy', 'dizzy', 'lucky', 'grumpy', 'velvet'], B = ['noodle', 'pickle', 'otter', 'dumpling', 'kelp', 'shrimp', 'waffle', 'clam', 'pebble', 'squid', 'olive', 'turnip', 'prawn', 'puddle']
export const anyName = () => `${A[Math.floor(Math.random() * A.length)]} ${B[Math.floor(Math.random() * B.length)]}`
export const today = () => new Date().toISOString().slice(0, 10)
/** Weeks start on monday, 00:00 UTC. */
export const week = (t = Date.now()) => Math.floor((t / 864e5 + 3) / 7)
export const weekEnds = () => (week() + 1) * 7 * 864e5 - 3 * 864e5
const fresh = (): Save => ({
  name: anyName(), coins: START, stake: 10, skin: 'pin', trail: 'mint', pop: 'drops', owned: ['pin', 'mint', 'drops'], seen: [],
  stats: { pops: 0, bets: 0, best: 0, streak: 0, bestStreak: 0, strings: 0, longString: 0, won: 0, staked: 0, dives: 0, replays: 0, refills: 0 },
  season: { week: week(), hits: [] }, daily: { day: '', score: 0, left: 0 }, muted: false, calm: false, day: { day: today(), net: 0 }, limit: 0, coin: 'sol', met: false, strung: false, wallet: '',
})
let s: Save
try { const raw = JSON.parse(localStorage.getItem(KEY) || 'null'), f = fresh(); s = raw ? { ...f, ...raw, stats: { ...f.stats, ...raw.stats } } : f } catch { s = fresh() }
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
/** Play dollars, always whole cents. Winnings round down, like the multipliers. */
export const cents = (n: number) => Math.round(n * 100) / 100
export const floorCents = (n: number) => Math.floor(n * 100 + 1e-6) / 100
export const usd = (n: number) => { const c = Math.round(n * 100), whole = c % 100 === 0; return '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }) }
