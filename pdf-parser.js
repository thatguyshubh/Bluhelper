if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

// Fast metadata-only indexing pass across all pages (handles 500+ page PDFs easily)
async function handlePdfImport(file) {
  const alertEl = $('import-error-alert');
  const progWrap = $('import-progress-wrap');
  const progBar = $('import-progress-bar');
  const progPct = $('import-progress-pct');
  const progLabel = $('import-progress-label');

  alertEl.classList.add('hidden');
  if (!file || !file.name.toLowerCase().endsWith('.pdf')) {
    alertEl.textContent = `Unsupported file "${file ? file.name : ''}". Please upload a valid .pdf file. The 6-question synthetic sample deck remains ready to use.`;
    alertEl.classList.remove('hidden');
    return;
  }

  progWrap.classList.remove('hidden');
  progBar.style.width = '5%';
  progPct.textContent = '5%';
  progLabel.textContent = `Indexing ${file.name}...`;

  try {
    const buf = await file.arrayBuffer();
    const pdfDoc = await pdfjsLib.getDocument({ data: buf }).promise;
    const extracted = [];
    const isEnglishFile = /(?:eng|rw|reading|writing)/i.test(file.name);
    let fallbackPagesCount = 0;

    for (let p = 1; p <= pdfDoc.numPages; p++) {
      if (p % 10 === 0 || p === pdfDoc.numPages) {
        const pct = Math.round((p / pdfDoc.numPages) * 100);
        progBar.style.width = `${pct}%`;
        progPct.textContent = `${pct}%`;
        progLabel.textContent = `Indexing page ${p} of ${pdfDoc.numPages}...`;
      }

      const page = await pdfDoc.getPage(p);
      const content = await page.getTextContent();
      const rawText = content.items
        .map((it) => it.str + (it.hasEOL ? '\n' : ' '))
        .join('')
        .replace(/Q\s*u\s*e\s*s\s*t\s*i\s*o\s*n\s*I\s*D\s*:/gi, 'Question ID:')
        .replace(/\s+/g, ' ')
        .trim();

      const idMatch = rawText.match(/Question\s*ID\s*:\s*([A-Za-z0-9\-_]{6,12})/i);
      if (!idMatch) {
        // Continuation page (e.g. rationale spilled onto next page) — attach to previous question
        if (extracted.length > 0 && /Rationale|Choice\s+[A-D]\s+is/i.test(rawText)) {
          extracted[extracted.length - 1].extraPages.push(p);
        } else {
          fallbackPagesCount++;
        }
        continue;
      }

      const id = idMatch[1].trim();
      const headerChunk = rawText.split(/\bQuestion\b(?!\s*ID)/i)[0] || '';
      const diffMatch =
        headerChunk.match(/\b(Easy|Medium|Hard)\b/i) ||
        rawText.slice(0, 200).match(/\b(Easy|Medium|Hard)\b/i);
      const difficulty = diffMatch
        ? diffMatch[1][0].toUpperCase() + diffMatch[1].slice(1).toLowerCase()
        : 'Medium';

      let testName = isEnglishFile ? 'Reading and Writing' : 'Math';
      if (/Reading\s+and\s+Writing/i.test(headerChunk)) testName = 'Reading and Writing';
      else if (/\bMath\b/i.test(headerChunk)) testName = 'Math';

      const knownDomains = [
        'Information and Ideas',
        'Craft and Structure',
        'Expression of Ideas',
        'Standard English Conventions',
        'Algebra',
        'Advanced Math',
        'Problem-Solving and Data Analysis',
        'Geometry and Trigonometry',
        'Geometry',
        'Functions',
        'Data Analysis',
        'Problem Solving'
      ];
      let domain = testName;
      for (const dom of knownDomains) {
        if (headerChunk.toLowerCase().includes(dom.toLowerCase())) {
          domain = dom;
          break;
        }
      }

      let skill = 'Extracted Question';
      if (domain !== testName && diffMatch) {
        const afterDom = headerChunk.slice(
          headerChunk.toLowerCase().indexOf(domain.toLowerCase()) + domain.length
        );
        const beforeDiff = afterDom.split(new RegExp(`\\b${diffMatch[1]}\\b`, 'i'))[0].trim();
        if (beforeDiff && beforeDiff.length < 100) skill = beforeDiff;
      }

      const isMath = /math/i.test(testName);
      const ansMatch = rawText.match(/Correct\s*Answer\s*:\s*([A-D0-9.,\-\/\s]+?)(?=\s*Rationale\b|$)/i);
      const rawAns = ansMatch ? ansMatch[1].trim().split(/[\s,]+/)[0] : '';

      // Detect MCQ vs SPR reliably (even when choices A-D are image-only equations)
      const hasAnswerSection = /\bAnswer\b\s+A[\.\)]/i.test(rawText);
      const qType = hasAnswerSection || !isMath ? 'MCQ' : 'SPR';

      // Extract plain-text stem (used for Reading & Writing; Math uses crisp redacted canvas)
      const bodyMatch = rawText.match(/\bQuestion\b(?!\s*ID)\s*([\s\S]*?)(?=\bAnswer\b\s+A[\.\)]|\bCorrect\s*Answer\s*:|\bRationale\b|$)/i);
      const promptText = bodyMatch ? bodyMatch[1].trim() : '';

      // For R&W, also grab A-D choices strictly between Answer and Correct Answer:
      const choices = {};
      if (!isMath) {
        const correctIdx = rawText.search(/\bCorrect\s*Answer\s*:/i);
        const preCorrect = correctIdx !== -1 ? rawText.slice(0, correctIdx) : rawText;
        const ansIdx = preCorrect.search(/\bAnswer\b\s+/);
        const choicesSource = ansIdx !== -1 ? preCorrect.slice(ansIdx).replace(/^Answer\s+/, '').trim() : '';
        const mA = choicesSource.match(/(?:^|\s)A[\.\)]\s*([\s\S]*?)(?=\sB[\.\)]\s)/);
        const mB = choicesSource.match(/(?:^|\s)B[\.\)]\s*([\s\S]*?)(?=\sC[\.\)]\s)/);
        const mC = choicesSource.match(/(?:^|\s)C[\.\)]\s*([\s\S]*?)(?=\sD[\.\)]\s)/);
        const mD = choicesSource.match(/(?:^|\s)D[\.\)]\s*([\s\S]*?)$/);
        if (mA && mB && mC && mD) {
          choices.A = mA[1].trim();
          choices.B = mB[1].trim();
          choices.C = mC[1].trim();
          choices.D = mD[1].trim();
        }
      }

      const ratMatch = rawText.match(/\bRationale\b\s*:?\s*([\s\S]*)$/i);

      extracted.push({
        id,
        program: testName,
        domain,
        skill,
        difficulty,
        type: qType,
        pageNum: p,
        extraPages: [],
        useCanvasOnly: isMath, // Math questions render the crisp PDF region so image-based equations/graphs never break
        prompt: promptText || `Question ${id} (rendered from PDF page ${p})`,
        choices,
        answer: rawAns,
        rationale: ratMatch ? ratMatch[1].trim() : '',
        source: `Local PDF: ${file.name} (Page ${p})`
      });
    }

    if (extracted.length === 0) {
      throw new Error('No "Question ID:" markers were detected in this PDF.');
    }

    progWrap.classList.add('hidden');
    showToast(
      `Indexed ${extracted.length} questions (${fallbackPagesCount} fallback page${fallbackPagesCount === 1 ? '' : 's'})`,
      'success'
    );
    launchDeck(extracted, pdfDoc);
  } catch (err) {
    progWrap.classList.add('hidden');
    alertEl.textContent = `Could not parse PDF: ${err.message}. Verify the file is not corrupted or encrypted. The 6-question synthetic sample deck remains available.`;
    alertEl.classList.remove('hidden');
  }
}

