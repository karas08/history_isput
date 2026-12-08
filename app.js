(function () {
  const STORAGE_KEY = "istoriya_ukrainy_test_progress_v2";
  const LEGACY_STORAGE_KEY = "istoriya_ukrainy_test_progress_v1";
  const MISTAKES_STORAGE_KEY = "istoriya_ukrainy_mistakes_v1";
  const letters = ["А", "Б", "В", "Г"];

  let allQuestions = Array.isArray(window.QUESTIONS_DATA) ? [...window.QUESTIONS_DATA] : [];
  let visibleQuestions = [...allQuestions];
  let currentFilter = "all";
  let searchQuery = "";
  let userAnswers = loadProgress();
  let mistakeQuestionIds = loadMistakes();
  let examQuestions = [];
  let examKind = "standard";
  let examEndsAt = 0;
  let examFinished = false;
  let reviewMistakesOnly = false;
  let examTimerId = null;

  const totalEl = document.getElementById("totalQuestionsCount");
  const answeredEl = document.getElementById("answeredCount");
  const progressBarEl = document.getElementById("progressBar");
  const containerEl = document.getElementById("questionsContainer");
  const searchInputEl = document.getElementById("searchInput");
  const shuffleBtnEl = document.getElementById("shuffleBtn");
  const resetAllBtnEl = document.getElementById("resetAllBtn");
  const filterBtns = document.querySelectorAll(".filter-btn");
  const examSizeEl = document.getElementById("examSize");
  const examTimerEl = document.getElementById("examTimer");
  const examStatusEl = document.getElementById("examStatus");
  const finishExamBtn = document.getElementById("finishExamBtn");
  const examPanelEl = document.getElementById("examPanel");
  const controlsPanelEl = document.querySelector(".controls-panel");
  const examSummaryEl = document.getElementById("examSummary");
  const reviewMistakesBtn = document.getElementById("reviewMistakesBtn");
  const mistakesModeBtn = document.getElementById("mistakesModeBtn");
  const mistakeCountEl = document.getElementById("mistakeCount");
  const examTitleEl = document.getElementById("examTitle");
  const examDescriptionEl = document.getElementById("examDescription");
  const examSizeLabelEl = document.getElementById("examSizeLabel");
  const allModeBtn = document.getElementById("allModeBtn");
  const examModeBtn = document.getElementById("examModeBtn");
  let currentView = "all";

  function setView(view) {
    currentView = view;
    examPanelEl.hidden = view === "all";
    controlsPanelEl.hidden = view !== "all";
    allModeBtn.classList.toggle("active", view === "all");
    examModeBtn.classList.toggle("active", view === "exam");
    mistakesModeBtn.classList.toggle("active", view === "mistakes");
    if (view === "all" && examQuestions.length) {
      clearInterval(examTimerId);
      examQuestions = [];
      examFinished = false;
      examTimerEl.textContent = "";
      finishExamBtn.hidden = true;
      examSummaryEl.hidden = true;
      reviewMistakesBtn.hidden = true;
      reviewMistakesOnly = false;
      examStatusEl.textContent = "Іспит залишено. Можна повернутися до всіх запитань або розпочати новий.";
    }
    applyFilters();
  }

  allModeBtn.addEventListener("click", () => setView("all"));
  examModeBtn.addEventListener("click", () => openExamMode("standard"));
  mistakesModeBtn.addEventListener("click", () => openExamMode("mistakes"));

  function openExamMode(kind) {
    if (examQuestions.length) clearInterval(examTimerId);
    examQuestions = [];
    examFinished = false;
    reviewMistakesOnly = false;
    examKind = kind;
    examSummaryEl.hidden = true;
    reviewMistakesBtn.hidden = true;
    finishExamBtn.hidden = true;
    examTimerEl.textContent = "";
    examTitleEl.textContent = kind === "mistakes" ? "Іспит з помилок" : "Іспит";
    examDescriptionEl.textContent = kind === "mistakes"
      ? `Завдання, на які ти раніше відповів неправильно. Час — 90 секунд на кожне. Збережено помилок: ${mistakeQuestionIds.size}.`
      : "Оберіть кількість завдань. Час: 60 хвилин для 40 або 90 хвилин для 60 завдань.";
    examSizeLabelEl.hidden = kind === "mistakes";
    examSizeEl.hidden = kind === "mistakes";
    document.getElementById("startExamBtn").textContent = kind === "mistakes" ? "Почати іспит з помилок" : "Почати іспит";
    document.getElementById("startExamBtn").disabled = kind === "mistakes" && mistakeQuestionIds.size === 0;
    examStatusEl.textContent = kind === "mistakes" && mistakeQuestionIds.size === 0
      ? "Поки немає збережених помилок. Спочатку перевір відповіді у тренажері або пройди звичайний іспит."
      : "";
    setView(kind === "mistakes" ? "mistakes" : "exam");
    renderQuestions();
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
      const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (!legacyRaw) return {};
      const legacy = JSON.parse(legacyRaw);
      const migrated = {};
      const migratedIds = new Set();
      allQuestions.forEach((q) => {
        if (q.legacyId === null) return;
        const legacyId = String(q.legacyId ?? q.id);
        if (!migratedIds.has(legacyId) && legacy[legacyId]) {
          migrated[answerKey(q)] = legacy[legacyId];
          migratedIds.add(legacyId);
        }
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    } catch (e) {
      return {};
    }
  }

  function loadMistakes() {
    try {
      const stored = JSON.parse(localStorage.getItem(MISTAKES_STORAGE_KEY) || "[]");
      return new Set(Array.isArray(stored) ? stored.map(String) : []);
    } catch (e) {
      return new Set();
    }
  }

  function saveMistakes() {
    try {
      localStorage.setItem(MISTAKES_STORAGE_KEY, JSON.stringify([...mistakeQuestionIds]));
    } catch (e) {
      // ignore storage errors
    }
    updateMistakeCount();
  }

  function updateMistakeCount() {
    mistakeCountEl.textContent = String(mistakeQuestionIds.size);
    if (examKind === "mistakes") {
      examDescriptionEl.textContent = `Завдання, на які ти раніше відповів неправильно. Час — 90 секунд на кожне. Збережено помилок: ${mistakeQuestionIds.size}.`;
      document.getElementById("startExamBtn").disabled = mistakeQuestionIds.size === 0;
      if (!examQuestions.length && mistakeQuestionIds.size === 0) {
        examStatusEl.textContent = "Поки немає збережених помилок. Спочатку перевір відповіді у тренажері або пройди звичайний іспит.";
      }
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(userAnswers));
    } catch (e) {
      // ignore storage quota errors
    }
    updateStats();
  }

  function answerKey(q) {
    return q.uid || q.id;
  }

  function isQuestionAnswered(q) {
    const ans = userAnswers[answerKey(q)];
    if (!ans) return false;
    if (q.type === "single") {
      return typeof ans.selectedIndex === "number";
    }
    if (q.type === "matching") {
      const pairs = ans.pairs || {};
      return q.left.length > 0 && q.left.every((item) => Boolean(pairs[item.key]));
    }
    return false;
  }

  function updateStats() {
    const total = allQuestions.length;
    const answered = allQuestions.filter(isQuestionAnswered).length;
    totalEl.textContent = String(total);
    answeredEl.textContent = String(answered);
    const pct = total > 0 ? Math.round((answered / total) * 100) : 0;
    progressBarEl.style.width = pct + "%";
  }

  function applyFilters() {
    const qLower = searchQuery.trim().toLowerCase();
    visibleQuestions = allQuestions.filter((q) => {
      if (currentFilter === "single" && q.type !== "single") return false;
      if (currentFilter === "matching" && q.type !== "matching") return false;
      if (currentFilter === "unanswered" && isQuestionAnswered(q)) return false;

      if (!qLower) return true;
      const idMatch = String(q.id).includes(qLower);
      const textMatch = (q.question || "").toLowerCase().includes(qLower);
      const optsMatch = Array.isArray(q.options) && q.options.some((o) => o.toLowerCase().includes(qLower));
      const matchTexts =
        q.type === "matching" &&
        ((q.left || []).some((l) => l.text.toLowerCase().includes(qLower)) ||
          (q.right || []).some((r) => r.text.toLowerCase().includes(qLower)));
      return idMatch || textMatch || optsMatch || matchTexts;
    });
    renderQuestions();
  }

  function renderSingleCard(q) {
    const card = document.createElement("article");
    card.className = "q-card";
    card.dataset.qid = answerKey(q);

    const ans = userAnswers[answerKey(q)] || {};
    const selectedIdx = typeof ans.selectedIndex === "number" ? ans.selectedIndex : null;
    const answerIdx = Number.isInteger(q.correctIndex) ? q.correctIndex : q.answerIndex;

    const optionsHtml = (q.options || [])
      .map((opt, idx) => {
        const letter = letters[idx] || String(idx + 1);
        const isSel = selectedIdx === idx;
        const resultClass = ans.checked && Number.isInteger(answerIdx)
          ? idx === answerIdx ? "is-correct" : isSel ? "is-wrong" : ""
          : "";
        return `
          <div class="option-item ${isSel ? "selected" : ""} ${resultClass}" data-idx="${idx}">
            <span class="option-letter">${letter}</span>
            <span>${escapeHtml(opt)}</span>
          </div>
        `;
      })
      .join("");

    card.innerHTML = `
      <div class="q-header">
        <span class="q-badge">Завдання №${q.id}</span>
        <span class="q-type-tag">Вибір однієї відповіді</span>
      </div>
      ${renderQuestionText(q)}
      <div class="options-list">${optionsHtml}</div>
      ${ans.checked ? renderExplanation(q) : ""}
      <div class="q-footer">
        <span>${ans.checked ? examFeedback(q, ans) : selectedIdx !== null ? "Обрано: " + (letters[selectedIdx] || "") : "Оберіть варіант"}</span>
        <div class="q-actions"><button class="btn btn-primary check-answer-btn" type="button" ${selectedIdx === null ? "disabled" : ""}>Відповісти</button><button class="clear-q-btn" type="button">Очистити</button></div>
      </div>
    `;

    card.querySelectorAll(".option-item").forEach((el) => {
      el.addEventListener("click", () => {
        const idx = Number(el.dataset.idx);
        userAnswers[answerKey(q)] = { selectedIndex: idx, checked: false };
        saveProgress();
        applyFilters();
      });
    });

    card.querySelector(".check-answer-btn").addEventListener("click", () => {
      if (!Number.isInteger(userAnswers[answerKey(q)]?.selectedIndex)) return;
      userAnswers[answerKey(q)] = { ...userAnswers[answerKey(q)], checked: true };
      saveProgress();
      rememberPracticeMistake(q, userAnswers[answerKey(q)]);
      applyFilters();
    });

    card.querySelector(".clear-q-btn").addEventListener("click", () => {
      delete userAnswers[answerKey(q)];
      saveProgress();
      applyFilters();
    });

    return card;
  }

  function renderMatchingCard(q) {
    const card = document.createElement("article");
    card.className = "q-card";
    card.dataset.qid = answerKey(q);

    const ans = userAnswers[answerKey(q)] || {};
    const pairs = ans.pairs || {};

    const rowsHtml = (q.left || [])
      .map((item) => {
        const currentVal = pairs[item.key] || "";
        const selectOpts = (q.right || [])
          .map((r) => {
            const selAttr = currentVal === r.key ? "selected" : "";
            return `<option value="${escapeHtml(r.key)}" ${selAttr}>${escapeHtml(r.key)}</option>`;
          })
          .join("");
        const rowResult = ans.checked && (q.correctPairs || q.answerPairs)
          ? currentVal === (q.correctPairs || q.answerPairs)[item.key] ? "is-correct" : "is-wrong"
          : "";
        return `
          <div class="match-row ${rowResult}">
            <div class="match-left"><strong>${escapeHtml(item.key)}.</strong> ${escapeHtml(item.text)}</div>
            <select class="match-select" data-left-key="${escapeHtml(item.key)}">
              <option value="">— Оберіть —</option>
              ${selectOpts}
            </select>
          </div>
        `;
      })
      .join("");

    const rightListHtml = (q.right || [])
      .map((r) => `<li><strong>${escapeHtml(r.key)}.</strong> ${escapeHtml(r.text)}</li>`)
      .join("");

    card.innerHTML = `
      <div class="q-header">
        <span class="q-badge">Завдання №${q.id}</span>
        <span class="q-type-tag">Встановлення відповідності</span>
      </div>
      <p class="q-text">${escapeHtml(q.question)}</p>
      <div class="matching-table">${rowsHtml}</div>
      <div class="match-right-ref">
        <strong>Варіанти для зіставлення (А–Д):</strong>
        <ul>${rightListHtml}</ul>
      </div>
      ${ans.checked ? renderExplanation(q) : ""}
      <div class="q-footer">
        <span>${ans.checked ? examFeedback(q, ans) : isQuestionAnswered(q) ? "Відповідність заповнено" : "Заповніть зіставлення"}</span>
        <div class="q-actions"><button class="btn btn-primary check-answer-btn" type="button" ${isQuestionAnswered(q) ? "" : "disabled"}>Відповісти</button><button class="clear-q-btn" type="button">Очистити</button></div>
      </div>
    `;

    card.querySelectorAll(".match-select").forEach((sel) => {
      sel.addEventListener("change", () => {
        const lKey = sel.dataset.leftKey;
        const nextPairs = { ...(userAnswers[answerKey(q)]?.pairs || {}) };
        if (sel.value) {
          nextPairs[lKey] = sel.value;
        } else {
          delete nextPairs[lKey];
        }
        userAnswers[answerKey(q)] = { pairs: nextPairs, checked: false };
        saveProgress();
        const complete = isQuestionAnswered(q);
        card.querySelector(".check-answer-btn").disabled = !complete;
        card.querySelector(".q-footer span").textContent = complete ? "Відповідність заповнено" : "Заповніть зіставлення";
        updateStats();
      });
    });

    card.querySelector(".check-answer-btn").addEventListener("click", () => {
      if (!isQuestionAnswered(q)) return;
      userAnswers[answerKey(q)] = { ...userAnswers[answerKey(q)], checked: true };
      saveProgress();
      rememberPracticeMistake(q, userAnswers[answerKey(q)]);
      applyFilters();
    });

    card.querySelector(".clear-q-btn").addEventListener("click", () => {
      delete userAnswers[answerKey(q)];
      saveProgress();
      applyFilters();
    });

    return card;
  }

  function renderQuestions() {
    containerEl.innerHTML = "";
    if (currentView !== "all" && !examQuestions.length) {
      containerEl.innerHTML = currentView === "mistakes"
        ? `<div class="empty-state">${mistakeQuestionIds.size ? "Натисни «Почати іспит з помилок», щоб повторити складні завдання." : "Поки що збережених помилок немає. Перевір відповіді у тренажері або пройди звичайний іспит, щоб зібрати питання для повторення."}</div>`
        : `<div class="empty-state">Оберіть кількість завдань і натисніть «Почати іспит».</div>`;
      return;
    }
    if (examQuestions.length) {
      const fragment = document.createDocumentFragment();
      const displayQuestions = reviewMistakesOnly
        ? examQuestions.filter((q) => isExamMistake(q, userAnswers[answerKey(q)] || {}))
        : examQuestions;
      if (!displayQuestions.length) {
        containerEl.innerHTML = `<div class="empty-state">Помилок і пропущених завдань немає. Чудова робота!</div>`;
        return;
      }
      displayQuestions.forEach((q) => fragment.appendChild(renderExamCard(q, examQuestions.indexOf(q))));
      containerEl.appendChild(fragment);
      return;
    }
    if (visibleQuestions.length === 0) {
      containerEl.innerHTML = `<div class="empty-state">За заданими критеріями запитань не знайдено.</div>`;
      return;
    }

    const fragment = document.createDocumentFragment();
    visibleQuestions.forEach((q) => {
      fragment.appendChild(q.type === "matching" ? renderMatchingCard(q) : renderSingleCard(q));
    });
    containerEl.appendChild(fragment);
  }

  function renderExamCard(q, index) {
    const card = document.createElement("article");
    card.className = "q-card";
    const ans = userAnswers[answerKey(q)] || {};
    const submitted = Boolean(ans.examSubmitted);
    const showResults = submitted || examFinished;
    let content = "";
    if (q.type === "single") {
      const answerIdx = Number.isInteger(q.correctIndex) ? q.correctIndex : q.answerIndex;
      content = `<div class="options-list">${(q.options || []).map((opt, i) => {
        const resultClass = showResults && Number.isInteger(answerIdx)
          ? i === answerIdx ? "is-correct" : ans.selectedIndex === i ? "is-wrong" : ""
          : "";
        return `<label class="option-item ${ans.selectedIndex === i ? "selected" : ""} ${resultClass}"><input type="radio" name="exam-${q.uid || q.id}" value="${i}" ${ans.selectedIndex === i ? "checked" : ""} ${submitted || examFinished ? "disabled" : ""}><span class="option-letter">${letters[i] || i + 1}</span><span>${escapeHtml(opt)}</span></label>`;
      }).join("")}</div>`;
    } else {
      content = `<div class="matching-table">${(q.left || []).map((item) => {
        const correctPairs = q.correctPairs || q.answerPairs;
        const chosen = (ans.pairs || {})[item.key];
        const resultClass = showResults && correctPairs ? chosen === correctPairs[item.key] ? "is-correct" : chosen ? "is-wrong" : "" : "";
        const correctHint = showResults && correctPairs ? `<span class="correct-pair-hint">Правильно: ${escapeHtml(correctPairs[item.key])}</span>` : "";
        return `<label class="match-row ${resultClass}"><span class="match-left"><strong>${escapeHtml(item.key)}.</strong> ${escapeHtml(item.text)}</span><select class="match-select" data-left="${escapeHtml(item.key)}" ${submitted || examFinished ? "disabled" : ""}><option value="">— Оберіть —</option>${(q.right || []).map(r => `<option value="${escapeHtml(r.key)}" ${chosen === r.key ? "selected" : ""}>${escapeHtml(r.key)}</option>`).join("")}</select>${correctHint}</label>`;
      }).join("")}</div><div class="match-right-ref"><strong>Варіанти:</strong><ul>${(q.right || []).map(r => `<li><strong>${escapeHtml(r.key)}.</strong> ${escapeHtml(r.text)}</li>`).join("")}</ul></div>`;
    }
    const feedback = submitted ? examFeedback(q, ans) : examFinished ? `Без відповіді. ${examFeedback(q, ans)}` : "";
    card.innerHTML = `<div class="q-header"><span class="q-badge">Іспит · ${index + 1} / ${examQuestions.length}</span><span class="q-type-tag">${q.type === "matching" ? "Встановлення відповідності" : "Одна правильна відповідь"}</span></div>${renderQuestionText(q)}${content}${showResults ? renderExplanation(q) : ""}<div class="q-footer"><span>${feedback}</span><button class="btn btn-primary exam-submit" type="button" ${submitted || examFinished ? "disabled" : ""}>Відповісти</button></div>`;
    card.querySelectorAll('input[type="radio"]').forEach(input => input.addEventListener("change", () => {
      userAnswers[answerKey(q)] = { ...(userAnswers[answerKey(q)] || {}), selectedIndex: Number(input.value) }; saveProgress();
    }));
    card.querySelectorAll(".match-select").forEach(sel => sel.addEventListener("change", () => {
      const prev = userAnswers[answerKey(q)] || {};
      const pairs = { ...(prev.pairs || {}), [sel.dataset.left]: sel.value };
      userAnswers[answerKey(q)] = { ...prev, pairs }; saveProgress();
    }));
    card.querySelector(".exam-submit").addEventListener("click", () => {
      const current = userAnswers[answerKey(q)] || {};
      const complete = q.type === "single" ? Number.isInteger(current.selectedIndex) : (q.left || []).every(item => current.pairs && current.pairs[item.key]);
      if (!complete) { examStatusEl.textContent = "Спочатку оберіть відповідь для цього завдання."; return; }
      userAnswers[answerKey(q)] = { ...current, examSubmitted: true };
      saveProgress();
      rememberExamResult(q, userAnswers[answerKey(q)]);
      renderQuestions();
      const next = containerEl.querySelectorAll(".q-card")[index + 1]; if (next) next.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return card;
  }

  function examFeedback(q, ans) {
    if (q.type === "single") {
      const key = Number.isInteger(q.correctIndex) ? q.correctIndex : Number.isInteger(q.answerIndex) ? q.answerIndex : null;
      if (key === null) return "Відповідь збережено. Щоб точно визначити правильний варіант, потрібна карта або схема з оригінального завдання.";
      const good = ans.selectedIndex === key;
      return `${good ? "Правильно." : "Неправильно."} Правильна відповідь: ${letters[key] || key + 1}. ${escapeHtml((q.options || [])[key] || "")}`;
    }
    const keyPairs = q.correctPairs || q.answerPairs;
    if (!keyPairs) return "Відповідь збережено. Ключ правильних відповідностей для цього завдання відсутній у базі.";
    const pairs = ans.pairs || {};
    const correct = (q.left || []).filter(item => pairs[item.key] === keyPairs[item.key]).length;
    const rightTexts = Object.fromEntries((q.right || []).map(item => [item.key, item.text]));
    const answer = (q.left || []).map(item => `${item.key}–${keyPairs[item.key]} (${rightTexts[keyPairs[item.key]] || ""})`).join("; ");
    return `${correct === q.left.length ? "Правильно." : `Правильно: ${correct} із ${q.left.length}.`} Відповідь: ${escapeHtml(answer)}`;
  }

  function getAnswerResult(q, ans) {
    if (!ans || !ans.examSubmitted) return "unanswered";
    if (q.type === "single") {
      const key = Number.isInteger(q.correctIndex) ? q.correctIndex : q.answerIndex;
      return Number.isInteger(key) ? (ans.selectedIndex === key ? "correct" : "wrong") : "ungraded";
    }
    const pairs = q.correctPairs || q.answerPairs;
    if (!pairs) return "ungraded";
    return (q.left || []).every((item) => (ans.pairs || {})[item.key] === pairs[item.key]) ? "correct" : "wrong";
  }

  function isExamMistake(q, ans) {
    return ["wrong", "unanswered"].includes(getAnswerResult(q, ans));
  }

  function rememberExamResult(q, ans) {
    const result = getAnswerResult(q, ans);
    const key = String(answerKey(q));
    if (examKind === "mistakes") {
      if (result === "correct") mistakeQuestionIds.delete(key);
    } else if (result === "wrong") {
      mistakeQuestionIds.add(key);
    }
    saveMistakes();
  }

  function rememberPracticeMistake(q, ans) {
    if (getAnswerResult(q, { ...ans, examSubmitted: true }) === "wrong") {
      mistakeQuestionIds.add(String(answerKey(q)));
      saveMistakes();
    }
  }

  function recoverRecordedMistakes() {
    let changed = false;
    allQuestions.forEach((q) => {
      const ans = userAnswers[answerKey(q)];
      if (!ans || (!ans.checked && !ans.examSubmitted)) return;
      if (getAnswerResult(q, { ...ans, examSubmitted: true }) === "wrong") {
        const key = String(answerKey(q));
        if (!mistakeQuestionIds.has(key)) {
          mistakeQuestionIds.add(key);
          changed = true;
        }
      }
    });
    if (changed) saveMistakes();
  }

  function renderExplanation(q) {
    const explanation = q.explanation ? `<p>${escapeHtml(q.explanation)}</p>` : "";
    const note = q.note ? `<p class="answer-note"><strong>Примітка:</strong> ${escapeHtml(q.note)}</p>` : "";
    const fallback = explanation || note
      ? ""
      : `<p>Окремого пояснення в матеріалах збірника немає. Перевір правильний варіант і за потреби повтори цю тему.</p>`;
    return `<details class="answer-explanation"><summary>Пояснення до відповіді</summary>${explanation}${note}${fallback}</details>`;
  }

  function renderExamSummary() {
    const counts = { correct: 0, wrong: 0, unanswered: 0, ungraded: 0 };
    let earnedPoints = 0;
    let possiblePoints = 0;
    examQuestions.forEach((q) => {
      const ans = userAnswers[answerKey(q)] || {};
      if (q.type === "single") {
        const key = Number.isInteger(q.correctIndex) ? q.correctIndex : q.answerIndex;
        if (Number.isInteger(key)) {
          possiblePoints += 1;
          if (ans.examSubmitted && ans.selectedIndex === key) earnedPoints += 1;
        }
      } else {
        const keyPairs = q.correctPairs || q.answerPairs;
        if (keyPairs) {
          (q.left || []).forEach((item) => {
            possiblePoints += 1;
            if (ans.examSubmitted && (ans.pairs || {})[item.key] === keyPairs[item.key]) earnedPoints += 1;
          });
        }
      }
    });
    examQuestions.forEach((q) => { counts[getAnswerResult(q, userAnswers[answerKey(q)] || {})] += 1; });
    examSummaryEl.innerHTML = `<h3>Підсумок іспиту</h3><div class="summary-stats"><div><strong>${counts.correct}</strong><span>Правильно</span></div><div><strong>${counts.wrong}</strong><span>Помилки</span></div><div><strong>${counts.unanswered}</strong><span>Без відповіді</span></div><div><strong>${possiblePoints ? `${earnedPoints} / ${possiblePoints}` : "—"}</strong><span>Балів за відомими ключами</span></div></div>${counts.ungraded ? `<p class="summary-note">${counts.ungraded} завдань не вдалося автоматично оцінити: для них бракує ключа.</p>` : ""}`;
    examSummaryEl.hidden = false;
    const hasReview = examQuestions.some((q) => isExamMistake(q, userAnswers[answerKey(q)] || {}));
    reviewMistakesBtn.hidden = !hasReview;
    reviewMistakesBtn.textContent = reviewMistakesOnly ? "Показати всі завдання іспиту" : "Переглянути помилки";
  }

  function updateExamTimer() {
    const left = Math.max(0, Math.ceil((examEndsAt - Date.now()) / 1000));
    examTimerEl.textContent = `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
    if (left === 0) finishExam();
  }

  function finishExam() {
    if (!examQuestions.length || examFinished) return;
    examFinished = true;
    clearInterval(examTimerId);
    finishExamBtn.hidden = true;
    const submittedCount = examQuestions.filter(q => userAnswers[answerKey(q)] && userAnswers[answerKey(q)].examSubmitted).length;
    examStatusEl.textContent = `Іспит завершено. Відповіли на ${submittedCount} із ${examQuestions.length} завдань.`;
    renderExamSummary();
    renderQuestions();
  }

  reviewMistakesBtn.addEventListener("click", () => {
    reviewMistakesOnly = !reviewMistakesOnly;
    reviewMistakesBtn.textContent = reviewMistakesOnly ? "Показати всі завдання іспиту" : "Переглянути помилки";
    renderQuestions();
    if (reviewMistakesOnly) window.scrollTo({ top: containerEl.offsetTop - 12, behavior: "smooth" });
  });

  document.getElementById("startExamBtn").addEventListener("click", () => {
    const pool = examKind === "mistakes"
      ? allQuestions.filter((q) => mistakeQuestionIds.has(String(answerKey(q))))
      : [...allQuestions];
    if (examKind === "mistakes" && !pool.length) {
      examStatusEl.textContent = "Немає збережених помилок для повторення.";
      updateMistakeCount();
      return;
    }
    const requestedCount = Number(examSizeEl.value);
    if (examKind === "standard" && allQuestions.length < requestedCount) { examStatusEl.textContent = `У базі є лише ${allQuestions.length} завдань.`; return; }
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    examQuestions = examKind === "mistakes" ? pool : pool.slice(0, requestedCount);
    const count = examQuestions.length;
    examQuestions.forEach(q => { delete userAnswers[answerKey(q)]; });
    examFinished = false;
    reviewMistakesOnly = false;
    examSummaryEl.hidden = true;
    reviewMistakesBtn.hidden = true;
    setView(examKind === "mistakes" ? "mistakes" : "exam");
    examEndsAt = Date.now() + (examKind === "mistakes" ? count * 90 * 1000 : (count === 40 ? 60 : 90) * 60 * 1000);
    document.getElementById("startExamBtn").textContent = examKind === "mistakes" ? "Почати знову" : "Почати новий іспит";
    finishExamBtn.hidden = false;
    examStatusEl.textContent = examKind === "mistakes" ? `Іспит з помилок розпочато: ${count} завдань.` : `Іспит розпочато: ${count} завдань.`;
    applyFilters();
    updateExamTimer();
    clearInterval(examTimerId); examTimerId = setInterval(updateExamTimer, 1000);
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  finishExamBtn.addEventListener("click", finishExam);

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderQuestionText(q) {
    const source = /^https:\/\//i.test(q.source || "")
      ? `<p><a href="${escapeHtml(q.source)}" target="_blank" rel="noopener noreferrer">Сторінка збірника (PDF)</a></p>`
      : "";
    return `<p class="q-text">${escapeHtml(q.question)}</p>${source}`;
  }

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      filterBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentFilter = btn.dataset.filter;
      applyFilters();
    });
  });

  searchInputEl.addEventListener("input", (e) => {
    searchQuery = e.target.value || "";
    applyFilters();
  });

  shuffleBtnEl.addEventListener("click", () => {
    for (let i = allQuestions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [allQuestions[i], allQuestions[j]] = [allQuestions[j], allQuestions[i]];
    }
    applyFilters();
  });

  resetAllBtnEl.addEventListener("click", () => {
    if (confirm("Очистити всі збережені відповіді?")) {
      userAnswers = {};
      mistakeQuestionIds = new Set();
      saveProgress();
      saveMistakes();
      applyFilters();
    }
  });

  recoverRecordedMistakes();
  updateStats();
  updateMistakeCount();
  applyFilters();
})();
