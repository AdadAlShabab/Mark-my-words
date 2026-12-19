// src/converters/officeConverter.js
// DOCX / PPTX / XLSX → Markdown
// Uses JSZip (bundled) to read Office Open XML packages

import { convertHTML } from './htmlConverter.js';

const MAX_ENTRY_XML_BYTES = 50 * 1024 * 1024;
const MAX_TOTAL_XML_BYTES = 100 * 1024 * 1024;

// Namespace-agnostic XML helpers (reliable across w:, p:, a:, dc:, unprefixed)
function q(el, localName) {
  return el.getElementsByTagNameNS('*', localName)[0] ?? null;
}

function qa(el, localName) {
  return [...el.getElementsByTagNameNS('*', localName)];
}

async function readZipText(zip, entryPath, tracker) {
  const entry = zip.file(entryPath);
  if (!entry) return null;

  const hintedSize = entry._data?.uncompressedSize;
  if (typeof hintedSize === 'number' && hintedSize > 0) {
    if (hintedSize > MAX_ENTRY_XML_BYTES || tracker.total + hintedSize > MAX_TOTAL_XML_BYTES) {
      throw new Error(`Archive entry "${entryPath}" exceeds safe decompression limit`);
    }
  }

  const text = await entry.async('text');
  tracker.total += text.length;
  if (text.length > MAX_ENTRY_XML_BYTES || tracker.total > MAX_TOTAL_XML_BYTES) {
    throw new Error(`Archive entry "${entryPath}" exceeds safe decompression limit`);
  }
  return text;
}

/**
 * Convert DOCX buffer to Markdown
 */
export async function convertDOCX(buffer) {
  const JSZip = globalThis.JSZip;
  if (!JSZip) throw new Error('JSZip not loaded');

  const zip = await JSZip.loadAsync(buffer);
  const tracker = { total: 0 };
  const docXml = await readZipText(zip, 'word/document.xml', tracker);
  if (!docXml) throw new Error('Not a valid DOCX file');

  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(docXml, 'text/xml');

  const lines = [];
  const body = q(xmlDoc, 'body');
  if (!body) return '';

  for (const child of body.children) {
    const local = child.localName || child.tagName.split(':').pop();
    if (local === 'p') {
      const mdLine = parseParagraph(child);
      if (mdLine !== null) lines.push(mdLine);
    } else if (local === 'tbl') {
      lines.push(parseTable(child));
    }
  }

  const coreXml = await readZipText(zip, 'docProps/core.xml', tracker).catch(() => null);
  const frontmatter = coreXml ? buildDocxFrontmatter(coreXml) : '';

  return frontmatter + lines.join('\n');
}

function parseParagraph(para) {
  const pStyleEl = q(para, 'pStyle');
  const style = pStyleEl?.getAttribute('w:val') ?? pStyleEl?.getAttribute('val') ?? '';

  const texts = qa(para, 'r')
    .map(run => {
      const bold = q(run, 'b');
      const italic = q(run, 'i');
      const rStyle = q(run, 'rStyle');
      const rStyleVal = rStyle?.getAttribute('w:val') ?? rStyle?.getAttribute('val') ?? '';
      const isCode = rStyleVal.toLowerCase() === 'code';

      const t = qa(run, 't').map(n => n.textContent ?? '').join('');
      if (!t) return '';
      if (isCode) return `\`${t}\``;
      if (bold && italic) return `***${t}***`;
      if (bold) return `**${t}**`;
      if (italic) return `_${t}_`;
      return t;
    })
    .join('');

  if (!texts.trim()) return '';

  const numPr = q(para, 'numPr');
  if (numPr) {
    const ilvlEl = q(numPr, 'ilvl');
    const ilvl = parseInt(ilvlEl?.getAttribute('w:val') ?? ilvlEl?.getAttribute('val') ?? '0', 10);
    const indent = '  '.repeat(Math.max(0, ilvl));
    return `${indent}- ${texts.trim()}`;
  }

  const headingMatch = style.match(/^Heading(\d)$/i) || style.match(/^h(\d)$/i);
  if (headingMatch) return `${'#'.repeat(Math.min(6, parseInt(headingMatch[1], 10)))} ${texts}`;

  if (style === 'Title') return `# ${texts}`;
  if (style === 'Subtitle') return `## ${texts}`;
  if (style.toLowerCase().includes('code')) return '```\n' + texts + '\n```';

  return texts;
}

