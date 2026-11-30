export function AdminLoading({ label = 'Loading', variant = 'rows' }) {
  return <div className={`vv-admin-loading vv-admin-loading--${variant}`} role="status" aria-label={label}>
    <div className="vv-admin-loading-label"><span className="vv-admin-roles-spinner" aria-hidden="true" />{label}</div>
    <div className="vv-admin-loading-grid" aria-hidden="true">{Array.from({ length: variant === 'cards' ? 4 : 3 }, (_, i) => <div className="vv-admin-loading-item" key={i}><span /><div><i /><i /></div></div>)}</div>
  </div>
}
