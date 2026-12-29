if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

async function renderOriginalPdfPage(pageNum, containerEl, redactAnswers = false) {
  containerEl.innerHTML = '<div class="p-4 text-xs text-slate-600">Rendering PDF page...</div>';
  if (!state.pdfDoc || !pageNum) {
    containerEl.innerHTML = '<div class="p-4 text-xs text-red-600">Original PDF page is unavailable.</div>';
    return;
  }
  try {
    const dataUrl = await getPdfPageDataUrl(pageNum, redactAnswers);
    if (!dataUrl) throw new Error('Empty canvas');
    const note = redactAnswers
      ? '<div class="text-[11px] font-medium text-amber-700 bg-amber-100 px-2 py-1 rounded mb-2">Answers &amp; rationales redacted until submission.</div>'
      : '';
    containerEl.innerHTML = `${note}<img src="${dataUrl}" alt="PDF Page ${pageNum}" class="max-w-full h-auto rounded" />`;
  } catch (err) {
    containerEl.innerHTML = `<div class="p-4 text-xs text-red-600">Failed to render page ${pageNum}: ${escapeHtml(err.message)}</div>`;
  }
}

async function getPdfPageDataUrl(pageNum, redactAnswers = false) {
  const cacheKey = `${pageNum}_${redactAnswers ? 'redacted' : 'full'}`;
  if (state.pageImgCache[cacheKey]) return state.pageImgCache[cacheKey];
  if (!state.pdfDoc || !pageNum) return null;
  const page = await state.pdfDoc.getPage(pageNum);
  const viewport = page.getViewport({ scale: 1.5 });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d');
  await page.render({ canvasContext: ctx, viewport }).promise;

  if (redactAnswers) {
    try {
      const textContent = await page.getTextContent();
      const pageH = page.getViewport({ scale: 1.0 }).height;
      let cutoffPdfY = null;
      for (const item of textContent.items) {
        if (/Correct\s*Answer\s*:|Rationale\s*:/i.test(item.str || '')) {
          const y = item.transform ? item.transform[5] : null;
          if (y !== null && (cutoffPdfY === null || y > cutoffPdfY)) {
            cutoffPdfY = y;
          }
        }
      }
      if (cutoffPdfY !== null) {
        const maskTop = Math.max(0, Math.floor((pageH - cutoffPdfY - 6) * 1.5));
        ctx.fillStyle = '#0d0f12';
        ctx.fillRect(0, maskTop, canvas.width, canvas.height - maskTop);
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 18px Inter, sans-serif';
        ctx.fillText('Answer & rationale hidden until submission', 28, Math.min(canvas.height - 20, maskTop + 36));
      }
    } catch (e) {}
  }

  const url = canvas.toDataURL('image/png');
  state.pageImgCache[cacheKey] = url;
  return url;
}

async function pageHasVisualGraphic(page) {
  try {
    const ops = await page.getOperatorList();
    const fns = ops.fnArray || [];
    let imgOps = 0;
    let pathOps = 0;
    for (let i = 0; i < fns.length; i++) {
      if (fns[i] === pdfjsLib.OPS.paintImageXObject || fns[i] === pdfjsLib.OPS.paintInlineImageXObject) {
        imgOps++;
      } else if (fns[i] === pdfjsLib.OPS.constructPath) {
        pathOps++;
      }
    }
    return imgOps > 0 || pathOps > 18;
  } catch (e) {
    return false;
  }
}

