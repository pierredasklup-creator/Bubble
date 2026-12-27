/**
 * The maths behind every multiplier.
 *
 * A bubble is an ellipse in (time, price). It pops if the price line touches it.
 * We treat the price as a random walk whose speed is uncertain (a blend of three
 * speeds, so calm spells and sudden jumps are both priced in), and work out the
 * exact chance of touching the ellipse. Nothing in here is random.
 */
export interface Shape { t: number; p: number; rt: number; rp: number } // centre + radii, time in seconds

export const EDGE_ONE = 0.2     // the house keeps 20% on a single bubble
export const EDGE_STRING = 0.22 // and 22% on a string
export const EDGE_FAR = 0.05    // plus up to 5% more on long shots, because rare things are the hardest to measure
/** 0 up to 5x, growing to 1 at 100x. */
const far = (p: number) => Math.min(1, Math.max(0, Math.log(1 / Math.max(p, 1e-9) / 5) / Math.log(20)))
export const MAX_X = 200        // nothing pays more than this, bubble or string
export const MIN_X = 2          // anything likelier than that is too easy to bet on

/**
 * [speed on the way there, speed while inside the bubble's window, weight].
 * Real prices move in bursts and then sit still, so inside a short window they cover
 * less ground than their overall pace suggests. SOL and BTC move differently, so each has its own mix,
 * fitted to recorded prices and checked on recordings the fit never saw, see test/fit.ts.
 */
export type Blend = [number, number, number][]
export const MARKET: Record<'sol' | 'btc', Blend> = {
  sol: [[0.1, 0.05, 0.124], [0.4, 0.15, 0.122], [0.8, 0.3, 0.293], [1.3, 0.5, 0.328], [2.2, 0.9, 0.111], [5, 1.5, 0.022]],
  btc: [[0.1, 0.05, 0.203], [0.4, 0.15, 0.246], [0.8, 0.3, 0.204], [1.3, 0.5, 0.19], [2.2, 0.9, 0.103], [5, 1.5, 0.054]],
}
/**
 * The line is smoothed, so the exchanges are always a moment ahead of it. On recorded prices the line goes on to
 * cover about twice that gap, and moves faster than usual for a while. So odds are worked out from a point LEAD gaps
 * ahead, with the speed widened by the gap. Otherwise, watching an exchange would be free money. See test/jumps.ts.
 */
export const LEAD = 2.4, WIDEN = 2
/** Where the line may be running to (it passes every point on the way), and how fast. */
export interface Aim { at: number[]; vol: number; /** which way a BTC burst is running, 0 for none */ run?: number }
const BURST = 1.2 // on recorded prices, bubbles in front of a BTC burst pop about this much more often than the model says
/** moved: how far the line went in the last second. BTC sits still and then runs in bursts, so right after a move it is faster. */
export const aimed = (coin: 'sol' | 'btc', line: number, raw: number, vol: number, moved: number): Aim => {
  const gap = raw - line, run = coin === 'btc' ? moved : 0
  return { at: [line, line + gap * LEAD / 2, line + gap * LEAD], vol: Math.sqrt(vol * vol + WIDEN * gap * gap + run * run), run: Math.abs(run) > 0.3 * vol ? Math.sign(run) : 0 }
}
/** The chance used for a multiplier: the best one a bubble has from anywhere along the line's way. */
export const likely = (b: Shape, now: number, a: Aim) => Math.min(0.99, Math.max(...a.at.map(p => chance(b, now, p, a.vol))) * (a.run && Math.sign(b.p - a.at[0]) === a.run ? BURST : 1))
export const likelyAll = (legs: Shape[], now: number, a: Aim) => Math.min(0.99, Math.max(...[...new Set(a.at)].map(p => ladder(legs, now, p, a.vol))) * (a.run && Math.sign(legs[0].p - a.at[0]) === a.run ? BURST : 1))
/** The made-up current never sits still, so it gets its own. */
export const WAVES: Blend = [[0.7, 0.7, 0.3], [1, 1, 0.4], [1.35, 1.35, 0.3]]
export let BLEND: Blend = MARKET.sol
export const setBlend = (b: Blend) => { BLEND = b }

