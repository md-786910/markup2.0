const fs = require('fs');
const { URLS } = require('../../config/env');
const { parseStoredPath, remoteUrl } = require('../fileStorage');

// Blog images: JPEG, PNG and WebP only, checked by their first bytes (the
// browser-sent mimetype can be anything), with the size read from the header.
const TYPES = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function sniffType(buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 8 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

function dimensions(buf, type) {
  try {
    if (type === 'image/png') return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    if (type === 'image/webp') {
      const chunk = buf.toString('ascii', 12, 16);
      if (chunk === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
      if (chunk === 'VP8L') {
        const b = buf.readUInt32LE(21);
        return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
      }
      if (chunk === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    }
    if (type === 'image/jpeg') {
      let i = 2;
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xff) { i += 1; continue; }
        const marker = buf[i + 1];
        // SOF0..SOF15 except DHT (c4), JPG (c8) and DAC (cc)
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
        }
        i += 2 + buf.readUInt16BE(i + 2);
      }
    }
  } catch { /* unreadable header: no size */ }
  return { width: null, height: null };
}

/** Size of a JPEG, PNG, WebP or GIF from its header, or null. */
function imageSize(buf) {
  if (buf.length > 10 && buf.toString('ascii', 0, 3) === 'GIF') return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
  const type = sniffType(buf);
  const size = type && dimensions(buf, type);
  return size && size.width && size.height ? size : null;
}

/** Reads an uploaded file: { type, width, height }, type null when it isn't an allowed image. */
async function inspectImage(filePath) {
  const buf = await fs.promises.readFile(filePath);
  const type = sniffType(buf);
  return type ? { type, ...dimensions(buf, type) } : { type: null, width: null, height: null };
}

/**
 * Public URL of a stored blog image. With Cloudinary on, a resized and
 * re-encoded variant (`width`) straight from Cloudinary; locally the original
 * through the API's /uploads route. External https URLs pass through.
 */
function imageUrl(storedPath, width) {
  if (!storedPath) return null;
  if (/^https:\/\//i.test(storedPath)) return storedPath;
  const parsed = parseStoredPath(storedPath);
  if (!parsed) return null;
  const remote = remoteUrl(parsed);
  if (remote) {
    const t = width ? `c_limit,w_${Number(width)},f_auto,q_auto` : 'f_auto,q_auto';
    return remote.replace('/image/upload/', `/image/upload/${t}/`);
  }
  return `${URLS.api}/${parsed.key ? `uploads/${parsed.key}` : storedPath}`;
}

/** Stored path ("uploads/<uuid>.<ext>") from a stored path or one of our image URLs. */
function toStoredPath(value) {
  if (!value || typeof value !== 'string') return null;
  const v = value.trim();
  const m = /(?:^|\/)(uploads\/[A-Za-z0-9][\w-]*\.(?:jpg|jpeg|png|webp|gif))(?:[?#].*)?$/i.exec(v);
  if (!m) return null;
  return parseStoredPath(m[1]) ? m[1] : null;
}

module.exports = { imageSize, TYPES, inspectImage, imageUrl, toStoredPath };
