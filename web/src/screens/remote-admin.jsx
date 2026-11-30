import { ArrowRight, ClipboardCheck, FileClock, FileText, Info } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Banner, Button, Card, EmptyState, Input, Screen, Section } from '../ui.jsx'
import { useNav } from '../nav.jsx'
import { authService } from '../services/authService.js'

const enc = encodeURIComponent
const date = (value) => value ? new Date(value).toLocaleString() : '—'
const errorText = (result) => result.message || 'The request could not be completed.'

function useGet(path) {
  const [state, setState] = useState({ loading: Boolean(path), data: null, error: '' })
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (!path) { setState({ loading: false, data: null, error: '' }); return }
    let live = true
    setState({ loading: true, data: null, error: '' })
    authService.apiRequest(path).then((result) => {
      if (live) setState(result.ok ? { loading: false, data: result.data, error: '' } : { loading: false, data: null, error: errorText(result) })
    })
    return () => { live = false }
  }, [path, version])
  return { ...state, reload: () => setVersion((n) => n + 1) }
}

function State({ resource }) {
  if (resource.loading) return <Card>Loading…</Card>
  if (resource.error) return <Banner tone="red">{resource.error}<Button size="sm" onClick={resource.reload}>Retry</Button></Banner>
  return null
}

function useAction(reload) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async (path, method, body) => {
    setBusy(true); setError('')
    const result = await authService.apiRequest(path, { method, body })
    setBusy(false)
    if (result.ok) reload?.(); else setError(errorText(result))
    return result
  }
  return { run, busy, error }
}

export function RemoteAdminDashboard() {
  const nav = useNav()
  const resource = useGet('/admin/dashboard')
  const links = {
    verification_queue: ['Verification queue', 'ad_vendors'], listing_queue: ['Listings to review', 'ad_listings'],
    untriaged_reports: ['Untriaged reports', 'ad_cases'], appeal_queue: ['Appeals', 'ad_cases'],
    open_cases: ['Open cases', 'ad_cases'], failed_subscriptions: ['Failed subscriptions', 'ad_subs'],
    elapsed_grace_periods: ['Grace periods elapsed', 'ad_subs'], category_suggestions: ['Category suggestions', 'ad_categories'],
    inactive_markets: ['Inactive markets', 'ad_geo'],
  }
  const counts = Object.entries(resource.data?.counts || {})
  const activeCount = counts.filter(([, value]) => Number(value) > 0).length
  return <Screen title="Operations overview" subtitle="A clear view of your marketplace operations" back={false} scrollClass="vv-admin-overview-scroll">
    <div className="vv-admin-overview">
      {resource.loading ? <section className="vv-admin-overview-section" role="status" aria-label="Loading overview">
        <div className="vv-admin-overview-section-head"><div><h2>Operational queues</h2><p>Current counts across your marketplace</p></div><span className="vv-admin-overview-loading-badge"><span className="vv-admin-roles-spinner" aria-hidden="true" /> Loading</span></div>
        <div className="vv-admin-overview-grid" aria-hidden="true">{Object.values(links).map(([label]) => <div className="vv-admin-overview-card vv-admin-overview-skeleton" key={label}><span className="vv-admin-overview-card-top"><span className="vv-admin-overview-card-icon"><ClipboardCheck size={18} /></span><ArrowRight size={16} /></span><span className="vv-admin-overview-skeleton-count" /><span className="vv-admin-overview-card-label">{label}</span><span className="vv-admin-overview-skeleton-note" /></div>)}</div>
      </section> : <State resource={resource} />}
      {resource.data && <section className="vv-admin-overview-section" aria-labelledby="admin-work-title">
        <div className="vv-admin-overview-section-head"><div><h2 id="admin-work-title">Operational queues</h2><p>Current counts across your marketplace</p></div><span>{activeCount} with activity</span></div>
        {counts.length ? <div className="vv-admin-overview-grid">{counts.map(([key, value]) => {
          const target = links[key]?.[1]
          const label = links[key]?.[0] || key.replaceAll('_', ' ')
          return <button type="button" key={key} className="vv-admin-overview-card" disabled={!target} onClick={() => target && nav.go(target)}><span className="vv-admin-overview-card-top"><span className="vv-admin-overview-card-icon"><ClipboardCheck size={18} /></span>{target && <ArrowRight size={16} />}</span><strong>{value}</strong><span className="vv-admin-overview-card-label">{label}</span><span className="vv-admin-overview-card-note">{Number(value) > 0 ? 'View queue' : 'No items currently'}</span></button>
        })}</div> : <p className="vv-admin-overview-empty">No queue counts are available yet.</p>}
      </section>}
      <button type="button" className="vv-admin-audit-link" onClick={() => nav.go('ad_audit')}><span className="vv-admin-overview-card-icon"><FileClock size={19} /></span><span><strong>Audit log</strong><small>Review recent administrative activity</small></span><ArrowRight size={18} /></button>
    </div>
  </Screen>
}

