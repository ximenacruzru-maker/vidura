import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { can, commissionsOnly, producerPath, ROLE_LABEL, seesDashboard } from '../lib/access'
import { agencyName } from '../lib/data'
import { bookLabel, getAccounts, getBookPolicies, type Account, type BookPolicy } from '../lib/books'
import { money0 } from '../lib/format'
import logo from '../assets/logo.jpg'
import logoHalloween from '../assets/logo-halloween.jpg'
import logoArcade from '../assets/arcade/logo.webp'
import snowman from '../assets/arcade/snowman.png'
import xmasSnowman from '../assets/christmas/mascot-snowman.webp'
import { getLook, onLook, useTheme } from '../lib/theme'
import ArcadeHud from './ArcadeHud'
import { Icon } from './icons'
import LegacyHost, { LEGACY_ROUTES } from './LegacyHost'
import SyncControl from './SyncControl'
import DeclaraAI from './DeclaraAI'
import { ViewAsBanner, ViewAsSwitcher } from './ViewAs'
import ForesightAI from './ForesightAI'
import LifeCelebration from './LifeCelebration'
import SoldAlert from './SoldAlert'
import { HOLIDAY_LOGO, holidayLogoOn } from '../lib/holidayLogo'

/** h: a section heading (sec: the section's key for the themes' decorations; fold: it opens and closes) */
type Item = { h: string; sec?: string; fold?: boolean } | { div: true } | { to: string; label: string; icon: string; show: boolean; also?: string[]; more?: boolean }

