import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Empty, ErrorBox, Loading, PageHead, Panel, Search } from '../components/ui'
import { getDocs, getReference, openDoc } from '../lib/books'
import { useAsync } from '../lib/useAsync'
import { useAuth } from '../auth'
import { can } from '../lib/access'
import { getLogins, loginsFor, type Login } from '../lib/logins'
import LoginCreds from '../components/LoginCreds'
import CarrierGuide from '../components/CarrierGuide'
import Passwords from './Passwords'
import { useSearchParams } from 'react-router-dom'
import { SeasonEmoji } from '../components/SeasonIcon'

const Coi = lazy(() => import('./Coi'))

type T = 'forms' | 'coi' | 'markets' | 'appetite' | 'kb' | 'platforms' | 'passwords'
const TABS: { key: T; label: string }[] = [
  { key: 'forms', label: 'Forms & guides' }, { key: 'coi', label: 'COI generator' }, { key: 'markets', label: 'Carrier markets' },
  { key: 'appetite', label: 'Farmers appetite guide' }, { key: 'kb', label: 'Farmers Q&A' }, { key: 'platforms', label: 'Platforms' },
]

/** each section's box on the board: its icon and a line on what's inside */
const BOX: Record<T, { icon: string; note: string }> = {
  passwords: { icon: '🔑', note: 'Carrier and platform logins' },
  coi: { icon: '📄', note: 'Make a certificate in a minute' },
  markets: { icon: '🏢', note: 'Who writes what, and how to reach them' },
  appetite: { icon: '🎯', note: 'What Farmers will and won’t write' },
  forms: { icon: '📚', note: 'Applications, forms and how-tos' },
  kb: { icon: '💬', note: 'Answers to the common Farmers questions' },
  platforms: { icon: '🖥️', note: 'The systems the agency works in' },
}

