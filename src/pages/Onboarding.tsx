import { useRef, useState } from 'react'
import { useAuth } from '../auth'
import { Empty, ErrorBox, Loading, Panel, Tile, Tiles } from '../components/ui'
import { agencyName, isAdmin } from '../lib/data'
import { issuedAt, mdy, todayPacific } from '../lib/format'
import { askHandbook, downloadHandbook, getHandbook, uploadHandbook, type Handbook, type Qa } from '../lib/handbook'
import { getPlaybook, getSandbox, playbookDayStep, type Playbook, type SandboxLogins } from '../lib/playbook'
import { HANDBOOK_STEP, ONBOARDING, ONBOARDING_DAYS, REQUIRED_STEPS, SALES_LAB_STEP, SANDBOX_STEP, WELCOME, getProgress, uploadCertificate, markStep, type OnboardingStep, type Progress } from '../lib/onboarding'
import { supabase } from '../lib/supabase'
import { getReference, openDoc, type Doc } from '../lib/books'
import { useAsync } from '../lib/useAsync'

/** New-hire onboarding on the Training page: download the employee handbook (and ask it anything), set up the agency
 *  bookmarks, then Farmers University, which stays locked until the handbook is downloaded. Admins also upload the
 *  handbook here and see each new hire's progress. */
export default function Onboarding({ onProgress, preview }: { onProgress?: () => void; preview?: boolean }) {
  const { session, me } = useAuth()
  const uid = session!.user.id
  const [reload, setReload] = useState(0)
  const bump = () => { setReload((n) => n + 1); onProgress?.() }
  const { data, error } = useAsync(async () => {
    const [handbook, progress, profile, playbook, sandbox] = await Promise.all([getHandbook(), getProgress(uid),
      supabase.from('new_hire_profiles').select('start_date').eq('user_id', uid).maybeSingle().then((r) => (r.data as { start_date: string | null } | null)),
      getPlaybook(), getSandbox()])
    return { handbook, progress, start: profile?.start_date || null, playbook, sandbox }
  }, [uid, reload])
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading what="Loading your onboarding" />
  const done = new Map(data.progress.map((p) => [p.step, p]))
  // the two-week onboarding: day N, and the day the full app opens (if every step is done by then)
  const todayIso = todayPacific()
  const day = data.start ? Math.floor((Date.parse(todayIso) - Date.parse(data.start)) / 86400000) + 1 : null
  const fullAccess = data.start ? new Date(Date.parse(data.start) + ONBOARDING_DAYS * 86400000).toISOString().slice(0, 10) : null
  const total = REQUIRED_STEPS.length, finished = (done.has(HANDBOOK_STEP) ? 1 : 0) + ONBOARDING.filter((s) => done.has(s.key)).length

  return (
    <>
      {preview && <div className="note-box" style={{ marginBottom: 14 }}><b>Preview.</b> This is the onboarding a new hire sees. Checking steps off here only marks them for you.</div>}
      <section className="panel ob-hero">
        <div>
          <div className="pay-k">Welcome to {agencyName(me)}</div>
          <div className="ob-title">Your first steps</div>
          <div className="sub">Your first two weeks: work through these in order, alongside Farmers University (it opens once you’ve downloaded the employee handbook).
            {fullAccess ? ` Once every step is done, you’ll get the full app on ${mdy(fullAccess)} or as soon as you finish after that.` : ''}</div>
        </div>
        <div className="ob-count">{day != null && <div className="sub" style={{ marginBottom: 2 }}>{day > 0 ? `Day ${Math.min(day, ONBOARDING_DAYS)} of ${ONBOARDING_DAYS}` : `Starts ${mdy(data.start!)}`}</div>}<b>{finished}</b><span>of {total} done</span>
          <div className="pay-bar"><div className="pay-fill" style={{ width: (finished / total) * 100 + '%' }} /></div></div>
      </section>

      <div className="ob-paynote" role="note"><b>Important:</b> {WELCOME.payNotice}</div>

      <section className="panel ob-welcome">
        <div className="ob-welcome-who">
          <div className="pay-k">Who we are</div>
          {WELCOME.who.map((t, i) => <p key={i}>{t}</p>)}
        </div>
        <div className="ob-welcome-pay">
          <div className="pay-k">How you’re paid</div>
          {WELCOME.pay.map((x) => <div key={x.when} className="ob-payrow"><b>{x.when}</b><span>{x.what}</span></div>)}
          <div className="pay-k" style={{ marginTop: 14 }}>Your hours &amp; time off</div>
          {WELCOME.time.map((x) => <div key={x.when} className="ob-payrow"><b>{x.when}</b><span>{x.what}</span></div>)}
        </div>
      </section>

      <HandbookStep n={1} handbook={data.handbook} done={done.get(HANDBOOK_STEP)} uid={uid} onDone={bump} />
      {ONBOARDING.map((s, i) => <TaskStep key={s.key} n={i + 2} step={s} done={done.get(s.key)} uid={uid} onDone={bump} />)}
      {data.playbook && <PlaybookStep n={ONBOARDING.length + 2} p={data.playbook} done={done} uid={uid} onDone={bump} />}
      <TaskStep n={ONBOARDING.length + (data.playbook ? 3 : 2)} step={SALES_LAB_STEP} done={done.get(SALES_LAB_STEP.key)} uid={uid} onDone={bump} />
      <TaskStep n={ONBOARDING.length + (data.playbook ? 4 : 3)} step={SANDBOX_STEP} done={done.get(SANDBOX_STEP.key)} uid={uid} onDone={bump} extra={data.sandbox ? <SandboxLoginList s={data.sandbox} /> : null} />
      <section className={'panel ob-step' + (done.has(HANDBOOK_STEP) ? '' : ' ob-locked')}>
        <div className="ob-num">{ONBOARDING.length + (data.playbook ? 5 : 4)}</div>
        <div className="ob-body">
          <div className="ob-h"><div className="strong">Farmers University</div>
            <span className={'pill ' + (done.has(HANDBOOK_STEP) ? 'pill-blue' : 'pill-muted')}>{done.has(HANDBOOK_STEP) ? 'Unlocked' : 'Locked'}</span></div>
          <div className="sub">{done.has(HANDBOOK_STEP) ? 'Open the Farmers University tab above and start with Module 1. Each lesson opens once the one before it is signed off.' : 'Download the employee handbook (step 1) to unlock your training.'}</div>
        </div>
      </section>

      {isAdmin(me?.role) && <HandbookAdmin handbook={data.handbook} onDone={bump} />}
    </>
  )
}

