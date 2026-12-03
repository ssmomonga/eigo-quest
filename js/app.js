/**
 * Eigo Quest — メインアプリケーションロジック
 */
(function (global) {
  'use strict';

  const CHAPTERS = Array.isArray(global.EIGO_QUEST_CHAPTERS) ? global.EIGO_QUEST_CHAPTERS : [];
  const Storage = global.EigoStorage;
  const Grading = global.EigoGrading;

  // =========================================================================
  // Application State
  // =========================================================================

  const saved = Storage.loadSettings() || {};
  const validChapterIds = new Set(CHAPTERS.map((c) => c.id));
  const initialChapters = Array.isArray(saved.selectedChapterIds)
    ? saved.selectedChapterIds.filter((id) => validChapterIds.has(id))
    : [];
  const initialPatterns = Array.isArray(saved.selectedPatternIds)
    ? saved.selectedPatternIds.filter((id) => Boolean(Grading.PATTERNS[id]))
    : [];

  const initialInputModes = Array.isArray(saved.selectedInputModes)
    ? saved.selectedInputModes.filter((m) => m === 'choice' || m === 'typing')
    : ['choice', 'typing'];

  const state = {
    view: 'setup',
    selectedChapterIds: new Set(
      initialChapters.length > 0 ? initialChapters : CHAPTERS.map((c) => c.id)
    ),
    selectedPatternIds: new Set(
      initialPatterns.length > 0 ? initialPatterns : Grading.PATTERN_ORDER
    ),
    studyMode: saved.studyMode === 'weak' ? 'weak' : 'normal',
    selectedInputModes: new Set(
      initialInputModes.length > 0 ? initialInputModes : ['choice', 'typing']
    ),
    quizLimit: ['5', '10', '20', 'all'].includes(String(saved.quizLimit))
      ? String(saved.quizLimit)
      : '10',
    includeFlagged: saved.includeFlagged !== undefined ? Boolean(saved.includeFlagged) : true,
    includeUnflagged: saved.includeUnflagged !== undefined ? Boolean(saved.includeUnflagged) : true,
    soundEnabled: saved.soundEnabled !== undefined ? Boolean(saved.soundEnabled) : true,
    session: null,
    recordsFilter: {
      chapterId: 'all',
      patternId: 'all',
      flag: 'all',
      status: 'all',
    },
  };

  function persistSettings() {
    Storage.saveSettings({
      selectedChapterIds: Array.from(state.selectedChapterIds),
      selectedPatternIds: Array.from(state.selectedPatternIds),
      studyMode: state.studyMode,
      selectedInputModes: Array.from(state.selectedInputModes),
      quizLimit: state.quizLimit,
      includeFlagged: state.includeFlagged,
      includeUnflagged: state.includeUnflagged,
      soundEnabled: state.soundEnabled,
    });
  }

  // =========================================================================
  // DOM References
  // =========================================================================

  const els = {
    navBrandLink: document.getElementById('nav-brand-link'),
    navTabSetup: document.getElementById('nav-tab-setup'),
    navTabRecords: document.getElementById('nav-tab-records'),
    navWeakBadge: document.getElementById('nav-weak-badge'),

    viewSetup: document.getElementById('view-setup'),
    viewQuiz: document.getElementById('view-quiz'),
    viewResult: document.getElementById('view-result'),
    viewRecords: document.getElementById('view-records'),

    sampleDataNotice: document.getElementById('sample-data-notice'),
    modeNormalBtn: document.getElementById('mode-normal-btn'),
    modeWeakBtn: document.getElementById('mode-weak-btn'),
    setupWeakCount: document.getElementById('setup-weak-count'),
    inputChoiceBtn: document.getElementById('input-choice-btn'),
    inputTypingBtn: document.getElementById('input-typing-btn'),
    quizLimitGroup: document.getElementById('quiz-limit-group'),
    chapterList: document.getElementById('chapter-list'),
    chaptersSelectAll: document.getElementById('chapters-select-all'),
    chaptersClearAll: document.getElementById('chapters-clear-all'),
    patternList: document.getElementById('pattern-list'),
    patternsSelectAll: document.getElementById('patterns-select-all'),
    flagFilterList: document.getElementById('flag-filter-list'),
    flagFilterSelectAll: document.getElementById('flag-filter-select-all'),
    setupFlagOnBtn: document.getElementById('setup-flag-on-btn'),
    setupFlagOffBtn: document.getElementById('setup-flag-off-btn'),
    setupFlagOnCount: document.getElementById('setup-flag-on-count'),
    setupFlagOffCount: document.getElementById('setup-flag-off-count'),
    setupMatchSummary: document.getElementById('setup-match-summary'),
    setupMatchHint: document.getElementById('setup-match-hint'),
    startQuizBtn: document.getElementById('start-quiz-btn'),
    setupLevelBadge: document.getElementById('setup-level-badge'),
    setupLevelTitle: document.getElementById('setup-level-title'),
    setupTotalExp: document.getElementById('setup-total-exp'),
    setupLevelNext: document.getElementById('setup-level-next'),
    setupExpFill: document.getElementById('setup-exp-fill'),
    setupHpHearts: document.getElementById('setup-hp-hearts'),
    setupHpText: document.getElementById('setup-hp-text'),

    quizCard: document.getElementById('quiz-card'),
    quizQuitBtn: document.getElementById('quiz-quit-btn'),
    quizSoundBtn: document.getElementById('quiz-sound-btn'),
    quizCounter: document.getElementById('quiz-counter'),
    quizModePill: document.getElementById('quiz-mode-pill'),
    quizLevelBadge: document.getElementById('quiz-level-badge'),
    quizLevelTitle: document.getElementById('quiz-level-title'),
    quizHpHearts: document.getElementById('quiz-hp-hearts'),
    quizHpText: document.getElementById('quiz-hp-text'),
    judgeOverlay: document.getElementById('judge-overlay'),
    judgeMark: document.getElementById('judge-mark'),
    judgeExpBadge: document.getElementById('judge-exp-badge'),
    levelupToast: document.getElementById('levelup-toast'),
    levelupToastText: document.getElementById('levelup-toast-text'),
    levelupToastTitle: document.getElementById('levelup-toast-title'),
    quizProgressFill: document.getElementById('quiz-progress-fill'),
    quizChapterTag: document.getElementById('quiz-chapter-tag'),
    quizPatternTag: document.getElementById('quiz-pattern-tag'),
    quizPosTag: document.getElementById('quiz-pos-tag'),
    quizFlagBtn: document.getElementById('quiz-flag-btn'),
    quizHistoryStrip: document.getElementById('quiz-history-strip'),
    quizInstruction: document.getElementById('quiz-instruction'),
    quizPrompt: document.getElementById('quiz-prompt'),
    quizSpeakPromptBtn: document.getElementById('quiz-speak-prompt-btn'),
    quizChoicesArea: document.getElementById('quiz-choices-area'),
    quizTypingForm: document.getElementById('quiz-typing-form'),
    quizTypingInput: document.getElementById('quiz-typing-input'),
    quizTypingSubmit: document.getElementById('quiz-typing-submit'),
    quizHintBtn: document.getElementById('quiz-hint-btn'),
    quizSkipBtn: document.getElementById('quiz-skip-btn'),
    quizHintBox: document.getElementById('quiz-hint-box'),
    quizFeedbackPanel: document.getElementById('quiz-feedback-panel'),
    feedbackBadge: document.getElementById('feedback-badge'),
    feedbackSpeakBtn: document.getElementById('feedback-speak-btn'),
    feedbackYourAnswerRow: document.getElementById('feedback-your-answer-row'),
    feedbackYourAnswer: document.getElementById('feedback-your-answer'),
    feedbackCorrectAnswer: document.getElementById('feedback-correct-answer'),
    feedbackAltRow: document.getElementById('feedback-alt-row'),
    feedbackAltAnswers: document.getElementById('feedback-alt-answers'),
    feedbackNote: document.getElementById('feedback-note'),
    feedbackOverrideBtn: document.getElementById('feedback-override-btn'),
    quizNextBtn: document.getElementById('quiz-next-btn'),

    resultRing: document.getElementById('result-ring'),
    resultPercent: document.getElementById('result-percent'),
    resultHeading: document.getElementById('result-heading'),
    resultSubtitle: document.getElementById('result-subtitle'),
    resultExpSummary: document.getElementById('result-exp-summary'),
    resultRetryWrongBtn: document.getElementById('result-retry-wrong-btn'),
    resultRetrySameBtn: document.getElementById('result-retry-same-btn'),
    resultBackSetupBtn: document.getElementById('result-back-setup-btn'),
    resultItemList: document.getElementById('result-item-list'),

    recordsResetLevelBtn: document.getElementById('records-reset-level-btn'),
    recordsResetBtn: document.getElementById('records-reset-btn'),
    statAttempted: document.getElementById('stat-attempted'),
    statAccuracy: document.getElementById('stat-accuracy'),
    statWeak: document.getElementById('stat-weak'),
    statMastered: document.getElementById('stat-mastered'),
    filterChapter: document.getElementById('filter-chapter'),
    filterPattern: document.getElementById('filter-pattern'),
    filterFlag: document.getElementById('filter-flag'),
    filterStatusGroup: document.getElementById('filter-status-group'),
    recordsPracticeWeakBtn: document.getElementById('records-practice-weak-btn'),
    recordsList: document.getElementById('records-list'),
  };

  // =========================================================================
  // Shared Helpers
  // =========================================================================

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderHistoryStripHtml(history) {
    const max = Storage.MAX_HISTORY_LENGTH;
    const dots = [];
    for (let i = 0; i < max; i += 1) {
      if (i < history.length) {
        const ok = history[i];
        dots.push(
          `<span class="h-dot ${ok ? 'is-ok' : 'is-ng'}" title="${i + 1}回目: ${ok ? '正解' : '不正解'}"></span>`
        );
      } else {
        dots.push('<span class="h-dot" title="未挑戦"></span>');
      }
    }
    return dots.join('');
  }

  function getStatusLabel(status) {
    switch (status) {
      case 'weak':
        return '苦手';
      case 'mastered':
        return 'マスター';
      case 'learning':
        return '学習中';
      default:
        return '未挑戦';
    }
  }

  function getAllQuestions() {
    return Grading.buildQuestionPool(
      CHAPTERS,
      CHAPTERS.map((c) => c.id),
      Grading.PATTERN_ORDER
    );
  }

  function updateGlobalWeakBadge() {
    const all = getAllQuestions();
    let weakCount = 0;
    for (const q of all) {
      if (Storage.getStats(q.key).isWeak) weakCount += 1;
    }
    if (weakCount > 0) {
      els.navWeakBadge.textContent = String(weakCount);
      els.navWeakBadge.hidden = false;
    } else {
      els.navWeakBadge.hidden = true;
    }
  }

  function switchView(viewName) {
    state.view = viewName;
    els.viewSetup.hidden = viewName !== 'setup';
    els.viewQuiz.hidden = viewName !== 'quiz';
    els.viewResult.hidden = viewName !== 'result';
    els.viewRecords.hidden = viewName !== 'records';

    els.navTabSetup.classList.toggle('is-active', viewName === 'setup' || viewName === 'quiz' || viewName === 'result');
    els.navTabRecords.classList.toggle('is-active', viewName === 'records');

    if (viewName === 'setup') {
      renderSetupView();
    } else if (viewName === 'records') {
      renderRecordsView();
    }
    updateGlobalWeakBadge();
    global.scrollTo({ top: 0, behavior: 'instant' });
  }

  // =========================================================================
  // 1. Setup View
  // =========================================================================

  function getEligibleInputModesForPattern(pattern) {
    const allowed = Array.isArray(pattern.allowedInputModes)
      ? pattern.allowedInputModes
      : ['choice', 'typing'];
    return allowed.filter((m) => state.selectedInputModes.has(m));
  }

  function getRawSelectedPool() {
    if (state.selectedInputModes.size === 0) return [];
    const compatiblePatterns = Array.from(state.selectedPatternIds).filter((pid) => {
      const p = Grading.PATTERNS[pid];
      return p && getEligibleInputModesForPattern(p).length > 0;
    });
    return Grading.buildQuestionPool(
      CHAPTERS,
      Array.from(state.selectedChapterIds),
      compatiblePatterns
    );
  }

  function getSelectedPool() {
    return getRawSelectedPool().filter((q) => {
      const flagged = Storage.isFlagged(q.key);
      return flagged ? state.includeFlagged : state.includeUnflagged;
    });
  }

  function getWeakQuestionsFromPool(pool) {
    return pool
      .map((q) => ({ q, stats: Storage.getStats(q.key) }))
      .filter((entry) => entry.stats.isWeak)
      .sort((a, b) => {
        // 正答率が低い順、同じなら直近不正解を優先
        if (a.stats.accuracy !== b.stats.accuracy) {
          return a.stats.accuracy - b.stats.accuracy;
        }
        return Number(a.stats.lastResult) - Number(b.stats.lastResult);
      })
      .map((entry) => entry.q);
  }

  function renderHeartsHtml(hp, maxHp) {
    const heartFilled =
      '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>';
    const heartEmpty =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>';
    let html = '';
    for (let i = 0; i < maxHp; i += 1) {
      const filled = i < hp;
      html += `<span class="hp-heart ${filled ? 'is-filled' : 'is-empty'}">${filled ? heartFilled : heartEmpty}</span>`;
    }
    return html;
  }

  function renderHpInto(heartsEl, textEl) {
    const hp = Storage.getHp();
    const maxHp = Storage.MAX_HP;
    if (heartsEl) {
      heartsEl.innerHTML = renderHeartsHtml(hp, maxHp);
      heartsEl.classList.toggle('is-low', hp > 0 && hp <= 3);
    }
    if (textEl) {
      textEl.textContent = `${hp} / ${maxHp}`;
    }
  }

  function renderLevelCard() {
    const info = Storage.getLevelInfo();
    if (els.setupLevelBadge) {
      els.setupLevelBadge.textContent = info.isMax ? `Lv.${info.level} MAX` : `Lv.${info.level}`;
    }
    if (els.setupLevelTitle) {
      els.setupLevelTitle.textContent = info.title;
    }
    if (els.setupTotalExp) {
      els.setupTotalExp.textContent = `累計 ${info.totalExp} EXP`;
    }
    if (els.setupLevelNext) {
      els.setupLevelNext.textContent = info.isMax
        ? '最大レベル到達！'
        : `次のLvまであと ${info.expToNext} EXP`;
    }
    if (els.setupExpFill) {
      els.setupExpFill.style.width = `${info.progressPct}%`;
    }
    renderHpInto(els.setupHpHearts, els.setupHpText);
  }

  function renderQuizStatusBar() {
    const info = Storage.getLevelInfo();
    if (els.quizLevelBadge) {
      els.quizLevelBadge.textContent = info.isMax ? `Lv.${info.level} MAX` : `Lv.${info.level}`;
    }
    if (els.quizLevelTitle) {
      els.quizLevelTitle.textContent = info.title;
    }
    renderHpInto(els.quizHpHearts, els.quizHpText);
  }

  function renderSetupView() {
    renderLevelCard();

    // Sample notice
    const hasSample = CHAPTERS.some((c) => c.isSample);
    els.sampleDataNotice.hidden = !hasSample;

    // Mode buttons
    els.modeNormalBtn.classList.toggle('is-selected', state.studyMode === 'normal');
    els.modeNormalBtn.setAttribute('aria-checked', String(state.studyMode === 'normal'));
    els.modeWeakBtn.classList.toggle('is-selected', state.studyMode === 'weak');
    els.modeWeakBtn.setAttribute('aria-checked', String(state.studyMode === 'weak'));

    // Input buttons (multi-select)
    const choiceOn = state.selectedInputModes.has('choice');
    const typingOn = state.selectedInputModes.has('typing');
    els.inputChoiceBtn.classList.toggle('is-selected', choiceOn);
    els.inputChoiceBtn.setAttribute('aria-pressed', String(choiceOn));
    els.inputTypingBtn.classList.toggle('is-selected', typingOn);
    els.inputTypingBtn.setAttribute('aria-pressed', String(typingOn));

    // Limit chips
    els.quizLimitGroup.querySelectorAll('.chip').forEach((chip) => {
      const selected = chip.dataset.limit === state.quizLimit;
      chip.classList.toggle('is-selected', selected);
      chip.setAttribute('aria-checked', String(selected));
    });

    // Chapters grid
    els.chapterList.innerHTML = CHAPTERS.map((ch) => {
      const isSelected = state.selectedChapterIds.has(ch.id);
      const chPool = Grading.buildQuestionPool([ch], [ch.id], Grading.PATTERN_ORDER);
      let weakCount = 0;
      let masteredCount = 0;
      for (const q of chPool) {
        const st = Storage.getStats(q.key);
        if (st.isWeak) weakCount += 1;
        if (st.status === 'mastered') masteredCount += 1;
      }
      const masteryPct = chPool.length > 0 ? Math.round((masteredCount / chPool.length) * 100) : 0;

      return `
        <button
          type="button"
          class="select-card ${isSelected ? 'is-selected' : ''}"
          data-chapter-id="${escapeHtml(ch.id)}"
          aria-pressed="${isSelected}"
        >
          <div class="select-card-top">
            <span class="chapter-code">${escapeHtml(ch.code)}</span>
            <span class="check-box" aria-hidden="true">✓</span>
          </div>
          <h3 class="chapter-title">${escapeHtml(ch.title)}</h3>
          <p class="chapter-desc">${escapeHtml(ch.description || '')}</p>
          <div class="chapter-meta">
            <span>文章 ${ch.sentences.length} / 単語 ${ch.words.length}</span>
            ${weakCount > 0 ? `<span class="chapter-weak-tag">苦手 ${weakCount}</span>` : `<span>マスター ${masteryPct}%</span>`}
          </div>
          <div class="mini-bar" aria-hidden="true">
            <div class="mini-bar-fill" style="width: ${masteryPct}%"></div>
          </div>
        </button>
      `;
    }).join('');

    // Patterns grid
    els.patternList.innerHTML = Grading.PATTERN_ORDER.map((patternId) => {
      const p = Grading.PATTERNS[patternId];
      const isSelected = state.selectedPatternIds.has(patternId);
      return `
        <button
          type="button"
          class="select-card ${isSelected ? 'is-selected' : ''}"
          data-pattern-id="${escapeHtml(patternId)}"
          aria-pressed="${isSelected}"
        >
          <div class="select-card-top">
            <span class="pattern-title">${escapeHtml(p.label)}</span>
            <span class="check-box" aria-hidden="true">✓</span>
          </div>
          <span class="pattern-desc">${escapeHtml(p.description)}</span>
        </button>
      `;
    }).join('');

    // Flag filter cards & counts
    const rawPool = getRawSelectedPool();
    let flaggedCount = 0;
    let unflaggedCount = 0;
    for (const q of rawPool) {
      if (Storage.isFlagged(q.key)) {
        flaggedCount += 1;
      } else {
        unflaggedCount += 1;
      }
    }

    els.setupFlagOnBtn.classList.toggle('is-selected', state.includeFlagged);
    els.setupFlagOnBtn.setAttribute('aria-pressed', String(state.includeFlagged));
    els.setupFlagOnCount.textContent = `該当：${flaggedCount}問`;

    els.setupFlagOffBtn.classList.toggle('is-selected', state.includeUnflagged);
    els.setupFlagOffBtn.setAttribute('aria-pressed', String(state.includeUnflagged));
    els.setupFlagOffCount.textContent = `該当：${unflaggedCount}問`;

    // Summary & Weak count
    const pool = getSelectedPool();
    const weakPool = getWeakQuestionsFromPool(pool);

    els.setupWeakCount.textContent = `${weakPool.length}問`;
    els.setupWeakCount.classList.toggle('is-zero', weakPool.length === 0);

    const activePool = state.studyMode === 'weak' ? weakPool : pool;
    const limitNum = state.quizLimit === 'all' ? activePool.length : Math.min(Number(state.quizLimit), activePool.length);

    if (state.selectedInputModes.size === 0) {
      els.setupMatchSummary.textContent = '出題候補：0問';
      els.setupMatchHint.textContent = '解答形式（選択式・文字入力式）を1つ以上選択してください';
      els.startQuizBtn.disabled = true;
    } else if (state.selectedChapterIds.size === 0 || state.selectedPatternIds.size === 0) {
      els.setupMatchSummary.textContent = '出題候補：0問';
      els.setupMatchHint.textContent = '章と出題パターンを1つ以上選択してください';
      els.startQuizBtn.disabled = true;
    } else if (rawPool.length === 0) {
      els.setupMatchSummary.textContent = '出題候補：0問';
      els.setupMatchHint.textContent =
        '和訳問題は選択式のみ対応しています。「選択式」をONにするか、英訳パターンを選択してください';
      els.startQuizBtn.disabled = true;
    } else if (!state.includeFlagged && !state.includeUnflagged) {
      els.setupMatchSummary.textContent = '出題候補：0問';
      els.setupMatchHint.textContent = '「フラグあり」「フラグなし」のどちらかをONにしてください';
      els.startQuizBtn.disabled = true;
    } else if (activePool.length === 0) {
      els.setupMatchSummary.textContent = state.studyMode === 'weak' ? '苦手問題：0問' : '出題候補：0問';
      els.setupMatchHint.textContent =
        state.studyMode === 'weak'
          ? '選択中の条件に合う苦手問題はありません。通常モードやフラグ条件を確認してください。'
          : '選択中の条件に合う問題がありません。フラグ条件を確認してください。';
      els.startQuizBtn.disabled = true;
    } else {
      const modeText = state.studyMode === 'weak' ? '苦手復習' : '通常';
      const inputText =
        state.selectedInputModes.size === 2
          ? '選択式＋文字入力式（英訳ランダム／和訳は選択式）'
          : state.selectedInputModes.has('typing')
          ? '文字入力式（英訳のみ）'
          : '選択式';
      const flagText =
        state.includeFlagged && state.includeUnflagged
          ? 'フラグすべて'
          : state.includeFlagged
          ? 'フラグありのみ'
          : 'フラグなしのみ';
      els.setupMatchSummary.textContent = `${limitNum}問を出題（候補 ${activePool.length}問）`;
      els.setupMatchHint.textContent = `${modeText}モード・${inputText}・${state.selectedChapterIds.size}章 / ${state.selectedPatternIds.size}パターン / ${flagText}`;
      els.startQuizBtn.disabled = false;
    }
  }

  // =========================================================================
  // 2. Quiz Engine
  // =========================================================================

  function startQuizSession(customQuestions, overrideStudyMode, options) {
    const studyMode = overrideStudyMode || state.studyMode;
    const recordHistory = options && options.recordHistory === false ? false : true;
    const availableModes = Array.from(state.selectedInputModes);
    if (availableModes.length === 0) return;

    let questions;

    if (Array.isArray(customQuestions) && customQuestions.length > 0) {
      questions = customQuestions.slice();
    } else {
      const pool = getSelectedPool();
      const source = studyMode === 'weak' ? getWeakQuestionsFromPool(pool) : Grading.shuffleArray(pool);
      const count = state.quizLimit === 'all' ? source.length : Math.min(Number(state.quizLimit), source.length);
      questions = source.slice(0, count);
    }

    if (questions.length === 0) return;

    const questionInputModes = questions.map((q) => {
      const eligible = getEligibleInputModesForPattern(q.pattern);
      const modesForQ = eligible.length > 0 ? eligible : q.pattern.allowedInputModes || ['choice'];
      return modesForQ[Math.floor(Math.random() * modesForQ.length)];
    });

    state.session = {
      questions,
      currentIndex: 0,
      answered: false,
      currentChoices: [],
      results: [],
      questionInputModes,
      isMixedInputMode: availableModes.length > 1,
      inputMode: questionInputModes[0],
      studyMode,
      recordHistory,
      totalGainedExp: 0,
    };

    switchView('quiz');
    renderCurrentQuestion();
  }

  function updateQuizFlagButton(key) {
    const flagged = Storage.isFlagged(key);
    els.quizFlagBtn.classList.toggle('is-flagged', flagged);
    els.quizFlagBtn.setAttribute('aria-pressed', String(flagged));
    els.quizFlagBtn.title = flagged ? 'フラグを外す' : 'この問題にフラグを立てる';
    els.quizFlagBtn.innerHTML = `<span class="flag-icon" aria-hidden="true">${flagged ? '⚑' : '⚐'}</span><span class="flag-label">${flagged ? 'フラグ済み' : 'フラグ'}</span>`;
  }

  function renderFlagToggleButtonHtml(key) {
    const flagged = Storage.isFlagged(key);
    return `
      <button
        type="button"
        class="flag-btn flag-btn-sm ${flagged ? 'is-flagged' : ''}"
        data-toggle-flag-key="${escapeHtml(key)}"
        aria-pressed="${flagged}"
        title="${flagged ? 'フラグを外す' : 'フラグを立てる'}"
      >
        <span aria-hidden="true">${flagged ? '⚑' : '⚐'}</span>
        <span>${flagged ? 'フラグ済み' : 'フラグ'}</span>
      </button>
    `;
  }

  function renderCurrentQuestion() {
    const sess = state.session;
    if (!sess) return;

    renderQuizStatusBar();

    const q = sess.questions[sess.currentIndex];
    const total = sess.questions.length;
    const stats = Storage.getStats(q.key);

    sess.answered = false;
    sess.currentChoices = [];
    sess.inputMode = sess.questionInputModes[sess.currentIndex];

    // Header & Progress
    els.quizCounter.textContent = `${sess.currentIndex + 1} / ${total}`;
    const modeLabel =
      sess.recordHistory === false
        ? '間違え直し（記録なし）'
        : sess.studyMode === 'weak'
        ? '苦手復習'
        : '通常';
    const currentInputLabel = sess.inputMode === 'typing' ? '文字入力式' : '選択式';
    const inputLabel = sess.isMixedInputMode
      ? `ランダム（${currentInputLabel}）`
      : currentInputLabel;
    els.quizModePill.textContent = `${modeLabel}・${inputLabel}`;
    els.quizProgressFill.style.width = `${(sess.currentIndex / total) * 100}%`;

    // Tags, Flag & History
    els.quizChapterTag.textContent = q.chapterCode;
    els.quizPatternTag.textContent = q.pattern.label;
    if (q.pos) {
      els.quizPosTag.textContent = q.pos;
      els.quizPosTag.hidden = false;
    } else {
      els.quizPosTag.hidden = true;
    }
    updateQuizFlagButton(q.key);
    els.quizHistoryStrip.innerHTML = renderHistoryStripHtml(stats.history);

    // Instruction & Prompt
    const instructionMap = {
      en_to_ja_sentence: '次の英文を日本語に訳しましょう',
      ja_to_en_sentence: '次の日本語を英語で表しましょう',
      en_to_ja_word: '次の英単語の意味を答えましょう',
      ja_to_en_word: '次の日本語にあたる英単語を答えましょう',
    };
    els.quizInstruction.textContent = instructionMap[q.patternId] || '';
    els.quizPrompt.textContent = q.prompt;
    els.quizSpeakPromptBtn.hidden = q.pattern.promptLang !== 'en';

    // Reset feedback
    els.quizFeedbackPanel.hidden = true;
    els.quizFeedbackPanel.classList.remove('is-correct', 'is-wrong');
    els.quizHintBox.hidden = true;
    els.quizHintBox.textContent = '';

    // Input area
    if (sess.inputMode === 'choice') {
      els.quizTypingForm.hidden = true;
      els.quizTypingInput.value = '';
      els.quizChoicesArea.hidden = false;

      const choices = Grading.generateChoices(
        q,
        CHAPTERS,
        Array.from(state.selectedChapterIds)
      );
      sess.currentChoices = choices;

      els.quizChoicesArea.innerHTML = choices
        .map(
          (choiceText, idx) => `
          <button
            type="button"
            class="choice-btn"
            data-choice-index="${idx}"
            id="choice-btn-${idx + 1}"
          >
            <span class="choice-key">${idx + 1}</span>
            <span>${escapeHtml(choiceText)}</span>
          </button>
        `
        )
        .join('');
    } else {
      els.quizChoicesArea.innerHTML = '';
      els.quizChoicesArea.hidden = true;
      els.quizTypingForm.hidden = false;
      els.quizTypingInput.value = '';
      els.quizTypingInput.disabled = false;
      els.quizTypingSubmit.disabled = false;
      els.quizHintBtn.disabled = false;
      els.quizSkipBtn.disabled = false;
      els.quizTypingInput.placeholder =
        q.pattern.answerLang === 'en'
          ? '英語で入力してください（Enterで解答）'
          : '日本語で入力してください（Enterで解答）';
      els.quizTypingInput.focus();
    }
  }

  // =========================================================================
  // Game Feedback: Sound Effects (Web Audio API) & ○ / × / Shake Animations
  // =========================================================================

  let audioCtx = null;

  function getAudioContext() {
    if (audioCtx) {
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    }
    const Ctx = global.AudioContext || global.webkitAudioContext;
    if (!Ctx) return null;
    try {
      audioCtx = new Ctx();
      return audioCtx;
    } catch (_err) {
      return null;
    }
  }

  function playCorrectSound() {
    if (!state.soundEnabled) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // クイズの「ピンポーン♪」（B5 → E6 の2音チャイム）
    const notes = [
      { freq: 987.77, start: 0, dur: 0.13, peak: 0.22 },
      { freq: 1318.51, start: 0.11, dur: 0.44, peak: 0.25 },
    ];

    notes.forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);

      gain.gain.setValueAtTime(0.0001, now + n.start);
      gain.gain.linearRampToValueAtTime(n.peak, now + n.start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    });
  }

  function playWrongSound() {
    if (!state.soundEnabled) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // クイズの「ブブー」（低め2連ブザー、ローパスフィルタで聞きやすく調整）
    const bursts = [
      { start: 0, dur: 0.13, freq: 155 },
      { start: 0.17, dur: 0.24, freq: 130 },
    ];

    bursts.forEach((b) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(b.freq, now + b.start);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(620, now + b.start);

      gain.gain.setValueAtTime(0.0001, now + b.start);
      gain.gain.linearRampToValueAtTime(0.22, now + b.start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + b.start + b.dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + b.start);
      osc.stop(now + b.start + b.dur + 0.02);
    });
  }

  function playLevelUpSound() {
    if (!state.soundEnabled) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime + 0.12;
    // レベルアップのファンファーレ（C5 → E5 → G5 → C6）
    const notes = [
      { freq: 523.25, start: 0, dur: 0.13, peak: 0.22 },
      { freq: 659.25, start: 0.11, dur: 0.13, peak: 0.22 },
      { freq: 783.99, start: 0.22, dur: 0.14, peak: 0.24 },
      { freq: 1046.5, start: 0.35, dur: 0.55, peak: 0.28 },
    ];

    notes.forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, now + n.start);

      gain.gain.setValueAtTime(0.0001, now + n.start);
      gain.gain.linearRampToValueAtTime(n.peak, now + n.start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    });
  }

  let judgeTimer = null;
  let levelUpTimer = null;

  function showLevelUpToast(fromLv, toLv, newTitle) {
    if (!els.levelupToast || !els.levelupToastText) return;
    if (levelUpTimer) {
      global.clearTimeout(levelUpTimer);
      levelUpTimer = null;
    }
    els.levelupToastText.textContent = `Lv.${fromLv} → Lv.${toLv}`;
    if (els.levelupToastTitle) {
      els.levelupToastTitle.textContent = newTitle ? `新称号「${newTitle}」` : '';
    }
    els.levelupToast.hidden = true;
    void els.levelupToast.offsetWidth;
    els.levelupToast.hidden = false;
    levelUpTimer = global.setTimeout(() => {
      els.levelupToast.hidden = true;
    }, 3450);
  }

  function triggerJudgeEffect(isCorrect, feedbackMeta) {
    const expInfo = feedbackMeta && feedbackMeta.expInfo;
    const dmgInfo = feedbackMeta && feedbackMeta.dmgInfo;
    const hpResult = feedbackMeta && feedbackMeta.hpResult;

    if (isCorrect) {
      playCorrectSound();
    } else {
      playWrongSound();
    }

    // 1. 画面中央に大きな ○ / × と獲得EXP or ダメージを表示
    if (els.judgeOverlay && els.judgeMark) {
      if (judgeTimer) {
        global.clearTimeout(judgeTimer);
        judgeTimer = null;
      }
      els.judgeOverlay.classList.remove('is-visible', 'is-correct', 'is-wrong');
      void els.judgeOverlay.offsetWidth;

      if (isCorrect) {
        els.judgeMark.innerHTML =
          '<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round"><circle cx="50" cy="50" r="36"/></svg>';
        els.judgeOverlay.classList.add('is-correct', 'is-visible');
      } else {
        els.judgeMark.innerHTML =
          '<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round"><line x1="22" y1="22" x2="78" y2="78"/><line x1="78" y1="22" x2="22" y2="78"/></svg>';
        els.judgeOverlay.classList.add('is-wrong', 'is-visible');
      }

      if (els.judgeExpBadge) {
        els.judgeExpBadge.classList.remove('has-bonus', 'is-damage');
        if (isCorrect && expInfo && expInfo.total > 0) {
          els.judgeExpBadge.textContent =
            expInfo.weakBonus > 0
              ? `+${expInfo.total} EXP（苦手克服 +${expInfo.weakBonus}）`
              : `+${expInfo.total} EXP`;
          els.judgeExpBadge.classList.toggle('has-bonus', expInfo.weakBonus > 0);
          els.judgeExpBadge.hidden = false;
        } else if (!isCorrect && dmgInfo) {
          const critText = dmgInfo.damage >= 3 ? '（大ダメージ！）' : '';
          const reviveText = hpResult && hpResult.revived ? ' → 全回復で復活！' : '';
          els.judgeExpBadge.textContent = `-${dmgInfo.damage} HP${critText}${reviveText}`;
          els.judgeExpBadge.classList.add('is-damage');
          els.judgeExpBadge.hidden = false;
        } else {
          els.judgeExpBadge.hidden = true;
        }
      }

      judgeTimer = global.setTimeout(() => {
        els.judgeOverlay.classList.remove('is-visible');
      }, 880);
    }

    // 2. 不正解時はカードを揺らす／正解時は軽く弾む
    if (els.quizCard) {
      els.quizCard.classList.remove('is-shaking', 'is-correct-pop');
      void els.quizCard.offsetWidth;
      els.quizCard.classList.add(isCorrect ? 'is-correct-pop' : 'is-shaking');
    }
  }

  function updateSoundButton() {
    if (!els.quizSoundBtn) return;
    els.quizSoundBtn.textContent = state.soundEnabled ? '🔊 音ON' : '🔇 音OFF';
    els.quizSoundBtn.setAttribute('aria-pressed', String(state.soundEnabled));
    els.quizSoundBtn.classList.toggle('is-muted', !state.soundEnabled);
  }

  function submitAnswer(isCorrect, userAnswer, chosenIndex) {
    const sess = state.session;
    if (!sess || sess.answered) return;

    sess.answered = true;
    const q = sess.questions[sess.currentIndex];
    const statsBefore = Storage.getStats(q.key);
    const updatedHistory =
      sess.recordHistory !== false
        ? Storage.recordResult(q.key, isCorrect)
        : Storage.getHistory(q.key);

    // 「間違えた問題だけ復習（recordHistory: false）」でもEXP獲得＆HPダメージは発生させる
    let expInfo = null;
    let dmgInfo = null;
    let hpResult = null;

    if (isCorrect) {
      expInfo = Grading.calculateQuestionExp(q, sess.inputMode, statsBefore.isWeak);
      const expResult = Storage.addExp(expInfo.total);
      sess.totalGainedExp = (sess.totalGainedExp || 0) + expInfo.total;
      if (expResult.leveledUp) {
        playLevelUpSound();
        showLevelUpToast(expResult.before.level, expResult.after.level, expResult.after.title);
      }
    } else {
      dmgInfo = Grading.calculateQuestionDamage(q, sess.inputMode, statsBefore);
      hpResult = Storage.applyDamage(dmgInfo.damage);
    }

    sess.results.push({
      question: q,
      isCorrect,
      userAnswer,
      gainedExp: expInfo ? expInfo.total : 0,
      damageTaken: dmgInfo ? dmgInfo.damage : 0,
    });

    renderQuizStatusBar();
    triggerJudgeEffect(isCorrect, { expInfo, dmgInfo, hpResult });

    // Update 10-slot history strip immediately
    els.quizHistoryStrip.innerHTML = renderHistoryStripHtml(updatedHistory);
    els.quizProgressFill.style.width = `${((sess.currentIndex + 1) / sess.questions.length) * 100}%`;

    // Lock inputs
    if (sess.inputMode === 'choice') {
      els.quizChoicesArea.querySelectorAll('.choice-btn').forEach((btn, idx) => {
        btn.disabled = true;
        const val = sess.currentChoices[idx];
        if (val === q.answer) {
          btn.classList.add('is-correct');
        } else if (idx === chosenIndex && !isCorrect) {
          btn.classList.add('is-wrong');
        } else {
          btn.classList.add('is-dimmed');
        }
      });
    } else {
      els.quizTypingInput.disabled = true;
      els.quizTypingSubmit.disabled = true;
      els.quizHintBtn.disabled = true;
      els.quizSkipBtn.disabled = true;
    }

    // Show feedback
    els.quizFeedbackPanel.hidden = false;
    els.quizFeedbackPanel.classList.toggle('is-correct', isCorrect);
    els.quizFeedbackPanel.classList.toggle('is-wrong', !isCorrect);
    els.feedbackBadge.textContent = isCorrect ? '○ 正解！' : '× 不正解';

    if (sess.inputMode === 'typing') {
      els.feedbackYourAnswerRow.hidden = false;
      els.feedbackYourAnswer.textContent = userAnswer ? userAnswer : '（未入力・スキップ）';
    } else {
      els.feedbackYourAnswerRow.hidden = true;
    }

    els.feedbackCorrectAnswer.textContent = q.answer;

    if (q.altAnswers && q.altAnswers.length > 0) {
      els.feedbackAltRow.hidden = false;
      els.feedbackAltAnswers.textContent = q.altAnswers.join(' / ');
    } else {
      els.feedbackAltRow.hidden = true;
    }

    if (q.note) {
      els.feedbackNote.hidden = false;
      els.feedbackNote.textContent = `ポイント：${q.note}`;
    } else {
      els.feedbackNote.hidden = true;
    }

    // 日本語の文字入力で不正解になった場合、言い回しの違いを自己採点できるボタンを表示
    const canSelfGrade =
      sess.inputMode === 'typing' &&
      !isCorrect &&
      q.pattern.answerLang === 'ja' &&
      Boolean(userAnswer && userAnswer.trim());
    els.feedbackOverrideBtn.hidden = !canSelfGrade;

    const isLast = sess.currentIndex === sess.questions.length - 1;
    els.quizNextBtn.textContent = isLast ? '結果を見る →' : '次の問題へ →';
    els.quizNextBtn.focus();
  }

  function handleOverrideCorrect() {
    const sess = state.session;
    if (!sess || !sess.answered) return;

    const lastResult = sess.results[sess.results.length - 1];
    if (!lastResult || lastResult.isCorrect) return;

    lastResult.isCorrect = true;
    const updatedHistory =
      sess.recordHistory !== false
        ? Storage.overrideLastResult(lastResult.question.key, true)
        : Storage.getHistory(lastResult.question.key);

    els.quizHistoryStrip.innerHTML = renderHistoryStripHtml(updatedHistory);
    els.quizFeedbackPanel.classList.remove('is-wrong');
    els.quizFeedbackPanel.classList.add('is-correct');
    els.feedbackBadge.textContent = '○ 正解にしました（自己採点）';
    els.feedbackOverrideBtn.hidden = true;
  }

  function advanceQuiz() {
    const sess = state.session;
    if (!sess || !sess.answered) return;

    if (sess.currentIndex < sess.questions.length - 1) {
      sess.currentIndex += 1;
      renderCurrentQuestion();
    } else {
      renderResultView();
    }
  }

  // =========================================================================
  // 3. Result View
  // =========================================================================

  function renderResultView() {
    const sess = state.session;
    if (!sess) return;

    switchView('result');

    const total = sess.results.length;
    const correctCount = sess.results.filter((r) => r.isCorrect).length;
    const percent = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const wrongQuestions = sess.results.filter((r) => !r.isCorrect).map((r) => r.question);

    els.resultRing.style.setProperty('--score-deg', `${Math.round((percent / 100) * 360)}deg`);
    els.resultPercent.textContent = `${percent}%`;

    if (percent === 100) {
      els.resultHeading.textContent = 'パーフェクト！全問正解です！';
    } else if (percent >= 80) {
      els.resultHeading.textContent = 'とてもよくできました！';
    } else if (percent >= 50) {
      els.resultHeading.textContent = 'いい調子です！間違えた問題を復習しましょう';
    } else {
      els.resultHeading.textContent = 'おつかれさま！苦手問題から復習してみましょう';
    }

    const noRecordSuffix = sess.recordHistory === false ? '（このやり直しは学習記録には反映されていません）' : '';
    els.resultSubtitle.textContent = `${total}問中 ${correctCount}問 正解しました${noRecordSuffix}`;
    if (els.resultExpSummary) {
      const lvInfo = Storage.getLevelInfo();
      const gained = sess.totalGainedExp || 0;
      const nextText = lvInfo.isMax ? '最大レベル到達！' : `次のLvまであと ${lvInfo.expToNext} EXP`;
      els.resultExpSummary.innerHTML = `
        <span class="result-exp-pill">獲得 +${gained} EXP</span>
        <span>現在 Lv.${lvInfo.level}「${escapeHtml(lvInfo.title)}」（${nextText}）</span>
      `;
    }
    els.resultRetryWrongBtn.hidden = wrongQuestions.length === 0;
    if (wrongQuestions.length > 0) {
      els.resultRetryWrongBtn.textContent = `間違えた ${wrongQuestions.length}問 だけ復習する（記録なし）`;
    }

    els.resultItemList.innerHTML = sess.results
      .map((entry) => {
        const q = entry.question;
        const stats = Storage.getStats(q.key);
        const accText = stats.accuracy !== null ? `${Math.round(stats.accuracy * 100)}%` : '—';
        return `
          <div class="record-row">
            <div class="record-main">
              <div class="record-tags">
                <span class="session-mark ${entry.isCorrect ? 'is-ok' : 'is-ng'}">${entry.isCorrect ? '○' : '×'}</span>
                <span class="tag tag-chapter">${escapeHtml(q.chapterCode)}</span>
                <span class="tag tag-pattern">${escapeHtml(q.pattern.shortLabel)}</span>
                ${renderFlagToggleButtonHtml(q.key)}
              </div>
              <div class="record-prompt">${escapeHtml(q.prompt)}</div>
              <div class="record-answer">正解：${escapeHtml(q.answer)}</div>
            </div>
            <div class="record-right">
              <div class="record-stats-line">
                <span class="status-pill is-${stats.status}">${getStatusLabel(stats.status)}</span>
                <span>正答率 ${accText}</span>
              </div>
              <div class="history-strip" title="過去10回の正誤（右ほど新しい）">
                ${renderHistoryStripHtml(stats.history)}
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // =========================================================================
  // 4. Records View
  // =========================================================================

  function populateRecordsFilters() {
    els.filterChapter.innerHTML =
      '<option value="all">すべての章</option>' +
      CHAPTERS.map(
        (c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.code)}: ${escapeHtml(c.title)}</option>`
      ).join('');
    els.filterChapter.value = state.recordsFilter.chapterId;

    els.filterPattern.innerHTML =
      '<option value="all">すべてのパターン</option>' +
      Grading.PATTERN_ORDER.map(
        (id) => `<option value="${escapeHtml(id)}">${escapeHtml(Grading.PATTERNS[id].label)}</option>`
      ).join('');
    els.filterPattern.value = state.recordsFilter.patternId;

    els.filterFlag.value = state.recordsFilter.flag;
  }

  function renderRecordsView() {
    populateRecordsFilters();

    const allQuestions = getAllQuestions();
    let attemptedCount = 0;
    let totalAttempts = 0;
    let totalCorrect = 0;
    let weakCount = 0;
    let masteredCount = 0;

    const enriched = allQuestions.map((q) => {
      const stats = Storage.getStats(q.key);
      if (stats.attempts > 0) {
        attemptedCount += 1;
        totalAttempts += stats.attempts;
        totalCorrect += stats.correctCount;
      }
      if (stats.isWeak) weakCount += 1;
      if (stats.status === 'mastered') masteredCount += 1;
      return { q, stats, flagged: Storage.isFlagged(q.key) };
    });

    els.statAttempted.textContent = `${attemptedCount} / ${allQuestions.length}`;
    els.statAccuracy.textContent =
      totalAttempts > 0 ? `${Math.round((totalCorrect / totalAttempts) * 100)}%` : '—';
    els.statWeak.textContent = `${weakCount}問`;
    els.statMastered.textContent = `${masteredCount}問`;

    // Status chip highlight
    els.filterStatusGroup.querySelectorAll('.chip').forEach((chip) => {
      chip.classList.toggle('is-selected', chip.dataset.status === state.recordsFilter.status);
    });

    // Apply filters
    const filtered = enriched.filter(({ q, stats, flagged }) => {
      if (state.recordsFilter.chapterId !== 'all' && q.chapterId !== state.recordsFilter.chapterId) {
        return false;
      }
      if (state.recordsFilter.patternId !== 'all' && q.patternId !== state.recordsFilter.patternId) {
        return false;
      }
      if (state.recordsFilter.flag === 'flagged' && !flagged) {
        return false;
      }
      if (state.recordsFilter.flag === 'unflagged' && flagged) {
        return false;
      }
      if (state.recordsFilter.status !== 'all' && stats.status !== state.recordsFilter.status) {
        return false;
      }
      return true;
    });

    const filteredWeakQuestions = filtered.filter((e) => e.stats.isWeak).map((e) => e.q);
    els.recordsPracticeWeakBtn.hidden = filteredWeakQuestions.length === 0;
    els.recordsPracticeWeakBtn.textContent = `絞り込んだ苦手 ${filteredWeakQuestions.length}問 を復習する`;
    els.recordsPracticeWeakBtn.dataset.weakCount = String(filteredWeakQuestions.length);

    if (filtered.length === 0) {
      els.recordsList.innerHTML = '<div class="empty-state">条件に一致する問題はありません。</div>';
      return;
    }

    els.recordsList.innerHTML = filtered
      .map(({ q, stats }) => {
        const accText =
          stats.attempts > 0
            ? `${Math.round(stats.accuracy * 100)}%（${stats.correctCount}/${stats.attempts}）`
            : '未挑戦';
        return `
          <div class="record-row">
            <div class="record-main">
              <div class="record-tags">
                <span class="tag tag-chapter">${escapeHtml(q.chapterCode)}</span>
                <span class="tag tag-pattern">${escapeHtml(q.pattern.shortLabel)}</span>
                ${q.pos ? `<span class="tag tag-pos">${escapeHtml(q.pos)}</span>` : ''}
                ${renderFlagToggleButtonHtml(q.key)}
              </div>
              <div class="record-prompt">${escapeHtml(q.prompt)}</div>
              <div class="record-answer">答え：${escapeHtml(q.answer)}</div>
            </div>
            <div class="record-right">
              <div class="record-stats-line">
                <span class="status-pill is-${stats.status}">${getStatusLabel(stats.status)}</span>
                <span>${accText}</span>
              </div>
              <div class="history-strip" title="過去10回の正誤（右ほど新しい）">
                ${renderHistoryStripHtml(stats.history)}
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // =========================================================================
  // Event Listeners
  // =========================================================================

  els.navBrandLink.addEventListener('click', (e) => {
    e.preventDefault();
    switchView('setup');
  });

  els.navTabSetup.addEventListener('click', () => switchView('setup'));
  els.navTabRecords.addEventListener('click', () => switchView('records'));

  // Setup: Study mode
  [els.modeNormalBtn, els.modeWeakBtn].forEach((btn) => {
    btn.addEventListener('click', () => {
      state.studyMode = btn.dataset.studyMode;
      persistSettings();
      renderSetupView();
    });
  });

  // Setup: Input mode (multi-select)
  [els.inputChoiceBtn, els.inputTypingBtn].forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.inputMode;
      if (state.selectedInputModes.has(mode)) {
        state.selectedInputModes.delete(mode);
      } else {
        state.selectedInputModes.add(mode);
      }
      persistSettings();
      renderSetupView();
    });
  });

  // Setup: Quiz limit
  els.quizLimitGroup.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    state.quizLimit = chip.dataset.limit;
    persistSettings();
    renderSetupView();
  });

  // Setup: Chapters multi-select
  els.chapterList.addEventListener('click', (e) => {
    const card = e.target.closest('[data-chapter-id]');
    if (!card) return;
    const id = card.dataset.chapterId;
    if (state.selectedChapterIds.has(id)) {
      state.selectedChapterIds.delete(id);
    } else {
      state.selectedChapterIds.add(id);
    }
    persistSettings();
    renderSetupView();
  });

  els.chaptersSelectAll.addEventListener('click', () => {
    CHAPTERS.forEach((c) => state.selectedChapterIds.add(c.id));
    persistSettings();
    renderSetupView();
  });

  els.chaptersClearAll.addEventListener('click', () => {
    state.selectedChapterIds.clear();
    persistSettings();
    renderSetupView();
  });

  // Setup: Patterns multi-select
  els.patternList.addEventListener('click', (e) => {
    const card = e.target.closest('[data-pattern-id]');
    if (!card) return;
    const id = card.dataset.patternId;
    if (state.selectedPatternIds.has(id)) {
      state.selectedPatternIds.delete(id);
    } else {
      state.selectedPatternIds.add(id);
    }
    persistSettings();
    renderSetupView();
  });

  els.patternsSelectAll.addEventListener('click', () => {
    Grading.PATTERN_ORDER.forEach((id) => state.selectedPatternIds.add(id));
    persistSettings();
    renderSetupView();
  });

  // Setup: Flag filter multi-select
  els.flagFilterList.addEventListener('click', (e) => {
    const card = e.target.closest('[data-flag-option]');
    if (!card) return;
    const option = card.dataset.flagOption;
    if (option === 'flagged') {
      state.includeFlagged = !state.includeFlagged;
    } else if (option === 'unflagged') {
      state.includeUnflagged = !state.includeUnflagged;
    }
    persistSettings();
    renderSetupView();
  });

  els.flagFilterSelectAll.addEventListener('click', () => {
    state.includeFlagged = true;
    state.includeUnflagged = true;
    persistSettings();
    renderSetupView();
  });

  // Start Quiz
  els.startQuizBtn.addEventListener('click', () => startQuizSession());

  // Quiz: Quit
  els.quizQuitBtn.addEventListener('click', () => {
    state.session = null;
    switchView('setup');
  });

  // Quiz: Flag toggle
  els.quizFlagBtn.addEventListener('click', () => {
    if (!state.session) return;
    const q = state.session.questions[state.session.currentIndex];
    Storage.toggleFlag(q.key);
    updateQuizFlagButton(q.key);
  });

  // Quiz: Speech
  els.quizSpeakPromptBtn.addEventListener('click', () => {
    if (!state.session) return;
    const q = state.session.questions[state.session.currentIndex];
    Grading.speakEnglish(q.en);
  });

  els.feedbackSpeakBtn.addEventListener('click', () => {
    if (!state.session) return;
    const q = state.session.questions[state.session.currentIndex];
    Grading.speakEnglish(q.en);
  });

  // Quiz: Choice click
  els.quizChoicesArea.addEventListener('click', (e) => {
    const btn = e.target.closest('.choice-btn');
    if (!btn || !state.session || state.session.answered) return;
    const idx = Number(btn.dataset.choiceIndex);
    const chosen = state.session.currentChoices[idx];
    const q = state.session.questions[state.session.currentIndex];
    submitAnswer(chosen === q.answer, chosen, idx);
  });

  // Quiz: Typing submit
  els.quizTypingForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!state.session || state.session.answered) return;
    const q = state.session.questions[state.session.currentIndex];
    const value = els.quizTypingInput.value.trim();
    if (!value) return;
    const isCorrect = Grading.checkTypedAnswer(q, value);
    submitAnswer(isCorrect, value, -1);
  });

  // Quiz: Hint & Skip
  els.quizHintBtn.addEventListener('click', () => {
    if (!state.session || state.session.answered) return;
    const q = state.session.questions[state.session.currentIndex];
    els.quizHintBox.textContent = `ヒント：${Grading.buildHint(q)}`;
    els.quizHintBox.hidden = false;
    els.quizTypingInput.focus();
  });

  els.quizSkipBtn.addEventListener('click', () => {
    if (!state.session || state.session.answered) return;
    submitAnswer(false, '', -1);
  });

  // Quiz: Self-grade override & Next
  els.feedbackOverrideBtn.addEventListener('click', handleOverrideCorrect);
  els.quizNextBtn.addEventListener('click', advanceQuiz);

  // Keyboard shortcuts during Quiz
  document.addEventListener('keydown', (e) => {
    if (state.view !== 'quiz' || !state.session) return;

    if (!state.session.answered && state.session.inputMode === 'choice') {
      if (['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (idx < state.session.currentChoices.length) {
          e.preventDefault();
          const chosen = state.session.currentChoices[idx];
          const q = state.session.questions[state.session.currentIndex];
          submitAnswer(chosen === q.answer, chosen, idx);
        }
      }
    } else if (state.session.answered && e.key === 'Enter') {
      if (document.activeElement !== els.quizNextBtn && document.activeElement !== els.feedbackOverrideBtn) {
        e.preventDefault();
        advanceQuiz();
      }
    }
  });

  // Result buttons
  els.resultRetryWrongBtn.addEventListener('click', () => {
    if (!state.session) return;
    const wrongQuestions = state.session.results
      .filter((r) => !r.isCorrect)
      .map((r) => r.question);
    startQuizSession(wrongQuestions, 'retry', { recordHistory: false });
  });

  els.resultRetrySameBtn.addEventListener('click', () => startQuizSession());
  els.resultBackSetupBtn.addEventListener('click', () => switchView('setup'));

  els.resultItemList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-toggle-flag-key]');
    if (!btn) return;
    Storage.toggleFlag(btn.dataset.toggleFlagKey);
    renderResultView();
  });

  // Records filters & actions
  els.filterChapter.addEventListener('change', () => {
    state.recordsFilter.chapterId = els.filterChapter.value;
    renderRecordsView();
  });

  els.filterPattern.addEventListener('change', () => {
    state.recordsFilter.patternId = els.filterPattern.value;
    renderRecordsView();
  });

  els.filterFlag.addEventListener('change', () => {
    state.recordsFilter.flag = els.filterFlag.value;
    renderRecordsView();
  });

  els.filterStatusGroup.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    state.recordsFilter.status = chip.dataset.status;
    renderRecordsView();
  });

  els.recordsList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-toggle-flag-key]');
    if (!btn) return;
    Storage.toggleFlag(btn.dataset.toggleFlagKey);
    renderRecordsView();
  });

  els.recordsPracticeWeakBtn.addEventListener('click', () => {
    const all = getAllQuestions();
    const targets = all.filter((q) => {
      if (state.recordsFilter.chapterId !== 'all' && q.chapterId !== state.recordsFilter.chapterId) {
        return false;
      }
      if (state.recordsFilter.patternId !== 'all' && q.patternId !== state.recordsFilter.patternId) {
        return false;
      }
      const flagged = Storage.isFlagged(q.key);
      if (state.recordsFilter.flag === 'flagged' && !flagged) {
        return false;
      }
      if (state.recordsFilter.flag === 'unflagged' && flagged) {
        return false;
      }
      return Storage.getStats(q.key).isWeak;
    });
    if (targets.length > 0) {
      startQuizSession(targets, 'weak');
    }
  });

  if (els.recordsResetLevelBtn) {
    els.recordsResetLevelBtn.addEventListener('click', () => {
      const ok = global.confirm(
        '現在のLvと経験値を Lv.1（0 EXP）に、HPを 10/10 にリセットしますか？学習記録やフラグはそのまま残ります。'
      );
      if (!ok) return;
      Storage.resetExp();
      renderLevelCard();
    });
  }

  els.recordsResetBtn.addEventListener('click', () => {
    const ok = global.confirm(
      'これまでの過去10回分の学習記録をすべて削除しますか？Lvや経験値はそのまま残ります。'
    );
    if (!ok) return;
    Storage.clearAllHistory();
    renderRecordsView();
    updateGlobalWeakBadge();
  });

  // =========================================================================
  // PWA: Service Worker Registration & Install Prompt
  // =========================================================================

  const installBtn = document.getElementById('pwa-install-btn');
  let deferredInstallPrompt = null;

  global.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (installBtn) {
      installBtn.hidden = false;
    }
  });

  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      try {
        await deferredInstallPrompt.userChoice;
      } catch (_err) {
        // ignore
      }
      deferredInstallPrompt = null;
      installBtn.hidden = true;
    });
  }

  global.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (installBtn) {
      installBtn.hidden = true;
    }
  });

  if (
    'serviceWorker' in navigator &&
    (global.location.protocol === 'https:' ||
      global.location.hostname === 'localhost' ||
      global.location.hostname === '127.0.0.1')
  ) {
    global.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
        // Service Worker 登録失敗時は通常Webアプリとして継続
      });
    });
  }

  if (els.quizSoundBtn) {
    els.quizSoundBtn.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      persistSettings();
      updateSoundButton();
      if (state.soundEnabled) {
        playCorrectSound();
      }
    });
  }

  // =========================================================================
  // Initialize
  // =========================================================================

  updateSoundButton();
  renderSetupView();
  updateGlobalWeakBadge();
})(window);
