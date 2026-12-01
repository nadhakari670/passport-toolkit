import { PDFDocument } from 'pdf-lib';
import mammoth from 'mammoth/mammoth.browser.js';
import html2canvas from 'html2canvas';

export const PAGE_SIZES = {
  A4: [595.28, 841.89],
  Letter: [612, 792],
};

const PX_TO_PT = 0.75; // 96 dpi CSS px -> 72 dpi pt
const MARGIN = 48; // pt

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

async function addImage(out, file, opts) {
  const bmp = await loadBitmap(file);
  const k = Math.min(1, 3200 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k);
  const h = Math.round(bmp.height * k);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  const blob = await toBlob(c, 'image/jpeg', 0.9);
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

async function addPdf(out, file) {
  const src = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
  const pages = await out.copyPages(src, src.getPageIndices());
  pages.forEach((p) => out.addPage(p));
}

// Word -> HTML (mammoth) -> paginated page images. Text and images only; complex layout is simplified.
async function addDocx(out, file, opts, onStatus) {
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
        scale: 2,
        backgroundColor: '#ffffff',
        y: a,
        height: b - a,
        width: cw,
        windowWidth: cw,
        scrollX: 0,
        scrollY: 0,
        logging: false,
      });
      const blob = await toBlob(canvas, 'image/jpeg', 0.88);
      const img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
      const h = (b - a) * PX_TO_PT;
      out.addPage([pw, ph]).drawImage(img, { x: MARGIN, y: ph - MARGIN - h, width: cw * PX_TO_PT, height: h });
    }
  } finally {
    host.remove();
  }
}

export async function buildPdf(items, opts, onStatus) {
  const out = await PDFDocument.create();
  out.setProducer('Passport Toolkit');
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    onStatus?.(`Adding ${it.file.name} (${i + 1}/${items.length})…`);
    try {
      if (it.kind === 'pdf') await addPdf(out, it.file);
      else if (it.kind === 'image') await addImage(out, it.file, opts);
      else if (it.kind === 'docx') await addDocx(out, it.file, opts, onStatus);
    } catch (e) {
      console.error(e);
      throw new Error(`Could not add "${it.file.name}". ${it.kind === 'pdf' ? 'It may be password-protected or damaged.' : 'The file may be damaged or unsupported.'}`);
    }
  }
  onStatus?.('Saving PDF…');
  const bytes = await out.save();
  return new Blob([bytes], { type: 'application/pdf' });
}
