import { useState } from 'react';
import PhotoTool from './photo/PhotoTool.jsx';
import PdfTool from './pdf/PdfTool.jsx';

export default function App() {
  const [tab, setTab] = useState('photo');
  return (
    <div className="app">
      <header>
        <h1>Passport Toolkit</h1>
        <p>Passport photos and PDF tools. Everything runs on your device.</p>
      </header>
      <nav className="tabs">
        <button className={tab === 'photo' ? 'on' : ''} onClick={() => setTab('photo')}>Passport photo</button>
        <button className={tab === 'pdf' ? 'on' : ''} onClick={() => setTab('pdf')}>PDF tools</button>
      </nav>
      <main>
        <div hidden={tab !== 'photo'}><PhotoTool active={tab === 'photo'} /></div>
        <div hidden={tab !== 'pdf'}><PdfTool /></div>
      </main>
      <footer>Your photos and files are processed in your browser and never uploaded. The first background removal downloads an AI model.</footer>
    </div>
  );
}
