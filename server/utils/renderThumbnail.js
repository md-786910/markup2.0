// Draws the thumbnail of a document file's first page/frame. Runs as its own
// process (started by documentThumbnail.js): the image library is native code,
// and a damaged or cut-off picture makes it crash the process it runs in.
// Input: the file on stdin, its mimetype as argument. Output: WebP on stdout.
const WIDTH = 600; // cards are ~300 CSS px wide: sharp on 2x screens
const QUALITY = 80;

async function toWebp(source) {
  const { createCanvas, loadImage } = require('@napi-rs/canvas');
  const img = await loadImage(source);
  if (!img.width || !img.height) return null;
  const scale = Math.min(1, WIDTH / img.width);
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; // transparent PNGs/PDF pages on white, as shown
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.encode('webp', QUALITY);
}

async function render(buffer, mimetype) {
  if (mimetype !== 'application/pdf') return toWebp(buffer);
  const { PDFParse } = require('pdf-parse');
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const shot = await parser.getScreenshot({ partial: [1], desiredWidth: WIDTH, imageBuffer: true, imageDataUrl: false });
    const page = shot?.pages?.[0];
    return page?.data?.length ? toWebp(Buffer.from(page.data)) : null;
  } finally {
    await parser.destroy().catch(() => {});
  }
}

(async () => {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  // Libraries print notes with console.log: only the picture may go to stdout
  console.log = console.error;
  const image = await render(Buffer.concat(chunks), process.argv[2]);
  if (!image) process.exit(2);
  process.stdout.write(image, () => process.exit(0));
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
