// The bonus wheel's sound, drawn with Web Audio (no sound files): a click each time a slice passes the pin, slowing
// down with the wheel, then a short win jingle when it stops. Called from the Spin button's click, so the browser
// allows it.

let ctx: AudioContext | null = null
function audio() {
  try {
    const AC = window.AudioContext || (window as any).webkitAudioContext
    if (!AC) return null
    ctx ||= new AC()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch { return null }
}

/** the wheel's easing, cubic-bezier(.12,.75,.12,1): how far round it is (0–1) a share of the way through the spin */
function eased(t: number) {
  const x1 = 0.12, y1 = 0.75, x2 = 0.12, y2 = 1
  const bx = (s: number) => 3 * x1 * s * (1 - s) ** 2 + 3 * x2 * s * s * (1 - s) + s ** 3
  const by = (s: number) => 3 * y1 * s * (1 - s) ** 2 + 3 * y2 * s * s * (1 - s) + s ** 3
  let lo = 0, hi = 1
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (bx(m) < t) lo = m; else hi = m }
  return by((lo + hi) / 2)
}

function blip(a: AudioContext, at: number, freq: number, len: number, gain: number, type: OscillatorType = 'square') {
  const o = a.createOscillator(), g = a.createGain()
  o.type = type; o.frequency.value = freq
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(gain, at + 0.005)
  g.gain.exponentialRampToValueAtTime(0.0001, at + len)
  o.connect(g).connect(a.destination)
  o.start(at); o.stop(at + len + 0.02)
}

/** clicks for a spin of `degrees` over `seconds` with `slices` on the wheel, then the jingle as it lands */
export function spinSound(degrees: number, seconds: number, slices: number) {
  const a = audio()
  if (!a) return
  const t0 = a.currentTime + 0.05, seg = 360 / slices
  let last = 0
  for (let ms = 0; ms <= seconds * 1000; ms += 8) {
    const passed = Math.floor((eased(ms / (seconds * 1000)) * degrees) / seg)
    if (passed > last) { last = passed; blip(a, t0 + ms / 1000, 1400, 0.03, 0.18) }
  }
  // the win: a quick rising arpeggio and a held chord
  const end = t0 + seconds + 0.1
  ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => blip(a, end + i * 0.11, f, 0.22, 0.22, 'triangle'))
  ;[523.25, 659.25, 783.99].forEach((f) => blip(a, end + 0.5, f, 0.9, 0.12, 'triangle'))
}

/** wake the sound up inside the Spin click itself (the prize comes back from the server a moment later) */
export function primeWheelSound() { audio() }