// Lazy, crisp 1.75x canvas renderer with header crop + pre-submit answer/rationale redaction
async function renderOriginalPdfPage(pageNum, containerEl, redactAnswers = true) {
  containerEl.innerHTML = '<div class="p-4 text-xs text-slate-400">Rendering page...</div>';
  if (!state.pdfDoc || !pageNum) return;

  try {
    const cacheKey = `${pageNum}_${redactAnswers ? 'redacted' : 'full'}`;
    let dataUrl = state.pageImgCache[cacheKey];

    if (!dataUrl) {
      const scale = 1.75;
      const page = await state.pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;

      const textContent = await page.getTextContent();
      const pageH = page.getViewport({ scale: 1.0 }).height;

      let cropTopY = 0;
      let redactBottomY = canvas.height;

      for (const item of textContent.items) {
        const s = item.str || '';
        const yPdf = item.transform ? item.transform[5] : null;
        if (yPdf === null) continue;
        const yPx = Math.floor((pageH - yPdf) * scale);

        // Crop out "Question ID / Assessment" header table
        if (/^Question$/i.test(s.trim()) && cropTopY === 0) {
          cropTopY = Math.max(0, yPx - 28);
        }
        // Redact starting at "Correct Answer:" or "Rationale:"
        if (redactAnswers && /Correct\s*Answer\s*:|^Rationale$/i.test(s.trim())) {
          redactBottomY = Math.min(redactBottomY, Math.max(cropTopY + 120, yPx - 20));
        }
      }

      const finalH = Math.max(120, redactBottomY - cropTopY);
      const out = document.createElement('canvas');
      out.width = canvas.width;
      out.height = finalH;
      out.getContext('2d').drawImage(canvas, 0, cropTopY, canvas.width, finalH, 0, 0, canvas.width, finalH);

      dataUrl = out.toDataURL('image/png');
      state.pageImgCache[cacheKey] = dataUrl;
    }

    containerEl.innerHTML = '';
    if (redactAnswers) {
      const banner = document.createElement('div');
      banner.className = 'w-full text-[11px] font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1.5 rounded mb-2';
      banner.textContent = 'Answers & rationales hidden until submission.';
      containerEl.appendChild(banner);
    }

    const img = document.createElement('img');
    img.src = dataUrl;
    img.alt = `PDF Page ${pageNum}`;
    img.className = 'max-w-full h-auto rounded bg-white';
    containerEl.appendChild(img);
  } catch (err) {
    containerEl.innerHTML = `<div class="p-4 text-xs text-red-400">Failed to render page ${pageNum}: ${escapeHtml(err.message)}</div>`;
  }
}
```[cite: 271]

---

### 2. `app.js` (updated from `app_2.js`)

In `renderQuestion()`, this automatically opens the redacted PDF canvas for any Math question (`q.useCanvasOnly`) so equations and graphs render verbatim, while keeping Reading & Writing as selectable text[cite: 272]:

```javascript
const state = {
  deck: [],
  pdfDoc: null,
  pageImgCache: {},
  idx: 0,
  answers: {},
  submitted: {},
  isCorrect: {},
  marked: {},
  eliminated: {},
  timerSec: 0,
  timerId: null,
  timerHidden: false,
  focusMode: false,
  desmosCalc: null
};

