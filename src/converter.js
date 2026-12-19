// src/converter.js — Master dispatcher
// Routes any file buffer to the appropriate converter

import { getFileCategory } from './fileTypes.js';
import { convertHTML } from './converters/htmlConverter.js';
import { convertPDF } from './converters/pdfConverter.js';
import {
  convertDOCX, convertXLSX, convertPPTX,
  convertODT, convertODS, convertODP, convertEPUB,
} from './converters/officeConverter.js';
import { convertCode, wrapCodeBlock } from './converters/codeConverter.js';
import { convertJSON, convertYAML, convertTOML, convertINI, convertENV, convertCSV } from './converters/dataConverter.js';
import { convertJupyter } from './converters/notebookConverter.js';
import {
  convertRTF, convertMarkdown, convertRST, convertAsciidoc, convertLatex,
  convertEmail, convertICS, convertVCard,
  convertLog, convertDiff, convertImageStub, convertArchiveStub, convertBinaryStub,
} from './converters/miscConverter.js';

/**
 * Main entry point. Accepts a Uint8Array buffer and filename.
 * Returns { success: true, markdown: string } or { success: false, error: string }
 */
export async function convertToMarkdown(buffer, filename, options = {}) {
  const ext = filename?.split('.').pop()?.toLowerCase() ?? '';
  const category = getFileCategory(filename, options.mime);

  try {
    let markdown = '';

    // ── PDF ──────────────────────────────────────────────────────────────────
    if (category === 'pdf') {
      markdown = await convertPDF(buffer.buffer ?? buffer, options);
    }

    // ── Office Documents ─────────────────────────────────────────────────────
    else if (category === 'docx' || ext === 'doc' || ext === 'docx') {
      markdown = await convertDOCX(buffer.buffer ?? buffer);
    }
    else if (category === 'xlsx' || ext === 'xls' || ext === 'xlsx') {
      markdown = await convertXLSX(buffer.buffer ?? buffer);
    }
    else if (category === 'pptx' || ext === 'ppt' || ext === 'pptx') {
      markdown = await convertPPTX(buffer.buffer ?? buffer);
    }
    else if (category === 'odt') {
      markdown = await convertODT(buffer.buffer ?? buffer);
    }
    else if (category === 'ods') {
      markdown = await convertODS(buffer.buffer ?? buffer);
    }
    else if (category === 'odp') {
      markdown = await convertODP(buffer.buffer ?? buffer);
    }
    else if (category === 'epub') {
      markdown = await convertEPUB(buffer.buffer ?? buffer);
    }

    // ── Web & Markup ─────────────────────────────────────────────────────────
    else if (category === 'html') {
      const text = new TextDecoder().decode(buffer);
      markdown = convertHTML(text, options);
    }
    else if (category === 'xml' || category === 'svg') {
      const text = new TextDecoder().decode(buffer);
      markdown = `---\ntype: ${JSON.stringify(category.toUpperCase())}\nfilename: ${JSON.stringify(filename)}\nconverted_at: ${JSON.stringify(new Date().toISOString())}\n---\n\n${wrapCodeBlock(text, 'xml')}`;
    }
    else if (category === 'markdown') {
      const text = new TextDecoder().decode(buffer);
      markdown = convertMarkdown(text, filename);
    }
    else if (category === 'rst') {
      const text = new TextDecoder().decode(buffer);
      markdown = convertRST(text, filename);
    }
    else if (category === 'asciidoc') {
      const text = new TextDecoder().decode(buffer);
      markdown = convertAsciidoc(text, filename);
    }
    else if (category === 'latex') {
      const text = new TextDecoder().decode(buffer);
      markdown = convertLatex(text, filename);
    }

    // ── Jupyter Notebooks ────────────────────────────────────────────────────
    else if (category === 'jupyter') {
      const text = new TextDecoder().decode(buffer);
      markdown = convertJupyter(text, filename);
    }

    // ── Data / Config ─────────────────────────────────────────────────────────
    else if (category === 'json') {
      const text = new TextDecoder().decode(buffer);
      markdown = convertJSON(text, filename);
    }
    else if (category === 'yaml') {
      const text = new TextDecoder().decode(buffer);
      markdown = convertYAML(text, filename);
    }
    else if (category === 'toml') {
      const text = new TextDecoder().decode(buffer);
      markdown = convertTOML(text, filename);
    }
    else if (category === 'ini' || category === 'properties') {
      const text = new TextDecoder().decode(buffer);
      markdown = convertINI(text, filename);
    }
    else if (category === 'env') {
      const text = new TextDecoder().decode(buffer);
      markdown = convertENV(text, filename);
    }
    else if (category === 'csv') {
      const text = new TextDecoder().decode(buffer);
      markdown = convertCSV(text, filename);
    }

    // ── Source Code ───────────────────────────────────────────────────────────
    else if (category === 'code') {
      const text = new TextDecoder().decode(buffer);
      markdown = convertCode(text, filename, options);
    }

    // ── Misc Text ─────────────────────────────────────────────────────────────
    else if (category === 'rtf') {
      const text = new TextDecoder().decode(buffer);
      markdown = convertRTF(text, filename);
    }
    else if (category === 'text') {
      const text = new TextDecoder().decode(buffer);
      markdown = `---\nfilename: ${JSON.stringify(filename)}\nconverted_at: ${JSON.stringify(new Date().toISOString())}\n---\n\n${text}`;
    }
    else if (category === 'log') {
      const text = new TextDecoder().decode(buffer);
      markdown = convertLog(text, filename);
    }
    else if (category === 'diff') {
      const text = new TextDecoder().decode(buffer);
      markdown = convertDiff(text, filename);
    }
    else if (category === 'email') {
      const text = new TextDecoder().decode(buffer);
      markdown = convertEmail(text, filename);
    }
    else if (category === 'ical') {
      const text = new TextDecoder().decode(buffer);
      markdown = convertICS(text, filename);
    }
    else if (category === 'vcard') {
      const text = new TextDecoder().decode(buffer);
      markdown = convertVCard(text, filename);
    }
    else if (category === 'image') {
      markdown = convertImageStub(filename);
    }
    else if (category === 'archive') {
      if (ext === 'zip' && globalThis.JSZip) {
        markdown = await convertZipArchive(buffer.buffer ?? buffer, filename, options);
      } else {
        markdown = convertArchiveStub(filename);
      }
    }
    else if (category === 'binary-info') {
      markdown = convertBinaryStub(filename);
    }
    // ── Fallback: try to decode as text ──────────────────────────────────────
    else {
      try {
        const text = new TextDecoder().decode(buffer);
        if (isPrintable(text)) {
          markdown = convertCode(text, filename, options);
        } else {
          markdown = convertBinaryStub(filename);
        }
      } catch {
        markdown = convertBinaryStub(filename);
      }
    }

    // Enforce global frontmatter setting uniformly across all converters
    if (options.includeFrontmatter === false) {
      markdown = stripLeadingFrontmatter(markdown);
    }

    // Post-process: clean up excessive blank lines
    markdown = markdown.replace(/\n{4,}/g, '\n\n\n');

    return { success: true, markdown, filename };
  } catch (err) {
    return { success: false, error: err.message ?? String(err), filename };
  }
}