export function RemoteAdminCases() {
  const nav = useNav()
  const cases = useGet('/admin/cases')
  const reports = useGet('/admin/reports')
  const appeals = useGet('/admin/appeals')
  const [reportId, setReportId] = useState('')
  const [subject, setSubject] = useState('')
  const [severity, setSeverity] = useState('')
  const [appealDecision, setAppealDecision] = useState({})
  const action = useAction(() => { cases.reload(); reports.reload(); appeals.reload() })
  const openCase = async () => {
    if (!reportId || !subject.trim() || !severity.trim()) return
    const result = await action.run(`/admin/reports/${enc(reportId)}/case`, 'POST', { subject: subject.trim(), severity: severity.trim() })
    if (result.ok) { setReportId(''); setSubject(''); setSeverity('') }
  }
  return <Screen title="Cases and reports" subtitle="Review reports, cases and appeals" back={false} scrollClass="vv-verification-scroll vv-admin-cases-scroll">
    {[reports, cases, appeals].map((resource, index) => resource.error ? <State key={index} resource={resource} /> : null)}
    <div className="vv-admin-cases-grid">
    <Section className="vv-admin-case-section" title="Reports awaiting triage">{reports.loading && <div className="vv-admin-roles-loading" role="status"><span className="vv-admin-roles-spinner" />Loading reports...</div>}{reports.data?.items?.filter((r) => !r.caseId).map((report) => <Card key={report.id}><b>{report.reason}</b><p className="text-sm">{report.targetType} · {report.targetId}</p><p className="text-xs text-ink-500">{report.details}</p><Button size="sm" onClick={() => { setReportId(report.id); setSubject(report.reason) }}>Open case</Button></Card>)}{reports.data?.items?.filter((r) => !r.caseId).length === 0 && <div className="vv-admin-case-empty"><span className="vv-admin-report-icon"><FileText size={20} /></span><strong>No reports awaiting triage</strong><p>New reports will appear here for review.</p></div>}</Section>
    {reportId && <Card><h2 className="font-bold">Open case for report {reportId}</h2><Input label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} /><Input label="Severity (configured value)" value={severity} onChange={(e) => setSeverity(e.target.value)} /><Button disabled={action.busy || !subject.trim() || !severity.trim()} onClick={openCase}>Create case</Button></Card>}
    <Section className="vv-admin-case-section" title="Cases">{cases.loading && <div className="vv-admin-roles-loading" role="status"><span className="vv-admin-roles-spinner" />Loading cases...</div>}{cases.data?.items?.map((item) => <Card key={item.id} onClick={() => nav.go('ad_case', { id: item.id })}><b>{item.subject}</b><p>{item.state} · {item.severity}</p><p className="text-xs text-ink-500">{item.id}</p></Card>)}{cases.data?.items?.length === 0 && <div className="vv-admin-case-empty"><span className="vv-admin-report-icon"><ClipboardCheck size={20} /></span><strong>No cases yet</strong><p>Cases opened from reports will appear here.</p></div>}</Section>
    <Section className="vv-admin-case-section" title="Appeals awaiting decision">{appeals.loading && <div className="vv-admin-roles-loading" role="status"><span className="vv-admin-roles-spinner" />Loading appeals...</div>}{appeals.data?.items?.map((appeal) => <Card key={appeal.id}><b>Case {appeal.caseId}</b><p>{appeal.reason}</p><Input label="Outcome" value={appealDecision[appeal.id]?.outcome || ''} onChange={(e) => setAppealDecision({ ...appealDecision, [appeal.id]: { ...appealDecision[appeal.id], outcome: e.target.value } })} /><Input label="Decision reason" value={appealDecision[appeal.id]?.reason || ''} onChange={(e) => setAppealDecision({ ...appealDecision, [appeal.id]: { ...appealDecision[appeal.id], reason: e.target.value } })} /><Button disabled={!appealDecision[appeal.id]?.outcome?.trim() || !appealDecision[appeal.id]?.reason?.trim() || action.busy} onClick={() => action.run(`/admin/appeals/${enc(appeal.id)}/decision`, 'POST', appealDecision[appeal.id])}>Record decision</Button></Card>)}{appeals.data?.items?.length === 0 && <div className="vv-admin-case-empty"><span className="vv-admin-report-icon"><FileClock size={20} /></span><strong>No appeals awaiting decision</strong><p>Appeals will appear here when submitted.</p></div>}</Section>
    </div>
    {action.error && <Banner tone="red">{action.error}</Banner>}
  </Screen>
}