/** Short names for the admin checklist. */
const STEP_SHORT: Record<string, string> = { handbook: 'Handbook', bookmarks: 'Bookmarks', gusto: 'Gusto', harassment: 'Harassment training', calling: 'Calling rules', unlicensed: 'License limits', privacy: 'Privacy' }

const stamp = (p?: Progress) => (p ? `Done ${issuedAt(p.done_at)}` : '')

function HandbookStep({ n, handbook, done, uid, onDone }: { n: number; handbook: Handbook | null; done?: Progress; uid: string; onDone: () => void }) {
  const { me } = useAuth()
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const [qa, setQa] = useState<Qa[]>([])
  const [asking, setAsking] = useState(false)
  const ai = useAsync(async () => { const { data } = await supabase.functions.invoke('ai-proxy', { body: { action: 'status' } }); return !!data?.configured }, [])
  const ask = async () => {
    const question = q.trim()
    if (!question || !handbook) return
    setAsking(true)
    try { const a = await askHandbook(handbook, question, qa, agencyName(me)); setQa([...qa, { q: question, a }]); setQ('') }
    catch (e) { setQa([...qa, { q: question, a: 'Sorry — I couldn’t answer that right now: ' + String((e as Error)?.message || e) }]) }
    finally { setAsking(false) }
  }
  return (
    <section className={'panel ob-step' + (done ? ' ob-done' : '')}>
      <div className="ob-num">{done ? '✓' : n}</div>
      <div className="ob-body">
        <div className="ob-h"><div className="strong">Download the Employee Handbook</div>
          <span className={'pill ' + (done ? 'pill-good' : 'pill-warn')}>{done ? 'Downloaded' : 'Required first'}</span></div>
        <div className="sub">Read the agency’s policies before you start training. Downloading it unlocks Farmers University.{done ? ` ${stamp(done)}.` : ''}</div>
        {handbook ? (
          <div className="row-actions" style={{ margin: '10px 0', flexWrap: 'wrap' }}>
            <button className={done ? 'btn-ghost' : 'btn-primary'} disabled={busy} onClick={async () => {
              setBusy(true); try { await downloadHandbook(handbook, uid); onDone() } catch (e) { alert(String((e as Error)?.message || e)) } finally { setBusy(false) }
            }}>{busy ? 'Opening…' : done ? 'Download again' : `Download ${handbook.doc.file_name}`}</button>
          </div>
        ) : <div className="note-box" style={{ marginTop: 10 }}>The handbook hasn’t been uploaded yet. Ask your manager — your training opens as soon as it’s here.</div>}

        {handbook && (
          <div className="ob-ask">
            <div className="strong" style={{ marginBottom: 6 }}>Ask about the handbook</div>
            {qa.map((x, i) => (
              <div key={i} className="ob-qa"><div className="ob-q">{x.q}</div><div className="ob-a">{x.a}</div></div>
            ))}
            {ai.data === false ? <div className="sub">Questions open once an admin adds the agency’s Claude API key (Settings › Commission Setup).</div> : (
              <div className="row-actions">
                <input className="fld" placeholder="e.g. How much PTO do I get? What’s the dress code?" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ask()} disabled={asking} />
                <button className="btn-primary" onClick={ask} disabled={asking || !q.trim()}>{asking ? 'Thinking…' : 'Ask'}</button>
              </div>
            )}
            <div className="sub" style={{ marginTop: 6 }}>Answers come only from the handbook. For anything it doesn’t cover, ask your manager.</div>
          </div>
        )}
      </div>
    </section>
  )
}

