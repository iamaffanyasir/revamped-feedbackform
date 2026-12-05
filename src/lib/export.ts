import type { FormField, Review } from './types';

function rows(reviews: Review[], fields: FormField[]) {
  const keys = fields.map((f) => f.key);
  // Keys that were answered under fields since removed still get a column.
  for (const r of reviews) for (const k of Object.keys(r.answers)) if (!keys.includes(k)) keys.push(k);
  const label = (k: string) => fields.find((f) => f.key === k)?.label ?? k;
  const header = ['Date', 'Time', ...keys.map(label), 'Status', 'Paper colour'];
  const body = reviews.map((r) => {
    const d = new Date(r.created_at);
    return [d.toLocaleDateString('en-CA'), d.toLocaleTimeString('en-GB'), ...keys.map((k) => r.answers[k] ?? ''), r.status, r.paper_color];
  });
  return [header, ...body];
}

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function exportCsv(reviews: Review[], fields: FormField[], name: string) {
  // Leading =,+,-,@ would run as a formula in Excel; prefix with ' to neutralise.
  const cell = (v: unknown) => {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = rows(reviews, fields).map((r) => r.map(cell).join(',')).join('\r\n');
  download(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), `${name}.csv`);
}

export async function exportXlsx(reviews: Review[], fields: FormField[], name: string) {
  const XLSX = await import('xlsx');
  const ws = XLSX.utils.aoa_to_sheet(rows(reviews, fields));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Reviews');
  XLSX.writeFile(wb, `${name}.xlsx`);
}