export function RemoteAdminCaseDetail({ params = {} }) {
  const caseId = params.id
  const item = useGet(caseId ? `/admin/cases/${enc(caseId)}` : null)
  const [form, setForm] = useState({ state: '', severity: '', resolution: '', reason: '' })
  const action = useAction(item.reload)
  return <Screen title="Case detail"><State resource={item} />
    {item.data && <><Card><h2 className="font-bold">{item.data.subject}</h2><p>{item.data.state} · {item.data.severity}</p><p>Opened {date(item.data.createdAt)}</p>{item.data.resolution && <p>Resolution: {item.data.resolution}</p>}</Card>
      <Card><Input label="State (optional)" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} placeholder={item.data.state} /><Input label="Severity (optional)" value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })} placeholder={item.data.severity} /><Input label="Resolution (optional; requires state)" textarea value={form.resolution} onChange={(e) => setForm({ ...form, resolution: e.target.value })} /><Input label="Reason for change" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /><Button disabled={action.busy || !form.reason.trim() || (!form.state.trim() && !form.severity.trim() && !form.resolution.trim()) || (Boolean(form.resolution.trim()) && !form.state.trim())} onClick={() => action.run(`/admin/cases/${enc(caseId)}`, 'PATCH', { reason: form.reason.trim(), ...(form.state.trim() ? { state: form.state.trim() } : {}), ...(form.severity.trim() ? { severity: form.severity.trim() } : {}), ...(form.resolution.trim() ? { resolution: form.resolution.trim() } : {}) })}>Save case</Button></Card>
    </>}{action.error && <Banner tone="red">{action.error}</Banner>}
  </Screen>
}

export function RemoteAdminAudit() {
  const [filter, setFilter] = useState('')
  const resource = useGet(`/admin/audit${filter ? `?action=${enc(filter)}` : ''}`)
  return <Screen title="Audit log" subtitle="Review recorded administrative activity" back={false} scrollClass="vv-verification-scroll vv-audit-scroll"><section className="vv-company-review-panel vv-audit-panel"><div className="vv-company-review-heading"><div><h2>Audit events</h2><p>Filter by an exact action</p></div></div><Input label="Exact action filter" placeholder="Enter an action" value={filter} onChange={(e) => setFilter(e.target.value)} />{resource.loading ? <div className="vv-admin-roles-loading" role="status"><span className="vv-admin-roles-spinner" aria-hidden="true" />Loading audit events...</div> : <State resource={resource} />}
    {resource.data?.items?.map((entry) => <div className="vv-audit-event" key={entry.id}><span className="vv-audit-event-icon"><FileClock size={17} /></span><div className="vv-audit-event-main"><strong>{entry.action}</strong><span>{entry.targetType} / {entry.targetId}</span>{entry.reason && <p>{entry.reason}</p>}</div><div className="vv-audit-event-meta"><time>{date(entry.occurredAt)}</time><span>{entry.actorUserId || entry.actorService || 'System'}</span></div></div>)}
    {resource.data?.items?.length === 0 && <div className="vv-admin-reports-empty"><span className="vv-admin-report-icon"><FileClock size={23} /></span><h3>No audit events found</h3><p>Matching activity will appear here.</p></div>}</section>
  </Screen>
}