const $ = (id) => document.getElementById(id);

function showToast(msg, type = 'info') {
  const el = document.createElement('div');
  const cls = type === 'error'
    ? 'bg-red-950 border-red-500/50 text-red-200'
    : type === 'success'
    ? 'bg-emerald-950 border-emerald-500/50 text-emerald-200'
    : 'bg-bgCard border-borderSubtle text-slate-200';
  el.className = `pointer-events-auto px-4 py-2.5 rounded-xl border text-xs font-semibold shadow-xl transition-opacity duration-300 ${cls}`;
  el.textContent = msg;
  $('toast-container').appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, 3000);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderMath(el) {
  if (!el || typeof window.renderMathInElement !== 'function') return;
  try {
    window.renderMathInElement(el, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false }
      ],
      throwOnError: false,
      strict: false
    });
  } catch (e) {}
}

function parseNumeric(val) {
  const s = String(val || '').trim().replace(/,/g, '').replace(/%/g, '').replace(/\$/g, '');
  if (!s) return NaN;
  if (/^[+-]?\d+(\.\d+)?\/[+-]?\d+(\.\d+)?$/.test(s)) {
    const [n, d] = s.split('/').map(Number);
    return d === 0 ? NaN : n / d;
  }
  return /^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(s) ? Number(s) : NaN;
}

function checkCorrect(q, userAns) {
  if (!userAns || !String(userAns).trim()) return false;
  const expected = String(q.answer || '').trim();
  if (!expected) return false;
  if (q.type === 'MCQ') {
    return String(userAns).trim().toUpperCase() === expected.toUpperCase();
  }
  const uNum = parseNumeric(userAns);
  const eNum = parseNumeric(expected);
  if (!isNaN(uNum) && !isNaN(eNum)) {
    return Math.abs(uNum - eNum) < 0.001;
  }
  return String(userAns).trim().toLowerCase() === expected.toLowerCase();
}

