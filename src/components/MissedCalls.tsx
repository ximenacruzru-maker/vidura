// Team Space › Missed calls: the inbound calls nobody picked up (Ricochet marks them missed), with who called, their
// number and when, and whether we got back to them: the first call to that number after the missed one (someone on
// the team dialing them, or them calling again and someone answering), who made it and when. The ones nobody has
// called back yet come first. Opened from the "missed" button on the Calls tile.
import { fmtPhone } from './DialList'
import { UNANSWERED, callAgent } from '../lib/ricochet'

export type MissedCall = { started_at?: string | null; lead_name?: string | null; phone?: string | null; agent?: string | null; call_type?: string | null; direction?: string | null; missed?: boolean | string | null }
/** a call to or from a missed caller's number, after the missed call */
export type LaterCall = { agent: string | null; direction: string | null; started_at: string | null; duration_sec?: number | null; talk_sec?: number | null; phone: string | null; missed?: boolean | string | null }
/** how we got back to a missed caller: we called them, or they called again and someone picked up */
export type Callback = { kind: 'out' | 'in'; agent: string | null; at: string; talk: number | null }

export const isMissed = (c: { direction?: string | null; missed?: boolean | string | null }) => c.direction === 'inbound' && (c.missed === true || String(c.missed) === 'true')
const digits = (p?: string | null) => String(p || '').replace(/\D/g, '').slice(-10)

/** each missed call's callback (same order as the list), or null when no one has called them back yet */
export function callbacksFor(missed: MissedCall[], later: LaterCall[]): (Callback | null)[] {
  return missed.map((m) => {
    const num = digits(m.phone)
    if (num.length < 10 || !m.started_at) return null
    const c = later.find((x) => x.started_at && x.started_at > m.started_at! && digits(x.phone) === num
      && (x.direction !== 'inbound' || (!isMissed(x) && callAgent(x.agent) !== UNANSWERED)))
    return c ? { kind: c.direction === 'inbound' ? 'in' : 'out', agent: c.agent, at: c.started_at!, talk: c.talk_sec ?? c.duration_sec ?? null } : null
  })
}

const time = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' }) : '')
const dayOf = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date(iso))
/** the time, with the date when it's a different day from the missed call */
const when2 = (iso: string, from?: string | null) => (from && dayOf(iso) !== dayOf(from) ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Los_Angeles' }) + ', ' : '') + time(iso)
const len = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`

export default function MissedCalls({ calls, callbacks, nameOf, when, onClose }: { calls: MissedCall[]; callbacks: (Callback | null)[]; nameOf: (agent: string | null) => string; when: string; onClose: () => void }) {
  // not called back yet first, then newest first
  const list = calls.map((c, i) => ({ c, cb: callbacks[i] || null }))
    .sort((a, b) => Number(!!a.cb) - Number(!!b.cb) || String(b.c.started_at || '').localeCompare(String(a.c.started_at || '')))
  const done = list.filter((x) => x.cb).length, left = list.length - done
  const first = (a: string | null) => nameOf(a).split(' ')[0]
  return (
    <section className="ts-feed ts-missed" aria-label="Missed calls">
      <p className="ts-h">📵 Missed calls {when} <span>{list.length} missed · <i className="ts-cb-done">{done} called back</i>{left ? <> · <i className="ts-cb-left">{left} still to call</i></> : ' · all done 🎉'}</span>
        <button type="button" className="ts-missed-x" onClick={onClose} aria-label="Close missed calls">✕</button></p>
      {list.length ? <ul>
        {list.map(({ c, cb }, i) => (
          <li key={(c.started_at || '') + i} className={cb ? 'cb' : 'todo'}>
            <span className="ts-dial-t">{time(c.started_at)}</span>
            <span className="ts-dial-w"><b>{c.lead_name || (c.phone ? fmtPhone(c.phone) : 'Unknown caller')}</b>{c.lead_name && c.phone ? <em>{fmtPhone(c.phone)}</em> : null}
              {cb ? <small className="ts-cb">{cb.kind === 'out'
                ? <>✅ Called back by <b>{first(cb.agent)}</b> · {when2(cb.at, c.started_at)}{cb.talk ? ` · talked ${len(cb.talk)}` : cb.talk === 0 ? ' · no answer' : ''}</>
                : <>✅ They called again · <b>{first(cb.agent)}</b> answered · {when2(cb.at, c.started_at)}</>}</small>
                : <small className="ts-cb no">{c.phone ? '⏳ Not called back yet' : 'No number from Ricochet, so we can’t tell'}</small>}</span>
            {!cb && c.phone ? <a className="ts-missed-call" href={`tel:${String(c.phone).replace(/[^\d+]/g, '')}`}>Call back</a> : <span />}
          </li>
        ))}
      </ul> : <p className="ts-none">No missed calls {when}. 🎉</p>}
      {list.length > 0 && list.every(({ c }) => !c.lead_name && !c.phone) && <p className="ts-none">Names and numbers show for missed calls from now on (earlier calls were kept as counts only).</p>}
    </section>
  )
}