export function RemoteAdminConfig() {
  const resource = useGet('/admin/config')
  const [selected, setSelected] = useState('')
  const [value, setValue] = useState('{}')
  const [reason, setReason] = useState('')
  const [localError, setLocalError] = useState('')
  const action = useAction(resource.reload)
  const save = async () => {
    try {
      const decidedValue = JSON.parse(value)
      if (!decidedValue || Array.isArray(decidedValue) || typeof decidedValue !== 'object') throw new Error('Enter a JSON object.')
      if (!reason.trim()) throw new Error('Enter a decision reason.')
      setLocalError('')
      const result = await action.run(`/admin/config/${enc(selected)}`, 'PATCH', { decidedValue, reason: reason.trim() })
      if (result.ok) { setSelected(''); setValue('{}'); setReason('') }
    } catch (error) { setLocalError(error.message) }
  }
  return <Screen title="Configuration register" subtitle="Review and record configuration decisions" back={false} scrollClass="vv-verification-scroll vv-config-scroll"><section className="vv-company-review-panel vv-config-panel"><div className="vv-company-review-heading"><div><h2>Configuration decisions</h2><p>Review open decisions and their owners</p></div>{resource.data && <span>{resource.data.items?.length || 0} total</span>}</div>{resource.loading ? <div className="vv-admin-roles-loading" role="status"><span className="vv-admin-roles-spinner" aria-hidden="true" />Loading configuration...</div> : <State resource={resource} />}
    {resource.data?.items?.map((item) => <div className="vv-config-entry" key={item.code}><div className="vv-config-entry-head"><span className="vv-config-code">{item.code}</span><div className="vv-config-entry-copy"><strong>{item.title}</strong><p>{item.requiredDecision}</p><small>Owner: {item.owner}</small></div><span className="vv-config-status">{item.status}</span><button type="button" className="vv-config-toggle" aria-expanded={selected === item.code} onClick={() => setSelected(selected === item.code ? '' : item.code)}>{selected === item.code ? 'Close' : 'Record decision'}</button></div>
      {item.decidedValue && <pre className="vv-config-value">{JSON.stringify(item.decidedValue, null, 2)}</pre>}
      {selected === item.code && <div className="vv-config-editor"><Input label="Decision value (JSON object)" textarea value={value} onChange={(e) => setValue(e.target.value)} /><Input label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} /><Button disabled={action.busy} onClick={save}>Save decision</Button></div>}
    </div>)}
    {resource.data?.items?.length === 0 && <div className="vv-admin-reports-empty"><span className="vv-admin-report-icon"><FileText size={23} /></span><h3>No configuration decisions</h3><p>Configuration items will appear here when available.</p></div>}
    {(localError || action.error) && <Banner tone="red">{localError || action.error}</Banner>}</section>
  </Screen>
}

export function RemoteAdminSettings() {
  const resource = useGet('/admin/settings')
  const [key, setKey] = useState('')
  const [value, setValue] = useState('{}')
  const [reason, setReason] = useState('')
  const [localError, setLocalError] = useState('')
  const action = useAction(resource.reload)
  const save = async () => {
    try {
      const parsed = JSON.parse(value)
      if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error('Enter a JSON object.')
      if (!key.trim() || !reason.trim()) throw new Error('Enter the setting key and reason.')
      setLocalError('')
      const result = await action.run(`/admin/settings/${enc(key.trim())}`, 'PUT', { value: parsed, reason: reason.trim() })
      if (result.ok) { setKey(''); setValue('{}'); setReason('') }
    } catch (error) { setLocalError(error.message) }
  }
  return <Screen title="Platform settings" subtitle="Manage stored platform configuration" back={false} scrollClass="vv-verification-scroll vv-settings-scroll">
    <div className="vv-verification-notice"><Info size={18} /><div><strong>Settings and runtime behavior</strong><p>Settings are stored and audited. Runtime behavior is enabled only where the backend has a consumer.</p></div></div>
    <div className="vv-admin-plans-layout vv-settings-layout">
      <section className="vv-admin-roles-panel vv-settings-form"><div className="vv-admin-roles-heading"><span className="vv-verification-avatar"><ClipboardCheck size={19} /></span><div><h2>Store a setting</h2><p>Enter a key, value and reason for the audit log.</p></div></div>
        <Input label="Setting key" placeholder="Enter a setting key" value={key} onChange={(e) => setKey(e.target.value)} />
        <Input label="Value (JSON object)" textarea value={value} onChange={(e) => setValue(e.target.value)} />
        <Input label="Reason" placeholder="Why is this setting changing?" value={reason} onChange={(e) => setReason(e.target.value)} />
        <Button disabled={action.busy} onClick={save}>Store setting</Button>
        {(localError || action.error) && <Banner tone="red">{localError || action.error}</Banner>}
      </section>
      <section className="vv-admin-roles-panel vv-settings-list"><div className="vv-company-review-heading"><div><h2>Stored settings</h2><p>Current configuration values</p></div>{resource.data && <span>{resource.data.items?.length || 0} total</span>}</div>
        {resource.loading ? <div className="vv-admin-roles-loading" role="status"><span className="vv-admin-roles-spinner" aria-hidden="true" />Loading settings...</div> : <State resource={resource} />}
        {resource.data?.items?.map((item) => <div className="vv-settings-item" key={item.key}><strong>{item.key}</strong><pre>{JSON.stringify(item.value, null, 2)}</pre></div>)}
        {resource.data?.items?.length === 0 && <div className="vv-admin-reports-empty"><span className="vv-admin-report-icon"><FileText size={23} /></span><h3>No settings yet</h3><p>Stored settings will appear here.</p></div>}
      </section>
    </div>
  </Screen>
}

