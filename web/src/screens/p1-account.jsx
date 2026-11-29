import { useEffect, useRef, useState } from 'react'
import { Download, Trash2, Smartphone, Laptop, LogOut, MapPin } from 'lucide-react'
import { Badge, Banner, Button, Card, Checkbox, Chips, Group, Input, KV, ListRow, Section, Select, Toggle, StatusBadge } from '../ui.jsx'
import { useApp } from '../store.jsx'
import { useNav } from '../nav.jsx'
import { Page, Lifecycle, StatePreview } from './blocks.jsx'
import { GEO, lookupPin } from '../geo.js'
import { buildLocalePatch, detectLocationByBrowser, resolvePincodeLocation } from '../services/locationService.js'
import { ACCOUNT_STATES, ACCOUNT_STATE_IDS, stateOf } from '../services/accountState.js'
import { authService } from '../services/authService.js'

/* ---------- F-ACC-03 account states ---------- */
const STATE_ROWS = ACCOUNT_STATE_IDS.map((id) => [id, ACCOUNT_STATES[id].label, ACCOUNT_STATES[id].message, ACCOUNT_STATES[id].tone])
export function AccountState() {
  const { me, setMe } = useApp()
  const nav = useNav()
  const cur = stateOf(me)
  const st = ACCOUNT_STATES[cur]
  return <Page title="Account status" subtitle="What each state means for you">
    <Chips scroll options={STATE_ROWS.map((s) => ({ id: s[0], label: s[1] }))} value={cur} onChange={(v) => setMe({ ...me, accountState: v })} />
    <p className="text-xs text-ink-500">Demo control: in production the state is set by verification, admin action or a deletion request, never by the account owner.</p>
    <Banner tone={st.tone} title={st.label}>{st.message}</Banner>
    <Card><KV rows={[['Browse and search', cur === 'suspended' ? 'Read only' : 'Allowed'], ['New bookings, RFQs, orders', st.transact ? 'Allowed' : 'Blocked'], ['Publish or edit listings', st.publish ? 'Allowed' : 'Blocked'], ['Appeal', st.appeal ? 'Available' : 'Not needed']]} /></Card>
    {st.appeal && <Button full variant="secondary" onClick={() => nav.go('v_cases')}>Appeal this decision</Button>}
  </Page>
}

/* ---------- shared helpers for the real API (F-ACC-04/05/07/08) ---------- */
const remote = Boolean(authService.isRemote)
/** Loads once from the API; `data` stays null while loading, `error` holds the service message. */
function useRemote(load) {
  const [state, setState] = useState({ data: null, error: '', loading: remote })
  const reload = () => {
    if (!remote) return
    setState((x) => ({ ...x, loading: true }))
    load().then((r) => setState(r.ok ? { data: r, error: '', loading: false } : { data: null, error: r.message, loading: false }))
  }
  useEffect(reload, []) // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, reload }
}
const openRequest = (requests, type) => (requests || []).find((r) => r.type === type && ['requested', 'verified', 'in_progress'].includes(r.status))

