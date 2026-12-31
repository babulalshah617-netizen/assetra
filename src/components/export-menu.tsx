import { useState, type ReactNode } from 'react';
import { Download, FileSpreadsheet, FileText, Printer, Sheet } from 'lucide-react';
import { exportReport, type ExportMeta } from '@/services/export';
import { printReport, type ReportRow } from '@/services/reports';

type Props = {
  rows: ReportRow[];
  meta: ExportMeta;
  label?: string;
  disabled?: boolean;
};

type Format = 'PDF' | 'XLSX' | 'CSV' | 'PRINT';

const formats: { key: Format; label: string; icon: typeof FileText; hint: string }[] = [
  { key: 'PDF', label: 'PDF report', icon: FileText, hint: 'Branded, printable' },
  { key: 'XLSX', label: 'Excel (.xlsx)', icon: FileSpreadsheet, hint: 'Formatted spreadsheet' },
  { key: 'CSV', label: 'CSV', icon: Sheet, hint: 'Raw data' },
  { key: 'PRINT', label: 'Print', icon: Printer, hint: 'Printer-friendly' },
];

export function ExportMenu({ rows, meta, label = 'Export', disabled = false }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<Format | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const run = async (format: Format) => {
    setBusy(format); setError(''); setDone('');
    try {
      if (format === 'PRINT') printReport(meta.title, rows, meta.filters?.length ? [buildMetaText(meta)] : []);
      else await exportReport(format, rows, meta);
      setDone(`${format} generated`);
      setTimeout(() => setDone(''), 2500);
    } catch {
      setError('Could not generate this export. Try again.');
    } finally {
      setBusy(null); setOpen(false);
    }
  };

  return (
    <div className="export-menu">
      <button className="button button-secondary" disabled={disabled} onClick={() => setOpen((v) => !v)}>
        <Download size={15} /> {label}
      </button>
      {open && (
        <div className="export-pop" role="menu">
          {formats.map(({ key, label: formatLabel, icon: Icon, hint }) => (
            <button key={key} role="menuitem" disabled={busy !== null} onClick={() => run(key)}>
              <Icon size={15} />
              <span><strong>{formatLabel}</strong><small>{busy === key ? 'Generating…' : hint}</small></span>
            </button>
          ))}
        </div>
      )}
      {done && <span className="export-done">{done}</span>}
      {error && <span className="export-error">{error}</span>}
    </div>
  );
}

function buildMetaText(meta: ExportMeta): string {
  const parts: string[] = [];
  if (meta.facility) parts.push(`Facility: ${meta.facility}`);
  if (meta.department) parts.push(`Department: ${meta.department}`);
  if (meta.dateRange?.start || meta.dateRange?.end) parts.push(`Period: ${meta.dateRange.start || '…'} to ${meta.dateRange.end || '…'}`);
  if (meta.filters?.length) parts.push(`Filters: ${meta.filters.join(', ')}`);
  return parts.join(' · ');
}

export function ExportNote({ children }: { children?: ReactNode }) {
  return <span className="export-note">{children ?? 'Exports use your live, permission-filtered records.'}</span>;
}
