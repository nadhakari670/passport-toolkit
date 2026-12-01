import { useEffect, useRef, useState } from 'react';
import { buildPdf, kindOf } from './buildPdf.js';

const ICON = { pdf: 'PDF', image: 'IMG', docx: 'DOC' };
const mb = (n) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
let nextId = 1;

export default function PdfTool() {
  const [items, setItems] = useState([]);
  const [pageSize, setPageSize] = useState('A4');
  const [imageFit, setImageFit] = useState('fit');
  const [name, setName] = useState('document');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [out, setOut] = useState(null);
  const inputRef = useRef(null);
  const [drag, setDrag] = useState(false);

  useEffect(() => () => out && URL.revokeObjectURL(out.url), [out]);

  function addFiles(list) {
    const added = [];
    const rejected = [];
    for (const f of list) {
      const kind = kindOf(f);
      if (kind === 'doc') rejected.push(`${f.name} (old .doc format: open it in Word and save as .docx)`);
      else if (kind === 'unknown') rejected.push(`${f.name} (unsupported type)`);
      else added.push({ id: nextId++, file: f, kind });
    }
    if (added.length) {
      setItems((prev) => [...prev, ...added]);
      setOut(null);
    }
    setError(rejected.length ? `Skipped: ${rejected.join(', ')}` : '');
  }

  function move(i, d) {
    setItems((prev) => {
      const a = [...prev];
      const j = i + d;
      if (j < 0 || j >= a.length) return a;
      [a[i], a[j]] = [a[j], a[i]];
      return a;
    });
    setOut(null);
  }

  async function create() {
    setBusy(true);
    setError('');
    setOut(null);
    try {
      const blob = await buildPdf(items, { pageSize, imageFit }, setStatus);
      setOut({ url: URL.createObjectURL(blob), size: blob.size });
    } catch (e) {
      setError(e.message || 'Something went wrong creating the PDF.');
    } finally {
      setBusy(false);
      setStatus('');
    }
  }

  const hasDocx = items.some((i) => i.kind === 'docx');
  const hasImg = items.some((i) => i.kind === 'image');
  const safeName = (name.trim() || 'document').replace(/[^\w\- ]+/g, '').slice(0, 60) || 'document';

  return (
    <div className="card">
      <h2>PDF tools</h2>
      <p className="hint">Add PDFs to merge, and/or JPG/PNG images and Word (.docx) files to convert. They are combined in the order shown.</p>

      <div
        className={`drop ${drag ? 'over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles([...e.dataTransfer.files]); }}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          accept=".pdf,.docx,.jpg,.jpeg,.png,.webp,.gif,.bmp,application/pdf,image/*"
          onChange={(e) => { addFiles([...e.target.files]); e.target.value = ''; }}
        />
        <button className="btn primary" onClick={() => inputRef.current.click()}>Add files</button>
        <span className="hint">PDF, JPG, PNG, WEBP, DOCX</span>
      </div>

      {error && <div className="error">{error}</div>}

      {items.length > 0 && (
        <ul className="files">
          {items.map((it, i) => (
            <li key={it.id}>
              <span className={`tag ${it.kind}`}>{ICON[it.kind]}</span>
              <span className="fname">
                {it.file.name}
                <small>{mb(it.file.size)}</small>
              </span>
              <button className="icon" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
              <button className="icon" aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}>↓</button>
              <button className="icon" aria-label="Remove" onClick={() => { setItems((p) => p.filter((x) => x.id !== it.id)); setOut(null); }}>✕</button>
            </li>
          ))}
        </ul>
      )}

      {items.length > 0 && (
        <>
          {(hasImg || hasDocx) && (
            <div className="opts">
              <label>
                Page size
                <select value={pageSize} onChange={(e) => setPageSize(e.target.value)}>
                  <option>A4</option>
                  <option>Letter</option>
                </select>
              </label>
              {hasImg && (
                <label>
                  Images
                  <select value={imageFit} onChange={(e) => setImageFit(e.target.value)}>
                    <option value="fit">Fit on page</option>
                    <option value="original">Page = image size</option>
                  </select>
                </label>
              )}
            </div>
          )}
          {hasDocx && (
            <p className="hint">
              Word files are converted in your browser: text, headings, lists, tables and images are kept, but fancy layout may be simplified,
              and the text in the PDF won't be selectable.
            </p>
          )}
          <label className="slider">
            <span>File name</span>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <button className="btn primary wide" disabled={busy} onClick={create}>
            {busy ? 'Working…' : items.length === 1 && items[0].kind === 'pdf' ? 'Save PDF' : 'Create PDF'}
          </button>
          {busy && status && <p className="hint">{status}</p>}
        </>
      )}

      {out && (
        <div className="done">
          <p>Your PDF is ready ({mb(out.size)}).</p>
          <a className="btn primary wide" href={out.url} download={`${safeName}.pdf`}>Download {safeName}.pdf</a>
        </div>
      )}
    </div>
  );
}