/* ---------- F-ACC-04 deletion request ---------- */
export function DeleteAccount() {
  const { me, setMe, toast } = useApp()
  const nav = useNav()
  const [ack, setAck] = useState(false)
  const [otp, setOtp] = useState('')
  const [busy, setBusy] = useState(false)
  const reqs = useRemote(() => authService.listDataRequests())
  const pending = remote ? openRequest(reqs.data?.requests, 'deletion') : null
  const requested = remote ? Boolean(pending) : me.accountState === 'deletion_requested'
  const run = async (action, done) => {
    setBusy(true)
    const r = await action()
    setBusy(false)
    if (!r.ok) return toast(r.message, 'warn')
    toast(done)
    reqs.reload()
  }
  const submit = () => {
    if (remote) return run(() => authService.requestDataRequest('deletion'), 'Deletion request submitted')
    if (otp !== '123456') return toast('Enter the 6-digit demo code 123456 to verify it is you', 'warn')
    setMe({ ...me, accountState: 'deletion_requested' })
    toast('Deletion request submitted')
  }
  const cancel = () => {
    if (remote) return run(() => authService.cancelDataRequest(pending.id), 'Deletion request cancelled')
    setMe({ ...me, accountState: 'active' })
    toast('Deletion request cancelled')
  }
  return <Page title="Delete account" subtitle="Request deletion and track its status">
    {reqs.error && <Banner tone="red" title="Could not load your requests">{reqs.error}</Banner>}
    {requested ? <>
      <Banner tone="amber" title="Deletion requested">{remote ? 'Your request is recorded. Identity verification and the deletion itself are not automated yet, so your account stays active. You can cancel while it is pending.' : 'Your request is in the approved deletion flow. You can cancel while it is pending.'}</Banner>
      <Lifecycle steps={['Requested', 'Identity verified', 'Legal records checked', 'Anonymised and closed']} start={1} />
      <Button full variant="secondary" disabled={busy} onClick={cancel}>Cancel request</Button>
    </> : <>
      <Banner tone="red" title="This cannot be undone once complete">Open bookings, orders, RFQs or contracts must be closed first. Some records are kept where the law requires it.</Banner>
      <Card className="space-y-3">
        {!remote && <Input label="Verification code" placeholder="Enter OTP" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} hint="Demo code: 123456" />}
        <Checkbox checked={ack} onChange={setAck}>I understand what is kept and what is removed.</Checkbox>
      </Card>
      <Button full variant="danger" icon={Trash2} disabled={!ack || busy || reqs.loading} onClick={submit}>Request deletion</Button>
      <Button full variant="ghost" onClick={() => nav.go('c_export')}>What happens to my data?</Button>
    </>}
  </Page>
}

/* ---------- F-ACC-05 data export and deletion explainer ---------- */
export function ExportData() {
  const { toast } = useApp()
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const reqs = useRemote(() => authService.listDataRequests())
  const open = remote ? openRequest(reqs.data?.requests, 'export') : null
  const requestExport = async () => {
    if (!remote) { setSent(true); return toast('Export requested') }
    setBusy(true)
    const r = await authService.requestDataRequest('export')
    setBusy(false)
    if (!r.ok) return toast(r.message, 'warn')
    toast('Export requested')
    reqs.reload()
  }
  return <Page title="Your data" subtitle="Export and deletion explained">
    {reqs.error && <Banner tone="red" title="Could not load your requests">{reqs.error}</Banner>}
    <Section title="Export my data">
      <Card className="space-y-3"><p className="text-sm text-ink-600">Get a copy of your profile, bookings, RFQs, orders, messages and reviews. We email a download link to your verified address.</p>
        {sent || open ? <Banner tone="green" title="Export requested">{remote ? 'Your request is recorded. Fulfilment is not automated yet; the delivery time is set in CFG-08 (open).' : 'Link arrives within the time set in CFG-08 (open).'}</Banner> : <Button icon={Download} disabled={busy || reqs.loading} onClick={requestExport}>Request export</Button>}</Card>
    </Section>
    <Section title="If you delete your account">
      <Group>
        <ListRow title="Removed or anonymised" subtitle="Profile, saved items, notification preferences, chat content shown to others" right={<Badge tone="green">Removed</Badge>} />
        <ListRow title="Kept for legal reasons" subtitle="Tax invoices, transaction records, audit entries, case outcomes" right={<Badge tone="amber">Kept</Badge>} last />
      </Group>
      <p className="mt-2 text-xs text-ink-500">Retention periods are configuration item CFG-08 and are not decided yet.</p>
    </Section>
  </Page>
}

