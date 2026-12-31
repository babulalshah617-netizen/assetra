import { supabase } from '@/lib/supabase';
import type { Asset } from './assets';

export type { Asset };

export type Category = { id: string; name: string; code: string };
export type WorkOrder = {
  id: string; work_order_code: string; asset_id: string; title: string; description: string | null;
  priority: string; status: string; due_date: string | null; completed_at: string | null; created_at: string;
  asset: { id: string; name: string; asset_code: string; location_text: string | null } | null;
};
export type ScheduleRow = {
  id: string; asset_id: string; frequency: string; interval_days: number;
  last_completed_date: string | null; next_due_date: string | null; status: string; created_at: string;
  asset: { id: string; name: string; asset_code: string; location_text: string | null } | null;
};
export type ExpenseRow = {
  id: string; asset_id: string; expense_type: string; amount: number; expense_date: string;
  created_at: string;
  asset: { id: string; name: string; asset_code: string; location_text: string | null } | null;
};
export type AuditRow = {
  id: string; user_id: string | null; action: string; entity: string; entity_id: string | null;
  old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null; created_at: string;
};
export type ProfileRow = {
  id: string; user_code: string; full_name: string; email: string | null; designation: string | null;
  role: string; account_type: string; status: string; created_at: string;
};
export type ReportDownloadRow = {
  id: string; report_name: string; format: string; status: string | null;
  period_start: string | null; period_end: string | null; created_at: string;
};

export const OPEN_WORK_ORDER_STATUSES = ['Reported', 'Assigned', 'In Progress', 'Waiting Parts/Vendor', 'Testing', 'Pending Approval'];

export type AssetFilter = {
  search?: string;
  facilityId?: string;
  departmentId?: string;
  categoryId?: string;
  criticality?: string;
  state?: string;
};

export async function listAssetsFiltered(filter: AssetFilter = {}): Promise<Asset[]> {
  let query = supabase.from('assets').select('*').neq('record_state', 'archived').order('created_at', { ascending: false });
  if (filter.search?.trim()) query = query.or(`name.ilike.%${filter.search.trim()}%,asset_code.ilike.%${filter.search.trim()}%,serial_number.ilike.%${filter.search.trim()}%,manufacturer.ilike.%${filter.search.trim()}%`);
  if (filter.facilityId) query = query.eq('facility_id', filter.facilityId);
  if (filter.departmentId) query = query.eq('department_id', filter.departmentId);
  if (filter.categoryId) query = query.eq('category_id', filter.categoryId);
  if (filter.criticality) query = query.eq('criticality', filter.criticality);
  if (filter.state) query = query.eq('record_state', filter.state);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as Asset[];
}

export async function listCategories(): Promise<Category[]> {
  const { data, error } = await supabase.from('asset_categories').select('id,name,code').order('name');
  if (error) throw error;
  return (data ?? []) as Category[];
}

