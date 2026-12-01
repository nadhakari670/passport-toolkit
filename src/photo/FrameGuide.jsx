import { SPEC } from '../specs.js';

// Overlay that shows where the head and chin should sit. Square (1:1) like the photo.
export default function FrameGuide() {
  const chin = SPEC.chinY * 100;
  const bandTop = (SPEC.chinY - SPEC.headMax) * 100; // highest allowed top of head
  const bandBottom = (SPEC.chinY - SPEC.headMin) * 100; // lowest allowed top of head
  const ideal = (SPEC.chinY - (SPEC.headMin + SPEC.headMax) / 2) * 100;
  const cy = (ideal + chin) / 2;
  const ry = (chin - ideal) / 2;
  return (
    <svg className="guide" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <mask id="hole">
          <rect width="100" height="100" fill="#fff" />
          <ellipse cx="50" cy={cy} rx="22" ry={ry} fill="#000" />
        </mask>
      </defs>
      <rect width="100" height="100" fill="rgba(0,0,0,.28)" mask="url(#hole)" />
      <ellipse cx="50" cy={cy} rx="22" ry={ry} fill="none" stroke="#fff" strokeWidth=".8" strokeDasharray="2 1.4" />
      {/* shoulders */}
      <path d="M8 100 C 10 84, 28 82, 38 80 L62 80 C 72 82, 90 84, 92 100" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth=".6" strokeDasharray="1.5 1.5" />
      {/* eye line */}
      <line x1="30" x2="70" y1={ideal + (chin - ideal) * 0.4} y2={ideal + (chin - ideal) * 0.4} stroke="#fff" strokeOpacity=".6" strokeWidth=".4" strokeDasharray="1 1.2" />
      {/* allowed band for top of head */}
      <rect x="0" y={bandTop} width="3" height={bandBottom - bandTop} fill="#22c55e" />
      <rect x="97" y={bandTop} width="3" height={bandBottom - bandTop} fill="#22c55e" />
      <text x="4.5" y={bandTop + 1.2} fontSize="3.2" fill="#fff" stroke="rgba(0,0,0,.5)" strokeWidth=".5" paintOrder="stroke">top of head</text>
      {/* chin line */}
      <rect x="0" y={chin - 0.4} width="8" height=".8" fill="#22c55e" />
      <rect x="92" y={chin - 0.4} width="8" height=".8" fill="#22c55e" />
      <text x="9.5" y={chin + 1.2} fontSize="3.2" fill="#fff" stroke="rgba(0,0,0,.5)" strokeWidth=".5" paintOrder="stroke">chin</text>
    </svg>
  );
}
