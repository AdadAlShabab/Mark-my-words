// src/converters/dataConverter.js
// JSON / YAML / TOML / CSV / TSV / INI / ENV → Markdown
// Produces readable, well-structured Markdown with frontmatter

import { wrapCodeBlock } from './codeConverter.js';

export function convertJSON(text, filename) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return errorBlock(filename, 'Invalid JSON', text);
  }
  const pretty = JSON.stringify(parsed, null, 2);
  const isArray = Array.isArray(parsed);
  const lines = typeof parsed === 'object' && parsed ? Object.keys(parsed).length : '?';
  return buildFrontmatter(filename, { type: isArray ? 'JSON Array' : 'JSON Object', items: isArray ? parsed.length : lines }) +
    wrapCodeBlock(pretty, 'json');
}

export function convertYAML(text, filename) {
  // We surface YAML as a formatted code block; parsing YAML in pure JS without
  // a heavy lib is fragile, so we do structural analysis only
  const lineCount = text.split('\n').filter(l => l.trim()).length;
  return buildFrontmatter(filename, { type: 'YAML', 'non-empty lines': lineCount }) +
    wrapCodeBlock(text, 'yaml');
}

export function convertTOML(text, filename) {
  const lineCount = text.split('\n').filter(l => l.trim()).length;
  return buildFrontmatter(filename, { type: 'TOML', 'non-empty lines': lineCount }) +
    wrapCodeBlock(text, 'toml');
}

export function convertINI(text, filename) {
  const sections = (text.match(/^\[.+\]/gm) ?? []).map(s => s.replace(/[\[\]]/g, ''));
  return buildFrontmatter(filename, { type: 'INI/Config', sections: sections.length || 1 }) +
    wrapCodeBlock(text, 'ini');
}

export function convertENV(text, filename) {
  // Redact values for security (handles CRLF, lowercase keys, export prefix, and multiline quotes)
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const redactedLines = [];
  let keyCount = 0;
  let inMultilineQuote = null;

  for (const line of lines) {
    if (inMultilineQuote) {
      if (line.includes(inMultilineQuote)) {
        inMultilineQuote = null;
      }
      continue;
    }
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      redactedLines.push(line);
      continue;
    }
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) {
      redactedLines.push(line);
      continue;
    }
    const keyPart = line.slice(0, eqIdx).trim();
    const valPart = line.slice(eqIdx + 1).trim();
    keyCount++;
    redactedLines.push(`${keyPart}=<redacted>`);

    // Detect unclosed multiline quote (' or ")
    const quoteChar = valPart[0];
    if ((quoteChar === '"' || quoteChar === "'") &&
        (valPart.length === 1 || !valPart.slice(1).includes(quoteChar))) {
      inMultilineQuote = quoteChar;
    }
  }

  return buildFrontmatter(filename, { type: 'Environment File', 'variable count': keyCount }) +
    '> [!CAUTION]\n> Values have been redacted for security.\n\n' +
    wrapCodeBlock(redactedLines.join('\n'), 'dotenv');
}

export function convertCSV(text, filename) {
  const delimiter = text.includes('\t') ? '\t' : ',';
  const rows = parseCSV(text, delimiter);
  if (rows.length === 0) return buildFrontmatter(filename, { type: 'CSV' }) + '_Empty file_';

  const header = rows[0];
  const sep = header.map(() => '---');
  const body = rows.slice(1);
  const maxRows = 500; // Prevent huge tables

  const output = [
    buildFrontmatter(filename, {
      type: delimiter === '\t' ? 'TSV (Tab-separated)' : 'CSV (Comma-separated)',
      columns: header.length,
      rows: rows.length - 1,
    }),
  ];

  output.push(`| ${header.map(escape).join(' | ')} |`);
  output.push(`| ${sep.join(' | ')} |`);
  for (const row of body.slice(0, maxRows)) {
    const padded = [...row, ...Array(Math.max(0, header.length - row.length)).fill('')];
    output.push(`| ${padded.map(escape).join(' | ')} |`);
  }
  if (body.length > maxRows) {
    output.push(`\n> _${body.length - maxRows} more rows not shown. Download the full file for complete data._`);
  }

  return output.join('\n');
}

function parseCSV(text, delimiter) {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) return [];
  return normalized.split('\n').map(line => {
    const cells = [];
    let inQuotes = false, cell = '';
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cell += '"';
          i++; // skip escaped quote
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        cells.push(cell.trim());
        cell = '';
      } else {
        cell += ch;
      }
    }
    cells.push(cell.trim());
    return cells;
  });
}

function escape(val) {
  return String(val ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function buildFrontmatter(filename, meta = {}) {
  const lines = [
    '---',
    `filename: ${JSON.stringify(filename?.split(/[\\/]/).pop() ?? 'file')}`,
    ...Object.entries(meta).map(([k, v]) => `${k}: ${JSON.stringify(v)}`),
    `converted_at: ${JSON.stringify(new Date().toISOString())}`,
    'converter: mark-my-words',
    '---\n\n',
  ];
  return lines.join('\n');
}

function errorBlock(filename, msg, raw) {
  return buildFrontmatter(filename, { error: msg }) +
    `> [!WARNING]\n> ${msg}\n\n` + wrapCodeBlock(raw.slice(0, 2000));
}
