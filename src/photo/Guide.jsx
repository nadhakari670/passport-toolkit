export default function Guide({ onStart }) {
  return (
    <div className="card prose">
      <h2>US passport photo rules</h2>
      <ul className="checks">
        <li>Size <b>2 × 2 in</b> (51 × 51 mm), in color</li>
        <li>Head from chin to top of head: <b>1 to 1⅜ in</b> (about 50–69% of the photo height)</li>
        <li>Plain <b>white or off-white</b> background, no shadows, texture or lines</li>
        <li>Taken in the <b>last 6 months</b></li>
        <li>Face the camera straight on, <b>neutral expression</b>, mouth closed, both eyes open</li>
        <li><b>No glasses</b> (a signed doctor's note is needed if you can't remove them)</li>
        <li>No hat or head covering (religious or medical ones need a signed statement)</li>
        <li>No headphones, no uniform or camouflage clothing</li>
        <li>Sharp, evenly lit, not blurry, grainy or pixelated</li>
        <li>No filters, beauty mode or AI edits</li>
      </ul>
      <p className="hint">
        Digital upload: square JPEG, <b>600 × 600 up to 1200 × 1200 px</b>. Some forms (like the visa/DV lottery) require
        the file to be <b>240 KB or less</b>, and this app keeps it under that when it can.
      </p>

      <h2>How to take a good photo</h2>
      <ol className="steps">
        <li><b>Find a plain wall.</b> A white wall or a white bedsheet works. Stand about 1 m (3 ft) in front of it so your shadow doesn't land on it.</li>
        <li><b>Use soft daylight.</b> Face a window, or stand in shade outside. Avoid a lamp above you or a window on one side. They cast shadows on your face.</li>
        <li><b>Get someone to take it</b> (or use the 3-second timer). Prop the phone at eye level, about 1.5 m (5 ft) away. Wide-angle selfies distort your face.</li>
        <li><b>Back camera is sharper</b> than the front camera. Use "Flip camera" with a helper.</li>
        <li><b>Sit or stand straight</b>, shoulders square, chin level, looking right into the lens.</li>
        <li><b>Keep your hair off your face and ears,</b> and wear clothes that contrast with a white background (not white).</li>
        <li><b>Turn off beauty filters</b> and portrait or HDR effects in your camera settings.</li>
        <li>Take a few shots and pick the sharpest one.</li>
      </ol>

      <div className="note">
        <b>About the white background feature.</b> The official guidance forbids editing photos with software, apps or AI. Swapping
        the background counts as an edit, so a shot against a real white wall is the safest choice. The app can do it for you if you
        choose, but there's no guarantee the photo will be accepted.
        <br />
        <a href="https://travel.state.gov/content/travel/en/passports/how-apply/photos.html" target="_blank" rel="noreferrer">
          Official State Department page
        </a>
      </div>

      <button className="btn primary wide" onClick={onStart}>Start</button>
    </div>
  );
}