/** The app shell, laid out like the original platform: one sidebar, four sections. */
export default function Layout({ children }: { children: ReactNode }) {
  const { me, signOut } = useAuth()
  const { pathname } = useLocation()
  const go = useNavigate()
  const [visited, setVisited] = useState(false)
  const [menu, setMenu] = useState(false)
  // On phones the sidebar is a drawer behind the ☰ button.
  const [drawer, setDrawer] = useState(false)
  // The seasonal Halloween theme has its own logo; every other theme shows the DECLARA tile.
  const [theme, setTheme] = useState(getLook().theme)
  // the holiday logo, in every theme, through Dec 31
  const holiday = holidayLogoOn()
  useEffect(() => onLook((l) => setTheme(l.theme)), [])
  useEffect(() => { if (LEGACY_ROUTES[pathname]) setVisited(true); setMenu(false); setDrawer(false) }, [pathname])
  useEffect(() => {
    if (!drawer) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setDrawer(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawer])

  const c = (k: string) => can(me, k)
  // a new hire sees only the training (and their settings) until their role is changed
  const trainee = me?.role === 'new_hire'
  // "My Commissions only": that page is the whole app
  const only = commissionsOnly(me)
  // on the path to producer: Training (Farmers University) is the first thing in the menu
  const path = producerPath(me) && c('training')
  // The menu, kept short: Home (the Scoreboard, Work & Tickets and the Daily Huddle Report, always open), then Sales, Agency and Team,
  // which fold away (the one you're in stays open, and each remembers being opened), then More and Settings.
  const full: Item[] = [
    { h: 'Home', sec: 'Workspace' },
    { to: '/training', label: 'Training', icon: 'training', show: path },
    // the owner's page is his Space (the team's day); everyone else's is the Hunter Goal Scoreboard
    { to: '/today', label: me?.role === 'owner' ? `${(me?.display_name || '').split(' ')[0]}’s Space` : 'Hunter Goal Scoreboard', icon: 'today', show: !trainee },
    { to: '/work', label: 'Work & Tickets', icon: 'tickets', show: c('work') },
    { to: '/sales', label: 'Daily Huddle Report', icon: 'pulse', show: seesDashboard(me), also: ['/huddle', '/legacy-sales', '/sales-kpis'] },
    { to: '/pay', label: 'My Pay', icon: 'dollar', show: me?.role !== 'owner' && !trainee },
    { to: '/my-commissions', label: 'My Commissions', icon: 'sales', show: me?.role === 'sdr' || me?.role === 'va' },
    { h: 'Sales', sec: 'Performance', fold: true },
    // everyone on staff sees the dashboard; Reports (commissions, pay) stays with the owner and admins
    { to: c('performance') ? '/' : '/dashboard', label: 'Executive Dashboard', icon: 'executive', show: seesDashboard(me), also: ['/legacy-dashboard', '/dashboard'] },
    { to: '/reports', label: 'Reports', icon: 'reports', show: c('performance'), also: ['/commissions', '/sdr', '/year-end', '/legacy-reports', '/legacy-commissions', '/commission-setup', '/legacy-sdr'] },
    { to: '/retention', label: 'Retention', icon: 'renew', show: c('retention') },
    { h: 'Agency', sec: 'Agency Management', fold: true },
    { to: '/books/farmers', label: 'Books of Business', icon: 'book', show: c('books'), also: ['/books'] },
    { to: '/resources', label: 'Agency Resources', icon: 'service', show: c('resources') || c('passwords') },
    { to: '/payments', label: 'Checks & Cash', icon: 'cash', show: c('books') && !trainee },
    { to: '/payroll', label: 'Office Payroll', icon: 'dollar', show: c('payroll') },
    { to: '/commission-sheet', label: 'Commissions', icon: 'sales', show: c('commission_sheet') },
    { h: 'Team', sec: 'Team Development', fold: true },
    // Team Space: the big-screen board of the day (owner, admins, whoever runs the work queue) with Team Chat as its other tab
    { to: '/team', label: 'Team Space', icon: 'proteges', show: c('chat') || c('work_manager') || c('team_space'), also: ['/chat'] },
    { to: '/training', label: trainee ? 'Onboarding' : 'Training', icon: 'training', show: c('training') && !path },
    { to: '/hr', label: c('hr') ? 'HR / Licensing' : 'Licensing', icon: 'licensing', show: !trainee },
    // now-and-then pages, and the game, in the "More" group at the bottom
    { to: '/empire', label: 'Luxury Empire 🎮', icon: 'game', show: !trainee && !only, more: true },
    { to: '/sales-flow', label: 'Sales Flowchart', icon: 'flow', show: c('resources') && !trainee, more: true },
    { to: '/proteges', label: 'Proteges', icon: 'proteges', show: c('proteges'), more: true },
    { div: true },
    { to: '/settings', label: 'Settings', icon: 'settings', show: true },
    { to: '/agencies', label: 'Agencies', icon: 'book', show: !!me?.platform_admin, more: true },
  ]
  const nav: Item[] = only ? [{ h: 'Workspace' }, { to: '/my-commissions', label: 'My Commissions', icon: 'sales', show: true }, { to: '/training', label: 'Farmers University', icon: 'training', show: true }, { div: true }, { to: '/settings', label: 'Settings', icon: 'settings', show: true }] : full
  // pages used now and then sit in a "More" group at the bottom of the menu (open while one of them is open)
  const extra = nav.filter((n): n is Extract<Item, { to: string }> => 'to' in n && n.show && !!n.more)
  const visible = nav.filter((n, i) => {
    if ('to' in n) return n.show && !n.more
    if ('div' in n) return true
    for (const x of nav.slice(i + 1)) { if (!('to' in x)) return false; if (x.show && !x.more) return true }
    return false
  })
  const isOn = (n: { to: string; also?: string[] }) =>
    n.to === '/' ? pathname === '/' || (n.also || []).includes(pathname) : pathname === n.to || pathname.startsWith(n.to + '/') || (n.also || []).some((a) => pathname === a || pathname.startsWith(a + '/'))
  const [moreOpen, setMoreOpen] = useState(false)
  // which folding sections are open (remembered on this device); the one holding the page you're on is always open
  const [opened, setOpened] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('declara_nav_open') || '[]') } catch { return [] } })
  const toggleSec = (h: string) => setOpened((o) => { const next = o.includes(h) ? o.filter((x) => x !== h) : [...o, h]; try { localStorage.setItem('declara_nav_open', JSON.stringify(next)) } catch { /* private */ } return next })
  // the section an item sits in; anything after a divider (Settings) is in none, so folding a section never hides it
  const secOf = (i: number) => { for (let j = i; j >= 0; j--) { const x = visible[j]; if ('div' in x) return null; if ('h' in x) return x } return null }
  const holdsActive = (h: string) => { const i = visible.findIndex((x) => 'h' in x && x.h === h); for (const x of visible.slice(i + 1)) { if (!('to' in x)) break; if (isOn(x)) return true } return false }
  const isOpen = (x: { h: string; fold?: boolean }) => !x.fold || opened.includes(x.h) || holdsActive(x.h)
  // On phones the menu is a bar along the bottom of the screen (a button per section, each opening its pages); on
  // computers it's the sidebar. Which one shows is decided by the screen width (styles.css).
  const [sec, setSec] = useState<string | null>(null)
  useEffect(() => { setSec(null) }, [pathname])
  const showMore = moreOpen || extra.some((n) => isOn(n))
  const lastDiv = visible.map((n) => 'div' in n).lastIndexOf(true)
  const moreGroup = extra.length > 0 && <>
    <button className="nav-more" aria-expanded={showMore} onClick={() => setMoreOpen(!showMore)}><Icon name="chev" width={2} /><span>More</span></button>
    {showMore && extra.map((n) => <button key={n.to} className={isOn(n) ? 'active' : ''} onClick={() => go(n.to)}><Icon name={n.icon} /><span>{n.label}</span></button>)}
  </>
  const initials = (me?.display_name || '?').split(' ').map((x) => x[0]).join('').slice(0, 2).toUpperCase()
  const legacy = c('performance') && !!LEGACY_ROUTES[pathname]

  // the menu in sections, for the phone's bottom bar: each section's pages, the More group, then Settings
  const groups: { h: string; icon: string; items: Extract<Item, { to: string }>[] }[] = []
  for (const n of visible) {
    if ('h' in n) groups.push({ h: n.h, icon: n.h === 'Home' ? 'today' : n.h === 'Sales' ? 'executive' : n.h === 'Agency' ? 'book' : 'training', items: [] })
    else if ('to' in n) { if (n.to === '/settings') continue; if (!groups.length) groups.push({ h: 'Menu', icon: 'today', items: [] }); groups[groups.length - 1].items.push(n) }
  }
  if (extra.length) groups.push({ h: 'More', icon: 'flow', items: extra })
  const SHORT: Record<string, string> = {}

  return (
    <div className="shell">
      <LifeCelebration />
      <SoldAlert />
      {drawer && <div className="side-scrim" onClick={() => setDrawer(false)} aria-hidden="true" />}
      {sec && <div className="bnav-scrim" onClick={() => setSec(null)} aria-hidden="true" />}
      {(
        <nav className="bnav" aria-label="Menu">
          {groups.map((g) => {
            const on = g.items.some((n) => isOn(n))
            return (
              <div key={g.h} className="bnav-g">
                <button className={'bnav-b' + (on ? ' on' : '') + (sec === g.h ? ' open' : '')} aria-expanded={sec === g.h} onClick={() => setSec(sec === g.h ? null : g.h)}>
                  <Icon name={g.icon} /><span>{SHORT[g.h] || g.h}</span>
                </button>
                {sec === g.h && (
                  <div className="bnav-pop" role="menu">
                    <div className="bnav-pop-h">{g.h}</div>
                    {g.items.map((n) => <button key={n.to} role="menuitem" className={isOn(n) ? 'active' : ''} onClick={() => go(n.to)}><Icon name={n.icon} /><span>{n.label}</span></button>)}
                  </div>
                )}
              </div>
            )
          })}
          <div className="bnav-g"><button className={'bnav-b' + (pathname === '/settings' ? ' on' : '')} onClick={() => go('/settings')}><Icon name="settings" /><span>Settings</span></button></div>
        </nav>
      )}
      <aside className={'side' + (drawer ? ' open' : '')} id="side-nav">
        <div className="side-brand">
          {holiday ? <div className="brand-tile holiday"><img className="brand-logo holiday" src={HOLIDAY_LOGO} alt="Declara" /></div>
            : <div className="brand-tile"><img className="brand-logo" src={theme === 'halloween' ? logoHalloween : theme === 'arcade' ? logoArcade : logo} alt="Declara" /></div>}
          <p className="side-sub">{agencyName(me)}</p>
        </div>
        <nav className="nav">
          {visible.map((n, i) => ('h' in n ? (n.fold
            ? <button key={n.h} type="button" className="nav-h nav-fold" data-sec={n.sec || n.h} aria-expanded={isOpen(n)} onClick={() => toggleSec(n.h)}><span>{n.h}</span><Icon name="chev" width={2} /></button>
            : <div key={n.h} className="nav-h" data-sec={n.sec || n.h}>{n.h}</div>)
            : 'div' in n ? <Fragment key={'d' + i}>{i === lastDiv && moreGroup}<div className="nav-div" /></Fragment>
              : secOf(i) && !isOpen(secOf(i)!) ? null : (
                <button key={n.to} className={isOn(n) ? 'active' : ''} onClick={() => go(n.to)}>
                  <Icon name={n.icon} /><span>{n.label}</span>
                </button>
              )))}
          {lastDiv < 0 && moreGroup}
        </nav>
        <div className="side-foot">
          <button className="logout" onClick={signOut} title="Sign out"><Icon name="logout" width={1.5} /><span>Sign Out</span></button>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <button className="hd-burger" aria-label="Menu" aria-controls="side-nav" aria-expanded={drawer} onClick={() => setDrawer(!drawer)}><span /><span /><span /></button>
          <img className={'hd-logo' + (holiday ? ' holiday' : '')} src={holiday ? HOLIDAY_LOGO : theme === 'halloween' ? logoHalloween : theme === 'arcade' ? logoArcade : logo} alt="Declara" />
          {c('books') ? <GlobalSearch /> : <div className="gsearch-none" />}
          <div className="hd-right">
          {c('performance') && <SyncControl />}
          {!only && <DeclaraAI trigger={false} />}
          {c('performance') && <ForesightAI trigger={false} />}
          {(!only || c('performance')) && <AskAI declara={!only} foresight={!!c('performance')} />}
          <ViewAsSwitcher />
          <ArcadeHud />
          <div className="hd-user">
            <span className="hd-av" role="button" tabIndex={0} aria-label="Account menu" onClick={() => setMenu(!menu)} onKeyDown={(e) => e.key === 'Enter' && setMenu(!menu)}>{initials}</span>
            <span className="hd-un"><b>{me?.display_name || 'Signed in'}</b><em>{ROLE_LABEL[me?.role || ''] || ''}</em></span>
            <button className="hd-chev" aria-label="Account menu" onClick={() => setMenu(!menu)}><Icon name="chev" width={2} /></button>
            {menu && (
              <div className="hd-menu" onMouseLeave={() => setMenu(false)}>
                <button onClick={() => go('/settings')}>Settings &amp; appearance</button>
                <button onClick={() => go('/password')}>Change password</button>
                <button onClick={signOut}>Sign out</button>
              </div>
            )}
          </div>
          </div>
        </header>
        <ViewAsBanner />
        {/* The original performance screens stay loaded once opened, so switching back is instant. */}
        {c('performance') && (legacy || visited) && <LegacyHost path={pathname} />}
        {!legacy && <main className="page">{children}</main>}
        <Mascot />
      </div>
    </div>
  )
}

