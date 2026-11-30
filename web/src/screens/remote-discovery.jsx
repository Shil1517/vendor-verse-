/*
 * Real-API discovery and booking screens (F-DSC-02/05/07, F-BKG-01..10).
 *
 * Used instead of the seed-data screens when VITE_API_BASE_URL is set (see the
 * registry). Same file on web and mobile; only the app shell around it differs.
 * Nothing here invents a value: a price or availability the vendor did not give
 * is labelled, never shown as zero (F-DSC-05).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Briefcase, CalendarClock, CheckCircle2, ChevronRight, GitCompare, Heart, MapPin, MessageCircle, Search, Share2, ShieldCheck, Star, Zap } from 'lucide-react'
import { Avatar, Badge, Banner, Button, Card, Chips, EmptyState, Input, KV, ListRow, Screen, Section, Segmented, cx } from '../ui.jsx'
import { useApp } from '../store.jsx'
import { useNav } from '../nav.jsx'
import { authService } from '../services/authService.js'
import { openAuthDialog } from '../components/MarketplaceAuthDialog.jsx'
import { openVendorDm } from './directQuote.js'
import { SAMPLE_GROUPS, SAMPLE_LISTINGS } from '../data/exploreSamples.js'
import { INDUSTRIES, VENDORS0 } from '../data.jsx'
import { FIELD_CATEGORY_MAP, getPopularSubcategories, matchesSearchText, vendorMatchesSubcategory } from '../data/vendorSeed.js'

const newKey = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`
const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/* Public taxonomy is data from the active market, not the static demo catalogue.
   These routes are deliberately lightweight because listing and RFQ forms read the
   same category configuration from the API. */
