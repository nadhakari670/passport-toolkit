import { PDFDocument } from 'pdf-lib';
import mammoth from 'mammoth/mammoth.browser.js';
import html2canvas from 'html2canvas';

export const PAGE_SIZES = {
  A4: [595.28, 841.89],
  Letter: [612, 792],
};

const PX_TO_PT = 0.75; // 96 dpi CSS px -> 72 dpi pt
const MARGIN = 48; // pt

// Quality levels tried (in order) when shrinking to a target size.
// dpi: PDF page render resolution, q: JPEG quality, maxDim: max image side in px, docxScale: Word render scale
const LEVELS = [
  { dpi: 150, q: 0.72, maxDim: 2400, docxScale: 1.6 },
  { dpi: 120, q: 0.62, maxDim: 1800, docxScale: 1.3 },
  { dpi: 96, q: 0.52, maxDim: 1400, docxScale: 1.0 },
  { dpi: 72, q: 0.45, maxDim: 1000, docxScale: 0.8 },
  { dpi: 60, q: 0.35, maxDim: 800, docxScale: 0.65 },
];
const DEFAULT_RASTER = { dpi: 150, q: 0.8 };

export function kindOf(file) {
  const n = file.name.toLowerCase();
  if (n.endsWith('.pdf') || file.type === 'application/pdf') return 'pdf';
  if (n.endsWith('.docx')) return 'docx';
  if (n.endsWith('.doc')) return 'doc';
  if (file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|avif)$/.test(n)) return 'image';
  return 'unknown';
}

const toBlob = (canvas, type, q) => new Promise((res) => canvas.toBlob(res, type, q));

async function loadBitmap(file) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return await createImageBitmap(file);
  }
}

// ---------- PDF inspection (detects password-protected files) ----------
export async function probePdf(file, password) {
  const { default: pdfjs } = await import('./pdfjs.js');
  let task;
  try {
    task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), password });
    const doc = await task.promise;
    const pages = doc.numPages;
    return { status: 'ok', pages };
  } catch (e) {
    if (e?.name === 'PasswordException') return { status: e.code === 2 ? 'wrong' : 'locked' };
    return { status: 'error' };
  } finally {
    try { await task?.destroy(); } catch { /* ignore */ }
  }
}

// ---------- Images ----------
async function addImage(out, file, opts, level) {
  const bmp = await loadBitmap(file);
  const maxDim = level ? level.maxDim : 3200;
  const k = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k);
  const h = Math.round(bmp.height * k);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  const blob = await toBlob(c, 'image/jpeg', level ? level.q : 0.9);
  const img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));

  if (opts.imageFit === 'original') {
    const pw = w * PX_TO_PT;
    const ph = h * PX_TO_PT;
    out.addPage([pw, ph]).drawImage(img, { x: 0, y: 0, width: pw, height: ph });
    return;
  }
  const [a, b] = PAGE_SIZES[opts.pageSize];
  const [W, H] = w > h ? [b, a] : [a, b];
  const m = 24;
  const s = Math.min((W - 2 * m) / w, (H - 2 * m) / h);
  const dw = w * s;
  const dh = h * s;
  out.addPage([W, H]).drawImage(img, { x: (W - dw) / 2, y: (H - dh) / 2, width: dw, height: dh });
}

// ---------- PDFs ----------
// Normal merge: keeps text selectable. Throws for encrypted/unusual files.
async function addPdfNative(out, file) {
  const src = await PDFDocument.load(await file.arrayBuffer());
  const pages = await out.copyPages(src, src.getPageIndices());
  pages.forEach((p) => out.addPage(p));
}

// Render each page to an image with pdf.js and add it. Works for password-protected and unusual files.
async function addPdfRaster(out, item, level, onStatus) {
  const { default: pdfjs } = await import('./pdfjs.js');
  const { dpi, q } = level || DEFAULT_RASTER;
  const task = pdfjs.getDocument({
    data: new Uint8Array(await item.file.arrayBuffer()),
    password: item.password || undefined,
  });
  const doc = await task.promise;
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      onStatus?.(`${item.file.name}: page ${p} of ${doc.numPages}`);
      const page = await doc.getPage(p);
      const base = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: dpi / 72 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(vp.width);
      canvas.height = Math.ceil(vp.height);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
      const blob = await toBlob(canvas, 'image/jpeg', q);
      const img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
      out.addPage([base.width, base.height]).drawImage(img, { x: 0, y: 0, width: base.width, height: base.height });
      page.cleanup();
      canvas.width = canvas.height = 0;
    }
  } finally {
    try { await task.destroy(); } catch { /* ignore */ }
  }
}