function parseTable(tbl) {
  const rows = qa(tbl, 'tr');
  if (rows.length === 0) return '';

  const data = rows.map(row =>
    qa(row, 'tc').map(cell =>
      cell.textContent.trim().replace(/\|/g, '\\|').replace(/\s+/g, ' ')
    )
  );

  if (data.length === 0) return '';
  const maxCols = Math.max(...data.map(r => r.length));
  if (maxCols === 0) return '';

  const padded = data.map(r => [...r, ...Array(maxCols - r.length).fill('')]);
  const header = `| ${padded[0].join(' | ')} |`;
  const sep = `| ${padded[0].map(() => '---').join(' | ')} |`;
  const body = padded.slice(1).map(r => `| ${r.join(' | ')} |`).join('\n');

  return `\n${header}\n${sep}\n${body}\n`;
}

function buildDocxFrontmatter(coreXml) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(coreXml, 'text/xml');
  const get = local => q(doc, local)?.textContent?.trim() ?? '';
  const lines = ['---'];
  const title = get('title');
  const creator = get('creator');
  const subject = get('subject');
  if (title) lines.push(`title: ${JSON.stringify(title)}`);
  if (creator) lines.push(`author: ${JSON.stringify(creator)}`);
  if (subject) lines.push(`subject: ${JSON.stringify(subject)}`);
  lines.push(`converted_at: ${JSON.stringify(new Date().toISOString())}`);
  lines.push('converter: mark-my-words');
  lines.push('---\n\n');
  return lines.join('\n');
}

/**
 * Convert XLSX buffer to Markdown tables (one section per sheet)
 */
export async function convertXLSX(buffer) {
  const JSZip = globalThis.JSZip;
  if (!JSZip) throw new Error('JSZip not loaded');

  const zip = await JSZip.loadAsync(buffer);
  const tracker = { total: 0 };
  const sharedStringsXml = await readZipText(zip, 'xl/sharedStrings.xml', tracker).catch(() => null);
  const workbookXml = await readZipText(zip, 'xl/workbook.xml', tracker);
  if (!workbookXml) throw new Error('Not a valid XLSX file');

  const parser = new DOMParser();

  // Parse relationship map (rId → Target path)
  const relMap = {};
  const relsXml = await readZipText(zip, 'xl/_rels/workbook.xml.rels', tracker).catch(() => null);
  if (relsXml) {
    const relsDoc = parser.parseFromString(relsXml, 'text/xml');
    for (const rel of qa(relsDoc, 'Relationship')) {
      const id = rel.getAttribute('Id');
      const target = rel.getAttribute('Target');
      if (id && target) {
        relMap[id] = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
      }
    }
  }

  // Parse shared strings
  const sharedStrings = [];
  if (sharedStringsXml) {
    const ssDoc = parser.parseFromString(sharedStringsXml, 'text/xml');
    for (const si of qa(ssDoc, 'si')) {
      sharedStrings.push(si.textContent ?? '');
    }
  }

  const wbDoc = parser.parseFromString(workbookXml, 'text/xml');
  const sheets = qa(wbDoc, 'sheet');

  const output = [
    '---',
    `converted_at: ${JSON.stringify(new Date().toISOString())}`,
    'converter: mark-my-words',
    '---\n',
  ];

  for (let i = 0; i < sheets.length; i++) {
    const sheetName = sheets[i].getAttribute('name') ?? `Sheet ${i + 1}`;
    const rId = sheets[i].getAttribute('r:id') ?? sheets[i].getAttribute('id');
    const sheetPath = (rId && relMap[rId]) || `xl/worksheets/sheet${i + 1}.xml`;
    const sheetXml = await readZipText(zip, sheetPath, tracker).catch(() => null);
    if (!sheetXml) continue;

    const shDoc = parser.parseFromString(sheetXml, 'text/xml');
    const rows = qa(shDoc, 'row');
    const grid = [];

    for (const row of rows) {
      const rowData = [];
      for (const c of qa(row, 'c')) {
        const type = c.getAttribute('t');
        const vEl = q(c, 'v');
        let val = '';
        if (type === 's') {
          val = sharedStrings[parseInt(vEl?.textContent ?? '0', 10)] ?? '';
        } else if (type === 'inlineStr') {
          val = q(c, 'is')?.textContent ?? '';
        } else if (type === 'b') {
          val = vEl?.textContent === '1' ? 'TRUE' : 'FALSE';
        } else {
          val = vEl?.textContent ?? '';
        }
        rowData.push(val.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim());
      }
      grid.push(rowData);
    }

    if (grid.length === 0) continue;
    output.push(`## ${sheetName}`);
    const maxCols = Math.max(...grid.map(r => r.length));
    if (maxCols === 0) continue;
    const padded = grid.map(r => [...r, ...Array(maxCols - r.length).fill('')]);
    output.push(`| ${padded[0].join(' | ')} |`);
    output.push(`| ${padded[0].map(() => '---').join(' | ')} |`);
    for (const row of padded.slice(1)) {
      output.push(`| ${row.join(' | ')} |`);
    }
    output.push('');
  }

  return output.join('\n');
}

