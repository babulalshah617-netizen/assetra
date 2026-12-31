import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Inbox, Loader2, RefreshCw, Search } from 'lucide-react';
import { formatDate } from '@/lib/format';

/* ---------- Page frame ---------- */

export function Page({ children, eyebrow, title, description, action }: { children: ReactNode; eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-wrap">
    <div className="page-heading">
      <div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>
      {action && <div className="heading-actions">{action}</div>}
    </div>
    {children}
    <p className="brand-footer">AVRON 360 <span>·</span> Developed by Pixel Pioneer TechX</p>
  </div>;
}

/* ---------- KPI card ---------- */

export function MetricCard({ icon: Icon, label, value, helper, tone = 'blue' }: { icon: typeof Inbox; label: string; value: string | number; helper?: string; tone?: 'blue' | 'green' | 'orange' | 'red' | 'slate' }) {
  return <div className="metric-card">
    <div className={`metric-icon metric-icon-${tone}`}><Icon size={18} /></div>
    <div className="metric-label">{label}</div>
    <div className="metric-value">{value}</div>
    {helper && <div className="metric-helper">{helper}</div>}
  </div>;
}

/* ---------- Status badge ---------- */

const badgeTones: Record<string, string> = {
  active: 'status-active', completed: 'status-active', 'in progress': 'status-blue',
  draft: 'status-draft', reported: 'status-draft', paused: 'status-draft', assigned: 'status-draft',
  critical: 'status-critical', poor: 'status-critical', overdue: 'status-critical',
  'waiting parts/vendor': 'status-warn', 'pending approval': 'status-warn', fair: 'status-warn', testing: 'status-warn',
};

export function StatusBadge({ value }: { value: string }) {
  const tone = badgeTones[value.toLowerCase()] ?? 'status-draft';
  return <span className={`status-badge ${tone}`}><span />{value}</span>;
}

/* ---------- Panel ---------- */

export function Panel({ title, kicker, actions, children, flush = false }: { title: string; kicker?: string; actions?: ReactNode; children: ReactNode; flush?: boolean }) {
  return <section className="panel">
    <div className="panel-header">
      <div>{kicker && <div className="panel-kicker">{kicker}</div>}<h3>{title}</h3></div>
      {actions && <div className="panel-actions">{actions}</div>}
    </div>
    <div className={flush ? '' : 'panel-body'}>{children}</div>
  </section>;
}

/* ---------- Empty / Loading / Error states ---------- */

export function EmptyState({ icon: Icon = Inbox, title, description }: { icon?: typeof Inbox; title: string; description: string }) {
  return <div className="large-empty">
    <div className="empty-illustration"><Icon size={28} /></div>
    <h3>{title}</h3><p>{description}</p>
  </div>;
}

export function LoadingState({ label = 'Loading live records' }: { label?: string }) {
  return <div className="large-empty compact-empty">
    <Loader2 className="loading-spinner-icon" size={28} />
    <h3>{label}</h3><p>Reading your protected workspace data.</p>
  </div>;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <div className="large-empty">
    <div className="empty-illustration error-illustration">!</div>
    <h3>Something went wrong</h3><p>{message}</p>
    {onRetry && <button className="button button-secondary" onClick={onRetry}><RefreshCw size={14} /> Try again</button>}
  </div>;
}

/* ---------- Data table: search, sort, pagination ---------- */

export type Column<T> = {
  key: string;
  header: string;
  render?: (row: T) => ReactNode;
  value?: (row: T) => string | number | null;
  sortable?: boolean;
};

export function DataTable<T extends { id: string }>({ rows, columns, search, onSearch, searchPlaceholder = 'Search records', pageSize = 10, toolbar, emptyTitle = 'No records found', emptyDescription = 'Adjust your filters or add records to see them here.' }: {
  rows: T[];
  columns: Column<T>[];
  search?: string;
  onSearch?: (value: string) => void;
  searchPlaceholder?: string;
  pageSize?: number;
  toolbar?: ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    let result = rows;
    if (search?.trim()) {
      const needle = search.trim().toLowerCase();
      result = result.filter((row) => columns.some((c) => {
        const raw = c.value ? c.value(row) : (row as Record<string, unknown>)[c.key];
        return String(raw ?? '').toLowerCase().includes(needle);
      }));
    }
    if (sortKey) {
      const column = columns.find((c) => c.key === sortKey);
      if (column) {
        result = [...result].sort((a, b) => {
          const av = column.value ? column.value(a) : (a as Record<string, unknown>)[sortKey];
          const bv = column.value ? column.value(b) : (b as Record<string, unknown>)[sortKey];
          if (av == null) return 1; if (bv == null) return -1;
          if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * sortDir;
          return String(av).localeCompare(String(bv)) * sortDir;
        });
      }
    }
    return result;
  }, [rows, columns, search, sortKey, sortDir]);

  useEffect(() => { setPage(1); }, [search, rows.length, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (key: string) => {
    if (sortKey === key) setSortDir((d) => (d === 1 ? -1 : 1));
    else { setSortKey(key); setSortDir(1); }
  };

  return <div className="datatable">
    {(onSearch || toolbar) && (
      <div className="datatable-toolbar">
        {onSearch && <label className="table-search"><Search size={14} /><input value={search} onChange={(e) => onSearch(e.target.value)} placeholder={searchPlaceholder} /></label>}
        <div className="table-actions">{toolbar}</div>
      </div>
    )}
    {pageRows.length === 0
      ? <EmptyState title={emptyTitle} description={emptyDescription} />
      : <div className="asset-table-wrap">
        <table className="asset-table">
          <thead><tr>
            {columns.map((c) => <th key={c.key}>
              {c.sortable === false ? c.header : (
                <button className="th-sort" onClick={() => toggleSort(c.key)}>
                  {c.header}
                  {sortKey === c.key ? (sortDir === 1 ? <ArrowUp size={11} /> : <ArrowDown size={11} />) : null}
                </button>
              )}
            </th>)}
          </tr></thead>
          <tbody>
            {pageRows.map((row) => <tr key={row.id}>{columns.map((c) => <td key={c.key}>{c.render ? c.render(row) : (c.value ? c.value(row) : String((row as Record<string, unknown>)[c.key] ?? '—'))}</td>)}</tr>)}
          </tbody>
        </table>
      </div>}
    {filtered.length > 0 && (
      <div className="datatable-footer">
        <span>Showing {Math.min(filtered.length, (safePage - 1) * pageSize + 1)}–{Math.min(safePage * pageSize, filtered.length)} of {filtered.length}</span>
        <div className="pager">
          <button disabled={safePage <= 1} onClick={() => setPage(safePage - 1)} aria-label="Previous page"><ChevronLeft size={15} /></button>
          <span>Page {safePage} of {totalPages}</span>
          <button disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)} aria-label="Next page"><ChevronRight size={15} /></button>
        </div>
      </div>
    )}
  </div>;
}

