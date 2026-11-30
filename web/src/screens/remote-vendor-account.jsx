import { useEffect, useState } from 'react'
import { Globe2, MapPin, Store } from 'lucide-react'
import { Banner, Button, Card, EmptyState, Input, Screen, Section, Select } from '../ui.jsx'
import { authService } from '../services/authService.js'

const message = (result) => result.message || 'The request could not be completed.'
const areaLabel = (area) => {
  if (area.coverageType === 'remote') return 'Remote'
  if (area.coverageType === 'city') return area.cityName || area.cityId
  if (area.coverageType === 'region') return area.regionName || area.regionId
  if (area.coverageType === 'pincode') return `${area.postalCode} · ${area.countryCode}`
  if (area.coverageType === 'country') return area.countryCode
  if (area.coverageType === 'radius') return `${area.radiusKm} km around ${area.latitude}, ${area.longitude}`
  return area.coverageType
}

function useVendor() {
  const [state, setState] = useState({ loading: true, vendors: [], error: '' })
  const [vendorId, setVendorId] = useState('')
  const reload = () => authService.listMyVendors().then((result) => {
    if (result.ok) { setState({ loading: false, vendors: result.vendors || [], error: '' }); setVendorId((id) => id || result.vendors?.[0]?.id || '') }
    else setState({ loading: false, vendors: [], error: message(result) })
  })
  useEffect(() => { reload() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, vendorId, setVendorId, reload, vendor: state.vendors.find((item) => item.id === vendorId) }
}

function VendorPicker({ source }) {
  if (source.loading) return <Card>Loading your vendor profile…</Card>
  if (source.error) return <Banner tone="red">{source.error}<Button size="sm" onClick={source.reload}>Retry</Button></Banner>
  if (!source.vendors.length) return <EmptyState icon={Store} title="No vendor profile" body="Create a vendor profile to use this page." />
  if (source.vendors.length === 1) return null
  return <Select label="Vendor profile" value={source.vendorId} onChange={(event) => source.setVendorId(event.target.value)} options={source.vendors.map((vendor) => ({ value: vendor.id, label: vendor.tradingName || vendor.legalName || vendor.id }))} />
}

export function RemoteVendorServiceAreas() {
  const vendor = useVendor()
  const [version, setVersion] = useState(0)
  const [areas, setAreas] = useState({ loading: false, items: [], error: '' })
  const [form, setForm] = useState({ coverageType: 'remote', cityId: '', regionId: '', countryCode: 'IN', postalCode: '', radiusKm: '', latitude: '', longitude: '' })
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!vendor.vendorId) return
    let active = true
    setAreas({ loading: true, items: [], error: '' })
    authService.listServiceAreas(vendor.vendorId).then((result) => { if (active) setAreas(result.ok ? { loading: false, items: result.serviceAreas || [], error: '' } : { loading: false, items: [], error: message(result) }) })
    return () => { active = false }
  }, [vendor.vendorId, version])
  const add = async () => {
    const body = { coverageType: form.coverageType }
    if (form.coverageType === 'city') body.cityId = form.cityId.trim()
    if (form.coverageType === 'region') body.regionId = form.regionId.trim()
    if (['country', 'pincode'].includes(form.coverageType)) body.countryCode = form.countryCode.trim().toUpperCase()
    if (form.coverageType === 'pincode') body.postalCode = form.postalCode.trim()
    if (form.coverageType === 'radius') { body.radiusKm = Number(form.radiusKm); body.latitude = Number(form.latitude); body.longitude = Number(form.longitude) }
    setBusy(true)
    const result = await authService.addServiceArea(vendor.vendorId, body)
    setBusy(false)
    if (result.ok) setVersion((n) => n + 1); else setAreas((current) => ({ ...current, error: message(result) }))
  }
  const valid = form.coverageType === 'remote' || (form.coverageType === 'city' && form.cityId.trim()) || (form.coverageType === 'region' && form.regionId.trim()) || (form.coverageType === 'country' && /^[A-Za-z]{2}$/.test(form.countryCode)) || (form.coverageType === 'pincode' && /^[A-Za-z]{2}$/.test(form.countryCode) && form.postalCode.trim()) || (form.coverageType === 'radius' && Number(form.radiusKm) > 0 && Number.isFinite(Number(form.latitude)) && Number.isFinite(Number(form.longitude)))
  return <Screen title="Service areas" subtitle="Declare exactly where this vendor serves" back={false} scrollClass="vv-verification-scroll"><VendorPicker source={vendor} />
    {vendor.vendorId && <><Section title="Current coverage">{areas.loading && <Card>Loading service areas…</Card>}{areas.error && <Banner tone="red">{areas.error}</Banner>}{!areas.loading && !areas.error && !areas.items.length && <EmptyState icon={MapPin} title="No service areas" body="Add coverage before publishing a listing." />}{areas.items.map((area) => <Card key={area.id}><div className="flex items-center justify-between gap-3"><div><b>{areaLabel(area)}</b><p className="text-xs text-ink-500">{area.coverageType}</p></div><Button size="sm" variant="secondary" disabled={busy} onClick={async () => { setBusy(true); const result = await authService.removeServiceArea(vendor.vendorId, area.id); setBusy(false); if (result.ok) setVersion((n) => n + 1); else setAreas((current) => ({ ...current, error: message(result) })) }}>Remove</Button></div></Card>)}</Section>
      <Section title="Add coverage"><Card><Select label="Coverage type" value={form.coverageType} onChange={(event) => setForm({ ...form, coverageType: event.target.value })} options={[['remote', 'Remote'], ['city', 'City'], ['region', 'Region'], ['pincode', 'Pincode'], ['country', 'Country'], ['radius', 'Radius']].map(([value, label]) => ({ value, label }))} />{form.coverageType === 'city' && <Input label="City ID" value={form.cityId} onChange={(event) => setForm({ ...form, cityId: event.target.value })} />}{form.coverageType === 'region' && <Input label="Region ID" value={form.regionId} onChange={(event) => setForm({ ...form, regionId: event.target.value })} />}{['country', 'pincode'].includes(form.coverageType) && <Input label="Country code" value={form.countryCode} onChange={(event) => setForm({ ...form, countryCode: event.target.value })} />}{form.coverageType === 'pincode' && <Input label="Postal code" value={form.postalCode} onChange={(event) => setForm({ ...form, postalCode: event.target.value })} />}{form.coverageType === 'radius' && <><Input label="Radius in km" type="number" value={form.radiusKm} onChange={(event) => setForm({ ...form, radiusKm: event.target.value })} /><Input label="Latitude" value={form.latitude} onChange={(event) => setForm({ ...form, latitude: event.target.value })} /><Input label="Longitude" value={form.longitude} onChange={(event) => setForm({ ...form, longitude: event.target.value })} /></>}<Button disabled={busy || !valid} onClick={add}>Add service area</Button></Card></Section></>}
  </Screen>
}

