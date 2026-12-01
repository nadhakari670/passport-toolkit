import { useEffect, useRef, useState } from 'react';
import { buildPdf, kindOf, probePdf } from './buildPdf.js';

const ICON = { pdf: 'PDF', image: 'IMG', docx: 'DOC' };
const mb = (n) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(2)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
let nextId = 1;

export default function PdfTool() {
  const [items, setItems] = useState([]);
  const [pageSize, setPageSize] = useState('A4');
  const [imageFit, setImageFit] = useState('fit');
  const [name, setName] = useState('document');
  const [shrink, setShrink] = useState(false);
  const [target, setTarget] = useState(1);
  const [unit, setUnit] = useState('MB');
  const [compat, setCompat] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [out, setOut] = useState(null);
  const inputRef = useRef(null);
  const [drag, setDrag] = useState(false);

  useEffect(() => () => out && URL.revokeObjectURL(out.url), [out]);

  const patch = (id, p) => setItems((prev) => prev.map((x) => (x.id === id ? { ...x, ...p } : x)));

  async function addFiles(list) {
    const added = [];
    const rejected = [];
    for (const f of list) {
      const kind = kindOf(f);
      if (kind === 'doc') rejected.push(`${f.name} (old .doc format: open it in Word and save as .docx)`);
      else if (kind === 'unknown') rejected.push(`${f.name} (unsupported type)`);
      else added.push({ id: nextId++, file: f, kind, locked: false, unlocked: false, password: '', pwInput: '', pwError: '' });
    }
    if (added.length) {
      setItems((prev) => [...prev, ...added]);
      setOut(null);
    }
    setError(rejected.length ? `Skipped: ${rejected.join(', ')}` : '');
    // Check PDFs for password protection
    for (const it of added.filter((x) => x.kind === 'pdf')) {
      const r = await probePdf(it.file);
      if (r.status === 'locked') patch(it.id, { locked: true });
      else if (r.status === 'ok') patch(it.id, { pages: r.pages });
    }
  }

  async function unlock(it) {
    const r = await probePdf(it.file, it.pwInput);
    if (r.status === 'ok') patch(it.id, { unlocked: true, password: it.pwInput, pwError: '', pages: r.pages });
    else patch(it.id, { pwError: r.status === 'wrong' || r.status === 'locked' ? 'Wrong password' : 'Could not open this file' });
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
    const stuck = items.find((i) => i.locked && !i.unlocked);
    if (stuck) {
      setError(`"${stuck.file.name}" is password-protected. Enter its password and tap Unlock.`);
      return;
    }
    const targetBytes = shrink && target > 0 ? Math.round(target * (unit === 'MB' ? 1048576 : 1024)) : 0;
    setBusy(true);
    setError('');
    setOut(null);
    try {
      const res = await buildPdf(items, { pageSize, imageFit, targetBytes, forceRaster: compat }, setStatus);
      setOut({ url: URL.createObjectURL(res.blob), size: res.blob.size, targetBytes, ...res });
    } catch (e) {
      setError(e.message || 'Something went wrong creating the PDF.');
    } finally {
      setBusy(false);
      setStatus('');
    }
  }

  const hasDocx = items.some((i) => i.kind === 'docx');
  const hasImg = items.some((i) => i.kind === 'image');
  const hasLocked = items.some((i) => i.locked);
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
            <li key={it.id} className={it.locked && !it.unlocked ? 'locked' : ''}>
              <div className="frow">
                <span className={`tag ${it.kind}`}>{ICON[it.kind]}</span>
                <span className="fname">
                  {it.file.name}
                  <small>
                    {mb(it.file.size)}
                    {it.pages ? ` · ${it.pages} page${it.pages > 1 ? 's' : ''}` : ''}
                    {it.locked && (it.unlocked ? ' · unlocked ✓' : ' · password-protected')}
                  </small>
                </span>
                <button className="icon" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                <button className="icon" aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}>↓</button>
                <button className="icon" aria-label="Remove" onClick={() => { setItems((p) => p.filter((x) => x.id !== it.id)); setOut(null); }}>✕</button>
              </div>
              {it.locked && !it.unlocked && (
                <div className="unlock">
                  <input
                    type="password"
                    placeholder="PDF password"
                    value={it.pwInput}
                    onChange={(e) => patch(it.id, { pwInput: e.target.value, pwError: '' })}
                    onKeyDown={(e) => e.key === 'Enter' && unlock(it)}
                  />
                  <button className="btn small primary" onClick={() => unlock(it)}>Unlock</button>
                  {it.pwError && <span className="pwerr">{it.pwError}</span>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {hasLocked && (
        <p className="hint">
          Password-protected PDFs are unlocked here on your device (the password is never sent anywhere) and the output copy is not password-protected.
          Their pages are converted to images, so text in the new PDF won't be selectable.
        </p>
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

          <label className="check">
            <input type="checkbox" checked={shrink} onChange={(e) => setShrink(e.target.checked)} />
            Shrink to a target size
          </label>
          {shrink && (
            <>
              <div className="slider">
                <span>Max size</span>
                <input type="number" min="1" step="any" value={target} onChange={(e) => setTarget(+e.target.value)} />
                <select value={unit} onChange={(e) => setUnit(e.target.value)}>
                  <option>KB</option>
                  <option>MB</option>
                </select>
              </div>
              <p className="hint">
                If the merged file is already under this size, it is left as is. Otherwise pages are converted to images at lower quality
                until it fits (text won't be selectable, and very small targets will look blurry).
              </p>
            </>
          )}

          <label className="check">
            <input type="checkbox" checked={compat} onChange={(e) => setCompat(e.target.checked)} />
            Compatibility mode (convert every page to an image)
          </label>
          <p className="hint">Turn this on if a merged file comes out blank or broken. It also works on unusual PDFs such as some bank statements.</p>

          <label className="slider">
            <span>File name</span>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <button className="btn primary wide" disabled={busy} onClick={create}>
            {busy ? 'Working…' : items.length === 1 && items[0].kind === 'pdf' && !shrink ? 'Save PDF' : 'Create PDF'}
          </button>
          {busy && status && <p className="hint">{status}</p>}
        </>
      )}

      {out && (
        <div className="done">
          <p>Your PDF is ready ({mb(out.size)}).</p>
          {out.reached === false && (
            <div className="warn">
              This is the smallest I could make it ({mb(out.size)}), which is still above your {mb(out.targetBytes)} limit. Try removing
              some pages or files, or raise the limit.
            </div>
          )}
          {out.fellBack && !compat && (
            <p className="hint">One of your PDFs couldn't be merged directly, so its pages were converted to images.</p>
          )}
          {out.raster && <p className="hint">Text in this PDF is not selectable because pages were converted to images.</p>}
          <a className="btn primary wide" href={out.url} download={`${safeName}.pdf`}>Download {safeName}.pdf</a>
        </div>
      )}
    </div>
  );
}