function switchView(view) {
  $('view-landing').classList.toggle('hidden', view !== 'landing');
  $('view-practice').classList.toggle('hidden', view !== 'practice');
}

function startTimer() {
  if (state.timerId) clearInterval(state.timerId);
  state.timerSec = 0;
  $('timer-display').textContent = state.timerHidden ? '••:••' : '00:00';
  state.timerId = setInterval(() => {
    state.timerSec++;
    if (!state.timerHidden) {
      const m = String(Math.floor(state.timerSec / 60)).padStart(2, '0');
      const s = String(state.timerSec % 60).padStart(2, '0');
      $('timer-display').textContent = `${m}:${s}`;
    }
  }, 1000);
}

function launchDeck(deck, pdfDoc = null) {
  state.deck = deck;
  state.pdfDoc = pdfDoc;
  state.pageImgCache = {};
  state.idx = 0;
  state.answers = {};
  state.submitted = {};
  state.isCorrect = {};
  state.marked = {};
  state.eliminated = {};
  switchView('practice');
  startTimer();
  renderQuestion();
}

function submitCurrentQuestion() {
  const idx = state.idx;
  const q = state.deck[idx];
  const hasAnswer = state.answers[idx] !== undefined && String(state.answers[idx]).trim() !== '';
  if (!hasAnswer) {
    if (idx < state.deck.length - 1) {
      state.idx++;
      renderQuestion();
    } else {
      showToast('You are on the last question.', 'info');
    }
    return;
  }
  state.submitted[idx] = true;
  state.isCorrect[idx] = checkCorrect(q, state.answers[idx]);
  renderQuestion();
}

function renderQuestionsNavigator() {
  const grid = $('questions-grid');
  if (!grid) return;
  grid.innerHTML = '';
  state.deck.forEach((q, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    let cls = 'h-9 rounded-lg text-xs font-mono font-bold border transition-colors ';
    if (i === state.idx) {
      cls += 'ring-2 ring-white border-white bg-white/15 text-white';
    } else if (state.submitted[i]) {
      cls += state.isCorrect[i]
        ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
        : 'bg-red-500/20 border-red-500/50 text-red-300';
    } else if (state.marked[i]) {
      cls += 'bg-amber-500/20 border-amber-500/50 text-amber-300';
    } else if (state.answers[i]) {
      cls += 'bg-blue-500/15 border-blue-500/40 text-blue-300';
    } else {
      cls += 'bg-bgBase border-borderSubtle text-slate-400 hover:text-white';
    }
    btn.className = cls;
    btn.textContent = String(i + 1);
    btn.addEventListener('click', () => {
      state.idx = i;
      $('modal-questions').classList.add('hidden');
      renderQuestion();
    });
    grid.appendChild(btn);
  });
}

function updateActionButton() {
  const idx = state.idx;
  const btn = $('action-btn');
  const nextBtn = $('next-after-submit-btn');
  const hasAnswer = state.answers[idx] !== undefined && String(state.answers[idx]).trim() !== '';
  const isSub = !!state.submitted[idx];

  if (isSub) {
    const correct = !!state.isCorrect[idx];
    nextBtn.classList.toggle('hidden', idx >= state.deck.length - 1);
    if (correct) {
      btn.className = 'px-5 py-2.5 rounded-lg font-bold text-sm flex items-center gap-2 transition-all duration-300 bg-emerald-600/20 text-emerald-400 border border-emerald-500/60';
      btn.innerHTML = `
        <svg class="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9"></circle>
          <path stroke-linecap="round" stroke-linejoin="round" d="M8.5 12.5l2.5 2.5 4.5-5"></path>
        </svg>
        <span>Correct</span>
      `;
    } else {
      btn.className = 'px-5 py-2.5 rounded-lg font-bold text-sm flex items-center gap-2 transition-all duration-300 bg-red-600/20 text-red-400 border border-red-500/60';
      btn.innerHTML = `
        <svg class="w-4 h-4 text-red-400" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9"></circle>
          <path stroke-linecap="round" stroke-linejoin="round" d="M9.5 9.5l5 5m0-5l-5 5"></path>
        </svg>
        <span>Incorrect</span>
      `;
    }
  } else if (hasAnswer) {
    nextBtn.classList.add('hidden');
    btn.className = 'px-5 py-2.5 rounded-lg font-bold text-sm flex items-center gap-2 transition-all duration-300 bg-accentGreen hover:bg-emerald-500 text-white border border-accentGreen shadow-lg shadow-emerald-950/50';
    btn.innerHTML = `<span>Submit Answer &rarr;</span>`;
  } else {
    nextBtn.classList.add('hidden');
    btn.className = 'px-5 py-2.5 rounded-lg font-bold text-sm flex items-center gap-2 transition-all duration-300 border border-borderSubtle bg-bgCard hover:bg-white/5 text-slate-300';
    btn.innerHTML = `<span>Skip &rarr;</span>`;
  }
}

