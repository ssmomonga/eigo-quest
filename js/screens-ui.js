/**
 * Eigo Quest — 街画面（Setup）・結果画面（Result）・戦績タブ④（Records）UI モジュール
 *
 * - ゼロビルド（IIFE + window.EigoScreensUI）
 * - 単方向依存: data/* + Storage/Grading/BattleStats/BattleRecordUI/Theme/Audio/QuizSession/EffectsUI -> EigoScreensUI <- app.js
 * - すべての動的文字列は textContent または escapeHtml() を徹底
 */
(function (global) {
  'use strict';

  const hooks = {
    getState: null,
    onPersistSettings: null,
    onSwitchView: null,
    onStartQuiz: null,
    onOpenRecordsFromSetup: null,
    onUpdatePlayerNameForm: null,
    onPublishRanking: null,
    onDeleteRanking: null,
    onAfterBattleRecordReset: null,
    onCallAudio: null,
  };

  const RECORDS_PAGE_SIZE = 50;

  let els = null;
  let listenersBound = false;
  let recordsVisibleCount = RECORDS_PAGE_SIZE;
  let lastRecordsFilterKey = '';
  let lastFilteredRecords = [];
  let lastTotalRecordsCount = 0;

  // =========================================================================
  // 依存参照・DOM 収集・共通ヘルパー
  // =========================================================================

  const getChapters = () => {
    const bank = global.EigoQuestionBank;
    return bank && typeof bank.getChapters === 'function' ? bank.getChapters() : [];
  };
  const getStorage = () => global.EigoStorage || null;
  const getGrading = () => global.EigoGrading || null;
  const getBattleStats = () => global.EigoBattleStats || null;
  const getBattleRecordUI = () => global.EigoBattleRecordUI || null;
  const getTheme = () => global.EigoTheme || null;
  const getQuizSession = () => global.EigoQuizSession || null;
  const getEffectsUI = () => global.EigoEffectsUI || null;
  const getAppState = () => (typeof hooks.getState === 'function' ? hooks.getState() : null);

  function notifyHook(name, ...args) {
    return typeof hooks[name] === 'function' ? hooks[name](...args) : undefined;
  }

  function callAudio(methodName, ...args) {
    if (typeof hooks.onCallAudio === 'function') return hooks.onCallAudio(methodName, ...args);
    const api = global.EigoAudio;
    return api && typeof api[methodName] === 'function' ? api[methodName](...args) : undefined;
  }

  function closestTarget(e, selector) {
    return e && e.target && typeof e.target.closest === 'function' ? e.target.closest(selector) : null;
  }

  function escapeHtml(str) {
    const fx = getEffectsUI();
    if (fx && typeof fx.escapeHtml === 'function') return fx.escapeHtml(str);
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeStreak(val) {
    const qs = getQuizSession();
    if (qs && typeof qs.normalizeDungeonStreak === 'function') return qs.normalizeDungeonStreak(val);
    const n = Number(val);
    return Number.isFinite(n) && n >= 1 ? Math.min(999, Math.floor(n)) : 1;
  }

  function getQuestionsPerSet() {
    const qs = getQuizSession();
    return qs && typeof qs.QUESTIONS_PER_SET === 'number' ? qs.QUESTIONS_PER_SET : 10;
  }

  function getAllQuestions() {
    const qs = getQuizSession();
    if (qs && typeof qs.getAllQuestions === 'function') return qs.getAllQuestions();
    const grading = getGrading();
    if (!grading) return [];
    const chapters = getChapters();
    return grading.buildQuestionPool(chapters, chapters.map((c) => c.id), grading.PATTERN_ORDER);
  }

  function collectElements() {
    const doc = global.document;
    if (!doc || typeof doc.getElementById !== 'function') {
      els = {
        setupFlagBtns: {},
        setupFlagCounts: {},
        setupDifficultyBtns: {},
        setupDifficultyCounts: {},
      };
      return els;
    }
    const byId = (id) => doc.getElementById(id);
    els = {
      // Common (1)
      navWeakBadge: byId('nav-weak-badge'),
      // Setup (35)
      themeToggleBtn: byId('theme-toggle-btn'),
      recordsOpenBtn: byId('records-open-btn'),
      sampleDataNotice: byId('sample-data-notice'),
      modeNormalBtn: byId('mode-normal-btn'),
      modeWeakBtn: byId('mode-weak-btn'),
      setupWeakCount: byId('setup-weak-count'),
      inputChoiceBtn: byId('input-choice-btn'),
      inputTypingBtn: byId('input-typing-btn'),
      chapterList: byId('chapter-list'),
      chaptersSelectAll: byId('chapters-select-all'),
      chaptersClearAll: byId('chapters-clear-all'),
      patternList: byId('pattern-list'),
      patternsSelectAll: byId('patterns-select-all'),
      flagFilterList: byId('flag-filter-list'),
      flagFilterSelectAll: byId('flag-filter-select-all'),
      setupFlagBtns: {
        0: byId('setup-flag-level-0-btn'),
        1: byId('setup-flag-level-1-btn'),
        2: byId('setup-flag-level-2-btn'),
        3: byId('setup-flag-level-3-btn'),
      },
      setupFlagCounts: {
        0: byId('setup-flag-level-0-count'),
        1: byId('setup-flag-level-1-count'),
        2: byId('setup-flag-level-2-count'),
        3: byId('setup-flag-level-3-count'),
      },
      difficultyFilterList: byId('difficulty-filter-list'),
      difficultyFilterSelectAll: byId('difficulty-filter-select-all'),
      setupDifficultyBtns: {
        1: byId('setup-difficulty-1-btn'),
        2: byId('setup-difficulty-2-btn'),
        3: byId('setup-difficulty-3-btn'),
      },
      setupDifficultyCounts: {
        1: byId('setup-difficulty-1-count'),
        2: byId('setup-difficulty-2-count'),
        3: byId('setup-difficulty-3-count'),
      },
      setupMatchSummary: byId('setup-match-summary'),
      setupMatchHint: byId('setup-match-hint'),
      startQuizBtn: byId('start-quiz-btn'),
      setupPlayerName: byId('setup-player-name'),
      setupLevelBadge: byId('setup-level-badge'),
      setupLevelTitle: byId('setup-level-title'),
      setupTotalExp: byId('setup-total-exp'),
      setupLevelNext: byId('setup-level-next'),
      setupExpFill: byId('setup-exp-fill'),
      setupHpHearts: byId('setup-hp-hearts'),
      setupHpText: byId('setup-hp-text'),
      setupItemStrip: byId('setup-item-strip'),
      // Result (10)
      resultRing: byId('result-ring'),
      resultPercent: byId('result-percent'),
      resultHeading: byId('result-heading'),
      resultSubtitle: byId('result-subtitle'),
      resultExpSummary: byId('result-exp-summary'),
      resultStreakPreview: byId('result-streak-preview'),
      resultRetryWrongBtn: byId('result-retry-wrong-btn'),
      resultRetrySameBtn: byId('result-retry-same-btn'),
      resultBackSetupBtn: byId('result-back-setup-btn'),
      resultItemList: byId('result-item-list'),
      // Records tab 4 (12)
      recordsResetLevelBtn: byId('records-reset-level-btn'),
      recordsResetBtn: byId('records-reset-btn'),
      statAttempted: byId('stat-attempted'),
      statAccuracy: byId('stat-accuracy'),
      statWeak: byId('stat-weak'),
      statMastered: byId('stat-mastered'),
      filterChapter: byId('filter-chapter'),
      filterPattern: byId('filter-pattern'),
      filterFlag: byId('filter-flag'),
      filterDifficulty: byId('filter-difficulty'),
      filterStatusGroup: byId('filter-status-group'),
      recordsPracticeWeakBtn: byId('records-practice-weak-btn'),
      recordsList: byId('records-list'),
    };
    return els;
  }

  function ensureElements() {
    if (!els) collectElements();
    return els;
  }

  // =========================================================================
  // 1. 街画面（Setup View）
  // =========================================================================

  function updateGlobalWeakBadge() {
    const el = ensureElements();
    const storage = getStorage();
    if (!el.navWeakBadge || !storage) return;
    const all = getAllQuestions();
    let weakCount = 0;
    for (const q of all) {
      if (storage.getStats(q.key).isWeak) weakCount += 1;
    }
    if (weakCount > 0) {
      el.navWeakBadge.textContent = String(weakCount);
      el.navWeakBadge.hidden = false;
    } else {
      el.navWeakBadge.hidden = true;
    }
  }

  function updateThemeButton() {
    const el = ensureElements();
    if (!el.themeToggleBtn) return;
    const theme = getTheme();
    const st = getAppState();
    const mode = theme ? theme.getMode() : (st && st.theme) || 'system';
    const effective = theme ? theme.getEffectiveTheme() : mode === 'dark' ? 'dark' : 'light';
    const info = theme
      ? theme.getToggleLabelInfo(mode, effective)
      : {
          mode,
          text: mode === 'dark' ? '🌙 ダーク' : mode === 'light' ? '☀️ ライト' : '🌓 自動',
          ariaLabel: `テーマ: ${mode}`,
          title: `テーマ: ${mode}`,
        };
    el.themeToggleBtn.textContent = info.text;
    el.themeToggleBtn.setAttribute('data-theme-mode', info.mode);
    el.themeToggleBtn.setAttribute('aria-label', info.ariaLabel);
    el.themeToggleBtn.title = info.title;
  }

  function renderSetupItemStrip() {
    const el = ensureElements();
    const storage = getStorage();
    if (!el.setupItemStrip || !storage) return;
    const items = storage.getItems();
    const total = Object.values(items).reduce((s, n) => s + n, 0);
    if (total === 0) {
      el.setupItemStrip.innerHTML =
        '<span class="setup-item-chip is-empty">🎒 所持アイテムなし（正解すると20%でドロップ！）</span>';
      return;
    }
    el.setupItemStrip.innerHTML = storage.ITEM_DEFS.filter((def) => (items[def.id] || 0) > 0)
      .map((def) => {
        const count = items[def.id] || 0;
        const rarityCls =
          def.rarity === 'rare' ? 'is-rare' : def.rarity === 'uncommon' ? 'is-uncommon' : '';
        return `<span class="setup-item-chip ${rarityCls}" title="${escapeHtml(def.fullName)}：${escapeHtml(def.shortDesc)}">${escapeHtml(def.icon)} ${escapeHtml(def.kanaName)} ×${count}</span>`;
      })
      .join('');
  }

  function renderLevelCard() {
    const el = ensureElements();
    const storage = getStorage();
    if (!storage) return;
    const info = storage.getLevelInfo();
    if (el.setupPlayerName) el.setupPlayerName.textContent = storage.getDisplayPlayerName();
    notifyHook('onUpdatePlayerNameForm');
    if (el.setupLevelBadge) {
      el.setupLevelBadge.textContent = info.isMax ? `Lv.${info.level} MAX` : `Lv.${info.level}`;
    }
    if (el.setupLevelTitle) el.setupLevelTitle.textContent = info.title;
    if (el.setupTotalExp) el.setupTotalExp.textContent = `累計 ${info.totalExp} EXP`;
    if (el.setupLevelNext) {
      el.setupLevelNext.textContent = info.isMax
        ? '最大レベル到達！'
        : `次のLvまであと ${info.expToNext} EXP`;
    }
    if (el.setupExpFill) el.setupExpFill.style.width = `${info.progressPct}%`;
    const fx = getEffectsUI();
    if (fx && typeof fx.renderHpInto === 'function') fx.renderHpInto(el.setupHpHearts, el.setupHpText);
    renderSetupItemStrip();
  }

  function setToggleState(btn, attr, isActive) {
    if (!btn) return;
    btn.classList.toggle('is-selected', isActive);
    btn.setAttribute(attr, String(isActive));
  }

  function renderSetupModeAndInputButtons(el, st) {
    setToggleState(el.modeNormalBtn, 'aria-checked', st.studyMode === 'normal');
    setToggleState(el.modeWeakBtn, 'aria-checked', st.studyMode === 'weak');
    setToggleState(el.inputChoiceBtn, 'aria-pressed', st.selectedInputModes.has('choice'));
    setToggleState(el.inputTypingBtn, 'aria-pressed', st.selectedInputModes.has('typing'));
  }

  function renderChapterCards(el, st) {
    const grading = getGrading();
    const storage = getStorage();
    if (!el.chapterList || !grading || !storage) return;
    el.chapterList.innerHTML = getChapters()
      .map((ch) => {
        const isSelected = st.selectedChapterIds.has(ch.id);
        const chPool = grading.buildQuestionPool([ch], [ch.id], grading.PATTERN_ORDER);
        let weakCount = 0;
        let masteredCount = 0;
        for (const q of chPool) {
          const stat = storage.getStats(q.key);
          if (stat.isWeak) weakCount += 1;
          if (stat.status === 'mastered') masteredCount += 1;
        }
        const masteryPct = chPool.length > 0 ? Math.round((masteredCount / chPool.length) * 100) : 0;

        return `
          <button type="button" class="select-card ${isSelected ? 'is-selected' : ''}" data-chapter-id="${escapeHtml(ch.id)}" aria-pressed="${isSelected}">
            <div class="select-card-top">
              <span class="chapter-code">${escapeHtml(ch.code)}</span>
              <span class="check-box" aria-hidden="true">✓</span>
            </div>
            <h3 class="chapter-title">${escapeHtml(ch.title)}</h3>
            <p class="chapter-desc">${escapeHtml(ch.description || '')}</p>
            <div class="chapter-meta">
              <span>文章 ${ch.sentences.length} / 単語 ${ch.words.length} / 熟語 ${(ch.idioms || []).length}</span>
              ${weakCount > 0 ? `<span class="chapter-weak-tag">苦手 ${weakCount}</span>` : `<span>マスター ${masteryPct}%</span>`}
            </div>
            <div class="mini-bar" aria-hidden="true"><div class="mini-bar-fill" style="width: ${masteryPct}%"></div></div>
          </button>
        `;
      })
      .join('');
  }

  function renderPatternCards(el, st) {
    const grading = getGrading();
    if (!el.patternList || !grading) return;
    el.patternList.innerHTML = grading.PATTERN_ORDER.map((patternId) => {
      const p = grading.PATTERNS[patternId];
      const isSelected = st.selectedPatternIds.has(patternId);
      return `
        <button type="button" class="select-card ${isSelected ? 'is-selected' : ''}" data-pattern-id="${escapeHtml(patternId)}" aria-pressed="${isSelected}">
          <div class="select-card-top">
            <span class="pattern-title">${escapeHtml(p.label)}</span>
            <span class="check-box" aria-hidden="true">✓</span>
          </div>
          <span class="pattern-desc">${escapeHtml(p.description)}</span>
        </button>
      `;
    }).join('');
  }

  function updateFilterCardDom(btn, countEl, isSelected, count) {
    setToggleState(btn, 'aria-pressed', isSelected);
    if (countEl) {
      countEl.textContent = `該当：${count}問`;
    }
  }

  function formatSelectedLevelsText(levels, selectedSet, labels, allLabel) {
    if (selectedSet.size === levels.length) return allLabel;
    return `${levels
      .filter((lv) => selectedSet.has(lv))
      .map((lv) => labels[lv])
      .join('・')}のみ`;
  }

  function renderFlagFilterCards(el, st, rawPool) {
    const storage = getStorage();
    if (!storage) return;
    const flagCounts = [0, 0, 0, 0];
    const diffSet = st.includedDifficulties;
    for (const q of rawPool) {
      if (diffSet && !diffSet.has(storage.normalizeDifficulty(q.difficulty))) continue;
      flagCounts[storage.getFlagLevel(q.key)] += 1;
    }
    storage.FLAG_LEVELS.forEach((lv) => {
      updateFilterCardDom(
        el.setupFlagBtns && el.setupFlagBtns[lv],
        el.setupFlagCounts && el.setupFlagCounts[lv],
        st.includedFlagLevels.has(lv),
        flagCounts[lv]
      );
    });
  }

  function renderDifficultyFilterCards(el, st, rawPool) {
    const storage = getStorage();
    if (!storage) return;
    const diffCounts = { 1: 0, 2: 0, 3: 0 };
    const flagSet = st.includedFlagLevels;
    for (const q of rawPool) {
      if (flagSet && !flagSet.has(storage.getFlagLevel(q.key))) continue;
      diffCounts[storage.normalizeDifficulty(q.difficulty)] += 1;
    }
    storage.DIFFICULTY_LEVELS.forEach((lv) => {
      updateFilterCardDom(
        el.setupDifficultyBtns && el.setupDifficultyBtns[lv],
        el.setupDifficultyCounts && el.setupDifficultyCounts[lv],
        Boolean(st.includedDifficulties && st.includedDifficulties.has(lv)),
        diffCounts[lv]
      );
    });
  }

  function renderLaunchSummary(el, st, rawPool) {
    const storage = getStorage();
    const qs = getQuizSession();
    if (!storage || !qs) return;
    const pool = qs.getSelectedPool(st);
    const weakPool = qs.getWeakQuestionsFromPool(pool);

    if (el.setupWeakCount) {
      el.setupWeakCount.textContent = `${weakPool.length}問`;
      el.setupWeakCount.classList.toggle('is-zero', weakPool.length === 0);
    }

    const activePool = st.studyMode === 'weak' ? weakPool : pool;
    const limitNum = Math.min(getQuestionsPerSet(), activePool.length);

    let summary = '出題候補：0問';
    let hint = '';
    let canStart = false;

    if (st.selectedInputModes.size === 0) {
      hint = '解答形式（選択式・文字入力式）を1つ以上選択してください';
    } else if (st.selectedChapterIds.size === 0 || st.selectedPatternIds.size === 0) {
      hint = '章と出題パターンを1つ以上選択してください';
    } else if (rawPool.length === 0) {
      hint = st.selectedInputModes.has('choice')
        ? '選択中の章とパターンの組み合わせに該当する問題がありません。別の章やパターンを選択してください'
        : '和訳問題は選択式のみ対応しています。「選択式」をONにするか、英訳パターンを選択してください';
    } else if (st.includedFlagLevels.size === 0) {
      hint = '「フラグなし」「フラグ1」「フラグ2」「フラグ3」から1つ以上選択してください';
    } else if (!st.includedDifficulties || st.includedDifficulties.size === 0) {
      hint = '「★ かんたん」「★★ ふつう」「★★★ むずかしい」から1つ以上選択してください';
    } else if (activePool.length === 0) {
      summary = st.studyMode === 'weak' ? '苦手問題：0問' : '出題候補：0問';
      hint =
        st.studyMode === 'weak'
          ? '選択中の条件に合う苦手問題はありません。通常モードやフラグ・難易度の条件を確認してください。'
          : '選択中の条件に合う問題がありません。フラグや難易度の条件を確認してください。';
    } else {
      const modeText = st.studyMode === 'weak' ? '苦手復習' : '通常';
      const inputText =
        st.selectedInputModes.size === 2
          ? '選択式＋文字入力式（英訳ランダム／和訳は選択式）'
          : st.selectedInputModes.has('typing')
            ? '文字入力式（英訳のみ）'
            : '選択式';
      const flagText = formatSelectedLevelsText(
        storage.FLAG_LEVELS,
        st.includedFlagLevels,
        storage.FLAG_LABELS,
        'フラグすべて'
      );
      const difficultyText = formatSelectedLevelsText(
        storage.DIFFICULTY_LEVELS,
        st.includedDifficulties,
        storage.DIFFICULTY_LABELS,
        '難易度すべて'
      );
      summary = `${limitNum}問を出題（候補 ${activePool.length}問）`;
      hint = `${modeText}モード・${inputText}・${st.selectedChapterIds.size}章 / ${st.selectedPatternIds.size}パターン / ${flagText} / ${difficultyText}`;
      canStart = true;
    }

    if (el.setupMatchSummary) el.setupMatchSummary.textContent = summary;
    if (el.setupMatchHint) el.setupMatchHint.textContent = hint;
    if (el.startQuizBtn) el.startQuizBtn.disabled = !canStart;
  }

  function renderSetupView() {
    const el = ensureElements();
    const st = getAppState();
    if (!st) return;

    const qs = getQuizSession();
    if (qs && typeof qs.renderAutosaveBanner === 'function') {
      qs.renderAutosaveBanner();
    }
    renderLevelCard();

    if (el.sampleDataNotice) {
      el.sampleDataNotice.hidden = !getChapters().some((c) => c.isSample);
    }

    renderSetupModeAndInputButtons(el, st);
    renderChapterCards(el, st);
    renderPatternCards(el, st);

    const rawPool = qs && typeof qs.getRawSelectedPool === 'function' ? qs.getRawSelectedPool(st) : [];
    renderFlagFilterCards(el, st, rawPool);
    renderDifficultyFilterCards(el, st, rawPool);
    renderLaunchSummary(el, st, rawPool);
  }

  // =========================================================================
  // 2. 結果画面（Result View）
  // =========================================================================

  function renderResultSummary(el, st, sess, summary) {
    const storage = getStorage();
    const { total, correctCount, percent, wrongQuestions } = summary;
    if (el.resultRing && el.resultRing.style) {
      el.resultRing.style.setProperty('--score-deg', `${Math.round((percent / 100) * 360)}deg`);
    }
    if (el.resultPercent) el.resultPercent.textContent = `${percent}%`;

    if (el.resultHeading) {
      if (percent === 100) {
        el.resultHeading.textContent = 'パーフェクト！全問正解です！';
      } else if (percent >= 80) {
        el.resultHeading.textContent = 'とてもよくできました！';
      } else if (percent >= 50) {
        el.resultHeading.textContent = 'いい調子です！間違えた問題を復習しましょう';
      } else {
        el.resultHeading.textContent = 'おつかれさま！苦手問題から復習してみましょう';
      }
    }

    if (el.resultSubtitle) {
      const noRecordSuffix =
        sess.recordHistory === false ? '（このやり直しは学習記録には反映されていません）' : '';
      const dState = sess.dungeonState || st.dungeonState;
      const dungeonPrefix =
        dState && dState.dungeon
          ? `🗺️ ${dState.dungeon.name}（${dState.floorLabel}） クリア！ — `
          : '';
      el.resultSubtitle.textContent = `${dungeonPrefix}${total}問中 ${correctCount}問 正解しました${noRecordSuffix}`;
    }

    if (el.resultExpSummary && storage) {
      const lvInfo = storage.getLevelInfo();
      const gained = sess.totalGainedExp || 0;
      const nextText = lvInfo.isMax ? '最大レベル到達！' : `次のLvまであと ${lvInfo.expToNext} EXP`;
      const pName = storage.getDisplayPlayerName();
      el.resultExpSummary.innerHTML = `
        <span class="result-exp-pill">獲得 +${gained} EXP</span>
        <span>${escapeHtml(pName)}（Lv.${lvInfo.level}「${escapeHtml(lvInfo.title)}」・${nextText}）</span>
      `;
    }

    if (el.resultStreakPreview) {
      const curStreak = normalizeStreak(sess.dungeonStreak || st.dungeonStreak);
      const nextBonus = curStreak;
      el.resultStreakPreview.textContent = `🔥 現在 ${curStreak}連戦目！このまま「次のダンジョンへ進む」と次は全問 +${nextBonus} EXP ボーナス（※街に戻るとリセット）`;
      el.resultStreakPreview.hidden = false;
    }

    if (el.resultRetryWrongBtn) {
      el.resultRetryWrongBtn.hidden = wrongQuestions.length === 0;
      if (wrongQuestions.length > 0) {
        el.resultRetryWrongBtn.textContent = `間違えた ${wrongQuestions.length}問 だけ復習する（記録なし）`;
      }
    }
  }

  function renderRecordRowHtml({ q, stats, prefixHtml, showPos, answerLabel, accText }) {
    const fx = getEffectsUI();
    const storage = getStorage();
    const flagHtml = fx && typeof fx.renderFlagGroupHtml === 'function' ? fx.renderFlagGroupHtml(q.key) : '';
    const statusLabel = fx && typeof fx.getStatusLabel === 'function' ? fx.getStatusLabel(stats.status) : stats.status;
    const histHtml = fx && typeof fx.renderHistoryStripHtml === 'function' ? fx.renderHistoryStripHtml(stats.history) : '';
    const posTag = showPos && q.pos ? `<span class="tag tag-pos">${escapeHtml(q.pos)}</span>` : '';
    const diffLevel =
      storage && typeof storage.normalizeDifficulty === 'function'
        ? storage.normalizeDifficulty(q.difficulty)
        : 2;
    const diffLabel =
      (storage && storage.DIFFICULTY_LABELS && storage.DIFFICULTY_LABELS[diffLevel]) || '★★ ふつう';
    const diffTag = `<span class="tag tag-difficulty is-difficulty-${diffLevel}">${escapeHtml(diffLabel)}</span>`;
    return `
      <div class="record-row">
        <div class="record-main">
          <div class="record-tags">
            ${prefixHtml || ''}
            <span class="tag tag-chapter">${escapeHtml(q.chapterCode)}</span>
            <span class="tag tag-pattern">${escapeHtml(q.pattern.shortLabel)}</span>
            ${diffTag}
            ${posTag}
            ${flagHtml}
          </div>
          <div class="record-prompt">${escapeHtml(q.prompt)}</div>
          <div class="record-answer">${answerLabel}：${escapeHtml(q.answer)}</div>
        </div>
        <div class="record-right">
          <div class="record-stats-line">
            <span class="status-pill is-${escapeHtml(stats.status)}">${escapeHtml(statusLabel)}</span>
            <span>${accText}</span>
          </div>
          <div class="history-strip" title="過去10回の正誤（右ほど新しい）">${histHtml}</div>
        </div>
      </div>
    `;
  }

  function renderResultItemList(el, sess) {
    const storage = getStorage();
    if (!el.resultItemList || !storage) return;
    el.resultItemList.innerHTML = sess.results
      .map((entry) => {
        const q = entry.question;
        const stats = storage.getStats(q.key);
        const accText = stats.accuracy !== null ? `正答率 ${Math.round(stats.accuracy * 100)}%` : '正答率 —';
        const prefixHtml = `<span class="session-mark ${entry.isCorrect ? 'is-ok' : 'is-ng'}">${entry.isCorrect ? '○' : '×'}</span>`;
        return renderRecordRowHtml({ q, stats, prefixHtml, showPos: false, answerLabel: '正解', accText });
      })
      .join('');
  }

  function renderResultView(options) {
    const el = ensureElements();
    const st = getAppState();
    const sess = st && st.session;
    const storage = getStorage();
    if (!sess || !storage) return;

    storage.clearAutosave();
    notifyHook('onSwitchView', 'result');

    const total = sess.results.length;
    const correctCount = sess.results.filter((r) => r.isCorrect).length;
    const percent = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const wrongQuestions = sess.results.filter((r) => !r.isCorrect).map((r) => r.question);

    const battleStats = getBattleStats();
    if (battleStats && sess.recordHistory !== false && !sess.clearRecorded) {
      sess.clearRecorded = true;
      battleStats.recordFloorClear({
        dungeonState: sess.dungeonState || st.dungeonState,
        isPerfect: total > 0 && correctCount === total,
        playerLevel: storage.getLevelInfo().level,
      });
    }

    if (options && options.playBgm) {
      callAudio('scheduleClearBgm', percent === 100);
    }

    renderResultSummary(el, st, sess, { total, correctCount, percent, wrongQuestions });
    renderResultItemList(el, sess);
  }

  // =========================================================================
  // 3. 戦績タブ④（問題一覧・Records View）
  // =========================================================================

  function populateRecordsFilters() {
    const el = ensureElements();
    const st = getAppState();
    const grading = getGrading();
    if (!st || !st.recordsFilter) return;

    if (el.filterChapter) {
      el.filterChapter.innerHTML =
        '<option value="all">すべての章</option>' +
        getChapters()
          .map(
            (c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.code)}: ${escapeHtml(c.title)}</option>`
          )
          .join('');
      el.filterChapter.value = st.recordsFilter.chapterId;
    }

    if (el.filterPattern && grading) {
      el.filterPattern.innerHTML =
        '<option value="all">すべてのパターン</option>' +
        grading.PATTERN_ORDER.map(
          (id) => `<option value="${escapeHtml(id)}">${escapeHtml(grading.PATTERNS[id].label)}</option>`
        ).join('');
      el.filterPattern.value = st.recordsFilter.patternId;
    }

    if (el.filterFlag) {
      el.filterFlag.value = st.recordsFilter.flag;
    }

    if (el.filterDifficulty) {
      el.filterDifficulty.value = st.recordsFilter.difficulty || 'all';
    }
  }

  function matchesRecordsFilter(q, stats, flagLevel) {
    const st = getAppState();
    const storage = getStorage();
    if (!st || !st.recordsFilter || !storage) return false;
    const f = st.recordsFilter;
    if (f.chapterId !== 'all' && q.chapterId !== f.chapterId) return false;
    if (f.patternId !== 'all' && q.patternId !== f.patternId) return false;
    if (!storage.matchesFlagFilter(flagLevel, f.flag)) return false;
    if (!storage.matchesDifficultyFilter(q.difficulty, f.difficulty)) return false;
    if (f.status !== 'all' && stats.status !== f.status) return false;
    return true;
  }

  function renderRecordsStats(el, allQuestions) {
    const storage = getStorage();
    let attemptedCount = 0;
    let totalAttempts = 0;
    let totalCorrect = 0;
    let weakCount = 0;
    let masteredCount = 0;

    const enriched = allQuestions.map((q) => {
      const stats = storage.getStats(q.key);
      if (stats.attempts > 0) {
        attemptedCount += 1;
        totalAttempts += stats.attempts;
        totalCorrect += stats.correctCount;
      }
      if (stats.isWeak) weakCount += 1;
      if (stats.status === 'mastered') masteredCount += 1;
      return { q, stats, flagLevel: storage.getFlagLevel(q.key) };
    });

    if (el.statAttempted) el.statAttempted.textContent = `${attemptedCount} / ${allQuestions.length}`;
    if (el.statAccuracy) {
      el.statAccuracy.textContent =
        totalAttempts > 0 ? `${Math.round((totalCorrect / totalAttempts) * 100)}%` : '—';
    }
    if (el.statWeak) el.statWeak.textContent = `${weakCount}問`;
    if (el.statMastered) el.statMastered.textContent = `${masteredCount}問`;
    return enriched;
  }

  function getRecordsFilterKey(st) {
    const f = (st && st.recordsFilter) || {};
    return `${f.chapterId || 'all'}|${f.patternId || 'all'}|${f.flag || 'all'}|${f.difficulty || 'all'}|${f.status || 'all'}`;
  }

  function formatRecordsRowHtml({ q, stats }) {
    const accText =
      stats.attempts > 0
        ? `${Math.round(stats.accuracy * 100)}%（${stats.correctCount}/${stats.attempts}）`
        : '未挑戦';
    return renderRecordRowHtml({ q, stats, prefixHtml: '', showPos: true, answerLabel: '答え', accText });
  }

  function formatRecordsMetaText(shownCount, filteredCount, totalCount) {
    if (filteredCount === totalCount) {
      return `表示中：${shownCount} / ${filteredCount}問（全${totalCount}問）`;
    }
    return `表示中：${shownCount} / ${filteredCount}問（全${totalCount}問中）`;
  }

  function formatLoadMoreLabel(remaining) {
    const nextBatch = Math.min(RECORDS_PAGE_SIZE, remaining);
    return `さらに ${nextBatch} 件を表示（残り ${remaining} 問）`;
  }

  function renderRecordsListItems(el, filtered, totalCount) {
    if (!el.recordsList) return;
    lastFilteredRecords = filtered;
    lastTotalRecordsCount = totalCount;

    if (filtered.length === 0) {
      el.recordsList.innerHTML =
        `<div class="records-list-meta" id="records-list-meta">${escapeHtml(formatRecordsMetaText(0, 0, totalCount))}</div>` +
        '<div class="empty-state">条件に一致する問題はありません。</div>';
      return;
    }

    const shownCount = Math.min(recordsVisibleCount, filtered.length);
    const remaining = filtered.length - shownCount;
    const rowsHtml = filtered.slice(0, shownCount).map(formatRecordsRowHtml).join('');
    const loadMoreHtml =
      remaining > 0
        ? `<div class="records-load-more-wrap" id="records-load-more-wrap"><button type="button" class="btn btn-outline records-load-more-btn" id="records-load-more-btn" data-records-load-more="true">${escapeHtml(formatLoadMoreLabel(remaining))}</button></div>`
        : '';

    el.recordsList.innerHTML =
      `<div class="records-list-meta" id="records-list-meta">${escapeHtml(formatRecordsMetaText(shownCount, filtered.length, totalCount))}</div>` +
      `<div class="records-items" id="records-items">${rowsHtml}</div>` +
      loadMoreHtml;
  }

  function loadMoreRecordsItems(el) {
    if (!el.recordsList || lastFilteredRecords.length === 0) return;
    const prevShown = Math.min(recordsVisibleCount, lastFilteredRecords.length);
    if (prevShown >= lastFilteredRecords.length) return;

    recordsVisibleCount = Math.min(prevShown + RECORDS_PAGE_SIZE, lastFilteredRecords.length);
    const nextSlice = lastFilteredRecords.slice(prevShown, recordsVisibleCount);
    const remaining = lastFilteredRecords.length - recordsVisibleCount;

    const itemsContainer = el.recordsList.querySelector('#records-items');
    if (itemsContainer && typeof itemsContainer.insertAdjacentHTML === 'function') {
      itemsContainer.insertAdjacentHTML('beforeend', nextSlice.map(formatRecordsRowHtml).join(''));
      const metaEl = el.recordsList.querySelector('#records-list-meta');
      if (metaEl) {
        metaEl.textContent = formatRecordsMetaText(
          recordsVisibleCount,
          lastFilteredRecords.length,
          lastTotalRecordsCount
        );
      }
      const loadMoreWrap = el.recordsList.querySelector('#records-load-more-wrap');
      const loadMoreBtn = el.recordsList.querySelector('#records-load-more-btn');
      if (remaining > 0 && loadMoreBtn) {
        loadMoreBtn.textContent = formatLoadMoreLabel(remaining);
      } else if (loadMoreWrap && typeof loadMoreWrap.remove === 'function') {
        loadMoreWrap.remove();
      }
      return;
    }

    renderRecordsListItems(el, lastFilteredRecords, lastTotalRecordsCount);
  }

  function renderRecordsView() {
    const el = ensureElements();
    const st = getAppState();
    const storage = getStorage();
    if (!st || !storage) return;

    populateRecordsFilters();
    const allQuestions = getAllQuestions();
    const enriched = renderRecordsStats(el, allQuestions);

    const filterKey = getRecordsFilterKey(st);
    if (filterKey !== lastRecordsFilterKey) {
      lastRecordsFilterKey = filterKey;
      recordsVisibleCount = RECORDS_PAGE_SIZE;
    }

    if (el.filterStatusGroup) {
      el.filterStatusGroup.querySelectorAll('.chip').forEach((chip) => {
        chip.classList.toggle('is-selected', chip.dataset.status === st.recordsFilter.status);
      });
    }

    const filtered = enriched.filter(({ q, stats, flagLevel }) =>
      matchesRecordsFilter(q, stats, flagLevel)
    );
    const filteredWeakQuestions = filtered.filter((e) => e.stats.isWeak).map((e) => e.q);

    if (el.recordsPracticeWeakBtn) {
      el.recordsPracticeWeakBtn.hidden =
        filteredWeakQuestions.length === 0 || st.recordsReturnView === 'quiz';
      el.recordsPracticeWeakBtn.textContent = `絞り込んだ苦手 ${filteredWeakQuestions.length}問 を復習する`;
      if (el.recordsPracticeWeakBtn.dataset) {
        el.recordsPracticeWeakBtn.dataset.weakCount = String(filteredWeakQuestions.length);
      }
    }

    renderRecordsListItems(el, filtered, allQuestions.length);
  }

  // =========================================================================
  // イベント登録 ＆ 初期化
  // =========================================================================

  function toggleSetMember(set, value) {
    if (set.has(value)) {
      set.delete(value);
    } else {
      set.add(value);
    }
    notifyHook('onPersistSettings');
    renderSetupView();
  }

  function bindSetupFilterEvents(el) {
    const updateSetup = () => {
      notifyHook('onPersistSettings');
      renderSetupView();
    };
    if (el.chapterList) {
      el.chapterList.addEventListener('click', (e) => {
        const card = closestTarget(e, '[data-chapter-id]');
        const st = getAppState();
        if (card && st) toggleSetMember(st.selectedChapterIds, card.dataset.chapterId);
      });
    }
    if (el.chaptersSelectAll) {
      el.chaptersSelectAll.addEventListener('click', () => {
        const st = getAppState();
        if (!st) return;
        getChapters().forEach((c) => st.selectedChapterIds.add(c.id));
        updateSetup();
      });
    }
    if (el.chaptersClearAll) {
      el.chaptersClearAll.addEventListener('click', () => {
        const st = getAppState();
        if (!st) return;
        st.selectedChapterIds.clear();
        updateSetup();
      });
    }
    if (el.patternList) {
      el.patternList.addEventListener('click', (e) => {
        const card = closestTarget(e, '[data-pattern-id]');
        const st = getAppState();
        if (card && st) toggleSetMember(st.selectedPatternIds, card.dataset.patternId);
      });
    }
    if (el.patternsSelectAll) {
      el.patternsSelectAll.addEventListener('click', () => {
        const st = getAppState();
        const grading = getGrading();
        if (!st || !grading) return;
        grading.PATTERN_ORDER.forEach((id) => st.selectedPatternIds.add(id));
        updateSetup();
      });
    }
    if (el.flagFilterList) {
      el.flagFilterList.addEventListener('click', (e) => {
        const card = closestTarget(e, '[data-flag-level]');
        const st = getAppState();
        if (!card || !st) return;
        const lv = Number(card.dataset.flagLevel);
        if (Number.isInteger(lv) && lv >= 0 && lv <= 3) toggleSetMember(st.includedFlagLevels, lv);
      });
    }
    if (el.flagFilterSelectAll) {
      el.flagFilterSelectAll.addEventListener('click', () => {
        const st = getAppState();
        const storage = getStorage();
        if (!st || !storage) return;
        st.includedFlagLevels = new Set(storage.FLAG_LEVELS);
        updateSetup();
      });
    }
    if (el.difficultyFilterList) {
      el.difficultyFilterList.addEventListener('click', (e) => {
        const card = closestTarget(e, '[data-difficulty]');
        const st = getAppState();
        if (!card || !st || !st.includedDifficulties) return;
        const lv = Number(card.dataset.difficulty);
        if (Number.isInteger(lv) && lv >= 1 && lv <= 3) {
          toggleSetMember(st.includedDifficulties, lv);
        }
      });
    }
    if (el.difficultyFilterSelectAll) {
      el.difficultyFilterSelectAll.addEventListener('click', () => {
        const st = getAppState();
        const storage = getStorage();
        if (!st || !storage) return;
        st.includedDifficulties = new Set(storage.DIFFICULTY_LEVELS);
        updateSetup();
      });
    }
  }

  function bindSetupEvents(el) {
    [el.modeNormalBtn, el.modeWeakBtn].forEach((btn) => {
      if (!btn) return;
      btn.addEventListener('click', () => {
        const st = getAppState();
        if (!st) return;
        st.studyMode = btn.dataset.studyMode;
        notifyHook('onPersistSettings');
        renderSetupView();
      });
    });

    [el.inputChoiceBtn, el.inputTypingBtn].forEach((btn) => {
      if (!btn) return;
      btn.addEventListener('click', () => {
        const st = getAppState();
        if (!st) return;
        toggleSetMember(st.selectedInputModes, btn.dataset.inputMode);
      });
    });

    bindSetupFilterEvents(el);

    if (el.startQuizBtn) {
      el.startQuizBtn.addEventListener('click', () => notifyHook('onStartQuiz'));
    }
    if (el.recordsOpenBtn) {
      el.recordsOpenBtn.addEventListener('click', () => notifyHook('onOpenRecordsFromSetup'));
    }
    if (el.themeToggleBtn) {
      el.themeToggleBtn.addEventListener('click', () => {
        const st = getAppState();
        if (!st) return;
        const theme = getTheme();
        if (theme) {
          st.theme = theme.cycleMode();
        } else {
          const order = ['system', 'dark', 'light'];
          st.theme = order[(order.indexOf(st.theme) + 1) % order.length];
        }
        notifyHook('onPersistSettings');
        updateThemeButton();
      });
    }
  }

  function bindResultEvents(el) {
    if (el.resultRetryWrongBtn) {
      el.resultRetryWrongBtn.addEventListener('click', () => {
        const st = getAppState();
        if (!st || !st.session) return;
        const wrongQuestions = st.session.results
          .filter((r) => !r.isCorrect)
          .map((r) => r.question);
        notifyHook('onStartQuiz', wrongQuestions, 'retry', { recordHistory: false });
      });
    }

    if (el.resultRetrySameBtn) {
      el.resultRetrySameBtn.addEventListener('click', () =>
        notifyHook('onStartQuiz', null, null, { advanceDungeon: true })
      );
    }

    if (el.resultBackSetupBtn) {
      el.resultBackSetupBtn.addEventListener('click', () => {
        const st = getAppState();
        const storage = getStorage();
        if (!st || !storage) return;
        const needHeal = storage.getHp() < storage.MAX_HP;
        const battleStats = getBattleStats();
        if (battleStats) {
          battleStats.finalizeCurrentRun('return');
          notifyHook('onPublishRanking');
        }
        st.dungeonStreak = 1;
        st.dungeonState = null;
        if (needHeal) {
          storage.healHp(storage.MAX_HP);
          callAudio('playHealSound');
        }
        notifyHook('onSwitchView', 'setup');
        if (needHeal) {
          const fx = getEffectsUI();
          if (fx && typeof fx.showEffectToast === 'function') {
            fx.showEffectToast('🏠 街の宿屋で休み、HPが全回復した！');
          }
        }
      });
    }

    if (el.resultItemList) {
      el.resultItemList.addEventListener('click', (e) => {
        const btn = closestTarget(e, '[data-flag-key][data-flag-level]');
        const storage = getStorage();
        if (!btn || !storage) return;
        storage.toggleFlagLevel(btn.dataset.flagKey, Number(btn.dataset.flagLevel));
        renderResultView();
      });
    }
  }

  function handleResetBattleRecord() {
    const st = getAppState();
    const storage = getStorage();
    if (!st || !storage || st.recordsReturnView === 'quiz') return;
    const ok = global.confirm(
      '戦績をリセットしますか？\nLv（Lv.1 / 0 EXP）・HP（10/10）・所持アイテム（すべて0個）・発動中バフ・累計戦績・連続ダンジョンランキング・図鑑・日別カレンダーがリセットされます。\n※みんなの順位の登録データも削除されます。\n※過去10回の成績・フラグ・主人公名はそのまま残ります。'
    );
    if (!ok) return;
    storage.resetBattleRecord();
    notifyHook('onDeleteRanking');
    st.buffs.overdrive = { active: false, guaranteedLeft: 0 };
    st.buffs.darkAegis = { active: false, guaranteedLeft: 0 };
    st.dungeonStreak = 1;
    st.dungeonState = null;
    notifyHook('onAfterBattleRecordReset');
    renderLevelCard();
    const qs = getQuizSession();
    if (qs && typeof qs.renderAutosaveBanner === 'function') {
      qs.renderAutosaveBanner();
    }
    const brUi = getBattleRecordUI();
    if (st.view === 'records' && brUi && typeof brUi.renderActiveTab === 'function') {
      brUi.renderActiveTab();
    }
  }

  function handleResetHistory() {
    const st = getAppState();
    const storage = getStorage();
    if (!st || !storage || st.recordsReturnView === 'quiz') return;
    const ok = global.confirm(
      '成績をリセットしますか？\nこれまでの過去10回分の正誤記録がすべて削除されます。\n※Lv・経験値・HP・所持アイテム・累計戦績・ランキング・図鑑はそのまま残ります。'
    );
    if (!ok) return;
    storage.clearAllHistory();
    renderRecordsView();
    updateGlobalWeakBadge();
    const brUi = getBattleRecordUI();
    if (
      st.view === 'records' &&
      brUi &&
      typeof brUi.renderActiveTab === 'function' &&
      brUi.getActiveTab() !== 'questions'
    ) {
      brUi.renderActiveTab();
    }
  }

  function bindRecordsEvents(el) {
    [
      [el.filterChapter, 'chapterId'],
      [el.filterPattern, 'patternId'],
      [el.filterFlag, 'flag'],
      [el.filterDifficulty, 'difficulty'],
    ].forEach(([selectEl, key]) => {
      if (!selectEl) return;
      selectEl.addEventListener('change', () => {
        const st = getAppState();
        if (!st) return;
        st.recordsFilter[key] = selectEl.value;
        renderRecordsView();
      });
    });
    if (el.filterStatusGroup) {
      el.filterStatusGroup.addEventListener('click', (e) => {
        const chip = closestTarget(e, '.chip');
        const st = getAppState();
        if (!chip || !st) return;
        st.recordsFilter.status = chip.dataset.status;
        renderRecordsView();
      });
    }
    if (el.recordsList) {
      el.recordsList.addEventListener('click', (e) => {
        const loadMoreBtn = closestTarget(e, '[data-records-load-more]');
        if (loadMoreBtn) {
          loadMoreRecordsItems(el);
          return;
        }
        const btn = closestTarget(e, '[data-flag-key][data-flag-level]');
        const storage = getStorage();
        if (!btn || !storage) return;
        storage.toggleFlagLevel(btn.dataset.flagKey, Number(btn.dataset.flagLevel));
        renderRecordsView();
      });
    }
    if (el.recordsPracticeWeakBtn) {
      el.recordsPracticeWeakBtn.addEventListener('click', () => {
        const st = getAppState();
        const storage = getStorage();
        if (!st || !storage || st.recordsReturnView === 'quiz') return;
        const targets = getAllQuestions().filter((q) => {
          const stats = storage.getStats(q.key);
          return stats.isWeak && matchesRecordsFilter(q, stats, storage.getFlagLevel(q.key));
        });
        if (targets.length > 0) notifyHook('onStartQuiz', targets, 'weak');
      });
    }
    if (el.recordsResetLevelBtn) el.recordsResetLevelBtn.addEventListener('click', handleResetBattleRecord);
    if (el.recordsResetBtn) el.recordsResetBtn.addEventListener('click', handleResetHistory);
  }

  function bindEvents() {
    if (listenersBound) return;
    listenersBound = true;
    const el = ensureElements();
    bindSetupEvents(el);
    bindResultEvents(el);
    bindRecordsEvents(el);
  }

  function init(options) {
    if (options && typeof options === 'object') {
      Object.keys(hooks).forEach((key) => {
        if (key in options) {
          hooks[key] = typeof options[key] === 'function' ? options[key] : null;
        }
      });
    }
    collectElements();
    bindEvents();
    return true;
  }

  global.EigoScreensUI = {
    init,
    updateGlobalWeakBadge,
    updateThemeButton,
    renderSetupItemStrip,
    renderLevelCard,
    renderSetupView,
    renderResultView,
    populateRecordsFilters,
    matchesRecordsFilter,
    renderRecordsView,
  };
})(window);
