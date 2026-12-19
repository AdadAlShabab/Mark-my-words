// scripts/downloadLibs.js
// Downloads all required third-party JS libraries into /libs

const https = require('https');
const fs = require('fs');
const path = require('path');

const LIBS_DIR = path.join(__dirname, '..', 'libs');
if (!fs.existsSync(LIBS_DIR)) fs.mkdirSync(LIBS_DIR, { recursive: true });

const LIBS = [
  {
    url: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.0.379/pdf.min.js',
    file: 'pdf.min.js',
    desc: 'PDF.js (Mozilla) — PDF parsing',
  },
  {
    url: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.0.379/pdf.worker.min.js',
    file: 'pdf.worker.min.js',
    desc: 'PDF.js Worker',
  },
  {
    url: 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
    file: 'jszip.min.js',
    desc: 'JSZip — DOCX/XLSX/PPTX parsing (ZIP-based Office formats)',
  },
  {
    url: 'https://cdn.jsdelivr.net/npm/turndown@7.1.3/dist/turndown.browser.umd.min.js',
    file: 'turndown.min.js',
    desc: 'Turndown — HTML→Markdown',
  },
  {
    url: 'https://cdn.jsdelivr.net/npm/turndown-plugin-gfm@1.0.2/dist/turndown-plugin-gfm.browser.umd.min.js',
    file: 'turndown-plugin-gfm.min.js',
    desc: 'Turndown GFM plugin — tables, strikethrough',
  },
];

function download(url, dest, desc) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    const protocol = url.startsWith('https') ? require('https') : require('http');
    protocol.get(url, response => {
      if (response.statusCode === 301 || response.statusCode === 302) {
        file.close();
        fs.unlinkSync(dest);
        return download(response.headers.location, dest, desc).then(resolve).catch(reject);
      }
      if (response.statusCode < 200 || response.statusCode >= 400) {
        file.close();
        fs.unlinkSync(dest);
        return reject(new Error(`HTTP ${response.statusCode} for ${url}`));
      }
      response.pipe(file);
      file.on('finish', () => {
        file.close();
        const size = fs.statSync(dest).size;
        console.log(`✅ ${desc} (${(size / 1024).toFixed(0)} KB)`);
        resolve();
      });
    }).on('error', err => {
      fs.unlink(dest, () => {});
      reject(err);
    });
  });
}

(async () => {
  console.log('📦 Downloading libraries...\n');
  for (const lib of LIBS) {
    const dest = path.join(LIBS_DIR, lib.file);
    if (fs.existsSync(dest)) {
      console.log(`⏭  ${lib.desc} (already cached)`);
      continue;
    }
    process.stdout.write(`⬇  ${lib.desc}... `);
    await download(lib.url, dest, lib.desc).catch(err => {
      console.error(`\n❌ Failed: ${err.message}`);
    });
  }

  // Patch pdf.js to use local worker
  const pdfJs = path.join(LIBS_DIR, 'pdf.min.js');
  if (fs.existsSync(pdfJs)) {
    let content = fs.readFileSync(pdfJs, 'utf8');
    if (!content.includes('GlobalWorkerOptions.workerSrc')) {
      content = `globalThis.pdfjsLib = {};\n` + content;
    }
    // Set worker src to local
    content = content.replace(
      /workerSrc\s*=\s*['""][^'"]+['"]/g,
      `workerSrc = chrome.runtime.getURL('libs/pdf.worker.min.js')`
    );
    fs.writeFileSync(pdfJs, content);
    console.log('🔧 Patched pdf.js worker path');
  }

  console.log('\n✅ All libraries ready!');
})();
