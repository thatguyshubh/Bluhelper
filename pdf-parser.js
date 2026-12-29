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

      const hasAnswerSection = /\bAnswer\b\s+A[\.\)]/i.test(rawText);
      const qType = hasAnswerSection || !isMath ? 'MCQ' : 'SPR';

      const bodyMatch = rawText.match(/\bQuestion\b(?!\s*ID)\s*([\s\S]*?)(?=\bAnswer\b\s+A[\.\)]|\bCorrect\s*Answer\s*:|\bRationale\b|$)/i);
      const promptText = bodyMatch ? bodyMatch[1].trim() : '';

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
        useCanvasOnly: isMath,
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

      let seenQuestion = false;
      for (const item of textContent.items) {
        const s = (item.str || '').trim();
        const yPdf = item.transform ? item.transform[5] : null;
        if (yPdf === null || !s) continue;
        const yPx = Math.floor((pageH - yPdf) * scale);

        // Crop out "Question ID / Assessment" header table
        if (/^Question$/i.test(s) && !seenQuestion) {
          seenQuestion = true;
          cropTopY = Math.max(0, yPx - 28);
          continue;
        }

        // Redact starting at "Correct Answer:", split "Correct Answer", OR "Rationale"
        if (
          redactAnswers &&
          yPx > cropTopY + 80 &&
          /(?:Correct\s*Answer|^Correct$|^Rationale$)/i.test(s)
        ) {
          redactBottomY = Math.min(redactBottomY, Math.max(cropTopY + 120, yPx - 28));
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