function updateStatsAndNav() {
  const total = state.deck.length;
  const pos = `${state.idx + 1} / ${total}`;
  $('nav-progress-text').textContent = pos;
  $('nav-progress-bar').style.width = `${Math.round(((state.idx + 1) / total) * 100)}%`;
  $('stat-position').textContent = pos;

  let submittedCount = 0;
  let correctCount = 0;
  Object.keys(state.submitted).forEach(k => {
    if (state.submitted[k]) {
      submittedCount++;
      if (state.isCorrect[k]) correctCount++;
    }
  });

  const acc = submittedCount ? Math.round((correctCount / submittedCount) * 100) : 0;
  $('stat-correct').textContent = String(correctCount);
  $('stat-accuracy').textContent = `${acc}%`;
  $('stat-accuracy').className = `font-bold font-mono ${acc >= 70 ? 'text-accentGreenLight' : 'text-amber-400'}`;
  $('stat-accuracy-bar').style.width = `${acc}%`;

  $('btn-prev').disabled = state.idx === 0;
  $('btn-next').disabled = state.idx === total - 1;
}

function renderQuestion() {
  const idx = state.idx;
  const q = state.deck[idx];
  const isSub = !!state.submitted[idx];
  const userAns = state.answers[idx] || '';

  $('nav-section-pill').textContent = q.domain || 'Practice';
  const diffEl = $('badge-difficulty');
  diffEl.textContent = q.difficulty || 'Medium';
  const d = (q.difficulty || '').toLowerCase();
  diffEl.className = `px-2.5 py-0.5 rounded-full text-xs font-bold border ${
    d === 'hard'
      ? 'bg-red-500/15 text-red-400 border-red-500/40'
      : d === 'easy'
      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
      : 'bg-amber-500/15 text-amber-400 border-amber-500/40'
  }`;
  $('badge-assessment').textContent = q.program || 'Synthetic';
  $('badge-domain').textContent = q.domain || 'General';
  $('badge-skill').textContent = q.skill || '';

  const isMarked = !!state.marked[idx];
  $('mark-icon').setAttribute('fill', isMarked ? 'currentColor' : 'none');
  $('btn-mark-review').className = `px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors ${
    isMarked
      ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
      : 'border-borderSubtle bg-bgBase hover:bg-white/5 text-slate-300'
  }`;

  $('info-program').textContent = q.program || 'Synthetic';
  $('info-category').textContent = q.domain || 'General';
  $('info-skill').textContent = q.skill || '—';
  $('info-difficulty').textContent = q.difficulty || 'Medium';
  $('info-id').textContent = q.id;
  $('info-source').textContent = q.source || 'Imported locally via PDF.js.';

  $('question-stem').innerHTML = escapeHtml(q.prompt).replace(/\n\n+/g, '<br><br>').replace(/\n/g, '<br>');

  const visEl = $('question-visual');
  if (q.visualHtml) {
    visEl.innerHTML = q.visualHtml;
    visEl.classList.remove('hidden');
  } else if (q.diagramDataUrl) {
    visEl.innerHTML = `<img src="${q.diagramDataUrl}" alt="Extracted diagram for ${escapeHtml(q.id)}" class="max-w-full max-h-[340px] rounded-lg border border-borderSubtle bg-white p-1" />`;
    visEl.classList.remove('hidden');
  } else {
    visEl.innerHTML = '';
    visEl.classList.add('hidden');
  }

  const area = $('answer-area');
  area.innerHTML = '';

  const isEnglish = /reading|writing|english/i.test(q.domain || '') || /which choice|based on the text|completes the text/i.test(q.prompt || '');
  const hasChoices = Object.keys(q.choices || {}).length >= 2;
  const shouldRenderMcq = q.type === 'MCQ' || isEnglish || hasChoices;

  const pdfToggleWrap = $('pdf-page-toggle-wrap');
  const pdfCanvasWrap = $('pdf-page-canvas-wrap');
  const pdfToggleLabel = $('pdf-page-toggle-label');
  pdfCanvasWrap.classList.add('hidden');
  pdfCanvasWrap.innerHTML = '';
  pdfToggleLabel.textContent = `View Original PDF Page${q.pageNum ? ` (Page ${q.pageNum})` : ''}`;

  if (state.pdfDoc && q.pageNum) {
    pdfToggleWrap.classList.remove('hidden');
    if (q.useCanvasOnly) {
      $('question-stem').textContent = 'Use the rendered PDF question below (equations & graphs preserved verbatim).';
      pdfCanvasWrap.classList.remove('hidden');
      pdfToggleLabel.textContent = `Hide Original PDF Page (Page ${q.pageNum})`;
      renderOriginalPdfPage(q.pageNum, pdfCanvasWrap, !isSub);
    }
  } else {
    pdfToggleWrap.classList.add('hidden');
  }

  if (shouldRenderMcq) {
    if (!hasChoices && isEnglish) {
      const warn = document.createElement('div');
      warn.className = 'mb-3 p-3 rounded-lg bg-amber-500/10 border border-amber-500/40 text-amber-300 text-xs leading-relaxed';
      warn.textContent = 'Choices could not be parsed cleanly from PDF text — original PDF page expanded below so you can read the real options.';
      area.appendChild(warn);

      if (state.pdfDoc && q.pageNum) {
        pdfCanvasWrap.classList.remove('hidden');
        pdfToggleLabel.textContent = `Hide Original PDF Page (Page ${q.pageNum})`;
        renderOriginalPdfPage(q.pageNum, pdfCanvasWrap, !isSub);
      }
    }

    const letters = hasChoices ? Object.keys(q.choices) : ['A', 'B', 'C', 'D'];
    const elimMap = state.eliminated[idx] || {};
    letters.forEach((letter) => {
      const choiceText = hasChoices ? q.choices[letter] : `Choice ${letter} (see PDF page)`;
      const isSelected = userAns === letter;
      const isElim = !!elimMap[letter];
      const isRightChoice = isSub && q.answer && q.answer.toUpperCase() === letter.toUpperCase();
      const isWrongSelected = isSub && isSelected && !isRightChoice;

      let cardCls = 'bg-bgCard border-borderSubtle hover:border-slate-600 text-slate-200';
      if (isSub) {
        if (isRightChoice) cardCls = 'bg-emerald-950/50 border-emerald-500/70 text-emerald-200';
        else if (isWrongSelected) cardCls = 'bg-red-950/50 border-red-500/70 text-red-200';
      } else if (isSelected) {
        cardCls = 'bg-emerald-950/30 border-accentGreenLight text-white';
      }

      const row = document.createElement('div');
      row.className = `flex items-center gap-2 rounded-xl border p-3 transition-all ${cardCls} ${isElim && !isSub ? 'option-eliminated' : ''}`;

      const mainBtn = document.createElement('button');
      mainBtn.type = 'button';
      mainBtn.disabled = isSub;
      mainBtn.className = 'flex-1 flex items-center gap-3 text-left min-w-0';
      mainBtn.innerHTML = `
        <span class="w-7 h-7 rounded-full border border-current flex items-center justify-center text-xs font-bold shrink-0">${escapeHtml(letter)}</span>
        <span class="option-text text-sm leading-snug break-words">${escapeHtml(choiceText)}</span>
      `;
      mainBtn.addEventListener('click', () => {
        if (isSub) return;
        state.answers[idx] = letter;
        renderQuestion();
      });

      const elimBtn = document.createElement('button');
      elimBtn.type = 'button';
      elimBtn.disabled = isSub;
      elimBtn.title = 'Eliminate Choice';
      elimBtn.className = 'px-2 py-1 rounded-md border border-borderSubtle bg-bgBase/80 hover:bg-white/10 text-[11px] font-mono text-slate-400 hover:text-white shrink-0';
      elimBtn.textContent = isElim ? 'Undo' : 'ABC';
      elimBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isSub) return;
        const nextElim = { ...(state.eliminated[idx] || {}) };
        nextElim[letter] = !nextElim[letter];
        state.eliminated[idx] = nextElim;
        renderQuestion();
      });

      row.appendChild(mainBtn);
      row.appendChild(elimBtn);
      area.appendChild(row);
    });
  } else {
    const box = document.createElement('div');
    box.className = 'bg-bgCard border border-borderSubtle rounded-xl p-4 space-y-3';
    box.innerHTML = `
      <label class="block text-xs font-bold uppercase tracking-wider text-slate-400">Your Answer</label>
      <input id="spr-answer-input" type="text" ${isSub ? 'disabled' : ''} value="${escapeHtml(userAns)}" placeholder="e.g. 3/4 or 0.75"
        class="w-full px-3.5 py-2.5 rounded-lg bg-bgBase border border-borderSubtle focus:border-accentGreenLight focus:outline-none text-sm font-mono text-white" />
      <div class="p-3 rounded-lg bg-bgBase border border-borderSubtle/70 text-[11px] text-slate-400 space-y-1">
        <div class="font-semibold text-slate-300">How to enter your answer</div>
        <div>&bull; Up to 5 characters (6 if negative), like on the SAT</div>
        <div>&bull; Enter fractions as improper fractions (e.g. 3/2) or decimals (e.g. 1.5)</div>
        <div>&bull; No mixed numbers, % or $ symbols</div>
      </div>
    `;
    area.appendChild(box);
    const inp = $('spr-answer-input');
    inp.addEventListener('input', (e) => {
      state.answers[idx] = e.target.value;
      updateActionButton();
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !isSub) submitCurrentQuestion();
    });
  }

  if (isSub) {
    const ratBox = document.createElement('div');
    const right = !!state.isCorrect[idx];
    let displayRationale = q.rationale || 'No rationale extracted.';
    if (!right && q.type === 'MCQ' && userAns && /Choice\s+[A-D]\s+is\s+incorrect/i.test(displayRationale)) {
      const chosenRe = new RegExp(`(Choice\\s+${userAns}\\s+is\\s+incorrect[\\s\\S]*?)(?=Choice\\s+[A-D]\\s+is\\s+(?:incorrect|the\\s+best)|$)`, 'i');
      const chosenMatch = displayRationale.match(chosenRe);
      const bestMatch = q.answer
        ? displayRationale.match(new RegExp(`(Choice\\s+${q.answer}\\s+is\\s+the\\s+best\\s+answer[\\s\\S]*?)(?=Choice\\s+[A-D]\\s+is\\s+incorrect|$)`, 'i'))
        : null;
      if (chosenMatch) {
        displayRationale = chosenMatch[1].trim() + (bestMatch ? `\n\n${bestMatch[1].trim()}` : '');
      }
    }
    ratBox.className = `p-4 rounded-xl border ${right ? 'bg-emerald-950/30 border-emerald-500/40' : 'bg-red-950/30 border-red-500/40'}`;
    ratBox.innerHTML = `
      <div class="flex items-center justify-between gap-2 mb-1.5">
        <span class="text-xs font-bold uppercase tracking-wider ${right ? 'text-emerald-400' : 'text-red-400'}">Rationale / Explanation</span>
        <span class="text-xs font-mono text-slate-300">Answer: <strong>${escapeHtml(q.answer || 'See PDF')}</strong></span>
      </div>
      <div class="text-sm text-slate-200 leading-relaxed whitespace-pre-line">${escapeHtml(displayRationale)}</div>
    `;
    area.appendChild(ratBox);
    renderMath(ratBox);
  }

  renderMath($('question-stem'));
  updateActionButton();
  updateStatsAndNav();
}

