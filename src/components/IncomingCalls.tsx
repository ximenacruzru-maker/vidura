// The big incoming-call alert on Team Space: while an inbound call is ringing (Ricochet's call webhook sends the
// ringing / answered / ended events — ricochet_live_calls), the board shows "Incoming call · live" with the client's
// name (or the caller ID or line when Ricochet has no lead for the number), "Inbound", their number and how long it's
// been ringing, until someone picks up. Checked every few seconds; a call that never reports back stops after two minutes.
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fmtPhone } from './DialList'
import { hush, onRingUnlock, ring, ringOn, say, unlockRing } from '../lib/ringSound'

type Live = { call_key: string; caller: string | null; queue: string | null; phone: string | null; state: string; started_at: string; updated_at: string }
const secs = (iso: string) => Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000))
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function IncomingCalls({ on }: { on: boolean }) {
  const [calls, setCalls] = useState<Live[]>([])
  const [, setNow] = useState(0)
  useEffect(() => {
    if (!on) { setCalls([]); return }
    let alive = true, busy = false
    // checked every second, so a ringing call shows (and an answered one goes) with no delay; a check still waiting on
    // its answer is never stacked with another
    const load = async () => {
      if (busy) return
      busy = true
      try {
        const since = new Date(Date.now() - 120_000).toISOString()
        const { data, error } = await supabase.from('ricochet_live_calls').select('call_key, caller, queue, phone, state, started_at, updated_at').eq('state', 'ringing').gte('updated_at', since).order('started_at')
        if (alive && !error) setCalls((data as Live[] | null) || [])
      } finally { busy = false }
    }
    load()
    const a = setInterval(load, 1000), b = setInterval(() => setNow((n) => n + 1), 1000)
    return () => { alive = false; clearInterval(a); clearInterval(b) }
  }, [on])
  // a call someone hid on this screen stays hidden (the rest of the team still sees it)
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const ringing = calls.filter((c) => secs(c.started_at) < 120 && !hidden.has(c.call_key))
  // the ring and the voice while a call is ringing (once someone has clicked the page, so the browser allows sound)
  const [sound, setSound] = useState(ringOn())
  useEffect(() => onRingUnlock(() => setSound(ringOn())), [])
  const any = ringing.length > 0
  useEffect(() => {
    if (!any || !sound) return
    // ring, then the voice: "Team, pick up! Pick up! Hurry!", every 6 seconds until it's answered
    let wait = 0
    const cycle = () => { ring(); clearTimeout(wait); wait = window.setTimeout(() => say(), 1300) }
    cycle()
    const t = setInterval(cycle, 6000)
    return () => { clearInterval(t); clearTimeout(wait); hush() }
  }, [any, sound])
  if (!any) return null
  return (
    <div className="ic" role="alert" aria-live="assertive">
      <div className="ic-box">
        {ringing.map((c) => (
          <div key={c.call_key} className="ic-call">
            <span className="ic-icon" aria-hidden="true">📞</span>
            <div className="ic-t">
              <span><i className="ic-live">● Live</i> Incoming call</span>
              <b>{c.caller || (c.phone ? fmtPhone(c.phone) : c.queue || 'Unknown caller')}</b>
              <em>Inbound{c.queue && c.queue !== c.caller ? ` · ${c.queue}` : ''}{c.phone && c.caller ? ` · ${fmtPhone(c.phone)}` : ''}</em>
            </div>
            <span className="ic-time" title="Ringing for">{clock(secs(c.started_at))}</span>
          </div>
        ))}
        <p className="ic-ask">Can someone pick up?{!sound && <button type="button" className="ic-sound" onClick={() => void unlockRing()}>🔇 Tap to turn on the sound</button>}
          <button type="button" className="ic-hide" onClick={() => setHidden(new Set([...hidden, ...ringing.map((c) => c.call_key)]))}>Hide</button></p>
      </div>
    </div>
  )
}
