import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Battery, Signal, Wifi, Search, X, LayoutGrid, CheckCircle2, AlertTriangle, Info, ArrowLeft, ArrowRight, ChevronDown, ChevronRight, FileCheck2, Rocket, Users2, Target, HelpCircle, Smartphone, Menu, Bell, Globe, ArrowLeftRight, PanelRightClose, PanelRightOpen, PanelLeftClose, PanelLeftOpen, LogOut, MapPin, Home, Compass, ClipboardList, MessageCircle, User, LayoutDashboard, Package, Heart, FileText, Store, HardHat, CalendarDays, Briefcase, Code2, Boxes, Factory, Truck } from 'lucide-react'
import { AppProvider, COUNTRY_SETTINGS, LOCATION_PRESETS, useApp } from './store.jsx'
import { canOpenRoute } from './services/authorization.js'
import { authService } from './services/authService.js'
import { NavProvider, useNav } from './nav.jsx'
import { HOME, TABS, ROLES, ADMIN_SIDEBAR, resolveActiveTab, shouldShowTabBar } from './roles.js'
import { SCREENS, GROUPS } from './registry.jsx'
import { pathForScreen, screenForLocation } from './screen-routes.js'
import { Logo } from './screens/auth.jsx'
import { VendorWorkspace, CUSTOMER_WORKSPACE_IDS } from './screens/vendor.jsx'
import { NotifBell } from './screens/shared.jsx'
import { MarketplaceAuthDialog, OPEN_AUTH_EVENT, openAuthDialog } from './components/MarketplaceAuthDialog.jsx'
import { LocationDialog } from './components/LocationDialog.jsx'
import { NavbarProductSearch } from './components/NavbarProductSearch.jsx'
import { formatLocationLabel } from './services/locationService.js'
import { FRS, NFR, MVP, PHASE2, ACCEPTANCE, DECISIONS, ROLE_TABLE } from './specs.js'
import { cx } from './ui.jsx'
import { ThemeProvider } from './hooks/useTheme.jsx'
import './screens/customer-visuals.css'
import './screens/vendor-dashboard-visuals.css'
import './screens/explore-visuals.css'
import './screens/agent-dashboard-visuals.css'
import './screens/admin-dashboard-visuals.css'
import './screens/dashboard-reference.css'
import './layout.css'
import './workspace-themes.css'
import './screens/purchase-orders.css'

const INITIAL_ROUTE = screenForLocation(window.location, SCREENS)
const PUBLIC_MARKETPLACE_ROUTES = new Set(['c_home', 'c_categories', 'c_category', 'c_explore', 'c_listing', 'c_vendor'])

// Start on the real route so a reload never flashes the old splash/home before the effect in Shell redirects.
// Protected routes start on the public home; Shell then applies the auth check and redirects as needed.
const FIRST_PAINT_ROUTE = SCREENS[INITIAL_ROUTE.id] && (SCREENS[INITIAL_ROUTE.id].role === 'auth' || PUBLIC_MARKETPLACE_ROUTES.has(INITIAL_ROUTE.id))
  ? INITIAL_ROUTE
  : { id: 'c_home', params: {} }

const MARKETPLACE_CATEGORIES = [
  ['Construction', 'Construction', HardHat],
  ['Events', 'Events', CalendarDays],
  ['Professional services', 'Professional services', Briefcase],
  ['IT and digital', 'IT and digital', Code2],
  ['Wholesale and industrial', 'Wholesale and industrial', Boxes],
  ['Manufacturing and supply', 'Manufacturing and supply', Factory],
  ['Logistics', 'Logistics', Truck],
  ['Domestic & repair', 'Home services', Home],
]

