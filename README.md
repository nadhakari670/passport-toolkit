# Passport Toolkit

Web app (Vite + React) with:

- **Passport photo maker (US 2×2 in)**: camera with an oval/chin/top-of-head frame, or upload; drag/pinch to fit the frame; optional white background (in-browser AI); exports a square JPEG (600–1200 px, tries to stay under 240 KB) and a 4×6 in print sheet with 6 photos; built-in guidelines.
- **PDF tools**: merge PDFs, turn JPG/PNG/WEBP images and Word (.docx) files into PDF, reorder, combine in one file. Password-protected PDFs (e.g. bank statements) can be unlocked with their password; a compatibility mode converts pages to images for unusual files; an optional "shrink to target size" lowers quality step by step until the file fits.

Everything runs in the browser. Nothing is uploaded. The background-removal model (~40 MB) is downloaded once from the library's CDN the first time it is used.

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # outputs dist/
```

The camera needs HTTPS (Vercel provides it) or `localhost`.

## Deploy to Vercel

1. Push this folder to a GitHub repository (`node_modules` and `dist` are already git-ignored).
2. On vercel.com choose **Add New → Project**, import the repo.
3. Vercel detects Vite automatically (Build: `npm run build`, Output: `dist`). Click **Deploy**.

Or with the CLI: `npm i -g vercel && vercel --prod`.

## Notes

- Add another country: edit `src/specs.js` (size, head-height fractions) and `src/photo/Guide.jsx` (rules text).
- Word to PDF keeps text, headings, lists, tables and images, but is rendered as page images, so text is not selectable and complex layouts are simplified.
- Optional: set `VITE_BG_PUBLIC_PATH` (e.g. `/imgly/`) to self-host the background-removal model files instead of using the CDN.
