/**
 * Small, dependency free tools for the question pictures teachers upload:
 * read a data URL, tell JPG, PNG and WebP apart by their bytes (never by the
 * name or the stated type), read the size, and strip metadata (EXIF with
 * location data, XMP, IPTC, comments, text chunks). The browser already
 * resizes and re-encodes the photo; the server strips again so nothing slips
 * through.
 */
import { httpError } from './http.js';

export const PICTURE_TYPES = Object.freeze(['image/jpeg', 'image/png', 'image/webp']);
/** Largest stored picture (after the browser made it at most 1600 px and about 150 to 300 KB). */
export const MAX_PICTURE_BYTES = 1.5 * 1024 * 1024;
export const MAX_THUMB_BYTES = 200 * 1024;
export const MAX_SIDE = 1600;

/** The bytes of a base64 data URL, or a 400. */
export function bytesOfDataUrl(value, what = 'picture') {
  const match = /^data:([a-z/+.-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(value ?? ''));
  if (!match) throw httpError(400, `Upload the ${what} as a JPG, PNG or WebP image.`);
  return Buffer.from(match[2].replace(/\s/g, ''), 'base64');
}

/** The real type of the bytes ('' when it is not a JPG, PNG or WebP). */
export function sniffType(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.toString('latin1', 1, 4) === 'PNG' && buf[0] === 0x89) return 'image/png';
  if (buf.length > 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return '';
}

/** Width and height of a JPG, PNG or WebP ({ width: 0, height: 0 } when unknown). */
export function imageSize(buf, type = sniffType(buf)) {
  try {
    if (type === 'image/png') return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    if (type === 'image/jpeg') {
      let i = 2;
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xff) { i += 1; continue; }
        const marker = buf[i + 1];
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
        }
        i += 2 + buf.readUInt16BE(i + 2);
      }
    }
    if (type === 'image/webp') {
      const chunk = buf.toString('latin1', 12, 16);
      if (chunk === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
      if (chunk === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
      if (chunk === 'VP8L') {
        const bits = buf.readUInt32LE(21);
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
      }
    }
  } catch {
    // A broken header: the size stays unknown.
  }
  return { width: 0, height: 0 };
}

/** JPG without APP1 to APP15 (EXIF, XMP, IPTC...) and comments; APP0 (JFIF) stays. */
function stripJpeg(buf) {
  const parts = [buf.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) return buf; // Not a clean marker stream: keep the file as it is.
    const marker = buf[i + 1];
    if (marker === 0xda) { parts.push(buf.subarray(i)); return Buffer.concat(parts); } // Start of the image data.
    const length = buf.readUInt16BE(i + 2);
    const drop = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!drop) parts.push(buf.subarray(i, i + 2 + length));
    i += 2 + length;
  }
  return Buffer.concat(parts);
}

/** PNG without text, time and EXIF chunks. */
function stripPng(buf) {
  const drop = new Set(['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME']);
  const parts = [buf.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= buf.length) {
    const length = buf.readUInt32BE(i);
    const name = buf.toString('latin1', i + 4, i + 8);
    const end = i + 12 + length;
    if (!drop.has(name)) parts.push(buf.subarray(i, end));
    i = end;
    if (name === 'IEND') break;
  }
  return Buffer.concat(parts);
}

/** WebP without EXIF and XMP chunks (the VP8X flags and the RIFF size are fixed). */
function stripWebp(buf) {
  const parts = [];
  let i = 12;
  while (i + 8 <= buf.length) {
    const name = buf.toString('latin1', i, i + 4);
    const size = buf.readUInt32LE(i + 4);
    const end = i + 8 + size + (size % 2);
    if (name !== 'EXIF' && name !== 'XMP ') {
      const chunk = Buffer.from(buf.subarray(i, Math.min(end, buf.length)));
      if (name === 'VP8X') chunk[8] &= ~(0x08 | 0x04); // No EXIF, no XMP.
      parts.push(chunk);
    }
    i = end;
  }
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(12);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(body.length + 4, 4);
  head.write('WEBP', 8, 'latin1');
  return Buffer.concat([head, body]);
}

export function stripMetadata(buf, type = sniffType(buf)) {
  if (type === 'image/jpeg') return stripJpeg(buf);
  if (type === 'image/png') return stripPng(buf);
  if (type === 'image/webp') return stripWebp(buf);
  return buf;
}

/** Whether metadata markers are still in the bytes (used by the tests and the upload check). */
export function hasMetadata(buf, type = sniffType(buf)) {
  if (type === 'image/jpeg') {
    let i = 2;
    while (i + 4 <= buf.length && buf[i] === 0xff && buf[i + 1] !== 0xda) {
      if ((buf[i + 1] >= 0xe1 && buf[i + 1] <= 0xef) || buf[i + 1] === 0xfe) return true;
      i += 2 + buf.readUInt16BE(i + 2);
    }
    return false;
  }
  if (type === 'image/png') return stripPng(buf).length !== buf.length;
  if (type === 'image/webp') {
    for (let i = 12; i + 8 <= buf.length;) {
      const name = buf.toString('latin1', i, i + 4);
      if (name === 'EXIF' || name === 'XMP ') return true;
      const size = buf.readUInt32LE(i + 4);
      i += 8 + size + (size % 2);
    }
  }
  return false;
}

/**
 * A picture ready to store: the real type, the size, and the bytes without
 * metadata. Throws a friendly 400 for anything else.
 */
export function preparePicture(dataUrl, { maxBytes = MAX_PICTURE_BYTES, maxSide = MAX_SIDE, what = 'picture' } = {}) {
  const raw = bytesOfDataUrl(dataUrl, what);
  const type = sniffType(raw);
  if (!PICTURE_TYPES.includes(type)) throw httpError(400, `Upload the ${what} as a JPG, PNG or WebP image.`);
  const bytes = stripMetadata(raw, type);
  if (bytes.length > maxBytes) throw httpError(413, `That ${what} is too big. Try a smaller photo (the editor makes it smaller for you).`);
  const { width, height } = imageSize(bytes, type);
  if (!width || !height) throw httpError(400, `That ${what} could not be read. Try another JPG, PNG or WebP image.`);
  if (Math.max(width, height) > maxSide) throw httpError(400, `That ${what} is larger than ${maxSide} px. Upload it again from the editor, which makes it smaller.`);
  return { type, bytes, width, height };
}
