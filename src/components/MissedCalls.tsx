// Team Space › Missed calls: the inbound calls nobody picked up (Ricochet marks them missed), with who called, their
// number and when, so someone can call them back. Opened from the "missed" button on the Calls tile.
import { fmtPhone } from './DialList'

export type MissedCall = { started_at?: string | null; lead_name?: string | null; phone?: string | null; agent?: string | null; call_type?: string | null }
const time = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' }) : '')

export default function MissedCalls({ calls, when, onClose }: { calls: MissedCall[]; when: string; onClose: () => void }) {
  const list = [...calls].sort((a, b) => String(b.started_at || '').localeCompare(String(a.started_at || '')))
  return (
    <section className="ts-feed ts-missed" aria-label="Missed calls">
      <p className="ts-h">📵 Missed calls {when} <span>{list.length} · call them back</span>
        <button type="button" className="ts-missed-x" onClick={onClose} aria-label="Close missed calls">✕</button></p>
      {list.length ? <ul>
        {list.map((c, i) => (
          <li key={(c.started_at || '') + i}>
            <span className="ts-dial-t">{time(c.started_at)}</span>
            <span className="ts-dial-w"><b>{c.lead_name || (c.phone ? fmtPhone(c.phone) : 'Unknown caller')}</b>{c.lead_name && c.phone ? <em>{fmtPhone(c.phone)}</em> : null}</span>
            {c.phone ? <a className="ts-missed-call" href={`tel:${String(c.phone).replace(/[^\d+]/g, '')}`}>Call back</a> : <span />}
          </li>
        ))}
      </ul> : <p className="ts-none">No missed calls {when}. 🎉</p>}
      {list.length > 0 && list.every((c) => !c.lead_name && !c.phone) && <p className="ts-none">Names and numbers show for missed calls from now on (earlier calls were kept as counts only).</p>}
    </section>
  )
}