/* ---------- F-ACC-08 sessions ---------- */
const deviceName = (d = {}) => d.name || d.userAgent || 'Signed-in device'
export function Sessions() {
  const { toast } = useApp()
  const [list, setList] = useState([
    { id: 's1', icon: Laptop, name: 'Chrome on Windows', info: 'Jaipur, India · This device', cur: true },
    { id: 's2', icon: Smartphone, name: 'Android app', info: 'Jaipur, India · 2 days ago' },
    { id: 's3', icon: Laptop, name: 'Safari on macOS', info: 'Delhi, India · 9 days ago' },
  ])
  const live = useRemote(() => authService.listSessions())
  const rows = remote
    ? (live.data?.sessions || []).map((x) => ({ id: x.id, icon: Laptop, name: deviceName(x.device), info: `Signed in ${new Date(x.createdAt).toLocaleString()}`, cur: x.current }))
    : list
  const signOut = async (s) => {
    if (!remote) { setList(list.filter((x) => x.id !== s.id)); return toast('Signed out of that device') }
    const r = await authService.revokeSession(s.id)
    if (!r.ok) return toast(r.message, 'warn')
    toast('Signed out of that device')
    live.reload()
  }
  const signOutOthers = async () => {
    if (!remote) { setList(list.filter((x) => x.cur)); return toast('Signed out everywhere else') }
    const results = await Promise.all(rows.filter((s) => !s.cur).map((s) => authService.revokeSession(s.id)))
    const all = results.every((r) => r.ok)
    toast(all ? 'Signed out everywhere else' : 'Some devices could not be signed out', all ? undefined : 'warn')
    live.reload()
  }
  return <Page title="Sessions and devices" subtitle="Where you are signed in">
    {live.error && <Banner tone="red" title="Could not load your sessions">{live.error}</Banner>}
    <Group>{rows.map((s, i) => <ListRow key={s.id} icon={s.icon} title={s.name} subtitle={s.info} right={s.cur ? <Badge tone="green">This device</Badge> : <button className="text-[13px] font-bold text-red-600" onClick={() => signOut(s)}>Sign out</button>} last={i === rows.length - 1} />)}</Group>
    {rows.length > 1 && <Button full variant="secondary" icon={LogOut} onClick={signOutOthers}>Sign out of all other devices</Button>}
    <p className="text-xs text-ink-500">Vendor and admin accounts must review this list when a new device signs in.</p>
  </Page>
}

/* ---------- F-ACC-07 / F-MSG-05 notification preferences ---------- */
const CHANNEL_API = { inapp: 'in_app', email: 'email', sms: 'sms', push: 'push' }
const CATEGORY_KEYS = ['orders', 'bookings', 'quotes', 'promos']
export function NotifPrefs() {
  const { prefs, setPrefs, settings, toast } = useApp()
  const [ch, setCh] = useState({ inapp: true, email: false, sms: false, push: true })
  const [busy, setBusy] = useState(false)
  const stored = useRemote(() => authService.getNotificationPreferences())
  const applied = useRef(null)
  useEffect(() => {
    // The server stores channel x category rows. A channel or category reads as on when any enabled row mentions it; no rows keeps the defaults.
    const rows = stored.data?.preferences
    if (!remote || !rows?.length || applied.current === rows) return
    applied.current = rows
    setCh((c) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, k === 'inapp' || !rows.some((x) => x.channel === CHANNEL_API[k]) ? v : rows.some((x) => x.channel === CHANNEL_API[k] && x.enabled)])))
    setPrefs((p) => ({ ...p, ...Object.fromEntries(CATEGORY_KEYS.filter((k) => rows.some((x) => x.category === k)).map((k) => [k, rows.some((x) => x.category === k && x.enabled)])) }))
  }, [stored.data]) // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    if (!remote) return toast('Preferences saved')
    setBusy(true)
    const rows = ['email', 'sms', 'push'].flatMap((k) => CATEGORY_KEYS.map((c) => ({ channel: CHANNEL_API[k], category: c, enabled: Boolean(ch[k] && prefs[c]) })))
    const r = await authService.saveNotificationPreferences(rows)
    setBusy(false)
    toast(r.ok ? 'Preferences saved' : r.message, r.ok ? undefined : 'warn')
  }
  return <Page title="Notification preferences" subtitle="Channels and categories" footer={<Button full disabled={busy} onClick={save}>Save</Button>}>
    {stored.error && <Banner tone="red" title="Could not load your preferences">{stored.error}</Banner>}
    <Section title="Channels"><Card className="space-y-1">{[['inapp', 'In-app (always on)'], ['email', 'Email'], ['sms', 'SMS'], ['push', 'Push']].map(([k, l]) => <Toggle key={k} label={l} on={ch[k]} onChange={(v) => k !== 'inapp' && setCh({ ...ch, [k]: v })} desc={k !== 'inapp' && !settings.channels?.[k] ? 'Provider not ready yet (CFG-10)' : undefined} />)}</Card></Section>
    <Section title="Categories"><Card className="space-y-1">{[['orders', 'Orders and purchase orders'], ['bookings', 'Bookings'], ['quotes', 'RFQs and quotations'], ['promos', 'Promotions']].map(([k, l]) => <Toggle key={k} label={l} on={!!prefs[k]} onChange={(v) => setPrefs({ ...prefs, [k]: v })} />)}</Card></Section>
    <Banner tone="blue">Security and account notices cannot be switched off.</Banner>
  </Page>
}

