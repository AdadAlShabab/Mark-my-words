// popup/popup.js — Extension popup & side panel controller

import { estimateCostSavings, chunkMarkdown } from '../src/tokenUtils.js';

const CATEGORY_LABELS = {
  'pdf': '📄 PDF', 'docx': '📝 Word', 'odt': '📝 OpenDoc', 'rtf': '📝 RTF',
  'text': '📄 Text', 'epub': '📚 eBook', 'xlsx': '📊 Excel', 'ods': '📊 Sheets',
  'csv': '📊 CSV/TSV', 'pptx': '📽️ PowerPoint', 'odp': '📽️ Impress',
  'html': '🌐 HTML', 'xml': '🏷️ XML', 'markdown': '✍️ Markdown',
  'rst': '📄 RST', 'asciidoc': '📄 AsciiDoc', 'latex': '🔬 LaTeX',
  'code': '💻 Source Code (40+ languages)', 'jupyter': '🔬 Jupyter Notebook',
  'json': '📋 JSON', 'yaml': '📋 YAML', 'toml': '📋 TOML',
  'ini': '📋 Config/INI', 'env': '🔐 .env Files', 'image': '🖼️ Images (stub)',
  'log': '📋 Log Files', 'diff': '🔄 Diff/Patch', 'email': '📧 Email (EML)',
  'ical': '📅 Calendar (ICS)', 'vcard': '👤 vCard', 'archive': '📦 Archives',
};

// ── State ─────────────────────────────────────────────────────────────────────
let currentMarkdown = '';
let pageMarkdown = '';

// ── Init ──────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  renderFormatGrid();
  await loadSettings();
  bindEvents();
});

// ── Tab switching ─────────────────────────────────────────────────────────────
function bindEvents() {
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
      tab.classList.add('active');
      document.getElementById(`tab-${tab.dataset.tab}`).classList.remove('hidden');
    });
  });

  // ── Drag & Drop ──
  const dropZone = document.getElementById('dropZone');
  dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('drag-over'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
  dropZone.addEventListener('drop', e => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    const files = [...e.dataTransfer.files];
    if (files.length) processFiles(files);
  });

  dropZone.addEventListener('click', () => document.getElementById('fileInput').click());

  document.getElementById('fileInput').addEventListener('change', e => {
    const files = [...e.target.files];
    if (files.length) processFiles(files);
  });

  // ── Side Panel ──
  document.getElementById('btnOpenSidePanel')?.addEventListener('click', async () => {
    try {
      const win = await chrome.windows.getCurrent();
      await chrome.sidePanel?.open({ windowId: win.id });
      window.close();
    } catch (e) {
      alert('Side Panel unavailable: ' + e.message);
    }
  });

  // ── Results ──
  document.getElementById('btnCopyAll').addEventListener('click', () => {
    navigator.clipboard.writeText(currentMarkdown).then(() => flashBtn('btnCopyAll', '✅ Copied!'));
  });
  document.getElementById('btnDownloadAll').addEventListener('click', () => {
    const suffix = document.getElementById('filenameSuffix').value.trim().replace(/[^a-zA-Z0-9._-]/g, '');
    const name = suffix ? `converted${suffix}.md` : 'converted.md';
    downloadText(currentMarkdown, name);
  });

  document.getElementById('chunkSizeSelect').addEventListener('change', () => {
    const maxTokens = parseInt(document.getElementById('chunkSizeSelect').value, 10);
    const btn = document.getElementById('btnDownloadChunks');
    if (maxTokens > 0 && currentMarkdown) {
      const chunks = chunkMarkdown(currentMarkdown, maxTokens);
      btn.textContent = `⬇ ${chunks.length} Chunk${chunks.length > 1 ? 's' : ''}`;
      btn.classList.remove('hidden');
    } else {
      btn.classList.add('hidden');
    }
  });

  document.getElementById('btnDownloadChunks').addEventListener('click', () => {
    const maxTokens = parseInt(document.getElementById('chunkSizeSelect').value, 10);
    if (!maxTokens || !currentMarkdown) return;
    const chunks = chunkMarkdown(currentMarkdown, maxTokens);
    const suffix = document.getElementById('filenameSuffix').value.trim().replace(/[^a-zA-Z0-9._-]/g, '');
    chunks.forEach((chunk, i) => {
      setTimeout(() => {
        downloadText(chunk.content, `converted${suffix}-part${i + 1}of${chunk.total}.md`);
      }, i * 120);
    });
  });

  // ── Page tab ──
  document.getElementById('btnConvertPage').addEventListener('click', convertCurrentPage);
  document.getElementById('btnConvertUrl').addEventListener('click', () => {
    const url = document.getElementById('urlInput').value.trim();
    if (url) convertUrl(url);
  });
  document.getElementById('btnCopyPage').addEventListener('click', () => {
    navigator.clipboard.writeText(pageMarkdown).then(() => flashBtn('btnCopyPage', '✅ Copied!'));
  });
  document.getElementById('btnDownloadPage').addEventListener('click', () => {
    const suffix = document.getElementById('filenameSuffix').value.trim().replace(/[^a-zA-Z0-9._-]/g, '');
    const name = suffix ? `page${suffix}.md` : 'page.md';
    downloadText(pageMarkdown, name);
  });

  // ── Settings ──
  document.getElementById('btnSaveSettings').addEventListener('click', saveSettings);
}