export function RemoteCategories() {
  const nav = useNav()
  const [query, setQuery] = useState('')
  const categories = useLoad(() => authService.listCategories({ countryCode: 'IN' }), [])
  const rows = (categories.data?.categories || []).filter((item) => `${item.name || ''} ${(item.subcategories || []).map((sub) => sub.name).join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()))
  return <Screen title="Categories" subtitle="Browse categories available in your market" back={false} scrollClass="vv-verification-scroll">
    <Input label="Search categories" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search categories" />
    {categories.loading && <Loading variant="rows" />}
    {categories.error && <ErrorBox message={categories.error} onRetry={categories.reload} />}
    {categories.data && <div className="space-y-3">{rows.map((item) => <Card key={item.categoryId} onClick={() => nav.go('c_category', { id: item.categoryId })}><b>{item.name}</b><p className="text-xs text-ink-500">{item.subcategories?.length || 0} subcategories · {item.lifecycle || 'Active'}</p>{item.subcategories?.length > 0 && <p className="mt-2 text-sm text-ink-600">{item.subcategories.map((sub) => sub.name).join(' · ')}</p>}</Card>)}{rows.length === 0 && <EmptyState icon={Search} title="No categories found" body="Try a different search term or change your location." />}</div>}
  </Screen>
}

export function RemoteCategory({ params = {} }) {
  const nav = useNav()
  const valid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(params.id || '')
  const category = useLoad(() => valid ? authService.getCategory(params.id, { countryCode: 'IN' }) : Promise.resolve({ ok: false, message: 'Choose a category from the category directory.' }), [params.id, valid])
  if (category.loading) return <Screen title="Category"><Loading variant="detail" /></Screen>
  if (category.error) return <Screen title="Category"><ErrorBox message={category.error} onRetry={category.reload} /><Button onClick={() => nav.go('c_categories')}>Browse categories</Button></Screen>
  const item = category.data?.category
  if (!item) return <Screen title="Category"><EmptyState icon={Search} title="Category unavailable" action={<Button onClick={() => nav.go('c_categories')}>Browse categories</Button>} /></Screen>
  const configuration = item.configuration || {}
  return <Screen title={item.name} subtitle="Category details" back>
    <Card><KV rows={[["Category", item.name], ["Booking modes", (configuration.bookingModes || []).join(', ') || 'Not provided'], ["Availability", (configuration.availabilityModels || []).join(', ') || 'Not provided']]} /></Card>
    <Section title="Subcategories">{item.subcategories?.length ? item.subcategories.map((sub) => <Card key={sub.subcategoryId}><b>{sub.name}</b></Card>) : <EmptyState icon={Briefcase} title="No subcategories available" />}</Section>
    <Section title="Category configuration"><Card><pre className="overflow-auto text-xs">{JSON.stringify(configuration, null, 2)}</pre></Card></Section>
  </Screen>
}

/* ---------- shared formatting ---------- */
export function minorToText(minor, currency) {
  if (minor === null || minor === undefined || !currency) return null
  try {
    const f = new Intl.NumberFormat(undefined, { style: 'currency', currency })
    const digits = f.resolvedOptions().maximumFractionDigits
    return f.format(Number(minor) / 10 ** digits)
  } catch {
    return null
  }
}

/** price.state is stated | on_request | not_provided; a missing price is never zero (F-DSC-05). */
export function priceLabel(price) {
  if (!price || price.state === 'not_provided') return 'Price not provided'
  if (price.state === 'on_request') return 'Price on request'
  const lo = minorToText(price.minMinor, price.currency)
  const hi = minorToText(price.maxMinor, price.currency)
  const range = lo && hi && lo !== hi ? `${lo} to ${hi}` : lo || hi || 'Price not provided'
  return price.unit ? `${range} / ${price.unit}` : range
}

const COVERAGE_LABEL = { city: 'In your city', region: 'Covers your state or region', country: 'Wider area: covers the whole country', remote: 'Remote service' }
/** "Why this matched" (F-DSC-02). A wider coverage than the searched place is labelled as such (F-DSC-03). */
export function matchLabels(matchedOn = []) {
  const out = []
  for (const m of matchedOn) {
    if (m.startsWith('coverage:')) out.push(COVERAGE_LABEL[m.slice(9)] || m)
    else if (m === 'title') out.push('Matches the title')
    else if (m === 'description') out.push('Matches the description')
    else if (m === 'vendor') out.push('Matches the vendor name')
  }
  return out
}

export const BOOKING_STATUS = {
  requested: ['Requested', 'blue'], confirmed: ['Confirmed', 'teal'], declined: ['Declined', 'red'], expired: ['Expired', 'gray'],
  in_progress: ['In progress', 'purple'], completed_awaiting: ['Awaiting confirmation', 'amber'], closed: ['Closed', 'gray'], cancelled: ['Cancelled', 'gray'], draft: ['Draft', 'gray'],
}
const StateBadge = ({ s }) => { const [label, tone] = BOOKING_STATUS[s] || [s, 'gray']; return <Badge tone={tone}>{label}</Badge> }

export const fmtWhen = (iso, zone) => {
  if (!iso) return 'Time not set'
  try {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', ...(zone ? { timeZone: zone } : {}) }).format(new Date(iso))
  } catch {
    return new Date(iso).toLocaleString()
  }
}

/** Runs a loader on mount and when deps change; `reload` refetches. */
export function useLoad(load, deps = []) {
  const [state, setState] = useState({ loading: true, error: '', data: null })
  const run = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: '' }))
    return load().then((r) => setState(r.ok ? { loading: false, error: '', data: r } : { loading: false, error: r.message || 'Something went wrong.', data: null }))
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { run() }, [run])
  return { ...state, reload: run }
}

export const Loading = ({ compact = false, variant = 'cards' } = {}) => {
  if (compact) {
    return (
      <div className="vv-skeleton-compact" role="status" aria-live="polite" aria-busy="true">
        <span className="vv-sk-bar vv-sk-line-md" />
        <span className="vv-sk-bar vv-sk-line-sm" />
        <span className="sr-only">Loading</span>
      </div>
    )
  }
  if (variant === 'rows') {
    return (
      <div className="vv-skeleton-rows" role="status" aria-live="polite" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="vv-skeleton-row" aria-hidden="true">
            <span className="vv-sk-bar vv-sk-thumb" />
            <div className="vv-skeleton-row-lines">
              <span className="vv-sk-bar vv-sk-line-md" />
              <span className="vv-sk-bar vv-sk-line-sm" />
            </div>
            <span className="vv-sk-bar vv-sk-pill" />
          </div>
        ))}
        <span className="sr-only">Loading</span>
      </div>
    )
  }
  if (variant === 'detail') {
    return (
      <div className="vv-skeleton-detail" role="status" aria-live="polite" aria-busy="true">
        <div className="vv-skeleton-box" aria-hidden="true">
          <span className="vv-sk-bar vv-sk-title" />
          <span className="vv-sk-bar vv-sk-line-lg" />
          <span className="vv-sk-bar vv-sk-line-md" />
        </div>
        <div className="vv-skeleton-box" aria-hidden="true">
          <span className="vv-sk-bar vv-sk-line-md" />
          <span className="vv-sk-bar vv-sk-line-lg" />
          <span className="vv-sk-bar vv-sk-line-sm" />
        </div>
        <span className="sr-only">Loading</span>
      </div>
    )
  }
  return (
    <div className="vv-skeleton-grid" role="status" aria-live="polite" aria-busy="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="vv-skeleton-card" aria-hidden="true">
          <span className="vv-sk-bar vv-sk-cover" />
          <div className="vv-skeleton-card-body">
            <span className="vv-sk-bar vv-sk-line-md" />
            <span className="vv-sk-bar vv-sk-line-sm" />
            <span className="vv-sk-bar vv-sk-pill" />
          </div>
        </div>
      ))}
      <span className="sr-only">Loading</span>
    </div>
  )
}
export const ErrorBox = ({ message, onRetry }) => <Banner tone="red" title="Could not load" action={onRetry && <Button size="sm" variant="secondary" onClick={onRetry}>Try again</Button>}>{message}</Banner>

/* ================= SEARCH (F-DSC-02, F-DSC-03, F-DSC-04) ================= */
/* ---------- universal search (F-DSC-02, D-025) ---------- */
const PRIVATE_TYPES = ['rfq', 'booking', 'contract', 'purchase_order']
const PRIVATE_LABEL = { rfq: 'My RFQs', booking: 'My bookings', contract: 'My contracts', purchase_order: 'My purchase orders' }
const ROLE_LABEL = { customer: 'You are the customer', vendor: 'You are the vendor', buyer: 'You are the buyer', supplier: 'You are the supplier' }
const PRIVATE_MATCH = { listing: 'Matches the listing', vendor: 'Matches the vendor name', category: 'Matches the category', requirements: 'Matches the request details', scope: 'Matches the scope', item: 'Matches an item' }
/** The screen a private result opens, by record type and the caller's side. Contracts and purchase orders have no real-API screen yet. */
const privateTarget = (type, hit) => (type === 'rfq' ? [hit.role === 'vendor' ? 'v_rfq' : 'c_rfq', { id: hit.id }] : type === 'booking' ? [hit.role === 'vendor' ? 'v_booking' : 'c_booking', { id: hit.id }] : null)

/** One search over vendors, categories and (signed in) the caller's own RFQs, bookings, contracts and purchase orders. Products and services are the listing results below. */
function UniversalPanel({ q, country, cityId, signedIn, onCategory, suppressLoading = false }) {
  const nav = useNav()
  const text = q.trim()
  const [state, setState] = useState({ loading: false, error: '', data: null })
  useEffect(() => {
    if (text.length < 2) { setState({ loading: false, error: '', data: null }); return undefined }
    let live = true
    const t = setTimeout(async () => {
      setState((s) => ({ ...s, loading: true, error: '' }))
      const r = await authService.universalSearch({ q: text, countryCode: country, cityId, types: ['vendor', 'category', ...(signedIn ? PRIVATE_TYPES : [])] })
      if (live) setState(r.ok ? { loading: false, error: '', data: r } : { loading: false, error: r.message || 'Search failed.', data: null })
    }, 350)
    return () => { live = false; clearTimeout(t) }
  }, [text, country, cityId, signedIn])

  if (text.length < 2) return null
  if (state.error) return signedIn ? <ErrorBox message={state.error} /> : null // signed-out visitors just see the listings below
  const sections = state.data?.sections || {}
  const vendors = sections.vendor?.items || []
  const categories = sections.category?.items || []
  const priv = PRIVATE_TYPES.filter((t) => sections[t]?.items?.length)
  const hasMatches = Boolean(vendors.length || categories.length || priv.length)
  const showCompactLoader = state.loading && !state.data && !suppressLoading
  if (!showCompactLoader && !hasMatches) return null
  return (
    <div className="space-y-3">
      {showCompactLoader && <Loading compact />}
      {vendors.length > 0 && <Section title="Vendors">{vendors.map((v) => (
        <Card key={v.id} onClick={() => nav.go('c_vendor', { id: v.id })}><p className="truncate text-[15px] font-bold text-ink-900">{v.name}</p><p className="text-xs text-ink-500">{v.roles.join(' · ') || 'Verified vendor'}</p></Card>
      ))}</Section>}
      {categories.length > 0 && <Section title="Categories"><div className="flex flex-wrap gap-2">{categories.map((c) => (
        <button key={c.id} onClick={() => onCategory(c)} className="rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-ink-800 ring-1 ring-ink-200">{c.name}</button>
      ))}</div></Section>}
      {priv.map((type) => (
        <Section key={type} title={PRIVATE_LABEL[type]}>{sections[type].items.map((h) => {
          const target = privateTarget(type, h)
          return (
            <Card key={h.id} onClick={target ? () => nav.go(target[0], target[1]) : undefined}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0"><p className="truncate text-[15px] font-bold text-ink-900">{h.title || h.categoryName || 'Untitled'}</p><p className="truncate text-xs text-ink-500">{ROLE_LABEL[h.role]}{h.categoryName && h.title ? ` · ${h.categoryName}` : ''}</p></div>
                <Badge tone="gray">{String(h.state).replace(/_/g, ' ')}</Badge>
              </div>
              <p className="mt-1 text-xs text-ink-500">{h.matchedOn.map((m) => PRIVATE_MATCH[m] || m).join(' · ')}</p>
            </Card>
          )
        })}</Section>
      ))}
      {hasMatches && <p className="text-[11px] text-ink-400">Your RFQs, bookings, contracts and orders are shown only to you{signedIn ? '' : '. Sign in to include them'}.</p>}
    </div>
  )
}

const RESULT_IMAGES = {
  Plumbing: '/category-images/plumbing.jpg',
  'Electrical and AC repair': '/category-images/electrical-ac-repair.jpg',
  'Home cleaning': '/category-images/home-cleaning.jpg',
  Carpentry: '/category-images/carpentry.jpg',
  'Paints and finishing': '/category-images/paints-finishing.jpg',
  'Hardware and building materials': '/category-images/hardware-building-materials.jpg',
  'Event catering': '/category-images/event-catering.jpg',
}

function VendorActions({ vendorId, listingId, compact = false }) {
  const nav = useNav()
  const { me } = useApp()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  const message = async () => {
    if (!me?.loggedIn) return openAuthDialog('signin')
    if (busy) return
    setBusy(true)
    setFailure('')
    try {
      const result = await authService.startConversation(vendorId, listingId)
      if (!result.ok) return setFailure(result.message || 'Could not open a conversation.')
      nav.go('chat', { id: result.conversation.id })
    } catch {
      setFailure('Could not open a conversation. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  if (compact) return <div className="vv-vendor-directory-foot">
    <div className="vv-vendor-directory-actions">
      <button type="button" onClick={() => nav.go('c_vendor', { id: vendorId, listingId })} className="vv-vendor-btn-secondary">View profile</button>
      <button type="button" disabled={busy} onClick={message} className="vv-vendor-btn-primary"><MessageCircle size={14} aria-hidden="true" />{busy ? 'Opening…' : 'Message'}</button>
    </div>
    {failure && <p role="alert" className="mt-1.5 text-xs text-red-700">{failure}</p>}
  </div>

  return <div className="vv-result-card-actions">
    <div className="vv-vendor-directory-actions">
      <button type="button" onClick={() => nav.go('c_vendor', { id: vendorId, listingId })} className="vv-vendor-btn-secondary">View profile</button>
      <button type="button" disabled={busy} onClick={message} className="vv-vendor-btn-primary"><MessageCircle size={15} aria-hidden="true" />{busy ? 'Opening…' : 'Message'}</button>
    </div>
    {failure && <p role="alert" className="mt-2 text-sm text-red-700">{failure}</p>}
  </div>
}

function ResultCard({ listing: l, sample = false, onClick }) {
  const location = l.city || l.vendor?.city || l.vendor?.location
  const kind = l.listingType === 'product' ? 'Product' : 'Service'
  const matched = sample ? (l.isNew ? 'New vendor' : 'Verified marketplace listing') : matchLabels(l.matchedOn).join(' · ')
  const image = RESULT_IMAGES[l.categoryName] || (l.listingType === 'product' ? '/category-images/hardware-building-materials.jpg' : '/hero-home-services.svg')

  return (
    <Card className="vv-result-card group overflow-hidden p-0">
      <div className="vv-result-card-layout">
        <button type="button" disabled={!onClick} onClick={onClick} aria-label={`Open ${l.title}`} className="vv-result-card-image relative overflow-hidden rounded-2xl bg-ink-100 text-left">
          <img src={image} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition duration-300 group-hover:scale-105" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink-900/35 to-transparent" />
          <span className="absolute bottom-3 left-3 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#4f3812] backdrop-blur-sm">{kind}</span>
        </button>
        <div className="vv-result-card-body">
          <div className="min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <button type="button" disabled={!onClick} onClick={onClick} className="vv-result-card-title min-w-0 text-left">{l.title}</button>
              <div className="flex shrink-0 gap-1.5">{l.instantBooking && <Badge tone="teal"><Zap size={11} /> Instant</Badge>}{sample && <Badge tone="gray">Sample</Badge>}</div>
            </div>
            <p className="vv-result-card-vendor">{l.vendor.name}</p>
            <div className="vv-result-card-meta">
              <span className="vv-result-card-cat">{l.categoryName}</span>
              {location && <span className="vv-result-card-place"><MapPin size={12} />{location}</span>}
            </div>
          </div>
          <div className="vv-result-card-price-box">
            <div>
              <p className="vv-result-card-price-label">Starting range</p>
              <p className="vv-result-card-price-val">{priceLabel(l.price)}</p>
            </div>
          </div>
          {matched && <p className="vv-result-card-match">{matched}</p>}
          {!sample && <VendorActions vendorId={l.vendor.id} listingId={l.id} />}
        </div>
      </div>
    </Card>
  )
}

function vendorsFromListings(listings) {
  const vendors = new Map()
  for (const listing of listings) {
    const vendor = listing.vendor
    if (vendor?.name && !vendors.has(vendor.id || vendor.name)) vendors.set(vendor.id || vendor.name, { ...vendor, listing })
  }
  return [...vendors.values()]
}

function VendorCard({ vendor, sample }) {
  const nav = useNav()
  const { me, setThreads } = useApp()
  const listing = vendor.listing
  const city = listing?.city || vendor.city
  const rating = Number(vendor.ratingAvg ?? vendor.rating)
  const reviews = vendor.reviewCount ?? vendor.ratingCount ?? vendor.reviews
  const hasRating = Number.isFinite(rating) && rating > 0
  const subtitle = listing?.categoryName || vendor.specialty || vendor.group || 'Verified vendor'
  const isSampleCard = Boolean(vendor.sample ?? sample)
  const roleBadges = vendor.roles?.length
    ? vendor.roles.map((r) => r.replaceAll('_', ' '))
    : (vendor.vendorType ? [vendor.vendorType] : ['Verified vendor'])

  return <Card className="vv-vendor-directory-card">
    <div className="vv-vendor-directory-head">
      <div className="vv-vendor-directory-avatar" aria-hidden="true">{vendor.name.charAt(0).toUpperCase()}</div>
      <div className="vv-vendor-directory-title-wrap">
        <div className="vv-vendor-directory-title-row">
          <h3 className="vv-vendor-directory-name">{vendor.name}</h3>
          {isSampleCard ? <Badge tone="gray">Directory</Badge> : <Badge tone="green"><ShieldCheck size={11} />Verified</Badge>}
        </div>
        <p className="vv-vendor-directory-sub">{subtitle}</p>
      </div>
    </div>

    <div className="vv-vendor-directory-meta">
      <span className="vv-vendor-directory-rating">
        <Star size={13} aria-hidden="true" className={hasRating ? 'fill-amber-400 text-amber-400' : 'text-ink-300'} />
        {hasRating ? <>{rating.toFixed(1)}{reviews ? <span className="font-normal text-ink-500"> ({reviews})</span> : null}</> : <span className="font-normal text-ink-500">No ratings yet</span>}
      </span>
      {city && <span className="vv-vendor-directory-place"><MapPin size={12} aria-hidden="true" />{city}</span>}
    </div>

    <div className="vv-vendor-directory-tags">
      {roleBadges.slice(0, 3).map((role) => (
        <span key={role} className="vv-vendor-directory-tag">{role}</span>
      ))}
    </div>

    {!isSampleCard ? (
      <VendorActions vendorId={vendor.id} listingId={listing?.id} compact />
    ) : (
      <div className="vv-vendor-directory-foot">
        <div className="vv-vendor-directory-actions">
          <button type="button" onClick={() => nav.go('c_vendor', { id: vendor.id })} className="vv-vendor-btn-secondary">View profile</button>
          <button
            type="button"
            onClick={() => openVendorDm({
              me,
              nav,
              setThreads,
              vendorId: vendor.id,
              vendorName: vendor.name,
              cat: vendor.cat,
              city,
              isDirectory: true,
            })}
            className="vv-vendor-btn-secondary"
          >
            <MessageCircle size={14} aria-hidden="true" />
            Message
          </button>
          <button type="button" onClick={() => (me?.loggedIn ? nav.go('c_rfq_new', { cat: vendor.cat }) : openAuthDialog('signin'))} className="vv-vendor-btn-primary">Request quote</button>
        </div>
      </div>
    )}
  </Card>
}

/** `supplierOnly` (vendor Supplier shop): only vendors holding the chosen role (F-DSC-04), and never the seed-data samples. */
const EXPLORE_MODES = [
  { id: 'vendors', label: 'Vendors' },
  { id: 'all', label: 'All' },
  { id: 'products', label: 'Products' },
  { id: 'services', label: 'Services' },
]

export function RemoteExplore({ params = {}, supplierOnly = false }) {
  const nav = useNav()
  const app = useApp()
  const locale = app.locale ?? app.loc ?? {} // web keeps the place in `locale`, mobile in `loc`
  const [q, setQ] = useState(params.q || '')
  const [group, setGroup] = useState(params.group || '') // top-level category picked in the marketplace header
  const [categoryId, setCategoryId] = useState('all')
  const [categoryName, setCategoryName] = useState('')
  const [selectedSub, setSelectedSub] = useState('')
  const [mode, setMode] = useState(() => (['vendors', 'all', 'products', 'services'].includes(params.mode) ? params.mode : 'vendors'))
  const [state, setState] = useState({ loading: true, error: '', items: [], nextCursor: null, marketLive: true })
  const [visibleVendorLimit, setVisibleVendorLimit] = useState(24)
  const country = locale.country || 'IN'
  const type = mode === 'vendors' ? 'vendor' : mode === 'products' ? 'product' : mode === 'services' ? 'service' : 'all'

  const popularSubcategories = useMemo(() => {
    const activeGroup = group || categoryName
    if (!activeGroup) return []
    const fromSeed = getPopularSubcategories(activeGroup)
    if (fromSeed.length > 0) return fromSeed
    const ind = INDUSTRIES.find((i) => i.name.toLowerCase() === activeGroup.toLowerCase())
    if (ind?.subs?.length) return ind.subs
    return SAMPLE_GROUPS[activeGroup] || []
  }, [group, categoryName])

  // Picking another header category while this screen is open starts a fresh browse of it.
  useEffect(() => {
    const nextGroup = params.group || ''
    const nextQ = params.q || ''
    const subs = nextGroup
      ? (getPopularSubcategories(nextGroup).length ? getPopularSubcategories(nextGroup) : (INDUSTRIES.find((i) => i.name.toLowerCase() === nextGroup.toLowerCase())?.subs || SAMPLE_GROUPS[nextGroup] || []))
      : []
    const matchedSub = nextQ
      ? subs.find((s) => s.toLowerCase() === nextQ.toLowerCase() || s.toLowerCase().replace(/&/g, '').replace(/\s+/g, ' ').trim() === nextQ.toLowerCase().replace(/&/g, '').replace(/\s+/g, ' ').trim()) || ''
      : ''
    setGroup(nextGroup)
    setQ(matchedSub ? '' : nextQ)
    setCategoryId('all')
    setCategoryName('')
    setSelectedSub(matchedSub)
    setMode(['vendors', 'all', 'products', 'services'].includes(params.mode) ? params.mode : 'vendors')
    setVisibleVendorLimit(24)
  }, [params.group, params.q, params.mode])

  // Resolve the saved city name to a geography id once.
  const cities = useLoad(() => authService.listCities(country), [country])
  const cityId = useMemo(() => cities.data?.cities?.find((c) => c.name === locale.city)?.id, [cities.data, locale.city])

  const filters = useMemo(() => ({
    countryCode: country, cityId, q: q.trim() || undefined, categoryId: categoryId === 'all' ? undefined : categoryId,
    vendorRole: supplierOnly ? 'SUPPLIER' : undefined,
  }), [country, cityId, q, categoryId, supplierOnly])

  const search = useCallback(async (cursor) => {
    setState((s) => ({ ...s, loading: true, error: '', ...(cursor ? {} : { items: [] }) }))
    const r = await authService.searchListings({ ...filters, cursor })
    if (!r.ok) return setState((s) => ({ ...s, loading: false, error: r.message || 'Search failed. Check your connection and try again.' }))
    setState((s) => ({ loading: false, error: '', items: cursor ? [...s.items, ...r.items] : r.items, nextCursor: r.nextCursor, marketLive: r.marketLive }))
  }, [filters])

  // Debounce typing; wait for the city lookup so the first search is already local.
  useEffect(() => {
    if (cities.loading) return undefined
    const t = setTimeout(() => search(), 300)
    return () => clearTimeout(t)
  }, [search, cities.loading])

  // Sample data fills the screen until real listings exist (see data/exploreSamples.js).
  const groupSubs = group && group !== 'New vendors' ? SAMPLE_GROUPS[group] || [] : null
  // The API has flat categories; the header groups them by name, so apply the group here.
  const visibleItems = useMemo(() => (groupSubs ? state.items.filter((l) => groupSubs.includes(l.categoryName)) : state.items), [state.items, groupSubs])
  const useSamples = !supplierOnly && !state.loading && visibleItems.length === 0 && (Boolean(state.error) || state.marketLive)
  const sampleItems = useMemo(() => {
    const text = q.trim().toLowerCase()
    return SAMPLE_LISTINGS.filter((l) => {
      if (group === 'New vendors' ? !l.isNew : group && l.group !== group) return false
      if (categoryId !== 'all' && l.categoryName !== categoryId) return false
      return !text || [l.title, l.vendor.name, l.categoryName, l.group, l.city].some((v) => v.toLowerCase().includes(text))
    })
  }, [q, group, categoryId])
  const subMatchesText = (text) => {
    if (!selectedSub) return true
    return vendorMatchesSubcategory({ name: text }, selectedSub)
  }
  const resultListings = useMemo(() => {
    const base = useSamples ? sampleItems : visibleItems
    const byType = type === 'product' || type === 'service' ? base.filter((l) => l.listingType === type) : base
    if (!selectedSub) return byType
    return byType.filter((l) => subMatchesText(`${l.categoryName || ''} ${l.title || ''} ${l.group || ''}`))
  }, [useSamples, sampleItems, visibleItems, selectedSub, type])
  const listingVendors = useMemo(() => {
    const base = vendorsFromListings(resultListings).map((v) => ({ ...v, sample: useSamples }))
    if (!selectedSub) return base
    return base.filter((v) => vendorMatchesSubcategory(v, selectedSub))
  }, [resultListings, useSamples, selectedSub])
  const sampleDirectoryVendors = useMemo(() => {
    const mapped = group ? FIELD_CATEGORY_MAP[group] : null
    const indMatch = !mapped && group ? INDUSTRIES.find((i) => i.name.toLowerCase() === group.toLowerCase()) : null
    const tokens = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return VENDORS0.filter((v) => {
      if (v.status !== 'approved') return false
      if (mapped?.group === 'Manufacturing and supply') {
        if (v.group !== 'Manufacturing and supply') return false
      } else if (mapped?.group === 'Wholesale and industrial') {
        if (v.cat !== 'elec' || v.group === 'Manufacturing and supply') return false
      } else if (mapped?.cat) {
        if (v.cat !== mapped.cat || v.group === 'Manufacturing and supply') return false
      } else if (indMatch?.cat) {
        if (v.cat !== indMatch.cat) return false
      } else if (group && group !== 'New vendors') {
        if ((v.group || '').toLowerCase() !== group.toLowerCase()) return false
      }
      if (selectedSub && !vendorMatchesSubcategory(v, selectedSub)) return false
      if (!q.trim()) return true
      const hay = `${v.name} ${v.group || ''} ${v.specialty || ''} ${v.city || ''} ${v.country || ''} ${(v.subs || []).join(' ')}`
      return matchesSearchText(hay, q)
    }).map((v) => ({ ...v, sample: true }))
  }, [group, q, selectedSub])
  const vendorItems = useMemo(() => {
    if (type !== 'vendor' || supplierOnly || state.loading || !state.marketLive) return listingVendors
    const seen = new Set(listingVendors.map((v) => v.name.toLowerCase()))
    const merged = [...listingVendors, ...sampleDirectoryVendors.filter((v) => !seen.has(v.name.toLowerCase()))]
    return merged.sort((a, b) => {
      const aLive = a.sample ? 0 : 1
      const bLive = b.sample ? 0 : 1
      if (aLive !== bLive) return bLive - aLive
      const ratingDiff = (Number(b.ratingAvg ?? b.rating) || 0) - (Number(a.ratingAvg ?? a.rating) || 0)
      if (ratingDiff !== 0) return ratingDiff
      return (Number(b.reviewCount ?? b.reviews) || 0) - (Number(a.reviewCount ?? a.reviews) || 0)
    })
  }, [type, supplierOnly, state.loading, state.marketLive, listingVendors, sampleDirectoryVendors])
  const shownVendors = useMemo(() => vendorItems.slice(0, visibleVendorLimit), [vendorItems, visibleVendorLimit])
  const showListings = type !== 'vendor'
  const showVendors = type === 'vendor'
  const resultCount = showVendors ? vendorItems.length : resultListings.length
  const modeTitle = type === 'vendor'
    ? (group ? `${group} vendors` : 'Vendors')
    : type === 'product'
      ? 'Products'
      : type === 'service'
        ? 'Services'
        : 'Products & services'
  const hasActiveFilter = Boolean(q.trim() || group || categoryName || selectedSub)
  const clearAllFilters = () => {
    setQ('')
    setGroup('')
    setCategoryId('all')
    setCategoryName('')
    setSelectedSub('')
    setVisibleVendorLimit(24)
    nav.go('c_explore', { mode })
  }
  const hierarchy = [
    group && { label: group, onClick: selectedSub ? () => { setSelectedSub(''); setVisibleVendorLimit(24) } : undefined },
    categoryName && { label: categoryName, onClick: selectedSub ? () => { setSelectedSub(''); setVisibleVendorLimit(24) } : undefined },
    selectedSub && { label: selectedSub },
  ].filter(Boolean)

  const isInitialLoading = !state.error && state.loading && state.items.length === 0

  return (
    <Screen title="Explore" back={false} pad={false} headerless scrollClass="vv-remote-explore-scroll">
      <div className={cx('vv-remote-explore mx-auto space-y-5 pb-6 pt-3 md:pb-8 md:pt-4', supplierOnly && 'vv-supplier-shop-content')}>
      <div className="vv-remote-explore-grid grid items-start gap-5">
      <div className="vv-explore-listings space-y-3.5">
        {(hierarchy.length > 0 || popularSubcategories.length > 0) && (
          <div className="vv-discovery-taxonomy-bar">
            {hierarchy.length > 0 && (
              <nav className="vv-discovery-hierarchy" aria-label="Product and service category path">
                <ol>
                  {hierarchy.map((item, index) => {
                    const current = index === hierarchy.length - 1
                    return (
                      <li key={item.label}>
                        {index > 0 && <ChevronRight size={15} aria-hidden="true" />}
                        {item.onClick && !current ? (
                          <button type="button" onClick={item.onClick}>{item.label}</button>
                        ) : (
                          <span aria-current={current ? 'page' : undefined}>{item.label}</span>
                        )}
                      </li>
                    )
                  })}
                </ol>
              </nav>
            )}
            {popularSubcategories.length > 0 && (
              <div className="vv-discovery-subchips" role="group" aria-label={`Popular subcategories in ${group || categoryName}`}>
                <span className="vv-discovery-subchips-label">Popular:</span>
                {popularSubcategories.map((sub) => {
                  const active = selectedSub === sub
                  return (
                    <button
                      key={sub}
                      type="button"
                      aria-pressed={active}
                      className={cx('vv-discovery-subchip', active && 'is-active')}
                      onClick={() => {
                        setSelectedSub((prev) => (prev === sub ? '' : sub))
                        setVisibleVendorLimit(24)
                      }}
                    >
                      {sub}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}
        <UniversalPanel q={q} country={country} cityId={cityId} signedIn={Boolean(app.me?.loggedIn)} suppressLoading={isInitialLoading} onCategory={(category) => { setCategoryId(category.id); setCategoryName(category.name) }} />
        <div className="vv-explore-results-head">
          <div className="vv-explore-results-title">
            <p className="vv-explore-results-kicker">
              {locale.city ? `${locale.city}${locale.pincode ? ` ${locale.pincode}` : ''}` : 'Marketplace directory'}
              {q.trim() ? ` · Matching “${q.trim()}”` : ''}
            </p>
            <div className="vv-explore-results-title-row">
              <h1>{supplierOnly ? 'Supplier shop' : modeTitle}</h1>
              {resultCount > 0 && <span className="vv-explore-results-count">{resultCount}</span>}
              {hasActiveFilter && (
                <button type="button" className="vv-explore-clear-btn" onClick={clearAllFilters}>
                  Clear filters
                </button>
              )}
            </div>
          </div>
          {!supplierOnly && (
            <div className="vv-explore-mode-tabs" role="tablist" aria-label="Search view">
              {EXPLORE_MODES.map((item) => {
                const active = mode === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={cx('vv-explore-mode-tab', active && 'is-active')}
                    onClick={() => {
                      setMode(item.id)
                      setVisibleVendorLimit(24)
                    }}
                  >
                    {item.label}
                  </button>
                )
              })}
            </div>
          )}
        </div>
        {!useSamples && state.error && <ErrorBox message={state.error} onRetry={() => search()} />}
        {!state.error && !state.loading && !state.marketLive && (
          <Banner tone="amber" title="Not live in this area yet">VendorVerse is not open for search in {locale.city || 'this area'} yet, so nothing is shown. Nothing here is hidden from you.</Banner>
        )}
        {isInitialLoading && <Loading />}
        {resultCount > 0 && <div className={cx('vv-result-list vv-result-grid', showVendors && !showListings && 'vv-vendor-result-grid')}>
          {showVendors && shownVendors.map((vendor) => <VendorCard key={vendor.id || vendor.name} vendor={vendor} sample={vendor.sample ?? useSamples} />)}
          {showListings && resultListings.map((l) => <ResultCard key={l.id} listing={l} sample={useSamples} onClick={useSamples ? undefined : () => nav.go('c_listing', { id: l.id })} />)}
        </div>}
        {showVendors && vendorItems.length > shownVendors.length && (
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <Button variant="secondary" onClick={() => setVisibleVendorLimit((n) => n + 24)}>
              Show more vendors ({shownVendors.length} of {vendorItems.length})
            </Button>
          </div>
        )}
        {useSamples && resultCount === 0 && (
          <EmptyState icon={Search} title="No matches" body="Try different words or remove a filter." action={<Button size="sm" onClick={() => nav.go('c_rfq_new')}>Request a quote</Button>} />
        )}
        {!useSamples && !state.loading && !state.error && state.marketLive && resultCount === 0 && (
          <EmptyState icon={Search} title="No matches" body="Try different words or remove a filter. Results never include vendors that do not serve your area." action={<Button size="sm" onClick={() => nav.go('c_rfq_new')}>Request a quote</Button>} />
        )}
        {state.nextCursor && !state.loading && <Button full variant="secondary" onClick={() => search(state.nextCursor)}>Show more</Button>}
        {state.nextCursor && state.loading && <Loading />}
      </div>
      </div>
      </div>
    </Screen>
  )
}

/* ================= LISTING DETAIL (F-DSC-05, F-DSC-06, F-DSC-07) ================= */
const formatRoleLabel = (role) => String(role || '')
  .toLowerCase()
  .replace(/_/g, ' ')
  .replace(/^\w/, (char) => char.toUpperCase())

export function RemoteListingDetail({ params = {} }) {
  const nav = useNav()
  const { me, toast } = useApp()
  const { loading, error, data, reload } = useLoad(() => authService.getPublicListing(params.id), [params.id])
  const [favorite, setFavorite] = useState(false)
  const vendorId = data?.listing?.vendor?.id

  useEffect(() => {
    if (!vendorId || !me?.loggedIn) return
    authService.listFavorites().then((r) => r.ok && setFavorite(r.favorites.some((f) => f.vendorId === vendorId)))
  }, [vendorId, me?.loggedIn])

  const toggleFavorite = async () => {
    if (!me?.loggedIn) return openAuthDialog('signin')
    const r = favorite ? await authService.removeFavorite(vendorId) : await authService.addFavorite(vendorId)
    if (r.ok) {
      setFavorite(!favorite)
      toast(!favorite ? 'Saved vendor' : 'Removed from saved vendors')
    } else {
      toast(r.message || 'Could not update your saved vendors.', 'warn')
    }
  }

  const shareListing = () => {
    try { navigator.clipboard?.writeText(window.location.href) } catch { /* ignore clipboard restriction */ }
    toast('Link copied')
  }

  if (loading) {
    return (
      <div className="vv-listing-page h-full overflow-y-auto">
        <div className="vv-listing-shell">
          <div className="vv-listing-topbar">
            <button type="button" className="vv-listing-back" onClick={() => nav.back()}>
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Back</span>
            </button>
          </div>
          <div className="vv-listing-state-card"><Loading variant="detail" /></div>
        </div>
      </div>
    )
  }
  if (error) {
    return (
      <div className="vv-listing-page h-full overflow-y-auto">
        <div className="vv-listing-shell">
          <div className="vv-listing-topbar">
            <button type="button" className="vv-listing-back" onClick={() => nav.back()}>
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Back</span>
            </button>
          </div>
          <div className="vv-listing-state-card">
            {data === null && /no longer|not found|exist/i.test(error)
              ? <EmptyState icon={Search} title="Listing not available" body="It may have been paused or removed." />
              : <ErrorBox message={error} onRetry={reload} />}
          </div>
        </div>
      </div>
    )
  }

  const l = data.listing
  const attrs = Object.entries(l.attributes || {})
  const kind = l.listingType === 'product' ? 'Product' : 'Service'
  const image = RESULT_IMAGES[l.categoryName] || (l.listingType === 'product' ? '/category-images/hardware-building-materials.jpg' : '/hero-home-services.svg')
  const formattedPrice = priceLabel(l.price)
  const vendorInitials = (l.vendor.name || 'V').split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
  const formattedRoles = l.vendor.roles.length ? l.vendor.roles.map(formatRoleLabel).join(', ') : 'Not provided'
  const book = (mode) => (me?.loggedIn ? nav.go('c_book_new', { id: l.id, mode }) : openAuthDialog('signin'))

  return (
    <div className="vv-listing-page h-full overflow-y-auto">
      <div className="vv-listing-shell">
        <div className="vv-listing-topbar">
          <div className="vv-listing-crumbs">
            <button type="button" className="vv-listing-back" onClick={() => nav.back()}>
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Back</span>
            </button>
            {l.categoryName && (
              <button type="button" className="vv-listing-crumb-pill" onClick={() => nav.go('c_explore', { q: l.categoryName })}>
                {l.categoryName}
              </button>
            )}
          </div>
          <div className="vv-listing-top-actions">
            <button type="button" aria-label={favorite ? 'Remove from saved vendors' : 'Save vendor'} aria-pressed={favorite} className={cx('vv-listing-icon-pill', favorite && 'is-saved')} onClick={toggleFavorite}>
              <Heart size={16} className={favorite ? 'fill-current' : ''} aria-hidden="true" />
              <span>{favorite ? 'Saved' : 'Save'}</span>
            </button>
            <button type="button" aria-label="Share listing" className="vv-listing-icon-pill" onClick={shareListing}>
              <Share2 size={15} aria-hidden="true" />
              <span className="hidden sm:inline">Share</span>
            </button>
          </div>
        </div>

        <div className="vv-listing-grid">
          <div className="vv-listing-main">
            <div className="vv-listing-hero-card">
              <div className="vv-listing-media">
                <img src={image} alt={l.title} />
                <div className="vv-listing-media-badges">
                  <span className="vv-listing-pill">{kind}</span>
                  {l.categoryName && <span className="vv-listing-pill is-sand">{l.categoryName}</span>}
                  {l.instantBooking && <span className="vv-listing-pill is-live"><Zap size={12} aria-hidden="true" />Instant booking</span>}
                </div>
              </div>
              <div className="vv-listing-hero-body">
                <h1>{l.title}</h1>
                <p className="vv-listing-subtitle">{l.vendor.name} · {l.categoryName}</p>
                <div className="vv-listing-mobile-price">
                  <span>Listed pricing</span>
                  <strong>{formattedPrice}</strong>
                </div>
                <div className="vv-listing-mobile-vendor-actions">
                  <VendorActions vendorId={l.vendor.id} listingId={l.id} />
                </div>
              </div>
            </div>

            <section className="vv-listing-card">
              <h2>About this {kind.toLowerCase()}</h2>
              {l.description
                ? <p className="vv-listing-desc">{l.description}</p>
                : <p className="vv-listing-muted">The vendor has not added a description.</p>}
            </section>

            <section className="vv-listing-card">
              <h2>{kind} &amp; booking details</h2>
              <div className="vv-listing-facts">
                <div className="vv-listing-fact">
                  <span className="vv-listing-fact-ico" aria-hidden="true"><CalendarClock size={18} /></span>
                  <div>
                    <small>Availability</small>
                    <b>{l.availability.state === 'provided' ? `Provided by the vendor (${l.availability.model})` : 'Not provided by the vendor'}</b>
                  </div>
                </div>
                <div className="vv-listing-fact">
                  <span className="vv-listing-fact-ico" aria-hidden="true">{l.instantBooking ? <Zap size={18} /> : <CheckCircle2 size={18} />}</span>
                  <div>
                    <small>Booking</small>
                    <b>{l.instantBooking ? 'Instant booking available' : 'Vendor confirms each request'}</b>
                  </div>
                </div>
                <div className="vv-listing-fact">
                  <span className="vv-listing-fact-ico" aria-hidden="true"><Briefcase size={18} /></span>
                  <div>
                    <small>Vendor role</small>
                    <b>{formattedRoles}</b>
                  </div>
                </div>
              </div>
            </section>

            {attrs.length > 0 && (
              <section className="vv-listing-card">
                <h2>Specifications &amp; details</h2>
                <div className="vv-listing-attrs">
                  {attrs.map(([k, v]) => (
                    <div key={k} className="vv-listing-attr">
                      <small>{k}</small>
                      <b>{typeof v === 'object' ? JSON.stringify(v) : String(v)}</b>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {l.serviceAreas.length > 0 && (
              <section className="vv-listing-card">
                <h2>Where this vendor works</h2>
                <div className="vv-listing-coverage">
                  <span className="vv-listing-fact-ico" aria-hidden="true"><MapPin size={18} /></span>
                  <div>
                    <b>{l.serviceAreas.length} service {l.serviceAreas.length === 1 ? 'area' : 'areas'} declared</b>
                    <p>Coverage is verified against the locations declared by the vendor.</p>
                  </div>
                </div>
              </section>
            )}
          </div>

          <aside className="vv-listing-aside">
            <div className="vv-listing-booking-card">
              <span className="vv-listing-booking-eyebrow">Listed pricing</span>
              <div className="vv-listing-booking-price">{formattedPrice}</div>
              <p className="vv-listing-booking-note">Confirm final schedule, requirements, and terms directly with the vendor.</p>
              <div className="vv-listing-booking-ctas">
                {l.instantBooking && (
                  <button type="button" className="vv-listing-btn-primary" onClick={() => book('instant')}>
                    <Zap size={16} aria-hidden="true" />
                    <span>Book instantly</span>
                  </button>
                )}
                <button
                  type="button"
                  className={l.instantBooking ? 'vv-listing-btn-secondary' : 'vv-listing-btn-primary'}
                  onClick={() => book('scheduled')}
                >
                  <CalendarClock size={16} aria-hidden="true" />
                  <span>Request booking</span>
                </button>
              </div>
            </div>

            <div className="vv-listing-vendor-card">
              <div className="vv-listing-vendor-head">
                <span className="vv-listing-vendor-avatar" aria-hidden="true">{vendorInitials}</span>
                <div className="min-w-0 flex-1">
                  <small>Offered by</small>
                  <h3>{l.vendor.name}</h3>
                  <p>{l.categoryName}</p>
                </div>
              </div>
              <div className="vv-listing-vendor-actions">
                <VendorActions vendorId={l.vendor.id} listingId={l.id} />
              </div>
            </div>
          </aside>
        </div>
      </div>

      <div className="vv-listing-mobile-bar">
        <div className="vv-listing-mobile-bar-price">
          <small>Price</small>
          <strong>{formattedPrice}</strong>
        </div>
        <div className="vv-listing-mobile-bar-actions">
          <button type="button" className={l.instantBooking ? 'vv-listing-btn-secondary' : 'vv-listing-btn-primary'} onClick={() => book('scheduled')}>
            <CalendarClock size={15} aria-hidden="true" />
            <span>Request booking</span>
          </button>
          {l.instantBooking && (
            <button type="button" className="vv-listing-btn-primary" onClick={() => book('instant')}>
              <Zap size={15} aria-hidden="true" />
              <span>Book now</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/* ================= BOOK (F-BKG-01, F-BKG-02, F-BKG-03, F-BKG-08) ================= */
const toLocalInput = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)

export function RemoteBookNew({ params = {} }) {
  const nav = useNav()
  const { toast } = useApp()
  const listing = useLoad(() => authService.getPublicListing(params.id || params.listingId), [params.id, params.listingId])
  const [mode, setMode] = useState(params.mode === 'instant' ? 'instant' : 'scheduled')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [notes, setNotes] = useState('')
  const [repeat, setRepeat] = useState(params.mode === 'recurring' ? 4 : 1)
  const [windowId, setWindowId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const key = useRef(newKey()) // one key per user action: a double tap or retry makes one booking (F-BKG-08)
  const scrollRef = useRef(null)

  if (listing.loading) return <Screen title="Request a booking"><Loading variant="detail" /></Screen>
  if (listing.error) return <Screen title="Request a booking"><ErrorBox message={listing.error} onRetry={listing.reload} /></Screen>
  const l = listing.data.listing
  const windows = (l.bookableWindows || []).filter((window) => new Date(window.startsAt) > new Date() && window.placesLeft > 0)

  // The Send button lives in a fixed footer, so an error shown only inside the scrolled form can be off-screen
  // and the tap looks like it did nothing. Show it at the top of the form and as a toast.
  const fail = (message) => { setError(message); toast(message, 'warn'); scrollRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }
  const onStart = (value) => {
    setStart(value)
    // Default the end to one hour later so a customer only has to pick a start; they can still change it.
    if (value && (!end || new Date(end) <= new Date(value))) setEnd(toLocalInput(new Date(new Date(value).getTime() + 3600000)))
  }
  const chooseWindow = (id) => {
    setWindowId(id)
  }
  const changeMode = (value) => {
    setMode(value)
    setError('')
    if (value === 'instant') setRepeat(1)
  }

  const submit = async () => {
    setError('')
    const chosenWindow = mode === 'instant' ? windows.find((item) => item.id === windowId) : null
    if (mode === 'instant' && !chosenWindow) return fail('Choose an available time window.')
    if (mode === 'scheduled' && (!start || !end)) return fail('Choose a start and end time.')
    const s = new Date(chosenWindow?.startsAt || start)
    const e = new Date(chosenWindow?.endsAt || end)
    if (!(e > s)) return fail('The end time must be after the start.')
    if (s <= new Date()) return fail('Choose a time in the future.')
    const week = 7 * 86400000
    const body = {
      listingId: l.id,
      mode,
      timeZone: deviceZone(), // the times above are in this device's zone, so say so explicitly
      requestedTerms: notes.trim() ? { notes: notes.trim() } : {},
      ...(repeat > 1
        ? { recurrence: { rule: `FREQ=WEEKLY;COUNT=${repeat}`, occurrences: Array.from({ length: repeat }, (_, i) => ({ slotStart: new Date(s.getTime() + i * week).toISOString(), slotEnd: new Date(e.getTime() + i * week).toISOString() })) } }
        : { slotStart: s.toISOString(), slotEnd: e.toISOString() }),
    }
    setBusy(true)
    const r = await authService.createBooking(body, key.current)
    setBusy(false)
    if (!r.ok) {
      if (r.status === 409) {
        key.current = newKey() // a different attempt may now be valid
        if (mode === 'instant') {
          setWindowId('')
          listing.reload()
        }
      }
      return fail(r.status === 409 ? 'That time is no longer available. Choose another one.' : r.message || 'Could not create the booking.')
    }
    toast(r.bookings[0].state === 'confirmed' ? 'Booking confirmed' : 'Request sent to the vendor')
    nav.replace('c_booking', { id: r.bookings[0].id })
  }

  return (
    <Screen title={mode === 'instant' ? 'Instant booking' : 'Request a booking'} subtitle={l.title} footer={<Button full disabled={busy} onClick={submit}>{busy ? 'Sending…' : mode === 'instant' ? 'Confirm booking' : 'Send request'}</Button>}>
      <div ref={scrollRef}>{error && <Banner tone="red" title="Cannot book">{error}</Banner>}</div>
      {l.instantBooking && <Segmented value={mode} onChange={changeMode} options={[{ id: 'scheduled', label: 'Request' }, { id: 'instant', label: 'Instant' }]} />}
      <Card><KV rows={[['Vendor', l.vendor.name], ['Price', priceLabel(l.price)]]} /></Card>
      {mode === 'instant' ? <Section title="Available time windows">
        {windows.length ? <div className="space-y-2">{windows.map((window) => <button key={window.id} type="button" aria-pressed={windowId === window.id} onClick={() => chooseWindow(window.id)} className={cx('w-full rounded-xl border p-3 text-left text-sm transition', windowId === window.id ? 'border-brand-600 bg-brand-50 text-brand-900' : 'border-ink-200 bg-white text-ink-700 hover:border-brand-400')}>
          <span className="font-semibold">{fmtWhen(window.startsAt, deviceZone())} to {fmtWhen(window.endsAt, deviceZone())}</span>
          <span className="ml-2 text-xs">{window.placesLeft} {window.placesLeft === 1 ? 'place' : 'places'} left</span>
        </button>)}</div> : <Banner tone="amber" title="No instant times available">Try a scheduled request or check again later.</Banner>}
      </Section> : <>
        <Input label="Start" type="datetime-local" min={toLocalInput(new Date())} value={start} onChange={(e) => onStart(e.target.value)} required />
        <Input label="End" type="datetime-local" min={start || toLocalInput(new Date())} value={end} onChange={(e) => setEnd(e.target.value)} required hint={`Times are in your device's time zone (${deviceZone()}).`} />
      </>}
      {mode === 'scheduled' && <Select2 label="Repeat" value={repeat} onChange={setRepeat} />}
      <Input label="Notes for the vendor" textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} hint="Address, access details, anything the vendor needs." />
      {mode === 'instant'
        ? <Banner tone="teal" title="Confirmed straight away">The slot is reserved for you the moment you confirm. If someone else takes it first, you will be told and can choose another time.</Banner>
        : <Banner tone="blue" title="The vendor must accept">Your request is sent only to this vendor. The terms you see now are saved with the booking and stay in force until the vendor accepts any change.</Banner>}
    </Screen>
  )
}

