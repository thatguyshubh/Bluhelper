let state = {
  deck: [],
  sourceName: "Sample Deck",
  isPdfMode: false,
  pdfDoc: null,
  idx: 0,
  answers: {},
  eliminated: {},
  marked: {},
  timerSec: 15 * 60,
  timerId: null,
  timerHidden: false,
  diagnostics: []
};

const $ = (id) => document.getElementById(id);

function showView(name) {
  $("viewLanding").classList.toggle("hidden", name !== "landing");
  $("viewExam").classList.toggle("hidden", name !== "exam");
  $("viewReview").classList.toggle("hidden", name !== "review");
  $("examFooter").classList.toggle("hidden", name !== "exam");
  $("timerBox").classList.toggle("hidden", name !== "exam");
  $("btnHome").classList.toggle("hidden", name === "landing");
  $("btnDiag").classList.toggle("hidden", name === "landing");
}

function startTimer() {
  if (state.timerId) clearInterval(state.timerId);
  state.timerSec = 15 * 60;
  updateTimerDisplay();
  state.timerId = setInterval(() => {
    if (state.timerSec > 0) state.timerSec--;
    updateTimerDisplay();
  }, 1000);
}

function updateTimerDisplay() {
  if (state.timerHidden) {
    $("timerText").textContent = "••:••";
    return;
  }
  const m = String(Math.floor(state.timerSec / 60)).padStart(2, "0");
  const s = String(state.timerSec % 60).padStart(2, "0");
  $("timerText").textContent = `${m}:${s}`;
}

function launchDeck(deck, sourceName, isPdfMode = false, pdfDoc = null, diagnostics = []) {
  state.deck = deck;
  state.sourceName = sourceName;
  state.isPdfMode = isPdfMode;
  state.pdfDoc = pdfDoc;
  state.idx = 0;
  state.answers = {};
  state.eliminated = {};
  state.marked = {};
  state.diagnostics = diagnostics.length ? diagnostics : deck.map((q) => ({
    id: q.id,
    category: q.category || "text",
    mode: q.visualSvg || q.visualTable ? "Verified embedded visual" : "Text-only"
  }));
  $("modeLabel").textContent = `Source: ${sourceName} • Local-only`;
  showView("exam");
  startTimer();
  renderQuestion();
}