export function RemoteAdminAgents() {
  const resource = useGet('/admin/agents/leads')
  return <Screen title="Agent oversight" subtitle="Assigned prospective vendor leads" back={false} scrollClass="vv-verification-scroll vv-agent-oversight-scroll">
    <section className="vv-company-review-panel" aria-labelledby="agent-leads-title"><div className="vv-company-review-heading"><div><h2 id="agent-leads-title">Agent leads</h2><p>Prospective vendors assigned to sales agents</p></div>{resource.data && <span>{resource.data.items?.length || 0} total</span>}</div>
      {resource.loading ? <div className="vv-admin-roles-loading" role="status"><span className="vv-admin-roles-spinner" aria-hidden="true" /><span>Loading agent leads...</span></div> : <State resource={resource} />}
      {resource.data?.items?.map((lead) => <div className="vv-agent-lead-row" key={lead.id}><span className="vv-verification-avatar"><ClipboardCheck size={19} /></span><span className="vv-company-review-copy"><strong>{lead.businessName || lead.prospectName}</strong><small>Assigned agent {lead.assignedAgentUserId}</small></span><span className="vv-agent-lead-status">{lead.status?.replaceAll('_', ' ')}</span></div>)}
      {resource.data?.items?.length === 0 && <div className="vv-admin-reports-empty"><span className="vv-admin-report-icon"><ClipboardCheck size={23} /></span><h3>No agent leads yet</h3><p>Prospective vendors assigned to sales agents will appear here.</p></div>}
    </section>
  </Screen>
}

export function RemoteAdminSubscriptions({ params = {} }) {
  const nav = useNav()
  const [state, setState] = useState('')
  const resource = useGet(`/admin/subscriptions${state ? `?state=${enc(state)}` : ''}`)
  const selected = params.id && resource.data?.items?.find((item) => item.id === params.id || item.vendorId === params.id)
  const rows = params.id ? (selected ? [selected] : []) : resource.data?.items || []
  const stateLabels = { '': 'All statuses', active: 'Active', payment_failed: 'Payment failed', expired: 'Expired', cancel_at_period_end: 'Cancels at period end', cancelled: 'Cancelled' }
  return <Screen title="Subscription monitoring" subtitle="Review subscriptions and their current status" back={false} scrollClass="vv-verification-scroll vv-subscriptions-scroll">
    <section className="vv-company-review-panel" aria-labelledby="subscriptions-title"><div className="vv-subscriptions-heading"><div><h2 id="subscriptions-title">Subscriptions</h2><p>Monitor vendor subscription activity</p></div><fieldset className="vv-subscriptions-filter"><legend>Status</legend><div className="vv-subscriptions-options">{Object.entries(stateLabels).map(([value, label]) => <label key={value} className={state === value ? "is-active" : ""}><input type="radio" name="subscription-status" value={value} checked={state === value} onChange={() => setState(value)} /><span>{label}</span></label>)}</div></fieldset></div>
      {resource.loading ? <div className="vv-admin-roles-loading" role="status"><span className="vv-admin-roles-spinner" aria-hidden="true" /><span>Loading subscriptions...</span></div> : <State resource={resource} />}
      {rows.map((item) => <button type="button" className="vv-subscription-row" key={item.id} onClick={() => !params.id && nav.go('ad_sub', { id: item.id })}><span className="vv-verification-avatar"><FileText size={19} /></span><span className="vv-company-review-copy"><strong>{item.planName}</strong><small>Vendor {item.vendorId}</small></span><span className="vv-subscription-date">Period ends <strong>{date(item.currentPeriodEnd)}</strong>{item.graceEndsAt && <small>Grace ends {date(item.graceEndsAt)}</small>}</span><span className="vv-agent-lead-status">{stateLabels[item.state] || item.state}</span>{!params.id && <span className="vv-company-review-arrow">View details</span>}</button>)}
      {!resource.loading && !resource.error && rows.length === 0 && <div className="vv-admin-reports-empty"><span className="vv-admin-report-icon"><FileText size={23} /></span><h3>No subscriptions found</h3><p>{state ? 'No subscriptions match this status. Try another filter.' : 'Subscriptions will appear here when available.'}</p></div>}
    </section>
  </Screen>
}

