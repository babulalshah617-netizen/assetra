import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity, ArrowLeftRight, ArrowRight, BarChart3, Bell, Building2, CalendarClock, ClipboardCheck,
  Container, FileBarChart, FileText, LayoutDashboard, LogOut, Menu, Package, PackageSearch,
  PieChart, Receipt, Settings as SettingsIcon, ShieldCheck, ShoppingCart, Trash2, Truck, Users, Wrench, X,
} from 'lucide-react';
import { AvronBrand, PartnerCredit } from '@/components/brand';
import { MetricCard, Page, Panel, EmptyState, LoadingState, ErrorState, DataTable, StatusBadge, displayDate } from '@/components/shared';
import { ExportMenu } from '@/components/export-menu';
import { useAuth } from '@/lib/auth';
import { formatCurrency } from '@/lib/format';
import { createAsset, type AssetInput } from '@/services/assets';
import { getDashboardData, listAssetsFiltered, listAuditLogs, listCategories, listExpenses, listProfiles, listReportDownloads, listSchedules, listWorkOrders, OPEN_WORK_ORDER_STATUSES } from '@/services/data';
import { listDepartments, listFacilities, type Department, type Facility } from '@/services/locations';
import type { Asset } from '@/services/assets';
import AuthPage from '@/pages/auth';
import RegistrationPage from '@/pages/registration';
import '@/App.css';

/* ================= Navigation ================= */

type NavEntry = { path: string; label: string; icon: typeof LayoutDashboard };
type NavGroup = { label: string; items: NavEntry[] };

const navigation: NavGroup[] = [
  { label: 'Overview', items: [{ path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }] },
  { label: 'Asset Management', items: [
    { path: '/assets', label: 'All Assets', icon: ClipboardCheck },
    { path: '/assets?tab=categories', label: 'Asset Categories', icon: Container },
    { path: '/assets?tab=register', label: 'Asset Register', icon: FileText },
    { path: '/transfers', label: 'Asset Transfers', icon: ArrowLeftRight },
    { path: '/inspections', label: 'Asset Inspections', icon: ClipboardCheck },
    { path: '/disposal', label: 'Asset Disposal', icon: Trash2 },
  ] },
  { label: 'Maintenance', items: [
    { path: '/maintenance', label: 'Work Orders', icon: Wrench },
    { path: '/maintenance?tab=pm', label: 'Preventive Maintenance', icon: CalendarClock },
    { path: '/maintenance?tab=corrective', label: 'Corrective Maintenance', icon: Wrench },
    { path: '/maintenance?tab=schedules', label: 'Maintenance Schedules', icon: CalendarClock },
    { path: '/maintenance?tab=expenses', label: 'Maintenance Expenses', icon: Receipt },
  ] },
  { label: 'Inventory & Procurement', items: [
    { path: '/inventory', label: 'Inventory', icon: Package },
    { path: '/inventory?tab=spares', label: 'Spare Parts', icon: PackageSearch },
    { path: '/vendors', label: 'Vendors', icon: Truck },
    { path: '/procurement', label: 'Purchase Requests', icon: ShoppingCart },
    { path: '/procurement?tab=orders', label: 'Purchase Orders', icon: ShoppingCart },
  ] },
  { label: 'Financial Management', items: [
    { path: '/finance', label: 'Asset Valuation', icon: BarChart3 },
    { path: '/finance?tab=expenses', label: 'Asset Expenses', icon: Receipt },
    { path: '/contracts', label: 'AMC / CMC Contracts', icon: FileText },
    { path: '/warranty', label: 'Warranty & Insurance', icon: ShieldCheck },
  ] },
  { label: 'Administration', items: [
    { path: '/locations', label: 'Facilities & Departments', icon: Building2 },
    { path: '/users', label: 'Users & Roles', icon: Users },
    { path: '/reports', label: 'Reports', icon: FileBarChart },
    { path: '/settings', label: 'Settings', icon: SettingsIcon },
    { path: '/audit', label: 'Audit Logs', icon: Activity },
  ] },
];