export function RemoteVendorProfile() {
  const vendor = useVendor()
  const [form, setForm] = useState({ legalName: '', tradingName: '', description: '', languages: '', yearEstablished: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { if (vendor.vendor) setForm({ legalName: vendor.vendor.legalName || '', tradingName: vendor.vendor.tradingName || '', description: vendor.vendor.description || '', languages: (vendor.vendor.languages || []).join(', '), yearEstablished: vendor.vendor.yearEstablished || '' }) }, [vendor.vendor])
  const save = async () => {
    const languages = form.languages.split(',').map((item) => item.trim()).filter(Boolean)
    const body = { legalName: form.legalName.trim(), tradingName: form.tradingName.trim(), description: form.description.trim(), languages, ...(form.yearEstablished !== '' ? { yearEstablished: Number(form.yearEstablished) } : {}) }
    setBusy(true); setError('')
    const result = await authService.updateVendor(vendor.vendorId, body)
    setBusy(false)
    if (result.ok) vendor.reload(); else setError(message(result))
  }
  return <Screen title="Business profile" subtitle="Manage your vendor profile" back={false} scrollClass="vv-verification-scroll"><VendorPicker source={vendor} />{vendor.vendor && <Card><Input label="Legal business name" value={form.legalName} onChange={(event) => setForm({ ...form, legalName: event.target.value })} /><Input label="Trading name" value={form.tradingName} onChange={(event) => setForm({ ...form, tradingName: event.target.value })} /><Input label="About your business" textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /><Input label="Languages (comma separated codes)" value={form.languages} onChange={(event) => setForm({ ...form, languages: event.target.value })} placeholder="en, hi" /><Input label="Year established" type="number" value={form.yearEstablished} onChange={(event) => setForm({ ...form, yearEstablished: event.target.value })} /><Button disabled={busy || !form.legalName.trim()} onClick={save}>Save profile</Button>{error && <Banner tone="red">{error}</Banner>}</Card>}</Screen>
}

export function RemoteVendorPublicProfile() {
  const vendor = useVendor()
  const [state, setState] = useState({ loading: false, item: null, error: '' })
  useEffect(() => { if (!vendor.vendorId) return; let active = true; setState({ loading: true, item: null, error: '' }); authService.getPublicVendor(vendor.vendorId).then((result) => { if (active) setState(result.ok ? { loading: false, item: result.vendor, error: '' } : { loading: false, item: null, error: message(result) }) }); return () => { active = false } }, [vendor.vendorId])
  const item = state.item
  return <Screen title="Public business profile" subtitle="What marketplace customers can see" back={false} scrollClass="vv-verification-scroll"><VendorPicker source={vendor} />{state.loading && <Card>Loading public profile…</Card>}{state.error && <Banner tone="amber">{state.error} Your profile becomes public only after at least one vendor role is verified.</Banner>}{item && <><Card><h2 className="text-lg font-bold">{item.name}</h2><p>{item.description || 'No description provided.'}</p><p className="mt-2 text-sm text-ink-500"><Globe2 size={15} className="mr-1 inline" />{item.registrationCountry} · Established {item.yearEstablished || 'not provided'}</p></Card><Section title="Verified roles">{item.roles?.map((role) => <Card key={role.roleCode}><b>{role.label}</b><p className="text-xs text-ink-500">{role.offerType || 'Offer type not provided'}</p></Card>)}</Section></>}</Screen>
}