export async function listWorkOrders(): Promise<WorkOrder[]> {
  const { data, error } = await supabase
    .from('work_orders')
    .select('id,work_order_code,asset_id,title,description,priority,status,due_date,completed_at,created_at,asset:assets(id,name,asset_code,location_text)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as WorkOrder[];
}

export async function listSchedules(): Promise<ScheduleRow[]> {
  const { data, error } = await supabase
    .from('maintenance_schedules')
    .select('id,asset_id,frequency,interval_days,last_completed_date,next_due_date,status,created_at,asset:assets(id,name,asset_code,location_text)')
    .order('next_due_date', { ascending: true, nullsFirst: false });
  if (error) throw error;
  return (data ?? []) as unknown as ScheduleRow[];
}

export async function listExpenses(): Promise<ExpenseRow[]> {
  const { data, error } = await supabase
    .from('asset_expenses')
    .select('id,asset_id,expense_type,amount,expense_date,created_at,asset:assets(id,name,asset_code,location_text)')
    .order('expense_date', { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as ExpenseRow[];
}

export async function listAuditLogs(): Promise<AuditRow[]> {
  const { data, error } = await supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(300);
  if (error) throw error;
  return (data ?? []) as AuditRow[];
}

export async function listProfiles(): Promise<ProfileRow[]> {
  const { data, error } = await supabase.from('profiles').select('id,user_code,full_name,email,designation,role,account_type,status,created_at').order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as ProfileRow[];
}

export async function listReportDownloads(): Promise<ReportDownloadRow[]> {
  const { data, error } = await supabase.from('report_downloads').select('id,report_name,format,status,period_start,period_end,created_at').order('created_at', { ascending: false }).limit(30);
  if (error) throw error;
  return (data ?? []) as ReportDownloadRow[];
}

/* ---------- Dashboard aggregation (computed from live DB rows) ---------- */

export type DashboardData = {
  totals: {
    totalAssets: number; activeAssets: number; underMaintenance: number; criticalAssets: number;
    pendingWorkOrders: number; upcomingPM: number; acquisitionValue: number; annualMaintenanceCost: number;
  };
  byCategory: { name: string; count: number }[];
  byFacility: { name: string; count: number }[];
  workOrderStatus: { name: string; count: number }[];
  monthlySpend: { month: string; amount: number }[];
  pmVsCorrective: { month: string; preventive: number; corrective: number }[];
  recentWorkOrders: WorkOrder[];
  upcomingSchedules: ScheduleRow[];
  recentActivity: { label: string; detail: string; at: string }[];
};

const monthKey = (value: string | null | undefined): string => (value ? value.slice(0, 7) : '');

export async function getDashboardData(): Promise<DashboardData> {
  const [assets, categories, facilities, workOrders, schedules, expenses] = await Promise.all([
    listAssetsFiltered(),
    listCategories(),
    supabase.from('facilities').select('id,name').then((r) => { if (r.error) throw r.error; return r.data ?? []; }) as Promise<{ id: string; name: string }[]>,
    listWorkOrders(),
    listSchedules(),
    listExpenses(),
  ]);

  const openWO = workOrders.filter((wo) => OPEN_WORK_ORDER_STATUSES.includes(wo.status));
  const underMaintenanceIds = new Set(openWO.map((wo) => wo.asset_id));
  const today = new Date();
  const in30 = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);
  const upcoming = schedules.filter((s) => s.next_due_date && new Date(s.next_due_date) <= in30);

  const purchaseTotal = expenses.filter((e) => e.expense_type === 'Purchase').reduce((sum, e) => sum + Number(e.amount), 0);
  const yearAgo = new Date(today.getFullYear(), today.getMonth() - 11, 1);
  const annualCost = expenses
    .filter((e) => ['Maintenance', 'AMC/CMC', 'Repair'].includes(e.expense_type) && new Date(e.expense_date) >= yearAgo)
    .reduce((sum, e) => sum + Number(e.amount), 0);

  const categoryName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? 'Uncategorised';
  const byCategoryMap = new Map<string, number>();
  assets.forEach((a) => byCategoryMap.set(categoryName(a.category_id), (byCategoryMap.get(categoryName(a.category_id)) ?? 0) + 1));
  const facilityName = (id: string | null) => facilities.find((f) => f.id === id)?.name ?? 'Unassigned';
  const byFacilityMap = new Map<string, number>();
  assets.forEach((a) => byFacilityMap.set(facilityName(a.facility_id), (byFacilityMap.get(facilityName(a.facility_id)) ?? 0) + 1));

  const woStatusMap = new Map<string, number>();
  workOrders.forEach((wo) => woStatusMap.set(wo.status, (woStatusMap.get(wo.status) ?? 0) + 1));

  const months: string[] = [];
  for (let i = 11; i >= 0; i -= 1) months.push(new Date(today.getFullYear(), today.getMonth() - i, 1).toISOString().slice(0, 7));
  const monthlySpend = months.map((m) => ({
    month: m,
    amount: expenses.filter((e) => ['Maintenance', 'AMC/CMC', 'Repair'].includes(e.expense_type) && monthKey(e.expense_date) === m).reduce((sum, e) => sum + Number(e.amount), 0),
  }));
  const pmVsCorrective = months.slice(-6).map((m) => ({
    month: m,
    preventive: schedules.filter((s) => monthKey(s.next_due_date) === m).length,
    corrective: workOrders.filter((wo) => monthKey(wo.created_at) === m).length,
  }));

  const recentActivity = [
    ...expenses.slice(0, 4).map((e) => ({ label: `${e.expense_type} expense recorded`, detail: `${e.asset?.name ?? 'Asset'} · ${e.asset?.asset_code ?? ''}`, at: e.created_at })),
    ...workOrders.slice(0, 4).map((wo) => ({ label: `Work order ${wo.work_order_code}`, detail: `${wo.title} · ${wo.status}`, at: wo.created_at })),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 6);

  return {
    totals: {
      totalAssets: assets.length,
      activeAssets: assets.filter((a) => a.record_state === 'active').length,
      underMaintenance: assets.filter((a) => underMaintenanceIds.has(a.id)).length,
      criticalAssets: assets.filter((a) => a.criticality === 'Critical').length,
      pendingWorkOrders: openWO.length,
      upcomingPM: upcoming.length,
      acquisitionValue: purchaseTotal,
      annualMaintenanceCost: annualCost,
    },
    byCategory: [...byCategoryMap.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    byFacility: [...byFacilityMap.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    workOrderStatus: [...woStatusMap.entries()].map(([name, count]) => ({ name, count })),
    monthlySpend,
    pmVsCorrective,
    recentWorkOrders: openWO.slice(0, 5),
    upcomingSchedules: upcoming.slice(0, 5),
    recentActivity,
  };
}