export default function Resources() {
  const { me } = useAuth()
  const pw = can(me, 'passwords')
  const [params, setParams] = useSearchParams()
  // Passwords is its own permission, so someone can have it with the rest of Resources switched off.
  const tabs = [...(pw ? [{ key: 'passwords' as T, label: 'Agency passwords' }] : []), ...(can(me, 'resources') ? TABS : [])]
  const asked = params.get('tab') as T | null
  // the board of boxes is the front page; a box opens its section under the board (and the address remembers it)
  const [tab, setTab] = useState<T | null>(asked && tabs.some((t) => t.key === asked) ? asked : null)
  const below = useRef<HTMLDivElement>(null)
  const open = (k: T) => { setTab(k); setParams((p) => { p.set('tab', k); return p }, { replace: true }) }
  useEffect(() => { if (tab) below.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }) }, [tab])
  const { data, error } = useAsync(async () => {
    const [resources, markets, bi, kb, systems, docs] = await Promise.all([
      getReference<any[]>('resources'), getReference<any[]>('markets'), getReference<any>('farmers_bi'),
      getReference<any[]>('farmers_kb'), getReference<any[]>('systems'), getDocs(),
    ])
    const logins = pw ? await getLogins().catch(() => [] as Login[]) : []
    return { resources: resources || [], markets: markets || [], bi, kb: kb || [], systems: systems || [], docs, logins }
  }, [pw])
  const sub = `Forms, the COI generator, carrier markets, the Farmers appetite guide${pw ? ', platforms and the agency passwords' : ' and the platforms the agency works in'}. Click a box to open it.`
  const head = <PageHead kicker="Agency Management" title="Agency Resources" sub={sub} />
  if (error) return <>{head}<ErrorBox error={error} /></>
  if (!data) return <>{head}<Loading /></>
  const count: Record<T, { n: number | string; unit: string }> = {
    passwords: { n: data.logins.length, unit: data.logins.length === 1 ? 'login' : 'logins' },
    coi: { n: 'COI', unit: 'generator' },
    markets: { n: data.markets.length, unit: data.markets.length === 1 ? 'carrier' : 'carriers' },
    appetite: { n: data.bi?.rows?.length || 0, unit: 'classes' },
    forms: { n: data.resources.length, unit: data.resources.length === 1 ? 'resource' : 'resources' },
    kb: { n: data.kb.length, unit: data.kb.length === 1 ? 'answer' : 'answers' },
    platforms: { n: data.systems.length, unit: data.systems.length === 1 ? 'platform' : 'platforms' },
  }
  const label = tabs.find((t) => t.key === tab)?.label
  return (
    <>
      <div className="ts hd rs">
        <div className="ts-head">
          <div>
            <p className="hd-kick">Agency Management</p>
            <p className="hd-title">Agency Resources</p>
            <p className="ts-date">{sub}</p>
          </div>
        </div>
        <div className="ts-kpis rs-kpis">
          {tabs.map((t) => (
            <button key={t.key} type="button" className={'ts-k rs-k' + (tab === t.key ? ' hero on' : '')} aria-pressed={tab === t.key} onClick={() => open(t.key)}>
              <span><i aria-hidden="true"><SeasonEmoji e={BOX[t.key].icon} size="2.4em" /></i> {t.label}</span>
              <b>{count[t.key].n}<small> {count[t.key].unit}</small></b>
              <em>{BOX[t.key].note}</em>
              <u className="rs-go">{tab === t.key ? 'Open below ↓' : 'Open ›'}</u>
            </button>
          ))}
        </div>
      </div>
      <div ref={below} className="rs-below">
        {tab && <div className="rs-h"><h2><SeasonEmoji e={BOX[tab].icon} /> {label}</h2><button type="button" className="btn-ghost" onClick={() => { setTab(null); setParams((p) => { p.delete('tab'); return p }, { replace: true }); window.scrollTo?.({ top: 0, behavior: 'smooth' }) }}>↑ Back to all resources</button></div>}
        {tab === 'forms' && <Forms resources={data.resources} docs={data.docs} />}
        {tab === 'coi' && <Suspense fallback={<Loading />}><Coi /></Suspense>}
        {tab === 'markets' && <><CarrierGuide markets={data.markets} logins={data.logins} bi={data.bi?.rows} /><Markets markets={data.markets} logins={data.logins} /></>}
        {tab === 'appetite' && <Appetite bi={data.bi} />}
        {tab === 'kb' && <Kb kb={data.kb} />}
        {tab === 'platforms' && <Platforms systems={data.systems} logins={data.logins} pw={pw} />}
        {tab === 'passwords' && pw && <Passwords embedded />}
      </div>
    </>
  )
}

function Forms({ resources, docs }: { resources: any[]; docs: any[] }) {
  const cats = [...new Set(resources.map((r) => r.cat))]
  return <>{cats.map((c) => (
    <Panel key={c} title={c}>
      <div className="cards">
        {resources.filter((r) => r.cat === c).map((r) => {
          const d = docs.find((x) => x.id === r.document_id)
          return (
            <div key={r.id} className="card">
              <div className="card-t">{r.title}</div>
              {r.note && <div className="card-s">{r.note}</div>}
              {r.fillable && <span className="pill pill-good" style={{ alignSelf: 'flex-start' }}>Fillable PDF</span>}
              {d && <div className="row-actions"><button className="linkbtn" onClick={() => openDoc(d)}>Open</button><button className="linkbtn" onClick={() => openDoc(d, true)}>Download</button></div>}
              {/* a blank form served with the app (public/forms) rather than from the agency's documents */}
              {!d && r.url && <div className="row-actions"><a className="linkbtn" href={r.url} target="_blank" rel="noreferrer">Open</a><a className="linkbtn" href={r.url} download>Download</a></div>}
            </div>
          )
        })}
      </div>
    </Panel>
  ))}</>
}

