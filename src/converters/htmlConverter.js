// src/converters/htmlConverter.js
// Converts HTML → Clean Markdown using Turndown
// Strips nav, ads, scripts, styles — extracts semantic content only

let tdInstance = null;

function getTurndown() {
  if (tdInstance) return tdInstance;

  const TurndownService = globalThis.TurndownService;
  if (!TurndownService) {
    throw new Error('TurndownService not loaded. Run `npm run libs` first.');
  }

  const td = new TurndownService({
    headingStyle: 'atx',
    hr: '---',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    fence: '```',
    emDelimiter: '_',
    strongDelimiter: '**',
    linkStyle: 'inlined',
    linkReferenceStyle: 'full',
  });

  // Use GFM plugin if loaded
  if (globalThis.turndownPluginGfm?.gfm) {
    td.use(globalThis.turndownPluginGfm.gfm);
  }

  // Keep <table> as Markdown table
  td.addRule('tables', {
    filter: ['table'],
    replacement(content, node) {
      const rows = [...node.querySelectorAll('tr')];
      if (rows.length === 0) return content;
      const headerRow = rows[0];
      const headers = [...headerRow.querySelectorAll('th, td')].map(c =>
        c.textContent.trim().replace(/\|/g, '\\|').replace(/\s+/g, ' ')
      );
      if (headers.length === 0) return content;
      const sep = headers.map(() => '---');
      const bodyRows = rows.slice(1).map(row => {
        const cells = [...row.querySelectorAll('td, th')].map(c =>
          c.textContent.trim().replace(/\|/g, '\\|').replace(/\s+/g, ' ')
        );
        while (cells.length < headers.length) cells.push('');
        return cells.slice(0, headers.length);
      });
      const lines = [
        `| ${headers.join(' | ')} |`,
        `| ${sep.join(' | ')} |`,
        ...bodyRows.map(r => `| ${r.join(' | ')} |`),
      ];
      return '\n\n' + lines.join('\n') + '\n\n';
    },
  });

  // Preserve code blocks
  td.addRule('codeBlocks', {
    filter: node => node.nodeName === 'PRE' && node.querySelector('code'),
    replacement(_content, node) {
      const code = node.querySelector('code');
      const lang = [...(code.className?.split(' ') ?? [])]
        .find(c => c.startsWith('language-'))
        ?.replace('language-', '') ?? '';
      return `\n\n\`\`\`${lang}\n${code.textContent}\n\`\`\`\n\n`;
    },
  });

  // Sanitize links (block javascript:, vbscript:, data: URIs)
  td.addRule('safeLinks', {
    filter: node => node.nodeName === 'A' && node.getAttribute('href'),
    replacement(content, node) {
      const href = (node.getAttribute('href') || '').trim();
      const lower = href.toLowerCase();
      if (lower.startsWith('javascript:') || lower.startsWith('vbscript:') || lower.startsWith('data:')) {
        return content;
      }
      const title = node.getAttribute('title');
      const titlePart = title ? ` "${title.replace(/"/g, '\\"')}"` : '';
      return `[${content}](${href}${titlePart})`;
    },
  });

  // Strip base64 data:image blobs to save AI tokens
  td.addRule('stripDataImages', {
    filter: node => node.nodeName === 'IMG',
    replacement(_content, node) {
      const alt = (node.getAttribute('alt') || '').trim();
      const src = (node.getAttribute('src') || '').trim();
      if (!src || src.toLowerCase().startsWith('data:')) {
        return alt ? `[Image: ${alt}]` : '[embedded image]';
      }
      return `![${alt}](${src})`;
    },
  });

  // Remove noise elements
  td.remove([
    'script', 'style', 'noscript', 'iframe', 'head', 'footer',
    'nav', 'aside', 'form', 'button', 'input', 'select',
    'textarea', 'dialog', 'menu', 'menuitem', 'svg', 'canvas',
    'video', 'audio', 'object', 'embed', 'applet',
  ]);

  tdInstance = td;
  return tdInstance;
}

/**
 * Extract main content from an HTML document
 */
function extractMainContent(doc) {
  const selectors = [
    'main', 'article', '[role="main"]',
    '.main-content', '#main-content', '#content',
    '.post-body', '.entry-content', '.article-body',
    '.markdown-body', '.prose', '.content',
    'body',
  ];
  for (const sel of selectors) {
    const el = doc.querySelector(sel);
    if (el && el.textContent.trim().length > 0) return el;
  }
  return doc.body ?? doc.documentElement;
}

export function convertHTML(html, options = {}) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const title = (doc.title || '').trim();

  const metaDesc = doc.querySelector('meta[name="description"]')?.content?.trim() ?? '';
  const metaAuthor = doc.querySelector('meta[name="author"]')?.content?.trim() ?? '';
  const canonical = doc.querySelector('link[rel="canonical"]')?.href?.trim() ?? '';

  const mainEl = options.mainContentOnly !== false
    ? extractMainContent(doc)
    : (doc.body ?? doc.documentElement);

  const td = getTurndown();
  let markdown = mainEl ? td.turndown(mainEl) : '';

  if (title) {
    markdown = `# ${title}\n\n${markdown}`;
  }

  if (options.includeFrontmatter === false) {
    return markdown;
  }

  const frontmatter = [
    '---',
    `title: ${JSON.stringify(title)}`,
    metaDesc ? `description: ${JSON.stringify(metaDesc)}` : null,
    metaAuthor ? `author: ${JSON.stringify(metaAuthor)}` : null,
    canonical ? `source: ${JSON.stringify(canonical)}` : null,
    `converted_at: ${JSON.stringify(new Date().toISOString())}`,
    `converter: mark-my-words`,
    '---',
  ].filter(Boolean).join('\n');

  return frontmatter + '\n\n' + markdown;
}
