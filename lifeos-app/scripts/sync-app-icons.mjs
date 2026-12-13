import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');

const MASK_SIZE = 640;
const BG_RGB = [17, 19, 21];
const FG_RGB = [216, 190, 142];

const MASK_ZLIB_BASE64 =
  'eNrtnYu1pDiShvEAD/AAD/AAD/AAD+QBHsgDeYAH8gAP8AAPmJu3bvV0VWfqEYoQEvz/nN0921OdlQmf4qVQqGkgCIIgCIIg' +
  'CIIgCIIgCIIgCIIgCIIgCIIgCIIgCIIgCIIgCIIgCIIgCIIgCIIgCIIgCIIgCIIgCIIgCIIgCIIgCIIgCLqL2i6D8Jh/Hvb3' +
  '0+5/9P1o2rZ99CNZj11ew4OB64dxXrRZV2u37etZHN86f/2fr/9/26xdV6OXeRr6F4/PekL2zKDxeeD146y0sfsR96SOzb5Q' +
  'HPsW/IE/InjLusVy9x8Oj33Vaho68Af+QskbXuQdrE9ut0aNfQf+wJ8ziRsXYw+x5/dlC+ebemTwl6huVGY7MjzEfV2mHvyB' +
  'v/+rnxa7nxl1bGYeWvAH/tp+lvS4Lm2ruk9eAv4oPnfS9rxUu1E9+Hsif+2oLrJ7//HFeurA36P460aznwVpX+ce/D2Ev24u' +
  'C74f2aXm0gz4C0x15/U4S9W2DODvxvx1sy0Xvp9gUA3g75b8ddO6nzXI1pgSgz+3Rl0HfL+s4FpdRgz+XEGf2s7KdOgR/N2C' +
  'v3Y0x1mjtpr8MPj7YPqW7axWhxlb8Fcxf6M5K9emOvBXJ3/dvJ030LH04K8+/rplP2+iYy3fDYO/P8M+fZx3kp1b8FcNf3ej' +
  '71cg2IK/KugbzP3o+26SKTkV+czfvu3bn9q3n/Pk2zs5jhzWwN+wiodj3+fNfz08+/PMfp1HfzCBn/kbmvalJth8rxXzJ0bf' +
  'sW/fww3maRz6/j/jNl4TOfphnKZZLdpYsYNMx9LVx1+k6uVv4C/3HV/YveYYRA14+fqz3TApvQqcaiqUQPDHTd+XwVteo1yS' +
  '9v66flTx0zsqJPDx/PWG0de+yGN8ye2XMeQ8XLyXlws/nL+Oq+LyfTpc5u12o9JcOzJbafXAR/PXKg76Dmtm6REtbTdpnjZY' +
  'O4K/QjRtDGmGnrId//kyhBwMrgP4KyHtSC697yb/6cduXJLPopSUiDyVvy4x7ThWddUglpcvTrTc+wz+LtWc5Mc2c/U5i3ZI' +
  'NIOlhIGP5G9Mcb3bUkhX05A2CMT04K8617stRY0/61XCvuExg7+qXO+mC5y91ytbcyb8NP7IjQaHKfZs7UBu2T6WFvzlFLXg' +
  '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' +
  'tls=';

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbaPng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function sampleMask(mask, u, v) {
  const x = u * (MASK_SIZE - 1);
  const y = v * (MASK_SIZE - 1);
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, MASK_SIZE - 1);
  const y1 = Math.min(y0 + 1, MASK_SIZE - 1);
  const fx = x - x0;
  const fy = y - y0;
  const a00 = mask[y0 * MASK_SIZE + x0];
  const a10 = mask[y0 * MASK_SIZE + x1];
  const a01 = mask[y1 * MASK_SIZE + x0];
  const a11 = mask[y1 * MASK_SIZE + x1];
  const top = a00 + (a10 - a00) * fx;
  const bot = a01 + (a11 - a01) * fx;
  return (top + (bot - top) * fy) / 255;
}

function renderIcon(mask, size, scale, transparentBg) {
  const rgba = Buffer.alloc(size * size * 4);
  const boxSize = size * scale;
  const offset = (size - boxSize) / 2;
  const samples = size <= 192 ? 4 : 2;
  const invSamples = 1 / (samples * samples);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let alphaSum = 0;
      for (let sy = 0; sy < samples; sy += 1) {
        const py = y + (sy + 0.5) / samples;
        const v = (py - offset) / boxSize;
        if (v < 0 || v > 1) continue;
        for (let sx = 0; sx < samples; sx += 1) {
          const px = x + (sx + 0.5) / samples;
          const u = (px - offset) / boxSize;
          if (u < 0 || u > 1) continue;
          alphaSum += sampleMask(mask, u, v);
        }
      }
      const a = alphaSum * invSamples;
      const idx = (y * size + x) * 4;
      if (transparentBg) {
        rgba[idx] = FG_RGB[0];
        rgba[idx + 1] = FG_RGB[1];
        rgba[idx + 2] = FG_RGB[2];
        rgba[idx + 3] = Math.round(a * 255);
      } else {
        rgba[idx] = Math.round(BG_RGB[0] + (FG_RGB[0] - BG_RGB[0]) * a);
        rgba[idx + 1] = Math.round(BG_RGB[1] + (FG_RGB[1] - BG_RGB[1]) * a);
        rgba[idx + 2] = Math.round(BG_RGB[2] + (FG_RGB[2] - BG_RGB[2]) * a);
        rgba[idx + 3] = 255;
      }
    }
  }
  return encodeRgbaPng(size, size, rgba);
}

const mask = zlib.inflateSync(Buffer.from(MASK_ZLIB_BASE64, 'base64'));
const icon192 = renderIcon(mask, 192, 0.62, false);
const icon512 = renderIcon(mask, 512, 0.62, false);
const maskable512 = renderIcon(mask, 512, 0.56, false);

const outputs = [
  ['assets/icon.png', renderIcon(mask, 1024, 0.62, false)],
  ['assets/adaptive-icon.png', renderIcon(mask, 1024, 0.54, true)],
  ['assets/favicon.png', renderIcon(mask, 64, 0.72, false)],
  ['assets/icon-192.png', icon192],
  ['assets/icon-512.png', icon512],
  ['assets/maskable-icon-512.png', maskable512],
  ['public/icons/icon-192.png', icon192],
  ['public/icons/icon-512.png', icon512],
  ['public/icons/maskable-512.png', maskable512],
];

for (const [relPath, pngBuf] of outputs) {
  const target = path.join(APP_ROOT, relPath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, pngBuf);
}

console.log(`Generated ${outputs.length} LifeOS app icon assets.`);
