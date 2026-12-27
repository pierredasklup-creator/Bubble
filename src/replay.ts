import type { Ticket } from './game'
import type { Bubble } from './field'
import { me } from './store'
import { skin, trail } from './looks'
import { drawPin } from './pin'
import { bit, drawTrail, flat, FONT, HUE, tier } from './scene'
import { showX } from './odds'
import { LOGO } from './logo'
export interface Clip { k: Ticket; line: [number, number][]; around: Bubble[]; end: number; coin: string; name: string; skin: string; trail: string; pop: string }
export const clips: Clip[] = []
export function keep(k: Ticket, all: Iterable<Bubble>, coin: string) {
  const end = k.at, around = [...all].filter(b => b.t > end - 7 && b.t < end + 9).map(b => ({ ...b }))
  clips.unshift({ k, line: (k.line ?? []).slice(), around, end, coin, name: me.name, skin: me.skin, trail: me.trail, pop: me.pop }); clips.length = Math.min(clips.length, 8)
}
const W = 720, H = 900, LEAD = 3.2, SLOW = .55, TAIL = 2.1; export const LONG = LEAD - SLOW + SLOW * 2.4 + TAIL
let logo: HTMLImageElement | null = null
const getLogo = () => logo ??= Object.assign(new Image(), { src: 'data:image/svg+xml,' + encodeURIComponent(LOGO) })
/** Draw one moment of a clip. s runs from 0 to LONG. */
export function frame(c: CanvasRenderingContext2D, q: Clip, s: number) {
  const fast = LEAD - SLOW, after = s - fast - SLOW * 2.4, t = q.end + (s < fast ? s - LEAD : after < 0 ? -SLOW + (s - fast) / 2.4 : after * .35)
  const done = after >= 0, b = q.k.legs.at(-1)!, u = b.u, z = 1.75, zoom = z * (1 + .16 * Math.max(0, Math.min(1, (s - fast) / (SLOW * 2.4))) * (done ? Math.max(0, 1 - after * 1.5) : 1))
  const at = (x: number) => { const L = q.line; for (let i = L.length - 1; i > 0; i--) if (L[i][0] <= x) return L[i][1]; return L[0]?.[1] ?? b.p }
  let cam = 0; for (let i = 0; i < 10; i++) cam += at(t - i * .09); cam = cam / 10 * .55 + b.p * .45
  const head = W * .44, mid = H * .52, X = (x: number, n: number) => head + (x - n) * 30 * zoom, Y = (p: number) => mid - (p - cam) / u * zoom
  const bg = c.createLinearGradient(0, 0, W * .5, H); bg.addColorStop(0, '#2a1168'); bg.addColorStop(.5, '#12082c'); bg.addColorStop(1, '#06382f'); c.globalAlpha = 1; c.fillStyle = bg; c.fillRect(0, 0, W, H)
  const gl = c.createRadialGradient(W * .85, 60, 0, W * .85, 60, 560); gl.addColorStop(0, '#8a3dff88'); gl.addColorStop(1, '#8a3dff00'); c.fillStyle = gl; c.fillRect(0, 0, W, H)
  c.save(); if (done && after < .5) c.translate(Math.sin(s * 70) * 14 * (.5 - after), Math.cos(s * 61) * 14 * (.5 - after))
  for (const o of q.around) {
    const mine = q.k.legs.some(l => l.id === o.id), popped = (o.gone === 1 && o.at <= t) || (mine && o.id === b.id && done); if (popped) continue
    const x = X(o.t, t), y = Y(o.p); if (x < -100 || x > W + 100 || y < -100 || y > H + 100) continue
    const i = tier(o.x || 2); flat(c, { x, y, rx: o.r * zoom, ry: o.rp / u * zoom, hue: HUE[i], alpha: mine ? 1 : .42, fill: mine ? .6 : 0, seed: 0, glow: mine ? 1 : 0 })
    if (mine) { c.font = `800 ${o.r * zoom * .55}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(o.id === b.id ? showX(q.k.x) : `${q.k.legs.findIndex(l => l.id === o.id) + 1}`, x, y) }
  }
  const y0 = Y(at(t)); drawTrail(c, q.line, t, X, Y, head, y0, trail(q.trail).stops, 11, 0)
  drawPin(c, head, y0, 40, skin(q.skin), { t: s, look: [.7, 0], joy: done ? Math.max(0, 1 - after * .4) : 0, fear: done ? 0 : Math.max(0, (s - fast) / 1.3), squash: done ? Math.sin(s * 20) * Math.max(0, .5 - after) : 0 })
  if (done) {
    const cols = ['#3dffa5', '#b58cff', '#ffdf6b', '#ff9ccb', '#ffffff']
    for (let i = 0; i < 90; i++) { const a = i * 2.399, v = 150 + (i * 97 % 460), g = after; c.globalAlpha = Math.max(0, 1 - after / 1.7); bit(c, { x: head + Math.cos(a) * v * g, y: y0 + Math.sin(a) * v * g + 240 * g * g, size: 5 + i % 7, color: cols[i % 5], kind: q.pop, spin: i }, 1 - after / 2) }
    c.globalAlpha = 1; const p = Math.min(1, after / .25), k = 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2, text = showX(q.k.x), size = Math.min(210, W * 1.25 / text.length)
    c.save(); c.translate(W / 2, H * .27); c.rotate(-.05); c.scale(k, k); c.font = `850 ${size}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 26; c.strokeStyle = '#0d0720'; c.strokeText(text, 0, 0)
    const f = c.createLinearGradient(0, -size / 2, 0, size / 2); f.addColorStop(0, '#fff'); f.addColorStop(.5, '#7dffc4'); f.addColorStop(1, '#8a5bff'); c.fillStyle = f; c.fillText(text, 0, 0); c.restore()
  }
  c.restore(); const im = getLogo(); if (im.complete && im.naturalWidth) c.drawImage(im, 40, 34, 178, 178 * im.naturalHeight / im.naturalWidth)
  c.fillStyle = '#ffffffcc'; c.font = `650 24px ${FONT}`; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.fillText(q.name, 40, H - 40)
  c.textAlign = 'right'; c.fillText(`${q.coin}${q.k.legs.length > 1 ? ` · string of ${q.k.legs.length}` : ''} · play money`, W - 40, H - 40)
}
export const poster = (q: Clip) => { const v = document.createElement('canvas'); v.width = W; v.height = H; frame(v.getContext('2d')!, q, LONG - 1.4); return v }
export function record(q: Clip, on: (part: number) => void): Promise<Blob> {
  return new Promise((ok, no) => {
    const v = document.createElement('canvas'); v.width = W; v.height = H; const c = v.getContext('2d')!; frame(c, q, 0)
    const type = ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported(t)); if (!type || !v.captureStream) return no(new Error('no video here'))
    const m = new MediaRecorder(v.captureStream(60), { mimeType: type, videoBitsPerSecond: 7e6 }), parts: Blob[] = []; m.ondataavailable = e => { if (e.data.size) parts.push(e.data) }; m.onstop = () => ok(new Blob(parts, { type: type.split(';')[0] })); m.onerror = () => no(new Error('recording stopped'))
    m.start(); const t0 = performance.now(); const go = () => { const s = (performance.now() - t0) / 1000; frame(c, q, Math.min(LONG, s)); on(Math.min(1, s / LONG)); if (s < LONG) requestAnimationFrame(go); else setTimeout(() => m.stop(), 60) }; requestAnimationFrame(go)
  })
}