/* ---------- F-MSG-02 contact-share consent ---------- */
export function ContactShare({ params = {} }) {
  const { toast } = useApp()
  const nav = useNav()
  const [state, setState] = useState('ask')
  return <Page title="Share contact details" subtitle={params.name || 'Sharma Electricals & Hardware'}>
    {state === 'ask' && <>
      <Banner tone="blue" title="Your phone and email stay hidden">Details are shared only if you both agree, and only for this conversation.</Banner>
      <Card className="space-y-2"><KV rows={[['You would share', 'Phone number'], ['With', params.name || 'Sharma Electricals & Hardware'], ['Linked to', params.ref || 'RFQ-311']]} /></Card>
      <Button full onClick={() => { setState('waiting'); toast('Request sent') }}>Ask to exchange contact details</Button>
    </>}
    {state === 'waiting' && <><Banner tone="amber" title="Waiting for the other side">They must accept before anything is shown.</Banner><Button full variant="soft" onClick={() => { setState('shared'); toast('Contact details exchanged') }}>Simulate: they accepted</Button></>}
    {state === 'shared' && <><Banner tone="green" title="Contact details exchanged">Revoke at any time. Past chats stay on record.</Banner><Button full variant="secondary" onClick={() => { setState('ask'); toast('Sharing revoked') }}>Revoke sharing</Button></>}
    <Button full variant="ghost" onClick={() => nav.back()}>Back to chat</Button>
  </Page>
}