function Markets({ markets, logins }: { markets: any[]; logins: Login[] }) {
  return <>{markets.map((m) => (
    <Panel key={m.key} title={m.label} sub={m.note}>
      <div className="cards">
        {(m.carriers || []).map((c: any, i: number) => (
          <div key={c.name + i} className="card">
            <div className="sub" style={{ fontWeight: 800 }}>#{i + 1}</div>
            {c.logo ? <img className="carrier-logo" src={c.logo} alt={c.name} /> : null}
            <div className="card-t">{c.name}</div>
            {c.blurb && <div className="card-s">{c.blurb}</div>}
            {c.portal && <a href={c.portal} target="_blank" rel="noreferrer">{c.portalLabel || 'Open portal'} ↗</a>}
            <LoginCreds logins={loginsFor(logins, c)} />
          </div>
        ))}
      </div>
    </Panel>
  ))}</>
}

function Appetite({ bi }: { bi: any }) {
  const [q, setQ] = useState('')
  const [sec, setSec] = useState('all')
  const rows: any[] = bi?.rows || []
  const cols = useMemo(() => [...new Set(rows.flatMap((r) => Object.keys(r.c || {})))], [rows])
  if (!bi) return <Empty>The appetite guide isn’t loaded.</Empty>
  const secs = Object.keys(bi.sections || {})
  const shown = rows.filter((r) => (sec === 'all' || r.s === sec) && (!q || `${r.d} ${r.sic} ${r.n}`.toLowerCase().includes(q.toLowerCase())))
  const tone = (v: string) => (v === 'Y' ? 'pill-good' : v === 'N' ? 'pill-bad' : v === 'M' ? 'pill-warn' : 'pill-muted')
  const section = sec !== 'all' ? bi.sections[sec] : null
  return (
    <>
      <Panel title={bi.title} sub={<>{bi.code} · {Object.entries(bi.legend || {}).map(([k, v]) => `${k} = ${v}`).join(' · ')}</>}
        right={<div className="filters">
          <select value={sec} onChange={(e) => setSec(e.target.value)}><option value="all">All classes</option>{secs.map((s) => <option key={s}>{s}</option>)}</select>
          <Search value={q} onChange={setQ} placeholder="Business type or SIC" />
        </div>}>
        {section && <><div className="note-box">{section.text}</div>{section.tips && <div className="note-box"><b>Tips: </b>{section.tips}</div>}</>}
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Business</th><th>SIC</th>{cols.map((c) => <th key={c} className="r">{c}</th>)}</tr></thead>
            <tbody>
              {shown.slice(0, 400).map((r, i) => (
                <tr key={i}>
                  <td><div className="strong">{r.d}</div><div className="sub">{r.s} · p.{r.p}{r.n ? ' · ' + r.n : ''}</div></td>
                  <td className="mono">{r.sic}</td>
                  {cols.map((c) => <td key={c} className="r">{r.c?.[c] ? <span className={'pill ' + tone(r.c[c])}>{r.c[c]}</span> : ''}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!shown.length && <Empty>No classes match.</Empty>}
      </Panel>
    </>
  )
}

function Kb({ kb }: { kb: any[] }) {
  const [q, setQ] = useState('')
  const shown = kb.filter((k) => !q || `${k.t} ${k.a} ${(k.k || []).join(' ')}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <Panel title="Farmers quick answers" right={<Search value={q} onChange={setQ} />}>
      {shown.map((k, i) => <details key={i} className="plan"><summary className="strong" style={{ cursor: 'pointer' }}>{k.t}</summary><div className="note-box">{k.a}</div></details>)}
      {!shown.length && <Empty>No answers match.</Empty>}
    </Panel>
  )
}

function Platforms({ systems, logins, pw }: { systems: any[]; logins: Login[]; pw: boolean }) {
  return (
    <Panel title="Platforms the agency signs into" sub={pw ? 'Logins come from the Agency passwords tab — copy the username and password, then open the site.' : 'Ask an admin to switch on Agency passwords for you to see the logins here.'}>
      <div className="cards">
        {systems.map((s) => (
          <div key={s.id} className="card">
            <div className="card-t">{s.name}</div>
            <div className="sub" style={{ fontWeight: 700 }}>{s.kind}</div>
            <div className="card-s">{s.note}</div>
            {s.url && <a href={s.url} target="_blank" rel="noreferrer">Open ↗</a>}
            <LoginCreds logins={loginsFor(logins, s)} />
          </div>
        ))}
      </div>
    </Panel>
  )
}