/* ---------- one "Ask AI" button for both assistants (Declara AI for clients and policies, Foresight AI for forecasts) ---------- */
const SPARK = <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9L12 2.5zM5 15.5l.9 2.6 2.6.9-2.6.9L5 22.5l-.9-2.6-2.6-.9 2.6-.9.9-2.6z" /></svg>
function AskAI({ declara, foresight }: { declara: boolean; foresight: boolean }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const off = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', off); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('keydown', esc) }
  }, [open])
  const fire = (ev: string) => { setOpen(false); window.dispatchEvent(new Event(ev)) }
  // only one assistant for this person: the button opens it straight away
  if (!(declara && foresight)) return <button className="hd-kai" onClick={() => fire(declara ? 'declara:ai' : 'declara:foresight')} aria-label={declara ? 'Open Declara AI' : 'Open Foresight AI'}>{SPARK}<span>{declara ? 'Declara AI' : 'Foresight AI'}</span></button>
  return (
    <div className="hd-ai" ref={box}>
      <button className="hd-kai" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} aria-label="Ask AI">{SPARK}<span>Ask AI</span><Icon name="chev" width={2} /></button>
      {open && (
        <div className="hd-ai-menu" role="menu">
          <button role="menuitem" onClick={() => fire('declara:ai')}><b>Declara AI</b><span>Clients, policies, renewals and who sold what</span></button>
          <button role="menuitem" onClick={() => fire('declara:foresight')}><b>Foresight AI</b><span>Forecasts, pace to goal and what-ifs</span></button>
        </div>
      )}
    </div>
  )
}

