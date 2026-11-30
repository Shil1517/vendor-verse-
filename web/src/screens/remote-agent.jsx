import { useEffect, useState } from 'react'
import { BadgeCheck, CalendarClock, ChevronRight, Plus, TrendingUp, Users } from 'lucide-react'
import { Badge, Banner, Button, Card, EmptyState, Input, Screen, Section, Stat, StatusBadge, cx } from '../ui.jsx'
import { useNav } from '../nav.jsx'
import { authService } from '../services/authService.js'

const date = (value) => value ? new Date(value).toLocaleString() : '—'
const shortDate = (value) => value ? new Date(value).toLocaleDateString() : '—'
const message = (result) => result.message || 'Could not load this information. Try again.'

function useResource(path) {
  const [state, setState] = useState({ loading: true, data: null, error: '' })
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (!path) return
    let live = true
    authService.apiRequest(path).then((result) => {
      if (live) setState(result.ok ? { loading: false, data: result.data, error: '' } : { loading: false, data: null, error: message(result) })
    })
    return () => { live = false }
  }, [path, version])
  return { ...state, reload: () => setVersion((n) => n + 1) }
}

function Result({ resource }) {
  if (resource.loading) return <Card>Loading…</Card>
  if (resource.error) return <Banner tone="red" title="Could not load"><p>{resource.error}</p><Button size="sm" onClick={resource.reload}>Retry</Button></Banner>
  return null
}

export function RemoteAgentHome() {
  const nav = useNav()
  const leads = useResource('/agent/leads')
  const performance = useResource('/agent/performance')
  const items = leads.data?.items || []
  const recentLeads = items.slice(0, 5)
  const totalLeads = performance.data?.totalLeads ?? items.length
  const convertedLeads = performance.data?.convertedLeads ?? 0
  const elapsedFollowups = performance.data?.followUpActivitiesElapsed ?? 0
  const conversionRate = totalLeads ? Math.round((convertedLeads / totalLeads) * 100) : 0
  const health = [
    ['Total leads', totalLeads, totalLeads ? 100 : 0, 'bg-emerald-500'],
    ['Converted', convertedLeads, totalLeads ? Math.round((convertedLeads / totalLeads) * 100) : 0, 'bg-amber-400'],
    ['Elapsed follow-ups', elapsedFollowups, totalLeads ? Math.min(100, Math.round((elapsedFollowups / totalLeads) * 100)) : 0, 'bg-rose-500'],
  ]

  return (
    <Screen headerless pad={false}>
      <div className="vv-admin-reference-dashboard vv-agent-reference-dashboard">
        <div className="vv-admin-reference-heading">
          <div>
            <h1>Sales Dashboard</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="green">Live</Badge>
            <Button size="sm" variant="secondary" onClick={() => nav.go('a_leads')}>View assigned leads</Button>
            <Button size="sm" icon={Plus} onClick={() => nav.go('a_lead_new')}>Add prospective vendor</Button>
          </div>
        </div>

        {leads.error && <div className="mb-4"><Result resource={leads} /></div>}
        {performance.error && <div className="mb-4"><Result resource={performance} /></div>}

        <div className="vv-admin-reference-kpis">
          <Stat label="Total leads" value={performance.loading && !performance.data ? '…' : totalLeads} icon={Users} tone="violet" caption="↗ Assigned to you" onClick={() => nav.go('a_leads')} />
          <Stat label="Converted" value={performance.loading && !performance.data ? '…' : convertedLeads} icon={BadgeCheck} tone="rose" caption={`↗ ${conversionRate}% conversion`} onClick={() => nav.go('a_perf')} />
          <Stat label="Elapsed follow-ups" value={performance.loading && !performance.data ? '…' : elapsedFollowups} icon={CalendarClock} tone="amber" caption="↗ Check follow-ups" onClick={() => nav.go('a_followups')} />
          <Stat label="Workspace status" value="Live" icon={TrendingUp} tone="emerald" caption="↗ Assigned leads only" onClick={() => nav.go('a_perf')} />
        </div>

        <div className="vv-admin-reference-grid">
          <Card className="vv-admin-reference-panel vv-agent-recent-panel !p-0">
            <div className="vv-admin-reference-panel-head">
              <div>
                <h2>Recent leads</h2>
                <p>Latest assigned prospective vendors and status</p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => nav.go('a_leads')}>View all</Button>
            </div>
            {recentLeads.length > 0 && (
              <div className="vv-admin-reference-table-head">
                <span>Prospect</span><span>Contact</span><span>Updated</span><span>Status</span>
              </div>
            )}
            {recentLeads.map((lead) => (
              <button type="button" key={lead.id} onClick={() => nav.go('a_lead', { id: lead.id })} className="vv-admin-reference-row">
                <span className="truncate font-bold">{lead.businessName || lead.prospectName}</span>
                <span className="truncate">{lead.prospectName}</span>
                <span className="truncate">{shortDate(lead.updatedAt)}</span>
                <StatusBadge s={lead.status} />
              </button>
            ))}
            {leads.loading && !leads.data && (
              <div className="px-5 py-8 text-sm text-ink-500">Loading assigned leads…</div>
            )}
            {!leads.loading && !leads.error && recentLeads.length === 0 && (
              <EmptyState
                icon={Users}
                title="No assigned leads"
                body="Add a prospective vendor to start tracking outreach."
                action={<Button size="sm" icon={Plus} onClick={() => nav.go('a_lead_new')}>Add prospective vendor</Button>}
              />
            )}
          </Card>

          <div className="vv-agent-health-column">
            <Card className="vv-admin-reference-panel vv-agent-health-panel">
              <h2>Pipeline health</h2>
              {health.map(([label, value, pct, color]) => (
                <div key={label} className="mt-4">
                  <div className="flex justify-between text-xs font-semibold text-ink-600">
                    <span>{label}</span>
                    <span>{performance.loading && !performance.data ? '…' : value}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink-100">
                    <div className={cx('h-full rounded-full', color)} style={{ width: `${Math.max(pct, value ? 8 : 0)}%` }} />
                  </div>
                </div>
              ))}
            </Card>


          </div>
        </div>


      </div>
    </Screen>
  )
}

