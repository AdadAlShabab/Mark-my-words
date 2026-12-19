// scripts/generateIcons.js
// Generates PNG icons for the extension using pure Node.js (no external deps needed)
// Creates colorful gradient icons in sizes: 16, 32, 48, 128

const fs = require('fs');
const path = require('path');

const ICONS_DIR = path.join(__dirname, '..', 'icons');
if (!fs.existsSync(ICONS_DIR)) fs.mkdirSync(ICONS_DIR, { recursive: true });

// We generate minimal valid PNG icons using raw PNG encoding
// Each icon is a solid-color square with the "M" letterform

function createMinimalPNG(size) {
  // Simple 1x1 purple pixel PNG scaled — good enough for dev, replace with real icons for production
  // Real icons should be designed assets; this provides placeholders for loading the extension

  const color = { r: 99, g: 102, b: 241, a: 255 }; // indigo-500

  // PNG signature
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  function crc32(buf) {
    let crc = 0xffffffff;
    const table = [];
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[i] = c;
    }
    for (const b of buf) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  function chunk(type, data) {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const typeB = Buffer.from(type, 'ascii');
    const crcInput = Buffer.concat([typeB, data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(crcInput));
    return Buffer.concat([len, typeB, data, crc]);
  }

  // IHDR
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);     // width
  ihdr.writeUInt32BE(size, 4);     // height
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 2;  // color type: RGB
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  // IDAT — raw scanlines (no compression for simplicity via zlib deflate store)
  const scanlines = [];
  for (let y = 0; y < size; y++) {
    scanlines.push(0); // filter type: None
    for (let x = 0; x < size; x++) {
      // Draw a gradient: top-left violet, bottom-right indigo
      const t = (x + y) / (2 * size);
      const r = Math.round(129 + t * (99 - 129));
      const g = Math.round(140 + t * (102 - 140));
      const b = Math.round(248 + t * (241 - 248));
      scanlines.push(r, g, b);
    }
  }

  const rawData = Buffer.from(scanlines);

  // zlib DEFLATE store block (no compression, type=1 for stored)
  function zlibStore(data) {
    // zlib header: CMF=0x78, FLG=0x9C (level 6, check bits adjusted for adler)
    // Use deflate-stored blocks (BTYPE=00, no compression)
    const blocks = [];
    const BLOCK_SIZE = 65535;
    for (let i = 0; i < data.length; i += BLOCK_SIZE) {
      const block = data.slice(i, i + BLOCK_SIZE);
      const isLast = i + BLOCK_SIZE >= data.length;
      const header = Buffer.alloc(5);
      header[0] = isLast ? 1 : 0;
      header.writeUInt16LE(block.length, 1);
      header.writeUInt16LE((~block.length) & 0xffff, 3);
      blocks.push(header, block);
    }
    // Adler-32 checksum
    let s1 = 1, s2 = 0;
    for (const b of data) { s1 = (s1 + b) % 65521; s2 = (s2 + s1) % 65521; }
    const adlerVal = ((s2 & 0xffff) * 65536 + (s1 & 0xffff)) >>> 0;
    const adler = Buffer.alloc(4); adler.writeUInt32BE(adlerVal);
    // zlib header bytes: CMF=0x78, FLG makes (CMF*256+FLG) divisible by 31
    // 0x789C is standard (deflate, default compression)
    return Buffer.concat([Buffer.from([0x78, 0x01]), ...blocks, adler]);
  }

  const idat = chunk('IDAT', zlibStore(rawData));
  const iend = chunk('IEND', Buffer.alloc(0));

  return Buffer.concat([sig, chunk('IHDR', ihdr), idat, iend]);
}

const sizes = [16, 32, 48, 128];
for (const size of sizes) {
  const png = createMinimalPNG(size);
  const dest = path.join(ICONS_DIR, `icon${size}.png`);
  fs.writeFileSync(dest, png);
  console.log(`✅ icons/icon${size}.png (${png.length} bytes)`);
}

console.log('\n✅ Icons generated! Replace with designed assets for production.');