export function RemoteAdminPlans() {
  const resource = useGet('/admin/plans')
  const action = useAction(resource.reload)
  const [name, setName] = useState('')
  const [selected, setSelected] = useState('')
  const [version, setVersion] = useState({ priceMinor: '', currency: '', billingInterval: '', entitlements: '{}' })
  const [reason, setReason] = useState('')
  const [localError, setLocalError] = useState('')
  const addVersion = async () => {
    try {
      const entitlements = JSON.parse(version.entitlements)
      if (!entitlements || Array.isArray(entitlements) || typeof entitlements !== 'object') throw new Error('Entitlements must be a JSON object.')
      const body = { entitlements, ...(version.priceMinor !== '' ? { priceMinor: Number(version.priceMinor) } : {}), ...(version.currency.trim() ? { currency: version.currency.trim().toUpperCase() } : {}), ...(version.billingInterval.trim() ? { billingInterval: version.billingInterval.trim() } : {}) }
      const result = await action.run(`/admin/plans/${enc(selected)}/versions`, 'POST', body)
      if (result.ok) setSelected('')
      setLocalError('')
    } catch (error) { setLocalError(error.message) }
  }
  return <Screen title="Plans and entitlements" subtitle="Create and manage subscription plans" back={false} scrollClass="vv-verification-scroll vv-admin-plans-scroll">
    <div className="vv-admin-plans-layout">
    <div className="vv-admin-roles-panel vv-admin-plan-create"><div className="vv-admin-roles-heading"><span className="vv-verification-avatar"><FileText size={19} /></span><div><h2>Create a plan</h2><p>Start with a draft and add details later.</p></div></div><Input label="New plan name" placeholder="Enter a plan name" value={name} onChange={(e) => setName(e.target.value)} /><Button disabled={action.busy || !name.trim()} onClick={async () => { const result = await action.run('/admin/plans', 'POST', { name: name.trim() }); if (result.ok) setName('') }}>Create draft plan</Button></div>
    <section className="vv-admin-roles-panel vv-admin-plan-list"><div className="vv-company-review-heading"><div><h2>Existing plans</h2><p>Review plans, versions and entitlements</p></div>{resource.data && <span>{resource.data.items?.length || 0} total</span>}</div>
    {resource.loading ? <div className="vv-admin-roles-loading" role="status"><span className="vv-admin-roles-spinner" aria-hidden="true" />Loading plans...</div> : <State resource={resource} />}
    {resource.data?.items?.length === 0 && <div className="vv-admin-reports-empty"><span className="vv-admin-report-icon"><FileText size={23} /></span><h3>No plans yet</h3><p>Create a draft plan to get started.</p></div>}
    {resource.data?.items?.map((plan) => <Card key={plan.id}><h2 className="font-bold">{plan.name} · {plan.status}</h2><p>Version {plan.version || 'none'} · {plan.priceMinor == null ? 'No price' : `${plan.currency} ${(Number(plan.priceMinor) / 100).toFixed(2)}`} {plan.billingInterval || ''}</p><pre className="overflow-auto text-xs">{JSON.stringify(plan.entitlements, null, 2)}</pre><Button size="sm" variant="secondary" onClick={() => setSelected(plan.id)}>Add version</Button><div className="mt-2 flex gap-2">{['draft', 'active', 'retired'].filter((status) => status !== plan.status).map((status) => <Button key={status} size="sm" disabled={!reason.trim() || action.busy} onClick={() => action.run(`/admin/plans/${enc(plan.id)}/status`, 'PATCH', { status, reason: reason.trim() })}>{status}</Button>)}</div></Card>)}
    {!!resource.data?.items?.length && <Input label="Reason for status change" value={reason} onChange={(e) => setReason(e.target.value)} />}
    {selected && <Card><h2 className="font-bold">New version for {selected}</h2><Input label="Price (minor units)" type="number" value={version.priceMinor} onChange={(e) => setVersion({ ...version, priceMinor: e.target.value })} /><Input label="Currency" value={version.currency} onChange={(e) => setVersion({ ...version, currency: e.target.value })} /><Input label="Billing interval" value={version.billingInterval} onChange={(e) => setVersion({ ...version, billingInterval: e.target.value })} /><Input label="Entitlements (JSON object)" textarea value={version.entitlements} onChange={(e) => setVersion({ ...version, entitlements: e.target.value })} /><Button disabled={action.busy} onClick={addVersion}>Add version</Button></Card>}
    </section></div>
    {(localError || action.error) && <Banner tone="red">{localError || action.error}</Banner>}
  </Screen>
}

