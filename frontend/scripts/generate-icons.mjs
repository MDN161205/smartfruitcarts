// Zero-dependency PNG generator for SmartCart PWA icons (180, 192, 512, maskable 512).
// Renders the SmartCart brand badge: #006E2D green rounded background, white map pin, #F59E0B mango dot, #16A34A leaf.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT_DIR = path.resolve(import.meta.dirname, '..', 'public', 'icons');
fs.mkdirSync(OUT_DIR, {recursive: true});

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(size, getPixel) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  let offset = 0;
  for (let y = 0; y < size; y++) {
    raw[offset++] = 0; // filter: None
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = getPixel(x, y, size);
      raw[offset++] = r;
      raw[offset++] = g;
      raw[offset++] = b;
      raw[offset++] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, {level: 9})),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderBrandIcon(size, maskable = false) {
  const bg = [0, 110, 45, 255]; // #006E2D
  const white = [255, 255, 255, 255];
  const amber = [245, 158, 11, 255]; // #F59E0B
  const leaf = [22, 163, 74, 255]; // #16A34A

  return encodePng(size, (x, y, s) => {
    const nx = (x + 0.5) / s; // 0..1
    const ny = (y + 0.5) / s;

    // Rounded background for standard icons; full-bleed for maskable icons
    if (!maskable) {
      const r = 0.22;
      const dx = Math.max(r - nx, 0, nx - (1 - r));
      const dy = Math.max(r - ny, 0, ny - (1 - r));
      if (dx * dx + dy * dy > r * r) {
        return [0, 0, 0, 0];
      }
    }

    // Scale icon artwork slightly inward for maskable safe zone
    const scale = maskable ? 0.62 : 0.76;
    const cx = (nx - 0.5) / scale + 0.5;
    const cy = (ny - 0.5) / scale + 0.5;

    // Map pin silhouette: circle top + lower teardrop
    const pinTopX = 0.5;
    const pinTopY = 0.41;
    const pinR = 0.28;
    const dxTop = cx - pinTopX;
    const dyTop = cy - pinTopY;
    const inTopCircle = dxTop * dxTop + dyTop * dyTop <= pinR * pinR;

    const tipY = 0.87;
    const inBottomPin =
      cy >= pinTopY &&
      cy <= tipY &&
      Math.abs(cx - pinTopX) <= pinR * Math.pow(1 - (cy - pinTopY) / (tipY - pinTopY), 0.72);

    const inPin = inTopCircle || inBottomPin;
    if (!inPin) return bg;

    // Leaf accent inside pin top-right
    const lx = (cx - 0.55) / 0.085;
    const ly = (cy - 0.24) / 0.045;
    const rotLx = lx * 0.8 - ly * 0.6;
    const rotLy = lx * 0.6 + ly * 0.8;
    if (rotLx * rotLx + rotLy * rotLy <= 1) {
      return leaf;
    }

    // Amber fruit dot
    const adx = cx - 0.5;
    const ady = cy - 0.42;
    if (adx * adx + ady * ady <= 0.135 * 0.135) {
      return amber;
    }

    return white;
  });
}

const targets = [
  {name: 'apple-touch-icon.png', size: 180, maskable: false},
  {name: 'icon-192.png', size: 192, maskable: false},
  {name: 'icon-512.png', size: 512, maskable: false},
  {name: 'icon-maskable-512.png', size: 512, maskable: true},
];

for (const t of targets) {
  const filePath = path.join(OUT_DIR, t.name);
  fs.writeFileSync(filePath, renderBrandIcon(t.size, t.maskable));
  console.log(`Generated ${t.name} (${t.size}x${t.size})`);
}