function Select2({ label, value, onChange }) {
  const opts = [{ id: 1, label: 'Once' }, { id: 4, label: 'Weekly x4' }, { id: 8, label: 'Weekly x8' }]
  return <div><p className="mb-2 text-[13px] font-semibold text-ink-700">{label}</p><Chips scroll={false} value={value} onChange={onChange} options={opts} /></div>
}

/* ================= BOOKING DETAIL + ACTIONS (F-BKG-04..07, F-BKG-09) ================= */
export function RemoteBookingDetail({ params = {} }) {
  const nav = useNav()
  const { toast } = useApp()
  const { loading, error, data, reload } = useLoad(() => authService.getBooking(params.id), [params.id])
  const [busy, setBusy] = useState(false)
  const [reason, setReason] = useState('')
  const [panel, setPanel] = useState(null) // 'decline' | 'cancel' | 'modify'
  const [change, setChange] = useState({ start: '', end: '', note: '' })

  if (loading && !data) return <Screen title="Booking"><Loading variant="detail" /></Screen>
  if (error) return <Screen title="Booking"><ErrorBox message={error} onRetry={reload} /></Screen>
  const b = data.booking
  const isVendor = b.viewerRole === 'vendor'
  const proposal = b.openModification

  const act = async (fn, okMessage) => {
    setBusy(true)
    const r = await fn()
    setBusy(false)
    if (!r.ok) return toast(r.message || 'That did not work.', 'warn')
    toast(okMessage)
    setPanel(null)
    setReason('')
    reload()
  }
  const doAction = (name, body, msg) => act(() => authService.bookingAction(b.id, name, body), msg)
  const propose = () => {
    if (change.start && !change.end) return toast('Add an end time too.', 'warn')
    const body = { proposedTerms: change.note.trim() ? { notes: change.note.trim() } : {}, ...(change.start ? { slotStart: new Date(change.start).toISOString(), slotEnd: new Date(change.end).toISOString(), timeZone: deviceZone() } : {}) }
    return act(() => authService.proposeBookingModification(b.id, body), 'Change proposed. The original terms stay until it is accepted.')
  }

  return (
    <Screen title="Booking" subtitle={b.listingTitle} back>
      <div className="flex items-center gap-2"><StateBadge s={b.state} />{b.mode === 'instant' && <Badge tone="teal"><Zap size={11} /> Instant</Badge>}{b.seriesId && <Badge tone="gray">Series #{b.occurrenceNumber}</Badge>}</div>
      <Card>
        <KV rows={[
          [isVendor ? 'Customer' : 'Vendor', (isVendor ? b.customerName : b.vendorName) || 'Not provided'],
          ['When', b.slotStart ? `${fmtWhen(b.slotStart, b.timeZone)} to ${fmtWhen(b.slotEnd, b.timeZone)}` : 'Time not set'],
          ...(b.timeZone ? [['Time zone', b.timeZone]] : []),
          ...(b.requestedTerms?.notes ? [['Notes', b.requestedTerms.notes]] : []),
          ...(b.responseDueAt && b.state === 'requested' ? [['Vendor should reply by', fmtWhen(b.responseDueAt)]] : []),
          ...(b.confirmationDueAt && b.state === 'completed_awaiting' ? [['Confirm or report by', fmtWhen(b.confirmationDueAt)]] : []),
          ...(b.declineReason ? [['Decline reason', b.declineReason]] : []),
          ...(b.cancelledBy ? [['Cancelled by', `${b.cancelledBy}${b.cancellationReason ? `: ${b.cancellationReason}` : ''}`]] : []),
        ]} />
      </Card>

      {b.conflictingBookingIds?.length > 0 && (
        <Banner tone="amber" title="This overlaps another booking of yours">Nothing has been cancelled. You choose which to keep.
          <div className="mt-2 flex flex-wrap gap-2">{b.conflictingBookingIds.map((id) => <Button key={id} size="sm" variant="secondary" onClick={() => nav.go('c_booking', { id })}>Open the other booking</Button>)}</div>
        </Banner>
      )}

      {proposal && (
        <Banner tone="blue" title={proposal.proposedBy === b.viewerRole ? 'You proposed a change' : `The ${proposal.proposedBy} proposed a change`}
          action={<div className="flex gap-2">
            {proposal.proposedBy === b.viewerRole
              ? <Button size="sm" variant="secondary" disabled={busy} onClick={() => act(() => authService.decideBookingModification(b.id, proposal.id, 'withdraw'), 'Proposal withdrawn')}>Withdraw</Button>
              : <>
                <Button size="sm" disabled={busy} onClick={() => act(() => authService.decideBookingModification(b.id, proposal.id, 'accept'), 'Change accepted')}>Accept</Button>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => act(() => authService.decideBookingModification(b.id, proposal.id, 'decline'), 'Change declined')}>Decline</Button>
              </>}
          </div>}>
          {proposal.proposedTerms?.slot ? `New time: ${fmtWhen(proposal.proposedTerms.slot.slotStart, proposal.proposedTerms.slot.timeZone)}. ` : ''}{proposal.proposedTerms?.notes || ''} The original terms stay in force until it is accepted.
        </Banner>
      )}

      <div className="space-y-2">
        {isVendor && b.state === 'requested' && <><Button full disabled={busy} onClick={() => doAction('accept', undefined, 'Booking accepted')}>Accept</Button><Button full variant="secondary" onClick={() => setPanel('decline')}>Decline</Button></>}
        {isVendor && b.state === 'confirmed' && <Button full disabled={busy} onClick={() => doAction('start', undefined, 'Marked in progress')}>Start work</Button>}
        {isVendor && (b.state === 'confirmed' || b.state === 'in_progress') && <Button full variant={b.state === 'confirmed' ? 'secondary' : 'primary'} disabled={busy} onClick={() => doAction('complete', undefined, 'Marked complete. The customer has 7 days to confirm.')}>Mark complete</Button>}
        {!isVendor && b.state === 'completed_awaiting' && <Button full disabled={busy} onClick={() => doAction('confirm', undefined, 'Thanks, booking closed')}>Confirm completion</Button>}
        {(b.state === 'requested' || b.state === 'confirmed') && !proposal && <Button full variant="secondary" onClick={() => setPanel('modify')}>Propose a change</Button>}
        {(b.state === 'requested' || b.state === 'confirmed') && <Button full variant="dangerSoft" onClick={() => setPanel('cancel')}>Cancel booking</Button>}
      </div>

      {panel === 'decline' && <Card><Input label="Reason for declining" textarea value={reason} onChange={(e) => setReason(e.target.value)} required /><Button className="mt-3" full disabled={busy || !reason.trim()} onClick={() => doAction('decline', { reason: reason.trim() }, 'Booking declined')}>Decline booking</Button></Card>}
      {panel === 'cancel' && (
        <Card>
          <p className="mb-2 text-xs text-ink-500">No automatic penalty is applied. The outcome is recorded.</p>
          <Input label="Reason (optional)" textarea value={reason} onChange={(e) => setReason(e.target.value)} />
          <Button className="mt-3" full variant="danger" disabled={busy} onClick={() => doAction('cancel', { reason: reason.trim() || undefined }, 'Booking cancelled')}>{b.seriesId && !isVendor ? 'Cancel this booking only' : 'Cancel booking'}</Button>
          {b.seriesId && !isVendor && <Button className="mt-2" full variant="dangerSoft" disabled={busy} onClick={() => doAction('cancel', { reason: reason.trim() || undefined, cancelSeries: true }, 'This and later bookings cancelled')}>Cancel this and all later bookings in the series</Button>}
        </Card>
      )}
      {panel === 'modify' && (
        <Card>
          <div className="space-y-3">
            <Input label="New start (optional)" type="datetime-local" value={change.start} onChange={(e) => setChange({ ...change, start: e.target.value })} />
            <Input label="New end" type="datetime-local" value={change.end} onChange={(e) => setChange({ ...change, end: e.target.value })} hint={`Times are in your device's time zone (${deviceZone()}).`} />
            <Input label="Note" textarea value={change.note} onChange={(e) => setChange({ ...change, note: e.target.value })} />
            <Button full disabled={busy || (!change.start && !change.note.trim())} onClick={propose}>Send proposal</Button>
          </div>
        </Card>
      )}

      {b.termsSnapshot && <Section title="Terms saved at booking"><Card><KV rows={[['Listing', b.termsSnapshot.terms.listingTitle], ['Price then', priceLabel({ state: b.termsSnapshot.terms.price?.onRequest ? 'on_request' : b.termsSnapshot.terms.price?.minMinor != null || b.termsSnapshot.terms.price?.maxMinor != null ? 'stated' : 'not_provided', ...(b.termsSnapshot.terms.price || {}) })], ['Cancellation policy', b.termsSnapshot.policy?.cancellationPolicyId || 'Not provided']]} /></Card></Section>}
      <Section title="History">
        <Card>{b.events.map((e, i) => <ListRow key={i} title={e.type.replaceAll('_', ' ')} subtitle={`${fmtWhen(e.occurredAt)}${e.toState ? ` · ${(BOOKING_STATUS[e.toState] || [e.toState])[0]}` : ''}`} last={i === b.events.length - 1} />)}</Card>
      </Section>
    </Screen>
  )
}

