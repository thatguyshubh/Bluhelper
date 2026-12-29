# Bluhelper

Upload PDFs exported from the Educators QB (or use the built-in synthetic practice deck) to practice in a Bluebook-style interface—all client-side in your browser.

## Features
- **Local-only PDF parsing:** Uses PDF.js directly in the browser with no backend or file uploads.
- **Bluebook-style practice flow:** Split-pane view, countdown timer (hideable), choice elimination (`ABC`), Mark for Review, Math Reference Sheet, and inline Check Answer feedback.
- **Safe fallbacks:** Renders the exact source PDF page (`View Original PDF Page`) whenever a diagram, table, or ambiguous layout is detected.
- **Pipeline Diagnostics:** Inspect how each question was parsed and rendered.

## Running Locally & Hosting
- **Locally:** Open `index.html` in any modern browser (no build step or local server required).
- **GitHub Pages:** In your repo go to **Settings → Pages → Deploy from branch (`main`)** and save.

## Project Structure
- `index.html` — page layout and modal containers
- `styles.css` — layout and component styles
- `sample-data.js` — 6-question original synthetic sample deck
- `pdf-parser.js` — PDF.js extraction and canvas fallback renderer
- `app.js` — exam state, timer, scoring, and UI event handlers

## Pictures
<!-- Add screenshots of the synthetic demo deck here -->

## Legal
Bluebook and the Educators QB are probably trademarked by College Board. I (Shubhankar Choudhary) have no affiliation with College Board. This is just a utility. I'm not giving you any copyrighted material. Always use the questions that you have permission to use.