/* ---------- Confirmation dialog ---------- */

export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', busy = false, onConfirm, onClose }: {
  open: boolean; title: string; message: string; confirmLabel?: string; busy?: boolean;
  onConfirm: () => void; onClose: () => void;
}) {
  if (!open) return null;
  return <div className="modal-backdrop" role="dialog" aria-modal="true">
    <div className="modal-card confirm-card">
      <div className="modal-header"><div><div className="panel-kicker">Please confirm</div><h2>{title}</h2><p>{message}</p></div></div>
      <div className="modal-actions">
        <button className="button button-secondary" onClick={onClose}>Cancel</button>
        <button className="button button-primary" disabled={busy} onClick={onConfirm}>{busy ? 'Working…' : confirmLabel}</button>
      </div>
    </div>
  </div>;
}

/* ---------- helpers for filter rows ---------- */

export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="filter-bar">{children}</div>;
}

export function SelectFilter({ label, value, onChange, options, allLabel }: {
  label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; allLabel: string;
}) {
  return <label className="filter-select">
    <span>{label}</span>
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{allLabel}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  </label>;
}

export function DateRangeFilter({ start, end, onStart, onEnd }: { start: string; end: string; onStart: (v: string) => void; onEnd: (v: string) => void }) {
  return <div className="filter-dates">
    <label className="filter-select"><span>From</span><input type="date" value={start} onChange={(e) => onStart(e.target.value)} /></label>
    <label className="filter-select"><span>To</span><input type="date" value={end} onChange={(e) => onEnd(e.target.value)} /></label>
  </div>;
}

export function dateInRange(value: string | null | undefined, start: string, end: string): boolean {
  if (!value) return !start && !end;
  const date = value.slice(0, 10);
  if (start && date < start) return false;
  if (end && date > end) return false;
  return true;
}

export const displayDate = (v: string | null | undefined) => (v ? formatDate(v) : '—');