/* ---------- F-GEO-01 location picker (country > state > city > pincode, same as mobile) ---------- */
const LAUNCH_LABEL = { live: 'Live', soon: 'Coming soon', later: 'Planned' }
const STATUS_TONE = { live: 'green', soon: 'amber', later: 'gray' }
export function LocationPicker({ params = {} }) {
  const { locale, setLocale, toast, waitlist, setWaitlist, lang, setLang } = useApp()
  const nav = useNav()
  const [cc, setCc] = useState(params.country || locale.country || 'IN')
  const [st, setSt] = useState(params.state || locale.state || null)
  const [city, setCity] = useState(params.city || locale.city || null)
  const [pin, setPin] = useState(locale.pincode || '')
  const [q, setQ] = useState('')
  const [locating, setLocating] = useState(false)
  const [detectedPlace, setDetectedPlace] = useState(null)
  const C = GEO.find((c) => c.code === cc)
  const S = C?.states.find((x) => x.name === st)
  const Ct = S?.cities.find((x) => x.n === city)
  const det = detectedPlace || (pin.length >= 5 ? lookupPin(pin) : null)
  const onPin = async (v) => {
    const x = v.toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 8)
    setPin(x)
    const d = lookupPin(x)
    if (d && !d.unknown) { setDetectedPlace(null); setCc(d.country); setSt(d.state); setCity(d.city); return }
    if (/^[1-9]\d{5}$/.test(x.trim())) {
      const res = await resolvePincodeLocation(x.trim())
      if (res.ok) {
        setDetectedPlace({ country: res.place.countryCode, countryName: res.place.countryName, state: res.place.state, city: res.place.resolvedCity, status: res.place.launchStatus === 'live' ? 'live' : 'soon', flag: '🇮🇳', unknown: false })
        setCc(res.place.countryCode || 'IN')
        setSt(res.place.state || null)
        setCity(res.place.resolvedCity || null)
        setLocale((prev) => ({ ...prev, ...buildLocalePatch({ ...res.place, city: res.place.resolvedCity, pincode: res.place.postalCode, locality: res.place.areas?.[0] || '', source: 'pincode' }, prev) }))
        toast(`Location set to ${res.place.resolvedCity} ${res.place.postalCode}`)
      }
    }
  }
  const useCurrentLocation = async () => {
    setLocating(true)
    const res = await detectLocationByBrowser()
    setLocating(false)
    if (!res.ok) { toast(res.message || 'Could not detect location.', 'warn'); return }
    const patch = buildLocalePatch({ ...res.place, source: 'geo' }, locale)
    setCc(patch.country)
    setSt(patch.state || null)
    setCity(patch.city || null)
    setPin(patch.pincode || '')
    setLocale((prev) => ({ ...prev, ...patch }))
    toast(`Location set to ${patch.city}${patch.pincode ? ` ${patch.pincode}` : ''}`)
    nav.back()
  }
  const err = pin && /^\d{6}$/.test(pin) && det?.unknown ? "We couldn't match this pincode. Pick your city below." : pin && !det && pin.length >= 5 && !/^[1-9]\d{5}$/.test(pin) ? 'Pincode not recognised. Try another or choose manually.' : ''
  const live = Ct?.s === 'live'
  const joined = Ct && waitlist.includes(`${cc}-${Ct.n}`)
  const countries = GEO.filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()))
  const apply = () => {
    const nextPatch = buildLocalePatch({ country: cc, countryName: C?.name || 'India', state: st || '', city: city || '', pincode: pin, source: pin ? 'pincode' : 'manual' }, locale)
    setLocale((prev) => ({ ...prev, ...nextPatch }))
    toast(`Showing vendors that serve ${nextPatch.city}${pin ? ` ${pin}` : ''}`)
    nav.back()
  }
  return <Page title="Where do you need vendors?" subtitle="Country, state, city and pincode" footer={city ? <div className="space-y-2"><Button full size="lg" onClick={apply}>Use this location</Button>{Ct && !live && <Button full size="sm" variant={joined ? 'secondary' : 'ghost'} onClick={() => { setWaitlist(joined ? waitlist.filter((w) => w !== `${cc}-${Ct.n}`) : [...waitlist, `${cc}-${Ct.n}`]); toast(joined ? 'Left the waitlist' : `You are on the ${Ct.n} waitlist`) }}>{joined ? 'On the waitlist (tap to leave)' : `Join the ${Ct.n} waitlist`}</Button>}</div> : null}>
    <Banner tone="blue" title="Launching city by city">VendorVerse switches on cities only when there is enough verified supply. Phase 1 is live in Jaipur, Ajmer, Sikar and Delhi NCR. You can still set any location to browse nationwide and remote vendors.</Banner>
    <Button full variant="secondary" icon={MapPin} disabled={locating} onClick={useCurrentLocation}>{locating ? 'Detecting your location…' : 'Use current location'}</Button>
    <Section title="Enter your pincode and we detect the rest">
      <Input inputMode="text" maxLength={8} icon={MapPin} placeholder="Enter pincode, ZIP or postcode" value={pin} onChange={(e) => onPin(e.target.value)} error={err} hint="Supports Indian pincodes, US ZIP codes and UK postcodes" />
      {det && !det.unknown && <div className="mt-2 flex items-center gap-3 rounded-2xl bg-emerald-50 p-3 ring-1 ring-emerald-200"><span className="text-2xl">{det.flag}</span><div className="min-w-0 flex-1"><p className="text-sm font-bold text-emerald-900">{det.city}, {det.state}</p><p className="text-xs text-emerald-800">{det.countryName} · {LAUNCH_LABEL[det.status]}</p></div></div>}
    </Section>
    <Section title="1 · Country">
      <Input placeholder="Search country" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="mt-2 grid grid-cols-2 gap-2">{countries.map((c) => <button key={c.code} onClick={() => { setCc(c.code); setSt(null); setCity(null) }} className={`rounded-2xl p-3 text-left ring-1 ring-inset ${cc === c.code ? 'bg-brand-50 ring-2 ring-brand-600' : 'bg-white ring-ink-200'}`}><p className="text-lg">{c.flag} <span className="text-sm font-bold">{c.name}</span></p><div className="mt-1 flex items-center justify-between">{c.launch === 'live' ? <Badge tone="green">Live</Badge> : <Badge tone="purple">Phase 2</Badge>}<span className="text-[11px] text-ink-500">{c.cur}</span></div></button>)}</div>
    </Section>
    {C && <Section title={`2 · State / region (${C.states.length})`}><Select value={st || ''} onChange={(e) => { setSt(e.target.value || null); setCity(null) }} options={[{ value: '', label: 'Select a state / region' }, ...C.states.map((s) => ({ value: s.name, label: `${s.name} (${s.cities.length} ${s.cities.length === 1 ? 'city' : 'cities'})` }))]} /></Section>}
    {S && <Section title="3 · City"><div className="space-y-2">{S.cities.map((c) => <button key={c.n} onClick={() => { setCity(c.n); if (det && det.city !== c.n) setPin('') }} className={`flex w-full items-center gap-3 rounded-2xl p-3.5 text-left ring-1 ring-inset ${city === c.n ? 'bg-brand-50 ring-2 ring-brand-600' : 'bg-white ring-ink-200'}`}><MapPin size={18} className={c.s === 'live' ? 'text-brand-600' : 'text-ink-300'} /><span className="min-w-0 flex-1"><span className="block text-sm font-bold">{c.n}</span><span className="block text-xs text-ink-500">{c.s === 'live' ? `${c.vendors} verified vendors` : `${c.wait} people waiting`}</span></span><Badge tone={STATUS_TONE[c.s]}>{LAUNCH_LABEL[c.s]}</Badge></button>)}</div></Section>}
    {Ct && !live && <Banner tone="amber" title={`${Ct.n} is ${LAUNCH_LABEL[Ct.s].toLowerCase()}`}>Vendors outside a live area are never shown as local. You can still send RFQs to suppliers that ship to you. Local service providers appear here after launch.</Banner>}
    <Section title="Display currency and language">
      <Card className="space-y-3">
        <div><div className="flex items-center justify-between"><p className="text-[13px] font-semibold text-ink-700">Show prices in</p><Badge tone="purple">Phase 2</Badge></div><p className="mt-1 text-sm text-ink-600">Phase 1 shows INR only. Multi-currency display comes in Phase 2.</p></div>
        <div><p className="mb-2 text-[13px] font-semibold text-ink-700">Language</p><div className="flex gap-2"><Button size="sm" variant={lang === 'en' ? 'primary' : 'secondary'} onClick={() => setLang('en')}>English</Button><Button size="sm" variant={lang === 'hi' ? 'primary' : 'secondary'} onClick={() => setLang('hi')}>हिन्दी</Button></div><div className="mt-2 flex flex-wrap items-center gap-2">{['العربية', 'Español', 'Français', 'Deutsch', '中文'].map((l) => <span key={l} className="rounded-full bg-ink-100 px-3 py-1 text-xs font-semibold text-ink-400">{l}</span>)}<Badge tone="purple">Phase 2</Badge></div></div>
      </Card>
    </Section>
  </Page>
}

