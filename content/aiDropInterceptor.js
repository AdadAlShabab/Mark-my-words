// content/aiDropInterceptor.js
// Optional drag-and-drop interceptor for AI chat interfaces (ChatGPT, Claude, Gemini).
// Converts heavy PDF/Office/HTML/Code files into clean .md locally before upload.

(() => {
  const MAX_FILE_BYTES = 50 * 1024 * 1024;
  const syntheticDrops = new WeakSet();
  let enabled = false;

  chrome.storage.sync.get({ aiChatDropIntercept: false }, (res) => {
    enabled = Boolean(res.aiChatDropIntercept);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes.aiChatDropIntercept) {
      enabled = Boolean(changes.aiChatDropIntercept.newValue);
    }
  });

  document.addEventListener('drop', async (event) => {
    if (!enabled) return;
    if (syntheticDrops.has(event)) return;

    const files = [...(event.dataTransfer?.files ?? [])];
    if (files.length === 0) return;

    // Only intercept if at least one file isn't already Markdown and isn't an image
    const convertible = files.filter(f => {
      const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
      return ext !== 'md' && ext !== 'markdown' && !f.type.startsWith('image/') && f.size <= MAX_FILE_BYTES;
    });
    if (convertible.length === 0) return;

    event.preventDefault();
    event.stopPropagation();

    const target = event.target;
    const dt = new DataTransfer();

    for (const file of files) {
      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      if (ext === 'md' || ext === 'markdown' || file.type.startsWith('image/') || file.size > MAX_FILE_BYTES) {
        dt.items.add(file);
        continue;
      }

      try {
        const buffer = await file.arrayBuffer();
        const result = await chrome.runtime.sendMessage({
          type: 'CONVERT_FILE',
          payload: {
            bufferBase64: bufferToBase64(buffer),
            filename: file.name,
            mime: file.type,
          },
        });

        if (result?.success) {
          const mdName = (file.name.replace(/\.[^.]+$/, '') || 'converted') + '.md';
          dt.items.add(new File([result.markdown], mdName, { type: 'text/markdown' }));
        } else {
          dt.items.add(file);
        }
      } catch {
        dt.items.add(file);
      }
    }

    const newEvent = new DragEvent('drop', {
      bubbles: true,
      cancelable: true,
      dataTransfer: dt,
    });
    syntheticDrops.add(newEvent);
    target.dispatchEvent(newEvent);
  }, true);

  function bufferToBase64(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }
})();
