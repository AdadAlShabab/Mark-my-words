// background.js — Manifest V3 Service Worker
// Mark My Words: Universal File → Markdown Converter
// All processing is LOCAL — no data leaves the browser.

import { SUPPORTED_EXTENSIONS, SUPPORTED_MIMES } from './src/fileTypes.js';

const OFFSCREEN_URL = chrome.runtime.getURL('offscreen/offscreen.html');
const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB DoS guard
let offscreenCreating = null;

// ─── Offscreen Document lifecycle ───────────────────────────────────────────

async function ensureOffscreenDocument() {
  if (typeof chrome.offscreen.hasDocument === 'function') {
    const existing = await chrome.offscreen.hasDocument();
    if (existing) return;
  } else {
    const contexts = await chrome.runtime.getContexts?.({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
      documentUrls: [OFFSCREEN_URL],
    }) ?? [];
    if (contexts.length > 0) return;
  }

  if (offscreenCreating) {
    await offscreenCreating;
    return;
  }

  offscreenCreating = chrome.offscreen.createDocument({
    url: OFFSCREEN_URL,
    reasons: ['DOM_PARSER', 'BLOBS'],
    justification: 'Parse and convert files to Markdown locally without any external requests',
  });
  try {
    await offscreenCreating;
  } finally {
    offscreenCreating = null;
  }
}

// ─── Message router ──────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Reject messages from outside this extension
  if (sender.id !== chrome.runtime.id) return false;
  // Ignore messages intended for the offscreen document
  if (message?.target === 'offscreen') return false;

  if (message.type === 'CONVERT_FILE') {
    handleConvertFile(message).then(sendResponse).catch(err => {
      sendResponse({ success: false, error: err.message });
    });
    return true;
  }
  if (message.type === 'CONVERT_PAGE') {
    handleConvertPage(message.tab ?? sender.tab).then(sendResponse).catch(err => {
      sendResponse({ success: false, error: err.message });
    });
    return true;
  }
  if (message.type === 'CONVERT_URL') {
    fetchAndConvert(message.url, { download: false }).then(sendResponse).catch(err => {
      sendResponse({ success: false, error: err.message });
    });
    return true;
  }
});

// ─── Download interception ───────────────────────────────────────────────────

chrome.downloads.onCreated.addListener(async (item) => {
  // Never intercept our own data: URL downloads
  if (!item.url || item.url.startsWith('data:') || item.url.startsWith('blob:')) return;
  if (!isAllowedHttpUrl(item.url)) return;

  const { autoIntercept } = await chrome.storage.sync.get({ autoIntercept: false });
  if (!autoIntercept) return;

  const rawName = item.filename || item.url.split('?')[0] || '';
  const ext = rawName.split('.').pop()?.toLowerCase() ?? '';
  const mime = item.mime?.toLowerCase() ?? '';

  if (SUPPORTED_EXTENSIONS.has(ext) || [...SUPPORTED_MIMES].some(m => mime.includes(m))) {
    if (item.totalBytes > MAX_FILE_BYTES) return;

    try {
      await chrome.downloads.pause(item.id);
    } catch {
      return; // Already completed or cannot be paused
    }

    try {
      const resp = await fetch(item.url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const arrayBuffer = await resp.arrayBuffer();
      if (arrayBuffer.byteLength > MAX_FILE_BYTES) {
        await chrome.downloads.resume(item.id).catch(() => {});
        return;
      }

      const filename = (rawName.split(/[\\/]/).pop() || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
      await ensureOffscreenDocument();

      const result = await sendToOffscreen({
        target: 'offscreen',
        type: 'CONVERT_BUFFER',
        payload: { bufferBase64: uint8ToBase64(new Uint8Array(arrayBuffer)), filename, mime },
      });

      if (result?.success) {
        await chrome.downloads.cancel(item.id).catch(() => {});
        await downloadMarkdown(result.markdown, toMarkdownFilename(filename));
        notify('✅ Converted to Markdown', filename);
      } else {
        await chrome.downloads.resume(item.id).catch(() => {});
      }
    } catch (e) {
      await chrome.downloads.resume(item.id).catch(() => {});
      console.error('[MarkMyWords] Auto-intercept failed:', e);
    }
  }
});

// ─── Context menu setup ──────────────────────────────────────────────────────

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'mmw-convert-link',
      title: '📄 Convert to Markdown',
      contexts: ['link'],
    });
    chrome.contextMenus.create({
      id: 'mmw-convert-page',
      title: '📄 Convert Page to Markdown',
      contexts: ['page'],
    });
    chrome.contextMenus.create({
      id: 'mmw-convert-selection',
      title: '📄 Convert Selection to Markdown',
      contexts: ['selection'],
    });
    chrome.contextMenus.create({
      id: 'mmw-open-sidepanel',
      title: '📌 Open Mark My Words Side Panel',
      contexts: ['page', 'action'],
    });
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'mmw-convert-link' && info.linkUrl) {
    await fetchAndConvert(info.linkUrl, { download: true });
  } else if (info.menuItemId === 'mmw-convert-page') {
    const res = await handleConvertPage(tab);
    if (res?.success) {
      await downloadMarkdown(res.markdown, 'page.md');
    } else if (res?.error) {
      notify('❌ Conversion failed', res.error);
    }
  } else if (info.menuItemId === 'mmw-convert-selection' && info.selectionText) {
    const md = `# Selected Text\n\n${info.selectionText}`;
    await downloadMarkdown(md, 'selection.md');
  } else if (info.menuItemId === 'mmw-open-sidepanel' && tab?.windowId) {
    await chrome.sidePanel?.open({ windowId: tab.windowId }).catch(() => {});
  }
});

