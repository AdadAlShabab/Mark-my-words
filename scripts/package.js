// scripts/package.js
// Packages the extension into a .zip for Chrome Web Store upload

const archiver = require('archiver');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'mark-my-words.zip');

const output = fs.createWriteStream(OUT);
const archive = archiver('zip', { zlib: { level: 9 } });

const EXCLUDE = [
  'node_modules', 'scripts', '.git', '*.zip', 'package.json',
  'package-lock.json', '.gitignore', 'README.md',
];

output.on('close', () => {
  const size = (archive.pointer() / 1024).toFixed(0);
  console.log(`✅ Packaged: mark-my-words.zip (${size} KB)`);
});

archive.on('error', err => { throw err; });
archive.pipe(output);

// Add all files except excluded
archive.glob('**/*', {
  cwd: ROOT,
  ignore: EXCLUDE.flatMap(e => [e, `**/${e}`, `${e}/**`]),
});

archive.finalize();
