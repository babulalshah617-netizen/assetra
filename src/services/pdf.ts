import type { jsPDF } from 'jspdf';
import type { ReportRow } from './reports';

type Rgb = [number, number, number];
const NAVY: Rgb = [11, 36, 71], CYAN: Rgb = [97, 210, 220], MUTED: Rgb = [93, 113, 136], PALE: Rgb = [241, 246, 250];
// eslint-disable-next-line no-control-regex
const needsCanvas = (s: string) => /[^\u0000-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026]/.test(s);
const clean = (v: unknown) => String(v ?? '—').replace(/₹\s*/g, 'Rs. ');

// The browser shapes Gujarati and other Indian scripts correctly; jsPDF cannot, so those are drawn as images.
function write(doc: jsPDF, text: string, x: number, y: number, width: number, size: number, color: Rgb = NAVY) {
  doc.setFontSize(size); doc.setTextColor(...color);
  if (!needsCanvas(text)) { doc.text(doc.splitTextToSize(text, width)[0] ?? '', x, y); return; }
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d')!;
  canvas.width = Math.ceil(width * 3); canvas.height = Math.ceil(size * 4.8);
  g.font = `${size * 3}px "Noto Sans Gujarati", Shruti, sans-serif`;
  g.fillStyle = `rgb(${color.join(',')})`;
  g.fillText(text, 0, size * 3.4, canvas.width);
  doc.addImage(canvas.toDataURL('image/png'), 'PNG', x, y - size * 1.13, width, size * 1.6, undefined, 'FAST');
}

export async function exportPdf(rows: ReportRow[], title: string, metaLine: string, fileName: string) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const columns = rows.length ? Object.keys(rows[0]) : [];
  const doc = new jsPDF({ orientation: columns.length > 6 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 40, inner = W - M * 2;
  const generated = new Date().toLocaleString('en-IN');
  const bold = (on: boolean) => doc.setFont('helvetica', on ? 'bold' : 'normal');

  // Cover
  doc.setFillColor(...NAVY); doc.rect(0, 0, W, H * 0.58, 'F');
  doc.setFillColor(...CYAN); doc.rect(0, H * 0.58, W, 6, 'F');
  bold(true); write(doc, 'AVRON 360', M, 70, inner, 22, [255, 255, 255]);
  write(doc, title, M, H * 0.4, inner, 30, [255, 255, 255]);
  bold(false); write(doc, 'Hospital Asset & Maintenance Management', M, H * 0.4 + 28, inner, 12, CYAN);
  [`Generated: ${generated}`, metaLine, 'Confidential: for internal hospital use'].filter(Boolean)
    .forEach((line, i) => write(doc, clean(line), M, H * 0.58 + 48 + i * 22, inner, 11, MUTED));

  const heading = (text: string, y: number) => {
    bold(true); write(doc, text, M, y, inner, 16);
    doc.setFillColor(...CYAN); doc.rect(M, y + 8, 36, 3, 'F'); bold(false);
  };

  // Summary with a chart of the first grouping column present
  doc.addPage(); heading('Summary', 70);
  doc.setFillColor(...PALE); doc.roundedRect(M, 100, 180, 74, 8, 8, 'F');
  bold(true); write(doc, String(rows.length), M + 16, 140, 150, 28);
  bold(false); write(doc, 'Records in this report', M + 16, 160, 150, 10, MUTED);
  const group = columns.find((c) => /status|condition|department|category|priority|type/i.test(c));
  if (group) {
    const counts = new Map<string, number>();
    rows.forEach((r) => { const k = clean(r[group]); counts.set(k, (counts.get(k) ?? 0) + 1); });
    const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8);
    const max = top[0][1];
    heading(`Records by ${group}`, 216);
    top.forEach(([name, n], i) => {
      const y = 254 + i * 28;
      write(doc, name, M, y, 130, 10);
      doc.setFillColor(...NAVY); doc.roundedRect(M + 140, y - 10, Math.max(4, (inner - 190) * n / max), 14, 3, 3, 'F');
      write(doc, String(n), W - M - 34, y, 34, 10);
    });
    if (counts.size > top.length) write(doc, `Chart shows the top 8 of ${counts.size} groups.`, M, 254 + top.length * 28, inner, 9, MUTED);
  }

  // Detail table
  doc.addPage();
  autoTable(doc, {
    head: [columns], body: rows.map((r) => columns.map((c) => clean(r[c]))),
    startY: 92, margin: { top: 92, left: M, right: M, bottom: 50 },
    styles: { fontSize: 9, cellPadding: 6, lineColor: [220, 229, 237], lineWidth: 0.5, textColor: NAVY },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: PALE },
    willDrawCell: ({ cell }) => {
      const text = cell.text.join(' ');
      if (needsCanvas(text)) { (cell as unknown as { raw: string }).raw = text; cell.text = []; }
    },
    didDrawCell: ({ cell }) => {
      const raw = String(cell.raw ?? '');
      if (!cell.text.length && needsCanvas(raw)) write(doc, raw, cell.x + 6, cell.y + 15, cell.width - 12, 9);
    },
    didDrawPage: () => heading(rows.length ? 'Details' : 'No records match this report', 62),
  });

  // Sign-off
  doc.addPage(); heading('Sign-off', 70);
  ['Prepared by', 'Reviewed by', 'Authorized by'].forEach((role, i) => {
    const y = 140 + i * 80;
    write(doc, role, M, y, 120, 11);
    doc.setDrawColor(...MUTED); doc.line(M + 120, y, M + 330, y); doc.line(M + 350, y, M + 470, y);
    write(doc, 'Name and signature', M + 120, y + 14, 150, 8, MUTED); write(doc, 'Date', M + 350, y + 14, 60, 8, MUTED);
  });

  const pages = doc.getNumberOfPages();
  for (let p = 2; p <= pages; p += 1) {
    doc.setPage(p); bold(false);
    write(doc, title, M, 28, inner - 80, 9, MUTED);
    write(doc, `AVRON 360  |  Page ${p} of ${pages}`, W - M - 120, H - 24, 120, 9, MUTED);
  }
  doc.save(fileName);
}
