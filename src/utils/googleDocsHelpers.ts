/**
 * Pure helpers for parsing and updating Google Docs API v1 documents.
 */

export const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';

export interface GoogleDocTextRun {
  content?: string;
}

export interface GoogleDocParagraphElement {
  textRun?: GoogleDocTextRun;
}

export interface GoogleDocParagraph {
  paragraphStyle?: {
    namedStyleType?: string;
  };
  elements?: GoogleDocParagraphElement[];
}

export interface GoogleDocTableCell {
  content?: GoogleDocStructuralElement[];
}

export interface GoogleDocTableRow {
  tableCells?: GoogleDocTableCell[];
}

export interface GoogleDocTable {
  tableRows?: GoogleDocTableRow[];
}

export interface GoogleDocStructuralElement {
  startIndex?: number;
  endIndex?: number;
  paragraph?: GoogleDocParagraph;
  table?: GoogleDocTable;
}

export interface GoogleDocDocument {
  documentId?: string;
  title?: string;
  body?: {
    content?: GoogleDocStructuralElement[];
  };
}

function headingPrefix(namedStyle?: string): string {
  switch (namedStyle) {
    case 'TITLE':
    case 'HEADING_1':
      return '# ';
    case 'HEADING_2':
      return '## ';
    case 'HEADING_3':
      return '### ';
    case 'HEADING_4':
      return '#### ';
    default:
      return '';
  }
}

function extractParagraphText(paragraph: GoogleDocParagraph): string {
  const raw = (paragraph.elements ?? [])
    .map((el) => el.textRun?.content ?? '')
    .join('')
    .replace(/\r/g, '');
  const trimmedEnd = raw.replace(/\n+$/, '');
  if (!trimmedEnd.trim()) return '';
  const prefix = headingPrefix(paragraph.paragraphStyle?.namedStyleType);
  return `${prefix}${trimmedEnd}`;
}

function extractTableText(table: GoogleDocTable): string {
  const rows = table.tableRows ?? [];
  const lines: string[] = [];
  for (const row of rows) {
    const cells = (row.tableCells ?? []).map((cell) =>
      (cell.content ?? [])
        .map((el) => (el.paragraph ? extractParagraphText(el.paragraph) : ''))
        .filter(Boolean)
        .join(' ')
        .replace(/\|/g, '\\|')
        .trim(),
    );
    if (cells.some((c) => c.length > 0)) {
      lines.push(`| ${cells.join(' | ')} |`);
    }
  }
  return lines.join('\n');
}

export function extractGoogleDocPlainText(doc: GoogleDocDocument): {
  title: string;
  text: string;
  endIndex: number;
} {
  const elements = doc.body?.content ?? [];
  const blocks: string[] = [];
  let maxEndIndex = 1;

  for (const el of elements) {
    if (typeof el.endIndex === 'number' && el.endIndex > maxEndIndex) {
      maxEndIndex = el.endIndex;
    }
    if (el.paragraph) {
      const line = extractParagraphText(el.paragraph);
      blocks.push(line);
    } else if (el.table) {
      const tbl = extractTableText(el.table);
      if (tbl) blocks.push(tbl);
    }
  }

  // Collapse excessive consecutive blank lines cleanly
  const text = blocks
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    title: (doc.title || 'Untitled Google Doc').trim(),
    text,
    endIndex: maxEndIndex,
  };
}

export function buildGoogleDocInsertRequests(text: string): Array<Record<string, unknown>> {
  const normalized = text.replace(/\r\n/g, '\n');
  if (!normalized) return [];
  return [
    {
      insertText: {
        location: { index: 1 },
        text: normalized,
      },
    },
  ];
}

export function buildGoogleDocReplaceRequests(
  currentEndIndex: number,
  newText: string,
): Array<Record<string, unknown>> {
  const requests: Array<Record<string, unknown>> = [];
  // Google Docs forbids deleting the final newline segment at currentEndIndex - 1
  if (Number.isFinite(currentEndIndex) && currentEndIndex > 2) {
    requests.push({
      deleteContentRange: {
        range: {
          startIndex: 1,
          endIndex: Math.floor(currentEndIndex) - 1,
        },
      },
    });
  }
  const normalized = newText.replace(/\r\n/g, '\n');
  if (normalized) {
    requests.push({
      insertText: {
        location: { index: 1 },
        text: normalized,
      },
    });
  }
  return requests;
}

export function buildGoogleDocUrl(documentId: string): string {
  return `https://docs.google.com/document/d/${encodeURIComponent(documentId)}/edit`;
}