/** The agency's onboarding playbook as a step: the 10-day roadmap (tap a day for its goal, hour-by-hour plan, outcome and
 *  evidence, and mark it done), what success looks like, the daily cadence, Week 3 readiness and the program's limits. */
function PlaybookStep({ n, p, done, uid, onDone }: { n: number; p: Playbook; done: Map<string, Progress>; uid: string; onDone: () => void }) {
  const finished = p.days.filter((d) => done.has(playbookDayStep(d.n))).length
  const next = p.days.find((d) => !done.has(playbookDayStep(d.n)))
  const [open, setOpen] = useState<number | null>(next ? next.n : null)
  const [busy, setBusy] = useState(false)
  const day = p.days.find((d) => d.n === open) || null
  const all = finished === p.days.length
  const toggle = async (d: number, on: boolean) => { setBusy(true); try { await markStep(uid, playbookDayStep(d), on); onDone() } catch (e) { alert(String((e as Error)?.message || e)) } finally { setBusy(false) } }
  return (
    <section className={'panel ob-step pb' + (all ? ' ob-done' : '')}>
      <div className="ob-num">{all ? '✓' : n}</div>
      <div className="ob-body">
        <div className="ob-h"><div className="strong">{p.title} · {p.subtitle}</div>
          <span className={'pill ' + (all ? 'pill-good' : finished ? 'pill-blue' : 'pill-muted')}>{all ? 'Done' : `${finished} of ${p.days.length} days`}</span></div>
        <div className="sub">{p.tagline}</div>
        <div className="pb-stats">{p.stats.map(([v, l]) => <div key={l}><b>{v}</b><span>{l}</span></div>)}</div>
        <div className="pay-k" style={{ margin: '14px 0 6px' }}>10-day roadmap</div>
        <div className="pb-road" role="tablist" aria-label="Training days">{p.days.map((d) => {
          const ok = done.has(playbookDayStep(d.n))
          return <button key={d.n} type="button" role="tab" aria-selected={open === d.n} className={'pb-day' + (ok ? ' ok' : '') + (open === d.n ? ' on' : '')} onClick={() => setOpen(open === d.n ? null : d.n)}>
            <small>Day {String(d.n).padStart(2, '0')}</small><b>{d.short}</b>{ok && <i aria-label="done">✓</i>}</button>
        })}</div>
        <div className="sub pb-note">{p.note}</div>
        {day && (
          <div className="pb-detail">
            <div className="pb-dh"><div><div className="pay-k">{day.week}</div><div className="strong">Day {String(day.n).padStart(2, '0')} · {day.title}</div></div>
              <span className="sub">{p.schedule}</span></div>
            <p className="pb-goal"><b>Goal</b> {day.goal}</p>
            <div className="pb-blocks">{day.blocks.map(([t, x]) => <div key={t} className={/huddle/i.test(x) ? 'pb-huddle' : /^lunch/i.test(x) ? 'pb-lunch' : ''}><b>{t}</b><span>{x}</span></div>)}</div>
            <div className="pb-out"><div><b>Day-end outcome</b><span>{day.outcome}</span></div><div><b>Evidence</b><span>{day.evidence}</span></div></div>
            <label className="check" style={{ marginTop: 10 }}>
              <input type="checkbox" checked={done.has(playbookDayStep(day.n))} disabled={busy} onChange={(e) => toggle(day.n, e.target.checked)} />
              <div><div className="check-t">I’ve finished Day {day.n} and my coach signed off the evidence</div>{done.get(playbookDayStep(day.n)) && <div className="sub">{stamp(done.get(playbookDayStep(day.n))!)}</div>}</div>
            </label>
          </div>
        )}
        <details className="pb-more"><summary>What success looks like</summary>
          <div className="pb-rows">{p.checkpoints.map(([k, v]) => <div key={k}><b>{k}</b><span>{v}</span></div>)}</div></details>
        <details className="pb-more"><summary>Daily cadence &amp; tools</summary>
          <ul className="pb-list">{p.cadence.map((t) => <li key={t}>{t}</li>)}</ul><p className="sub"><b>Primary tools:</b> {p.tools}</p></details>
        <details className="pb-more"><summary>Week 3 readiness &amp; coach sign-off</summary>
          <p className="sub">{p.week3.intro}</p>
          <div className="pb-rows">{p.week3.standards.map(([k, v]) => <div key={k}><b>{k}</b><span>{v}</span></div>)}</div>
          <div className="pay-k" style={{ margin: '12px 0 6px' }}>Day 10 readiness scorecard</div>
          <ul className="pb-list pb-checks">{p.scorecard.map((t) => <li key={t}>{t}</li>)}</ul>
          <div className="pay-k" style={{ margin: '12px 0 6px' }}>Readiness decision</div>
          <div className="pb-rows">{p.decisions.map(([k, v]) => <div key={k}><b>{k}</b><span>{v}</span></div>)}</div></details>
        <details className="pb-more"><summary>Program boundaries</summary>
          <ul className="pb-list">{p.boundaries.map((t) => <li key={t}>{t}</li>)}</ul>{p.version && <p className="sub">{p.version}</p>}</details>
      </div>
    </section>
  )
}