export default function App() {
  return <Routes>
    <Route path="/" element={<Navigate to="/dashboard" replace />} />
    <Route path="/login" element={<PublicOnly><AuthPage /></PublicOnly>} />
    <Route path="/register" element={<PublicOnly><RegistrationPage /></PublicOnly>} />
    <Route path="/change-password" element={<RequireAuth><ChangePasswordPage /></RequireAuth>} />
    <Route element={<RequireAuth><AppShell /></RequireAuth>}>
      <Route path="/dashboard" element={<DashboardPage />} />
      <Route path="/assets" element={<AssetsPage />} />
      <Route path="/maintenance" element={<MaintenancePage />} />
      <Route path="/reports" element={<ReportsCentrePage />} />
      <Route path="/locations" element={<LocationsPage />} />
      <Route path="/finance" element={<FinancePage />} />
      <Route path="/contracts" element={<ComingSoonPage title="AMC / CMC Contracts" icon={FileText} description="Contract coverage and renewal tracking will appear here as records are added." />} />
      <Route path="/warranty" element={<ComingSoonPage title="Warranty & Insurance" icon={ShieldCheck} description="Warranty and insurance coverage details will appear here as records are added." />} />
      <Route path="/transfers" element={<ComingSoonPage title="Asset Transfers" icon={ArrowLeftRight} description="Transfer records with approval trail will appear here." />} />
      <Route path="/inspections" element={<ComingSoonPage title="Asset Inspections" icon={ClipboardCheck} description="Inspection checklists and results will appear here." />} />
      <Route path="/disposal" element={<ComingSoonPage title="Asset Disposal" icon={Trash2} description="Disposal workflow records will appear here." />} />
      <Route path="/inventory" element={<ComingSoonPage title="Inventory" icon={Package} description="Spare parts and stock movement records will appear here." />} />
      <Route path="/vendors" element={<ComingSoonPage title="Vendors" icon={Truck} description="Vendor directory and transaction history will appear here." />} />
      <Route path="/procurement" element={<ComingSoonPage title="Procurement" icon={ShoppingCart} description="Purchase requests and orders will appear here." />} />
      <Route path="/users" element={<UsersPage />} />
      <Route path="/audit" element={<AuditPage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Route>
    <Route path="*" element={<NotFound />} />
  </Routes>;
}

function PublicOnly({ children }: { children: React.ReactNode }) { const { session, loading } = useAuth(); if (loading) return <Splash />; return session ? <Navigate to="/" replace /> : children; }
function RequireAuth({ children }: { children: React.ReactNode }) { const { session, loading, profile } = useAuth(); if (loading) return <Splash />; if (!session) return <Navigate to="/login" replace />; if (profile?.must_change_password && window.location.pathname !== '/change-password') return <Navigate to="/change-password" replace />; return children; }
function Splash() { return <div className="app-splash"><AvronBrand /><div className="splash-line"><span /></div></div>; }
function NotFound() { return <div className="standalone-message"><AvronBrand /><h1>That page is not available.</h1><p>Return to your AVRON 360 workspace and continue where you left off.</p><Link className="button button-primary" to="/dashboard">Open workspace <ArrowRight size={16} /></Link></div>; }

/* ================= Shell ================= */

function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('avron-theme') === 'dark');
  const { profile, signOut } = useAuth();
  useEffect(() => { document.documentElement.classList.toggle('dark', darkMode); localStorage.setItem('avron-theme', darkMode ? 'dark' : 'light'); }, [darkMode]);

  return <div className={`app-shell ${collapsed ? 'shell-collapsed' : ''}`}>
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''} ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <div className="sidebar-top">
        <div className="sidebar-brand-row">
          <AvronBrand compact={collapsed} />
          <button className="icon-button sidebar-close" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X size={18} /></button>
        </div>
        <button className="collapse-toggle" onClick={() => setCollapsed((v) => !v)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
          {collapsed ? <ArrowRight size={14} /> : <X size={0} />} {!collapsed && <span>Collapse</span>}
        </button>
      </div>
      <nav className="sidebar-nav" aria-label="Primary navigation">
        {navigation.map((group) => <div key={group.label}>
          <div className="nav-section-label nav-section-spaced">{collapsed ? '·' : group.label}</div>
          {group.items.map(({ path, label, icon: Icon }) => <NavLink key={path} to={path} onClick={() => setMobileOpen(false)} className={({ isActive }) => `nav-item ${isActive && location.pathname === path.split('?')[0] ? 'nav-item-active' : ''}`}><Icon size={17} /><span>{label}</span></NavLink>)}
        </div>)}
      </nav>
      <div className="sidebar-bottom">
        <PartnerCredit />
        <div className="sidebar-user">
          <div className="avatar avatar-small">{profile?.full_name?.slice(0, 2).toUpperCase() ?? 'AV'}</div>
          <div className="sidebar-user-info"><strong>{profile?.full_name ?? 'Signed-in user'}</strong><span>{profile ? roleLabel(profile.role) : 'Workspace user'}</span></div>
          <button className="icon-button sidebar-logout" onClick={signOut} aria-label="Sign out"><LogOut size={16} /></button>
        </div>
      </div>
    </aside>
    {mobileOpen && <button className="mobile-overlay" onClick={() => setMobileOpen(false)} aria-label="Close navigation overlay" />}
    <main className="main-content"><Topbar onMenu={() => setMobileOpen(true)} darkMode={darkMode} onToggleTheme={() => setDarkMode((v) => !v)} /><Outlet /></main>
  </div>;
}

function Topbar({ onMenu, darkMode, onToggleTheme }: { onMenu: () => void; darkMode: boolean; onToggleTheme: () => void }) {
  const location = useLocation();
  const current = navigation.flatMap((g) => g.items).find((item) => location.pathname.startsWith(item.path.split('?')[0]));
  return <header className="topbar">
    <div className="topbar-leading">
      <button className="icon-button mobile-menu" onClick={onMenu} aria-label="Open navigation"><Menu size={20} /></button>
      <div className="breadcrumb"><span>AVRON 360</span><span className="breadcrumb-slash">/</span><strong>{current?.label ?? 'Workspace'}</strong></div>
    </div>
    <div className="topbar-actions">
      <button className="icon-button" onClick={() => { window.location.reload(); }} aria-label="Refresh data"><Bell size={0} /><Activity size={17} /></button>
      <button className="theme-button" onClick={onToggleTheme} aria-label="Toggle theme">{darkMode ? 'Light mode' : 'Dark mode'}</button>
      <div className="topbar-divider" />
      <ProfileChip />
    </div>
  </header>;
}

function ProfileChip() {
  const { profile } = useAuth();
  return <div className="profile-button">
    <div className="avatar">{profile?.full_name?.slice(0, 2).toUpperCase() ?? 'AV'}</div>
    <span>{profile?.full_name ?? 'Profile'}</span>
  </div>;
}

/* ================= Dashboard ================= */

