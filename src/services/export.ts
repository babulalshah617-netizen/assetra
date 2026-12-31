import type { ReportRow } from './reports';
import { recordDownload, type DownloadFormat } from './reports';
import { formatDateTime } from '@/lib/format';

export type ExportMeta = {
  title: string;
  subtitle?: string;
  facility?: string;
  department?: string;
  dateRange?: { start?: string | null; end?: string | null };
  filters?: string[];
  totals?: { label: string; value: string }[];
};


function buildMetaLine(meta: ExportMeta): string {
  const parts: string[] = [];
  if (meta.facility) parts.push(`Facility: ${meta.facility}`);
  if (meta.department) parts.push(`Department: ${meta.department}`);
  if (meta.dateRange?.start || meta.dateRange?.end) parts.push(`Period: ${meta.dateRange.start || '…'} to ${meta.dateRange.end || '…'}`);
  if (meta.filters?.length) parts.push(`Filters: ${meta.filters.join(', ')}`);
  return parts.join('  ·  ');
}

function safeFileName(meta: ExportMeta, ext: string): string {
  const stamp = new Date().toISOString().slice(0, 10);
  return `${meta.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${stamp}.${ext}`;
}

export async function exportReport(
  format: Exclude<DownloadFormat, 'PRINT'>,
  rows: ReportRow[],
  meta: ExportMeta,
): Promise<void> {
  if (format === 'CSV') {
    const { downloadCsv } = await import('./reports');
    downloadCsv(safeFileName(meta, 'csv'), rows);
  } else if (format === 'XLSX') {
    await exportExcel(rows, meta);
  } else {
    const { exportPdf } = await import('./pdf');
    await exportPdf(rows, meta.title, buildMetaLine(meta), safeFileName(meta, 'pdf'));
  }
  await recordDownload(meta.title, format, { start: meta.dateRange?.start || null, end: meta.dateRange?.end || null }).catch(() => undefined);
}


async function exportExcel(rows: ReportRow[], meta: ExportMeta) {
  const ExcelJS = (await import('exceljs')).default ?? (await import('exceljs'));
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(meta.title.slice(0, 30) || 'Report');
  const columns = rows.length ? Object.keys(rows[0]) : [];

  sheet.mergeCells(1, 1, 1, Math.max(columns.length, 1));
  sheet.mergeCells(2, 1, 2, Math.max(columns.length, 1));
  sheet.getCell(1, 1).value = 'AVRON 360';
  sheet.getCell(1, 1).font = { bold: true, size: 14, color: { argb: 'FF0B2345' } };
  sheet.getCell(2, 1).value = `${meta.title}${metaLineExcel(meta)} — Generated ${formatDateTime(new Date())} · Developed by Pixel Pioneer TechX`;
  sheet.getCell(2, 1).font = { size: 9, color: { argb: 'FF68798A' } };

  const headerRowIndex = 4;
  if (columns.length) {
    sheet.getRow(headerRowIndex).values = columns;
    sheet.getRow(headerRowIndex).eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2345' } };
      cell.alignment = { vertical: 'middle' };
    });
    rows.forEach((row, index) => {
      const excelRow = sheet.getRow(headerRowIndex + 1 + index);
      excelRow.values = columns.map((c) => row[c] ?? '');
      columns.forEach((c, colIndex) => {
        const value = row[c];
        const cell = excelRow.getCell(colIndex + 1);
        if (typeof value === 'number') cell.numFmt = '#,##0.00';
        if (index % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F8FB' } };
      });
    });
    columns.forEach((c, colIndex) => {
      const longest = Math.max(
        columns[colIndex].length,
        ...rows.slice(0, 200).map((row) => String(row[c] ?? '').length),
      );
      sheet.getColumn(colIndex + 1).width = Math.min(Math.max(longest + 4, 12), 42);
    });
  } else {
    sheet.getCell(headerRowIndex, 1).value = 'No records found for the selected criteria.';
  }

  sheet.autoFilter = columns.length ? { from: { row: headerRowIndex, column: 1 }, to: { row: headerRowIndex, column: columns.length } } : undefined;
  sheet.views = [{ state: 'frozen', ySplit: headerRowIndex }];

  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const link = document.createElement('a');
  link.href = url; link.download = safeFileName(meta, 'xlsx'); link.click();
  URL.revokeObjectURL(url);
}

function metaLineExcel(meta: ExportMeta): string {
  const parts: string[] = [];
  if (meta.facility) parts.push(`Facility: ${meta.facility}`);
  if (meta.department) parts.push(`Department: ${meta.department}`);
  if (meta.dateRange?.start || meta.dateRange?.end) parts.push(`Period: ${meta.dateRange.start || '…'} to ${meta.dateRange.end || '…'}`);
  if (meta.filters?.length) parts.push(`Filters: ${meta.filters.join(', ')}`);
  return parts.length ? ` (${parts.join(' · ')})` : '';
}