function renderQuestion() {
  const q = state.deck[state.idx];
  $("qBadgeId").textContent = `Question ${state.idx + 1} of ${state.deck.length} (${q.id})`;
  const typeLabel = q.type === "spr" ? "Numeric Response" : "Multiple Choice";
  const badgeEl = $("qBadgeType");
  badgeEl.textContent = q.category === "diagram" ? `${typeLabel} • Diagram` : q.category === "table" ? `${typeLabel} • Table` : typeLabel;
  badgeEl.className = "badge " + (q.category === "diagram" ? "diagram" : q.category === "table" ? "table" : "");

  $("qStem").textContent = q.prompt;
  if ($("inlineFeedback")) $("inlineFeedback").innerHTML = "";

  const vis = $("qVisual");
  if (q.visualSvg) {
    vis.innerHTML = q.visualSvg;
    vis.classList.remove("hidden");
  } else if (q.visualTable) {
    vis.innerHTML = q.visualTable;
    vis.classList.remove("hidden");
  } else if (state.isPdfMode && q.pageNum) {
    vis.classList.remove("hidden");
    vis.innerHTML = `<div style="font-size:0.8rem;color:#475569;margin-bottom:0.4rem;">Rendered PDF Page ${q.pageNum} (Explicit Fallback — preserves diagram/table layout)</div><div id="inlinePdfCanvas"></div>`;
    renderPdfPageToCanvas(q.pageNum, $("inlinePdfCanvas"));
  } else {
    vis.classList.add("hidden");
    vis.innerHTML = "";
  }

  $("markBtn").textContent = state.marked[q.id] ? "Unmark Review" : "Mark for Review";

  const ansArea = $("answerArea");
  ansArea.innerHTML = "";
  if (q.type === "mcq" && q.choices) {
    const elimSet = state.eliminated[q.id] || {};
    Object.entries(q.choices).forEach(([letter, text]) => {
      const row = document.createElement("div");
      row.className = "choice-row";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice-btn" + (state.answers[q.id] === letter ? " selected" : "") + (elimSet[letter] ? " eliminated" : "");
      btn.innerHTML = `<span class="choice-letter">${letter}</span><span>${text}</span>`;
      btn.onclick = () => {
        state.answers[q.id] = letter;
        renderQuestion();
      };
      const eBtn = document.createElement("button");
      eBtn.type = "button";
      eBtn.className = "elim-btn";
      eBtn.textContent = elimSet[letter] ? "Undo" : "ABC";
      eBtn.title = "Eliminate choice";
      eBtn.onclick = () => {
        state.eliminated[q.id] = { ...elimSet, [letter]: !elimSet[letter] };
        renderQuestion();
      };
      row.appendChild(btn);
      row.appendChild(eBtn);
      ansArea.appendChild(row);
    });
  } else {
    const label = document.createElement("label");
    label.textContent = "Enter numeric response (e.g. 19 or 60):";
    label.style.fontSize = "0.9rem";
    label.style.display = "block";
    const input = document.createElement("input");
    input.type = "text";
    input.className = "spr-input";
    input.value = state.answers[q.id] || "";
    input.placeholder = "Type answer...";
    input.oninput = (e) => {
      state.answers[q.id] = e.target.value.trim();
      renderDots();
    };
    ansArea.appendChild(label);
    ansArea.appendChild(input);
  }

  const wrap = $("pdfPageToggleWrap");
  wrap.classList.toggle("hidden", !(state.isPdfMode && q.pageNum));
  if (state.isPdfMode && q.pageNum && $("btnToggleFullPage")) {
    $("btnToggleFullPage").textContent = `View Original PDF Page (Page ${q.pageNum})`;
  }
  $("fullPagePreview").classList.add("hidden");

  $("btnPrev").disabled = state.idx === 0;
  $("btnNext").disabled = state.idx === state.deck.length - 1;
  renderDots();
}

function renderDots() {
  const dots = $("navDots");
  dots.innerHTML = "";
  state.deck.forEach((q, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "dot" + (i === state.idx ? " active" : "") + (state.answers[q.id] ? " answered" : "");
    b.textContent = String(i + 1) + (state.marked[q.id] ? "*" : "");
    b.onclick = () => { state.idx = i; renderQuestion(); };
    dots.appendChild(b);
  });
}

function submitTest() {
  if (state.timerId) clearInterval(state.timerId);
  let correctCount = 0;
  const list = $("reviewList");
  list.innerHTML = "";

  state.deck.forEach((q, i) => {
    const userAns = (state.answers[q.id] || "").trim();
    const expected = (q.answer || "").trim();
    const isCorrect = expected && userAns.toLowerCase() === expected.toLowerCase();
    if (isCorrect) correctCount++;

    const div = document.createElement("div");
    div.className = "review-item " + (isCorrect ? "correct" : "wrong");
    div.innerHTML = `
      <div style="display:flex; justify-content:space-between; margin-bottom:0.35rem;">
        <strong>Q${i + 1} (${q.id}) — ${q.domain || "General"}</strong>
        <span style="font-weight:700; color:${isCorrect ? "var(--success)" : "var(--error)"}">
          ${isCorrect ? "CORRECT" : "INCORRECT / UNANSWERED"}
        </span>
      </div>
      <p style="margin-bottom:0.4rem; color:var(--text);">${q.prompt}</p>
      <p style="font-size:0.88rem; margin-bottom:0.25rem;">
        <strong>Your answer:</strong> ${userAns || "(blank)"} &nbsp;|&nbsp;
        <strong>Correct answer:</strong> ${expected || "(not parsed — check PDF fallback)"}
      </p>
      <p style="font-size:0.86rem; color:var(--muted); margin-bottom:0;">
        <strong>Rationale:</strong> ${q.rationale || "Open the PDF page fallback to verify."}
      </p>
    `;
    list.appendChild(div);
  });

  const pct = Math.round((correctCount / state.deck.length) * 100);
  $("scoreSummary").textContent = `Score: ${correctCount} / ${state.deck.length} (${pct}%) • Source: ${state.sourceName}`;
  showView("review");
}