function DashboardPage() {
  const [data, setData] = useState<Awaited<ReturnType<typeof getDashboardData>> | null>(null);
  const [error, setError] = useState('');
  const load = () => { setError(''); getDashboardData().then(setData).catch(() => setError('Could not load workspace analytics.')); };
  useEffect(load, []);

  if (error) return <Page eyebrow="Workspace overview" title="Dashboard" description="Live view of assets, maintenance and spend."><ErrorState message={error} onRetry={load} /></Page>;
  if (!data) return <Page eyebrow="Workspace overview" title="Dashboard" description="Loading analytics from your workspace."><LoadingState /></Page>;

  const t = data.totals;
  return <Page eyebrow="Workspace overview" title="Executive dashboard" description="Live figures calculated directly from your database records."
    action={<ExportMenu rows={dashboardRows(data)} meta={{ title: 'Executive Dashboard Report', subtitle: 'AVRON 360 analytics snapshot', totals: [
      { label: 'Total assets', value: String(t.totalAssets) }, { label: 'Active', value: String(t.activeAssets) },
      { label: 'Acquisition value', value: formatCurrency(t.acquisitionValue) }, { label: 'Annual maintenance cost', value: formatCurrency(t.annualMaintenanceCost) },
    ] }} />}>
    <div className="dashboard-stack">
      <div className="metric-grid">
        <MetricCard icon={ClipboardCheck} label="Total Assets" value={t.totalAssets} helper="All non-archived records" />
        <MetricCard icon={ShieldCheck} label="Active Assets" value={t.activeAssets} helper="Currently in service" tone="green" />
        <MetricCard icon={Wrench} label="Under Maintenance" value={t.underMaintenance} helper="Assets with open work orders" tone="orange" />
        <MetricCard icon={Activity} label="Critical Assets" value={t.criticalAssets} helper="Criticality marked Critical" tone="red" />
        <MetricCard icon={Wrench} label="Pending Work Orders" value={t.pendingWorkOrders} helper="Not completed or cancelled" tone="orange" />
        <MetricCard icon={CalendarClock} label="Upcoming PM" value={t.upcomingPM} helper="Due in the next 30 days" />
        <MetricCard icon={PieChart} label="Acquisition Value" value={formatCurrency(t.acquisitionValue)} helper="Sum of purchase expenses" tone="slate" />
        <MetricCard icon={Receipt} label="Annual Maintenance Cost" value={formatCurrency(t.annualMaintenanceCost)} helper="Last 12 months" tone="slate" />
      </div>
      <div className="content-grid">
        <Panel title="Asset distribution by category" kicker="Analytics" flush>
          <DistributionTable rows={data.byCategory} />
        </Panel>
        <Panel title="Asset distribution by facility" kicker="Analytics" flush>
          <DistributionTable rows={data.byFacility} />
        </Panel>
      </div>
      <div className="content-grid">
        <Panel title="Work order status" kicker="Maintenance" flush>
          <DistributionTable rows={data.workOrderStatus} />
        </Panel>
        <Panel title="Monthly maintenance expenditure" kicker="Finance" flush>
          <SpendTable rows={data.monthlySpend} />
        </Panel>
      </div>
      <div className="content-grid">
        <Panel title="Preventive vs corrective (last 6 months)" kicker="Maintenance" flush>
          <PmTable rows={data.pmVsCorrective} />
        </Panel>
        <Panel title="Critical alerts" kicker="Attention">
          <div className="record-list">
            {data.upcomingSchedules.length === 0 && data.recentWorkOrders.length === 0 && <EmptyState title="All clear" description="No pending maintenance or open work orders right now." />}
            {data.upcomingSchedules.map((s) => <div className="record-row" key={s.id}>
              <div><strong>{s.asset?.name ?? 'Asset'} — PM due</strong><span>Due {displayDate(s.next_due_date)} · {s.frequency}</span></div>
              <StatusBadge value={s.next_due_date && s.next_due_date < new Date().toISOString().slice(0, 10) ? 'Overdue' : 'Scheduled'} />
            </div>)}
            {data.recentWorkOrders.filter((w) => w.priority === 'Critical').map((w) => <div className="record-row" key={w.id}>
              <div><strong>{w.work_order_code}</strong><span>{w.title}</span></div>
              <StatusBadge value={w.status} />
            </div>)}
          </div>
        </Panel>
      </div>
      <div className="content-grid">
        <Panel title="Recent work orders" kicker="Maintenance" actions={<Link className="text-button" to="/maintenance">View all</Link>} flush>
          {data.recentWorkOrders.length === 0 ? <EmptyState title="No open work orders" description="Corrective records will appear here as they are reported." /> : <div className="record-list">
            {data.recentWorkOrders.map((wo) => <div className="record-row" key={wo.id}>
              <div><strong>{wo.work_order_code}</strong><span>{wo.title} · {wo.asset?.name}</span></div>
              <StatusBadge value={wo.status} />
            </div>)}
          </div>}
        </Panel>
        <Panel title="Recent activity" kicker="Workspace" flush>
          {data.recentActivity.length === 0 ? <EmptyState title="No activity yet" description="Asset and expense actions will appear here." /> : <div className="record-list">
            {data.recentActivity.map((a, i) => <div className="record-row" key={i}>
              <div><strong>{a.label}</strong><span>{a.detail}</span></div>
              <span className="record-date">{displayDate(a.at)}</span>
            </div>)}
          </div>}
        </Panel>
      </div>
    </div>
  </Page>;
}

function DistributionTable({ rows }: { rows: { name: string; count: number }[] }) {
  const total = rows.reduce((s, r) => s + r.count, 0) || 1;
  return <div className="dist-list">{rows.length === 0 ? <EmptyState title="No data yet" description="Records will appear here as they are added." /> : rows.map((r) => <div className="dist-row" key={r.name}>
    <span className="dist-name">{r.name}</span>
    <div className="dist-bar"><span style={{ width: `${Math.round((r.count / total) * 100)}%` }} /></div>
    <strong>{r.count}</strong>
  </div>)}</div>;
}

function SpendTable({ rows }: { rows: { month: string; amount: number }[] }) {
  const max = Math.max(...rows.map((r) => r.amount), 1);
  return <div className="dist-list">{rows.map((r) => <div className="dist-row" key={r.month}>
    <span className="dist-name">{r.month}</span>
    <div className="dist-bar"><span style={{ width: `${Math.round((r.amount / max) * 100)}%` }} /></div>
    <strong>{formatCurrency(r.amount)}</strong>
  </div>)}</div>;
}

function PmTable({ rows }: { rows: { month: string; preventive: number; corrective: number }[] }) {
  return <table className="mini-table"><thead><tr><th>Month</th><th>Preventive schedules</th><th>Corrective work orders</th></tr></thead>
    <tbody>{rows.map((r) => <tr key={r.month}><td>{r.month}</td><td>{r.preventive}</td><td>{r.corrective}</td></tr>)}</tbody></table>;
}

function dashboardRows(data: Awaited<ReturnType<typeof getDashboardData>>) {
  return [
    { Metric: 'Total assets', Value: data.totals.totalAssets },
    { Metric: 'Active assets', Value: data.totals.activeAssets },
    { Metric: 'Under maintenance', Value: data.totals.underMaintenance },
    { Metric: 'Critical assets', Value: data.totals.criticalAssets },
    { Metric: 'Pending work orders', Value: data.totals.pendingWorkOrders },
    { Metric: 'Upcoming PM (30 days)', Value: data.totals.upcomingPM },
    { Metric: 'Acquisition value (INR)', Value: data.totals.acquisitionValue },
    { Metric: 'Annual maintenance cost (INR)', Value: data.totals.annualMaintenanceCost },
    ...data.byCategory.map((c) => ({ Metric: `Category: ${c.name}`, Value: c.count })),
    ...data.byFacility.map((f) => ({ Metric: `Facility: ${f.name}`, Value: f.count })),
  ];
}