/** The sandbox's shared practice logins (no client data behind them), from the agency's own records. */
function SandboxLoginList({ s }: { s: SandboxLogins }) {
  return (
    <div className="sbx">
      <div className="pay-k" style={{ margin: '12px 0 6px' }}>Practice logins: use any one</div>
      {s.note && <div className="sbx-note">{s.note}</div>}
      <div className="sbx-grid">{s.logins.map((l) => <div key={l.user}><span>User ID</span><b>{l.user}</b><span>Password</span><b>{l.password}</b></div>)}</div>
    </div>
  )
}

function TaskStep({ n, step, done, uid, onDone, extra }: { n: number; step: OnboardingStep; done?: Progress; uid: string; onDone: () => void; extra?: React.ReactNode }) {
  const { me } = useAuth()
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const kind = step.kind || 'task'
  const toggle = async (on: boolean) => { setBusy(true); try { await markStep(uid, step.key, on); onDone() } catch (e) { alert(String((e as Error)?.message || e)) } finally { setBusy(false) } }
  const label = done ? (kind === 'ack' ? 'Agreed' : kind === 'upload' ? 'Uploaded' : 'Done') : kind === 'ack' ? 'Read & agree' : kind === 'upload' ? 'Upload certificate' : 'To do'
  return (
    <section className={'panel ob-step' + (done ? ' ob-done' : '')}>
      <div className="ob-num">{done ? '✓' : n}</div>
      <div className="ob-body">
        <div className="ob-h"><div className="strong">{step.title}</div>
          <span className={'pill ' + (done ? 'pill-good' : kind === 'task' ? 'pill-muted' : 'pill-warn')}>{label}</span></div>
        <div className="sub">{step.description}</div>
        {step.attachment && (
          <a className="ob-file" href={step.attachment.href} download={step.attachment.file} onClick={() => { markStep(uid, step.key + ':file', true).catch(() => { /* the download still happens */ }) }}>
            <span className="ob-file-i">⬇</span><span><b>{step.attachment.label}</b><small>Attachment · download</small></span>
          </a>
        )}
        {step.body && (
          <div className="ob-policy">{step.body.map((t, i) => t.startsWith('• ') ? <div key={i} className="ob-bullet">{t.slice(2)}</div> : <p key={i} className={t.endsWith(':') ? 'strong' : ''}>{t}</p>)}</div>
        )}
        {step.steps && <ol className="ob-steps">{step.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>}
        {step.links && (
          <>
            <div className="pay-k" style={{ margin: '10px 0 6px' }}>{step.key === 'bookmarks' ? 'Included bookmarks' : 'Link'}</div>
            <div className="ob-links">{step.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noreferrer"><b>{l.label}</b><small>{l.url.replace(/^https:\/\//, '').replace(/\/$/, '')}</small></a>)}</div>
          </>
        )}
        {extra}
        {kind === 'upload' ? (
          <div className="row-actions" style={{ marginTop: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <input ref={file} type="file" accept="application/pdf,image/*" style={{ display: 'none' }} onChange={async (e) => {
              const f = e.target.files?.[0]; e.target.value = ''
              if (!f || !me) return
              setBusy(true)
              try { await uploadCertificate(me.agency_id, uid, step.key, f, me.display_name || 'New hire'); onDone() } catch (err) { alert('Upload failed: ' + String((err as Error)?.message || err)) } finally { setBusy(false) }
            }} />
            <button className={done ? 'btn-ghost' : 'btn-primary'} disabled={busy} onClick={() => file.current?.click()}>{busy ? 'Uploading…' : done ? 'Upload again' : 'Upload certificate (PDF or photo)'}</button>
            {done && <span className="sub">{stamp(done)}</span>}
          </div>
        ) : (
          <label className="check" style={{ marginTop: 10 }}>
            <input type="checkbox" checked={!!done} disabled={busy} onChange={(e) => toggle(e.target.checked)} />
            <div><div className="check-t">{step.doneLabel}</div>{done && <div className="sub">{kind === 'ack' ? `Agreed ${issuedAt(done.done_at)}` : stamp(done)}</div>}</div>
          </label>
        )}
      </div>
    </section>
  )
}

/** Admins: the handbook (upload / replace), and every new hire: start date and days in, onboarding progress, when they
 *  downloaded the handbook and the bookmarks file, the steps they've checked off, and Farmers University lessons. */
function HandbookAdmin({ handbook, onDone }: { handbook: Handbook | null; onDone: () => void }) {
  const { me } = useAuth()
  const file = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState('')
  const [reload, setReload] = useState(0)
  const today = new Date().toISOString().slice(0, 10)
  const hires = useAsync(async () => {
    const [staff, prog, profiles, hr, fu, fuProg, certs] = await Promise.all([
      supabase.from('staff_accounts').select('user_id, display_name, email, role, active, created_at').eq('role', 'new_hire').then((r) => (r.error ? [] : r.data as { user_id: string; display_name: string; email: string | null; active: boolean; created_at: string }[])),
      supabase.from('onboarding_progress').select('user_id, step, done_at').then((r) => (r.error ? [] : r.data as (Progress & { user_id: string })[])),
      supabase.from('new_hire_profiles').select('user_id, start_date, manager').then((r) => (r.error ? [] : r.data as { user_id: string; start_date: string | null; manager: string | null }[])),
      supabase.from('hr_staff').select('name, hired_on').then((r) => (r.error ? [] : r.data as { name: string; hired_on: string | null }[])),
      getReference<{ courses: unknown[] }[]>('fu_modules').catch(() => null),
      supabase.from('training_progress').select('user_id, status').eq('status', 'Completed').then((r) => (r.error ? [] : r.data as { user_id: string }[])),
      supabase.from('documents').select('*').eq('category', 'onboarding').then((r) => (r.error ? [] : r.data as Doc[])),
    ])
    const fuTotal = (fu || []).reduce((a, m) => a + (m.courses?.length || 0), 0)
    return staff.filter((s) => s.active).map((s) => {
      const p = profiles.find((x) => x.user_id === s.user_id)
      const hired = hr.find((x) => x.name.trim().toLowerCase() === s.display_name.trim().toLowerCase())?.hired_on
      const steps = new Map(prog.filter((x) => x.user_id === s.user_id).map((x) => [x.step, x.done_at]))
      const keys = REQUIRED_STEPS
      const fuDone = fuProg.filter((x) => x.user_id === s.user_id).length
      return { ...s, start: p?.start_date || hired || s.created_at.slice(0, 10), startSet: !!(p?.start_date || hired), manager: p?.manager || '', steps,
        done: keys.filter((k) => steps.has(k)).length, of: keys.length, fuDone, fuTotal,
        certs: certs.filter((d) => d.storage_path.includes(`/onboarding/${s.user_id}/`)).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))) }
    }).sort((a, b) => b.start.localeCompare(a.start))
  }, [handbook?.doc.id, reload])
  const days = (d: string) => Math.max(0, Math.round((Date.parse(today) - Date.parse(d)) / 86400000))
  const saveProfile = async (user_id: string, patch: { start_date?: string | null; manager?: string | null }) => {
    const { error } = await supabase.from('new_hire_profiles').upsert({ user_id, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'agency_id,user_id' })
    if (error) alert(error.message); else setReload((n) => n + 1)
  }
  // every new hire starts as an SDR: when training is done, they move to the SDR role (and its pages)
  const toSdr = async (user_id: string, name: string) => {
    if (!confirm(`Move ${name} to the SDR role? They'll get the SDR pages (Hunter Goal Scoreboard, My Pay, My Commissions, Work, Chat…) and leave this list.`)) return
    setBusy('Moving…')
    try {
      const { data, error } = await supabase.functions.invoke('staff-admin', { body: { action: 'update', user_id, role: 'sdr' } })
      if (error || data?.error) throw new Error(data?.error || error?.message)
      setReload((n) => n + 1)
    } catch (e) { alert('Could not change the role: ' + String((e as Error)?.message || e)) } finally { setBusy('') }
  }
  const list = hires.data || []
  const hb = list.filter((h) => h.steps.has(HANDBOOK_STEP)).length, onboarded = list.filter((h) => h.done === h.of).length
  const fuAvg = list.length && list[0].fuTotal ? Math.round((list.reduce((a, h) => a + h.fuDone / h.fuTotal, 0) / list.length) * 100) : 0
  const when = (iso?: string) => (iso ? issuedAt(iso).replace(/^\w+ /, '').replace(':00 ', ' ').replace(/:\d\d (AM|PM)/, ' $1') : '')
  return (
    <>
      <Panel title="New hires" sub={`Admins only · every new hire starts as an SDR in training · after ${ONBOARDING_DAYS} days with every step done they move to SDR and the full app automatically (or move them now)`}>
        {!hires.data ? <Loading /> : (
          <>
            <Tiles>
              <Tile label="New hires" value={list.length} sub={`${list.filter((h) => days(h.start) <= 30).length} started in the last 30 days`} />
              <Tile label="Handbook downloaded" value={`${hb} / ${list.length}`} sub="unlocks Farmers University" tone={list.length && hb === list.length ? 'good' : undefined} />
              <Tile label="Onboarding complete" value={`${onboarded} / ${list.length}`} sub="every step checked off" tone={list.length && onboarded === list.length ? 'good' : undefined} />
              <Tile label="Farmers University" value={`${fuAvg}%`} sub="average lessons signed off" />
            </Tiles>
            {list.length ? (
              <div className="tbl-wrap"><table className="tbl ob-hires">
                <thead><tr><th>New hire</th><th>Start · full access</th><th>Onboarding</th><th>Farmers University</th><th /></tr></thead>
                <tbody>{list.map((h) => {
                  const full = new Date(Date.parse(h.start) + ONBOARDING_DAYS * 86400000).toISOString().slice(0, 10)
                  const ready = h.done === h.of && full <= today
                  return (
                  <tr key={h.user_id}>
                    <td><div className="strong">{h.display_name}</div><div className="sub">{h.email}</div>
                      <input className="fld" style={{ marginTop: 4, maxWidth: 170 }} placeholder="Manager / trainer" defaultValue={h.manager} onBlur={(e) => e.target.value !== h.manager && saveProfile(h.user_id, { manager: e.target.value || null })} aria-label={`${h.display_name} manager`} /></td>
                    <td><input className="fld" type="date" style={{ maxWidth: 150 }} defaultValue={h.start} onBlur={(e) => e.target.value && e.target.value !== h.start && saveProfile(h.user_id, { start_date: e.target.value })} aria-label={`${h.display_name} start date`} />
                      <div className="sub">{h.start > today ? `starts in ${Math.round((Date.parse(h.start) - Date.parse(today)) / 86400000)} days` : `day ${Math.min(days(h.start) + 1, ONBOARDING_DAYS)} of ${ONBOARDING_DAYS}`}{h.startSet ? '' : ' · login created'}</div>
                      <div className="sub">{ready ? 'Ready — moves to SDR tonight' : `Full access ${mdy(full)}${h.done === h.of ? '' : ' if every step is done'}`}</div></td>
                    <td style={{ minWidth: 260 }}><b>{h.done} of {h.of} steps</b><div className="pay-bar" style={{ height: 6, margin: '6px 0 8px' }}><div className="pay-fill" style={{ width: (h.done / h.of) * 100 + '%' }} /></div>
                      <div className="ob-chips">{REQUIRED_STEPS.map((k) => (
                        <span key={k} className={'ob-chip' + (h.steps.get(k) ? ' on' : '')} title={h.steps.get(k) ? `Done ${when(h.steps.get(k))}` : 'Not yet'}>{h.steps.get(k) ? '✓' : '○'} {STEP_SHORT[k] || k}{h.steps.get(k) ? <small>{when(h.steps.get(k)).replace(/ \d{4}/, '')}</small> : null}</span>
                      ))}</div>
                      {h.steps.get('bookmarks:file') && <div className="sub" style={{ marginTop: 4 }}>Bookmarks file downloaded {when(h.steps.get('bookmarks:file'))}</div>}
                      {h.certs[0] && <div className="sub" style={{ marginTop: 4 }}>Harassment certificate: <button className="linkbtn" onClick={() => openDoc(h.certs[0])}>View</button></div>}
                    </td>
                    <td style={{ minWidth: 130 }}>{h.fuTotal ? <><b>{h.fuDone} of {h.fuTotal}</b><div className="pay-bar" style={{ height: 6, margin: '6px 0 0' }}><div className="pay-fill" style={{ width: (h.fuDone / h.fuTotal) * 100 + '%' }} /></div>
                      <div className="sub">{h.steps.get(HANDBOOK_STEP) ? 'lessons signed off' : 'locked until the handbook'}</div></> : '—'}</td>
                    <td className="r"><button className="btn-ghost" disabled={!!busy} onClick={() => toSdr(h.user_id, h.display_name)}>Move to SDR now</button></td>
                  </tr>
                )})}</tbody>
              </table></div>
            ) : <Empty>No one has the New hire role right now. Add someone under Settings › Team & access with the role “New hire”.</Empty>}
          </>
        )}
      </Panel>
      <Panel title="Employee handbook" sub="Admins only · new hires download it first, and anyone can ask it questions">
        <div className="ob-admin">
          <div className="sub">{handbook ? `${handbook.doc.file_name} · uploaded ${issuedAt(handbook.updated_at)}` : 'Not uploaded yet — new hires can’t start training until it is.'}</div>
          <input ref={file} type="file" accept="application/pdf,.pdf,.txt" style={{ display: 'none' }} onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ''
            if (!f || !me) return
            setBusy('Uploading and reading the handbook…')
            try { const r = await uploadHandbook(f, me.agency_id); if (!r.read) alert('The handbook is uploaded and new hires can download it. Its text couldn’t be read here, so “ask the handbook” questions won’t have it.'); onDone() } catch (err) { alert('Upload failed: ' + String((err as Error)?.message || (err as { error?: string })?.error || err)) } finally { setBusy('') }
          }} />
          <button className="btn-primary" disabled={!!busy} onClick={() => file.current?.click()}>{busy || (handbook ? 'Replace handbook' : 'Upload handbook (PDF)')}</button>
        </div>
      </Panel>
    </>
  )
}
