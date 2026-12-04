// On a policy in Books that's expired or renewing within 60 days: "Upload renewal" files the renewal as proof with the
// client's documents (Claude reads it and fills the new term in, when the agency has a key), and only then can the policy
// be marked renewed (the new term and premium). Plus the policy's notes. A renewed policy shows when, by whom and from what. Owners and admins update policies; everyone on
// staff reads and adds notes.
import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth'
import { isAdmin } from '../lib/data'
import { daysUntil, isClosed, type BookPolicy } from '../lib/books'
import { mdy, money2, todayPacific } from '../lib/format'
import { addNote, applyRenewal, deleteNote, getNotes, lastRenewal, nextTerm, readRenewal, uploadRenewal, type PolicyNote, type RenewalFields } from '../lib/renewals'

type Draft = { effective: string; expiration: string; premium: string; policy_number: string }

export default function PolicyRenewal({ policy, onChange }: { policy: BookPolicy; onChange?: () => void }) {
  const { me } = useAuth()
  const admin = isAdmin(me?.role)
  const who = me?.display_name || 'Staff'
  const today = todayPacific()
  const days = daysUntil(policy.expiration, today)
  const due = !isClosed(policy) && days != null && days <= 60
  const last = lastRenewal(policy)
  const [open, setOpen] = useState<'renew' | 'notes' | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [ai, setAi] = useState<RenewalFields | null>(null)
  const [docId, setDocId] = useState<string | null>(null)
  const [busy, setBusy] = useState(''), [msg, setMsg] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const [notes, setNotes] = useState<PolicyNote[] | null>(null), [note, setNote] = useState('')
  const loadNotes = () => getNotes(policy.id).then(setNotes).catch(() => setNotes([]))
  useEffect(() => { if (open === 'notes' && notes == null) void loadNotes() }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const start = policy.expiration || today
  const blank = (): Draft => ({ effective: start, expiration: nextTerm(start, /auto/i.test(policy.product || '') ? 6 : 12), premium: policy.premium != null ? String(policy.premium) : '', policy_number: policy.policy_number || '' })

  const onFile = async (f: File | null | undefined) => {
    if (!f || !me) return
    setOpen('renew'); setMsg(''); setAi(null)
    try {
      setBusy('Filing the renewal…')
      const id = await uploadRenewal(f, policy, me.agency_id)
      setDocId(id)
      setBusy('Reading the renewal…')
      try {
        const r = await readRenewal(f, policy)
        setAi(r)
        const d = blank()
        setDraft({ effective: r.effective || d.effective, expiration: r.expiration || d.expiration, premium: r.premium != null ? String(r.premium) : d.premium, policy_number: r.policy_number || d.policy_number })
        setMsg('Filed with the client’s documents. Check what was read below, then Save.')
      } catch (e) {
        setDraft(draft || blank())
        const why = String((e as Error)?.message || e)
        // without the agency's Claude key there's nothing to read with: just say it's filed
        setMsg(/no claude api key/i.test(why) ? 'Filed with the client’s documents. Enter the new term below, then Save.' : `Filed with the client’s documents, but it couldn’t be read automatically (${why}). Enter the new term below.`)
      }
    } catch (e) { setMsg('Not filed: ' + String((e as Error)?.message || e)) }
    finally { setBusy(''); if (file.current) file.current.value = '' }
  }

  const save = async () => {
    if (!draft) return
    if (!docId) { setMsg('Upload the renewal first: a policy can only be marked renewed with the renewal on file.'); return }
    if (!draft.effective || !draft.expiration || draft.expiration <= draft.effective) { setMsg('The new term needs a start and an end after it.'); return }
    const prem = draft.premium.trim() === '' ? null : Number(draft.premium.replace(/[^0-9.]/g, ''))
    setBusy('Saving…'); setMsg('')
    try {
      await applyRenewal(policy, { effective: draft.effective, expiration: draft.expiration, premium: prem != null && isFinite(prem) ? prem : null, policy_number: draft.policy_number.trim() || null }, who, docId, ai ? 'ai' : 'manual')
      setOpen(null); setDraft(null); setAi(null); setDocId(null); onChange?.()
    } catch (e) { setMsg('Not saved: ' + String((e as Error)?.message || e)) }
    finally { setBusy('') }
  }

  const post = async () => {
    if (!note.trim()) return
    setBusy('Saving note…')
    try { await addNote(policy, note, who); setNote(''); await loadNotes() } catch (e) { setMsg('Note not saved: ' + String((e as Error)?.message || e)) } finally { setBusy('') }
  }

  return (
    <div className="prn">
      {last && <p className="prn-done">✅ Renewed {mdy(last.on.slice(0, 10))} by {last.by}{last.from_exp && last.to_exp ? ` · term ${mdy(last.from_exp)} → ${mdy(last.to_exp)}` : ''}{last.premium_after != null && last.premium_before != null && last.premium_after !== last.premium_before ? ` · ${money2(last.premium_before)} → ${money2(last.premium_after)}` : ''}{last.source === 'ai' ? ' · read from the renewal' : ''}</p>}
      <div className="prn-row">
        {due && admin && <>
          <button type="button" className="btn-ghost prn-b" disabled={!!busy} onClick={() => file.current?.click()} title="Upload the renewal to mark this policy renewed">⬆ Upload renewal to mark renewed</button>
          <input ref={file} type="file" accept=".pdf,image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        </>}
        <button type="button" className="btn-ghost prn-b" onClick={() => setOpen(open === 'notes' ? null : 'notes')}>📝 Notes{notes?.length ? ` (${notes.length})` : ''}</button>
        {busy && <span className="sub">{busy}</span>}
      </div>
      {msg && <p className="prn-msg">{msg}</p>}
      {open === 'renew' && draft && docId && (
        <div className="prn-form">
          {ai && <p className="prn-ai">🤖 Read from the renewal{ai.summary ? `: ${ai.summary}` : ''}{ai.carrier ? ` · ${ai.carrier}` : ''}{ai.product ? ` · ${ai.product}` : ''}</p>}
          <label>New term starts<input className="fld" type="date" value={draft.effective} onChange={(e) => setDraft({ ...draft, effective: e.target.value })} /></label>
          <label>New term ends<input className="fld" type="date" value={draft.expiration} onChange={(e) => setDraft({ ...draft, expiration: e.target.value })} /></label>
          <label>Renewal premium<input className="fld" inputMode="decimal" value={draft.premium} placeholder={policy.premium != null ? String(policy.premium) : ''} onChange={(e) => setDraft({ ...draft, premium: e.target.value })} /></label>
          <label>Policy number<input className="fld" value={draft.policy_number} onChange={(e) => setDraft({ ...draft, policy_number: e.target.value })} /></label>
          <div className="row-actions"><button type="button" className="btn-primary" disabled={!!busy || !docId} onClick={save}>Save as renewed</button><button type="button" className="btn-ghost" onClick={() => { setOpen(null); setMsg('') }}>Cancel</button></div>
          <p className="sub">The renewal is filed with the client’s documents as proof. Saving moves the policy to the new term and keeps a record of who renewed it.</p>
        </div>
      )}
      {open === 'notes' && (
        <div className="prn-notes">
          <div className="prn-add"><textarea className="fld" rows={2} maxLength={4000} placeholder="Add a note (renewal follow-up, what the client said…)" value={note} onChange={(e) => setNote(e.target.value)} />
            <button type="button" className="btn-primary" disabled={!!busy || !note.trim()} onClick={post}>Add note</button></div>
          {notes == null ? <p className="sub">Loading notes…</p> : !notes.length ? <p className="sub">No notes on this policy yet.</p> : (
            <ul>{notes.map((n) => <li key={n.id}><p>{n.body}</p><small>{n.author || 'Staff'} · {new Date(n.created_at).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'numeric', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}
              {(admin || n.created_by === me?.user_id) && <> · <button type="button" className="linkbtn" onClick={async () => { if (confirm('Remove this note?')) { await deleteNote(n.id).catch(() => {}); void loadNotes() } }}>remove</button></>}</small></li>)}</ul>
          )}
        </div>
      )}
    </div>
  )
}
