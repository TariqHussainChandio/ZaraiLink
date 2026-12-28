// One receipt as data, written out as plain text to share or as a page for a PDF (U4). Both say the same things.

export interface ReceiptDocument {
  title: string;
  /** Label and value, in order; a blank label starts nothing new and is written as the value alone. */
  sections: { heading?: string; rows: [string, string][] }[];
  note: string;
}

// Names, titles and addresses are typed by users, so nothing goes into the page unescaped.
function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function receiptText({ title, sections, note }: ReceiptDocument): string {
  const blocks = sections.map(({ heading, rows }) =>
    [heading, ...rows.map(([label, value]) => `${label}: ${value}`)].filter(Boolean).join('\n'),
  );
  return [title, ...blocks, note].join('\n\n');
}

export function receiptHtml({ title, sections, note }: ReceiptDocument, direction: 'ltr' | 'rtl'): string {
  const body = sections
    .map(({ heading, rows }) => {
      const lines = rows.map(([label, value]) => `<tr><td>${escapeHtml(label)}</td><td>${escapeHtml(value)}</td></tr>`).join('');
      return `${heading ? `<h2>${escapeHtml(heading)}</h2>` : ''}<table>${lines}</table><hr>`;
    })
    .join('');
  return `<!DOCTYPE html><html dir="${direction}"><head><meta charset="utf-8"></head><body><h1>${escapeHtml(title)}</h1>${body}<p>${escapeHtml(note)}</p></body></html>`;
}