export function RemoteAdminSponsored() {
  const resource = useGet('/admin/sponsored-campaigns')
  const action = useAction(resource.reload)
  const [reason, setReason] = useState('')
  return <Screen title="Sponsored campaigns" subtitle="Monitor and manage sponsored placements" back={false} scrollClass="vv-verification-scroll vv-sponsored-scroll">
    <div className="vv-verification-notice"><Info size={18} /><div><strong>Campaign activation</strong><p>Activation is unavailable until commercial rules and all publication gates are ready.</p></div></div>
    <section className="vv-company-review-panel" aria-labelledby="sponsored-title"><div className="vv-company-review-heading"><div><h2 id="sponsored-title">Campaigns</h2><p>Review sponsored placements and their status</p></div>{resource.data && <span>{resource.data.items?.length || 0} total</span>}</div>
      {resource.loading ? <div className="vv-admin-roles-loading" role="status"><span className="vv-admin-roles-spinner" aria-hidden="true" />Loading campaigns...</div> : <State resource={resource} />}
      {!!resource.data?.items?.length && <div className="vv-sponsored-reason"><Input label="Reason for pause or end" placeholder="Enter a reason before changing a campaign" value={reason} onChange={(e) => setReason(e.target.value)} /></div>}
      {resource.data?.items?.map((campaign) => <div className="vv-sponsored-row" key={campaign.id}><span className="vv-verification-avatar"><FileText size={19} /></span><div className="vv-company-review-copy"><strong>{campaign.placement}</strong><small>Vendor {campaign.vendorId}</small><small>{campaign.listingId || 'Vendor-level campaign'}</small></div><span className="vv-agent-lead-status">{campaign.status}</span><div className="vv-sponsored-actions">{campaign.status === 'active' && <Button size="sm" disabled={!reason.trim() || action.busy} onClick={() => action.run(`/admin/sponsored-campaigns/${enc(campaign.id)}/status`, 'PATCH', { status: 'paused', reason: reason.trim() })}>Pause</Button>}{campaign.status !== 'ended' && <Button size="sm" variant="secondary" disabled={!reason.trim() || action.busy} onClick={() => action.run(`/admin/sponsored-campaigns/${enc(campaign.id)}/status`, 'PATCH', { status: 'ended', reason: reason.trim() })}>End</Button>}</div></div>)}
      {resource.data?.items?.length === 0 && <div className="vv-admin-reports-empty"><span className="vv-admin-report-icon"><FileText size={23} /></span><h3>No campaigns yet</h3><p>Sponsored campaigns will appear here when available.</p></div>}
      {action.error && <Banner tone="red">{action.error}</Banner>}
    </section>
  </Screen>
}

export function RemoteAdminReports() {
  const reports = useGet('/admin/reports')
  const nav = useNav()
  return <Screen title="Reports" subtitle="Review reports submitted to the marketplace" back={false} scrollClass="vv-admin-reports-scroll">
    <div className="vv-admin-reports">
      <div className="vv-admin-reports-notice"><Info size={18} /><div><strong>Analytics and exports</strong><p>Detailed analytics and exports are not available in the live API yet.</p></div></div>
      <section className="vv-admin-reports-panel" aria-labelledby="admin-reports-title">
        <div className="vv-admin-reports-heading"><div><h2 id="admin-reports-title">Submitted reports</h2><p>Reports received from marketplace users</p></div>{reports.data && <span>{reports.data.items?.length || 0} total</span>}</div>
        {reports.loading ? <div className="vv-admin-reports-loading" role="status" aria-label="Loading reports"><div aria-hidden="true">{Array.from({ length: 3 }, (_, i) => <div className="vv-admin-report-row vv-admin-report-skeleton" key={i}><span className="vv-admin-report-icon"><FileText size={19} /></span><span className="vv-admin-report-copy"><i /><i /></span><i className="vv-admin-report-skeleton-date" /><ArrowRight size={17} /></div>)}</div></div> : <State resource={reports} />}
        {reports.data?.items?.map((report) => <button type="button" className="vv-admin-report-row" key={report.id} onClick={() => nav.go('ad_cases')}><span className="vv-admin-report-icon"><FileText size={19} /></span><span className="vv-admin-report-copy"><strong>{report.reason}</strong><small>{report.targetType} ? {report.targetId}</small></span><span className="vv-admin-report-date">{date(report.createdAt)}</span><ArrowRight size={17} /></button>)}
        {reports.data?.items?.length === 0 && <div className="vv-admin-reports-empty"><span className="vv-admin-report-icon"><FileText size={23} /></span><h3>No reports yet</h3><p>Reports submitted by marketplace users will appear here.</p></div>}
      </section>
    </div>
  </Screen>
}

