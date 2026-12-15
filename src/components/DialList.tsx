// Team Space › Who everyone dialed: each person's outbound calls for the day, newest first: the client's name, the
// number, the time and how long it lasted. From Ricochet (ricochet-sync keeps the lead's name and phone with each call).
// Everyone on Team Space sees it; it's left off the TV screen, where a long list wouldn't fit.
import { useState } from 'react'

export type DialCall = { agent: string | null; direction: string | null; started_at?: string | null; duration_sec?: number | null; lead_name?: string | null; phone?: string | null }

const time = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' }) : '')
const len = (s?: number | null) => (s == null ? '' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`)
/** (555) 123-4567 for a 10-digit US number, else as sent */
export const fmtPhone = (p?: string | null) => {
  const d = String(p || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '')
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : String(p || '').trim()
}
const SHOW = 8

export default function DialList({ calls, nameOf, when }: { calls: DialCall[]; nameOf: (agent: string | null) => string; when: string }) {
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const by = new Map<string, DialCall[]>()
  calls.filter((c) => c.direction !== 'inbound').forEach((c) => { const n = nameOf(c.agent); by.set(n, [...(by.get(n) || []), c]) })
  const people = [...by.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
  if (!people.length) return null
  const named = calls.some((c) => c.lead_name || c.phone)
  return (
    <section className="ts-feed ts-dials" aria-label="Who everyone dialed">
      <p className="ts-h">📲 Who everyone dialed {when} <span>{people.reduce((t, [, cs]) => t + cs.length, 0)} outbound · Ricochet</span></p>
      {!named && <p className="ts-none">Names and numbers show for calls from now on (Ricochet’s calls before this were kept as counts only).</p>}
      <div className="ts-dial-grid">
        {people.map(([n, cs]) => {
          const list = [...cs].sort((a, b) => String(b.started_at || '').localeCompare(String(a.started_at || ''))), all = open[n]
          return (
            <div key={n} className="ts-dial-p">
              <p className="ts-dial-n"><b>{n.split(' ')[0]}</b><span>{cs.length} call{cs.length === 1 ? '' : 's'}</span></p>
              <ul>
                {(all ? list : list.slice(0, SHOW)).map((c, i) => (
                  <li key={(c.started_at || '') + i}>
                    <span className="ts-dial-t">{time(c.started_at)}</span>
                    <span className="ts-dial-w"><b>{c.lead_name || (c.phone ? 'Unknown name' : 'No name from Ricochet')}</b>{c.phone ? <em>{fmtPhone(c.phone)}</em> : null}</span>
                    <span className="ts-dial-l">{len(c.duration_sec)}</span>
                  </li>
                ))}
              </ul>
              {list.length > SHOW && <button type="button" className="ts-dial-more" onClick={() => setOpen({ ...open, [n]: !all })}>{all ? 'Show fewer' : `Show all ${list.length}`}</button>}
            </div>
          )
        })}
      </div>
    </section>
  )
}