// ── File processing ───────────────────────────────────────────────────────────
async function processFiles(files) {
  const progArea = document.getElementById('progressArea');
  const resultsArea = document.getElementById('resultsArea');
  const progressFill = document.getElementById('progressFill');
  const progressName = document.getElementById('progressName');
  const progressStatus = document.getElementById('progressStatus');

  progArea.classList.remove('hidden');
  resultsArea.classList.add('hidden');

  const MAX_FILE_BYTES = 50 * 1024 * 1024;
  const allMarkdown = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const pct = Math.round((i / files.length) * 90);
    progressFill.style.width = `${pct}%`;
    progressName.textContent = file.name;
    progressStatus.textContent = `${i + 1} / ${files.length}`;

    if (file.size > MAX_FILE_BYTES) {
      allMarkdown.push(`# Skipped \`${file.name}\`\n\n> File exceeds 50 MB limit (${formatBytes(file.size)}).`);
      continue;
    }

    try {
      const buffer = await readFileAsBuffer(file);
      const result = await chrome.runtime.sendMessage({
        type: 'CONVERT_FILE',
        payload: { bufferBase64: bufferToBase64(buffer), filename: file.name, mime: file.type },
      });

      if (result?.success) {
        allMarkdown.push(result.markdown);
      } else {
        allMarkdown.push(`# Error converting \`${file.name}\`\n\n> ${result?.error ?? 'Unknown error'}`);
      }
    } catch (err) {
      allMarkdown.push(`# Error\n\n> ${err.message}`);
    }
  }

  progressFill.style.width = '100%';
  progressStatus.textContent = 'Done!';
  currentMarkdown = allMarkdown.join('\n\n---\n\n');

  // Show results
  setTimeout(() => {
    progArea.classList.add('hidden');
    resultsArea.classList.remove('hidden');
    document.getElementById('previewArea').value = currentMarkdown.slice(0, 3000) +
      (currentMarkdown.length > 3000 ? '\n\n... (preview truncated)' : '');

    // Token & cost savings estimate
    const { showTokenSavings } = getSettingsFromUI();
    const savedEl = document.getElementById('tokenSavings');
    if (showTokenSavings) {
      const originalSize = files.reduce((s, f) => s + f.size, 0);
      const stats = estimateCostSavings(originalSize, currentMarkdown);
      savedEl.classList.remove('hidden');
      savedEl.textContent =
        `🪙 ~${stats.mdTokens.toLocaleString()} tokens (~${stats.reductionPct}% saved vs ~${stats.estRawTokens.toLocaleString()} raw) · ` +
        `Est. saved: $${stats.providers.claude} Claude / $${stats.providers.gpt} GPT / $${stats.providers.gemini} Gemini`;
    } else {
      savedEl.classList.add('hidden');
      savedEl.textContent = '';
    }
    document.getElementById('chunkSizeSelect').dispatchEvent(new Event('change'));
  }, 500);
}