export function LocationWait({ params = {} }) {
  const { toast, waitlist, setWaitlist } = useApp()
  const nav = useNav()
  const city = params.city || 'Jodhpur'
  const key = `IN-${city}`
  const joined = waitlist.includes(key)
  const setJoined = () => setWaitlist([...waitlist, key])
  return <Page title={`${city} is not live yet`} subtitle="We are not available here yet">
    <Banner tone="amber" title="Not yet available">Vendors outside a live area are never shown as local. Pick a nearby live city, or join the waitlist.</Banner>
    <Section title="Nearby live markets"><Group>{['Jaipur', 'Ajmer', 'Sikar'].map((c, i) => <ListRow key={c} icon={MapPin} title={c} subtitle="Live" onClick={() => nav.back()} last={i === 2} />)}</Group></Section>
    <Card className="space-y-2"><p className="text-sm font-bold">Remote-capable vendors</p><p className="text-sm text-ink-600">Some vendors serve any city remotely. They are labelled Remote, not Local.</p><Button size="sm" variant="soft" onClick={() => nav.go('c_explore')}>See remote vendors</Button></Card>
    {joined ? <Banner tone="green" title="You are on the waitlist">We will notify you when {city} opens.</Banner> : <Button full onClick={() => { setJoined(true); toast(`Joined the ${city} waitlist`) }}>Join the waitlist</Button>}
  </Page>
}

