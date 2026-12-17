// Chunking that preserves page numbers and line numbers.

const TEXT_TARGET = 1400; // characters
const TEXT_OVERLAP_LINES = 2;
const CODE_WINDOW = 60; // lines
const CODE_OVERLAP = 8;

function chunkCode(seg) {
  const lines = seg.text.replace(/\r\n/g, '\n').split('\n');
  const chunks = [];
  for (let start = 0; start < lines.length; start += CODE_WINDOW - CODE_OVERLAP) {
    const end = Math.min(start + CODE_WINDOW, lines.length);
    const body = lines.slice(start, end).join('\n');
    if (body.trim()) {
      chunks.push({ content: body, lineStart: seg.lineOffset + start, lineEnd: seg.lineOffset + end - 1 });
    }
    if (end >= lines.length) break;
  }
  return chunks;
}

function chunkText(seg) {
  const lines = seg.text.replace(/\r\n/g, '\n').split('\n');
  const chunks = [];
  let buf = [];
  let bufStart = 0;
  let size = 0;
  const flush = (i) => {
    const body = buf.join('\n').trim();
    if (body) chunks.push({ content: body, lineStart: seg.lineOffset + bufStart, lineEnd: seg.lineOffset + i - 1 });
  };
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    // Hard-wrap pathological single lines (e.g. PDF text without newlines).
    while (line.length > TEXT_TARGET) {
      if (buf.length) {
        flush(i);
        buf = [];
        size = 0;
      }
      chunks.push({ content: line.slice(0, TEXT_TARGET), lineStart: seg.lineOffset + i, lineEnd: seg.lineOffset + i });
      line = line.slice(TEXT_TARGET - 150);
    }
    if (size + line.length > TEXT_TARGET && buf.length) {
      flush(i);
      const keep = buf.slice(-TEXT_OVERLAP_LINES);
      bufStart = i - keep.length;
      buf = [...keep];
      size = keep.reduce((n, l) => n + l.length, 0);
    }
    if (!buf.length) bufStart = i;
    buf.push(line);
    size += line.length + 1;
  }
  flush(lines.length);
  return chunks;
}

export function chunkSegments(segments) {
  const out = [];
  for (const seg of segments) {
    const parts = seg.kind === 'code' ? chunkCode(seg) : chunkText(seg);
    for (const p of parts) {
      out.push({
        ...p,
        sourceName: seg.sourceName,
        pageNumber: seg.pageNumber ?? null,
        sectionHint: seg.sectionHint ?? (seg.language ? `code:${seg.language}` : null),
        kind: seg.kind,
        tokenCount: Math.ceil(p.content.length / 4),
      });
    }
  }
  return out;
}