/* ================= LISTS: customer activity and vendor inbox (F-BKG-09, F-BKG-10) ================= */
const FILTERS = [{ id: 'all', label: 'All' }, { id: 'requested', label: 'Requested' }, { id: 'confirmed', label: 'Confirmed' }, { id: 'in_progress', label: 'In progress' }, { id: 'completed_awaiting', label: 'To confirm' }, { id: 'closed', label: 'Closed' }, { id: 'cancelled', label: 'Cancelled' }]

/** Filter chips plus booking cards for an already-loaded list (shared by BookingList and the customer Activity tabs). */
export function BookingRows({ state, empty, detail }) {
  const nav = useNav()
  const [filter, setFilter] = useState('all')
  const { loading, error, data, reload } = state
  const all = data?.bookings || []
  const rows = all.filter((b) => filter === 'all' || b.state === filter)
  return (
    <>
      <div className="bg-white px-3 py-2.5 sm:px-4 sm:py-3"><Chips scroll={false} value={filter} onChange={setFilter} options={FILTERS} /></div>
      <div className="space-y-3 p-4">
        {loading && !data && <Loading variant="rows" />}
        {error && <ErrorBox message={error} onRetry={reload} />}
        {!loading && !error && rows.length === 0 && <EmptyState icon={CalendarClock} title="No bookings" body={empty} />}
        {rows.map((b) => (
          <Card key={b.id} onClick={() => nav.go(detail, { id: b.id })}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><p className="truncate text-[15px] font-bold text-ink-900">{b.listingTitle}</p><p className="truncate text-xs text-ink-500">{b.viewerRole === 'vendor' ? b.customerName || 'Customer' : b.vendorName}</p></div>
              <StateBadge s={b.state} />
            </div>
            <p className="mt-2 text-xs text-ink-600">{b.slotStart ? fmtWhen(b.slotStart, b.timeZone) : 'Time not set'}{b.seriesId ? ` · Series #${b.occurrenceNumber}` : ''}</p>
          </Card>
        ))}
      </div>
    </>
  )
}

