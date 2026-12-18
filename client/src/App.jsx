import { useEffect, useRef, useState } from 'react';
import { request } from './api.js';

const labels = { open: 'Open', in_progress: 'In progress', resolved: 'Resolved' };
const moves = { open: ['in_progress'], in_progress: ['open', 'resolved'], resolved: ['open'] };
const categories = { technical: 'Technical', access: 'Access', billing: 'Billing', other: 'Other' };
const time = value => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Toronto', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
}).format(new Date(value));
const shortId = id => `SD-${id.slice(-6).toUpperCase()}`;

function Status({ value }) {
  return <span className={`status ${value}`}><span className="status-dot" />{labels[value]}</span>;
}

function CreateDialog({ onClose, onCreated }) {
  const dialog = useRef(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { dialog.current.showModal(); }, []);
  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true); setError('');
    try {
      const values = Object.fromEntries(new FormData(event.currentTarget));
      const ticket = await request('/tickets', { method: 'POST', body: values });
      onCreated(ticket);
    } catch (failure) { setError(failure.message); setSaving(false); }
  }
  return <dialog ref={dialog} className="create-dialog" aria-labelledby="create-heading"
    onCancel={event => { event.preventDefault(); if (!saving) onClose(); }}>
    <div className="dialog-top"><span className="eyebrow">A new conversation</span>
      <button className="icon-button" aria-label="Close new request" onClick={onClose} disabled={saving}>×</button></div>
    <h2 id="create-heading">How can we help?</h2>
    <p className="muted">Describe one issue. Use sample details in this demo.</p>
    <form onSubmit={submit}>
      <label>Request title<input name="title" autoFocus required minLength={5} maxLength={100} placeholder="A short, specific summary" /></label>
      <label>Requester name<input name="requesterName" required minLength={2} maxLength={60} placeholder="e.g. Alex Demo" /></label>
      <div className="form-grid">
        <label>Category<select name="category" defaultValue="technical">{Object.entries(categories).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
        <label>Priority<select name="priority" defaultValue="medium"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
      </div>
      <label>Description<textarea name="description" rows={4} required minLength={10} maxLength={2000} placeholder="What happened, and what did you expect?" /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dialog-actions"><button type="button" className="secondary" onClick={onClose} disabled={saving}>Cancel</button>
        <button className="primary" disabled={saving}>{saving ? 'Creating…' : 'Create request'}</button></div>
    </form>
  </dialog>;
}