export function RemoteAdminRoles({ params = {}, userLookup = false }) {
  const roles = useGet('/admin/roles')
  const [userId, setUserId] = useState(params.id || '')
  const [selectedId, setSelectedId] = useState(params.id || '')
  const assignments = useGet(selectedId ? `/admin/users/${enc(selectedId)}/roles` : null)
  const action = useAction(assignments.reload)
  const [role, setRole] = useState('SALES_AGENT')
  const [reason, setReason] = useState('')
  const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId.trim())
  const change = async (method, roleCode) => {
    const path = `/admin/users/${enc(selectedId)}/roles${method === 'DELETE' ? `/${roleCode}` : ''}`
    const result = await action.run(path, method, method === 'DELETE' ? { reason: reason.trim() } : { roleCode, reason: reason.trim() })
    if (result.ok) setReason('')
  }
  return <Screen title="Roles and permissions" subtitle="Inspect and manage staff role assignments" back={false} scrollClass="vv-verification-scroll vv-admin-roles-scroll">
    {userLookup && <div className="vv-verification-notice"><Info size={18} /><div><strong>User lookup</strong><p>The live API does not yet offer a user directory or account-state management. Use a user ID to inspect roles.</p></div></div>}
    <div className="vv-admin-roles-layout">
      <section className="vv-admin-roles-panel"><div className="vv-admin-roles-heading"><span className="vv-verification-avatar"><ClipboardCheck size={19} /></span><div><h2>User role assignments</h2><p>Look up a user to review or change staff roles.</p></div></div>
        <p className="vv-admin-roles-hint">Customer and vendor roles are managed by the system.</p>
        <div className="vv-admin-roles-lookup"><Input label="User ID" placeholder="Enter a user ID" value={userId} onChange={(event) => setUserId(event.target.value)} /><Button disabled={!validId} onClick={() => setSelectedId(userId.trim())}>Load assignments</Button></div>
        <State resource={assignments} />
        {assignments.data?.roles?.map((item) => <Card className="vv-admin-role-assignment" key={item.id}><b>{item.roleCode}</b><p>Granted {date(item.grantedAt)}</p>{['SALES_AGENT', 'SUPER_ADMIN'].includes(item.roleCode) && <Button size="sm" variant="secondary" disabled={!reason.trim() || action.busy} onClick={() => change('DELETE', item.roleCode)}>Revoke with reason</Button>}</Card>)}
        {assignments.data && !assignments.data.roles?.length && <p className="vv-admin-roles-empty">No active staff-role assignments.</p>}
        {assignments.data && <div className="vv-admin-role-grant"><h3>Grant staff role</h3><select aria-label="Role" value={role} onChange={(event) => setRole(event.target.value)}><option value="SALES_AGENT">Sales Agent</option><option value="SUPER_ADMIN">Super Admin</option></select><Input label="Audit reason" value={reason} onChange={(event) => setReason(event.target.value)} /><Button disabled={!reason.trim() || action.busy} onClick={() => change('POST', role)}>Grant role</Button></div>}
        {action.error && <Banner tone="red">{action.error}</Banner>}
      </section>
      <section className="vv-admin-roles-panel"><div className="vv-admin-roles-heading"><span className="vv-verification-avatar"><FileText size={19} /></span><div><h2>Available roles</h2><p>Roles and their permissions</p></div></div>{roles.loading ? <div className="vv-admin-roles-loading" role="status"><span className="vv-admin-roles-spinner" aria-hidden="true" /><span>Loading roles<span className="vv-admin-loading-dots">...</span></span></div> : <State resource={roles} />}
        {roles.data?.roles?.map((item) => <div className="vv-admin-role-entry" key={item.code}><div><strong>{item.displayName || item.code}</strong><span>{item.assignable ? 'Manually assignable' : 'System managed'}</span></div><p>{item.permissions?.join(', ') || 'No permissions listed'}</p></div>)}
        {roles.data && !roles.data.roles?.length && <p className="vv-admin-roles-empty">No roles are available.</p>}
      </section>
    </div>
  </Screen>
}

export function RemoteAdminUsers({ params = {} }) {
  return <RemoteAdminRoles params={params} userLookup />
}