export function BookingList({ title, back, load, empty, detail, children }) {
  const state = useLoad(load, [load])
  return (
    <Screen title={title} back={back} pad={false}>
      {children}
      <BookingRows state={state} empty={empty} detail={detail} />
    </Screen>
  )
}

/** Customer activity hub: bookings from the API. RFQs, orders and contracts join when their APIs exist (F-BKG-10). */
export function RemoteCustomerBookings() {
  const load = useCallback(() => authService.listMyBookings(), [])
  return <BookingList title="Activity" back={false} load={load} detail="c_booking" empty="When you book a service it shows up here." />
}

/** Vendor inbox: only this vendor's bookings, never competing requests (F-BKG-08, F-BKG-09). */
export function RemoteVendorBookings() {
  const mine = useLoad(() => authService.listMyVendors(), [])
  const vendorId = mine.data?.vendors?.[0]?.id
  const load = useCallback(() => (vendorId ? authService.listVendorBookings(vendorId) : Promise.resolve({ ok: true, bookings: [] })), [vendorId])
  if (mine.loading) return <Screen title="Work" back={false}><Loading variant="rows" /></Screen>
  if (mine.error) return <Screen title="Work" back={false}><ErrorBox message={mine.error} onRetry={mine.reload} /></Screen>
  return <BookingList title="Work" back={false} load={load} detail="v_booking" empty={vendorId ? 'Booking requests for your listings appear here.' : 'Register your business to receive bookings.'} />
}


