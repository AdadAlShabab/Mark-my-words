// src/converters/miscConverter.js
// Handles: RTF, Markdown passthrough, RST, AsciiDoc, LaTeX,
//          Email (EML/MSG), Calendar (ICS), vCard (VCF),
//          Log files, Diffs, Image metadata stubs, Archive stubs

import { wrapCodeBlock } from './codeConverter.js';

export function convertRTF(text, filename) {
  // Strip RTF control words to extract plain text
  const plain = text
    .replace(/\{\\[*]?\\[^{}\\]+\}/g, '')
    .replace(/\\[a-z]+[-\d]* ?/g, '')
    .replace(/[{}]/g, '')
    .replace(/\\\\/g, '\\')
    .replace(/\\'/g, "'")
    .trim();

  return frontmatter(filename, 'RTF Document') +
    wrapCodeBlock(plain);
}

export function convertMarkdown(text, filename) {
  // Already Markdown — normalize frontmatter and return
  if (text.startsWith('---')) return text;
  return frontmatter(filename, 'Markdown') + text;
}

export function convertRST(text, filename) {
  // Convert common RST constructs to Markdown
  let md = text
    // Section headings (RST uses underline characters)
    .replace(/^(.+)\n={3,}\s*$/gm, '# $1')
    .replace(/^(.+)\n-{3,}\s*$/gm, '## $1')
    .replace(/^(.+)\n~{3,}\s*$/gm, '### $1')
    .replace(/^(.+)\n\^{3,}\s*$/gm, '#### $1')
    // Bold/italic
    .replace(/\*\*(.+?)\*\*/g, '**$1**')
    .replace(/\*(.+?)\*/g, '_$1_')
    // Code
    .replace(/``(.+?)``/g, '`$1`')
    // RST code blocks
    .replace(/^::\s*\n\n((?:(?:   .+)\n?)+)/gm, (_, code) =>
      '```\n' + code.replace(/^   /gm, '') + '```\n')
    // Links
    .replace(/`(.+?)\s+<(.+?)>`_/g, '[$1]($2)')
    // Notes/warnings
    .replace(/^\.\. note::/gm, '> [!NOTE]')
    .replace(/^\.\. warning::/gm, '> [!WARNING]')
    .replace(/^\.\. tip::/gm, '> [!TIP]')
    .replace(/^\.\. caution::/gm, '> [!CAUTION]')
    .replace(/^\.\. important::/gm, '> [!IMPORTANT]');

  return frontmatter(filename, 'reStructuredText') + md;
}

export function convertAsciidoc(text, filename) {
  let md = text
    .replace(/^= (.+)$/gm, '# $1')
    .replace(/^== (.+)$/gm, '## $1')
    .replace(/^=== (.+)$/gm, '### $1')
    .replace(/^==== (.+)$/gm, '#### $1')
    .replace(/\*\*(.+?)\*\*/g, '**$1**')
    .replace(/__(.+?)__/g, '_$1_')
    .replace(/`(.+?)`/g, '`$1`')
    .replace(/^NOTE:\s*/gm, '> [!NOTE]\n> ')
    .replace(/^TIP:\s*/gm, '> [!TIP]\n> ')
    .replace(/^WARNING:\s*/gm, '> [!WARNING]\n> ')
    .replace(/^CAUTION:\s*/gm, '> [!CAUTION]\n> ')
    .replace(/^IMPORTANT:\s*/gm, '> [!IMPORTANT]\n> ');

  return frontmatter(filename, 'AsciiDoc') + md;
}

export function convertLatex(text, filename) {
  // Extract title, author, abstract; wrap body in code with LaTeX math hints
  const title = text.match(/\\title\{([^}]+)\}/)?.[1] ?? filename;
  const author = text.match(/\\author\{([^}]+)\}/)?.[1] ?? '';
  const abstract = text.match(/\\begin\{abstract\}([\s\S]*?)\\end\{abstract\}/)?.[1]?.trim() ?? '';

  let body = text
    .replace(/\\begin\{document\}/, '')
    .replace(/\\end\{document\}/, '')
    .replace(/\\maketitle/, '')
    .replace(/\\section\{(.+?)\}/g, '## $1')
    .replace(/\\subsection\{(.+?)\}/g, '### $1')
    .replace(/\\subsubsection\{(.+?)\}/g, '#### $1')
    .replace(/\\textbf\{(.+?)\}/g, '**$1**')
    .replace(/\\textit\{(.+?)\}/g, '_$1_')
    .replace(/\\emph\{(.+?)\}/g, '_$1_')
    .replace(/\\footnote\{(.+?)\}/g, '[^fn]: $1')
    .replace(/\\cite\{(.+?)\}/g, '[@$1]')
    .replace(/\\label\{(.+?)\}/g, '')
    .replace(/\\ref\{(.+?)\}/g, '(ref:$1)')
    .replace(/\\url\{(.+?)\}/g, '<$1>')
    .replace(/\\href\{(.+?)\}\{(.+?)\}/g, '[$2]($1)')
    .replace(/\\begin\{itemize\}/g, '')
    .replace(/\\end\{itemize\}/g, '')
    .replace(/\\begin\{enumerate\}/g, '')
    .replace(/\\end\{enumerate\}/g, '')
    .replace(/\\item\s+/g, '- ')
    .replace(/\\begin\{verbatim\}([\s\S]*?)\\end\{verbatim\}/g, '```\n$1\n```')
    .replace(/\\%/g, '%')
    .replace(/\\&/g, '&')
    .replace(/\\\$/g, '\\$');

  const lines = [
    '---',
    `title: ${JSON.stringify(String(title))}`,
    author ? `author: ${JSON.stringify(String(author))}` : null,
    `converted_at: ${JSON.stringify(new Date().toISOString())}`,
    'converter: mark-my-words',
    '---\n',
    `# ${title}`,
    author ? `\n**Author:** ${author}` : '',
    abstract ? `\n## Abstract\n\n${abstract}` : '',
    '\n## Content\n',
    body,
  ].filter(l => l !== null).join('\n');

  return lines;
}