function initDraggable(modalEl, handleEl) {
  let dragging = false, ox = 0, oy = 0;
  handleEl.addEventListener('mousedown', (e) => {
    if (e.target.tagName === 'BUTTON') return;
    dragging = true;
    const r = modalEl.getBoundingClientRect();
    ox = e.clientX - r.left;
    oy = e.clientY - r.top;
    modalEl.style.right = 'auto';
    modalEl.style.left = `${r.left}px`;
    modalEl.style.top = `${r.top}px`;
  });
  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    modalEl.style.left = `${Math.max(8, Math.min(window.innerWidth - 100, e.clientX - ox))}px`;
    modalEl.style.top = `${Math.max(8, Math.min(window.innerHeight - 60, e.clientY - oy))}px`;
  });
  window.addEventListener('mouseup', () => { dragging = false; });
}

function toggleDesmos() {
  const modal = $('modal-desmos');
  modal.classList.toggle('hidden');
  if (!modal.classList.contains('hidden') && !state.desmosCalc) {
    if (window.Desmos && Desmos.GraphingCalculator) {
      state.desmosCalc = Desmos.GraphingCalculator($('desmos-container'), {
        expressions: true,
        keypad: true,
        settingsMenu: true
      });
    } else {
      $('desmos-container').innerHTML = '<div class="p-6 text-sm text-slate-700">Desmos API could not load (check internet connection or ad blocker).</div>';
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  $('btn-start-sample').addEventListener('click', () => launchDeck(SAMPLE_DECK, null));

  const dropzone = $('pdf-dropzone');
  const fileInput = $('pdf-file-input');
  dropzone.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handlePdfImport(e.target.files[0]);
      fileInput.value = '';
    }
  });
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('border-accentGreenLight', 'bg-emerald-500/10');
  });
  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('border-accentGreenLight', 'bg-emerald-500/10');
  });
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('border-accentGreenLight', 'bg-emerald-500/10');
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
      handlePdfImport(e.dataTransfer.files[0]);
    }
  });

  $('btn-home').addEventListener('click', () => {
    if (state.timerId) clearInterval(state.timerId);
    switchView('landing');
  });
  $('btn-toggle-timer').addEventListener('click', () => {
    state.timerHidden = !state.timerHidden;
    $('btn-toggle-timer').textContent = state.timerHidden ? 'Show' : 'Hide';
    if (state.timerHidden) $('timer-display').textContent = '••:••';
  });
  $('btn-mark-review').addEventListener('click', () => {
    state.marked[state.idx] = !state.marked[state.idx];
    renderQuestion();
  });
  $('btn-desmos').addEventListener('click', toggleDesmos);
  $('btn-close-desmos').addEventListener('click', () => $('modal-desmos').classList.add('hidden'));
  initDraggable($('modal-desmos'), $('desmos-drag-handle'));

  $('btn-reference').addEventListener('click', () => $('modal-reference').classList.remove('hidden'));
  $('btn-close-ref').addEventListener('click', () => $('modal-reference').classList.add('hidden'));

  $('btn-questions-drawer').addEventListener('click', () => {
    renderQuestionsNavigator();
    $('modal-questions').classList.remove('hidden');
  });
  $('btn-close-questions').addEventListener('click', () => $('modal-questions').classList.add('hidden'));

  $('btn-focus').addEventListener('click', () => {
    state.focusMode = !state.focusMode;
    $('right-sidebar').classList.toggle('hidden', state.focusMode);
    $('left-main-col').classList.toggle('lg:col-span-12', state.focusMode);
    $('left-main-col').classList.toggle('lg:col-span-8', !state.focusMode);
  });

  $('btn-toggle-pdf-page').addEventListener('click', () => {
    const q = state.deck[state.idx];
    const pdfCanvasWrap = $('pdf-page-canvas-wrap');
    const pdfToggleLabel = $('pdf-page-toggle-label');
    if (!q || !state.pdfDoc || !q.pageNum) return;
    const isHidden = pdfCanvasWrap.classList.contains('hidden');
    if (isHidden) {
      pdfCanvasWrap.classList.remove('hidden');
      pdfToggleLabel.textContent = `Hide Original PDF Page (Page ${q.pageNum})`;
      renderOriginalPdfPage(q.pageNum, pdfCanvasWrap, !state.submitted[state.idx]);
    } else {
      pdfCanvasWrap.classList.add('hidden');
      pdfToggleLabel.textContent = `View Original PDF Page (Page ${q.pageNum})`;
    }
  });

  $('action-btn').addEventListener('click', () => {
    if (state.submitted[state.idx]) {
      if (state.idx < state.deck.length - 1) {
        state.idx++;
        renderQuestion();
      }
    } else {
      submitCurrentQuestion();
    }
  });
  $('next-after-submit-btn').addEventListener('click', () => {
    if (state.idx < state.deck.length - 1) {
      state.idx++;
      renderQuestion();
    }
  });

  $('btn-prev').addEventListener('click', () => {
    if (state.idx > 0) { state.idx--; renderQuestion(); }
  });
  $('btn-next').addEventListener('click', () => {
    if (state.idx < state.deck.length - 1) { state.idx++; renderQuestion(); }
  });
});
```[cite: 272]