/* ================= Assets ================= */

function AssetsPage() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string; code: string }[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [facilityId, setFacilityId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [criticality, setCriticality] = useState('');
  const [formOpen, setFormOpen] = useState(false);

  const load = () => {
    setLoading(true); setError('');
    Promise.all([listAssetsFiltered(), listCategories(), listFacilities(), listDepartments()])
      .then(([a, c, f, d]) => { setAssets(a); setCategories(c); setFacilities(f); setDepartments(d); })
      .catch(() => setError('Could not load assets.'))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const filtered = useMemo(() => assets.filter((a) => {
    if (facilityId && a.facility_id !== facilityId) return false;
    if (departmentId && a.department_id !== departmentId) return false;
    if (categoryId && a.category_id !== categoryId) return false;
    if (criticality && a.criticality !== criticality) return false;
    return true;
  }), [assets, facilityId, departmentId, categoryId, criticality]);

  const categoryName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? '—';
  const facilityName = (id: string | null) => facilities.find((f) => f.id === id)?.name ?? '—';
  const departmentName = (id: string | null) => departments.find((d) => d.id === id)?.name ?? '—';

  const exportRows = filtered.map((a) => ({
    'Asset Code': a.asset_code, Name: a.name, Category: categoryName(a.category_id), Manufacturer: a.manufacturer ?? '', Model: a.model_number ?? '',
    'Serial Number': a.serial_number ?? '', Facility: facilityName(a.facility_id), Department: departmentName(a.department_id),
    Location: a.location_text ?? '', Condition: a.condition, Criticality: a.criticality, Status: a.record_state,
    'Maintenance Frequency': a.maintenance_frequency ?? '', 'Installation Date': displayDate(a.installation_date), 'Next Maintenance': displayDate(a.next_maintenance_date),
  }));

  return <Page eyebrow="Asset Management" title="All assets" description="A complete, filterable register of every equipment record in your workspace."
    action={<div className="heading-actions"><ExportMenu rows={exportRows} meta={{ title: 'Asset Register', facility: facilityName(facilityId || null), department: departmentName(departmentId || null), filters: [criticality && `Criticality: ${criticality}`, categoryId && `Category: ${categoryName(categoryId)}`].filter(Boolean) as string[] }} /><button className="button button-primary" onClick={() => setFormOpen(true)}>+ Add asset</button></div>}>
    {error ? <ErrorState message={error} onRetry={load} /> : loading ? <LoadingState /> : <Panel title={`${filtered.length} asset${filtered.length === 1 ? '' : 's'}`} kicker="Live records">
      <div className="filter-bar">
        <input className="table-search" placeholder="Search assets" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select value={facilityId} onChange={(e) => setFacilityId(e.target.value)}><option value="">All facilities</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
        <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}><option value="">All departments</option>{departments.filter((d) => !facilityId || d.facility_id === facilityId).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}><option value="">All categories</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select value={criticality} onChange={(e) => setCriticality(e.target.value)}><option value="">All criticality</option>{['Low', 'Medium', 'High', 'Critical'].map((c) => <option key={c}>{c}</option>)}</select>
      </div>
      <DataTable rows={filtered} search={search} onSearch={setSearch} searchPlaceholder="Filter within results"
        emptyTitle="No assets match" emptyDescription="Adjust your filters or add a new asset record."
        columns={[
          { key: 'asset_code', header: 'Asset Code' },
          { key: 'name', header: 'Name', render: (a) => <div><strong>{a.name}</strong><br /><small className="muted-cell">{a.serial_number ?? ''}</small></div> },
          { key: 'category', header: 'Category', value: (a) => categoryName(a.category_id) },
          { key: 'facility', header: 'Facility', value: (a) => facilityName(a.facility_id) },
          { key: 'department', header: 'Department', value: (a) => departmentName(a.department_id) },
          { key: 'location_text', header: 'Location' },
          { key: 'criticality', header: 'Criticality' },
          { key: 'condition', header: 'Condition' },
          { key: 'record_state', header: 'Status', render: (a) => <StatusBadge value={a.record_state} /> },
          { key: 'next_maintenance_date', header: 'Next Maintenance', value: (a) => a.next_maintenance_date ?? '', render: (a) => displayDate(a.next_maintenance_date) },
        ]} />
    </Panel>}
    {formOpen && <AssetFormModal facilities={facilities} departments={departments} categories={categories} onClose={() => setFormOpen(false)} onSaved={() => { setFormOpen(false); load(); }} />}
  </Page>;
}

function AssetFormModal({ facilities, departments, categories, onClose, onSaved }: { facilities: Facility[]; departments: Department[]; categories: { id: string; name: string; code: string }[]; onClose: () => void; onSaved: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [facilityId, setFacilityId] = useState('');
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setSaving(true); setError('');
    const f = new FormData(e.currentTarget);
    const input: AssetInput = {
      name: String(f.get('name') ?? ''), category_id: String(f.get('category_id') ?? '') || null,
      manufacturer: String(f.get('manufacturer') ?? '') || null, model_number: String(f.get('model_number') ?? '') || null,
      serial_number: String(f.get('serial_number') ?? '') || null,
      facility_id: String(f.get('facility_id') ?? '') || null,
      department_id: String(f.get('department_id') ?? '') || null,
      location_text: String(f.get('location_text') ?? '') || null,
      condition: String(f.get('condition') ?? 'Good'), criticality: String(f.get('criticality') ?? 'Medium'),
      maintenance_frequency: String(f.get('maintenance_frequency') ?? '') || null,
      installation_date: String(f.get('installation_date') ?? '') || null,
      next_maintenance_date: String(f.get('next_maintenance_date') ?? '') || null,
    };
    try { await createAsset(input); onSaved(); } catch { setError('Could not save this asset. Check your access and required fields.'); } finally { setSaving(false); }
  };
  return <div className="modal-backdrop" role="dialog" aria-modal="true">
    <div className="modal-card">
      <div className="modal-header"><div><div className="panel-kicker">New equipment record</div><h2>Add an asset</h2></div><button className="icon-button" onClick={onClose} aria-label="Close">✕</button></div>
      <form onSubmit={submit}>
        <div className="form-grid">
          <label>Asset name<input name="name" required /></label>
          <label>Category<select name="category_id" defaultValue=""><option value="">Not set</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label>Manufacturer<input name="manufacturer" /></label>
          <label>Model number<input name="model_number" /></label>
          <label>Serial number<input name="serial_number" /></label>
          <label>Facility<select name="facility_id" value={facilityId} onChange={(e) => setFacilityId(e.target.value)}><option value="">Not set</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
          <label>Department<select name="department_id"><option value="">Not set</option>{departments.filter((d) => !facilityId || d.facility_id === facilityId).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
          <label>Location<input name="location_text" placeholder="Building · Floor · Room" /></label>
          <label>Condition<select name="condition" defaultValue="Good">{['New', 'Good', 'Fair', 'Poor', 'Critical'].map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>Criticality<select name="criticality" defaultValue="Medium">{['Low', 'Medium', 'High', 'Critical'].map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>Maintenance frequency<select name="maintenance_frequency" defaultValue=""><option value="">Not set</option>{['Monthly', 'Quarterly', 'Half-yearly', 'Yearly'].map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>Installation date<input type="date" name="installation_date" /></label>
          <label>Next service date<input type="date" name="next_maintenance_date" /></label>
        </div>
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>Cancel</button>
          <button className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save asset'}</button>
        </div>
      </form>
    </div>
  </div>;
}

/* ================= Maintenance ================= */

function MaintenancePage() {
  const [tab, setTab] = useState<'work-orders' | 'pm' | 'corrective' | 'schedules' | 'expenses'>('work-orders');
  const [workOrders, setWorkOrders] = useState<Awaited<ReturnType<typeof listWorkOrders>> | null>(null);
  const [schedules, setSchedules] = useState<Awaited<ReturnType<typeof listSchedules>> | null>(null);
  const [expenses, setExpenses] = useState<Awaited<ReturnType<typeof listExpenses>> | null>(null);
  const [error, setError] = useState('');

  const load = () => {
    setError('');
    Promise.all([listWorkOrders(), listSchedules(), listExpenses()])
      .then(([w, s, e]) => { setWorkOrders(w); setSchedules(s); setExpenses(e); })
      .catch(() => setError('Could not load maintenance records.'));
  };
  useEffect(load, []);

  const tabs: { key: typeof tab; label: string }[] = [
    { key: 'work-orders', label: 'Work Orders' }, { key: 'pm', label: 'Preventive' }, { key: 'corrective', label: 'Corrective' }, { key: 'schedules', label: 'Schedules' }, { key: 'expenses', label: 'Expenses' },
  ];

  if (error) return <Page eyebrow="Maintenance" title="Maintenance control" description=""><ErrorState message={error} onRetry={load} /></Page>;
  if (!workOrders || !schedules || !expenses) return <Page eyebrow="Maintenance" title="Maintenance control" description=""><LoadingState /></Page>;

  const open = workOrders.filter((w) => OPEN_WORK_ORDER_STATUSES.includes(w.status));
  const today = new Date().toISOString().slice(0, 10);

  return <Page eyebrow="Maintenance" title="Maintenance control" description="Work orders, preventive schedules, and maintenance spend — all from live records."
    action={<ExportMenu rows={tab === 'expenses' ? maintenanceExpenseRows(expenses) : tab === 'schedules' || tab === 'pm' ? scheduleRows(schedules) : workOrderRows(tab === 'corrective' ? workOrders.filter((w) => !OPEN_WORK_ORDER_STATUSES.includes(w.status)) : workOrders)}
      meta={{ title: tab === 'expenses' ? 'Maintenance Expenses' : tab === 'schedules' || tab === 'pm' ? 'Preventive Maintenance Schedules' : 'Work Orders Report' }} />}>
    <div className="metric-grid metric-grid-3">
      <MetricCard icon={Wrench} label="Open work orders" value={open.length} helper="Awaiting action" tone="orange" />
      <MetricCard icon={CalendarClock} label="PM schedules" value={schedules.length} helper="Total active schedules" />
      <MetricCard icon={Receipt} label="Maintenance spend" value={formatCurrency(expenses.filter((e) => ['Maintenance', 'AMC/CMC', 'Repair'].includes(e.expense_type)).reduce((s, e) => s + Number(e.amount), 0))} helper="All recorded" tone="slate" />
    </div>

    <div className="tab-row">{tabs.map((t) => <button key={t.key} className={`tab-button ${tab === t.key ? 'tab-active' : ''}`} onClick={() => setTab(t.key)}>{t.label}</button>)}</div>

    {tab === 'work-orders' && <WorkOrderTable rows={workOrders} />}
    {tab === 'corrective' && <WorkOrderTable rows={workOrders.filter((w) => !OPEN_WORK_ORDER_STATUSES.includes(w.status))} emptyTitle="No corrective records" />}
    {(tab === 'pm' || tab === 'schedules') && <ScheduleTable rows={schedules} today={today} />}
    {tab === 'expenses' && <ExpenseTable rows={expenses} />}
  </Page>;
}

function workOrderRows(rows: Awaited<ReturnType<typeof listWorkOrders>>) {
  return rows.map((w) => ({ 'Work Order': w.work_order_code, Asset: w.asset?.name ?? '', 'Asset Code': w.asset?.asset_code ?? '', Title: w.title, Priority: w.priority, Status: w.status, 'Due Date': displayDate(w.due_date), Completed: displayDate(w.completed_at) }));
}

function scheduleRows(rows: Awaited<ReturnType<typeof listSchedules>>) {
  return rows.map((s) => ({ Asset: s.asset?.name ?? '', 'Asset Code': s.asset?.asset_code ?? '', Frequency: s.frequency, 'Interval (days)': s.interval_days, 'Last Completed': displayDate(s.last_completed_date), 'Next Due': displayDate(s.next_due_date), Status: s.status }));
}

function maintenanceExpenseRows(rows: Awaited<ReturnType<typeof listExpenses>>) {
  return rows.filter((e) => ['Maintenance', 'AMC/CMC', 'Repair'].includes(e.expense_type)).map((e) => ({ Asset: e.asset?.name ?? '', 'Asset Code': e.asset?.asset_code ?? '', Type: e.expense_type, Amount: Number(e.amount), Date: displayDate(e.expense_date) }));
}

function WorkOrderTable({ rows, emptyTitle = 'No work orders' }: { rows: Awaited<ReturnType<typeof listWorkOrders>>; emptyTitle?: string }) {
  const [search, setSearch] = useState('');
  return <Panel title={`${rows.length} work order${rows.length === 1 ? '' : 's'}`} kicker="Live records">
    <DataTable rows={rows} search={search} onSearch={setSearch} searchPlaceholder="Search work orders" emptyTitle={emptyTitle} emptyDescription="Corrective maintenance records will appear here as they are reported."
      columns={[
        { key: 'work_order_code', header: 'Work Order' },
        { key: 'title', header: 'Title' },
        { key: 'asset', header: 'Asset', value: (w) => w.asset?.name ?? '' },
        { key: 'priority', header: 'Priority' },
        { key: 'status', header: 'Status', render: (w) => <StatusBadge value={w.status} /> },
        { key: 'due_date', header: 'Due', value: (w) => w.due_date ?? '', render: (w) => displayDate(w.due_date) },
        { key: 'completed_at', header: 'Completed', value: (w) => w.completed_at ?? '', render: (w) => displayDate(w.completed_at) },
      ]} />
  </Panel>;
}

function ScheduleTable({ rows, today }: { rows: Awaited<ReturnType<typeof listSchedules>>; today: string }) {
  const [search, setSearch] = useState('');
  return <Panel title={`${rows.length} schedule${rows.length === 1 ? '' : 's'}`} kicker="Preventive maintenance">
    <DataTable rows={rows} search={search} onSearch={setSearch} searchPlaceholder="Search schedules" emptyTitle="No schedules yet" emptyDescription="Preventive schedules will appear here once created for your assets."
      columns={[
        { key: 'asset', header: 'Asset', value: (s) => s.asset?.name ?? '' },
        { key: 'frequency', header: 'Frequency' },
        { key: 'interval_days', header: 'Interval (days)' },
        { key: 'last_completed_date', header: 'Last Completed', value: (s) => s.last_completed_date ?? '', render: (s) => displayDate(s.last_completed_date) },
        { key: 'next_due_date', header: 'Next Due', value: (s) => s.next_due_date ?? '', render: (s) => displayDate(s.next_due_date) },
        { key: 'health', header: 'Health', value: (s) => (s.next_due_date && s.next_due_date < today ? 'Overdue' : 'On track'), render: (s) => <StatusBadge value={s.next_due_date && s.next_due_date < today ? 'Overdue' : 'On track'} /> },
      ]} />
  </Panel>;
}

function ExpenseTable({ rows }: { rows: Awaited<ReturnType<typeof listExpenses>> }) {
  const [search, setSearch] = useState('');
  return <Panel title={`${rows.length} expense record${rows.length === 1 ? '' : 's'}`} kicker="Maintenance & asset expenses">
    <DataTable rows={rows} search={search} onSearch={setSearch} searchPlaceholder="Search expenses" emptyTitle="No expense records" emptyDescription="Asset expenses will appear here as they are recorded."
      columns={[
        { key: 'asset', header: 'Asset', value: (e) => e.asset?.name ?? '' },
        { key: 'expense_type', header: 'Type' },
        { key: 'amount', header: 'Amount (INR)', value: (e) => Number(e.amount), render: (e) => formatCurrency(Number(e.amount)) },
        { key: 'expense_date', header: 'Date', value: (e) => e.expense_date, render: (e) => displayDate(e.expense_date) },
      ]} />
  </Panel>;
}

/* ================= Finance ================= */

function FinancePage() {
  const [expenses, setExpenses] = useState<Awaited<ReturnType<typeof listExpenses>> | null>(null);
  const [error, setError] = useState('');
  const load = () => { setError(''); listExpenses().then(setExpenses).catch(() => setError('Could not load financial data.')); };
  useEffect(load, []);

  if (error) return <Page eyebrow="Financial Management" title="Financial intelligence" description=""><ErrorState message={error} onRetry={load} /></Page>;
  if (!expenses) return <Page eyebrow="Financial Management" title="Financial intelligence" description=""><LoadingState /></Page>;

  const total = (type: string) => expenses.filter((e) => e.expense_type === type).reduce((s, e) => s + Number(e.amount), 0);
  const acquisition = total('Purchase');
  const maintenance = total('Maintenance') + total('Repair');
  const amc = total('AMC/CMC');
  const other = total('Other') + total('Calibration');

  const exportRows = expenses.map((e) => ({ Asset: e.asset?.name ?? '', 'Asset Code': e.asset?.asset_code ?? '', Type: e.expense_type, Amount: Number(e.amount), Date: e.expense_date }));

  return <Page eyebrow="Financial Management" title="Financial intelligence" description="Lifecycle cost view built from recorded expenses — acquisition, maintenance, contracts and more."
    action={<ExportMenu rows={exportRows} meta={{ title: 'Financial Expense Report', totals: [{ label: 'Acquisition', value: formatCurrency(acquisition) }, { label: 'Maintenance', value: formatCurrency(maintenance) }, { label: 'AMC/CMC', value: formatCurrency(amc) }] }} />}>
    <div className="metric-grid">
      <MetricCard icon={PieChart} label="Acquisition Cost" value={formatCurrency(acquisition)} helper="All purchase records" />
      <MetricCard icon={Wrench} label="Maintenance & Repairs" value={formatCurrency(maintenance)} helper="All recorded" tone="orange" />
      <MetricCard icon={FileText} label="AMC / CMC" value={formatCurrency(amc)} helper="Contract expenses" tone="green" />
      <MetricCard icon={Receipt} label="Insurance, Calibration & Other" value={formatCurrency(other)} helper="All recorded" tone="slate" />
    </div>
    <Panel title="All asset expenses" kicker="Live records">
      <ExpenseTable rows={expenses} />
    </Panel>
  </Page>;
}

/* ================= Locations ================= */

function LocationsPage() {
  const [facilities, setFacilities] = useState<Facility[] | null>(null);
  const [departments, setDepartments] = useState<Department[] | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const load = () => Promise.all([listFacilities(), listDepartments(), listAssetsFiltered()]).then(([f, d, a]) => { setFacilities(f); setDepartments(d); setAssets(a); }).catch(() => undefined);
  useEffect(() => { void load(); }, []);

  if (!facilities || !departments) return <Page eyebrow="Administration" title="Facilities & departments" description=""><LoadingState /></Page>;

  const exportRows = facilities.flatMap((f) => departments.filter((d) => d.facility_id === f.id).map((d) => ({
    Facility: f.name, 'Facility Code': f.code, Department: d.name, 'Department Code': d.code, 'Department Status': d.status,
    'Assets in Department': assets.filter((a) => a.department_id === d.id).length,
  })));

  return <Page eyebrow="Administration" title="Facilities & departments" description="The facility and department hierarchy used across the platform, with live asset counts."
    action={<ExportMenu rows={exportRows} meta={{ title: 'Facilities & Departments Report' }} />}>
    <div className="metric-grid metric-grid-2">
      <MetricCard icon={Building2} label="Facilities" value={facilities.length} helper="Active locations" />
      <MetricCard icon={Users} label="Departments" value={departments.length} helper="Across facilities" tone="green" />
    </div>
    {facilities.length === 0 ? <Panel title="No locations yet" kicker="Directory"><EmptyState icon={Building2} title="No facilities added" description="Create your first facility to begin organising assets by location." /></Panel> : facilities.map((f) => <Panel key={f.id} title={f.name} kicker={`${f.code} · ${f.status}`} actions={<span className="muted-cell">{departments.filter((d) => d.facility_id === f.id).length} departments</span>} flush>
      <div className="location-list">
        {departments.filter((d) => d.facility_id === f.id).map((d) => <div className="location-row" key={d.id}>
          <div className="location-row-icon"><Building2 size={15} /></div>
          <div><strong>{d.name}</strong><span>{d.code} · {assets.filter((a) => a.department_id === d.id).length} assets</span></div>
          <StatusBadge value={d.status} />
        </div>)}
        {departments.filter((d) => d.facility_id === f.id).length === 0 && <EmptyState title="No departments" description="No departments are linked to this facility yet." />}
      </div>
    </Panel>)}
  </Page>;
}

/* ================= Users ================= */

function UsersPage() {
  const [profiles, setProfiles] = useState<Awaited<ReturnType<typeof listProfiles>> | null>(null);
  const [error, setError] = useState('');
  const load = () => { setError(''); listProfiles().then(setProfiles).catch(() => setError('Could not load user records.')); };
  useEffect(load, []);

  if (error) return <Page eyebrow="Administration" title="Users & roles" description=""><ErrorState message={error} onRetry={load} /></Page>;
  if (!profiles) return <Page eyebrow="Administration" title="Users & roles" description=""><LoadingState /></Page>;

  const exportRows = profiles.map((p) => ({ 'User ID': p.user_code, Name: p.full_name, Email: p.email ?? '', Designation: p.designation ?? '', Role: roleLabel(p.role), 'Account Type': p.account_type, Status: p.status, 'Joined': displayDate(p.created_at) }));

  return <Page eyebrow="Administration" title="Users & roles" description="Everyone with access to this workspace, as recorded in your database."
    action={<ExportMenu rows={exportRows} meta={{ title: 'User Access Report' }} />}>
    <Panel title={`${profiles.length} user${profiles.length === 1 ? '' : 's'}`} kicker="Access directory">
      <DataTable rows={profiles} emptyTitle="No user records" emptyDescription="User profiles will appear here as accounts are created."
        columns={[
          { key: 'user_code', header: 'User ID' },
          { key: 'full_name', header: 'Name' },
          { key: 'email', header: 'Email' },
          { key: 'role', header: 'Role' },
          { key: 'account_type', header: 'Account Type' },
          { key: 'status', header: 'Status', render: (p) => <StatusBadge value={p.status} /> },
        ]} />
    </Panel>
  </Page>;
}

/* ================= Audit ================= */

function AuditPage() {
  const [logs, setLogs] = useState<Awaited<ReturnType<typeof listAuditLogs>> | null>(null);
  const [error, setError] = useState('');
  const load = () => { setError(''); listAuditLogs().then(setLogs).catch(() => setError('Could not load audit logs.')); };
  useEffect(load, []);

  if (error) return <Page eyebrow="Administration" title="Audit logs" description=""><ErrorState message={error} onRetry={load} /></Page>;
  if (!logs) return <Page eyebrow="Administration" title="Audit logs" description=""><LoadingState /></Page>;

  const exportRows = logs.map((l) => ({ Time: l.created_at, Action: l.action, Entity: l.entity, 'Entity ID': l.entity_id ?? '', 'User ID': l.user_id ?? '' }));

  return <Page eyebrow="Administration" title="Audit logs" description="The append-only record of important changes, visible according to your permissions."
    action={<ExportMenu rows={exportRows} meta={{ title: 'Audit Log Report' }} />}>
    <Panel title={`${logs.length} entr${logs.length === 1 ? 'y' : 'ies'}`} kicker="Append-only record" flush>
      {logs.length === 0 ? <EmptyState icon={Activity} title="No audit entries" description="Important changes will be recorded here automatically." /> : <div className="asset-table-wrap">
        <table className="asset-table">
          <thead><tr><th>Time</th><th>Action</th><th>Entity</th><th>Entity ID</th></tr></thead>
          <tbody>{logs.slice(0, 100).map((l) => <tr key={l.id}><td>{new Date(l.created_at).toLocaleString('en-IN')}</td><td>{l.action}</td><td>{l.entity}</td><td className="muted-cell">{l.entity_id?.slice(0, 8) ?? '—'}</td></tr>)}</tbody>
        </table>
      </div>}
    </Panel>
  </Page>;
}

/* ================= Reports Centre ================= */

function ReportsCentrePage() {
  const [assets, setAssets] = useState<Asset[] | null>(null);
  const [workOrders, setWorkOrders] = useState<Awaited<ReturnType<typeof listWorkOrders>> | null>(null);
  const [schedules, setSchedules] = useState<Awaited<ReturnType<typeof listSchedules>> | null>(null);
  const [expenses, setExpenses] = useState<Awaited<ReturnType<typeof listExpenses>> | null>(null);
  const [downloads, setDownloads] = useState<Awaited<ReturnType<typeof listReportDownloads>> | null>(null);
  const [error, setError] = useState('');

  const load = () => {
    setError('');
    Promise.all([listAssetsFiltered(), listWorkOrders(), listSchedules(), listExpenses(), listReportDownloads()])
      .then(([a, w, s, e, d]) => { setAssets(a); setWorkOrders(w); setSchedules(s); setExpenses(e); setDownloads(d); })
      .catch(() => setError('Could not load report data.'));
  };
  useEffect(load, []);

  if (error) return <Page eyebrow="Reports" title="Reports & Downloads Centre" description=""><ErrorState message={error} onRetry={load} /></Page>;
  if (!assets || !workOrders || !schedules || !expenses || !downloads) return <Page eyebrow="Reports" title="Reports & Downloads Centre" description=""><LoadingState /></Page>;

  return <Page eyebrow="Reports" title="Reports & Downloads Centre" description="Generate and download permission-filtered reports from your live records.">
    <div className="report-grid">
      <ReportCard title="Asset register" description="Complete equipment records with location and status." rows={() => assets.map((a) => ({ 'Asset Code': a.asset_code, Name: a.name, Status: a.record_state, Criticality: a.criticality, Location: a.location_text ?? '' }))} meta={{ title: 'Asset Register' }} />
      <ReportCard title="Work orders" description="All corrective maintenance work orders and status." rows={() => workOrderRows(workOrders)} meta={{ title: 'Work Orders Report' }} />
      <ReportCard title="Preventive maintenance" description="All PM schedules with due dates." rows={() => scheduleRows(schedules)} meta={{ title: 'Preventive Maintenance Schedules' }} />
      <ReportCard title="Expenses & finance" description="Every recorded asset expense." rows={() => expenses.map((e) => ({ Asset: e.asset?.name ?? '', Type: e.expense_type, Amount: Number(e.amount), Date: e.expense_date }))} meta={{ title: 'Expense Report' }} />
    </div>
    <Panel title="Recently generated reports" kicker="Download history">
      {downloads.length === 0 ? <EmptyState icon={FileBarChart} title="No downloads yet" description="Generated reports will be listed here for quick reference." /> : <div className="record-list">
        {downloads.slice(0, 10).map((d) => <div className="record-row" key={d.id}>
          <div><strong>{d.report_name}</strong><span>{d.format} · {displayDate(d.created_at)}</span></div>
          <StatusBadge value="completed" />
        </div>)}
      </div>}
    </Panel>
  </Page>;
}

function ReportCard({ title, description, rows, meta }: { title: string; description: string; rows: () => Record<string, string | number | null>[]; meta: { title: string } }) {
  const [open, setOpen] = useState(false);
  return <article className="report-card">
    <div className="report-card-icon report-icon-blue"><FileBarChart size={18} /></div>
    <h3>{title}</h3>
    <p>{description}</p>
    <div className="report-actions">
      <button onClick={() => setOpen(true)}>Generate</button>
      <ExportMenu rows={rows()} meta={{ title: meta.title }} label="Download" />
    </div>
    {open && <div className="report-count">{rows().length} records ready to export.</div>}
  </article>;
}

/* ================= Settings / misc ================= */

function SettingsPage() {
  const { profile, signOut } = useAuth();
  return <Page eyebrow="Workspace settings" title="Your account" description="Profile and security details enforced by your database policies.">
    <div className="settings-grid">
      <section className="panel settings-main">
        <div className="panel-header"><div><div className="panel-kicker">Signed-in profile</div><h3>{profile?.full_name ?? 'Workspace user'}</h3></div></div>
        <div className="setting-row"><div><strong>User ID</strong><span>Your hospital login identifier.</span></div><strong>{profile?.user_code ?? '—'}</strong></div>
        <div className="setting-row"><div><strong>Role</strong><span>Access is enforced by the database.</span></div><strong>{profile ? roleLabel(profile.role) : '—'}</strong></div>
        <div className="setting-row"><div><strong>Email</strong><span>Internal account contact.</span></div><strong>{profile?.email ?? '—'}</strong></div>
        <div className="setting-row"><div><strong>Sign out</strong><span>End this session on this device.</span></div><button className="button button-secondary" onClick={signOut}><LogOut size={14} /> Sign out</button></div>
      </section>
    </div>
  </Page>;
}

function ComingSoonPage({ title, icon: Icon, description }: { title: string; icon: typeof FileText; description: string }) {
  return <Page eyebrow="Module" title={title} description={description}>
    <Panel title="No records yet" kicker="Module">
      <EmptyState icon={Icon} title="Records will appear here" description="This module reads directly from your database. Once records exist for this area, they will show with full search, filters and exports." />
    </Panel>
  </Page>;
}

function ChangePasswordPage() {
  const { refreshProfile, signOut } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 10 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) { setError('Use at least 10 characters with upper, lower, and a number.'); return; }
    if (password !== confirm) { setError('Passwords do not match.'); return; }
    setSaving(true);
    const { supabase } = await import('@/lib/supabase');
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) setError('Could not update your password.');
    else { await refreshProfile(); navigate('/dashboard', { replace: true }); }
    setSaving(false);
  };
  return <div className="standalone-message"><AvronBrand />
    <div className="auth-card password-card">
      <div className="auth-icon"><ShieldCheck size={19} /></div>
      <span className="eyebrow">First sign in</span><h2>Change your password</h2>
      <p>Set a private password before entering the workspace.</p>
      <form className="auth-fields" onSubmit={submit}>
        <label>New password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        <label>Confirm password<input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required /></label>
        {error && <div className="form-error">{error}</div>}
        <button className="auth-submit" disabled={saving}>{saving ? 'Updating…' : 'Update password'}<ArrowRight size={16} /></button>
      </form>
      <button className="text-button" onClick={signOut}>Sign out</button>
    </div>
  </div>;
}

function roleLabel(role: string) { return role === 'Hospital Administrator' ? 'Admin' : 'Staff'; }