// ─── Core helpers ────────────────────────────────────────────────────────────

async function handleConvertFile(message) {
  const { buffer, bufferBase64, filename, mime } = message.payload ?? {};
  if (!bufferBase64 && !Array.isArray(buffer) && !(buffer instanceof Uint8Array)) {
    throw new Error('Invalid file buffer');
  }
  const approxBytes = bufferBase64 ? Math.ceil(bufferBase64.length * 0.75) : buffer.length;
  if (approxBytes > MAX_FILE_BYTES) {
    throw new Error(`File exceeds ${MAX_FILE_BYTES / (1024 * 1024)} MB limit`);
  }
  const settings = await getConversionSettings();
  await ensureOffscreenDocument();
  return sendToOffscreen({
    target: 'offscreen',
    type: 'CONVERT_BUFFER',
    payload: { buffer, bufferBase64, filename, mime, options: settings },
  });
}

async function handleConvertPage(tab) {
  let targetTab = tab;
  if (!targetTab?.id) {
    const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
    targetTab = active;
  }
  if (!targetTab?.id) {
    throw new Error('No active tab found');
  }
  if (!isAllowedHttpUrl(targetTab.url)) {
    throw new Error('Cannot convert restricted browser pages');
  }

  const results = await chrome.scripting.executeScript({
    target: { tabId: targetTab.id },
    func: () => document.documentElement.outerHTML,
  });
  const html = results?.[0]?.result;
  if (!html) throw new Error('Could not read page HTML');

  const settings = await getConversionSettings();
  await ensureOffscreenDocument();
  const safeName = (targetTab.url?.split('/').pop()?.split('?')[0] || 'page').replace(/[^a-zA-Z0-9._-]/g, '_');

  return sendToOffscreen({
    target: 'offscreen',
    type: 'CONVERT_BUFFER',
    payload: {
      bufferBase64: uint8ToBase64(new TextEncoder().encode(html)),
      filename: `${safeName}.html`,
      options: settings,
    },
  });
}

async function fetchAndConvert(url, { download = true } = {}) {
  if (!isAllowedHttpUrl(url)) {
    const msg = 'Only http:// and https:// URLs are supported';
    if (download) notify('❌ Invalid URL', msg);
    return { success: false, error: msg };
  }

  try {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status} ${resp.statusText}`);

    const contentLength = parseInt(resp.headers.get('content-length') ?? '0', 10);
    if (contentLength > MAX_FILE_BYTES) {
      throw new Error(`Remote file exceeds ${MAX_FILE_BYTES / (1024 * 1024)} MB limit`);
    }

    const arrayBuffer = await resp.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_FILE_BYTES) {
      throw new Error(`Remote file exceeds ${MAX_FILE_BYTES / (1024 * 1024)} MB limit`);
    }

    const rawName = url.split('/').pop()?.split('?')[0] || 'page.html';
    const filename = rawName.includes('.') ? rawName : `${rawName}.html`;
    const mime = resp.headers.get('content-type')?.split(';')[0]?.trim();
    const settings = await getConversionSettings();

    await ensureOffscreenDocument();
    const result = await sendToOffscreen({
      target: 'offscreen',
      type: 'CONVERT_BUFFER',
      payload: { bufferBase64: uint8ToBase64(new Uint8Array(arrayBuffer)), filename, mime, options: settings },
    });

    if (result?.success) {
      if (download) {
        await downloadMarkdown(result.markdown, toMarkdownFilename(filename));
      }
    } else if (download) {
      notify('❌ Conversion failed', result?.error ?? 'Unknown error');
    }
    return result;
  } catch (e) {
    if (download) notify('❌ Fetch failed', e.message);
    return { success: false, error: e.message };
  }
}

function sendToOffscreen(message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
      resolve(response);
    });
  });
}

function uint8ToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

// MV3 Service Workers do not have URL.createObjectURL — encode as UTF-8 base64 data URL
function downloadMarkdown(content, filename) {
  const bytes = new TextEncoder().encode(content);
  const dataUrl = `data:text/markdown;charset=utf-8;base64,${uint8ToBase64(bytes)}`;
  return chrome.downloads.download({ url: dataUrl, filename, saveAs: false });
}

function toMarkdownFilename(filename) {
  const base = filename.replace(/\.[^.]+$/, '') || 'converted';
  return `${base}.md`;
}

function isAllowedHttpUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function getConversionSettings() {
  return chrome.storage.sync.get({
    includeFrontmatter: true,
    mainContentOnly: true,
    stripComments: false,
  });
}

function notify(title, message) {
  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'icons/icon48.png',
    title,
    message: message ?? '',
  });
}
