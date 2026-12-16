// The incoming-call ring for Team Space: a phone's two-tone ring (440 + 480 Hz, two short bursts), drawn with Web Audio
// so there's no sound file, then a voice calling "Team, pick up! Pick up! Hurry!". Browsers only allow sound after someone has clicked or tapped the page once, so the first
// click anywhere turns it on; ringOn() says whether it's allowed yet.
let ctx: AudioContext | null = null
const listeners = new Set<() => void>()

function audio() {
  if (!ctx) {
    const A = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!A) return null
    ctx = new A()
  }
  return ctx
}
export const ringOn = () => audio()?.state === 'running'
/** call from a click or tap: unlocks sound for the rest of the visit */
export async function unlockRing() {
  const a = audio()
  if (a && a.state !== 'running') { try { await a.resume() } catch { /* still blocked */ } }
  listeners.forEach((f) => f())
}
export function onRingUnlock(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } }
if (typeof window !== 'undefined') {
  const first = () => { void unlockRing(); if (ringOn()) { window.removeEventListener('pointerdown', first); window.removeEventListener('keydown', first) } }
  window.addEventListener('pointerdown', first); window.addEventListener('keydown', first)
}

/** one ring: two 0.4-second bursts of the 440 + 480 Hz tone, 0.2 seconds apart */
export function ring() {
  const a = audio()
  if (!a || a.state !== 'running') return
  const out = a.createGain(); out.gain.value = 0.25; out.connect(a.destination)
  const t0 = a.currentTime + 0.02
  for (const start of [t0, t0 + 0.6]) {
    const g = a.createGain(); g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(1, start + 0.02)
    g.gain.setValueAtTime(1, start + 0.38); g.gain.linearRampToValueAtTime(0, start + 0.4); g.connect(out)
    for (const hz of [440, 480]) { const o = a.createOscillator(); o.frequency.value = hz; o.connect(g); o.start(start); o.stop(start + 0.42) }
  }
}

/** the voice after the ring: "Team, pick up! Pick up! Hurry!" in the browser's own English voice (same one-click rule) */
export const CALL_OUT = 'Team, pick up! Pick up! Hurry!'
export function say(text = CALL_OUT) {
  const s = typeof window !== 'undefined' ? window.speechSynthesis : undefined
  if (!s || !ringOn()) return
  s.cancel()
  const u = new SpeechSynthesisUtterance(text)
  const v = s.getVoices().find((x) => /^en(-|_)US/i.test(x.lang)) || s.getVoices().find((x) => /^en/i.test(x.lang))
  if (v) u.voice = v
  u.lang = v?.lang || 'en-US'; u.rate = 1.08; u.pitch = 1.1; u.volume = 1
  s.speak(u)
}
export function hush() { try { window.speechSynthesis?.cancel() } catch { /* no voice */ } }
