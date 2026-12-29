if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

async function renderPdfPageToCanvas(pageNum, containerEl) {
  containerEl.innerHTML = "";
  if (!state.pdfDoc) return;
  try {
    const page = await state.pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.25 });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext("2d");
    await page.render({ canvasContext: ctx, viewport }).promise;
    containerEl.appendChild(canvas);
  } catch (err) {
    containerEl.innerHTML = `<div class="fallback-note">Could not render page ${pageNum}: ${err.message}</div>`;
  }
}

async function handlePdfFile(file) {
  const status = $("importStatus");
  status.innerHTML = `<div class="alert warn">Processing <strong>${file.name}</strong> locally...</div>`;
  if (!file.name.toLowerCase().endsWith(".pdf")) {
    status.innerHTML = `<div class="alert error"><strong>Unsupported file type:</strong> "${file.name}" is not a PDF. Sample mode remains available above.</div>`;
    return;
  }
  if (!window.pdfjsLib) {
    status.innerHTML = `<div class="alert error"><strong>PDF.js unavailable:</strong> Could not load the PDF library. You can still use the 6-question synthetic sample deck above.</div>`;
    return;
  }
  try {
    const buffer = await file.arrayBuffer();
    const pdfDoc = await pdfjsLib.getDocument({ data: buffer }).promise;
    const parsed = [];
    const diagnostics = [];

    for (let p = 1; p <= pdfDoc.numPages; p++) {
      const page = await pdfDoc.getPage(p);
      const content = await page.getTextContent();
      const fullText = content.items.map((item) => item.str).join(" ");
      const blocks = fullText.split(/Question ID:\s*/i).slice(1);

      if (blocks.length === 0) {
        parsed.push({
          id: `PAGE-${p}`,
          domain: "PDF Fallback",
          type: "spr",
          category: "diagram",
          pageNum: p,
          prompt: `No structured "Question ID:" marker found on page ${p}. Showing full rendered page as an explicit fallback so no content is silently dropped.`,
          answer: "",
          rationale: "Fallback page view."
        });
        diagnostics.push({ id: `PAGE-${p}`, category: "fallback", mode: `Full-page canvas render (page ${p})` });
        continue;
      }

      blocks.forEach((raw, bi) => {
        const normalized = raw
          .replace(/Bluhelper 2\.0[^\n]*?(?:Page \d+ of \d+|\|\s*Page \d+)/gi, " ")
          .replace(/Synthetic Original Content\s*\|\s*Page \d+ of \d+/gi, " ")
          .replace(/\s+/g, " ")
          .trim();

        const idMatch = normalized.match(/^([A-Za-z0-9\-_]+)/);
        const id = idMatch ? idMatch[1] : `P${p}-Q${bi + 1}`;

        let body = normalized.replace(/Assessment[\s\S]*?\bQuestion\b\s*/i, "");
        body = body
          .replace(/^[A-Za-z0-9\-_]+(?:\s*\|\s*[^|]+){1,6}/i, "")
          .replace(/^[A-Za-z0-9\-_]+\s+(?=\S)/, "")
          .trim();

        const ansMatch = normalized.match(/Correct\s*Answer\s*:\s*([A-D0-9.\-\/]+)/i);
        const ratMatch = normalized.match(/Rationale\s*:\s*(.*)$/i);
        const hasDiagramWord = /triangle|diagram|grid|graph|slope|shown below|coordinate/i.test(body);
        const hasTableWord = /table shows|number of students|books read/i.test(body);

        // Slice strictly before "Correct Answer:" first so rationale text cannot hijack parsing
        const preCorrectSlice = body.split(/\bCorrect\s*Answer\s*:/i)[0] || body;
        const [promptPart] = preCorrectSlice.split(/\bAnswer\b(?=\s+[A-D]\.|\s*$)/i);
        const cleanPrompt = (promptPart || preCorrectSlice).trim();

        let choices = null;
        // Case-sensitive A. / B. / C. / D. matching strictly inside preCorrectSlice
        const choicesMatch = preCorrectSlice.match(
          /\bA\.\s*([\s\S]*?)\s+\bB\.\s*([\s\S]*?)\s+\bC\.\s*([\s\S]*?)\s+\bD\.\s*([\s\S]*?)$/
        );
        const isEnglish = /reading\s*(?:&|and)\s*writing|english/i.test(normalized);
        let type = isEnglish ? "mcq" : "spr";
        if (choicesMatch) {
          type = "mcq";
          choices = {
            A: choicesMatch[1].trim(),
            B: choicesMatch[2].trim(),
            C: choicesMatch[3].trim(),
            D: choicesMatch[4].trim()
          };
        } else if (/which choice|which of the following/i.test(cleanPrompt)) {
          type = "mcq";
        }

        const category = hasDiagramWord ? "diagram" : hasTableWord ? "table" : "text";
        parsed.push({
          id,
          domain: isEnglish ? "Reading & Writing" : "Imported PDF",
          type,
          category,
          pageNum: p,
          prompt: cleanPrompt || `Question ${id} (see rendered PDF page ${p} below)`,
          choices,
          answer: ansMatch ? ansMatch[1].trim() : "",
          rationale: ratMatch ? ratMatch[1].trim() : "See rendered PDF page."
        });
        diagnostics.push({
          id,
          category,
          mode: category === "text" ? "Text + optional full-page fallback" : `Full-page canvas fallback (page ${p})`
        });
      });
    }

    status.innerHTML = `<div class="alert success">Parsed <strong>${parsed.length}</strong> question(s) from <strong>${file.name}</strong> across ${pdfDoc.numPages} page(s). Launching exam...</div>`;
    setTimeout(() => launchDeck(parsed, file.name, true, pdfDoc, diagnostics), 500);
  } catch (err) {
    status.innerHTML = `<div class="alert error"><strong>Malformed or unsupported PDF:</strong> Could not parse "${file.name}". Details: ${err.message}. No content was silently dropped — use the 6-question sample deck above.</div>`;
  }
}