const K = 26, KMIN = 0.06, KMAX = 14, DU = 0.05, UTAIL = 5
const kAt = (i: number) => KMIN * (KMAX / KMIN) ** (i / (K - 1))
let table: Float32Array[] | null = null

/** h[k][u]: chance that a unit walk starting u away at the left edge touches the ellipse of half-height k. */
function build() {
  const N = 600, dt = 1 / N, dx = Math.sqrt(3 * dt)
  table = []
  for (let i = 0; i < K; i++) {
    const k = kAt(i), n = Math.ceil((k + UTAIL) / dx) + 2
    let h = new Float64Array(n), g = new Float64Array(n)
    for (let s = N - 1; s >= 0; s--) {
      const z = 2 * (s + 0.5) * dt - 1

      const b = k * Math.sqrt(Math.max(0, 1 - z * z))
      for (let j = 0; j < n; j++) {
        const x = j * dx
        if (x <= b) { g[j] = 1; continue }
        const up = j + 1 < n ? h[j + 1] : 0, dn = h[Math.abs(j - 1)]
        g[j] = (up + 4 * h[j] + dn) / 6
      }
      ;[h, g] = [g, h]
    }
    const m = Math.ceil((k + UTAIL) / DU) + 1, row = new Float32Array(m)
    for (let j = 0; j < m; j++) {
      const f = (j * DU) / dx, a = Math.floor(f)
      row[j] = a + 1 < n ? h[a] + (h[a + 1] - h[a]) * (f - a) : 0
    }
    table.push(row)
  }
}

const PHI = 1 / Math.sqrt(2 * Math.PI)

/** Chance of touching a bubble that has not started yet. vol is price per sqrt(second). */
export function chance(b: Shape, now: number, price: number, vol: number): number {
  if (!table) build()
  const wait = b.t - b.rt - now
  if (wait <= 0) return ladder([b], now, price, vol)
  const W = 2 * b.rt, d0 = Math.abs(price - b.p)
  let total = 0
  for (const [far, m, w] of BLEND) {
    const s = vol * m * Math.sqrt(W), k = b.rp / s, d = d0 / s, sd = Math.sqrt(wait / W) * far / m
    const fk = Math.min(K - 1.001, Math.max(0, (Math.log(k / KMIN) / Math.log(KMAX / KMIN)) * (K - 1)))
    const i = Math.floor(fk), f = fk - i, A = table![i], B = table![i + 1]
    const reach = kAt(i + 1) + UTAIL
    const lo = Math.max(-reach, d - 7 * sd), hi = Math.min(reach, d + 7 * sd)
    if (hi <= lo) continue
    const n = Math.min(600, Math.max(120, Math.ceil((hi - lo) / 0.1))), du = (hi - lo) / n
    let sum = 0
    for (let j = 0; j <= n; j++) {
      const u = lo + j * du, z = (u - d) / sd, au = Math.abs(u) / DU, q = Math.floor(au), r = au - q
      const a = q + 1 < A.length ? A[q] + (A[q + 1] - A[q]) * r : 0
      const c = q + 1 < B.length ? B[q] + (B[q + 1] - B[q]) * r : 0
      sum += (j === 0 || j === n ? 0.5 : 1) * Math.exp(-0.5 * z * z) * (a + (c - a) * f)
    }
    total += w * Math.min(1, (sum * du * PHI) / sd)
  }
  return total
}

/**
 * Chance of touching every bubble in a row, exactly: we push the whole cloud of
 * possible prices forward and only let it climb to the next step through a bubble.
 */