/* ---------- F-GEO-03 geo rollout manager (admin) ---------- */
export function GeoManager() {
  const { settings, setSettings, addAudit, toast } = useApp()
  const rows = [...settings.locations, { city: 'Dubai (UAE)', on: false, p2: true }, { city: 'Singapore', on: false, p2: true }]
  return <Page title="Geo rollout manager" subtitle="Manage market availability" back={false} scrollClass="vv-verification-scroll vv-geo-scroll">
    <Banner tone="blue">Phase 1 launch cities: Jaipur, Ajmer, Sikar and Delhi NCR. Each change is written to the audit log. Dual approval for activation is an open decision (O-05).</Banner>
    <section className="vv-company-review-panel vv-geo-panel"><div className="vv-company-review-heading"><div><h2>Markets</h2><p>Review launch status by location</p></div><span>{rows.length} locations</span></div><Group>{rows.map((l, i) => <div key={l.city} className={i < rows.length - 1 ? 'border-b border-ink-100 px-4 py-3' : 'px-4 py-3'}>
      <Toggle label={<>{l.city} {l.p2 && <Badge tone="purple">Phase 2</Badge>}</>} desc={l.p2 ? 'Not available in Phase 1' : l.on ? 'Live' : 'Waitlist open'} on={l.on} onChange={(v) => { if (l.p2) return toast('Phase 2 market', 'warn'); setSettings({ ...settings, locations: settings.locations.map((x) => (x.city === l.city ? { ...x, on: v } : x)) }); addAudit(`${v ? 'Opened' : 'Closed'} market ${l.city}`, 'Launch Market Register', 'setting') }} />
    </div>)}</Group></section>
  </Page>
}

/* ---------- F-TAX-04 suggest a category, F-TAX-02 taxonomy builder ---------- */
export function CatSuggest() {
  const { industries, toast } = useApp()
  const nav = useNav()
  const [f, setF] = useState({ name: '', industry: industries[0] || 'Construction', why: '' })
  const [done, setDone] = useState(false)
  return <Page title="Suggest a category" subtitle="Tell us what is missing" scrollClass="vv-category-suggest">
    {done ? <><Banner tone="green" title="Suggestion sent">An admin reviews it in the taxonomy queue. Your listing stays under its current category meanwhile.</Banner><Button full onClick={() => nav.back()}>Done</Button></> : <>
      <Input label="Category name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <Select label="Closest industry" value={f.industry} onChange={(e) => setF({ ...f, industry: e.target.value })} options={industries.length ? industries : ['Construction']} />
      <Input label="Why is it needed?" textarea value={f.why} onChange={(e) => setF({ ...f, why: e.target.value })} />
      <Button full disabled={f.name.trim().length < 3} onClick={() => { setDone(true); toast('Suggestion submitted') }}>Submit suggestion</Button>
    </>}
  </Page>
}