/**
 * Convert PPTX buffer to Markdown (one section per slide)
 */
export async function convertPPTX(buffer) {
  const JSZip = globalThis.JSZip;
  if (!JSZip) throw new Error('JSZip not loaded');

  const zip = await JSZip.loadAsync(buffer);
  const tracker = { total: 0 };
  const files = Object.keys(zip.files).filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f));
  files.sort((a, b) => {
    const na = parseInt(a.match(/(\d+)/)?.[1] ?? '0', 10);
    const nb = parseInt(b.match(/(\d+)/)?.[1] ?? '0', 10);
    return na - nb;
  });

  const output = [
    '---',
    `converted_at: ${JSON.stringify(new Date().toISOString())}`,
    'converter: mark-my-words',
    '---\n',
  ];

  const parser = new DOMParser();
  for (let i = 0; i < files.length; i++) {
    const xml = await readZipText(zip, files[i], tracker);
    if (!xml) continue;
    const doc = parser.parseFromString(xml, 'text/xml');

    output.push(`## Slide ${i + 1}`);

    const allShapes = qa(doc, 'sp');
    for (const sp of allShapes) {
      const ph = q(sp, 'ph');
      const phType = ph?.getAttribute('type') ?? '';
      const txBody = q(sp, 'txBody');
      if (!txBody) continue;

      const paras = qa(txBody, 'p');
      const isTitle = phType === 'title' || phType === 'ctrTitle';

      for (const para of paras) {
        const text = qa(para, 't').map(t => t.textContent ?? '').join('').trim();
        if (!text) continue;
        if (isTitle) output.push(`### ${text}`);
        else output.push(`- ${text}`);
      }
    }
    output.push('');
  }

  return output.join('\n');
}

/**
 * Convert ODT (OpenDocument Text) buffer to Markdown
 */