// Event bindings
$("btnStartSample").onclick = () => launchDeck(SAMPLE_DECK, "Synthetic Sample Deck (6 Qs)", false, null);
$("btnHome").onclick = () => { if (state.timerId) clearInterval(state.timerId); showView("landing"); };
$("btnBackHome").onclick = () => showView("landing");
$("btnRetake").onclick = () => launchDeck(state.deck, state.sourceName, state.isPdfMode, state.pdfDoc, state.diagnostics);
$("btnPrev").onclick = () => { if (state.idx > 0) { state.idx--; renderQuestion(); } };
$("btnNext").onclick = () => { if (state.idx < state.deck.length - 1) { state.idx++; renderQuestion(); } };
$("btnSubmit").onclick = submitTest;

$("btnCheckAnswer").onclick = () => {
  const q = state.deck[state.idx];
  const userAns = (state.answers[q.id] || "").trim();
  const expected = (q.answer || "").trim();
  const fb = $("inlineFeedback");
  if (!userAns) {
    fb.innerHTML = `<div class="alert warn">Enter or select an answer first.</div>`;
  } else if (!expected) {
    fb.innerHTML = `<div class="alert warn">No answer key parsed for this item—check the rendered PDF page fallback.</div>`;
  } else if (userAns.toLowerCase() === expected.toLowerCase()) {
    fb.innerHTML = `<div class="alert success"><strong>Correct!</strong> ${q.rationale || ""}</div>`;
  } else {
    fb.innerHTML = `<div class="alert error"><strong>Incorrect.</strong> Got <code>${userAns}</code>, expected <code>${expected}</code>. ${q.rationale || ""}</div>`;
  }
};
$("btnClearAnswer").onclick = () => {
  const q = state.deck[state.idx];
  delete state.answers[q.id];
  $("inlineFeedback").innerHTML = "";
  renderQuestion();
};

$("markBtn").onclick = () => {
  const id = state.deck[state.idx].id;
  state.marked[id] = !state.marked[id];
  renderQuestion();
};
$("toggleTimerBtn").onclick = () => {
  state.timerHidden = !state.timerHidden;
  $("toggleTimerBtn").textContent = state.timerHidden ? "Show" : "Hide";
  updateTimerDisplay();
};
$("btnToggleFullPage").onclick = () => {
  const box = $("fullPagePreview");
  const q = state.deck[state.idx];
  if (box.classList.contains("hidden")) {
    box.classList.remove("hidden");
    renderPdfPageToCanvas(q.pageNum, box);
  } else {
    box.classList.add("hidden");
  }
};

// Modals
$("btnRef").onclick = () => $("refModal").classList.remove("hidden");
$("closeRef").onclick = () => $("refModal").classList.add("hidden");
$("btnDiag").onclick = () => {
  const rows = state.diagnostics.map((d) =>
    `<tr><td>${d.id}</td><td>${d.category}</td><td>${d.mode}</td></tr>`
  ).join("");
  $("diagContent").innerHTML = `
    <p style="font-size:0.86rem;color:var(--muted);margin-bottom:0.5rem;">
      Total items: <strong>${state.diagnostics.length}</strong> |
      Diagrams/Tables: <strong>${state.diagnostics.filter((d) => d.category !== "text").length}</strong>
    </p>
    <table class="diag-table">
      <thead><tr><th>ID</th><th>Category</th><th>Rendering Mode</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  $("diagModal").classList.remove("hidden");
};
$("closeDiag").onclick = () => $("diagModal").classList.add("hidden");

// Drag & drop PDF input
const dz = $("dropzone");
const pi = $("pdfInput");
dz.onclick = () => pi.click();
pi.onchange = (e) => { if (e.target.files[0]) handlePdfFile(e.target.files[0]); };
dz.ondragover = (e) => { e.preventDefault(); dz.style.background = "#dbeafe"; };
dz.ondragleave = () => { dz.style.background = "#eff6ff"; };
dz.ondrop = (e) => {
  e.preventDefault();
  dz.style.background = "#eff6ff";
  if (e.dataTransfer.files[0]) handlePdfFile(e.dataTransfer.files[0]);
};