export default function App() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [filters, setFilters] = useState({ q: '', status: '', priority: '' });
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [changing, setChanging] = useState(false);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setListError('');
    const params = new URLSearchParams({ ...filters, page: String(page), limit: '6' });
    request(`/tickets?${params}`, { signal: controller.signal }).then(result => {
      setData(result);
      if (result.pages > 0 && page > result.pages) setPage(result.pages);
    }).catch(error => { if (error.name !== 'AbortError') setListError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filters, page, refresh]);

  useEffect(() => {
    if (!selected) { setDetail(null); return; }
    const controller = new AbortController();
    setDetailLoading(true); setDetailError('');
    request(`/tickets/${selected}`, { signal: controller.signal }).then(setDetail)
      .catch(error => { if (error.name !== 'AbortError') setDetailError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setDetailLoading(false); });
    return () => controller.abort();
  }, [selected, refresh]);

  function filter(field, value) {
    setPage(1); setFilters(current => ({ ...current, [field]: value }));
  }
  function clearFilters() {
    setSearch(''); setFilters({ q: '', status: '', priority: '' }); setPage(1);
  }
  async function transition(status) {
    if (!detail || changing) return;
    setChanging(true); setDetailError(''); setNotice('');
    try {
      const ticket = await request(`/tickets/${detail.id}/status`, {
        method: 'PATCH', body: { status, version: detail.version }
      });
      setDetail(ticket); setRefresh(current => current + 1);
      setNotice(`${shortId(ticket.id)} moved to ${labels[ticket.status].toLowerCase()}.`);
    } catch (error) { setDetailError(error.message); }
    finally { setChanging(false); }
  }
  const summary = data?.summary ?? { open: 0, in_progress: 0, resolved: 0 };

  return <div className="workspace">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark">s<span>·</span></span><span>supportdesk</span></div>
      <div className="workspace-name"><span className="workspace-icon">N</span><div>Nero's workspace<small>Personal portfolio</small></div></div>
      <p className="nav-label">WORKSPACE</p>
      <button className="nav-current" onClick={() => { clearFilters(); setSelected(null); }}><span aria-hidden="true">▤</span> Requests <span className="nav-count">{Object.values(summary).reduce((a, b) => a + b, 0)}</span></button>
      <div className="sidebar-note"><span className="note-symbol" aria-hidden="true">↗</span><h3>Small requests.<br />Clear progress.</h3><p>One place to follow an issue from the first question to the final answer.</p></div>
      <div className="sidebar-footer"><span className="online-dot" /> Local demo <small>Synthetic data only</small></div>
    </aside>
    <main>
      <header className="topbar"><span>Workspace <span className="separator">/</span> <strong>Requests</strong></span><span className="demo-tag">PORTFOLIO EDITION</span></header>
      <div className="main-content">
        <div className="page-title"><div><p className="eyebrow">Keep things moving</p><h1>Request workspace</h1><p className="muted">A little structure. A lot less back-and-forth.</p></div>
          <button className="primary new-request" onClick={() => setCreating(true)}><span aria-hidden="true">＋</span> New request</button></div>
        <section className="summary-grid" aria-label="All requests by status">
          {Object.entries(labels).map(([key, label], index) => <button className={`summary-card ${key} ${filters.status === key ? 'active' : ''}`} key={key} onClick={() => filter('status', filters.status === key ? '' : key)} aria-pressed={filters.status === key}>
            <span className="card-label">{label}<span aria-hidden="true">{['↗', '◷', '✓'][index]}</span></span>
            <strong>{data ? summary[key] : '—'}</strong><small>{['Ready for a first look', 'Getting closer to an answer', 'Handled, with history kept'][index]}</small>
          </button>)}
        </section>
        <div className={`board-layout ${selected ? 'has-detail' : ''}`}>
          <section className="request-board" aria-labelledby="board-heading">
            <div className="board-heading"><div><h2 id="board-heading">All requests <span>{data?.total ?? '—'}</span></h2><p className="muted">Search, pick a request, and take the next step.</p></div>
              <button className="text-button" disabled={changing} onClick={() => { setRefresh(v => v + 1); setNotice('Workspace refreshed.'); }}>↻ Refresh</button></div>
            <div className="filters"><form className="search-form" role="search" onSubmit={event => { event.preventDefault(); filter('q', search); }}>
              <input aria-label="Search requests" maxLength={80} placeholder="Search title or requester…" value={search} onChange={event => setSearch(event.target.value)} /><button className="search-button" aria-label="Run search">Search</button></form>
              <select aria-label="Filter by status" value={filters.status} onChange={event => filter('status', event.target.value)}><option value="">All statuses</option>{Object.entries(labels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select>
              <select aria-label="Filter by priority" value={filters.priority} onChange={event => filter('priority', event.target.value)}><option value="">All priorities</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select>
            </div>
            {listError ? <div className="board-message"><p role="alert" className="error">{listError}</p><button className="secondary" onClick={() => setRefresh(v => v + 1)}>Try again</button></div>
              : loading ? <div className="board-message" role="status">Loading requests…</div>
              : !data?.items.length ? <div className="board-message"><span className="empty-symbol" aria-hidden="true">⌕</span><h3>No requests here yet</h3><p className="muted">Try another filter, or start a new request.</p><button className="secondary" onClick={clearFilters}>Clear filters</button></div>
              : <div className="table-scroll"><table><thead><tr><th>Request</th><th>Status</th><th>Priority</th></tr></thead><tbody>
                {data.items.map(ticket => <tr key={ticket.id} className={selected === ticket.id ? 'selected' : ''}><td><button className="ticket-link" disabled={changing} onClick={() => { setSelected(ticket.id); setNotice(''); }} aria-label={`Open ${ticket.title}`}><span className="ticket-id">{shortId(ticket.id)} <span>· {categories[ticket.category]}</span></span><strong>{ticket.title}</strong><small>{ticket.requesterName}<span> · {time(ticket.createdAt)}</span></small></button></td><td><Status value={ticket.status} /></td><td><span className={`priority ${ticket.priority}`}><span aria-hidden="true">●</span> {ticket.priority}</span></td></tr>)}
              </tbody></table></div>}
            <div className="pagination"><span>{loading ? 'Updating…' : `${data?.total ?? 0} matching requests`}<small> Times shown in Toronto</small></span><div><button className="page-button" aria-label="Previous page" disabled={loading || page <= 1} onClick={() => setPage(p => p - 1)}>←</button><span>{page} / {Math.max(1, data?.pages ?? 1)}</span><button className="page-button" aria-label="Next page" disabled={loading || page >= (data?.pages ?? 0)} onClick={() => setPage(p => p + 1)}>→</button></div></div>
          </section>
          {selected && <aside className="detail-panel" aria-label="Request details"><div className="detail-top"><span className="eyebrow">Request details</span><button className="icon-button" aria-label="Close request details" disabled={changing} onClick={() => setSelected(null)}>×</button></div>
            {detailLoading ? <p role="status">Loading details…</p> : <>
              {detailError && <p className="error" role="alert">{detailError}</p>}
              {detail && detail.id === selected && <><span className="ticket-id">{shortId(detail.id)}</span><h2>{detail.title}</h2><Status value={detail.status} />
                <dl><div><dt>Requester</dt><dd>{detail.requesterName}</dd></div><div><dt>Category</dt><dd>{categories[detail.category]}</dd></div><div><dt>Priority</dt><dd className={`priority ${detail.priority}`}>{detail.priority}</dd></div></dl>
                <h3>Description</h3><p className="description">{detail.description}</p>
                <h3>Next step</h3><div className="status-actions">{moves[detail.status].map(status => <button key={status} className={status === 'resolved' ? 'primary' : 'secondary'} disabled={changing} onClick={() => transition(status)}>{changing ? 'Saving…' : status === 'resolved' ? 'Resolve request' : status === 'in_progress' ? 'Start working' : 'Reopen request'}</button>)}
                  <button className="text-button" disabled={changing} onClick={() => setRefresh(v => v + 1)}>Refresh details</button></div>
                <h3 className="history-heading">Activity <span>{detail.history.length}</span></h3><ol className="timeline">{detail.history.map((event, index) => <li key={index}><span className="timeline-dot" /><strong>{event.from === null ? 'Request created' : `Moved to ${labels[event.to].toLowerCase()}`}</strong><time dateTime={event.at}>{time(event.at)}</time></li>)}</ol>
                <p className="revision">Revision {detail.version} · History saved with each change</p>
              </>}
            </>}
          </aside>}
        </div>
        <div className="notice" role="status" aria-live="polite">{notice}</div>
        <footer className="page-footer"><span>Built to make the next step clear.</span><span>Node.js · MongoDB · React</span></footer>
      </div>
    </main>
    {creating && <CreateDialog onClose={() => setCreating(false)} onCreated={ticket => { setCreating(false); clearFilters(); setSelected(ticket.id); setRefresh(v => v + 1); setNotice(`${shortId(ticket.id)} created.`); }} />}
  </div>;
}