function stripLeadingFrontmatter(md) {
  return md.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n*/m, '');
}

async function convertZipArchive(buffer, filename, options = {}, depth = 0) {
  const MAX_FILES = 100;
  const MAX_TOTAL_BYTES = 100 * 1024 * 1024;
  const MAX_DEPTH = 3;

  if (depth > MAX_DEPTH) {
    return `> [!WARNING]\n> Skipped nested archive \`${filename}\` (max recursion depth ${MAX_DEPTH} reached).`;
  }

  const JSZip = globalThis.JSZip;
  const zip = await JSZip.loadAsync(buffer);
  const entries = Object.values(zip.files).filter(f => !f.dir);
  const skippedJunk = path => /(^|\/)(node_modules|\.git|__pycache__|\.DS_Store)(\/|$)/i.test(path);
  const targetEntries = entries.filter(e => !skippedJunk(e.name)).slice(0, MAX_FILES);

  const treeLines = targetEntries.map(e => `- \`${e.name}\``);
  const sections = [
    '---',
    `filename: ${JSON.stringify(filename?.split(/[\\/]/).pop() ?? 'archive.zip')}`,
    `type: "ZIP Bundle"`,
    `files_included: ${targetEntries.length}`,
    `files_total: ${entries.length}`,
    `converted_at: ${JSON.stringify(new Date().toISOString())}`,
    'converter: mark-my-words',
    '---\n',
    `# Archive Bundle: \`${filename?.split(/[\\/]/).pop() ?? 'archive.zip'}\`\n`,
    `> **Files:** ${targetEntries.length} included (of ${entries.length} total)\n`,
    '## File Tree\n',
    ...treeLines,
    '',
  ];

  let totalBytes = 0;
  for (const entry of targetEntries) {
    const hinted = entry._data?.uncompressedSize;
    if (typeof hinted === 'number' && totalBytes + hinted > MAX_TOTAL_BYTES) {
      sections.push(`\n> [!WARNING]\n> Stopped unpacking: 100 MB decompression limit reached.`);
      break;
    }

    const uint8 = await entry.async('uint8array');
    totalBytes += uint8.byteLength;
    if (totalBytes > MAX_TOTAL_BYTES) {
      sections.push(`\n> [!WARNING]\n> Stopped unpacking: 100 MB decompression limit reached.`);
      break;
    }

    const ext = entry.name.split('.').pop()?.toLowerCase() ?? '';
    let childMd = '';
    if (ext === 'zip') {
      childMd = await convertZipArchive(uint8.buffer, entry.name, options, depth + 1);
    } else {
      const res = await convertToMarkdown(uint8, entry.name, { ...options, includeFrontmatter: false });
      childMd = res.success ? res.markdown : `> Error converting \`${entry.name}\`: ${res.error}`;
    }

    sections.push(`\n---\n\n## File: \`${entry.name}\`\n\n${childMd.trim()}`);
  }

  if (entries.length > MAX_FILES) {
    sections.push(`\n> _${entries.length - MAX_FILES} additional files omitted (100-file cap)._`);
  }

  return sections.join('\n');
}

function isPrintable(text) {
  const nonPrintable = text.slice(0, 1000).split('').filter(c => {
    const code = c.charCodeAt(0);
    return code < 9 || (code > 13 && code < 32);
  });
  return nonPrintable.length / Math.min(text.length, 1000) < 0.1;
}