/* ---------- the theme's mascot in the corner: click it to tuck it away for the day, so it never sits on top of anything ---------- */
const MASCOT_KEY = 'declara_mascot_hidden'
function Mascot() {
  const xmas = useTheme() === 'christmas'
  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(MASCOT_KEY) === day } catch { return false } })
  if (hidden) return null
  return (
    <button type="button" className="snowpal" title="Hide for today" aria-label="Hide the mascot for today"
      onClick={() => { try { localStorage.setItem(MASCOT_KEY, day) } catch { /* private mode */ } setHidden(true) }}>
      <img src={xmas ? xmasSnowman : snowman} alt="" className={xmas ? 'xm-mascot' : undefined} />
    </button>
  )
}

/* ---------- search: policy number or business name, across the P&C book ---------- */
interface Hit { account: Account; policy: BookPolicy; num: string; score: number }
const norm = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '')

function GlobalSearch() {
  const go = useNavigate()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [sel, setSel] = useState(0)
  const [idx, setIdx] = useState<{ accounts: Account[]; policies: BookPolicy[] } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const load = () => { if (!idx) Promise.all([getAccounts(), getBookPolicies()]).then(([accounts, policies]) => setIdx({ accounts, policies })).catch(() => {}) }
  useEffect(() => {
    const off = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', off)
    return () => document.removeEventListener('mousedown', off)
  }, [])
  const hits = useMemo<Hit[]>(() => {
    const n = norm(q)
    if (!idx || n.length < 2) return []
    const acct = new Map(idx.accounts.map((a) => [a.id, a]))
    const out: Hit[] = []
    for (const p of idx.policies) {
      const a = acct.get(p.account_id); if (!a) continue
      const i = norm(`${p.policy_number} ${a.name} ${a.dba} ${p.insured} ${p.location}`).indexOf(n); if (i < 0) continue
      const num = norm(p.policy_number || '')
      out.push({ account: a, policy: p, num: p.policy_number || '', score: (num === n ? 0 : num.startsWith(n) ? 1 : 2) * 1000 + i })
    }
    return out.sort((x, y) => x.score - y.score).slice(0, 30)
  }, [q, idx])
  const pick = (h: Hit) => { setOpen(false); setQ(''); go(`/books/${h.account.data?.lost ? 'lost' : h.account.book}?open=${encodeURIComponent(h.account.id)}`) }
  let last = ''
  return (
    <div className="gsearch" ref={box}>
      <span className="gsearch-ico"><Icon name="search" width={1.7} /></span>
      <input className="gq" type="text" autoComplete="off" spellCheck={false} placeholder="Search clients…" aria-label="Search the P&C book"
        value={q} onFocus={load}
        onChange={(e) => { setQ(e.target.value); setSel(0); setOpen(true); load() }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { setOpen(false); (e.target as HTMLInputElement).blur() }
          if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, hits.length - 1)) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)) }
          if (e.key === 'Enter' && hits[sel]) pick(hits[sel])
        }} />
      {q && <button className="gclear" onClick={() => { setQ(''); setOpen(false) }} title="Clear search">×</button>}
      {open && norm(q).length >= 2 && (
        <div className="gres">
          {!idx ? <div className="gempty">Loading the book…</div>
            : !hits.length ? <div className="gempty">No policy or business matches that.</div>
              : hits.map((h, i) => {
                const lbl = h.account.data?.lost ? 'Lost business' : bookLabel(h.account.book)
                const head = lbl !== last ? (last = lbl) : null
                return (
                  <div key={h.policy.id}>
                    {head && <div className="ghead">{head}</div>}
                    <button className={'gitem' + (i === sel ? ' sel' : '')} onMouseEnter={() => setSel(i)} onClick={() => pick(h)}>
                      <span><span className="gname">{h.account.name}</span><span className="gsub">{h.policy.product || 'Policy'} · {h.policy.carrier}</span></span>
                      <span className="gright"><span className="gnum">{h.num}</span><span className="gsub">{h.policy.premium == null ? '—' : money0(h.policy.premium)}</span></span>
                    </button>
                  </div>
                )
              })}
        </div>
      )}
    </div>
  )
}