export function convertEmail(text, filename) {
  const headers = {};
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let bodyStart = 0;
  let lastHeader = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line === '') { bodyStart = i + 1; break; }
    // RFC 2822 folded header continuation
    if (/^[ \t]+/.test(line) && lastHeader) {
      headers[lastHeader] += ' ' + line.trim();
      continue;
    }
    const m = line.match(/^([A-Za-z-]+):\s*(.*)$/);
    if (!m) { bodyStart = i; break; }
    lastHeader = m[1].toLowerCase();
    headers[lastHeader] = m[2];
  }

  const body = lines.slice(bodyStart).join('\n').trim();
  return [
    '---',
    `from: ${JSON.stringify(headers.from ?? '')}`,
    `to: ${JSON.stringify(headers.to ?? '')}`,
    `subject: ${JSON.stringify(headers.subject ?? '')}`,
    `date: ${JSON.stringify(headers.date ?? '')}`,
    `converted_at: ${JSON.stringify(new Date().toISOString())}`,
    'converter: mark-my-words',
    '---\n',
    `# ${headers.subject ?? 'Email'}`,
    `\n| Field | Value |`,
    `| --- | --- |`,
    `| From | ${headers.from ?? ''} |`,
    `| To | ${headers.to ?? ''} |`,
    `| Date | ${headers.date ?? ''} |`,
    `| CC | ${headers.cc ?? '-'} |`,
    '\n## Body\n',
    body,
  ].join('\n');
}

export function convertICS(text, filename) {
  const events = [];
  let current = null;
  // Unfold RFC 5545 folded lines and normalize CRLF
  const unfolded = text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '');

  for (const line of unfolded.split('\n')) {
    const l = line.trim();
    const upper = l.toUpperCase();
    if (upper === 'BEGIN:VEVENT') { current = {}; continue; }
    if (upper === 'END:VEVENT') { if (current) events.push(current); current = null; continue; }
    if (current) {
      const sep = l.indexOf(':');
      if (sep > -1) {
        const key = l.slice(0, sep).split(';')[0].toLowerCase();
        current[key] = l.slice(sep + 1);
      }
    }
  }

  const lines = [
    frontmatter(filename, 'iCalendar'),
    `# Calendar Events (${events.length})\n`,
  ];

  for (const e of events) {
    lines.push(`## ${e.summary ?? 'Event'}`);
    if (e.dtstart) lines.push(`- **Start:** ${formatICSDate(e.dtstart)}`);
    if (e.dtend) lines.push(`- **End:** ${formatICSDate(e.dtend)}`);
    if (e.location) lines.push(`- **Location:** ${e.location}`);
    if (e.description) lines.push(`- **Description:** ${e.description.replace(/\\n/g, ' ')}`);
    if (e.organizer) lines.push(`- **Organizer:** ${e.organizer.replace('mailto:', '')}`);
    lines.push('');
  }
  return lines.join('\n');
}