function fixPdfWordGaps(str) {
  return String(str || '')
    .replace(/\bSA\s+T\b/g, 'SAT')
    .replace(/\bT\s+est\b/g, 'Test')
    .replace(/\bMar\s+ta\b/g, 'Marta')
    .replace(/\bMediterr\s+anean\b/g, 'Mediterranean')
    .replace(/\brepor\s+ted\b/g, 'reported')
    .replace(/\bpar\s+tly\b/g, 'partly')
    .replace(/\binver\s+tebr\s+ates?\b/gi, (m) => m.replace(/\s+/g, ''))
    .replace(/\bver\s+tebr\s+ates?\b/gi, (m) => m.replace(/\s+/g, ''))
    .replace(/\buncer\s+tainty\b/g, 'uncertainty')
    .replace(/\s+’\s+/g, "'")
    .replace(/\s+'\s*/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function cropDiagramFromPage(page, yTopPdf, yBottomPdf) {
  const scale = 2.0;
  const viewport = page.getViewport({ scale });
  const offscreen = document.createElement('canvas');
  offscreen.width = viewport.width;
  offscreen.height = viewport.height;
  const ctx = offscreen.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, offscreen.width, offscreen.height);
  await page.render({ canvasContext: ctx, viewport }).promise;

  const pageHeightPdf = page.getViewport({ scale: 1.0 }).height;
  let startY = Math.max(0, Math.floor((pageHeightPdf - yTopPdf) * scale));
  let endY = Math.min(offscreen.height, Math.ceil((pageHeightPdf - yBottomPdf) * scale));
  if (endY - startY < 30) {
    startY = Math.floor(offscreen.height * 0.1);
    endY = Math.floor(offscreen.height * 0.72);
  }

  const regionH = endY - startY;
  const imgData = ctx.getImageData(0, startY, offscreen.width, regionH);
  const data = imgData.data;

  let minX = offscreen.width, maxX = 0, minY = regionH, maxY = 0;
  let nonWhiteCount = 0;
  for (let y = 0; y < regionH; y += 2) {
    for (let x = 0; x < offscreen.width; x += 2) {
      const i = (y * offscreen.width + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (r < 245 || g < 245 || b < 245) {
        nonWhiteCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (nonWhiteCount < 120 || maxX <= minX || maxY <= minY) return null;

  const pad = 16;
  const cx = Math.max(0, minX - pad);
  const cy = Math.max(0, startY + minY - pad);
  const cw = Math.min(offscreen.width - cx, (maxX - minX) + pad * 2);
  const ch = Math.min(offscreen.height - cy, (maxY - minY) + pad * 2);

  if (cw < 40 || ch < 40) return null;

  const crop = document.createElement('canvas');
  crop.width = cw;
  crop.height = ch;
  crop.getContext('2d').drawImage(offscreen, cx, cy, cw, ch, 0, 0, cw, ch);
  return crop.toDataURL('image/png');
}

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
  progLabel.textContent = `Loading ${file.name}...`;

  try {
    const buf = await file.arrayBuffer();
    const pdfDoc = await pdfjsLib.getDocument({ data: buf }).promise;
    const extracted = [];
    const isEnglishFile = /(?:eng|rw|reading|writing)/i.test(file.name);

    let combinedText = '';
    const pageHeights = {};
    let fallbackPagesCount = 0;

    for (let p = 1; p <= pdfDoc.numPages; p++) {
      const pct = Math.round((p / pdfDoc.numPages) * 100);
      progBar.style.width = `${pct}%`;
      progPct.textContent = `${pct}%`;
      progLabel.textContent = `Analyzing page ${p} of ${pdfDoc.numPages}...`;

      const page = await pdfDoc.getPage(p);
      pageHeights[p] = page.getViewport({ scale: 1.0 }).height;
      const content = await page.getTextContent();
      const pageStr = content.items.map(it => it.str + (it.hasEOL ? '\n' : ' ')).join('').replace(/[ \t]+/g, ' ');
      const cleanedPage = pageStr
        .replace(/Bluhelper 2\.0[^\n]*Page \d+ of \d+/gi, ' ')
        .replace(/Q\s*u\s*e\s*s\s*t\s*i\s*o\s*n\s*I\s*D\s*:/gi, 'Question ID:');
      if (!/Question\s*ID\s*:/i.test(cleanedPage)) {
        fallbackPagesCount++;
      }
      combinedText += `\n[[PAGE:${p}]]\n${cleanedPage}\n`;
    }

    // FIX: Track the EXACT page number where each Question ID actually appears (fixes the Page 2 -> Page 3 off-by-one bug)
    const blockMatches = [...combinedText.matchAll(/Question\s*ID\s*:\s*/gi)];
    for (let bi = 0; bi < blockMatches.length; bi++) {
      const startIdx = blockMatches[bi].index + blockMatches[bi][0].length;
      const endIdx = bi + 1 < blockMatches.length ? blockMatches[bi + 1].index : combinedText.length;
      const rawWithMarkers = combinedText.slice(startIdx, endIdx);

      // Look backwards from THIS Question ID to find the most recent [[PAGE:x]] marker
      const beforeThisId = combinedText.slice(0, blockMatches[bi].index);
      const prevMarkers = [...beforeThisId.matchAll(/\[\[PAGE:(\d+)\]\]/g)];
      const pNum = prevMarkers.length > 0 ? Number(prevMarkers[prevMarkers.length - 1][1]) : 1;

      const normalizedRaw = fixPdfWordGaps(
        rawWithMarkers
          .replace(/\[\[PAGE:\d+\]\]/g, ' ')
          .replace(/Bluhelper 2\.0[^\n]*?(?:Page \d+ of \d+|\|\s*Page \d+)/gi, ' ')
          .replace(/Synthetic Original Content\s*\|\s*Page \d+ of \d+/gi, ' ')
      );

      const idMatch = normalizedRaw.match(/^([A-Za-z0-9]{8}|[A-Za-z0-9\-_]+)/);
      const id = idMatch ? idMatch[1] : `Q-${bi + 1}`;
      const ansMatch = normalizedRaw.match(/Correct\s*Answer\s*:\s*([A-D0-9.\-\/]+)/i);
      const ratMatch = normalizedRaw.match(/Rationale\s*:\s*([\s\S]*)$/i);

      const headerChunk = normalizedRaw.split(/\bQuestion\b/i)[0] || '';
      const diffMatch = headerChunk.match(/\b(Easy|Medium|Hard)\b/i) || normalizedRaw.slice(0, 180).match(/\b(Easy|Medium|Hard)\b/i);
      const difficulty = diffMatch
        ? diffMatch[1].charAt(0).toUpperCase() + diffMatch[1].slice(1).toLowerCase()
        : 'Medium';

      let testName = isEnglishFile ? 'Reading and Writing' : 'Math';
      if (/Reading\s+and\s+Writing/i.test(headerChunk)) testName = 'Reading and Writing';
      else if (/\bMath\b/i.test(headerChunk)) testName = 'Math';

      const knownDomains = ['Information and Ideas', 'Craft and Structure', 'Expression of Ideas', 'Standard English Conventions', 'Algebra', 'Advanced Math', 'Problem-Solving and Data Analysis', 'Geometry and Trigonometry', 'Geometry', 'Functions', 'Data Analysis', 'Problem Solving'];
      let parsedDomain = testName;
      for (const dom of knownDomains) {
        if (headerChunk.toLowerCase().includes(dom.toLowerCase())) {
          parsedDomain = dom;
          break;
        }
      }
      let parsedSkill = 'Extracted Question';
      if (parsedDomain !== testName && diffMatch) {
        const afterDom = headerChunk.slice(headerChunk.toLowerCase().indexOf(parsedDomain.toLowerCase()) + parsedDomain.length);
        const beforeDiff = afterDom.split(new RegExp(`\\b${diffMatch[1]}\\b`, 'i'))[0].trim();
        if (beforeDiff && beforeDiff.length < 80) parsedSkill = fixPdfWordGaps(beforeDiff);
      }

      let body = normalizedRaw.replace(/^[\s\S]*?\bQuestion\b\s*/i, '').trim();
      const promptSplit = body.split(/\bAnswer\b(?=\s+[A-D][\.\)]|\s*$)|\bCorrect\s*Answer\s*:|\bRationale\s*:/i);
      const promptText = fixPdfWordGaps(promptSplit[0] || body);
      const isEnglishQ = isEnglishFile || /reading|writing|english/i.test(testName) || /which choice|based on the text|completes the text/i.test(promptText);

      // Initialize qType cleanly (defaults to MCQ for English, SPR for Math unless choices found)
      let qType = isEnglishQ ? 'MCQ' : 'SPR';

      const choices = {};
      const correctAnsIdx = body.search(/\bCorrect\s*Answer\s*:/i);
      const beforeCorrectAns = correctAnsIdx !== -1 ? body.slice(0, correctAnsIdx) : body;
      const answerMarkerMatch = beforeCorrectAns.match(/\bAnswer\b\s*/);
      const choicesSource = answerMarkerMatch
        ? beforeCorrectAns.slice(answerMarkerMatch.index + answerMarkerMatch[0].length).replace(/\s+/g, ' ').trim()
        : '';

      let mA = choicesSource.match(/(?:^|\s)A[\.\)]\s*([\s\S]*?)(?=(?:\s)B[\.\)]\s)/);
      let mB = choicesSource.match(/(?:^|\s)B[\.\)]\s*([\s\S]*?)(?=(?:\s)C[\.\)]\s)/);
      let mC = choicesSource.match(/(?:^|\s)C[\.\)]\s*([\s\S]*?)(?=(?:\s)D[\.\)]\s)/);
      let mD = choicesSource.match(/(?:^|\s)D[\.\)]\s*([\s\S]*?)$/);

      if (!(mA && mB && mC && mD) && choicesSource) {
        const p2 = choicesSource.match(/(?:^|\s)A\s*[\.\):]\s*([\s\S]+?)\s+B\s*[\.\):]\s*([\s\S]+?)\s+C\s*[\.\):]\s*([\s\S]+?)\s+D\s*[\.\):]\s*([\s\S]+)$/);
        if (p2) {
          mA = [null, p2[1]];
          mB = [null, p2[2]];
          mC = [null, p2[3]];
          mD = [null, p2[4]];
        }
      }

      if (mA && mB && mC && mD) {
        qType = 'MCQ';
        choices.A = fixPdfWordGaps(mA[1]);
        choices.B = fixPdfWordGaps(mB[1]);
        choices.C = fixPdfWordGaps(mC[1]);
        choices.D = fixPdfWordGaps(mD[1]);
      }

      const truncatedEquation = /\b(?:function|equation|expression|inequality)\s+[a-zA-Z]?\s*,|\bincreases\s+by\s+(?:for\s+)?every\s+increase\s+of\s+(?:by\s+)?(?=[.,?])|\bvalue\s+of\s+(?=[.,?])|\bis\s+given\s+by\s+(?=[.,?])/i.test(promptText);
      const needsDiagram = /\b(graph|table|diagram|figure|chart|bar\s+graph|scatterplot|coordinate\s+plane|triangle\s+shown|data\s+from\s+the\s+(?:graph|table))\b/i.test(promptText);
      let diagramDataUrl = null;
      let hasMissingFormula = false;

      try {
        const page = await pdfDoc.getPage(pNum);
        const hasGraphic = await pageHasVisualGraphic(page);
        if (needsDiagram && hasGraphic) {
          const pageH = pageHeights[pNum] || page.getViewport({ scale: 1.0 }).height;
          diagramDataUrl = await cropDiagramFromPage(page, pageH * 0.9, pageH * 0.15);
        } else if (truncatedEquation && hasGraphic) {
          hasMissingFormula = true;
        }
      } catch (cropErr) {}

      let ocrText = '';
      const needsOcr = (!promptText || promptText.length < 15 || truncatedEquation || (needsDiagram && !diagramDataUrl));
      if (needsOcr && window.Tesseract && false) {
        try {
          progLabel.textContent = `Running OCR on ${id} (Page ${pNum})...`;
          const pageDataUrl = await getPdfPageDataUrl(pNum);
          if (pageDataUrl) {
            const ocrRes = await Tesseract.recognize(pageDataUrl, 'eng');
            ocrText = fixPdfWordGaps((ocrRes && ocrRes.data && ocrRes.data.text) || '');
          }
        } catch (ocrErr) {}
      }

      const finalPrompt = (promptText && !truncatedEquation)
        ? promptText
        : (ocrText ? `${promptText ? promptText + ' ' : ''}[OCR: ${ocrText}]` : (promptText || `Question ${id}`));

      extracted.push({
        id,
        program: testName,
        domain: parsedDomain,
        skill: needsDiagram ? 'Diagram / Visual Analysis' : hasMissingFormula ? 'Function / Equation (Graphic)' : parsedSkill,
        difficulty,
        type: qType,
        pageNum: pNum,
        prompt: finalPrompt,
        visualHtml: '',
        diagramDataUrl,
        hasMissingFormula,
        choices,
        answer: ansMatch ? ansMatch[1].trim() : '',
        rationale: ratMatch ? fixPdfWordGaps(ratMatch[1]) : 'No rationale extracted.',
        source: `Local PDF: ${file.name} (Page ${pNum})`
      });
    }

    if (extracted.length === 0) {
      throw new Error('No "Question ID:" markers were detected in this PDF.');
    }

    progWrap.classList.add('hidden');
    const msg = fallbackPagesCount > 0
      ? `Parsed ${extracted.length} questions (${fallbackPagesCount} fallback page${fallbackPagesCount === 1 ? '' : 's'}) from ${file.name}`
      : `Parsed ${extracted.length} questions (0 fallback pages) from ${file.name}`;
    showToast(msg, 'success');
    launchDeck(extracted, pdfDoc);
  } catch (err) {
    progWrap.classList.add('hidden');
    alertEl.textContent = `Could not parse PDF: ${err.message}. Verify the file is not corrupted or encrypted. The 6-question synthetic sample deck remains available.`;
    alertEl.classList.remove('hidden');
  }
}
