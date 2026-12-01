import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth'
import { isAdmin } from '../../lib/data'
import type { ClientPolicy } from '../../lib/client'

/** Owners and admins, previewing a client's portal, file documents straight onto that client: pick the policy and what
 *  kind of document it is, choose the files, and they show in the client's portal right away (no renaming needed).
 *  Hidden from everyone else (and from the client's own portal); the database only lets owners and admins file them. */
const KINDS: { cat: string; label: string; title?: string }[] = [
  { cat: 'dec', label: 'Declarations / dec page' },
  { cat: 'renewal', label: 'Renewal', title: 'Renewal' },
  { cat: 'binder', label: 'Binder' },
  { cat: 'wc', label: 'WC info page' },
  { cat: 'coi', label: 'Certificate (COI)' },
  { cat: 'other', label: 'Other (uses the file name)' },
]
const tight = (s: string | null | undefined) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '')
const LABEL: Record<string, string> = { dec: 'Declarations', binder: 'Binder', wc: 'WC info page', coi: 'Certificate' }

export default function PortalDocUpload({ accountId, insured, policies, onDone }: { accountId: string; insured: string; policies: ClientPolicy[]; onDone: () => void }) {
  const { me } = useAuth()
  const [pol, setPol] = useState(policies[0]?.policy_number || '')
  const [kind, setKind] = useState('dec')
  const [busy, setBusy] = useState(false)
  const [log, setLog] = useState<{ file: string; ok: boolean; note: string }[]>([])
  if (!me || !isAdmin(me.role)) return null

  const run = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true); setLog([])
    const k = KINDS.find((x) => x.cat === kind)!
    const out: typeof log = []
    for (const f of Array.from(files)) {
      const ext = (f.name.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || 'pdf'
      const base = f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim()
      const id = `${kind}-${accountId}-${tight(pol) || 'acct'}-${tight(f.name).slice(0, 40)}`
      // a new file name each upload: storage can't replace a file the uploader isn't allowed to read until it's filed
      const path = `${me.agency_id}/${kind}/${id}-${Date.now()}.${ext}`
      const up = await supabase.storage.from('documents').upload(path, f, { upsert: false, contentType: f.type || 'application/pdf' })
      if (up.error) { out.push({ file: f.name, ok: false, note: up.error.message }); setLog([...out]); continue }
      const title = kind === 'other' ? base : `${k.title || LABEL[kind] || k.label} — ${insured}`
      const { error } = await supabase.from('documents').upsert({
        id, category: kind, account_id: accountId, policy_number: pol || null, title,
        file_name: f.name, mime: f.type || 'application/pdf', storage_path: path, size_bytes: f.size, admin_only: false, uploaded: true,
      })
      out.push({ file: f.name, ok: !error, note: error ? error.message : `${k.label}${pol ? ' · policy ' + pol : ''}` }); setLog([...out])
    }
    setBusy(false); onDone()
  }

  return (
    <div className="pdu">
      <p className="pdu-k">Admin only · add documents to this client’s portal</p>
      <div className="pdu-row">
        <select className="fld" value={pol} onChange={(e) => setPol(e.target.value)} aria-label="Policy">
          {policies.map((p) => <option key={p.id} value={p.policy_number || ''}>{p.policy_number || 'No number'} · {p.carrier || ''} {p.product || ''}</option>)}
          <option value="">Not tied to a policy</option>
        </select>
        <select className="fld" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Document type">
          {KINDS.map((x) => <option key={x.cat} value={x.cat}>{x.label}</option>)}
        </select>
        <label className={'btn-primary pdu-btn' + (busy ? ' disabled' : '')}>
          {busy ? 'Uploading…' : '⬆ Upload documents'}
          <input type="file" multiple accept=".pdf,image/*,.doc,.docx" hidden disabled={busy} onChange={(e) => { run(e.target.files); e.target.value = '' }} />
        </label>
      </div>
      {!!log.length && <ul className="pdu-log">{log.map((l, i) => <li key={i} className={l.ok ? 'ok' : 'bad'}>{l.ok ? '✓' : '✗'} {l.file} — {l.note}</li>)}</ul>}
    </div>
  )
}
