// Settings › Phone system (owner and admins): the link Ricochet posts its call events to (ricochet-webhook, with the
// agency's private key: copied, never shown in full), the steps to set it up in Ricochet, when Declara last heard a
// live call event, and a test button that rings the Team Space alert for a few seconds, then answers it.
import { useState } from 'react'
import { SUPABASE_URL, supabase } from '../lib/supabase'
import { useAsync } from '../lib/useAsync'

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' }) : 'never')

export default function PhoneSetup() {
  const [tick, setTick] = useState(0)
  const { data, error } = useAsync(async () => {
    const [hook, last] = await Promise.all([
      supabase.from('ricochet_hooks').select('token').maybeSingle().then((r) => (r.data?.token as string | undefined) || null),
      supabase.from('ricochet_live_calls').select('updated_at').order('updated_at', { ascending: false }).limit(1).then((r) => (r.data?.[0]?.updated_at as string | undefined) || null),
    ])
    return { link: hook ? `${SUPABASE_URL}/functions/v1/ricochet-webhook?key=${hook}` : null, last }
  }, [tick])
  const [msg, setMsg] = useState('')
  const copy = async () => {
    if (!data?.link) return
    try { await navigator.clipboard.writeText(data.link); setMsg('Link copied. Paste it into Ricochet’s webhook URL box.') } catch { setMsg('Couldn’t copy here. Try again in another browser.') }
  }
  // a test ring through the same doorway Ricochet uses: rings for 8 seconds, then is answered and disappears
  const test = async () => {
    if (!data?.link) return
    const id = `declara-test-${Date.now()}`
    const post = (b: Record<string, string>) => fetch(data.link!, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(b) })
    setMsg('Ringing on Team Space now: open it to see the alert. It answers itself in 8 seconds.')
    await post({ call_id: id, event: 'ringing', direction: 'inbound', lead_name: 'Test Client', phone: '5555550123', queue: 'Test from Settings' })
    setTimeout(async () => { await post({ call_id: id, event: 'answered', direction: 'inbound' }); setMsg('Test done: the alert was answered and cleared.'); setTick((n) => n + 1) }, 8000)
  }
  return (
    <section className="panel">
      <div className="panel-h"><div><div className="panel-t">Phone system · live call alerts</div><div className="panel-s">Ricochet tells Declara the moment a call rings, so Team Space can show “Incoming call · live” with the client’s name until someone answers.</div></div></div>
      <div className="panel-b phone-setup">
        {error ? <p className="error-box">Couldn’t read the phone settings: {(error as Error).message}</p> : !data ? <p>Loading…</p> : !data.link ? <p className="note">Ricochet isn’t connected for this agency yet.</p> : <>
          <div className="phone-link"><code>{data.link.replace(/key=.*/, 'key=••••••••')}</code><button type="button" className="btn btn-primary" onClick={copy}>Copy link</button></div>
          <p className="note">This link has the agency’s private key in it. Paste it only into Ricochet; don’t email or text it.</p>
          <ol className="phone-steps">
            <li>In Ricochet, go to <b>Configuration → Posts → Webhooks</b> and click <b>Add</b>.</li>
            <li>Name it <b>Declara live calls</b>. Method <b>POST</b>, content type <b>application/json</b>. Paste the link into <b>URL</b>.</li>
            <li>In the <b>Body</b> tab, add these fields (left: the name to type, right: pick the Ricochet field):
              <ul>
                <li><code>event</code> → the call’s status / event (ringing, answered, ended)</li>
                <li><code>call_id</code> → Call ID</li>
                <li><code>direction</code> → Call direction</li>
                <li><code>first_name</code> → Lead First Name, and <code>last_name</code> → Lead Last Name</li>
                <li><code>phone</code> → Lead Phone (or the caller’s number)</li>
                <li><code>agent</code> → User name, and <code>queue</code> → the queue or line name</li>
              </ul></li>
            <li>Save. Then go to <b>Configuration → Event Actions → Call Events</b> and set it to send this webhook on <b>every call event</b> (ringing, answered and ended), not only when a call ends.</li>
            <li>Call the office line from your cell. Team Space should show the alert within a few seconds, and clear it when someone answers.</li>
          </ol>
          <div className="phone-status">
            <span>Last live call event from Ricochet: <b>{when(data.last)}</b></span>
            <button type="button" className="btn-ghost" onClick={test}>Send a test alert</button>
            <button type="button" className="btn-ghost" onClick={() => setTick((n) => n + 1)}>Refresh</button>
          </div>
        </>}
        {msg && <p className="note" role="status">{msg}</p>}
      </div>
    </section>
  )
}
