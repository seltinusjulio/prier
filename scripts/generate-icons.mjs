#!/usr/bin/env node
/**
 * Generates crisp RGBA PNG (32x32, 128x128) and Windows ICO icons for Tauri v2
 * using only Node built-in zlib (zero native dependencies).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderIconRGBA(size) {
  const buf = Buffer.alloc(size * size * 4);
  const radius = size * 0.18;

  const setPixel = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = (y * size + x) * 4;
    buf[idx] = r;
    buf[idx + 1] = g;
    buf[idx + 2] = b;
    buf[idx + 3] = a;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Rounded square mask
      const dx = Math.max(radius - x, 0, x - (size - 1 - radius));
      const dy = Math.max(radius - y, 0, y - (size - 1 - radius));
      const dist = Math.hypot(dx, dy);
      if (dist > radius) {
        setPixel(x, y, 0, 0, 0, 0);
        continue;
      }

      // Editorial Prussian Blue (#1E4E79) with subtle top-to-bottom tone shift
      const t = y / size;
      let r = Math.round(30 - t * 8);
      let g = Math.round(78 - t * 14);
      let b = Math.round(121 - t * 18);

      // Subtle inner warm paper frame
      const inset = Math.round(size * 0.1);
      const border = Math.max(1, Math.round(size * 0.03));
      const inFrame =
        x >= inset &&
        x < size - inset &&
        y >= inset &&
        y < size - inset &&
        (x < inset + border ||
          x >= size - inset - border ||
          y < inset + border ||
          y >= size - inset - border);
      if (inFrame) {
        r = 250;
        g = 249;
        b = 246;
      }

      // Stylized Not Angka "1" + octave dot above in warm ivory (#FAF9F6)
      const nx = x / size;
      const ny = y / size;

      // Upper octave dot
      const dotDist = Math.hypot(nx - 0.5, ny - 0.25);
      const isDot = dotDist <= 0.055;

      // Vertical stem of numeral "1"
      const isStem = nx >= 0.455 && nx <= 0.545 && ny >= 0.36 && ny <= 0.75;
      // Top serif flag of "1"
      const isFlag = nx >= 0.36 && nx <= 0.48 && ny >= 0.38 && ny <= 0.46 && (nx + ny >= 0.78);
      // Base serif bar of "1"
      const isBase = nx >= 0.36 && nx <= 0.64 && ny >= 0.71 && ny <= 0.77;

      if (isDot || isStem || isFlag || isBase) {
        r = 250;
        g = 249;
        b = 246;
      }

      setPixel(x, y, r, g, b, 255);
    }
  }
  return buf;
}

function buildICO(pngEntries) {
  const count = pngEntries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = ICO
  header.writeUInt16LE(count, 4);

  const dir = Buffer.alloc(16 * count);
  let offset = 6 + 16 * count;

  pngEntries.forEach(({ size, data }, i) => {
    const pos = i * 16;
    dir[pos] = size >= 256 ? 0 : size;
    dir[pos + 1] = size >= 256 ? 0 : size;
    dir[pos + 2] = 0; // color palette
    dir[pos + 3] = 0; // reserved
    dir.writeUInt16LE(1, pos + 4); // planes
    dir.writeUInt16LE(32, pos + 6); // bpp
    dir.writeUInt32LE(data.length, pos + 8);
    dir.writeUInt32LE(offset, pos + 12);
    offset += data.length;
  });

  return Buffer.concat([header, dir, ...pngEntries.map((e) => e.data)]);
}

const iconsDir = path.resolve(process.cwd(), 'src-tauri', 'icons');
fs.mkdirSync(iconsDir, { recursive: true });

const png32 = encodePNG(32, 32, renderIconRGBA(32));
const png64 = encodePNG(64, 64, renderIconRGBA(64));
const png128 = encodePNG(128, 128, renderIconRGBA(128));
const png256 = encodePNG(256, 256, renderIconRGBA(256));

fs.writeFileSync(path.join(iconsDir, '32x32.png'), png32);
fs.writeFileSync(path.join(iconsDir, '128x128.png'), png128);
fs.writeFileSync(
  path.join(iconsDir, 'icon.ico'),
  buildICO([
    { size: 32, data: png32 },
    { size: 64, data: png64 },
    { size: 128, data: png128 },
    { size: 256, data: png256 },
  ])
);

console.log('Generated Tauri icons in src-tauri/icons (32x32.png, 128x128.png, icon.ico).');
