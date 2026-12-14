// Luxury Empire: Entrepreneur Life, the game in Declara (it took Agency Tycoon's place). The city and its rules are in
// lib/empireGame.ts; this page holds the 3D view, the money bar and the buttons: keys on a computer, touch on a phone.
import { useEffect, useRef, useState } from 'react'
import { PageHead } from '../components/ui'
import { startEmpire, type Action, type Hud, type Key } from '../lib/empireGame'

const money = (n: number) => '$' + Math.round(n).toLocaleString('en-US')
const KEYS: Record<string, Key | Action> = { w: 'w', s: 's', a: 'a', d: 'd', arrowup: 'w', arrowdown: 's', arrowleft: 'a', arrowright: 'd', e: 'e', f: 'f', b: 'b', x: 'x', t: 't', r: 'r' }
const MOVE = new Set(['w', 's', 'a', 'd'])

export default function LuxuryEmpire() {
  const host = useRef<HTMLDivElement>(null)
  const game = useRef<ReturnType<typeof startEmpire> | null>(null)
  const [hud, setHud] = useState<Hud | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!host.current) return
    try { game.current = startEmpire(host.current, setHud) } catch { setFailed(true); return }
    // keys work anywhere on the page except while typing in a box (the client search, Ask AI)
    const typing = (e: KeyboardEvent) => { const t = e.target as HTMLElement | null; return !!t && (/^(input|textarea|select)$/i.test(t.tagName) || t.isContentEditable) }
    const down = (e: KeyboardEvent) => {
      if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return
      const k = KEYS[e.key.toLowerCase()]
      if (!k) return
      e.preventDefault()
      if (MOVE.has(k)) game.current?.press(k as Key, true)
      else if (!e.repeat) game.current?.act(k as Action)
    }
    const up = (e: KeyboardEvent) => { const k = KEYS[e.key.toLowerCase()]; if (k && MOVE.has(k)) game.current?.press(k as Key, false) }
    const blur = () => (['w', 's', 'a', 'd'] as Key[]).forEach((k) => game.current?.press(k, false))
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); game.current?.stop(); game.current = null }
  }, [])

  /** a hold-to-move pad button */
  const pad = (k: Key, label: string, cls: string) => (
    <button type="button" className={'le-pad ' + cls} aria-label={label}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); game.current?.press(k, true) }}
      onPointerUp={() => game.current?.press(k, false)} onPointerCancel={() => game.current?.press(k, false)} onContextMenu={(e) => e.preventDefault()}>
      {label}
    </button>
  )
  const btn = (a: Action, label: string, on = true) => <button type="button" className="le-act" disabled={!on} onClick={() => game.current?.act(a)}><kbd>{a.toUpperCase()}</kbd>{label}</button>

  return (
    <div className="le">
      <PageHead kicker="The game · just for fun" title="Luxury Empire" sub="Entrepreneur Life: walk or drive around Rose City, step into a building and buy it. Every business you own pays $150 every 10 seconds, and R does a client project for quick cash. The airport flies you between Rose City and Paris. Just a game: the cash is pretend and nothing changes in Declara. Your empire is saved to your login." />
      <div className="le-stage">
        <div ref={host} className="le-view" />
        {failed && <p className="le-fail">This device can’t draw the 3D city (WebGL is off or not supported).</p>}
        {hud && <div className="le-hud"><b>{hud.destination}</b><span>Cash <b>{money(hud.cash)}</b></span><span>Businesses <b>{hud.businesses}</b></span></div>}
        {hud && <div className="le-note">{hud.notice}{hud.near && !hud.inside ? ` · ${hud.near}: press E to go in` : ''}</div>}
      </div>
      <div className="le-controls">
        <div className="le-dpad">
          {pad('w', '▲', 'up')}{pad('a', '◀', 'left')}{pad('d', '▶', 'right')}{pad('s', '▼', 'down')}
        </div>
        <div className="le-acts">
          {btn('e', 'Go in', !!hud?.near)}
          {btn('b', 'Buy', !!hud?.inside)}
          {btn('x', 'Exit', !!hud?.inside)}
          {btn('f', hud?.driving ? 'Get out' : 'Drive', !!hud?.canDrive)}
          {btn('r', 'Work')}
          {btn('t', 'Color')}
        </div>
      </div>
      <p className="le-keys">Keys: W A S D or the arrows to move and turn · E go in · B buy or travel · X exit · F drive · R work · T color</p>
    </div>
  )
}