export function ladder(list: Shape[], now: number, price: number, vol: number): number {
  const legs = [...list].sort((a, b) => a.t - b.t)
  const end = Math.max(...legs.map(b => b.t + b.rt)), span = end - now
  if (span <= 0) return 0
  let total = 0
  const small = Math.min(...legs.map(b => b.rp))
  for (const [far, m, w] of BLEND) {
    // one lattice for both speeds: every step moves the cloud by the same distance, only its length in time differs
    const slow = vol * m, fast = vol * far, dx = Math.max(Math.min(small / 7, slow * Math.sqrt(2 * Math.min(...legs.map(b => b.rt))) / 2.2), 6.5 * Math.max(slow, fast) * Math.sqrt(span) / 120)
    const half = Math.ceil((6.5 * Math.max(slow, fast) * Math.sqrt(span) + 2 * small) / dx) + 2, n = 2 * half + 1
    let cloud = legs.map(() => new Float64Array(n)), next = legs.map(() => new Float64Array(n)), won = 0
    cloud[0][half] = 1
    const spread = (v: number) => { // widen the cloud by a variance of v
      const k = Math.ceil(v / (dx * dx / 3) - 1e-9); if (k < 1) return
      const q = v / k / (dx * dx) / 2
      for (let i = 0; i < k; i++) {
        for (let l = 0; l < legs.length; l++) { const a = cloud[l], c = next[l]; for (let j = 1; j < n - 1; j++) c[j] = a[j] + q * (a[j - 1] - 2 * a[j] + a[j + 1]) }
        ;[cloud, next] = [next, cloud]
      }
    }
    let t = now
    legs.forEach((b, l) => {
      const from = Math.max(now, b.t - b.rt), to = b.t + b.rt
      spread(fast * fast * Math.max(0, from - t))
      const len = to - from, v = slow * slow * len, k = Math.max(16, Math.ceil(v / (dx * dx / 3)))
      for (let i = 0; i <= k; i++) {
        if (i) spread(v / k)
        const z = (from + len * i / k - b.t) / b.rt, r = b.rp * Math.sqrt(Math.max(0, 1 - z * z)) + 0.2 * Math.min(dx, slow * Math.sqrt(3 * len / k))
        if (Math.abs(z) >= 1) continue
        const lo = Math.max(0, Math.ceil((b.p - r - price) / dx) + half), hi = Math.min(n - 1, Math.floor((b.p + r - price) / dx) + half)
        for (let j = lo; j <= hi; j++) { if (l + 1 < legs.length) cloud[l + 1][j] += cloud[l][j]; else won += cloud[l][j]; cloud[l][j] = 0 }
      }
      spread(Math.max(0, fast * fast - slow * slow) * len) // the burst that a quiet window held back
      cloud[l].fill(0); t = to
    })
    total += w * won
  }
  return Math.min(1, total)
}

/** On recorded prices, bubbles right next to the line pop more often than the model says (up to 68% where it says 54%). */
const close = (p: number) => Math.min(0.99, p + Math.min(0.16, 0.7 * Math.max(0, p - 0.35)))
/** The same correction for a string: how much more often its bubbles pop than the model says. */
export const nearby = (each: number[]) => each.reduce((a, p) => a * close(p) / Math.max(p, 1e-9), 1)
export const payOne = (p: number) => tidy(Math.min(MAX_X, (1 - EDGE_ONE - EDGE_FAR * far(p)) / Math.max(close(p), 1e-9)))
export const payString = (p: number, near = 1) => tidy(Math.min(MAX_X, (1 - EDGE_STRING - EDGE_FAR * far(p)) / Math.min(0.99, Math.max(p * near, 1e-9))))

/** Round down to something you can read. Always down, so what you see is what you get. */
export const tidy = (x: number) => x >= 100 ? Math.floor(x) : x >= 10 ? Math.floor(x * 10) / 10 : Math.floor(x * 100) / 100
export const showX = (x: number) => x >= 1000 ? `${Math.floor(x).toLocaleString('en-US')}x` : `${x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1).replace(/\.0$/, '') : x.toFixed(2).replace(/0$/, '')}x`

/** Did the line, going straight from one price to the next, touch the bubble? Returns 0..1 along the way, or -1. */
export function touch(b: Shape, t0: number, p0: number, t1: number, p1: number): number {
  const ax = (t0 - b.t) / b.rt, ay = (p0 - b.p) / b.rp, dx = (t1 - t0) / b.rt, dy = (p1 - p0) / b.rp
  const c = ax * ax + ay * ay - 1
  if (c <= 0) return 0
  const a = dx * dx + dy * dy, h = ax * dx + ay * dy, disc = h * h - a * c
  if (a === 0 || disc < 0) return -1
  const s = (-h - Math.sqrt(disc)) / a
  return s >= 0 && s <= 1 ? s : -1
}
