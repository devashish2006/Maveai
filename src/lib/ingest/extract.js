import 'server-only';
import path from 'node:path';

// Text / code extraction. Produces "segments" that keep their source reference
// (file name or path inside a ZIP, page number, starting line) so every chunk
// can later be cited precisely.

const CODE_LANG = {
  '.abap': 'abap',
  '.js': 'javascript',
  '.mjs': 'javascript',
  '.ts': 'typescript',
  '.json': 'json',
  '.xml': 'xml',
  '.html': 'html',
  '.css': 'css',
  '.properties': 'properties',
};
const TEXT_EXT = ['.txt', '.md', '.markdown', '.csv'];
export const SUPPORTED_EXT = ['.pdf', '.docx', '.xlsx', '.zip', ...TEXT_EXT, ...Object.keys(CODE_LANG)];

const MAX_ZIP_ENTRIES = 2000;
const MAX_ZIP_ENTRY_BYTES = 10 * 1024 * 1024;

export function extOf(name) {
  const lower = name.toLowerCase();
  if (lower.endsWith('.view.xml')) return '.xml';
  return path.extname(lower);
}

export function isSupported(name) {
  return SUPPORTED_EXT.includes(extOf(name));
}

// Heuristic: .txt exports of ABAP source are common.
function looksLikeAbap(text) {
  const head = text.slice(0, 20000);
  return /^\s*(FUNCTION|REPORT|PROGRAM|CLASS\s+\S+\s+(DEFINITION|IMPLEMENTATION)|METHOD|FORM|INCLUDE)\b/im.test(head) && /\.\s*$/m.test(head) && /\b(DATA|ENDFUNCTION|ENDMETHOD|ENDFORM|SELECT|CALL FUNCTION)\b/i.test(head);
}

function decode(buffer) {
  let text = buffer.toString('utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  return text;
}

function isProbablyBinary(buffer) {
  const sample = buffer.subarray(0, 8000);
  let zeros = 0;
  for (const b of sample) if (b === 0) zeros++;
  return zeros > 0;
}

async function extractPdf(buffer, sourceName) {
  const { extractText, getDocumentProxy } = await import('unpdf');
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { totalPages, text } = await extractText(pdf, { mergePages: false });
  const pages = Array.isArray(text) ? text : [text];
  return {
    pageCount: totalPages,
    segments: pages.map((t, i) => ({ sourceName, text: t || '', pageNumber: i + 1, lineOffset: 1, kind: 'text' })).filter((s) => s.text.trim()),
  };
}

async function extractDocx(buffer, sourceName) {
  const mammoth = (await import('mammoth')).default;
  const { value } = await mammoth.extractRawText({ buffer });
  return { segments: [{ sourceName, text: value || '', lineOffset: 1, kind: 'text' }] };
}

async function extractXlsx(buffer, sourceName) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const segments = [];
  wb.eachSheet((sheet) => {
    const lines = [];
    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      const cells = [];
      row.eachCell({ includeEmpty: true }, (cell) => {
        let v = cell.value;
        if (v && typeof v === 'object') v = v.text ?? v.result ?? (v.richText ? v.richText.map((r) => r.text).join('') : v.hyperlink ?? JSON.stringify(v));
        cells.push(v == null ? '' : String(v).replace(/\s+/g, ' ').trim());
      });
      if (cells.some(Boolean)) lines.push(`Row ${rowNumber}: ${cells.join(' | ')}`);
    });
    if (lines.length) segments.push({ sourceName, sectionHint: `Sheet: ${sheet.name}`, text: lines.join('\n'), lineOffset: 1, kind: 'text' });
  });
  return { segments };
}

async function extractZip(buffer, sourceName, depth) {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(buffer);
  const out = { segments: [], codeFiles: [], skipped: [] };
  const entries = Object.values(zip.files).filter((f) => !f.dir && !f.name.startsWith('__MACOSX/') && !path.basename(f.name).startsWith('.'));
  if (entries.length > MAX_ZIP_ENTRIES) throw new Error(`ZIP has ${entries.length} files; the limit is ${MAX_ZIP_ENTRIES}`);
  for (const entry of entries) {
    const inner = `${sourceName}/${entry.name}`;
    if (!isSupported(entry.name) || (extOf(entry.name) === '.zip' && depth >= 1)) {
      out.skipped.push(entry.name);
      continue;
    }
    const data = await entry.async('nodebuffer');
    if (data.length > MAX_ZIP_ENTRY_BYTES) {
      out.skipped.push(entry.name);
      continue;
    }
    const r = await extractBuffer(data, inner, depth + 1);
    out.segments.push(...r.segments);
    out.codeFiles.push(...(r.codeFiles || []));
    out.skipped.push(...(r.skipped || []));
  }
  return out;
}

async function extractBuffer(buffer, sourceName, depth = 0) {
  const ext = extOf(sourceName);
  if (ext === '.pdf') return extractPdf(buffer, sourceName);
  if (ext === '.docx') return extractDocx(buffer, sourceName);
  if (ext === '.xlsx') return extractXlsx(buffer, sourceName);
  if (ext === '.zip') return extractZip(buffer, sourceName, depth);
  if (isProbablyBinary(buffer)) return { segments: [], skipped: [sourceName] };
  const text = decode(buffer);
  let language = CODE_LANG[ext];
  if (!language && ext === '.txt' && looksLikeAbap(text)) language = 'abap';
  if (language) {
    return {
      segments: [{ sourceName, text, lineOffset: 1, kind: 'code', language }],
      codeFiles: [{ path: sourceName, language, content: text }],
    };
  }
  return { segments: [{ sourceName, text, lineOffset: 1, kind: 'text' }] };
}

export async function extractFile(buffer, fileName) {
  const r = await extractBuffer(buffer, fileName, 0);
  return { segments: r.segments || [], codeFiles: r.codeFiles || [], pageCount: r.pageCount ?? null, skipped: r.skipped || [] };
}
