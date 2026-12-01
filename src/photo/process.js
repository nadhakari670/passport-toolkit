import { SPEC } from '../specs.js';

const toBlob = (canvas, type, q) => new Promise((res) => canvas.toBlob(res, type, q));

function resized(canvas, px) {
  if (canvas.width === px) return canvas;
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, px, px);
  return c;
}

// Encode as JPEG, lowering quality until it is under the size limit (if possible).
async function encodeJpeg(canvas, maxBytes) {
  let blob;
  for (let q = 0.95; q >= 0.5; q -= 0.05) {
    blob = await toBlob(canvas, 'image/jpeg', q);
    if (blob.size <= maxBytes) break;
  }
  return blob;
}

/**
 * @param crop square canvas (any size >= outPx recommended)
 * @param opts { replaceBg, outPx, onProgress }
 */
export async function makePassportPhoto(crop, { replaceBg, outPx, onProgress }) {
  let work = crop;
  if (replaceBg) {
    onProgress?.('Loading background remover (first time downloads about 40 MB)…');
    const { removeBackground } = await import('@imgly/background-removal');
    const input = await toBlob(crop, 'image/png');
    // Optional: self-host the model files by setting VITE_BG_PUBLIC_PATH (defaults to the library's CDN).
    const publicPath = import.meta.env.VITE_BG_PUBLIC_PATH;
    const cut = await removeBackground(input, {
      ...(publicPath ? { publicPath: new URL(publicPath, location.origin).href } : {}),
      output: { format: 'image/png' },
      progress: (key, current, total) => {
        if (total) onProgress?.(`${key.includes('fetch') ? 'Downloading model' : 'Processing'}… ${Math.round((current / total) * 100)}%`);
      },
    });
    const bmp = await createImageBitmap(cut);
    work = document.createElement('canvas');
    work.width = bmp.width;
    work.height = bmp.height;
    const ctx = work.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, work.width, work.height);
    ctx.drawImage(bmp, 0, 0);
  }
  onProgress?.('Saving…');
  const final = resized(work, outPx);
  const blob = await encodeJpeg(final, SPEC.maxBytes);
  return { blob, url: URL.createObjectURL(blob), px: outPx, size: blob.size, underLimit: blob.size <= SPEC.maxBytes };
}

// 4x6 in sheet at 300 dpi (1800x1200), 3 x 2 photos of 2x2 in, with light cut lines.
export async function makePrintSheet(photoBlob) {
  const bmp = await createImageBitmap(photoBlob);
  const c = document.createElement('canvas');
  c.width = 1800;
  c.height = 1200;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = 'high';
  for (let r = 0; r < 2; r++) for (let col = 0; col < 3; col++) ctx.drawImage(bmp, col * 600, r * 600, 600, 600);
  ctx.strokeStyle = '#bbb';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const x of [600, 1200]) { ctx.moveTo(x, 0); ctx.lineTo(x, 1200); }
  ctx.moveTo(0, 600); ctx.lineTo(1800, 600);
  ctx.stroke();
  const blob = await toBlob(c, 'image/jpeg', 0.95);
  return { blob, url: URL.createObjectURL(blob) };
}