export function RemoteAgentLeads() {
  const nav = useNav()
  const leads = useResource('/agent/leads')
  return <Screen scrollClass="vv-agent-full-list-scroll" title="Assigned leads" subtitle="Manage your prospective vendors and outreach" back={false} right={<Button size="sm" icon={Plus} onClick={() => nav.go('a_lead_new')}>Add prospective vendor</Button>}>
    <div className="vv-agent-leads-panel">
      <div className="vv-agent-leads-panel-head">
        <div><h2>All leads</h2><p>Prospective vendors assigned to you</p></div>
        {leads.data && <span className="vv-agent-leads-count">{leads.data.items?.length || 0} leads</span>}
      </div>
      {leads.loading && <div className="vv-agent-leads-loading" role="status" aria-label="Loading assigned leads">
        <div className="vv-agent-skeleton" aria-hidden="true"><span /><span /><span /></div><span className="vv-agent-sr-only">Loading assigned leads?</span>
      </div>}
      {leads.error && <div className="vv-agent-leads-error"><Result resource={leads} /></div>}
      {leads.data?.items?.map((lead) => <button type="button" className="vv-agent-lead-row" key={lead.id} onClick={() => nav.go('a_lead', { id: lead.id })}>
        <span className="vv-agent-lead-avatar"><Users size={19} /></span>
        <span className="vv-agent-lead-info"><b>{lead.businessName || lead.prospectName}</b><span>{lead.prospectName} ? Updated {shortDate(lead.updatedAt)}</span></span>
        <StatusBadge s={lead.status} /><ChevronRight size={18} />
      </button>)}
      {leads.data?.items?.length === 0 && <EmptyState icon={Users} title="No assigned leads yet" body="Add a prospective vendor to start tracking your outreach." action={<Button size="sm" icon={Plus} onClick={() => nav.go('a_lead_new')}>Add prospective vendor</Button>} />}
    </div>
  </Screen>
}

