import type { Save } from './store'
export interface Skin { id: string; name: string; body: [string, string, string]; spike: string; tip: string; n: number; len: number; shape: 'needle' | 'cone' | 'petal' | 'stub'; extra?: 'fins' | 'flower' | 'horn' | 'crown' | 'shades' | 'halo' | 'arms' | 'snout'; goal: Goal }
export interface Goal { text: string; have: (s: Save) => number; need: number }
const g = (text: string, need: number, have: Goal['have']): Goal => ({ text, need, have })
const free = g('yours from the start', 0, () => 0)
export const SKINS: Skin[] = [
  { id: 'pin', name: 'pin', body: ['#d9b8ff', '#8b3dff', '#4a12b8'], spike: '#7a2bff', tip: '#e9d6ff', n: 17, len: .62, shape: 'needle', goal: free },
  { id: 'puff', name: 'puff', body: ['#fff3b0', '#ffc531', '#e07b00'], spike: '#ffab1a', tip: '#fff6cf', n: 13, len: .3, shape: 'cone', extra: 'fins', goal: g('pop 10 bubbles', 10, s => s.stats.pops) },
  { id: 'spike', name: 'spike', body: ['#c9ffd9', '#23cf7c', '#077a4c'], spike: '#eafff2', tip: '#ffffff', n: 20, len: .28, shape: 'needle', extra: 'flower', goal: g('pop a string of 2', 1, s => s.stats.strings) },
  { id: 'twinkle', name: 'twinkle', body: ['#ffd9e8', '#ff6b9d', '#c4205f'], spike: '#ff6b9d', tip: '#ffc4da', n: 5, len: .95, shape: 'petal', goal: g('pop a 10x or higher', 10, s => s.stats.best) },
  { id: 'narwin', name: 'narwin', body: ['#d5f3ff', '#44b4ff', '#1259c9'], spike: '#44b4ff', tip: '#d5f3ff', n: 0, len: 0, shape: 'stub', extra: 'horn', goal: g('finish a daily dive', 1, s => s.stats.dives) },
  { id: 'prickle', name: 'prickle', body: ['#ffe9d2', '#e7a26b', '#a05a2c'], spike: '#7b4a2d', tip: '#d99b6b', n: 24, len: .42, shape: 'cone', extra: 'snout', goal: g('5 pops in a row', 5, s => s.stats.bestStreak) },
  { id: 'cool', name: 'cool pin', body: ['#b8c4ff', '#4a45e8', '#1b1484'], spike: '#3a34d6', tip: '#aab4ff', n: 17, len: .62, shape: 'needle', extra: 'shades', goal: g('pop 100 bubbles', 100, s => s.stats.pops) },
  { id: 'boo', name: 'boo', body: ['#ffffff', '#dcd6ff', '#9d8fe0'], spike: '#e9e4ff', tip: '#ffffff', n: 11, len: .4, shape: 'stub', extra: 'halo', goal: g('pop a string of 3', 3, s => s.stats.longString) },
  { id: 'king', name: 'king pin', body: ['#fff6c2', '#ffc93c', '#b06a00'], spike: '#ffd65c', tip: '#fffbe0', n: 17, len: .66, shape: 'needle', extra: 'crown', goal: g('pop a 100x or higher', 100, s => s.stats.best) },
]
export interface Trail { id: string; name: string; stops: string[]; goal: Goal }
export const TRAILS: Trail[] = [
  { id: 'mint', name: 'mint', stops: ['#8a3dff', '#4d7dff', '#3dffa5'], goal: free },
  { id: 'sherbet', name: 'sherbet', stops: ['#ff4f9a', '#ff8a5c', '#ffe066'], goal: g('pop 25 bubbles', 25, s => s.stats.pops) },
  { id: 'ice', name: 'ice', stops: ['#2b5bff', '#46c8ff', '#f0fdff'], goal: g('sign in with a wallet', 1, s => s.wallet ? 1 : 0) },
  { id: 'rainbow', name: 'rainbow', stops: ['#ff5c80', '#ffc93c', '#3dffa5', '#46c8ff', '#b07bff'], goal: g('pop a 50x or higher', 50, s => s.stats.best) },
  { id: 'gold', name: 'gold', stops: ['#a85c00', '#ffc93c', '#fffbe0'], goal: g('500 season points', 500, s => s.season.hits.reduce((a, b) => a + b, 0)) },
]
export const POPS = [
  { id: 'drops', name: 'drops', goal: free },
  { id: 'stars', name: 'stars', goal: g('3 pops in a row', 3, s => s.stats.bestStreak) },
  { id: 'hearts', name: 'hearts', goal: g('pop 50 bubbles', 50, s => s.stats.pops) },
  { id: 'confetti', name: 'confetti', goal: g('share a replay', 1, s => s.stats.replays) },
]
export const skin = (id: string) => SKINS.find(s => s.id === id) ?? SKINS[0]
export const trail = (id: string) => TRAILS.find(s => s.id === id) ?? TRAILS[0]
/** Anything newly earned since last time. */
export const earned = (s: Save) => [...SKINS, ...TRAILS, ...POPS].filter(l => !s.owned.includes(l.id) && l.goal.have(s) >= l.goal.need)
