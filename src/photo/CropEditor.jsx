import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import FrameGuide from './FrameGuide.jsx';
import { SPEC } from '../specs.js';

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;

export default function CropEditor({ src, replaceBg, setReplaceBg, outPx, setOutPx, busy, progress, onConfirm }) {
  const boxRef = useRef(null);
  const canvasRef = useRef(null);
  const [S, setS] = useState(340);
  const [zoom, setZoom] = useState(1);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const ptrs = useRef(new Map());
  const lastDist = useRef(0);

  const iw = src.width;
  const ih = src.height;
  const base = S / Math.min(iw, ih);

  useLayoutEffect(() => {
    const el = boxRef.current;
    const update = () => setS(Math.max(200, Math.round(el.clientWidth)));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const draw = useCallback(
    (ctx, size) => {
      const k = size / S;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, size, size);
      const sc = base * zoom * k;
      const w = iw * sc;
      const h = ih * sc;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(src, size / 2 + off.x * k - w / 2, size / 2 + off.y * k - h / 2, w, h);
    },
    [S, base, zoom, off, iw, ih, src]
  );

  useEffect(() => {
    const c = canvasRef.current;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const px = Math.round(S * dpr);
    if (c.width !== px) {
      c.width = px;
      c.height = px;
    }
    draw(c.getContext('2d'), px);
  }, [draw, S]);

  const clampOff = (o) => ({ x: Math.max(-S, Math.min(S, o.x)), y: Math.max(-S, Math.min(S, o.y)) });
  const dist = () => {
    const [a, b] = [...ptrs.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  function down(e) {
    e.currentTarget.setPointerCapture(e.pointerId);
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.current.size === 2) lastDist.current = dist();
  }
  function move(e) {
    const p = ptrs.current.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.current.size === 1) setOff((o) => clampOff({ x: o.x + dx, y: o.y + dy }));
    else if (ptrs.current.size === 2) {
      const d = dist();
      if (lastDist.current) setZoom((z) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, (z * d) / lastDist.current)));
      lastDist.current = d;
    }
  }
  function up(e) {
    ptrs.current.delete(e.pointerId);
    lastDist.current = 0;
  }

  function confirm() {
    const c = document.createElement('canvas');
    c.width = c.height = SPEC.outPx;
    draw(c.getContext('2d'), SPEC.outPx);
    onConfirm(c);
  }

  const effectivePx = Math.round(Math.min(iw, ih) / zoom);
  const lowRes = effectivePx < 600;

  return (
    <div>
      <div className="square editor" ref={boxRef}>
        <canvas
          ref={canvasRef}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          style={{ width: S, height: S }}
        />
        <FrameGuide />
      </div>
      <p className="hint">Drag to move your face into the oval. Pinch or use the slider to resize.</p>
      <label className="slider">
        <span>Zoom</span>
        <input type="range" min={MIN_ZOOM} max={MAX_ZOOM} step="0.01" value={zoom} onChange={(e) => setZoom(+e.target.value)} />
        <button className="btn small" onClick={() => { setZoom(1); setOff({ x: 0, y: 0 }); }}>Reset</button>
      </label>
      {lowRes && <p className="warn">This area has only about {effectivePx}px of detail. The photo may look soft. Retake closer or in better light.</p>}

      <label className="check">
        <input type="checkbox" checked={replaceBg} onChange={(e) => setReplaceBg(e.target.checked)} />
        Replace background with white
      </label>
      {replaceBg && (
        <p className="warn">
          The US State Department says photos must not be altered with software, apps or AI. Replacing the background is an
          edit, so a photo taken against a real white wall is safest. Use this at your own risk.
        </p>
      )}

      <label className="slider">
        <span>Size</span>
        <select value={outPx} onChange={(e) => setOutPx(+e.target.value)}>
          <option value={600}>600 × 600 px (recommended)</option>
          <option value={1000}>1000 × 1000 px</option>
          <option value={1200}>1200 × 1200 px</option>
        </select>
      </label>

      <button className="btn primary wide" onClick={confirm} disabled={busy}>
        {busy ? 'Working…' : 'Create passport photo'}
      </button>
      {busy && progress && <p className="hint">{progress}</p>}
    </div>
  );
}
