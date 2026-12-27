import type { Skin } from './looks'
/** The little creatures that ride the price. All drawn by hand, one function for every look. */
export interface Mood { t: number; look: [number, number]; joy: number; fear: number; blink?: boolean; tilt?: number; squash?: number }
type C = CanvasRenderingContext2D
export function drawPin(c: C, x: number, y: number, r: number, s: Skin, m: Mood) {
  c.save(); c.translate(x, y); c.rotate(m.tilt ?? 0); const q = m.squash ?? 0; c.scale(1 + q * .18, 1 - q * .18); c.lineJoin = c.lineCap = 'round'
  if (s.extra === 'halo') { c.strokeStyle = '#ffe58a'; c.lineWidth = r * .13; c.beginPath(); c.ellipse(0, -r * 1.42, r * .52, r * .16, 0, 0, 7); c.stroke() }
  if (s.extra === 'fins') for (const k of [-1, 1]) { c.save(); c.rotate(k * (.15 + Math.sin(m.t * 9) * .22)); c.fillStyle = s.body[2]; c.beginPath(); c.moveTo(k * r * .8, -r * .1); c.quadraticCurveTo(k * r * 1.75, -r * .65, k * r * 1.62, r * .12); c.quadraticCurveTo(k * r * 1.5, r * .5, k * r * .8, r * .3); c.fill(); c.restore() }
  if (s.extra === 'horn') {
    c.fillStyle = s.body[2]; for (const k of [-1, 1]) { c.beginPath(); c.ellipse(k * r * 1.02, r * .38, r * .42, r * .2, k * (.5 + Math.sin(m.t * 7) * .2), 0, 7); c.fill() }
    const g = c.createLinearGradient(0, -r * .8, 0, -r * 2); g.addColorStop(0, '#ffc93c'); g.addColorStop(1, '#fffbe0'); c.fillStyle = g; c.beginPath(); c.moveTo(-r * .2, -r * .85); c.lineTo(r * .06, -r * 2); c.lineTo(r * .24, -r * .85); c.fill()
    c.strokeStyle = '#c98200aa'; c.lineWidth = r * .05; for (let i = 0; i < 3; i++) { const a = 1.08 + i * .27; c.beginPath(); c.moveTo(-r * (.16 - i * .05), -r * a); c.lineTo(r * (.19 - i * .04), -r * (a + .1)); c.stroke() }
  }
  // spikes breathe, and stand up when something is close
  const puff = 1 + .05 * Math.sin(m.t * 3) + m.fear * .22 + m.joy * .12
  for (let i = 0; i < s.n; i++) {
    const a = i / s.n * Math.PI * 2 - Math.PI / 2, l = r * (1 + s.len * puff * (.86 + .14 * Math.sin(m.t * 4 + i * 1.9))), w = s.shape === 'petal' ? .56 : s.shape === 'needle' ? .115 : s.shape === 'cone' ? .19 : .24
    if (s.extra === 'snout' && Math.sin(a) > .55) continue
    c.save(); c.rotate(a); const g = c.createLinearGradient(r * .6, 0, l, 0); g.addColorStop(0, s.spike); g.addColorStop(1, s.tip); c.fillStyle = g; c.beginPath()
    if (s.shape === 'petal' || s.shape === 'stub') { c.moveTo(r * .3, -r * w * 1.1); c.quadraticCurveTo(l * .96, -r * w * .75, l, 0); c.quadraticCurveTo(l * .96, r * w * .75, r * .3, r * w * 1.1) }
    else { c.moveTo(r * .7, -r * w); c.quadraticCurveTo(r * 1.05, -r * w * .5, l, 0); c.quadraticCurveTo(r * 1.05, r * w * .5, r * .7, r * w) }
    c.fill(); c.restore()
  }
  const g = c.createRadialGradient(-r * .35, -r * .45, r * .05, 0, 0, r * 1.05); g.addColorStop(0, s.body[0]); g.addColorStop(.45, s.body[1]); g.addColorStop(1, s.body[2])
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill()
  c.save(); c.clip(); const b = c.createRadialGradient(0, r * 1.15, 0, 0, r * 1.15, r * 1.1); b.addColorStop(0, s.body[0] + 'b0'); b.addColorStop(1, s.body[0] + '00'); c.fillStyle = b; c.fillRect(-r, -r, r * 2, r * 2)
  c.fillStyle = '#ffffffc8'; c.beginPath(); c.ellipse(-r * .42, -r * .6, r * .27, r * .13, -.6, 0, 7); c.fill(); c.restore()
  // face
  const ex = m.look[0] * r * .1, ey = m.look[1] * r * .12, big = 1 + m.fear * .18, blink = m.blink ?? (m.t % 3.7 > 3.57)
  c.fillStyle = '#ff5c8f66'; for (const k of [-1, 1]) { c.beginPath(); c.ellipse(k * r * .62 + ex * .5, r * .26, r * .16, r * .1, 0, 0, 7); c.fill() }
  if (s.extra === 'shades') {
    c.fillStyle = '#0d0720'; c.beginPath(); c.roundRect(-r * .74, -r * .24, r * .66, r * .4, r * .14); c.roundRect(r * .08, -r * .24, r * .66, r * .4, r * .14); c.rect(-r * .12, -r * .16, r * .24, r * .09); c.fill()
    c.strokeStyle = '#3dffa5'; c.lineWidth = r * .06; for (const k of [-.58, .24]) { c.beginPath(); c.moveTo(r * k, r * .04); c.lineTo(r * (k + .16), -r * .14); c.stroke() }
  } else for (const k of [-1, 1]) {
    const cx = k * r * .34 + ex, cy = -r * .03 + ey
    if (blink || m.joy > .6) { c.strokeStyle = '#140a2e'; c.lineWidth = r * .11; c.beginPath(); m.joy > .6 ? c.arc(cx, cy + r * .1, r * .17, Math.PI * 1.1, Math.PI * 1.9) : (c.moveTo(cx - r * .15, cy), c.lineTo(cx + r * .15, cy)); c.stroke(); continue }
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(cx, cy, r * .235 * big, r * .28 * big, 0, 0, 7); c.fill()
    c.fillStyle = '#140a2e'; c.beginPath(); c.ellipse(cx + m.look[0] * r * .08, cy + m.look[1] * r * .09, r * .15, r * .19, 0, 0, 7); c.fill()
    c.fillStyle = '#fff'; c.beginPath(); c.arc(cx + m.look[0] * r * .08 - r * .05, cy + m.look[1] * r * .09 - r * .075, r * .06, 0, 7); c.fill()
  }
  const my = r * .33 + ey
  if (s.extra === 'snout') { c.fillStyle = '#ffe9d2'; c.beginPath(); c.ellipse(ex, my - r * .02, r * .24, r * .17, 0, 0, 7); c.fill(); c.fillStyle = '#2a1430'; c.beginPath(); c.ellipse(ex, my - r * .11, r * .1, r * .075, 0, 0, 7); c.fill() }
  else if (m.joy > .3) { c.fillStyle = '#4a0f35'; c.beginPath(); c.arc(ex, my - r * .03, r * .2, 0, Math.PI); c.closePath(); c.fill(); c.fillStyle = '#ff7d9f'; c.beginPath(); c.ellipse(ex, my + r * .11, r * .11, r * .055, 0, 0, 7); c.fill() }
  else if (m.fear > .5) { c.fillStyle = '#4a0f35'; c.beginPath(); c.ellipse(ex, my + r * .03, r * .09, r * .11, 0, 0, 7); c.fill() }
  else { c.strokeStyle = '#3a0f45'; c.lineWidth = r * .075; c.beginPath(); c.arc(ex, my - r * .09, r * .15, .35, Math.PI - .35); c.stroke() }
  if (s.extra === 'flower') { c.translate(r * .45, -r * .95); for (let i = 0; i < 5; i++) { c.rotate(Math.PI * .4); c.fillStyle = '#ff7db8'; c.beginPath(); c.ellipse(0, -r * .2, r * .13, r * .2, 0, 0, 7); c.fill() } c.fillStyle = '#ffe066'; c.beginPath(); c.arc(0, 0, r * .12, 0, 7); c.fill() }
  if (s.extra === 'crown') { c.translate(0, -r * .86); c.rotate(-.12); const k = c.createLinearGradient(0, -r * .6, 0, 0); k.addColorStop(0, '#fffbe0'); k.addColorStop(1, '#ff9d1a'); c.fillStyle = k; c.beginPath(); c.moveTo(-r * .5, r * .08); c.lineTo(-r * .58, -r * .48); c.lineTo(-r * .26, -r * .18); c.lineTo(0, -r * .62); c.lineTo(r * .26, -r * .18); c.lineTo(r * .58, -r * .48); c.lineTo(r * .5, r * .08); c.closePath(); c.fill(); c.fillStyle = '#ff4f9a'; c.beginPath(); c.arc(0, -r * .12, r * .1, 0, 7); c.fill() }
  c.restore()
}
const cache = new Map<string, HTMLCanvasElement>()
export function pinPic(s: Skin, size: number, joy = 0) {
  const k = s.id + size + joy; let v = cache.get(k); if (v) return v
  v = document.createElement('canvas'); const d = Math.min(3, devicePixelRatio || 1) ; v.width = v.height = size * d; v.style.width = v.style.height = size + 'px'
  const c = v.getContext('2d')!; c.scale(d, d); const horn = s.extra === 'horn' ? .1 : s.extra === 'halo' ? .06 : 0
  drawPin(c, size / 2, size * (.5 + horn), size * (.29 - horn * .3), s, { t: 1, look: [.2, .1], joy, fear: 0, blink: false }); cache.set(k, v); return v
}
export const pinCopy = (s: Skin, size: number, joy = 0) => { const a = pinPic(s, size, joy), b = document.createElement('canvas'); b.width = a.width; b.height = a.height; b.style.width = b.style.height = size + 'px'; b.getContext('2d')!.drawImage(a, 0, 0); b.setAttribute('aria-hidden', 'true'); return b }