/** Saved & compare with the real favourites API (F-DSC-07): only vendors can be saved today, so that is all the Saved tab lists. */
export function RemoteSaved({ params = {} }) {
  const nav = useNav()
  const { toast } = useApp()
  const [tab, setTab] = useState(params.tab || 'saved')
  const load = useCallback(() => authService.listFavorites(), [])
  const saved = useLoad(load, [load])
  const [removed, setRemoved] = useState([])
  const items = (saved.data?.favorites || []).filter((f) => !removed.includes(f.vendorId))

  const remove = async (vendorId) => {
    setRemoved((ids) => [...ids, vendorId])
    const r = await authService.removeFavorite(vendorId)
    if (!r.ok) {
      setRemoved((ids) => ids.filter((id) => id !== vendorId))
      toast(r.message || 'Could not remove this vendor. Try again.')
    }
  }

  return <Screen title="Saved & compare" subtitle="Keep track of your favorites and compare listings." back={false} scrollClass="vv-saved-scroll">
    <div className="vv-saved-panel">
    <Segmented className="vv-saved-tabs" value={tab} onChange={setTab} options={[{ id: 'saved', label: 'Saved', count: saved.data ? items.length : undefined }, { id: 'compare', label: 'Compare' }]} />
    {tab === 'saved' && <>
      {saved.loading && !saved.data && <Loading />}
      {saved.error && <ErrorBox message={saved.error} onRetry={saved.reload} />}
      {saved.data && (items.length ? <div className="vv-saved-grid">
        {items.map((f) => {
          const covers = Object.values(RESULT_IMAGES)
          const cover = covers[[...f.vendorId].reduce((n, ch) => n + ch.charCodeAt(0), 0) % covers.length]
          return <Card key={f.vendorId} onClick={() => nav.go('c_vendor', { id: f.vendorId })} className="!p-0 min-w-0 overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
            <div className="relative h-28 w-full bg-cover bg-center" style={{ backgroundImage: `linear-gradient(90deg, rgba(8,45,55,.45), rgba(8,45,55,.05)), url(${cover})` }}>
              <button type="button" aria-label={`Remove ${f.name} from saved`} onClick={(e) => { e.stopPropagation(); remove(f.vendorId) }} className="absolute right-2.5 top-2.5 grid size-8 place-items-center rounded-full bg-white/90 text-rose-500 shadow transition hover:bg-white"><Heart size={16} className="fill-current" /></button>
            </div>
            <div className="flex min-w-0 items-center gap-3 p-4">
              <div className="grid size-14 shrink-0 place-items-center rounded-2xl border-4 border-white bg-white shadow"><Avatar name={f.name || 'Vendor'} size={42} /></div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{f.name || 'Vendor'}</p>
                {f.roles?.length > 0 && <p className="mt-0.5 truncate text-xs uppercase tracking-wide text-ink-500">{f.roles.map((r) => r.replaceAll('_', ' ')).join(' · ')}</p>}
                <div className="mt-1.5"><Badge tone="green"><ShieldCheck size={11} />Verified</Badge></div>
              </div>
            </div>
          </Card>
        })}
      </div> : <EmptyState icon={Heart} title="Nothing saved yet" body="Tap the heart on any vendor to keep it here." action={<Button size="sm" onClick={() => nav.go('c_explore')}>Explore</Button>} />)}
    </>}
    {tab === 'compare' && <EmptyState icon={GitCompare} title="Compare is not available for live listings yet" body="Saved vendors can be opened and messaged from the Saved tab. Side-by-side comparison of listings is not connected to the live service yet." />}
    </div>
  </Screen>
}
