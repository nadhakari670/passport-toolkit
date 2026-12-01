// Photo specification. To support another country, add an entry here and
// make PhotoTool pick from SPECS instead of using SPEC directly.
// Fractions are relative to the full (square) photo height.
export const SPEC = {
  id: 'us',
  name: 'US passport',
  label: '2 × 2 in (51 × 51 mm)',
  inches: 2,
  // Head (chin to top of head): 1 to 1 3/8 in out of 2 in
  headMin: 0.5,
  headMax: 0.6875,
  // Where we ask the user to place the chin inside the frame (from top)
  chinY: 0.75,
  // Export size in pixels (square)
  outPx: 1200,
  // Online upload systems commonly limit JPEG size
  maxBytes: 240 * 1024,
};