export async function convertODT(buffer) {
  const JSZip = globalThis.JSZip;
  if (!JSZip) throw new Error('JSZip not loaded');

  const zip = await JSZip.loadAsync(buffer);
  const tracker = { total: 0 };
  const contentXml = await readZipText(zip, 'content.xml', tracker);
  if (!contentXml) throw new Error('Not a valid ODT file');

  const parser = new DOMParser();
  const doc = parser.parseFromString(contentXml, 'text/xml');
  const textRoot = q(doc, 'text') ?? doc.documentElement;

  const lines = [];
  for (const child of textRoot.children) {
    const local = child.localName || child.tagName.split(':').pop();
    if (local === 'h') {
      const level = Math.min(6, Math.max(1, parseInt(child.getAttribute('text:outline-level') ?? child.getAttribute('outline-level') ?? '1', 10)));
      const t = child.textContent.trim();
      if (t) lines.push(`${'#'.repeat(level)} ${t}`);
    } else if (local === 'p') {
      const t = child.textContent.trim();
      if (t) lines.push(t);
    } else if (local === 'list') {
      for (const item of qa(child, 'list-item')) {
        const t = item.textContent.trim().replace(/\s+/g, ' ');
        if (t) lines.push(`- ${t}`);
      }
    } else if (local === 'table') {
      const rows = qa(child, 'table-row').map(r =>
        qa(r, 'table-cell').map(c => c.textContent.trim().replace(/\|/g, '\\|').replace(/\s+/g, ' '))
      );
      if (rows.length > 0) {
        const maxCols = Math.max(...rows.map(r => r.length));
        if (maxCols > 0) {
          const padded = rows.map(r => [...r, ...Array(maxCols - r.length).fill('')]);
          lines.push(`\n| ${padded[0].join(' | ')} |`);
          lines.push(`| ${padded[0].map(() => '---').join(' | ')} |`);
          for (const r of padded.slice(1)) lines.push(`| ${r.join(' | ')} |`);
          lines.push('');
        }
      }
    }
  }

  const metaXml = await readZipText(zip, 'meta.xml', tracker).catch(() => null);
  const fm = metaXml ? buildOdfFrontmatter(metaXml) : '';
  return fm + lines.join('\n');
}

/**
 * Convert ODS (OpenDocument Spreadsheet) buffer to Markdown tables
 */
export async function convertODS(buffer) {
  const JSZip = globalThis.JSZip;
  if (!JSZip) throw new Error('JSZip not loaded');

  const zip = await JSZip.loadAsync(buffer);
  const tracker = { total: 0 };
  const contentXml = await readZipText(zip, 'content.xml', tracker);
  if (!contentXml) throw new Error('Not a valid ODS file');

  const parser = new DOMParser();
  const doc = parser.parseFromString(contentXml, 'text/xml');
  const tables = qa(doc, 'table');

  const output = [
    '---',
    `converted_at: ${JSON.stringify(new Date().toISOString())}`,
    'converter: mark-my-words',
    '---\n',
  ];

  for (let i = 0; i < tables.length; i++) {
    const tbl = tables[i];
    const name = tbl.getAttribute('table:name') ?? tbl.getAttribute('name') ?? `Sheet ${i + 1}`;
    const grid = [];

    for (const row of qa(tbl, 'table-row')) {
      const rowData = [];
      for (const cell of qa(row, 'table-cell')) {
        const val = cell.textContent.trim().replace(/\|/g, '\\|').replace(/\s+/g, ' ');
        const rep = Math.min(20, parseInt(cell.getAttribute('table:number-columns-repeated') ?? '1', 10));
        if (val || rep <= 5) {
          for (let k = 0; k < rep; k++) rowData.push(val);
        }
      }
      if (rowData.some(c => c !== '')) grid.push(rowData);
    }

    if (grid.length === 0) continue;
    output.push(`## ${name}`);
    const maxCols = Math.max(...grid.map(r => r.length));
    const padded = grid.map(r => [...r, ...Array(maxCols - r.length).fill('')]);
    output.push(`| ${padded[0].join(' | ')} |`);
    output.push(`| ${padded[0].map(() => '---').join(' | ')} |`);
    for (const r of padded.slice(1)) output.push(`| ${r.join(' | ')} |`);
    output.push('');
  }

  return output.join('\n');
}

/**
 * Convert ODP (OpenDocument Presentation) buffer to Markdown
 */