export function AdminTaxonomy() {
  const { categories, categoryOverrides, setCategoryOverrides, addAudit, toast } = useApp()
  const [sel, setSel] = useState(null)
  const life = (c) => categoryOverrides[c.id]?.lifecycle || 'active'
  const set = (c, lifecycle) => { setCategoryOverrides({ ...categoryOverrides, [c.id]: { ...(categoryOverrides[c.id] || {}), lifecycle } }); addAudit(`Category ${c.name} → ${lifecycle}`, 'Taxonomy', 'setting'); toast(`${c.name}: ${lifecycle}`) }
  return <Page title="Taxonomy builder" subtitle="Manage category lifecycle, aliases and merges" back={false} scrollClass="vv-verification-scroll vv-taxonomy-scroll">
    <Banner tone="blue">Lifecycle: draft → active → retired. Retiring keeps existing listings readable. Merging moves listings to the target category.</Banner>
    <div className="vv-taxonomy-layout"><section className="vv-company-review-panel vv-taxonomy-list"><div className="vv-company-review-heading"><div><h2>Categories</h2><p>Select a category to manage its taxonomy</p></div><span>{categories.slice(0, 12).length} shown</span></div><Group>{categories.slice(0, 12).map((c, i) => <ListRow key={c.id} title={c.name} subtitle={`${c.type} · aliases: ${(categoryOverrides[c.id]?.aliases || []).join(', ') || 'none'} · India`} right={<StatusBadge s={life(c) === 'active' ? 'active' : life(c) === 'retired' ? 'removed' : 'draft'} />} onClick={() => setSel(sel === c.id ? null : c.id)} last={i === 11} />)}</Group></section>
    {sel && (() => { const c = categories.find((x) => x.id === sel); return <Card className="vv-taxonomy-editor space-y-3"><div className="vv-admin-roles-heading"><div><h2>{c.name}</h2><p>Manage lifecycle and category details</p></div></div><div className="flex flex-wrap gap-2"><Button size="sm" variant="soft" onClick={() => set(c, 'active')}>Activate</Button><Button size="sm" variant="secondary" onClick={() => set(c, 'draft')}>Back to draft</Button><Button size="sm" variant="dangerSoft" onClick={() => set(c, 'retired')}>Retire</Button></div><Input label="Add alias" placeholder="e.g. Wiring" onKeyDown={(e) => { if (e.key === 'Enter' && e.target.value.trim()) { const a = [...(categoryOverrides[c.id]?.aliases || []), e.target.value.trim()]; setCategoryOverrides({ ...categoryOverrides, [c.id]: { ...(categoryOverrides[c.id] || {}), aliases: a } }); e.target.value = ''; toast('Alias added') } }} hint="Press Enter to add" /><Select label="Merge into" value="" onChange={(e) => e.target.value && toast(`Merge into ${e.target.value} queued for approval`)} options={['', ...categories.filter((x) => x.id !== c.id).slice(0, 6).map((x) => x.name)]} /></Card> })()}
    {!sel && <aside className="vv-taxonomy-placeholder"><span className="vv-admin-report-icon">+</span><strong>Select a category</strong><p>Choose a category to manage its lifecycle, aliases and merge options.</p></aside>}</div>
  </Page>
}

export function AdminCatNew() {
  const { industries, categories, setCategoryOverrides, categoryOverrides, addAudit, toast } = useApp()
  const nav = useNav()
  const [f, setF] = useState({ name: '', industry: industries[0] || '', type: 'service' })
  return <Page title="Create category" subtitle="New category in draft" footer={<Button full disabled={!f.name.trim()} onClick={() => { const id = 'new-' + f.name.toLowerCase().replace(/\W+/g, '-'); setCategoryOverrides({ ...categoryOverrides, [id]: { lifecycle: 'draft' } }); addAudit(`Created category ${f.name} (draft)`, 'Taxonomy', 'setting'); toast('Category saved as draft'); nav.back() }}>Save as draft</Button>}>
    <Input label="Name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
    <Select label="Industry" value={f.industry} onChange={(e) => setF({ ...f, industry: e.target.value })} options={industries.length ? industries : ['Construction']} />
    <Select label="Type" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} options={['service', 'product']} />
    <p className="text-xs text-ink-500">{categories.length} categories exist. Booking mode, response deadline, cancellation policy, RFQ schema and verification rules are set on the category screen after saving.</p>
  </Page>
}

/* ---------- F-XCT-03 standard UI states ---------- */
export function UiStates() {
  const box = (title, body, tone = 'blue') => <Banner tone={tone} title={title}>{body}</Banner>
  return <Page title="UI states" subtitle="Loading, empty, error, offline, denied, expired">
    <StatePreview states={[
      { id: 'loading', label: 'Loading', node: <Card className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-ink-100" />)}<p className="text-center text-xs text-ink-500">Finding matching vendors…</p></Card> },
      { id: 'empty', label: 'Empty', node: box('Nothing here yet', 'When you create an RFQ or booking it will appear here.', 'gray') },
      { id: 'error', label: 'Error', node: box('Something went wrong', 'We could not load this. Try again; your data is safe.', 'red') },
      { id: 'offline', label: 'Offline', node: box('You are offline', 'Showing the last saved data. Changes will sync when you are back online.', 'amber') },
      { id: 'denied', label: 'No access', node: box('You do not have access', 'This page is for another role. Switch account mode or contact support.', 'red') },
      { id: 'expired', label: 'Expired', node: box('This link or request has expired', 'Start again from the original screen.', 'amber') },
    ]} />
  </Page>
}