export function RemoteAgentLeadNew() {
  const nav = useNav()
  const [form, setForm] = useState({ prospectName: '', businessName: '', phone: '', email: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const save = async () => {
    if (!form.prospectName.trim()) return setError('Enter the contact name.')
    setSaving(true); setError('')
    const result = await authService.apiRequest('/agent/leads', { method: 'POST', body: {
      prospectName: form.prospectName.trim(), ...(form.businessName.trim() ? { businessName: form.businessName.trim() } : {}),
      contactDetails: { ...(form.phone.trim() ? { phone: form.phone.trim() } : {}), ...(form.email.trim() ? { email: form.email.trim() } : {}) },
    } })
    setSaving(false)
    if (result.ok) nav.replace('a_lead', { id: result.data.id })
    else setError(message(result))
  }
  return <Screen title="New lead" footer={<Button full disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save lead'}</Button>}>
    <Input label="Contact name" value={form.prospectName} onChange={(e) => setForm({ ...form, prospectName: e.target.value })} />
    <Input label="Business name" value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} />
    <Input label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
    <Input label="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
    {error && <Banner tone="red">{error}</Banner>}
  </Screen>
}

export function RemoteAgentLeadDetail({ params = {} }) {
  const nav = useNav()
  const id = params.id
  const lead = useResource(id ? `/agent/leads/${encodeURIComponent(id)}` : null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const saveStatus = async () => {
    if (!status.trim()) return setError('Enter a pipeline status.')
    const result = await authService.apiRequest(`/agent/leads/${encodeURIComponent(id)}`, { method: 'PATCH', body: { status: status.trim() } })
    if (result.ok) { setStatus(''); setError(''); lead.reload() } else setError(message(result))
  }
  return <Screen title={lead.data?.businessName || lead.data?.prospectName || 'Lead'} subtitle="Assigned prospective vendor">
    {!id && <Banner tone="red">No lead selected.</Banner>}<Result resource={lead} />
    {lead.data && <>
      <Card><p><b>Contact:</b> {lead.data.prospectName}</p><p><b>Status:</b> {lead.data.status}</p>
        {Object.entries(lead.data.contactDetails || {}).map(([key, value]) => <p key={key}><b>{key}:</b> {String(value)}</p>)}</Card>
      <Card><Input label="Update pipeline status" value={status} onChange={(e) => setStatus(e.target.value)} placeholder={lead.data.status} /><Button onClick={saveStatus}>Save status</Button></Card>
      <Button full variant="secondary" onClick={() => nav.go('a_log', { id })}>Log activity</Button>
      <Section title="Activity">{lead.data.activities?.map((activity) => <Card key={activity.id}><b>{activity.activityType}</b><p>{activity.notes}</p><p className="text-xs text-ink-500">{date(activity.createdAt)}{activity.followUpAt ? ` · Follow up ${date(activity.followUpAt)}` : ''}</p></Card>)}{lead.data.activities?.length === 0 && <EmptyState title="No activity yet" />}</Section>
    </>}
    {error && <Banner tone="red">{error}</Banner>}
  </Screen>
}

export function RemoteAgentLogActivity({ params = {} }) {
  const nav = useNav()
  const [form, setForm] = useState({ activityType: 'call', notes: '', followUpAt: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const save = async () => {
    if (!params.id) return setError('No lead selected.')
    setSaving(true)
    const result = await authService.apiRequest(`/agent/leads/${encodeURIComponent(params.id)}/activities`, { method: 'POST', body: {
      activityType: form.activityType, ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
      ...(form.followUpAt ? { followUpAt: new Date(form.followUpAt).toISOString() } : {}),
    } })
    setSaving(false)
    if (result.ok) nav.replace('a_lead', { id: params.id }); else setError(message(result))
  }
  return <Screen title="Log activity" footer={<Button full disabled={saving} onClick={save}>Save activity</Button>}>
    <label className="block text-sm font-semibold">Activity type<select className="mt-1 w-full rounded-xl border p-3" value={form.activityType} onChange={(e) => setForm({ ...form, activityType: e.target.value })}>{['call', 'message', 'visit', 'note'].map((type) => <option key={type} value={type}>{type}</option>)}</select></label>
    <Input label="Notes" textarea rows={4} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
    <Input label="Follow-up date and time (optional)" type="datetime-local" value={form.followUpAt} onChange={(e) => setForm({ ...form, followUpAt: e.target.value })} />
    {error && <Banner tone="red">{error}</Banner>}
  </Screen>
}

export function RemoteAgentFollowups() {
  const nav = useNav()
  const leads = useResource('/agent/leads')
  return <Screen scrollClass="vv-agent-full-list-scroll" title="Follow-ups" subtitle="Open a lead to see and log follow-up activity" back={false}>
    <div className="vv-agent-leads-panel">
      <div className="vv-agent-leads-panel-head">
        <div><h2>Your leads</h2><p>Select a lead to review or log follow-up activity</p></div>
        {leads.data && <span className="vv-agent-leads-count">{leads.data.items?.length || 0} leads</span>}
      </div>
      {leads.loading && <div className="vv-agent-leads-loading" role="status" aria-label="Loading follow-ups">
        <div className="vv-agent-skeleton" aria-hidden="true"><span /><span /><span /></div><span className="vv-agent-sr-only">Loading follow-ups?</span>
      </div>}
      {leads.error && <div className="vv-agent-leads-error"><Result resource={leads} /></div>}
      {leads.data?.items?.map((lead) => <button type="button" className="vv-agent-lead-row" key={lead.id} onClick={() => nav.go('a_lead', { id: lead.id })}>
        <span className="vv-agent-lead-avatar"><CalendarClock size={19} /></span>
        <span className="vv-agent-lead-info"><b>{lead.businessName || lead.prospectName}</b><span>{lead.prospectName} ? Updated {shortDate(lead.updatedAt)}</span></span>
        <StatusBadge s={lead.status} /><ChevronRight size={18} />
      </button>)}
      {leads.data?.items?.length === 0 && <EmptyState icon={CalendarClock} title="No leads to follow up yet" body="Add a prospective vendor to start recording follow-up activity." action={<Button size="sm" icon={Plus} onClick={() => nav.go('a_lead_new')}>Add prospective vendor</Button>} />}
    </div>
  </Screen>
}

export function RemoteAgentPerformance() {
  const performance = useResource('/agent/performance')
  return <Screen title="Performance" subtitle="Your assigned leads only" back={false}>
    {performance.loading && <div className="vv-agent-leads-panel"><div className="vv-agent-leads-loading" role="status" aria-label="Loading performance"><div className="vv-agent-skeleton" aria-hidden="true"><span /><span /><span /></div><span className="vv-agent-sr-only">Loading performance?</span></div></div>}
    {performance.error && <Result resource={performance} />}
    {performance.data && <div className="vv-agent-performance-grid">
      <Stat label="Total leads" value={performance.data.totalLeads} icon={Users} tone="violet" caption="Assigned to you" />
      <Stat label="Converted vendors" value={performance.data.convertedLeads} icon={BadgeCheck} tone="rose" caption="Successfully converted" />
      <Stat label="Elapsed follow-up activities" value={performance.data.followUpActivitiesElapsed} icon={CalendarClock} tone="amber" caption="Follow-up activity" />
    </div>}
    <Banner tone="blue">Commission amounts are unavailable while the commission model remains undecided.</Banner>
  </Screen>
}

export function RemoteAgentUnavailable({ title }) {
  return <Screen title={title}><Banner tone="amber">This workflow is not available in the live API yet. Assisted onboarding needs a recorded vendor consent; commission terms remain undecided.</Banner></Screen>
}