function useViewport() {
  const [v, setV] = useState({ w: window.innerWidth, h: window.innerHeight })
  useEffect(() => {
    const f = () => setV({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', f)
    return () => window.removeEventListener('resize', f)
  }, [])
  return v
}

const BAR = {
  light: 'bg-white text-ink-900',
  brand: 'bg-brand-600 text-white',
  'brand-dark': 'bg-brand-700 text-white',
  ink: 'bg-ink-900 text-white',
}

function StatusBar({ tone = 'light' }) {
  return (
    <div className={cx('absolute inset-x-0 top-0 z-30 flex h-11 items-end justify-between px-7 pb-1.5 text-[13px] font-bold', BAR[tone])}>
      <span>9:41</span>
      <div className="absolute left-1/2 top-2 h-[26px] w-[92px] -translate-x-1/2 rounded-full bg-black" />
      <div className="flex items-center gap-1"><Signal size={14} strokeWidth={2.6} /><Wifi size={14} strokeWidth={2.6} /><Battery size={19} strokeWidth={2.2} /></div>
    </div>
  )
}

function TabBar() {
  const nav = useNav()
  const { me, t, threads, vendors, leads, listings } = useApp()
  const reg = SCREENS[nav.id]
  if (!shouldShowTabBar(reg)) return null
  const role = me.role || 'customer'
  const tabs = TABS[role] || TABS.customer
  const activeTab = resolveActiveTab(nav, role)
  const badge = (id) => {
    if (id === 'messages') {
      if (authService.isRemote) return 0
      return (threads?.[me.role === 'vendor' ? 'vendor' : me.role === 'business' ? 'business' : 'customer'] || []).reduce((s, x) => s + (x.unread || 0), 0)
    }
    if (id === 'ad_approvals') return (vendors || []).filter((v) => v.status === 'submitted').length + (listings || []).filter((l) => l.status === 'pending').length
    if (id === 'a_followups') return (leads || []).filter((l) => l.next?.date && new Date(l.next.date) <= new Date('19 Oct 2026')).length
    return 0
  }
  return (
    <nav aria-label="Bottom navigation" className="vv-bottom-tabs z-20 flex shrink-0 items-center justify-between gap-1 border-t border-ink-100 bg-white/95 px-2 pb-1.5 pt-1.5 shadow-[0_-8px_24px_-14px_rgba(20,40,75,0.25)] backdrop-blur">
      {tabs.map((x) => {
        const on = x.id === activeTab
        const n = badge(x.id)
        return (
          <button key={x.id} type="button" aria-label={t(x.k)} aria-current={on ? 'page' : undefined} onClick={() => nav.id !== x.id && nav.reset(x.id)} className={cx('vv-bottom-tab relative flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1 transition-all duration-200 active:scale-95', on && 'is-active')}>
            <span className="relative inline-flex items-center justify-center">
              <x.icon size={19} strokeWidth={on ? 2.3 : 1.9} className="shrink-0" />
              {n > 0 && <span className={cx('vv-bottom-tab-badge absolute -right-2 -top-1 grid min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[9px] font-bold leading-4 text-white ring-2', on ? 'is-active' : 'ring-white')}>{n}</span>}
            </span>
            <span className={cx('vv-bottom-tab-label max-w-full truncate text-[10.5px] leading-tight', on ? 'font-bold' : 'font-semibold')}>{t(x.k)}</span>
          </button>
        )
      })}
    </nav>
  )
}

function Toast() {
  const { toastMsg } = useApp()
  if (!toastMsg) return null
  const warn = toastMsg.tone === 'warn'
  return (
    <div key={toastMsg.id} className={cx('pointer-events-none fixed right-4 top-[84px] z-[90] w-[min(420px,calc(100vw-2rem))] flex animate-toast items-center gap-2.5 rounded-2xl px-4 py-3 text-[13px] font-semibold text-white shadow-xl', warn ? 'bg-amber-600' : 'bg-ink-900')}>
      {warn ? <AlertTriangle size={17} className="shrink-0" /> : <CheckCircle2 size={17} className="shrink-0 text-emerald-400" />}
      {toastMsg.msg}
    </div>
  )
}

const CUSTOMER_PORTAL_IDS = new Set([
  'c_profile', 'c_profile_edit', 'c_dash', 'c_activity', 'c_saved', 'c_cases', 'c_case', 'c_report',
  'c_orders', 'c_reviews', 'c_review', 'c_review_no', 'c_settings', 'c_notif_prefs', 'c_sessions',
  'c_export', 'c_delete', 'c_contact_share', 'acct_state', 'messages', 'chat',
])
const PORTAL_NO_BANNER_IDS = new Set([...CUSTOMER_PORTAL_IDS, 'c_location', 'c_location_wait', 'fees', 'invoice', 'v_register'])

function ScreenHost({ onMenu }) {
  const nav = useNav()
  const { me } = useApp()
  const reg = SCREENS[nav.id] || SCREENS.welcome
  const C = reg.C
  const customerRoute = reg.role === 'customer' || PUBLIC_MARKETPLACE_ROUTES.has(nav.id) || (reg.role === 'shared' && me.role === 'customer')
  const customerPortalRoute = (me.role === 'customer' || !me.loggedIn) && CUSTOMER_PORTAL_IDS.has(nav.id)
  const businessWorkspaceRoute = me.role === 'business' && ['b_home', 'b_company', 'b_services', 'b_messages', 'b_more'].includes(nav.id)
  const vendorWorkspaceRoute = ['vendor', 'business'].includes(me.role) && (reg.role === 'vendor' || ['messages', 'chat'].includes(nav.id))
  const customerWorkspaceRoute = Boolean(me.loggedIn) && me.role === 'customer' && CUSTOMER_WORKSPACE_IDS.includes(nav.id)
  const workspaceRoute = vendorWorkspaceRoute || businessWorkspaceRoute || customerWorkspaceRoute
  const vendorMessagesRoute = nav.id === 'messages' && (me.role === 'vendor' || me.role === 'business')
  const agentWorkspaceRoute = me.role === 'agent' && reg.role === 'agent'
  const adminWorkspaceRoute = me.role === 'admin' && reg.role === 'admin'
  const FORM_IDS = ['c_book_new', 'c_book_instant', 'c_book_series', 'c_book_modify', 'c_booking_done', 'c_rfq_new', 'c_rfq_edit', 'c_rfq_none', 'c_rfq_goods', 'c_order_new', 'c_order_exc', 'c_review', 'c_review_no', 'c_report', 'c_profile_edit', 'c_settings', 'c_notif_prefs', 'c_delete', 'c_export', 'c_sessions', 'c_contact_share', 'c_location', 'c_location_wait', 'c_cat_suggest', 'c_contract_new', 'c_company_order', 'acct_state', 'ui_states', 'v_register']
  const formRoute = FORM_IDS.includes(nav.id) || (!customerRoute && !workspaceRoute && !agentWorkspaceRoute && !adminWorkspaceRoute && !['auth'].includes(reg.role) && !['v_explore', 'vb_explore', 'c_explore_suppliers', 'messages', 'chat'].includes(nav.id))
  // Dashboard shells (sidebar + header) must persist between pages: a stable key keeps them mounted
  // and skips the entrance animation, so switching pages never looks like a reload.
  const persistentShell = workspaceRoute || agentWorkspaceRoute || adminWorkspaceRoute
  const shellKey = workspaceRoute ? `workspace-${businessWorkspaceRoute ? 'business' : customerWorkspaceRoute ? 'customer' : 'vendor'}` : nav.depth + nav.id
  return (
    <div key={shellKey} className={cx('h-full min-w-0', formRoute && 'vv-form-route', nav.id === 'v_register' && 'vv-vendor-register-route', !persistentShell && (nav.dir === 'push' ? 'animate-slide-in' : 'animate-fade-in'), customerRoute && 'vv-customer-route', customerPortalRoute && 'vv-customer-portal', ['c_explore', 'v_explore', 'c_explore_suppliers', 'vb_explore'].includes(nav.id) && 'vv-explore-route',           ['c_explore_suppliers', 'vb_explore'].includes(nav.id) && 'vv-supplier-route', nav.id === 'v_dash' && 'vv-vendor-dashboard-route', workspaceRoute && 'vv-vendor-workspace-route', businessWorkspaceRoute && 'vv-business-workspace-route', agentWorkspaceRoute && 'vv-agent-route', adminWorkspaceRoute && 'vv-admin-route', ['v_profile', 'v_reviews', 'v_verify', 'v_perf'].includes(nav.id) && 'vv-vendor-detail-route', vendorMessagesRoute && 'vv-vendor-message-route')}>
      {workspaceRoute ? <VendorWorkspace variant={businessWorkspaceRoute ? 'business' : customerWorkspaceRoute ? 'customer' : 'vendor'} header={businessWorkspaceRoute ? ({ onWorkspaceToggle, mobile, mobileOpen, collapsed }) => <WebHeader onMenu={onMenu} hideTabs workspaceHeader blueBrand workspaceToggle={onWorkspaceToggle} workspaceMobile={mobile} workspaceMobileOpen={mobileOpen} workspaceCollapsed={collapsed} /> : undefined}><C key={nav.depth + nav.id} params={nav.params || {}} /></VendorWorkspace> : <C params={nav.params || {}} />}
    </div>
  )
}

function Phone({ frame, scale, web = false, onMenu }) {
  const nav = useNav()
  const reg = SCREENS[nav.id] || SCREENS.welcome
  const inner = (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-white">
      {frame && <StatusBar tone={reg.bar} />}
      <div className={cx('relative flex min-h-0 flex-1 flex-col', frame && 'pt-11')}>
        <div className="relative min-h-0 flex-1"><ScreenHost onMenu={onMenu} /><Toast /></div>
        {!web && <TabBar />}
        {frame && <div className="h-5 shrink-0 bg-white" />}
      </div>
      {frame && <div className="pointer-events-none absolute bottom-1.5 left-1/2 z-40 h-1.5 w-32 -translate-x-1/2 rounded-full bg-ink-900/85" />}
    </div>
  )
  if (!frame) return <div className="h-full w-full">{inner}</div>
  return (
    <div data-phone style={{ width: 410 * scale, height: 864 * scale }}>
      <div style={{ width: 410, height: 864, transform: `scale(${scale})`, transformOrigin: 'top left' }} className="rounded-[56px] border-[10px] border-ink-900 bg-ink-900 shadow-[0_30px_80px_-20px_rgba(20,40,75,0.55)]">
        <div className="h-full w-full overflow-hidden rounded-[46px]">{inner}</div>
      </div>
    </div>
  )
}

/* ---------- left: screen directory ---------- */
function Directory({ onJump, onClose }) {
  const nav = useNav()
  const { me } = useApp()
  const [q, setQ] = useState('')
  const grp = me.role || 'customer'
  const list = useMemo(() => {
    const all = Object.values(SCREENS).filter((s) => !s.hidden)
    if (q) return all.filter((s) => (s.title + s.id + s.fr.join(' ')).toLowerCase().includes(q.toLowerCase()))
    return all.filter((s) => s.role === grp || (s.role === 'shared' && (grp === 'customer' || grp === 'vendor')))
  }, [grp, q])
  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center gap-3 border-b border-ink-100 px-5 py-4">
        <Logo size={38} />
        <div className="min-w-0 flex-1"><h1 className="text-[17px] font-extrabold leading-tight tracking-tight">VendorVerse</h1><p className="text-[11px] font-medium text-ink-500">Marketplace & business tools</p></div>
        {onClose && <button onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-full hover:bg-ink-100"><X size={20} /></button>}
      </div>
      <div className="space-y-3 px-4 pt-4">
        <div className="rounded-xl bg-brand-50 px-3 py-2.5 text-xs leading-relaxed text-brand-800">Your workspace and navigation follow the role you choose when you sign in.</div>
        <div className="relative"><Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search pages and tools" className="h-10 w-full rounded-lg bg-ink-50 pl-9 pr-3 text-[13px] outline-none ring-1 ring-inset ring-ink-200 focus:ring-2 focus:ring-brand-500" /></div>
        <p className="pt-1 text-[11px] font-bold uppercase tracking-wider text-ink-400">{q ? 'Search results' : 'Workspace navigation'}</p>
      </div>
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {list.map((s) => (
          <button key={s.id} onClick={() => { onJump(s.id); onClose?.() }} className={cx('flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition', nav.id === s.id ? 'bg-brand-50' : 'hover:bg-ink-50')}>
            <span className={cx('size-1.5 shrink-0 rounded-full', nav.id === s.id ? 'bg-brand-600' : 'bg-ink-200')} />
            <span className={cx('min-w-0 flex-1 truncate text-[13px] font-semibold', nav.id === s.id ? 'text-brand-800' : 'text-ink-800')}>{s.title}</span>
            {s.tab && <span className="size-1.5 shrink-0 rounded-full bg-brand-500" />}
          </button>
        ))}
        {list.length === 0 && <p className="p-6 text-center text-sm text-ink-500">No screens match.</p>}
      </div>
      <div className="space-y-1 border-t border-ink-100 p-3">
        <button onClick={() => { onJump('scope_review'); onClose?.() }} className="w-full rounded-xl px-3 py-2.5 text-left text-sm font-bold text-brand-700 hover:bg-brand-50">MVP scope & roadmap review</button>
        <button onClick={() => { openAuthDialog('signin'); onClose?.() }} className="w-full rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-brand-700 hover:bg-brand-50">Sign in</button>
        <button onClick={() => { openAuthDialog('signup'); onClose?.() }} className="w-full rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-ink-600 hover:bg-ink-50">Create account</button>
      </div>
    </div>
  )
}

/* ---------- right: requirement panel ---------- */
function SpecPanel() {
  const nav = useNav()
  const reg = SCREENS[nav.id] || SCREENS.welcome
  const [tab, setTab] = useState('screen')
  const tabs = [['screen', 'This screen'], ['mvp', 'MVP'], ['p2', 'Phase 2'], ['accept', 'Acceptance'], ['decide', 'Decisions'], ['roles', 'Roles & NFR']]
  const List = ({ items, icon: I = CheckCircle2, tone = 'text-brand-600' }) => <ul className="space-y-2.5">{items.map((x) => <li key={x} className="flex gap-2.5 text-[13px] leading-snug text-ink-700"><I size={16} className={cx('mt-0.5 shrink-0', tone)} />{x}</li>)}</ul>
  return (
    <div className="flex h-full flex-col bg-white">
      <div className="border-b border-ink-100 px-5 py-4">
        <p className="text-[11px] font-bold uppercase tracking-wider text-ink-400">Software Requirements Specification</p>
        <h2 className="mt-1 text-[17px] font-extrabold leading-tight">{tab === 'screen' ? reg.title : tabs.find((t) => t[0] === tab)[1]}</h2>
        {tab === 'screen' && <p className="mt-1 text-xs text-ink-500">Screen id <code className="rounded bg-ink-100 px-1 py-0.5 text-[11px]">{reg.id}</code> · {reg.role === 'shared' ? 'Shared' : ROLES.find((r) => r.id === reg.role)?.label || 'Public'}</p>}
      </div>
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-ink-100 px-4 py-2.5">
        {tabs.map(([id, l]) => <button key={id} onClick={() => setTab(id)} className={cx('shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition', tab === id ? 'bg-brand-600 text-white' : 'bg-ink-100 text-ink-600 hover:bg-ink-200')}>{l}</button>)}
      </div>
      <div className="thin-scroll min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
        {tab === 'screen' && (reg.fr.length ? reg.fr.map((k) => (
          <div key={k} className="rounded-2xl bg-ink-50 p-4 ring-1 ring-ink-100">
            <div className="flex items-center gap-2"><span className="rounded-md bg-brand-600 px-2 py-0.5 text-[11px] font-extrabold text-white">{k}</span><p className="text-sm font-bold">{FRS[k].title}</p></div>
            <div className="mt-3"><List items={FRS[k].items} /></div>
          </div>
        )) : <p className="text-sm text-ink-500">No requirements mapped.</p>)}
        {tab === 'mvp' && <List items={MVP} icon={Rocket} />}
        {tab === 'p2' && <List items={PHASE2} icon={Target} tone="text-violet-600" />}
        {tab === 'accept' && <List items={ACCEPTANCE} icon={FileCheck2} tone="text-emerald-600" />}
        {tab === 'decide' && <List items={DECISIONS} icon={HelpCircle} tone="text-amber-600" />}
        {tab === 'roles' && (
          <>
            {ROLE_TABLE.map(([r, d]) => <div key={r} className="rounded-2xl bg-ink-50 p-4 ring-1 ring-ink-100"><p className="flex items-center gap-2 text-sm font-bold"><Users2 size={16} className="text-brand-600" />{r}</p><p className="mt-1.5 text-[13px] leading-snug text-ink-600">{d}</p></div>)}
            <p className="pt-2 text-[11px] font-bold uppercase tracking-wider text-ink-400">Shared & non-functional</p>
            {NFR.map(([k, d]) => <p key={k} className="text-[13px] leading-snug text-ink-700"><b>{k}:</b> {d}</p>)}
          </>
        )}
      </div>
      <div className="border-t border-ink-100 px-5 py-3 text-[11px] text-ink-400">ADRSTECHNO PRIVATE LIMITED · v1.0 · Draft for review</div>
    </div>
  )
}

function MarketplaceMobileDrawer({ open, onClose, nav, me, setMe, threads, toast, accountHome, onOpenAuth, renderLocation, renderLanguage }) {
  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event) => { if (event.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  const unread = authService.isRemote
    ? 0
    : (threads?.[me.role === 'vendor' ? 'vendor' : me.role === 'business' ? 'business' : 'customer'] || []).reduce((sum, thread) => sum + (thread.unread || 0), 0)

  const roleLabel = ROLES.find((role) => role.id === me.role)?.label || 'Customer'
  const initials = (me.name || 'VV').split(/\s+/).filter(Boolean).map((part) => part[0]).slice(0, 2).join('').toUpperCase()

  const navigate = (id, params) => {
    onClose()
    if (params) nav.go(id, params)
    else nav.reset(id)
  }

  const primaryLinks = [
    { id: 'c_home', label: 'Home', icon: Home },
    { id: 'c_explore', label: 'Explore marketplace', icon: Compass },
    { id: 'c_categories', label: 'All categories', icon: LayoutGrid },
  ]

  const accountLinks = me.loggedIn && me.role === 'customer'
    ? [
        { id: 'c_dash', label: 'Account overview', icon: LayoutDashboard },
        { id: 'c_activity', label: 'Activity', icon: ClipboardList },
        { id: 'c_orders', label: 'Purchase orders', icon: Package },
        { id: 'c_saved', label: 'Saved & compare', icon: Heart },
        { id: 'messages', label: 'Messages', icon: MessageCircle, badge: unread },
        { id: 'c_profile', label: 'Profile & settings', icon: User },
      ]
    : me.loggedIn
      ? [
          { id: accountHome, label: 'My workspace', icon: LayoutDashboard },
          ...(['vendor', 'business'].includes(me.role) ? [{ id: 'messages', label: 'Messages', icon: MessageCircle, badge: unread }] : []),
        ]
      : []

  return createPortal(
    <div className="vv-mock-drawer-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <aside className="vv-mock-drawer" role="dialog" aria-modal="true" aria-label="Marketplace navigation">
        <div className="vv-mock-drawer-head">
          <button type="button" className="vv-mock-brand" onClick={() => navigate('c_home')} aria-label="VendorVerse home">
            <img src="/vendorverse-logo.png" alt="VendorVerse" className="vv-mock-brand-logo" />
          </button>
          <button type="button" className="vv-mock-drawer-close" aria-label="Close navigation menu" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="vv-mock-drawer-body">
          {me.loggedIn ? (
            <div className="vv-mock-drawer-user">
              <span className="vv-mock-drawer-avatar" aria-hidden="true">{initials}</span>
              <div className="vv-mock-drawer-user-meta">
                <b>{me.name || 'Account'}</b>
                <span>{roleLabel}</span>
              </div>
              <button type="button" className="vv-mock-drawer-account-btn" onClick={() => navigate(accountHome)}>
                Open
              </button>
            </div>
          ) : (
            <div className="vv-mock-drawer-auth">
              <p>Sign in to manage quotes, bookings, orders, and direct messages.</p>
              <div className="vv-mock-drawer-auth-actions">
                <button type="button" className="vv-mock-header-link" onClick={() => { onClose(); onOpenAuth('signin', 'customer') }}>Sign in</button>
                <button type="button" className="vv-mock-header-primary" onClick={() => { onClose(); onOpenAuth('signup', 'customer') }}>Get started</button>
              </div>
            </div>
          )}

          <div className="vv-mock-drawer-section">
            <p className="vv-mock-drawer-label">Navigation</p>
            <nav className="vv-mock-drawer-nav" aria-label="Primary pages">
              {primaryLinks.map((item) => {
                const Icon = item.icon
                const active = nav.id === item.id
                return (
                  <button key={item.id} type="button" className={cx('vv-mock-drawer-link', active && 'is-active')} aria-current={active ? 'page' : undefined} onClick={() => navigate(item.id)}>
                    <Icon size={17} aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                )
              })}
              {accountLinks.map((item) => {
                const Icon = item.icon
                const active = nav.id === item.id
                return (
                  <button key={item.id} type="button" className={cx('vv-mock-drawer-link', active && 'is-active')} aria-current={active ? 'page' : undefined} onClick={() => navigate(item.id)}>
                    <Icon size={17} aria-hidden="true" />
                    <span>{item.label}</span>
                    {item.badge > 0 && <small className="vv-mock-drawer-badge">{item.badge}</small>}
                  </button>
                )
              })}
              {!me.loggedIn && <>
                <button type="button" className="vv-mock-drawer-link" onClick={() => { onClose(); onOpenAuth('signin', 'customer', { next: 'c_rfq_new' }) }}>
                  <FileText size={17} aria-hidden="true" />
                  <span>Post a request</span>
                </button>
                <button type="button" className="vv-mock-drawer-link" onClick={() => { onClose(); onOpenAuth('signin', 'customer', { next: 'messages' }) }}>
                  <MessageCircle size={17} aria-hidden="true" />
                  <span>Messages</span>
                </button>
                <button type="button" className="vv-mock-drawer-link" onClick={() => { onClose(); onOpenAuth('signup', 'vendor') }}>
                  <Store size={17} aria-hidden="true" />
                  <span>Become a vendor</span>
                </button>
              </>}
            </nav>
          </div>

          <div className="vv-mock-drawer-section">
            <p className="vv-mock-drawer-label">Browse sectors</p>
            <div className="vv-mock-drawer-cats">
              {MARKETPLACE_CATEGORIES.map(([label, group, Icon]) => (
                <button key={group} type="button" className={cx('vv-mock-drawer-cat', nav.id === 'c_explore' && nav.params?.group === group && 'is-active')} onClick={() => navigate('c_explore', { group, mode: 'vendors' })}>
                  <Icon size={15} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="vv-mock-drawer-section">
            <p className="vv-mock-drawer-label">Market &amp; language</p>
            <div className="vv-mock-drawer-prefs">
              {renderLocation()}
              {renderLanguage()}
            </div>
          </div>
        </div>

        {me.loggedIn && (
          <div className="vv-mock-drawer-footer">
            {me.role !== 'business' && me.hasVendorAccount && (
              <button
                type="button"
                className="vv-mock-drawer-switch"
                onClick={async () => {
                  const nextRole = me.role === 'vendor' ? 'customer' : 'vendor'
                  const switched = await authService.switchMode?.(nextRole === 'customer' ? 'CUSTOMER' : 'VENDOR')
                  if (switched && !switched.ok) { toast(switched.message, 'warn'); return }
                  onClose()
                  setMe({ ...me, role: nextRole, name: nextRole === 'customer' ? (me.customerName || me.name) : (me.vendorOwnerName || me.vendorName || me.name), buyerMode: false })
                  nav.reset(nextRole === 'customer' ? 'c_home' : 'v_dash')
                }}
              >
                <ArrowLeftRight size={16} aria-hidden="true" />
                <span>Switch to {me.role === 'vendor' ? 'Customer' : 'Vendor'}</span>
              </button>
            )}
            <button
              type="button"
              className="vv-mock-drawer-logout"
              onClick={() => {
                onClose()
                setMe({ role: 'customer', loggedIn: false, guest: true, vendorId: 'v-me', name: 'Guest' })
                nav.reset('c_home')
              }}
            >
              <LogOut size={16} aria-hidden="true" />
              <span>Log out</span>
            </button>
          </div>
        )}
      </aside>
    </div>,
    document.body,
  )
}

function AdminHeaderSearch({ onNavigate }) {
  const { vendors = [], users = [], agents = [], disputes = [] } = useApp()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [highlighted, setHighlighted] = useState(-1)
  const rootRef = useRef(null)

  const pageItems = useMemo(() => {
    const items = []
    const seen = new Set()
    for (const group of ADMIN_SIDEBAR || []) {
      for (const item of group.items || []) {
        const key = `${item.id}:${JSON.stringify(item.params || {})}`
        if (seen.has(key)) continue
        seen.add(key)
        items.push({
          key: `page:${key}`,
          kind: 'Page',
          title: item.label,
          subtitle: group.label || group.title || 'Admin',
          routeId: item.id,
          params: item.params,
          Icon: item.icon || LayoutGrid,
        })
      }
    }
    return items
  }, [])

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return pageItems.slice(0, 6)
    const results = []
    for (const page of pageItems) {
      if (`${page.title} ${page.subtitle}`.toLowerCase().includes(q)) results.push(page)
    }
    for (const v of vendors) {
      if (`${v.name || ''} ${v.owner || ''} ${v.city || ''} ${v.cat || ''}`.toLowerCase().includes(q)) {
        results.push({
          key: `vendor:${v.id}`,
          kind: 'Vendor',
          title: v.name,
          subtitle: [v.owner, v.city].filter(Boolean).join(' · ') || 'Vendor account',
          routeId: 'ad_vendor',
          params: { id: v.id },
          Icon: Store,
        })
      }
    }
    for (const u of users) {
      if (`${u.name || ''} ${u.role || ''} ${u.phone || ''}`.toLowerCase().includes(q)) {
        results.push({
          key: `user:${u.id}`,
          kind: 'User',
          title: u.name,
          subtitle: [u.role, u.phone].filter(Boolean).join(' · ') || 'User account',
          routeId: 'ad_user',
          params: { id: u.id },
          Icon: User,
        })
      }
    }
    for (const a of agents) {
      if (`${a.name || ''} ${a.region || ''}`.toLowerCase().includes(q)) {
        results.push({
          key: `agent:${a.id}`,
          kind: 'Agent',
          title: a.name,
          subtitle: a.region || 'Sales agent',
          routeId: 'ad_agent',
          params: { id: a.id },
          Icon: Users2,
        })
      }
    }
    for (const d of disputes) {
      if (`${d.id || ''} ${d.title || ''} ${d.ref || ''} ${d.against || ''} ${d.raisedBy || ''}`.toLowerCase().includes(q)) {
        results.push({
          key: `case:${d.id}`,
          kind: 'Case',
          title: d.title || d.id,
          subtitle: [d.id, d.raisedBy && d.against ? `${d.raisedBy} vs ${d.against}` : ''].filter(Boolean).join(' · '),
          routeId: 'ad_case',
          params: { id: d.id },
          Icon: FileText,
        })
      }
    }
    return results.slice(0, 8)
  }, [query, pageItems, vendors, users, agents, disputes])

  useEffect(() => {
    setHighlighted(-1)
  }, [query])

  useEffect(() => {
    if (!open) return undefined
    const handleOutside = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [open])

  const selectSuggestion = (item) => {
    if (!item) return
    setOpen(false)
    setQuery(item.kind === 'Page' ? '' : item.title)
    onNavigate(item.routeId, item.params)
  }

  const submitSearch = (event) => {
    event.preventDefault()
    const target = (highlighted >= 0 && suggestions[highlighted]) || suggestions[0]
    if (target) selectSuggestion(target)
  }

  const handleKeyDown = (event) => {
    if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      setOpen(true)
      return
    }
    if (!suggestions.length) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setHighlighted((prev) => (prev + 1) % suggestions.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setHighlighted((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1))
    } else if (event.key === 'Escape') {
      setOpen(false)
      setHighlighted(-1)
    } else if (event.key === 'Enter' && highlighted >= 0) {
      event.preventDefault()
      selectSuggestion(suggestions[highlighted])
    }
  }

  return (
    <div ref={rootRef} className="vv-mock-header-search vv-admin-header-search">
      <form className="vv-nav-search-form" onSubmit={submitSearch} role="search" aria-label="Search admin portal">
        <Search size={17} className="vv-nav-search-icon" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search vendors, users, agents, cases, or pages..."
          aria-label="Search admin portal"
          aria-expanded={open}
          aria-autocomplete="list"
          autoComplete="off"
        />
        {query && (
          <button
            type="button"
            className="vv-nav-search-clear"
            aria-label="Clear admin search"
            onClick={() => {
              setQuery('')
              setOpen(true)
            }}
          >
            <X size={15} />
          </button>
        )}
        <button type="submit" className="vv-nav-search-submit" aria-label="Go to top search result">
          <ArrowRight size={16} />
        </button>
      </form>
      {open && (
        <div className="vv-mock-suggestions" role="listbox" aria-label="Admin search results">
          <div className="vv-mock-suggestions-head">
            <span>{query.trim() ? 'Matching admin results' : 'Quick jump'}</span>
            <span>{suggestions.length} shown</span>
          </div>
          {suggestions.length ? (
            <div className="vv-mock-suggestions-list">
              {suggestions.map((item, idx) => {
                const Icon = item.Icon || LayoutGrid
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="option"
                    aria-selected={idx === highlighted}
                    className={cx('vv-mock-suggestion-item', idx === highlighted && 'is-highlighted')}
                    onMouseEnter={() => setHighlighted(idx)}
                    onClick={() => selectSuggestion(item)}
                  >
                    <span className="vv-mock-suggestion-ico"><Icon size={16} /></span>
                    <span className="vv-nav-suggestion-copy">
                      <strong>{item.title}</strong>
                      <span className="vv-nav-suggestion-sub">{item.subtitle}</span>
                    </span>
                    <span className="vv-mock-suggestion-meta">{item.kind}</span>
                    <ArrowRight size={14} className="vv-mock-suggestion-arrow" />
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="vv-mock-suggestions-empty">
              No matching pages, vendors, users, agents, or cases for “{query.trim()}”.
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function AgentHeaderSearch({ onNavigate }) {
  const { leads = [] } = useApp()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [highlighted, setHighlighted] = useState(-1)
  const rootRef = useRef(null)

  const pageItems = useMemo(() => ([
    { key: 'page:a_home', kind: 'Page', title: 'Home', subtitle: 'Sales Dashboard', routeId: 'a_home', Icon: Home },
    { key: 'page:a_leads', kind: 'Page', title: 'Leads', subtitle: 'Prospective vendors', routeId: 'a_leads', Icon: Users2 },
    { key: 'page:a_lead_new', kind: 'Page', title: 'Add prospective vendor', subtitle: 'New lead', routeId: 'a_lead_new', Icon: ClipboardList },
    { key: 'page:a_followups', kind: 'Page', title: 'Follow-ups', subtitle: 'Scheduled activity', routeId: 'a_followups', Icon: CalendarDays },
    { key: 'page:a_perf', kind: 'Page', title: 'Performance', subtitle: 'Conversion & metrics', routeId: 'a_perf', Icon: LayoutDashboard },
    { key: 'page:a_profile', kind: 'Page', title: 'Profile', subtitle: 'Account & permissions', routeId: 'a_profile', Icon: User },
  ]), [])

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return pageItems
    const results = []
    for (const page of pageItems) {
      if (`${page.title} ${page.subtitle}`.toLowerCase().includes(q)) results.push(page)
    }
    for (const lead of leads) {
      if (`${lead.name || ''} ${lead.contact || ''} ${lead.city || ''} ${lead.stage || ''}`.toLowerCase().includes(q)) {
        results.push({
          key: `lead:${lead.id}`,
          kind: 'Lead',
          title: lead.name,
          subtitle: [lead.contact, lead.city, lead.stage].filter(Boolean).join(' · ') || 'Assigned lead',
          routeId: 'a_lead',
          params: { id: lead.id },
          Icon: Store,
        })
      }
    }
    return results.slice(0, 8)
  }, [query, pageItems, leads])

  useEffect(() => { setHighlighted(-1) }, [query])

  useEffect(() => {
    if (!open) return undefined
    const handleOutside = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [open])

  const selectSuggestion = (item) => {
    if (!item) return
    setOpen(false)
    setQuery(item.kind === 'Page' ? '' : item.title)
    onNavigate(item.routeId, item.params)
  }

  const submitSearch = (event) => {
    event.preventDefault()
    const target = (highlighted >= 0 && suggestions[highlighted]) || suggestions[0]
    if (target) selectSuggestion(target)
  }

  const handleKeyDown = (event) => {
    if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      setOpen(true)
      return
    }
    if (!suggestions.length) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setHighlighted((prev) => (prev + 1) % suggestions.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setHighlighted((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1))
    } else if (event.key === 'Escape') {
      setOpen(false)
      setHighlighted(-1)
    } else if (event.key === 'Enter' && highlighted >= 0) {
      event.preventDefault()
      selectSuggestion(suggestions[highlighted])
    }
  }

  return (
    <div ref={rootRef} className="vv-mock-header-search vv-admin-header-search">
      <form className="vv-nav-search-form" onSubmit={submitSearch} role="search" aria-label="Search sales workspace">
        <Search size={17} className="vv-nav-search-icon" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search leads, follow-ups, or pages..."
          aria-label="Search sales workspace"
          aria-expanded={open}
          aria-autocomplete="list"
          autoComplete="off"
        />
        {query && (
          <button
            type="button"
            className="vv-nav-search-clear"
            aria-label="Clear search"
            onClick={() => {
              setQuery('')
              setOpen(true)
            }}
          >
            <X size={15} />
          </button>
        )}
        <button type="submit" className="vv-nav-search-submit" aria-label="Go to top search result">
          <ArrowRight size={16} />
        </button>
      </form>
      {open && (
        <div className="vv-mock-suggestions" role="listbox" aria-label="Sales workspace search results">
          <div className="vv-mock-suggestions-head">
            <span>{query.trim() ? 'Matching results' : 'Quick jump'}</span>
            <span>{suggestions.length} shown</span>
          </div>
          {suggestions.length ? (
            <div className="vv-mock-suggestions-list">
              {suggestions.map((item, idx) => {
                const Icon = item.Icon || LayoutGrid
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="option"
                    aria-selected={idx === highlighted}
                    className={cx('vv-mock-suggestion-item', idx === highlighted && 'is-highlighted')}
                    onMouseEnter={() => setHighlighted(idx)}
                    onClick={() => selectSuggestion(item)}
                  >
                    <span className="vv-mock-suggestion-ico"><Icon size={16} /></span>
                    <span className="vv-nav-suggestion-copy">
                      <strong>{item.title}</strong>
                      <span className="vv-nav-suggestion-sub">{item.subtitle}</span>
                    </span>
                    <span className="vv-mock-suggestion-meta">{item.kind}</span>
                    <ArrowRight size={14} className="vv-mock-suggestion-arrow" />
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="vv-mock-suggestions-empty">
              No matching pages or leads for “{query.trim()}”.
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function WebHeader({ onMenu, hideTabs, workspaceHeader = false, workspaceTheme = false, blueBrand = false, adminHeader = false, agentHeader = false, workspaceToggle, workspaceMobile = false, workspaceMobileOpen = false, workspaceCollapsed = false, marketplaceCategories = true, marketplaceAnnouncement = true }) {
  const nav = useNav()
  const { lang, setLang, locale, setLocale, me, setMe, threads, t, toast } = useApp()
  const [locationOpen, setLocationOpen] = useState(false)
  const [locationQuery, setLocationQuery] = useState('')
  const [headerLanguage, setHeaderLanguage] = useState(lang)
  const [headerSearch, setHeaderSearch] = useState(nav.params?.q || '')
  const [authDialog, setAuthDialog] = useState(null)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const accountHome = me.role === 'customer' || !me.role ? 'c_dash' : HOME[me.role] || 'c_dash'
  useEffect(() => setHeaderSearch(nav.params?.q || ''), [nav.id, nav.params?.q])
  useEffect(() => setHeaderLanguage(lang), [lang])
  useEffect(() => { setMobileMenuOpen(false) }, [nav.id])
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)')
    const onChange = (event) => { if (event.matches) setMobileMenuOpen(false) }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  useEffect(() => {
    const open = (event) => setAuthDialog({
      mode: event.detail?.mode === 'signup' ? 'signup' : 'signin',
      role: event.detail?.role === 'vendor' ? 'vendor' : 'customer',
      next: event.detail?.next,
      nextParams: event.detail?.nextParams,
    })
    window.addEventListener(OPEN_AUTH_EVENT, open)
    return () => window.removeEventListener(OPEN_AUTH_EVENT, open)
  }, [])
  const screen = SCREENS[nav.id] || SCREENS.welcome
  const role = me.role || 'customer'
  const tabs = TABS[role] || TABS.customer
  const activeTab = resolveActiveTab(nav, role) || nav.id
  const mockMarketplaceHeader = !workspaceHeader && !workspaceTheme && !blueBrand && !adminHeader && !agentHeader && !['ad_login', 'splash', 'welcome'].includes(nav.id)
  const workspaceSearchHeader = adminHeader || agentHeader
  const countryLabel = { India: 'India', 'United Arab Emirates': 'UAE', 'United Kingdom': 'UK' }
  const localeCountry = ['India', 'United Arab Emirates', 'United Kingdom'].includes(locale.countryName) ? locale.countryName : 'India'
  const changeCountry = (countryName) => setLocale({ ...locale, ...COUNTRY_SETTINGS[countryName], ...LOCATION_PRESETS[countryName], countryName })
  const changeCurrency = (currency) => changeCountry(({ INR: 'India', AED: 'United Arab Emirates', GBP: 'United Kingdom' })[currency])
  const submitMarketplaceSearch = (rawQuery) => {
    const value = String(rawQuery ?? headerSearch).trim()
    nav.go('c_explore', { ...(nav.params?.group ? { group: nav.params.group } : {}), ...(value ? { q: value } : {}), mode: 'vendors' })
  }
  const selectMarketplaceProduct = (item) => {
    if (!item) return
    setHeaderSearch(item.title || '')
    if (item.sample || !item.id) {
      nav.go('c_explore', { ...(item.title ? { q: item.title } : {}), mode: 'vendors' })
      return
    }
    nav.go('c_vendor', { id: item.id })
  }
  const selectMarketplaceCategory = (categoryItem) => {
    if (!categoryItem) return
    setHeaderSearch('')
    nav.go('c_explore', {
      ...(categoryItem.id ? { cat: categoryItem.id } : {}),
      group: categoryItem.group || categoryItem.name,
      ...(categoryItem.subcategory ? { q: categoryItem.subcategory } : {}),
      mode: 'vendors',
    })
  }
  const renderMarketplaceLocation = () => (
    <button type="button" onClick={() => setLocationOpen(true)} className="vv-mock-header-select vv-mock-location" aria-label="Choose location" title={t('searchLocation')}>
      <MapPin size={15} aria-hidden="true" />
      <span className="vv-mock-location-text">{formatLocationLabel(locale, 'Jabalpur')}</span>
      <ChevronDown size={14} className="vv-mock-control-caret" aria-hidden="true" />
    </button>
  )
  const renderMarketplaceLanguage = () => (
    <label className="vv-mock-header-select vv-mock-language">
      <Globe size={15} aria-hidden="true" />
      <select aria-label="Language" value={headerLanguage} onChange={(e) => { const value = e.target.value; setHeaderLanguage(value); setLang(value); document.documentElement.dir = 'ltr' }}>
        <option value="en">English</option>
        <option value="hi">हिन्दी</option>
      </select>
    </label>
  )
  return (
    <header className={cx('sticky top-0 z-40 shrink-0 border-b border-ink-200 bg-white/95 shadow-[0_2px_10px_rgba(20,40,75,.04)] backdrop-blur', workspaceHeader && 'vv-workspace-global-header', mockMarketplaceHeader && 'vv-mock-global-header', mockMarketplaceHeader && marketplaceCategories && 'vv-has-category-nav')}>
      {mockMarketplaceHeader && marketplaceAnnouncement && <div className="vv-mock-announcement">Discover and work with verified vendors worldwide.</div>}
      <div className="mx-auto flex h-[72px] max-w-[1600px] items-center gap-3 px-4 sm:px-7 lg:px-10">
        {mockMarketplaceHeader ? <>
          <button type="button" className="vv-mock-menu-btn" aria-label="Open navigation menu" aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(true)}><Menu size={20} aria-hidden="true" /></button>
          <button onClick={() => nav.reset('c_home')} className="vv-mock-brand" aria-label="VendorVerse home"><img src="/vendorverse-logo.png" alt="VendorVerse" className="vv-mock-brand-logo" /></button>
          <NavbarProductSearch
            value={headerSearch}
            onChange={setHeaderSearch}
            onSubmitSearch={submitMarketplaceSearch}
            onSelectProduct={selectMarketplaceProduct}
            onSelectCategory={selectMarketplaceCategory}
            placeholder="Search vendors, fields or services..."
          />
          <div className="vv-mock-header-controls">
            {renderMarketplaceLocation()}
            {renderMarketplaceLanguage()}
            <NotifBell role={me.role || 'customer'} dropdown className="vv-mock-header-notifications" />
            {!me.loggedIn ? <button type="button" className="vv-mock-header-primary" onClick={() => setAuthDialog({ mode: 'signup', role: 'customer' })}>Get started</button> : (
              <button type="button" className="vv-mock-header-primary" onClick={() => nav.reset(accountHome)}>My account</button>
            )}
          </div>
        </> : <>
          {workspaceSearchHeader ? (
            <>
              <button onClick={onMenu} aria-label="More pages and tools" title="More pages and tools" className="grid size-10 shrink-0 place-items-center rounded-xl text-ink-600 hover:bg-ink-50 md:hidden"><Menu size={20} /></button>
              {adminHeader ? <AdminHeaderSearch onNavigate={(id, params) => nav.go(id, params)} /> : <AgentHeaderSearch onNavigate={(id, params) => nav.go(id, params)} />}
            </>
          ) : (
            <button onClick={() => nav.reset(HOME[me.role || 'customer'])} className="flex shrink-0 items-center gap-2.5 rounded-xl text-left" aria-label="VendorVerse home"><Logo size={42} blue={blueBrand} /><span className="hidden lg:block"><span className="block text-[18px] font-black leading-tight tracking-tight text-ink-900">VendorVerse</span><span className="block text-[11px] font-medium text-ink-500">Global Marketplace · products · services · quotes</span></span></button>
          )}
        <nav className={cx("no-scrollbar ml-3 hidden min-w-0 flex-1 items-center justify-center gap-1 overflow-x-auto", hideTabs ? "" : "md:flex")} style={hideTabs ? { display: "none" } : undefined} aria-label="Main navigation">
          {tabs.map((tab) => { const on = activeTab === tab.id; return <button key={tab.id} onClick={() => nav.reset(tab.id)} aria-current={on ? 'page' : undefined} className={cx('flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-[13px] font-bold transition', on ? 'bg-brand-50 text-brand-800' : 'text-ink-600 hover:bg-ink-50 hover:text-ink-900')}><tab.icon size={17} />{t(tab.k)}</button> })}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {workspaceHeader && !workspaceMobile && <button type="button" onClick={workspaceToggle} aria-controls="business-workspace-navigation" aria-label={workspaceCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!workspaceCollapsed} className="grid size-10 place-items-center rounded-xl text-ink-600 hover:bg-ink-50">{workspaceCollapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}</button>}
          {!workspaceSearchHeader && <button onClick={onMenu} aria-label="More pages and tools" title="More pages and tools" className="grid size-10 place-items-center rounded-xl text-ink-600 hover:bg-ink-50"><Menu size={20} /></button>}
          {me.loggedIn && me.role !== 'business' && me.hasVendorAccount && <button onClick={async () => { const nextRole = me.role === 'business' ? 'vendor' : me.role === 'vendor' ? 'customer' : 'vendor'; const switched = await authService.switchMode?.(nextRole === 'customer' ? 'CUSTOMER' : 'VENDOR'); if (switched && !switched.ok) { toast(switched.message, 'warn'); return }; setMe({ ...me, role: nextRole, name: nextRole === 'customer' ? (me.customerName || me.name) : nextRole === 'vendor' && me.vendorOwnerName ? me.vendorOwnerName : (me.vendorName || me.name), buyerMode: false }); nav.reset(nextRole === 'customer' ? 'c_home' : 'v_dash') }} className="flex h-10 items-center gap-1.5 rounded-xl bg-brand-50 px-2.5 text-xs font-bold text-brand-800 hover:bg-brand-100" title={me.role === 'business' ? 'Switch to vendor workspace' : me.role === 'vendor' ? 'Switch to customer' : 'Switch to vendor workspace'}><ArrowLeftRight size={16} /><span className="hidden sm:inline">{me.role === 'business' ? 'Vendor' : me.role === 'vendor' ? 'Customer' : 'Vendor'}</span></button>}
          {workspaceSearchHeader ? <>
            {renderMarketplaceLanguage()}
            <NotifBell role={me.role || 'customer'} dropdown className="vv-mock-header-notifications" />
          </> : <>
            <button onClick={() => setLocationOpen(true)} className="hidden max-w-[210px] truncate rounded-xl bg-ink-50 px-3 py-2 text-left text-xs font-bold text-ink-700 hover:bg-brand-50 sm:block" title={t('searchLocation')}><MapPin size={14} className="mr-1 inline text-brand-700" />{locale.city ? `${locale.city}${locale.pincode ? ` ${locale.pincode}` : ''}${locale.state ? `, ${locale.state}` : ''}, ${locale.countryName || 'India'}` : formatLocationLabel(locale, 'Jabalpur')}</button>
            <button onClick={() => setLang(lang === 'en' ? 'hi' : 'en')} className="hidden h-10 items-center gap-2 rounded-xl px-2.5 text-sm font-semibold text-ink-600 hover:bg-ink-50 sm:flex" aria-label="Switch language"><Globe size={17} /><span>{lang === 'en' ? 'EN' : 'हि'}</span></button>
            <NotifBell role={me.role || 'customer'} dropdown />
            {!me.loggedIn ? <button onClick={() => openAuthDialog('signup')} className="h-10 rounded-xl bg-[#315f82] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#234b6a]">Get started</button> : <button onClick={() => nav.reset(accountHome)} className="h-10 rounded-xl bg-[#315f82] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#234b6a]">My account</button>}
          </>}
        </div>
        </>}
      </div>
      {mockMarketplaceHeader && marketplaceCategories && <nav className="vv-mock-category-nav" aria-label="Categories"><div className="vv-category-nav-items"><div className="vv-category-menu"><button type="button" className={cx('vv-category-home-btn', nav.id === 'c_home' && 'is-active')} aria-label="Home" title="Home" aria-current={nav.id === 'c_home' ? 'page' : undefined} onClick={() => nav.reset('c_home')}><Home size={16} aria-hidden="true" /></button></div><div className="vv-category-nav-links">{MARKETPLACE_CATEGORIES.map(([label, group]) => <button key={group} className={cx(nav.id === 'c_explore' && nav.params?.group === group && 'is-active')} onClick={() => nav.go('c_explore', { group, mode: 'vendors' })}><span>{label}</span></button>)}</div><div className="vv-mock-mobile-utils">{renderMarketplaceLanguage()}{renderMarketplaceLocation()}</div></div></nav>}
      <div className="sr-only" aria-live="polite">{screen.title}</div>
      {mockMarketplaceHeader && <MarketplaceMobileDrawer open={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} nav={nav} me={me} setMe={setMe} threads={threads} toast={toast} accountHome={accountHome} onOpenAuth={(mode, role, extra = {}) => setAuthDialog({ mode, role, ...extra })} renderLocation={renderMarketplaceLocation} renderLanguage={renderMarketplaceLanguage} />}
      <LocationDialog open={locationOpen} onClose={() => setLocationOpen(false)} />
      {authDialog && <MarketplaceAuthDialog mode={authDialog.mode} initialRole={authDialog.role} next={authDialog.next} nextParams={authDialog.nextParams} onClose={() => setAuthDialog(null)} onChangeMode={(mode) => setAuthDialog((current) => ({ ...current, mode }))} />}
    </header>
  )
}

function AgentSidebar({ onNavigate, onLogout, me, t, activeId }) {
  const agentName = !me.name || me.name.trim().toLowerCase() === 'demo sales agent' ? 'Sales Agent' : me.name
  const initials = agentName.split(/\s+/).filter(Boolean).map((part) => part[0]).slice(0, 2).join('').toUpperCase() || 'SA'
  return (
    <aside className="vv-agent-sidebar vv-admin-sidebar" aria-label="Sales Agent navigation">
      <div className="vv-agent-sidebar-brand">
        <Logo size={40} />
        <div className="vv-agent-sidebar-brand-copy"><b>VendorVerse</b><span>Sales workspace</span></div>
      </div>
      <button type="button" className="vx-home-back" aria-label="Back to home" onClick={() => onNavigate('c_home')}>
        <ArrowLeft size={14} strokeWidth={2} aria-hidden="true" />
        <span>Back to home</span>
      </button>
      <nav className="vv-agent-sidebar-nav vv-admin-sidebar-nav" aria-label="Sales Agent pages">
        <div className="vv-admin-sidebar-group">
          <p className="vv-admin-sidebar-label">Workspace</p>
          {TABS.agent.map((tab) => {
            const Icon = tab.icon
            const selected = activeId === tab.id
              || (tab.id === 'a_leads' && ['a_lead', 'a_lead_new', 'a_log', 'a_onboard'].includes(activeId))
              || (tab.id === 'a_profile' && ['a_tasks', 'a_perms', 'a_earnings'].includes(activeId))
            return <button key={tab.id} type="button" className={cx('vv-agent-sidebar-link', selected && 'is-active')} onClick={() => onNavigate(tab.id)} aria-current={selected ? 'page' : undefined}>
              <Icon size={19} /><span>{tab.id === 'a_profile' ? 'Account settings' : t(tab.k)}</span>
            </button>
          })}
        </div>
      </nav>
      <div className="vv-agent-sidebar-bottom">
        <div className="vv-agent-sidebar-user"><span className="vv-agent-sidebar-avatar">{initials}</span><span><b>{agentName}</b><small>Sales Agent</small></span></div>
        <button type="button" className="vv-agent-sidebar-logout" onClick={onLogout}><LogOut size={18} /><span>Log out</span></button>
      </div>
    </aside>
  )
}

function AdminSidebar({ onNavigate, onLogout, me, activeId }) {
  const adminName = !me.name || me.name === 'Demo Admin' ? 'Admin' : me.name
  const initials = adminName.split(/\s+/).filter(Boolean).map((part) => part[0]).slice(0, 2).join('').toUpperCase() || 'A'
  return (
    <aside className="vv-agent-sidebar vv-admin-sidebar" aria-label="Super Admin navigation">
      <div className="vv-agent-sidebar-brand">
        <Logo size={40} />
        <div className="vv-agent-sidebar-brand-copy"><b>VendorVerse</b><span>Admin workspace</span></div>
      </div>
      <button type="button" className="vx-home-back" aria-label="Back to home" onClick={() => onNavigate('c_home')}>
        <ArrowLeft size={14} strokeWidth={2} aria-hidden="true" />
        <span>Back to home</span>
      </button>
      <nav className="vv-agent-sidebar-nav vv-admin-sidebar-nav" aria-label="Admin pages">
        {ADMIN_SIDEBAR.map((group) => <div key={group.label} className="vv-admin-sidebar-group"><p className="vv-admin-sidebar-label">{group.label}</p>{group.items.map((item) => { const Icon = item.icon; const selected = activeId === item.id; return <button key={item.id} type="button" className={cx('vv-agent-sidebar-link', selected && 'is-active')} onClick={() => onNavigate(item.id)} aria-current={selected ? 'page' : undefined}><Icon size={19} /><span>{item.label}</span></button> })}</div>)}
      </nav>
      <div className="vv-agent-sidebar-bottom">
        <div className="vv-agent-sidebar-user"><span className="vv-agent-sidebar-avatar">{initials}</span><span><b>{adminName}</b><small>Super Admin</small></span></div>
        <button type="button" className="vv-agent-sidebar-logout" onClick={onLogout}><LogOut size={18} /><span>Log out</span></button>
      </div>
    </aside>
  )
}

function Shell() {
  const nav = useNav()
  const { me, setMe, t } = useApp()
  const { w } = useViewport()
  const [drawer, setDrawer] = useState(false)
  const [routeInitialized, setRouteInitialized] = useState(false)
  const firstUrlSync = useRef(true)
  const desktop = w >= 768
  const showAgentSidebar = me.role === 'agent' && (SCREENS[nav.id] || {}).role === 'agent'
  const adminSidebarIds = ADMIN_SIDEBAR.flatMap((group) => group.items.map((item) => item.id)).concat(['ad_approvals', 'ad_more', 'ad_vendors', 'ad_vendor', 'ad_vendor_new', 'ad_listings', 'ad_listing', 'ad_users', 'ad_user', 'ad_roles', 'ad_category', 'ad_agent', 'ad_case', 'ad_sub', 'ad_cat_new'])
  const showAdminSidebar = me.role === 'admin' && (adminSidebarIds.includes(nav.id) || (SCREENS[nav.id] || {}).role === 'admin')
  const showBusinessWorkspace = me.role === 'business' && ['b_home', 'b_company', 'b_services', 'b_messages', 'b_more'].includes(nav.id)
  const showVendorWorkspace = (['vendor', 'business'].includes(me.role) && ((SCREENS[nav.id] || {}).role === 'vendor' || ['messages', 'chat'].includes(nav.id))) || showBusinessWorkspace
  const customerPortalRoute = (me.role === 'customer' || !me.loggedIn) && CUSTOMER_PORTAL_IDS.has(nav.id)
  const showCustomerWorkspace = Boolean(me.loggedIn) && me.role === 'customer' && CUSTOMER_WORKSPACE_IDS.includes(nav.id)
  const agentLogout = () => {
    setMe({ role: 'customer', loggedIn: false, guest: true, vendorId: 'v-me', name: 'Guest' })
    nav.reset('c_home')
  }
  const adminLogout = () => {
    setMe({ role: 'customer', loggedIn: false, guest: true, vendorId: 'v-me', name: 'Guest' })
    nav.reset('c_home')
  }

  const jump = (id) => {
    const reg = SCREENS[id]
    if (reg.role === 'auth') { nav.reset(id, reg.defaultParams || {}); return }
    if (id === 'c_home') { nav.reset('c_home', reg.defaultParams || {}); return }
    const role = reg.role === 'shared' ? (me.role || 'customer') : reg.role
    const canOpen = PUBLIC_MARKETPLACE_ROUTES.has(id) || canOpenRoute(me, role)
    if (!canOpen) { nav.reset('c_home'); openAuthDialog('signin', role, { next: id, nextParams: reg.defaultParams || {} }); return }
    nav.reset(id, reg.defaultParams || {})
  }

  // Deep links accept both the current readable paths and legacy /#/screen-id links.
  useEffect(() => {
    if (SCREENS[INITIAL_ROUTE.id]) {
      const { id, params } = INITIAL_ROUTE
      const reg = SCREENS[id]
      if (reg.role === 'auth' || PUBLIC_MARKETPLACE_ROUTES.has(id)) nav.reset(id, params)
      else {
        const role = reg.role === 'shared' ? (me.role || 'customer') : reg.role
        if (canOpenRoute(me, role)) nav.reset(id, params)
        else {
          nav.reset('c_home')
          setTimeout(() => openAuthDialog('signin', role, { next: id, nextParams: params }), 0)
        }
      }
    } else if (/^\/(login|signup)\/?$/i.test(window.location.pathname)) {
      // The old full-page sign-in and sign-up were removed; their URLs open the sign-in popup on the home page.
      const query = Object.fromEntries(new URLSearchParams(window.location.search))
      const mode = /signup/i.test(window.location.pathname) ? 'signup' : 'signin'
      const target = SCREENS[query.next] && !['auth'].includes(SCREENS[query.next].role) ? query.next : undefined
      setTimeout(() => openAuthDialog(mode, query.role, target ? { next: target } : {}), 0)
    }
    setRouteInitialized(true)
  }, [])
  useEffect(() => {
    if (!routeInitialized) return
    const next = pathForScreen(nav.id, nav.params)
    if (`${window.location.pathname}${window.location.search}` !== next || window.location.hash) {
      // The first sync replaces the entry, so a removed or unknown URL (for example /notifications) is not kept in history.
      window.history[firstUrlSync.current ? 'replaceState' : 'pushState']({ route: nav.id }, '', next)
    }
    firstUrlSync.current = false
  }, [routeInitialized, nav.id, nav.params])
  // Browser back/forward follows the readable URL.
  useEffect(() => {
    const onPopState = () => {
      const { id, params } = screenForLocation(window.location, SCREENS)
      if (SCREENS[id]) nav.reset(id, params)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [nav.reset])

  return (
    <div className={cx('flex h-full min-h-0 bg-white', showAgentSidebar ? 'vv-agent-shell' : showAdminSidebar ? 'vv-admin-shell' : 'flex-col', (showVendorWorkspace || showCustomerWorkspace) && 'vv-global-vendor-shell', showBusinessWorkspace && 'vv-business-shell')}>
      {showAgentSidebar && <AgentSidebar onNavigate={jump} onLogout={agentLogout} me={me} t={t} activeId={nav.id} />}
      {showAdminSidebar && <AdminSidebar onNavigate={jump} onLogout={adminLogout} me={me} activeId={nav.id} />}
      <div className={cx('flex min-h-0 min-w-0 flex-1 flex-col', showAgentSidebar && 'vv-agent-main', showAdminSidebar && 'vv-admin-main')}>
        {!showVendorWorkspace && !showCustomerWorkspace && (!customerPortalRoute || CUSTOMER_PORTAL_IDS.has(nav.id)) && <WebHeader onMenu={() => setDrawer(true)} hideTabs={showAgentSidebar || showAdminSidebar} adminHeader={showAdminSidebar} agentHeader={showAgentSidebar} marketplaceCategories={!PORTAL_NO_BANNER_IDS.has(nav.id)} marketplaceAnnouncement={!PORTAL_NO_BANNER_IDS.has(nav.id)} />}
        <main className={cx('relative flex min-h-0 flex-1 flex-col bg-white', showAgentSidebar && 'vv-agent-main-content')}>
          <Phone frame={false} scale={1} web={desktop} onMenu={() => setDrawer(true)} />
        </main>
      </div>
      {drawer && <div className="fixed inset-0 z-[80] flex justify-start"><div className="absolute inset-0 animate-fade-in bg-ink-900/45" onClick={() => setDrawer(false)} /><div className="relative h-full w-[min(360px,92vw)] animate-slide-in border-r border-ink-200 shadow-2xl"><Directory onJump={jump} onClose={() => setDrawer(false)} /></div></div>}
    </div>
  )
}

function Root() {
  const { me } = useApp()
  return (
    <NavProvider fallbackHome={() => HOME[me.role] || 'c_home'} initial={FIRST_PAINT_ROUTE}>
      <Shell />
    </NavProvider>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <AppProvider>
        <Root />
      </AppProvider>
    </ThemeProvider>
  )
}