// ── Page conversion ───────────────────────────────────────────────────────────
async function convertCurrentPage() {
  const btn = document.getElementById('btnConvertPage');
  btn.disabled = true;
  btn.textContent = '⏳ Converting...';

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const result = await chrome.runtime.sendMessage({
      type: 'CONVERT_PAGE',
      tab: tab ? { id: tab.id, url: tab.url } : undefined,
    });

    if (result?.success) {
      pageMarkdown = result.markdown;
      showPageResult(pageMarkdown);
    } else {
      alert('Page conversion failed: ' + (result?.error ?? 'Unknown error'));
    }
  } catch (e) {
    alert('Page conversion failed: ' + e.message);
  } finally {
    btn.disabled = false;
    btn.textContent = '📄 Convert Current Page';
  }
}

async function convertUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    alert('Please enter a valid URL.');
    return;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    alert('Only http:// and https:// URLs are supported.');
    return;
  }

  const btn = document.getElementById('btnConvertUrl');
  btn.disabled = true;
  btn.textContent = '⏳';
  try {
    const result = await chrome.runtime.sendMessage({ type: 'CONVERT_URL', url: parsed.href });
    if (result?.success) {
      pageMarkdown = result.markdown;
      showPageResult(pageMarkdown);
    } else {
      alert('Failed to convert URL: ' + (result?.error ?? 'Unknown error'));
    }
  } catch (e) {
    alert('Failed to fetch URL: ' + e.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Go';
  }
}

function showPageResult(md) {
  document.getElementById('pageResult').classList.remove('hidden');
  document.getElementById('pagePreview').value = md.slice(0, 3000) + (md.length > 3000 ? '\n...' : '');
}

// ── Settings ──────────────────────────────────────────────────────────────────
async function loadSettings() {
  const defaults = {
    autoIntercept: false,
    includeFrontmatter: true,
    mainContentOnly: true,
    stripComments: false,
    aiChatDropIntercept: false,
    showTokenSavings: true,
    filenameSuffix: '',
  };
  const stored = await chrome.storage.sync.get(defaults);
  document.getElementById('autoIntercept').checked = stored.autoIntercept;
  document.getElementById('includeFrontmatter').checked = stored.includeFrontmatter;
  document.getElementById('mainContentOnly').checked = stored.mainContentOnly;
  document.getElementById('stripComments').checked = stored.stripComments;
  document.getElementById('aiChatDropIntercept').checked = stored.aiChatDropIntercept;
  document.getElementById('showTokenSavings').checked = stored.showTokenSavings;
  document.getElementById('filenameSuffix').value = stored.filenameSuffix;
}

async function saveSettings() {
  const settings = getSettingsFromUI();
  await chrome.storage.sync.set(settings);
  flashBtn('btnSaveSettings', '✅ Saved!');
}

function getSettingsFromUI() {
  return {
    autoIntercept: document.getElementById('autoIntercept').checked,
    includeFrontmatter: document.getElementById('includeFrontmatter').checked,
    mainContentOnly: document.getElementById('mainContentOnly').checked,
    stripComments: document.getElementById('stripComments').checked,
    aiChatDropIntercept: document.getElementById('aiChatDropIntercept').checked,
    showTokenSavings: document.getElementById('showTokenSavings').checked,
    filenameSuffix: document.getElementById('filenameSuffix').value,
  };
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function renderFormatGrid() {
  const grid = document.getElementById('formatGrid');
  document.getElementById('formatCount').textContent = '150+';
  grid.innerHTML = Object.entries(CATEGORY_LABELS)
    .map(([, label]) => `<div class="format-item">${label}</div>`)
    .join('');
}

function bufferToBase64(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function readFileAsBuffer(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => resolve(e.target.result);
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}

function downloadText(text, filename) {
  const blob = new Blob([text], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function flashBtn(id, label) {
  const btn = document.getElementById(id);
  if (!btn.dataset.originalLabel) {
    btn.dataset.originalLabel = btn.textContent;
  }
  clearTimeout(btn._flashTimer);
  btn.textContent = label;
  btn._flashTimer = setTimeout(() => {
    btn.textContent = btn.dataset.originalLabel;
  }, 2000);
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}
