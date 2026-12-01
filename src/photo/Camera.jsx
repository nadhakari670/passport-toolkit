import { useEffect, useRef, useState } from 'react';
import FrameGuide from './FrameGuide.jsx';

export default function Camera({ onCapture }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [facing, setFacing] = useState('user');
  const [err, setErr] = useState('');
  const [ready, setReady] = useState(false);
  const [useTimer, setUseTimer] = useState(true);
  const [count, setCount] = useState(0);
  const timerRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setErr('');
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErr('This browser cannot open the camera. Use "Upload a photo" instead.');
        return;
      }
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1920 } },
          audio: false,
        });
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = s;
        const v = videoRef.current;
        v.srcObject = s;
        await v.play();
        setReady(true);
      } catch (e) {
        setErr(
          e?.name === 'NotAllowedError'
            ? 'Camera permission was denied. Allow camera access in your browser settings, or upload a photo instead.'
            : 'Could not start the camera. Try again, or upload a photo instead.'
        );
      }
    })();
    return () => {
      cancelled = true;
      clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [facing]);

  function snap() {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const side = Math.min(v.videoWidth, v.videoHeight);
    const c = document.createElement('canvas');
    c.width = c.height = side;
    c.getContext('2d').drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, side, side);
    onCapture(c);
  }

  function shoot() {
    if (!useTimer) return snap();
    let n = 3;
    setCount(n);
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      n -= 1;
      if (n <= 0) {
        clearInterval(timerRef.current);
        setCount(0);
        snap();
      } else setCount(n);
    }, 1000);
  }

  return (
    <div>
      <div className="square">
        <video ref={videoRef} playsInline muted className={facing === 'user' ? 'mirror' : ''} />
        {ready && <FrameGuide />}
        {count > 0 && <div className="count">{count}</div>}
        {!ready && !err && <div className="center-msg">Starting camera…</div>}
        {err && <div className="center-msg">{err}</div>}
      </div>
      <p className="hint">Fit your head inside the oval. Chin on the lower green mark, top of head inside the green band.</p>
      <div className="row">
        <button className="btn primary" onClick={shoot} disabled={!ready || count > 0}>
          {count > 0 ? 'Hold still…' : 'Take photo'}
        </button>
        <button className="btn" onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}>
          Flip camera
        </button>
      </div>
      <label className="check">
        <input type="checkbox" checked={useTimer} onChange={(e) => setUseTimer(e.target.checked)} />
        3-second timer
      </label>
    </div>
  );
}
