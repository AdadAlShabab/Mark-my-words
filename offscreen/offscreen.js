// offscreen/offscreen.js — DOM-capable conversion worker
// Runs in an Offscreen Document so it has DOMParser, full browser APIs

import { convertToMarkdown } from '../src/converter.js';

// Receive conversion requests from background service worker
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return false;
  if (message?.target !== 'offscreen') return false;

  if (message.type === 'CONVERT_BUFFER') {
    const { buffer, bufferBase64, filename, mime, options } = message.payload;
    const uint8 = bufferBase64 ? base64ToUint8(bufferBase64) : new Uint8Array(buffer);
    convertToMarkdown(uint8, filename, { ...(options ?? {}), mime })
      .then(result => sendResponse(result))
      .catch(err => sendResponse({ success: false, error: String(err) }));
    return true; // keep message channel open
  }
});

function base64ToUint8(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

console.log('[MarkMyWords] Offscreen document ready');
