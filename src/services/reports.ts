import { supabase } from '@/lib/supabase';
import { formatDateTime } from '@/lib/format';

export type ReportRow = Record<string, string | number | null>;
export type DownloadFormat = 'PDF' | 'XLSX' | 'CSV' | 'PRINT';

function escapeCsv(value: unknown): string {
  const text = value == null ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function downloadCsv(fileName: string, rows: ReportRow[]) {
  const columns = rows.length ? Object.keys(rows[0]) : [];
  const content = '\uFEFF' + [columns, ...rows.map((row) => columns.map((column) => row[column]))].map((row) => row.map(escapeCsv).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = fileName; link.click(); URL.revokeObjectURL(url);
}

export async function recordDownload(reportName: string, format: DownloadFormat, period?: { start?: string | null; end?: string | null }) {
  const { error } = await supabase.from('report_downloads').insert({
    report_name: reportName,
    format,
    status: 'completed',
    period_start: period?.start || null,
    period_end: period?.end || null,
  });
  if (error) throw error;
}

export function printReport(title: string, rows: ReportRow[], meta: string[] = []) {
  const columns = rows.length ? Object.keys(rows[0]) : [];
  const html = `<html><head><title>${title} — AVRON 360</title><style>
  body{font:13px 'Segoe UI',Arial;color:#18304d;padding:36px}
  header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #0b2447;padding-bottom:14px}
  .brand{font:800 20px Arial;color:#0b2447;letter-spacing:.02em}.brand small{display:block;font:600 10px Arial;color:#68798a;letter-spacing:.08em;text-transform:uppercase;margin-top:3px}
  .meta{text-align:right;font-size:10px;color:#68798a;line-height:1.7}
  h1{font:800 18px Arial;color:#0b2447;margin:20px 0 4px}h2{font:600 11px Arial;color:#68798a;margin:0 0 4px}
  .filters{font-size:10px;color:#4a617a;margin:6px 0 0}
  table{border-collapse:collapse;width:100%;margin-top:18px}
  th,td{border:1px solid #dce5ed;padding:7px 9px;text-align:left;font-size:10px}
  th{background:#0b2447;color:#fff;text-transform:uppercase;letter-spacing:.06em;font-size:9px}
  tr:nth-child(even) td{background:#f5f8fb}
  footer{margin-top:22px;border-top:1px solid #dce5ed;padding-top:9px;font-size:9px;color:#8b9bab;display:flex;justify-content:space-between}
  </style></head><body>
  <header><div class="brand">AVRON 360<small>Hospital Asset &amp; Maintenance Intelligence Platform</small></div><div class="meta">Generated ${formatDateTime(new Date())}<br/>Developed by Pixel Pioneer TechX</div></header>
  <h1>${title}</h1><h2>${meta.length ? meta.join(' &middot; ') : 'Operational report'}</h2>
  <p class="filters">${rows.length} record${rows.length === 1 ? '' : 's'} included.</p>
  ${rows.length ? `<table><thead><tr>${columns.map((column) => `<th>${column}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${columns.map((column) => `<td>${row[column] ?? ''}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p>No records found for the selected criteria.</p>'}
  <footer><span>AVRON 360 &middot; Developed by Pixel Pioneer TechX</span><span>Confidential — for internal hospital use</span></footer>
  </body></html>`;
  const printWindow = window.open('', '_blank');
  if (!printWindow) return;
  printWindow.document.write(html); printWindow.document.close(); printWindow.focus(); printWindow.print();
}