// ---------- Word ----------
// Word -> HTML (mammoth) -> paginated page images. Text and images only; complex layout is simplified.
async function addDocx(out, file, opts, level, onStatus) {
  const buf = await file.arrayBuffer();
  const res = await mammoth.convertToHtml(
    { arrayBuffer: buf },
    {
      convertImage: mammoth.images.imgElement(async (el) => ({
        src: `data:${el.contentType};base64,${await el.read('base64')}`,
      })),
    }
  );
  const [pw, ph] = PAGE_SIZES[opts.pageSize];
  const cw = Math.floor((pw - 2 * MARGIN) / PX_TO_PT);
  const ch = Math.floor((ph - 2 * MARGIN) / PX_TO_PT);

  const host = document.createElement('div');
  host.className = 'docx-render';
  host.style.cssText = `position:fixed;left:0;top:0;width:${cw}px;z-index:-1;background:#fff;`;
  host.innerHTML = res.value || '<p></p>';
  document.body.appendChild(host);
  try {
    const imgs = [...host.querySelectorAll('img')];
    imgs.forEach((i) => {
      i.style.maxWidth = '100%';
      i.style.height = 'auto';
      i.style.maxHeight = `${ch - 8}px`;
      i.style.objectFit = 'contain';
    });
    await Promise.all(imgs.map((i) => (i.decode ? i.decode().catch(() => {}) : null)));
    if (document.fonts?.ready) await document.fonts.ready;

    const top = host.getBoundingClientRect().top;
    const total = Math.ceil(host.scrollHeight);
    // Candidate page-break positions: bottoms of block elements
    const bottoms = [...host.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,tr,img,pre,blockquote')]
      .filter((e) => e.tagName === 'TR' || !e.closest('td,th'))
      .map((e) => e.getBoundingClientRect().bottom - top)
      .filter((b) => b > 0)
      .sort((x, y) => x - y);

    const ranges = [];
    let y0 = 0;
    while (y0 < total - 1) {
      let y1 = Math.min(y0 + ch, total);
      if (y1 < total) {
        let best = -1;
        for (const b of bottoms) if (b <= y1 + 0.5 && b > y0 + ch * 0.5) best = b;
        if (best > y0) y1 = best;
      }
      if (y1 <= y0) y1 = Math.min(y0 + ch, total);
      ranges.push([Math.floor(y0), Math.ceil(y1)]);
      y0 = y1;
    }
    if (!ranges.length) ranges.push([0, 20]);

    for (let i = 0; i < ranges.length; i++) {
      onStatus?.(`${file.name}: page ${i + 1} of ${ranges.length}`);
      const [a, b] = ranges[i];
      const canvas = await html2canvas(host, {
        scale: level ? level.docxScale : 2,
        backgroundColor: '#ffffff',
        y: a,
        height: b - a,
        width: cw,
        windowWidth: cw,
        scrollX: 0,
        scrollY: 0,
        logging: false,
      });
      const blob = await toBlob(canvas, 'image/jpeg', level ? level.q : 0.88);
      const img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
      const h = (b - a) * PX_TO_PT;
      out.addPage([pw, ph]).drawImage(img, { x: MARGIN, y: ph - MARGIN - h, width: cw * PX_TO_PT, height: h });
    }
  } finally {
    host.remove();
  }
}

// ---------- Build ----------
// level: null for a normal build, or one of LEVELS when shrinking (everything becomes page images).
async function buildOnce(items, opts, level, ctx, onStatus) {
  const out = await PDFDocument.create();
  out.setProducer('Passport Toolkit');
  const forceRaster = !!level || opts.forceRaster;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    onStatus?.(`Adding ${it.file.name} (${i + 1}/${items.length})…`);
    try {
      if (it.kind === 'pdf') {
        const mustRaster = forceRaster || it.locked;
        if (mustRaster) {
          ctx.raster = true;
          await addPdfRaster(out, it, level, onStatus);
        } else {
          try {
            await addPdfNative(out, it.file);
          } catch (e) {
            // Unusual or encrypted file: fall back to rendering its pages as images
            console.warn('Native merge failed, rendering pages instead', e);
            ctx.raster = true;
            ctx.fellBack = true;
            await addPdfRaster(out, it, level, onStatus);
          }
        }
      } else if (it.kind === 'image') {
        if (level) ctx.raster = true;
        await addImage(out, it.file, opts, level);
      } else if (it.kind === 'docx') {
        ctx.raster = true;
        await addDocx(out, it.file, opts, level, onStatus);
      }
    } catch (e) {
      console.error(e);
      if (e?.name === 'PasswordException') throw new Error(`"${it.file.name}" needs a password. Tap Unlock on that file first.`);
      throw new Error(`Could not add "${it.file.name}". The file may be damaged or unsupported.`);
    }
  }
  onStatus?.('Saving PDF…');
  const bytes = await out.save();
  return new Blob([bytes], { type: 'application/pdf' });
}

/**
 * opts: { pageSize, imageFit, forceRaster, targetBytes (0 = no limit) }
 * returns { blob, reached (true/false when a target was set), raster (text no longer selectable), fellBack }
 */
export async function buildPdf(items, opts, onStatus) {
  const ctx = { raster: false, fellBack: false };
  const first = await buildOnce(items, opts, null, ctx, onStatus);
  if (!opts.targetBytes || first.size <= opts.targetBytes) {
    return { blob: first, reached: opts.targetBytes ? true : undefined, raster: ctx.raster, fellBack: ctx.fellBack };
  }
  let best = first;
  for (let i = 0; i < LEVELS.length; i++) {
    onStatus?.(`Shrinking… attempt ${i + 1} of ${LEVELS.length}`);
    const blob = await buildOnce(items, opts, LEVELS[i], ctx, (s) => onStatus?.(`Shrinking (${i + 1}/${LEVELS.length}): ${s}`));
    if (blob.size < best.size) best = blob;
    if (blob.size <= opts.targetBytes) return { blob, reached: true, raster: true, fellBack: ctx.fellBack };
  }
  return { blob: best, reached: false, raster: best !== first, fellBack: ctx.fellBack };
}
