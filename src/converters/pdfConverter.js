// src/converters/pdfConverter.js
// PDF → Markdown using PDF.js (bundled)
// Preserves headings (detected by font size relative to body text) and lists

/**
 * Convert a PDF ArrayBuffer to Markdown string
 * @param {ArrayBuffer} buffer
 * @param {Object} options
 * @returns {Promise<string>}
 */
export async function convertPDF(buffer, options = {}) {
  const pdfjsLib = globalThis.pdfjsLib;
  if (!pdfjsLib) throw new Error('PDF.js not loaded');

  if (pdfjsLib.GlobalWorkerOptions && !pdfjsLib.GlobalWorkerOptions.workerSrc && globalThis.chrome?.runtime?.getURL) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('libs/pdf.worker.min.js');
  }

  const uint8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const loadingTask = pdfjsLib.getDocument({ data: uint8 });
  const pdf = await loadingTask.promise;

  const numPages = pdf.numPages;
  const lines = [];

  if (options.includeFrontmatter !== false) {
    const meta = await pdf.getMetadata().catch(() => ({}));
    const info = meta?.info ?? {};
    lines.push('---');
    if (info.Title) lines.push(`title: ${JSON.stringify(String(info.Title))}`);
    if (info.Author) lines.push(`author: ${JSON.stringify(String(info.Author))}`);
    if (info.Subject) lines.push(`subject: ${JSON.stringify(String(info.Subject))}`);
    if (info.Keywords) lines.push(`keywords: ${JSON.stringify(String(info.Keywords))}`);
    lines.push(`pages: ${numPages}`);
    lines.push(`converted_at: ${JSON.stringify(new Date().toISOString())}`);
    lines.push('converter: mark-my-words');
    lines.push('---');
    lines.push('');
  }

  // Pass 1: collect pages and estimate body font size (mode weighted by char count)
  const pageData = [];
  const fontBuckets = new Map();

  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent({ normalizeWhitespace: true });
    pageData.push({ pageNum, items: textContent.items });

    for (const item of textContent.items) {
      if (!item.str?.trim()) continue;
      const size = Math.round(Math.abs(item.transform?.[0] ?? 12));
      if (size > 0) {
        fontBuckets.set(size, (fontBuckets.get(size) ?? 0) + item.str.length);
      }
    }
    page.cleanup?.();
  }

  let bodyFontSize = 12;
  let maxChars = 0;
  for (const [size, count] of fontBuckets.entries()) {
    if (count > maxChars) {
      maxChars = count;
      bodyFontSize = size;
    }
  }

  // Pass 2: emit Markdown
  for (const { pageNum, items } of pageData) {
    if (numPages > 1) {
      lines.push(`\n---\n*Page ${pageNum} of ${numPages}*\n`);
    }

    const itemsByLine = groupItemsByLine(items);

    for (const lineItems of itemsByLine) {
      // Sort left-to-right within the line
      lineItems.sort((a, b) => (a.transform?.[4] ?? 0) - (b.transform?.[4] ?? 0));
      const text = lineItems.map(i => i.str).join(' ').replace(/\s+/g, ' ').trim();
      if (!text) continue;

      const avgFontSize =
        lineItems.reduce((s, i) => s + Math.abs(i.transform?.[0] ?? bodyFontSize), 0) / lineItems.length;
      const heading = detectHeadingLevel(avgFontSize, bodyFontSize);

      if (heading) {
        lines.push(`${heading} ${text}`);
      } else if (looksLikeBullet(text)) {
        lines.push(`- ${text.replace(/^[\s•·▪▸\-–—*]+/, '')}`);
      } else {
        lines.push(text);
      }
    }
  }

  return lines.join('\n');
}

function groupItemsByLine(items) {
  const nonEmpty = items.filter(i => i.str && i.str.length > 0);
  if (nonEmpty.length === 0) return [];

  // Sort top-to-bottom (PDF Y=0 is bottom, so higher Y comes first)
  const sorted = [...nonEmpty].sort((a, b) => (b.transform?.[5] ?? 0) - (a.transform?.[5] ?? 0));

  const tolerance = 3;
  const groups = [];
  let currentGroup = [sorted[0]];
  let currentY = sorted[0].transform?.[5] ?? 0;

  for (let i = 1; i < sorted.length; i++) {
    const item = sorted[i];
    const y = item.transform?.[5] ?? 0;
    if (Math.abs(y - currentY) <= tolerance) {
      currentGroup.push(item);
    } else {
      groups.push(currentGroup);
      currentGroup = [item];
      currentY = y;
    }
  }
  if (currentGroup.length) groups.push(currentGroup);
  return groups;
}

function detectHeadingLevel(fontSize, bodyFontSize) {
  const ratio = fontSize / (bodyFontSize || 12);
  if (ratio >= 2.0) return '#';
  if (ratio >= 1.6) return '##';
  if (ratio >= 1.3) return '###';
  if (ratio >= 1.15) return '####';
  return null;
}

function looksLikeBullet(text) {
  return /^[\s]*[•·▪▸\-–—*]\s+/.test(text);
}