function formatICSDate(str) {
  const s = str.replace(/[TZ]/g, ' ').trim();
  if (s.length >= 15) {
    return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)} ${s.slice(9, 11)}:${s.slice(11, 13)}:${s.slice(13, 15)} UTC`;
  }
  return str;
}

export function convertVCard(text, filename) {
  const fields = {};
  for (const line of text.split('\n')) {
    const l = line.trim();
    const sep = l.indexOf(':');
    if (sep > -1) {
      const key = l.slice(0, sep).split(';')[0].toLowerCase().replace('fn', 'name');
      fields[key] = l.slice(sep + 1);
    }
  }

  return [
    frontmatter(filename, 'vCard Contact'),
    `# ${fields.name ?? fields['fn'] ?? 'Contact'}`,
    '',
    '| Field | Value |',
    '| --- | --- |',
    ...Object.entries(fields)
      .filter(([k]) => !['begin', 'end', 'version'].includes(k))
      .map(([k, v]) => `| ${k} | ${v} |`),
  ].join('\n');
}

export function convertLog(text, filename) {
  const lineCount = text.split('\n').length;
  const errors = (text.match(/\b(error|exception|fatal|fail)\b/gi) ?? []).length;
  const warnings = (text.match(/\b(warn|warning)\b/gi) ?? []).length;
  const body = text.length > 50000 ? text.slice(0, 50000) + '\n... (truncated)' : text;

  return [
    frontmatter(filename, 'Log File'),
    `> **Lines:** ${lineCount} | **Errors:** ${errors} | **Warnings:** ${warnings}\n`,
    wrapCodeBlock(body),
  ].join('\n');
}

export function convertDiff(text, filename) {
  const addedLines = (text.match(/^\+[^+]/gm) ?? []).length;
  const removedLines = (text.match(/^-[^-]/gm) ?? []).length;

  return [
    frontmatter(filename, 'Diff / Patch'),
    `> **Added:** +${addedLines} lines | **Removed:** -${removedLines} lines\n`,
    wrapCodeBlock(text, 'diff'),
  ].join('\n');
}

export function convertImageStub(filename) {
  const ext = filename?.split('.').pop()?.toUpperCase() ?? 'IMAGE';
  return [
    frontmatter(filename, `${ext} Image`),
    `# Image: \`${filename?.split(/[\\/]/).pop() ?? 'image'}\`\n`,
    '> [!NOTE]',
    '> This is an image file. For AI analysis, the image would need Vision/OCR processing.',
    '> Mark My Words has embedded this as a metadata stub.',
    '',
    `- **Format:** ${ext}`,
    `- **Filename:** ${filename?.split(/[\\/]/).pop() ?? ''}`,
    '',
    '```',
    '[IMAGE PLACEHOLDER — use a Vision LLM for content extraction]',
    '```',
  ].join('\n');
}

export function convertArchiveStub(filename) {
  return [
    frontmatter(filename, 'Archive'),
    `# Archive: \`${filename?.split(/[\\/]/).pop() ?? 'archive'}\`\n`,
    '> [!NOTE]',
    '> This is a compressed archive. Mark My Words extracted the file listing.',
    '',
    '```',
    '[ARCHIVE — extract contents and convert individual files for AI use]',
    '```',
  ].join('\n');
}

export function convertBinaryStub(filename) {
  const ext = filename?.split('.').pop()?.toUpperCase() ?? 'BIN';
  return [
    frontmatter(filename, `Binary / ${ext}`),
    `# Binary File: \`${filename?.split(/[\\/]/).pop() ?? 'file'}\`\n`,
    `> **Format:** ${ext} — binary format, metadata only.\n`,
    '> [!NOTE]',
    '> This file format requires specialized parsing tools for full content extraction.',
  ].join('\n');
}

function frontmatter(filename, type) {
  return [
    '---',
    `filename: ${JSON.stringify(filename?.split(/[\\/]/).pop() ?? 'file')}`,
    `type: ${JSON.stringify(String(type))}`,
    `converted_at: ${JSON.stringify(new Date().toISOString())}`,
    'converter: mark-my-words',
    '---\n\n',
  ].join('\n');
}