export async function convertODP(buffer) {
  const JSZip = globalThis.JSZip;
  if (!JSZip) throw new Error('JSZip not loaded');

  const zip = await JSZip.loadAsync(buffer);
  const tracker = { total: 0 };
  const contentXml = await readZipText(zip, 'content.xml', tracker);
  if (!contentXml) throw new Error('Not a valid ODP file');

  const parser = new DOMParser();
  const doc = parser.parseFromString(contentXml, 'text/xml');
  const pages = qa(doc, 'page');

  const output = [
    '---',
    `converted_at: ${JSON.stringify(new Date().toISOString())}`,
    'converter: mark-my-words',
    '---\n',
  ];

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const name = page.getAttribute('draw:name') ?? page.getAttribute('name') ?? `Slide ${i + 1}`;
    output.push(`## ${name}`);
    for (const p of qa(page, 'p')) {
      const t = p.textContent.trim();
      if (t) output.push(`- ${t}`);
    }
    output.push('');
  }

  return output.join('\n');
}

/**
 * Convert EPUB buffer to Markdown (reads OPF spine in order)
 */
export async function convertEPUB(buffer) {
  const JSZip = globalThis.JSZip;
  if (!JSZip) throw new Error('JSZip not loaded');

  const zip = await JSZip.loadAsync(buffer);
  const tracker = { total: 0 };
  const containerXml = await readZipText(zip, 'META-INF/container.xml', tracker);
  if (!containerXml) throw new Error('Not a valid EPUB file');

  const parser = new DOMParser();
  const containerDoc = parser.parseFromString(containerXml, 'text/xml');
  const rootfile = q(containerDoc, 'rootfile');
  const opfPath = rootfile?.getAttribute('full-path');
  if (!opfPath) throw new Error('EPUB missing OPF rootfile');

  const opfXml = await readZipText(zip, opfPath, tracker);
  if (!opfXml) throw new Error('EPUB OPF file unreadable');

  const opfDoc = parser.parseFromString(opfXml, 'text/xml');
  const baseDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';

  const title = q(opfDoc, 'title')?.textContent?.trim() ?? 'eBook';
  const creator = q(opfDoc, 'creator')?.textContent?.trim() ?? '';

  // Map manifest id -> href
  const manifestMap = {};
  for (const item of qa(opfDoc, 'item')) {
    const id = item.getAttribute('id');
    const href = item.getAttribute('href');
    if (id && href) manifestMap[id] = baseDir + href;
  }

  // Spine reading order
  const spineRefs = qa(opfDoc, 'itemref').map(ref => ref.getAttribute('idref')).filter(Boolean);
  const chapterFiles = spineRefs.map(id => manifestMap[id]).filter(Boolean);

  const sections = [
    '---',
    `title: ${JSON.stringify(title)}`,
    creator ? `author: ${JSON.stringify(creator)}` : null,
    `chapters: ${chapterFiles.length}`,
    `converted_at: ${JSON.stringify(new Date().toISOString())}`,
    'converter: mark-my-words',
    '---\n',
    `# ${title}\n`,
  ].filter(Boolean);

  for (const chapterPath of chapterFiles) {
    const html = await readZipText(zip, decodeURIComponent(chapterPath), tracker).catch(() => null);
    if (!html) continue;
    const chapterMd = convertHTML(html, { includeFrontmatter: false, mainContentOnly: false }).trim();
    if (chapterMd) sections.push(chapterMd);
  }

  return sections.join('\n\n---\n\n');
}

function buildOdfFrontmatter(metaXml) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(metaXml, 'text/xml');
  const title = q(doc, 'title')?.textContent?.trim() ?? '';
  const creator = q(doc, 'initial-creator')?.textContent?.trim() || q(doc, 'creator')?.textContent?.trim() || '';
  const lines = ['---'];
  if (title) lines.push(`title: ${JSON.stringify(title)}`);
  if (creator) lines.push(`author: ${JSON.stringify(creator)}`);
  lines.push(`converted_at: ${JSON.stringify(new Date().toISOString())}`);
  lines.push('converter: mark-my-words');
  lines.push('---\n\n');
  return lines.join('\n');
}
