import type { Shape } from './odds'
/** An endless sea of bubbles. Each spot is decided by a seed, so everybody with the same seed sees the same sea. */
/** Zoom: how many pixels a typical one-second move covers. Higher means smaller bubbles in price, so fewer pops and fewer long shots. */
export const PX_PER_ROOT = 38
export const PPS = 30, CELL = 70, SPAN = CELL / PPS
export interface Bubble extends Shape {
  id: string; col: number; row: number; r: number; u: number; seed: number
  x: number; chance: number; gone: 0 | 1 | 2; at: number; mine: boolean; hot: number; born: number; /** a long shot we leave out, unless the price comes closer */ asleep: boolean; show: number
}
export interface Col { base: number; u: number; price: number; rows: Map<number, Bubble | null> }
const hash = (a: number, b: number, c: number, d: number) => {
  let h = Math.imul(a ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul(b + 0x1656, 0xC2B2AE35) ^ Math.imul(c + 0x27D4, 0x165667B1) ^ Math.imul(d + 7, 0x27D4EB2F)
  h = Math.imul(h ^ h >>> 15, 0x2C1B3C6D); h = Math.imul(h ^ h >>> 12, 0x297A2D39); return ((h ^ h >>> 15) >>> 0) / 4294967296
}
export class Field {
  /** columns come from the server, so none are made here */
  served = false
  cols = new Map<number, Col>()
  seed: number; t0: number
  /** the daily dive pins the sea to one price, so every screen builds the same one */
  anchor = 0
  constructor(seed: number, t0: number) { this.seed = seed; this.t0 = t0 }
  colAt(t: number) { return Math.floor((t - this.t0) / SPAN) }
  /** Make sure every spot on screen between these prices exists. u is price per pixel. */
  fill(now: number, until: number, price: number, lo: number, hi: number, u: number) {
    const from = this.colAt(now), to = this.colAt(until)
    for (let c = from; c <= to; c++) {
      let col = this.cols.get(c)
      if (!col) {
        if (this.served) continue
        const step = u * CELL, prev = this.cols.get(c - 1)
        // keep rows lined up between neighbours when the zoom has not changed
        const base = this.anchor || (prev && prev.u === u ? prev.base : Math.round(price / step) * step)
        this.cols.set(c, col = { base, u, price, rows: new Map() })
      }
      const step = col.u * CELL, a = Math.floor((lo - col.base) / step) - 1, b = Math.min(a + 40, Math.ceil((hi - col.base) / step) + 1)
      for (let r = a; r <= b; r++) if (!col.rows.has(r)) col.rows.set(r, this.make(c, r, col, now))
    }
    for (const c of this.cols.keys()) if (c < from - 8) this.cols.delete(c)
  }
  /** one bubble by its place, or null if that spot is empty */
  one(c: number, row: number, now: number) { const col = this.cols.get(c); return col ? this.make(c, row, col, now) : null }
  private make(c: number, row: number, col: Col, now: number): Bubble | null {
    const h = (n: number) => hash(this.seed, c, row, n)
    if (h(0) < 0.14) return null // room to breathe
    // big ones close to the price, small ones far out: plenty of low multipliers, fewer high ones
    const away = this.anchor ? h(1) * 5 : Math.abs(col.base + (row + 0.5) * CELL * col.u - col.price) / (CELL * col.u) + h(1) - 0.5
    const r = away < 1.6 ? 29 + h(2) * 3 : away < 2.7 ? 27 + h(2) * 4 : 24 + h(2) * 4
    const jx = (h(3) - 0.5) * 2 * (CELL / 2 - r - 1), jy = (h(4) - 0.5) * 2 * (CELL / 2 - r - 1)
    return {
      id: `${c}:${row}`, col: c, row, r, u: col.u, seed: h(5), born: now, hot: 0,
      t: this.t0 + (c * CELL + CELL / 2 + jx) / PPS, p: col.base + (row * CELL + CELL / 2 + jy) * col.u, rt: r / PPS, rp: r * col.u,
      x: 0, chance: 0, gone: 0, at: 0, mine: false, asleep: false, show: -1,
    }
  }
  *all(): Generator<Bubble> { for (const c of this.cols.values()) for (const b of c.rows.values()) if (b) yield b }
}
