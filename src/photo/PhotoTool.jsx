import { useEffect, useRef, useState } from 'react';
import Guide from './Guide.jsx';
import Camera from './Camera.jsx';
import CropEditor from './CropEditor.jsx';
import { makePassportPhoto, makePrintSheet } from './process.js';
import { SPEC } from '../specs.js';

const STEPS = [
  ['guide', 'Guide'],
  ['capture', 'Photo'],
  ['adjust', 'Adjust'],
  ['result', 'Done'],
];

const kb = (n) => `${Math.round(n / 1024)} KB`;

export default function PhotoTool({ active }) {
  const [step, setStep] = useState('guide');
  const [src, setSrc] = useState(null);
  const [replaceBg, setReplaceBg] = useState(true);
  const [outPx, setOutPx] = useState(600);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [sheet, setSheet] = useState(null);
  const fileRef = useRef(null);

  useEffect(() => () => {
    if (result) URL.revokeObjectURL(result.url);
    if (sheet) URL.revokeObjectURL(sheet.url);
  }, [result, sheet]);

  async function onFile(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      let bmp;
      try {
        bmp = await createImageBitmap(f, { imageOrientation: 'from-image' });
      } catch {
        bmp = await createImageBitmap(f);
      }
      setSrc(bmp);
      setResult(null);
      setSheet(null);
      setError('');
      setStep('adjust');
    } catch {
      setError('That file could not be opened as an image. Try a JPG or PNG.');
    }
  }

  function onCapture(canvas) {
    setSrc(canvas);
    setResult(null);
    setSheet(null);
    setError('');
    setStep('adjust');
  }

  async function onConfirm(crop) {
    setBusy(true);
    setError('');
    try {
      const r = await makePassportPhoto(crop, { replaceBg, outPx, onProgress: setProgress });
      const s = await makePrintSheet(r.blob);
      setResult(r);
      setSheet(s);
      setStep('result');
    } catch (e) {
      console.error(e);
      setError(
        replaceBg
          ? 'Background removal failed. Check your internet connection (the model downloads once), or turn off "Replace background" and try again.'
          : 'Something went wrong creating the photo. Please try again.'
      );
    } finally {
      setBusy(false);
      setProgress('');
    }
  }

  const can = { guide: true, capture: true, adjust: !!src, result: !!result };

  return (
    <div>
      <div className="stepper">
        {STEPS.map(([id, label], i) => (
          <button key={id} className={`chip ${step === id ? 'on' : ''}`} disabled={!can[id]} onClick={() => setStep(id)}>
            {i + 1}. {label}
          </button>
        ))}
      </div>

      {error && <div className="error">{error}</div>}

      {step === 'guide' && <Guide onStart={() => setStep('capture')} />}

      {step === 'capture' && (
        <div className="card">
          <h2>Take your photo</h2>
          {active && <Camera onCapture={onCapture} />}
          <div className="or">or</div>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
          <button className="btn wide" onClick={() => fileRef.current.click()}>Upload a photo</button>
        </div>
      )}

      {step === 'adjust' && src && (
        <div className="card">
          <h2>Adjust the framing</h2>
          <CropEditor
            src={src}
            replaceBg={replaceBg}
            setReplaceBg={setReplaceBg}
            outPx={outPx}
            setOutPx={setOutPx}
            busy={busy}
            progress={progress}
            onConfirm={onConfirm}
          />
          <button className="btn link" onClick={() => setStep('capture')}>Retake / choose another photo</button>
        </div>
      )}

      {step === 'result' && result && (
        <div className="card">
          <h2>Your photo</h2>
          <img className="preview" src={result.url} alt="Passport photo result" />
          <p className="hint">
            {SPEC.label} · {result.px} × {result.px} px · {kb(result.size)}
            {result.underLimit ? ' (under 240 KB)' : ' (over 240 KB, choose a smaller size if your form needs it)'}
          </p>
          <a className="btn primary wide" href={result.url} download={`passport-photo-${result.px}px.jpg`}>
            Download photo (JPEG)
          </a>
          {sheet && (
            <a className="btn wide" href={sheet.url} download="passport-photos-4x6-print.jpg">
              Download 4 × 6 in print sheet (6 photos)
            </a>
          )}
          <p className="hint">
            For printing, use matte or glossy photo paper at 100% size (no "fit to page"). Check that the head height measures
            between 1 and 1⅜ in. Check your result against the guide before submitting.
          </p>
          <div className="row">
            <button className="btn" onClick={() => setStep('adjust')}>Adjust again</button>
            <button className="btn" onClick={() => setStep('capture')}>New photo</button>
          </div>
        </div>
      )}
    </div>
  );
}
