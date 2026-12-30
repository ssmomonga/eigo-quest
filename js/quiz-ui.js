/**
 * Eigo Quest — クイズ画面描画・バトルアイテム／バフ・解答判定・進行制御 モジュール
 *
 * - ゼロビルド（IIFE + window.EigoQuizUI）
 * - 単方向依存: data/* + Storage/Grading/BattleStats/Audio/QuizSession/EffectsUI -> EigoQuizUI <- app.js
 * - すべての動的文字列は textContent または escapeHtml() を徹底
 */
(function (global) {
  'use strict';

  const INSTRUCTION_MAP = {
    en_to_ja_sentence: '次の英文を日本語に訳しましょう',
    ja_to_en_sentence: '次の日本語を英語で表しましょう',
    en_to_ja_word: '次の英単語の意味を答えましょう',
    ja_to_en_word: '次の日本語にあたる英単語を答えましょう',
    en_to_ja_idiom: '次の熟語の意味を答えましょう',
    ja_to_en_idiom: '次の日本語にあたる英語の熟語を答えましょう',
  };

  const hooks = {
    getState: null,
    onSwitchView: null,
    onShowResult: null,
    onOpenRecordsFromQuiz: null,
    onCancelAutoSpeech: null,
    onScheduleAutoSpeech: null,
    onCallAudio: null,
    onPublishRanking: null,
    hasBlockingModal: null,
  };

  let els = null;
  let listenersBound = false;
  const pendingDropTimers = new Set();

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
  const getAppState = () => (typeof hooks.getState === 'function' ? hooks.getState() : null);

  function notifyHook(name, ...args) {
    return typeof hooks[name] === 'function' ? hooks[name](...args) : undefined;
  }

  function callGlobal(globalName, methodName, ...args) {
    const api = global[globalName];
    return api && typeof api[methodName] === 'function' ? api[methodName](...args) : undefined;
  }

  function callAudio(methodName, ...args) {
    if (typeof hooks.onCallAudio === 'function') return hooks.onCallAudio(methodName, ...args);
    return callGlobal('EigoAudio', methodName, ...args);
  }

  const callQuizSession = (methodName, ...args) => callGlobal('EigoQuizSession', methodName, ...args);
  const callEffectsUI = (methodName, ...args) => callGlobal('EigoEffectsUI', methodName, ...args);

  function closestTarget(e, selector) {
    return e && e.target && typeof e.target.closest === 'function' ? e.target.closest(selector) : null;
  }

  function escapeHtml(str) {
    const escaped = callEffectsUI('escapeHtml', str);
    if (typeof escaped === 'string') return escaped;
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeStreak(val) {
    const res = callQuizSession('normalizeDungeonStreak', val);
    if (typeof res === 'number') return res;
    const n = Number(val);
    return Number.isFinite(n) && n >= 1 ? Math.min(999, Math.floor(n)) : 1;
  }

  function focusElement(el) {
    if (el && typeof el.focus === 'function') el.focus();
  }

  function getModeLabel(sess) {
    if (sess.recordHistory === false) return '間違え直し（記録なし）';
    return sess.studyMode === 'weak' ? '苦手復習' : '通常';
  }

  function collectElements() {
    const doc = global.document;
    if (!doc || typeof doc.getElementById !== 'function') {
      els = {};
      return els;
    }
    const byId = (id) => doc.getElementById(id);
    els = {
      // Top & status bar (12)
      quizQuitBtn: byId('quiz-quit-btn'),
      quizDungeonPill: byId('quiz-dungeon-pill'),
      quizRecordsBtn: byId('quiz-records-btn'),
      quizCounter: byId('quiz-counter'),
      quizModePill: byId('quiz-mode-pill'),
      quizProgressFill: byId('quiz-progress-fill'),
      quizLevelBadge: byId('quiz-level-badge'),
      quizPlayerName: byId('quiz-player-name'),
      quizLevelTitle: byId('quiz-level-title'),
      quizActiveBuffs: byId('quiz-active-buffs'),
      quizHpHearts: byId('quiz-hp-hearts'),
      quizHpText: byId('quiz-hp-text'),
      // Items (4)
      quizItemToggleBtn: byId('quiz-item-toggle-btn'),
      quizItemTotalBadge: byId('quiz-item-total-badge'),
      quizItemDropdown: byId('quiz-item-dropdown'),
      quizItemGroups: byId('quiz-item-groups'),
      // Question & inputs (16)
      quizChapterTag: byId('quiz-chapter-tag'),
      quizPatternTag: byId('quiz-pattern-tag'),
      quizPosTag: byId('quiz-pos-tag'),
      quizFlagGroup: byId('quiz-flag-group'),
      quizFlagBtn1: byId('quiz-flag-btn-1'),
      quizFlagBtn2: byId('quiz-flag-btn-2'),
      quizFlagBtn3: byId('quiz-flag-btn-3'),
      quizHistoryStrip: byId('quiz-history-strip'),
      quizInstruction: byId('quiz-instruction'),
      quizPrompt: byId('quiz-prompt'),
      quizSpeakPromptBtn: byId('quiz-speak-prompt-btn'),
      quizChoicesArea: byId('quiz-choices-area'),
      quizTypingForm: byId('quiz-typing-form'),
      quizTypingInput: byId('quiz-typing-input'),
      quizTypingSubmit: byId('quiz-typing-submit'),
      quizSkipBtn: byId('quiz-skip-btn'),
      // Feedback (11)
      quizFeedbackPanel: byId('quiz-feedback-panel'),
      feedbackBadge: byId('feedback-badge'),
      feedbackSpeakBtn: byId('feedback-speak-btn'),
      feedbackYourAnswerRow: byId('feedback-your-answer-row'),
      feedbackYourAnswer: byId('feedback-your-answer'),
      feedbackCorrectAnswer: byId('feedback-correct-answer'),
      feedbackAltRow: byId('feedback-alt-row'),
      feedbackAltAnswers: byId('feedback-alt-answers'),
      feedbackNote: byId('feedback-note'),
      feedbackOverrideBtn: byId('feedback-override-btn'),
      quizNextBtn: byId('quiz-next-btn'),
    };
    return els;
  }

  function ensureElements() {
    if (!els) collectElements();
    return els;
  }

  // =========================================================================
  // ステータスバー・フラグ・選択肢・問題描画
  // =========================================================================

  function updateQuizRecordsButton() {
    const el = ensureElements();
    const st = getAppState();
    if (!el.quizRecordsBtn) return;
    const blocked = Boolean(st && st.pendingTownReturn);
    el.quizRecordsBtn.disabled = blocked;
    el.quizRecordsBtn.setAttribute('aria-disabled', String(blocked));
    const label = blocked ? '力尽きた後は戦績を開けません' : '戦績を見る';
    el.quizRecordsBtn.title = label;
    el.quizRecordsBtn.setAttribute('aria-label', label);
  }

  function renderQuizStatusBar() {
    const el = ensureElements();
    const st = getAppState();
    const storage = getStorage();
    if (!st || !storage) return;

    const info = storage.getLevelInfo();
    if (el.quizPlayerName) el.quizPlayerName.textContent = storage.getDisplayPlayerName();
    if (el.quizLevelBadge) {
      el.quizLevelBadge.textContent = info.isMax ? `Lv.${info.level} MAX` : `Lv.${info.level}`;
    }
    if (el.quizLevelTitle) el.quizLevelTitle.textContent = info.title;
    if (el.quizActiveBuffs) {
      const pills = [];
      const curStreak = normalizeStreak((st.session && st.session.dungeonStreak) || st.dungeonStreak);
      if (curStreak >= 2) {
        pills.push(`<span class="buff-pill is-streak">🔥 ${curStreak}連戦目 (+${curStreak - 1} EXP)</span>`);
      }
      if (st.buffs && st.buffs.overdrive && st.buffs.overdrive.active) {
        pills.push('<span class="buff-pill is-overdrive">🔥 EXP×2</span>');
      }
      if (st.buffs && st.buffs.darkAegis && st.buffs.darkAegis.active) {
        pills.push('<span class="buff-pill is-aegis">🛡️ 結界中</span>');
      }
      el.quizActiveBuffs.innerHTML = pills.join('');
    }
    callEffectsUI('renderHpInto', el.quizHpHearts, el.quizHpText, {
      overrideHp: st.pendingTownReturn ? 0 : undefined,
    });
    updateQuizRecordsButton();
    callEffectsUI('syncLowHpEffect');
  }

  function updateQuizFlagButtons(key) {
    const el = ensureElements();
    const storage = getStorage();
    if (!storage) return;
    const rawLevel = storage.getFlagLevel(key);
    const activeLevel = rawLevel === 1 || rawLevel === 2 || rawLevel === 3 ? rawLevel : 0;
    const buttons = [
      { lv: 1, el: el.quizFlagBtn1 },
      { lv: 2, el: el.quizFlagBtn2 },
      { lv: 3, el: el.quizFlagBtn3 },
    ];
    buttons.forEach(({ lv, el: btnEl }) => {
      if (!btnEl) return;
      const isActive = activeLevel === lv;
      const isLit = activeLevel > 0 && lv <= activeLevel;
      const label = callEffectsUI('getFlagAriaLabel', lv, isActive) || `フラグ${lv}`;
      btnEl.classList.toggle('is-active', isActive);
      btnEl.classList.toggle('is-lit', isLit);
      if (isLit) {
        btnEl.setAttribute('data-lit-level', String(activeLevel));
      } else {
        btnEl.removeAttribute('data-lit-level');
      }
      btnEl.setAttribute('aria-pressed', String(isActive));
      btnEl.setAttribute('aria-label', label);
      btnEl.title = label;
    });
  }

  function renderChoiceLabelHtml(choiceText, segments) {
    if (!Array.isArray(segments) || segments.length === 0) {
      return escapeHtml(choiceText);
    }
    return segments
      .map((seg) =>
        seg.isDiff ? `<span class="choice-diff">${escapeHtml(seg.text)}</span>` : escapeHtml(seg.text)
      )
      .join('');
  }

  function renderChoiceButtons(q, sess) {
    const el = ensureElements();
    const st = getAppState();
    const grading = getGrading();
    if (!grading || !st) return;

    if (el.quizTypingForm) el.quizTypingForm.hidden = true;
    if (el.quizTypingInput) el.quizTypingInput.value = '';
    if (el.quizChoicesArea) el.quizChoicesArea.hidden = false;

    // 固定4択（fixedChoices / spell_rewrite 時の pairChoices）を優先し、無ければ動的生成へフォールバック
    const preferred =
      typeof grading.getPreferredChoices === 'function' ? grading.getPreferredChoices(q) : null;
    const choices =
      preferred ||
      grading.generateChoices(q, getChapters(), Array.from(st.selectedChapterIds || []));
    sess.currentChoices = choices;
    // 差分下線（Task #36 / #14確定仕様）は英文のみ対象（単語・熟語は対象外）
    const diffSegmentsList =
      q && q.kind === 'sentence' && typeof grading.computeChoiceDiffSegments === 'function'
        ? grading.computeChoiceDiffSegments(choices, q.pattern && q.pattern.answerLang)
        : null;

    if (el.quizChoicesArea) {
      el.quizChoicesArea.innerHTML = choices
        .map(
          (choiceText, idx) => `
            <button type="button" class="choice-btn" data-choice-index="${idx}" id="choice-btn-${idx + 1}">
              <span class="choice-key">${idx + 1}</span>
              <span>${renderChoiceLabelHtml(choiceText, diffSegmentsList ? diffSegmentsList[idx] : null)}</span>
            </button>
          `
        )
        .join('');
    }
  }

  function renderQuestionHeaderAndMeta(el, st, sess, q, isBoss) {
    const storage = getStorage();
    const total = sess.questions.length;
    const stats = storage ? storage.getStats(q.key) : { history: [] };

    if (el.quizDungeonPill) {
      const dState = sess.dungeonState || st.dungeonState;
      if (dState && dState.dungeon) {
        const retrySuffix = sess.recordHistory === false ? '・復習' : '';
        el.quizDungeonPill.textContent = `🗺️ ${dState.dungeon.name}（${dState.floorLabel}${retrySuffix}）`;
        el.quizDungeonPill.hidden = false;
      } else {
        el.quizDungeonPill.hidden = true;
      }
    }
    if (el.quizCounter) {
      el.quizCounter.textContent = isBoss
        ? `BOSS戦（残り体力 ${sess.bossHp}/${sess.bossMaxHp}）`
        : `${sess.currentIndex + 1} / ${total}`;
    }
    if (el.quizModePill) {
      const currentInputLabel = sess.inputMode === 'typing' ? '文字入力式' : '選択式';
      const inputLabel = sess.isMixedInputMode ? `ランダム（${currentInputLabel}）` : currentInputLabel;
      el.quizModePill.textContent = `${getModeLabel(sess)}・${inputLabel}`;
    }
    if (el.quizProgressFill) {
      el.quizProgressFill.style.width = isBoss ? '100%' : `${(sess.currentIndex / total) * 100}%`;
    }
    if (el.quizChapterTag) el.quizChapterTag.textContent = q.chapterCode;
    if (el.quizPatternTag) el.quizPatternTag.textContent = q.pattern.label;
    if (el.quizPosTag) {
      el.quizPosTag.hidden = !q.pos;
      if (q.pos) el.quizPosTag.textContent = q.pos;
    }
    updateQuizFlagButtons(q.key);
    if (el.quizHistoryStrip) {
      el.quizHistoryStrip.innerHTML = callEffectsUI('renderHistoryStripHtml', stats.history) || '';
    }
    if (el.quizInstruction) el.quizInstruction.textContent = INSTRUCTION_MAP[q.patternId] || '';
    if (el.quizPrompt) el.quizPrompt.textContent = q.prompt;
    if (el.quizSpeakPromptBtn) el.quizSpeakPromptBtn.hidden = q.pattern.promptLang !== 'en';
    if (el.quizFeedbackPanel) {
      el.quizFeedbackPanel.hidden = true;
      el.quizFeedbackPanel.classList.remove('is-correct', 'is-wrong');
    }
    if (el.quizNextBtn) el.quizNextBtn.classList.remove('is-revive-next');
  }

  function renderQuestionInputArea(el, q, sess) {
    if (sess.inputMode === 'choice') {
      renderChoiceButtons(q, sess);
      return;
    }
    if (el.quizChoicesArea) {
      el.quizChoicesArea.innerHTML = '';
      el.quizChoicesArea.hidden = true;
    }
    if (el.quizTypingForm) el.quizTypingForm.hidden = false;
    if (el.quizTypingInput) {
      el.quizTypingInput.value = '';
      el.quizTypingInput.disabled = false;
      el.quizTypingInput.placeholder =
        q.pattern.answerLang === 'en'
          ? '英語で入力してください（Enterで解答）'
          : '日本語で入力してください（Enterで解答）';
      focusElement(el.quizTypingInput);
    }
    if (el.quizTypingSubmit) el.quizTypingSubmit.disabled = false;
    if (el.quizSkipBtn) el.quizSkipBtn.disabled = false;
  }

  function renderCurrentQuestion() {
    const el = ensureElements();
    const st = getAppState();
    const sess = st && st.session;
    if (!sess) return;

    closeItemDropdown({ skipResume: true });
    callEffectsUI('clearQuestionItemTimers');
    notifyHook('onCancelAutoSpeech');
    renderQuizStatusBar();

    const q = sess.questions[sess.currentIndex];
    sess.answered = false;
    sess.rewriteUsed = false;
    sess.currentChoices = [];
    sess.inputMode = sess.questionInputModes[sess.currentIndex];

    const isBoss = Boolean(callQuizSession('isBossQuestion', sess));
    renderQuestionHeaderAndMeta(el, st, sess, q, isBoss);
    renderQuestionInputArea(el, q, sess);
    renderQuizItemDeck();

    const activeMonster = callEffectsUI('renderEnemyStage', sess, isBoss);
    if (isBoss && !sess.bossIntroShown) {
      sess.bossIntroShown = true;
      callAudio('playBossAppearSound');
      const fallbackBoss = callEffectsUI('getBossProfile', sess);
      const bossName = activeMonster
        ? activeMonster.name
        : fallbackBoss
          ? fallbackBoss.name
          : '';
      callEffectsUI('showBossAppearOverlay', bossName);
    }

    const limitSec = callQuizSession('getTimeLimitSeconds', q, sess.inputMode);
    if (typeof limitSec === 'number') {
      callQuizSession('startTimer', limitSec);
    }
    callQuizSession('saveAutosave', sess);

    const grading = getGrading();
    if (st.soundEnabled && q.pattern.promptLang === 'en' && q.en && grading) {
      grading.speakEnglish(q.en);
    }
  }

  function syncAfterCloudReload() {
    const st = getAppState();
    if (!st || st.view !== 'quiz' || !st.session) return;
    renderQuizStatusBar();
    const curQ = st.session.questions[st.session.currentIndex];
    if (curQ) updateQuizFlagButtons(curQ.key);
    renderQuizItemDeck();
  }

  // =========================================================================
  // バトルアイテム・バフ・遅延ドロップタイマー管理
  // =========================================================================

  function canUseItemNow(def, sess) {
    const st = getAppState();
    const storage = getStorage();
    if (!sess || !def || !st || !storage || st.pendingTownReturn) return false;
    if (storage.getItemCount(def.id) <= 0) return false;

    if (def.category === 'heal') {
      return storage.getHp() < storage.MAX_HP;
    }
    if (sess.answered) return false;

    if (def.category === 'rewrite') {
      if (sess.rewriteUsed) return false;
      if (def.id === 'delete_half') return sess.inputMode === 'choice';
      if (def.id === 'spell_rewrite') return sess.inputMode === 'typing';
      return true;
    }
    if (def.id === 'overdrive') return !(st.buffs && st.buffs.overdrive && st.buffs.overdrive.active);
    if (def.id === 'dark_aegis') return !(st.buffs && st.buffs.darkAegis && st.buffs.darkAegis.active);
    return true;
  }

  function isItemDropdownClosed() {
    const el = ensureElements();
    return !el.quizItemDropdown || el.quizItemDropdown.hidden;
  }

  function closeItemDropdown(options) {
    const el = ensureElements();
    const st = getAppState();
    const skipResume = Boolean(options && options.skipResume);
    if (el.quizItemDropdown) el.quizItemDropdown.hidden = true;
    if (el.quizItemToggleBtn) el.quizItemToggleBtn.setAttribute('aria-expanded', 'false');
    if (!skipResume && st && st.view === 'quiz' && !st.pendingTownReturn) {
      callQuizSession('resumeTimer');
    }
  }

  function toggleItemDropdown() {
    const el = ensureElements();
    const st = getAppState();
    if (!el.quizItemDropdown || !el.quizItemToggleBtn || (st && st.pendingTownReturn)) return;
    const willOpen = el.quizItemDropdown.hidden;
    el.quizItemDropdown.hidden = !willOpen;
    el.quizItemToggleBtn.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) {
      callQuizSession('pauseTimer');
    } else {
      callQuizSession('resumeTimer');
    }
  }

  function renderQuizItemDeck() {
    const el = ensureElements();
    const st = getAppState();
    const storage = getStorage();
    const sess = st && st.session;
    if (!sess || !storage) return;

    const ownedDefs = storage.ITEM_DEFS.filter((def) => storage.getItemCount(def.id) > 0);
    const totalCount = ownedDefs.reduce((sum, def) => sum + storage.getItemCount(def.id), 0);

    if (el.quizItemTotalBadge) {
      el.quizItemTotalBadge.textContent = String(totalCount);
    }
    if (el.quizItemToggleBtn) {
      const blocked = Boolean(st.pendingTownReturn);
      el.quizItemToggleBtn.disabled = blocked;
      el.quizItemToggleBtn.setAttribute('aria-disabled', String(blocked));
    }

    if (!el.quizItemGroups) return;
    if (ownedDefs.length === 0) {
      el.quizItemGroups.innerHTML = '<div class="quiz-item-empty">所持アイテムはありません</div>';
      return;
    }

    el.quizItemGroups.innerHTML = ownedDefs
      .map((def) => {
        const count = storage.getItemCount(def.id);
        const usable = canUseItemNow(def, sess);
        return `
          <button type="button" class="item-use-btn is-rarity-${escapeHtml(def.rarity)}" data-item-id="${escapeHtml(def.id)}" role="menuitem"${usable ? '' : ' disabled'}>
            <span class="item-use-main">
              <span class="item-use-icon" aria-hidden="true">${escapeHtml(def.icon)}</span>
              <span class="item-use-text"><span class="item-use-name">${escapeHtml(def.kanaName)}</span></span>
            </span>
            <span class="item-stock-badge">×${count}</span>
          </button>
        `;
      })
      .join('');
  }

  function prepareLeaveForRecords() {
    const el = ensureElements();
    closeItemDropdown({ skipResume: true });
    callEffectsUI('clearQuestionItemTimers');
    if (el.quizChoicesArea) {
      el.quizChoicesArea.querySelectorAll('.choice-btn.is-flash-eliminated').forEach((btn) => {
        btn.classList.remove('is-flash-eliminated');
      });
    }
  }

  function clearPendingDropTimers() {
    pendingDropTimers.forEach((id) => {
      global.clearTimeout(id);
    });
    pendingDropTimers.clear();
  }

  function scheduleDropFeedback(dropResult, targetSess) {
    const timerId = global.setTimeout(() => {
      pendingDropTimers.delete(timerId);
      const st = getAppState();
      if (!st || st.session !== targetSess) return;
      callAudio('playDropSound', dropResult.item.rarity);
      callEffectsUI('showDropToast', dropResult);
      if (st.view === 'quiz') {
        renderQuizItemDeck();
      }
    }, 320);
    pendingDropTimers.add(timerId);
  }

  // =========================================================================
  // 共通入力ロック・フィードバック描画（submitAnswer & dark_warp 共有）
  // =========================================================================

  function lockQuestionInputs(el, sess, q, opts) {
    const chosenIndex = opts && typeof opts.chosenIndex === 'number' ? opts.chosenIndex : -1;
    const isCorrect = Boolean(opts && opts.isCorrect);

    if (sess.inputMode === 'choice') {
      if (!el.quizChoicesArea) return;
      el.quizChoicesArea.querySelectorAll('.choice-btn').forEach((btn, idx) => {
        btn.disabled = true;
        btn.classList.remove('is-flash-eliminated');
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
      if (el.quizTypingInput) el.quizTypingInput.disabled = true;
      if (el.quizTypingSubmit) el.quizTypingSubmit.disabled = true;
      if (el.quizSkipBtn) el.quizSkipBtn.disabled = true;
    }
  }

  function renderAnswerFeedback(el, sess, q, opts) {
    if (el.quizFeedbackPanel) {
      el.quizFeedbackPanel.hidden = false;
      if (opts.panelMode === 'neutral') {
        el.quizFeedbackPanel.classList.remove('is-correct', 'is-wrong');
      } else {
        el.quizFeedbackPanel.classList.toggle('is-correct', opts.panelMode === 'correct');
        el.quizFeedbackPanel.classList.toggle('is-wrong', opts.panelMode === 'wrong');
      }
    }
    if (el.feedbackBadge) el.feedbackBadge.textContent = opts.badgeText || '';

    if (el.feedbackYourAnswerRow) {
      el.feedbackYourAnswerRow.hidden = !opts.showYourAnswer;
      if (opts.showYourAnswer && el.feedbackYourAnswer) {
        el.feedbackYourAnswer.textContent = opts.userAnswer ? opts.userAnswer : '（未入力・スキップ）';
      }
    }
    if (el.feedbackCorrectAnswer) el.feedbackCorrectAnswer.textContent = q.answer;
    if (el.feedbackAltRow) {
      const hasAlt = Boolean(q.altAnswers && q.altAnswers.length > 0);
      el.feedbackAltRow.hidden = !hasAlt;
      if (hasAlt && el.feedbackAltAnswers) el.feedbackAltAnswers.textContent = q.altAnswers.join(' / ');
    }
    if (el.feedbackNote) {
      el.feedbackNote.hidden = !q.note;
      if (q.note) el.feedbackNote.textContent = `ポイント：${q.note}`;
    }
    if (el.feedbackOverrideBtn) el.feedbackOverrideBtn.hidden = !opts.canSelfGrade;

    if (el.quizNextBtn) {
      const isLast = sess.currentIndex === sess.questions.length - 1 && !(opts.isBoss && sess.bossHp > 0);
      const label = opts.isReviveNext ? '復活して街へ戻る' : isLast ? '結果を見る' : '次の問題へ';
      el.quizNextBtn.textContent = opts.isReviveNext ? '復活して街へ戻る →' : '→';
      el.quizNextBtn.setAttribute('aria-label', label);
      el.quizNextBtn.title = label;
      el.quizNextBtn.classList.toggle('is-revive-next', Boolean(opts.isReviveNext));
      focusElement(el.quizNextBtn);
    }
  }

  // =========================================================================
  // アイテム個別効果 ＆ バフ進行
  // =========================================================================

  function applyDeleteHalfItem(el, sess, q) {
    const grading = getGrading();
    const wrongBtns = [];
    if (el.quizChoicesArea) {
      el.quizChoicesArea.querySelectorAll('.choice-btn').forEach((btn, idx) => {
        if (sess.currentChoices[idx] !== q.answer) {
          wrongBtns.push(btn);
        }
      });
    }
    const toHide = grading ? grading.shuffleArray(wrongBtns).slice(0, 2) : wrongBtns.slice(0, 2);
    toHide.forEach((btn) => btn.classList.add('is-flash-eliminated'));
    callAudio('playItemUseSound');
    callEffectsUI('showEffectToast', '👁️ 刹那の二択眼《デリート・ハーフ》発動！不正解を2つ消した！');
    callEffectsUI('scheduleDeleteHalfReset', toHide, 1000);
  }

  function applySpellRewriteItem(el, sess, q) {
    sess.inputMode = 'choice';
    renderChoiceButtons(q, sess);
    const newLimit = callQuizSession('getTimeLimitSeconds', q, 'choice');
    if (typeof newLimit === 'number') callQuizSession('clampTimerLimit', newLimit);
    if (el.quizModePill) el.quizModePill.textContent = `${getModeLabel(sess)}・選択式（改変）`;
    callAudio('playItemUseSound');
    callEffectsUI('showEffectToast', '📖 スペル改変の禁書発動！4択に書き換えた！');
  }

  function applyDarkWarpItem(el, sess, q) {
    // Task #8: ノーダメージ・記録なしで回避メッセージ＋正解＋英語読み上げを表示
    callQuizSession('stopTimer');
    callEffectsUI('clearQuestionItemTimers');
    sess.answered = true;
    callAudio('playWarpSound');
    callEffectsUI('showEffectToast', '🌀 漆黒の次元転移！ノーダメージで回避した！');

    lockQuestionInputs(el, sess, q, { chosenIndex: -1, isCorrect: true });
    if (el.quizProgressFill) {
      el.quizProgressFill.style.width = `${((sess.currentIndex + 1) / sess.questions.length) * 100}%`;
    }

    const isBoss = Boolean(callQuizSession('isBossQuestion', sess));
    if (isBoss && sess.bossHp > 0) {
      callQuizSession('appendNextBossQuestion', sess);
    }

    renderAnswerFeedback(el, sess, q, {
      panelMode: 'neutral',
      badgeText: '🌀 次元転移で回避！（ノーダメージ・記録なし）',
      showYourAnswer: false,
      userAnswer: '',
      canSelfGrade: false,
      isReviveNext: false,
      isBoss,
    });

    if (q.en) {
      notifyHook('onScheduleAutoSpeech', q.en);
    }
    renderQuizItemDeck();
    callQuizSession('saveAutosave', sess);
  }

  function useBattleItem(itemId) {
    const el = ensureElements();
    const st = getAppState();
    const storage = getStorage();
    if (!st || !storage || st.pendingTownReturn) return;
    const sess = st.session;
    const def = storage.ITEM_MAP[itemId];
    if (!sess || !def || !canUseItemNow(def, sess)) return;

    const q = sess.questions[sess.currentIndex];
    if (!storage.consumeItem(itemId)) return;

    closeItemDropdown();
    if (def.category === 'rewrite') {
      sess.rewriteUsed = true;
    }

    const applyStatusItem = (soundName, toastMsg) => {
      callAudio(soundName);
      renderQuizStatusBar();
      callEffectsUI('showEffectToast', toastMsg);
    };

    if (itemId === 'delete_half') {
      applyDeleteHalfItem(el, sess, q);
    } else if (itemId === 'grimoire_flash') {
      const grading = getGrading();
      callAudio('playItemUseSound');
      callEffectsUI('showGrimoireFlashPopup', grading ? grading.buildHint(q) : '');
      if (sess.inputMode === 'typing') focusElement(el.quizTypingInput);
    } else if (itemId === 'spell_rewrite') {
      applySpellRewriteItem(el, sess, q);
    } else if (itemId === 'heal_drop') {
      const res = storage.healHp(3);
      applyStatusItem('playHealSound', `🧪 蒼き生命の雫！ HPが ${res.healed} 回復した！`);
    } else if (itemId === 'genesis_elixir') {
      storage.healHp(storage.MAX_HP);
      applyStatusItem('playHealSound', '✨ 創世の完全秘薬！ HPが全回復した！');
    } else if (itemId === 'dark_warp') {
      applyDarkWarpItem(el, sess, q);
      return;
    } else if (itemId === 'overdrive') {
      st.buffs.overdrive = { active: true, guaranteedLeft: 2 };
      applyStatusItem('playItemUseSound', '🔥 オーバードライブ発動！獲得EXPが2倍になる！');
    } else if (itemId === 'dark_aegis') {
      st.buffs.darkAegis = { active: true, guaranteedLeft: 2 };
      applyStatusItem('playItemUseSound', '🛡️ ダーク・イージス発動！ダメージを無効化する！');
    }

    renderQuizItemDeck();
    callQuizSession('saveAutosave', sess);
  }

  function advanceBuffsAfterQuestion() {
    const st = getAppState();
    if (!st || !st.buffs) return;
    const expired = [];
    const checkOne = (buff, expireText) => {
      if (!buff || !buff.active) return;
      if (buff.guaranteedLeft > 1) {
        buff.guaranteedLeft -= 1;
      } else {
        buff.guaranteedLeft = 0;
        if (Math.random() >= 0.7) {
          buff.active = false;
          expired.push(expireText);
        }
      }
    };
    checkOne(st.buffs.overdrive, '🔥 オーバードライブの効果が切れた…');
    checkOne(st.buffs.darkAegis, '🛡️ ダーク・イージスの結界が砕け散った！');
    if (expired.length > 0) {
      callEffectsUI('showEffectToast', expired.join(' ／ '));
    }
  }

  // =========================================================================
  // 解答判定・自己採点・進行制御
  // =========================================================================

  function resolveCorrectOutcome(st, sess, q, statsBefore, isBoss, isTrackedBattle, hadOverdrive) {
    const storage = getStorage();
    const grading = getGrading();
    const battleStats = getBattleStats();

    const curStreak = normalizeStreak(sess.dungeonStreak || st.dungeonStreak);
    const streakBonus = Math.max(0, curStreak - 1);
    let expInfo = grading.calculateQuestionExp(q, sess.inputMode, statsBefore.isWeak);
    expInfo = {
      ...expInfo,
      streakBonus,
      total: expInfo.total + streakBonus,
    };
    if (hadOverdrive) {
      expInfo = { ...expInfo, total: expInfo.total * 2, overdriveApplied: true };
    }

    let isBossDefeated = false;
    let isBossHit = false;
    if (isBoss && sess.bossHp > 0) {
      sess.bossAccumulatedExp = (sess.bossAccumulatedExp || 0) + expInfo.total;
      sess.bossHp = Math.max(0, sess.bossHp - 1);
      if (sess.bossHp === 0) {
        isBossDefeated = true;
        expInfo = {
          ...expInfo,
          total: sess.bossAccumulatedExp * 2,
          bossBonus: sess.bossAccumulatedExp,
          bossApplied: true,
        };
      } else {
        isBossHit = true;
      }
      callEffectsUI('renderBossHpBar', sess, true);
    }

    if (!isBossHit) {
      const expResult = storage.addExp(expInfo.total);
      sess.totalGainedExp = (sess.totalGainedExp || 0) + expInfo.total;
      if (battleStats) {
        if (isTrackedBattle) battleStats.recordRunExp(expInfo.total);
        battleStats.syncUnlockedTitles(expResult.after.level);
      }
      if (expResult.leveledUp) {
        callAudio('playLevelUpSound');
        const titleChanged = expResult.after.title !== expResult.before.title;
        callEffectsUI(
          'showLevelUpToast',
          expResult.before.level,
          expResult.after.level,
          expResult.after.title,
          titleChanged
        );
      }

      const dropResult = storage.rollItemDrop();
      if (dropResult.dropped) {
        scheduleDropFeedback(dropResult, sess);
      }
    }

    if (isBossDefeated && battleStats && isTrackedBattle) {
      const dState = sess.dungeonState || st.dungeonState;
      const dungeonId = dState && dState.dungeon ? dState.dungeon.id : null;
      const savedBoss =
        sess.questionMonsters && sess.questionMonsters.boss ? sess.questionMonsters.boss : null;
      const bossId =
        (savedBoss && savedBoss.id) || (dState && dState.dungeon ? dState.dungeon.bossId : null);
      battleStats.recordBossDefeat(bossId, dungeonId, storage.getLevelInfo().level);
    }

    return { expInfo, isBossDefeated, isBossHit };
  }

  function resolveWrongOutcome(st, sess, q, statsBefore, hadAegis) {
    if (hadAegis) {
      return {
        dmgInfo: { damage: 0, blocked: true },
        hpResult: null,
        blockedByAegis: true,
        revivePenaltyRes: null,
      };
    }
    const storage = getStorage();
    const grading = getGrading();
    const battleStats = getBattleStats();
    const dmgInfo = grading.calculateQuestionDamage(q, sess.inputMode, statsBefore);
    const hpResult = storage.applyDamage(dmgInfo.damage);
    let revivePenaltyRes = null;

    if (hpResult && hpResult.revived) {
      // Task #6 / #22 / #38: HP 0 時は即時ペナルティ確定しつつ視覚 HP 0 で解説表示
      revivePenaltyRes = storage.deductExp(300);
      const lostStreakOnRevive = normalizeStreak(sess.dungeonStreak || st.dungeonStreak);
      st.dungeonStreak = 1;
      st.dungeonState = null;
      storage.clearAutosave();
      if (battleStats) {
        battleStats.recordDefeatAndFinalizeRun();
        notifyHook('onPublishRanking');
      }
      st.pendingTownReturn = true;
      st.pendingReviveInfo = {
        penaltyRes: revivePenaltyRes,
        lostStreak: lostStreakOnRevive,
      };
    }

    return { dmgInfo, hpResult, blockedByAegis: false, revivePenaltyRes };
  }

  function buildAnswerBadgeText(isCorrect, isTimeout, sess, outcome) {
    if (isCorrect) {
      if (outcome.isBossDefeated) {
        return `👑 BOSS 撃破！報酬まとめて獲得（+${outcome.expInfo.total} EXP・×2ボーナス）！`;
      }
      if (outcome.isBossHit) {
        return `⚔️ BOSS にダメージ！（残り体力 ${sess.bossHp}/${sess.bossMaxHp}・報酬は撃破時にまとめて獲得！）`;
      }
      return '○ 正解！';
    }
    return isTimeout ? '⏰ タイムアップ！（不正解）' : '× 不正解';
  }

  function recordAnswerToBattleStats(st, sess, isBoss, isTrackedBattle, isCorrect) {
    const battleStats = getBattleStats();
    if (!battleStats || !isTrackedBattle) return;
    battleStats.recordAnswer(isCorrect);
    if (isBoss) {
      if (!sess.bossEngaged) {
        sess.bossEngaged = true;
        battleStats.recordBattle(sess.dungeonState || st.dungeonState);
      }
    } else {
      battleStats.recordBattle(sess.dungeonState || st.dungeonState);
    }
  }

  function renderSubmitFeedbackArea(el, sess, q, ctx) {
    const { isCorrect, isTimeout, userAnswer, chosenIndex, isBoss, updatedHistory, outcome } = ctx;
    if (el.quizHistoryStrip) {
      el.quizHistoryStrip.innerHTML = callEffectsUI('renderHistoryStripHtml', updatedHistory) || '';
    }
    if (el.quizProgressFill) {
      el.quizProgressFill.style.width = isBoss
        ? '100%'
        : `${((sess.currentIndex + 1) / sess.questions.length) * 100}%`;
    }

    lockQuestionInputs(el, sess, q, { chosenIndex, isCorrect });
    const canSelfGrade =
      !isTimeout &&
      !outcome.revivePenaltyRes &&
      sess.inputMode === 'typing' &&
      !isCorrect &&
      q.pattern.answerLang === 'ja' &&
      Boolean(userAnswer && userAnswer.trim());

    renderAnswerFeedback(el, sess, q, {
      panelMode: isCorrect ? 'correct' : 'wrong',
      badgeText: buildAnswerBadgeText(isCorrect, isTimeout, sess, outcome),
      showYourAnswer: sess.inputMode === 'typing' && !isTimeout,
      userAnswer,
      canSelfGrade,
      isReviveNext: Boolean(outcome.revivePenaltyRes),
      isBoss,
    });
  }

  function submitAnswer(isCorrect, userAnswer, chosenIndex, submitOpts) {
    const el = ensureElements();
    const st = getAppState();
    const storage = getStorage();
    const sess = st && st.session;
    if (!sess || sess.answered || !storage) return;

    const isTimeout = Boolean(submitOpts && submitOpts.isTimeout);
    callQuizSession('stopTimer');
    callEffectsUI('clearQuestionItemTimers');
    sess.answered = true;

    const q = sess.questions[sess.currentIndex];
    const isBoss = Boolean(callQuizSession('isBossQuestion', sess));
    const isTrackedBattle = sess.recordHistory !== false;
    const statsBefore = storage.getStats(q.key);
    const updatedHistory = isTrackedBattle
      ? storage.recordResult(q.key, isCorrect)
      : storage.getHistory(q.key);

    recordAnswerToBattleStats(st, sess, isBoss, isTrackedBattle, isCorrect);

    const hadOverdrive = Boolean(st.buffs && st.buffs.overdrive && st.buffs.overdrive.active);
    const hadAegis = Boolean(st.buffs && st.buffs.darkAegis && st.buffs.darkAegis.active);
    const outcome = isCorrect
      ? resolveCorrectOutcome(st, sess, q, statsBefore, isBoss, isTrackedBattle, hadOverdrive)
      : resolveWrongOutcome(st, sess, q, statsBefore, hadAegis);

    callEffectsUI('playEnemyReaction', isCorrect, Boolean(outcome.isBossHit));
    advanceBuffsAfterQuestion();

    sess.results.push({
      question: q,
      isCorrect,
      userAnswer,
      gainedExp: outcome.isBossHit ? 0 : outcome.expInfo ? outcome.expInfo.total : 0,
      damageTaken: outcome.dmgInfo ? outcome.dmgInfo.damage : 0,
    });

    if (!outcome.revivePenaltyRes && isBoss && sess.bossHp > 0) {
      callQuizSession('appendNextBossQuestion', sess);
    }

    renderQuizStatusBar();
    renderQuizItemDeck();
    callEffectsUI('triggerJudgeEffect', isCorrect, {
      expInfo: outcome.expInfo || null,
      dmgInfo: outcome.dmgInfo || null,
      hpResult: outcome.hpResult || null,
      blockedByAegis: Boolean(outcome.blockedByAegis),
      isBossHit: Boolean(outcome.isBossHit),
      bossHp: sess.bossHp,
      bossMaxHp: sess.bossMaxHp,
    });

    if (outcome.revivePenaltyRes) closeItemDropdown({ skipResume: true });
    if ((q.pattern.answerLang === 'en' || isTimeout) && q.en) {
      notifyHook('onScheduleAutoSpeech', q.en);
    }

    renderSubmitFeedbackArea(el, sess, q, {
      isCorrect,
      isTimeout,
      userAnswer,
      chosenIndex,
      isBoss,
      updatedHistory,
      outcome,
    });

    if (!outcome.revivePenaltyRes) callQuizSession('saveAutosave', sess);
  }

  function handleOverrideCorrect() {
    const el = ensureElements();
    const st = getAppState();
    const storage = getStorage();
    const sess = st && st.session;
    if (!sess || !sess.answered || st.pendingTownReturn || !storage) return;

    const lastResult = sess.results[sess.results.length - 1];
    if (!lastResult || lastResult.isCorrect) return;

    lastResult.isCorrect = true;
    const updatedHistory =
      sess.recordHistory !== false
        ? storage.overrideLastResult(lastResult.question.key, true)
        : storage.getHistory(lastResult.question.key);
    const battleStats = getBattleStats();
    if (battleStats && sess.recordHistory !== false) {
      battleStats.overrideLastAnswerToCorrect();
    }

    if (el.quizHistoryStrip) {
      el.quizHistoryStrip.innerHTML = callEffectsUI('renderHistoryStripHtml', updatedHistory) || '';
    }
    if (el.quizFeedbackPanel) {
      el.quizFeedbackPanel.classList.remove('is-wrong');
      el.quizFeedbackPanel.classList.add('is-correct');
    }
    if (el.feedbackBadge) el.feedbackBadge.textContent = '○ 正解にしました（自己採点）';
    if (el.feedbackOverrideBtn) el.feedbackOverrideBtn.hidden = true;
    callQuizSession('saveAutosave', sess);
  }

  function advanceQuiz() {
    const st = getAppState();
    if (!st) return;
    if (st.pendingTownReturn) {
      if (!callEffectsUI('isReviveOverlayOpen')) {
        const info = st.pendingReviveInfo || { penaltyRes: null, lostStreak: 1 };
        callEffectsUI('showReviveOverlay', info.penaltyRes, info.lostStreak, {
          focusContinue: true,
        });
      }
      return;
    }
    const sess = st.session;
    if (!sess || !sess.answered) return;

    if (sess.currentIndex < sess.questions.length - 1) {
      sess.currentIndex += 1;
      renderCurrentQuestion();
    } else {
      notifyHook('onShowResult', { playBgm: true });
    }
  }

  // =========================================================================
  // イベント登録 ＆ キーボード操作
  // =========================================================================

  function speakCurrentQuestionEn() {
    const st = getAppState();
    const grading = getGrading();
    if (!st || !st.session || !grading) return;
    notifyHook('onCancelAutoSpeech');
    const q = st.session.questions[st.session.currentIndex];
    if (q) grading.speakEnglish(q.en);
  }

  function bindQuizClickEvents(el) {
    if (el.quizQuitBtn) {
      el.quizQuitBtn.addEventListener('click', () => {
        const st = getAppState();
        if (st) st.session = null;
        notifyHook('onSwitchView', 'setup');
      });
    }
    if (el.quizRecordsBtn) el.quizRecordsBtn.addEventListener('click', () => notifyHook('onOpenRecordsFromQuiz'));
    if (el.quizFlagGroup) {
      el.quizFlagGroup.addEventListener('click', (e) => {
        const btn = closestTarget(e, '[data-quiz-flag-level]');
        const st = getAppState();
        const storage = getStorage();
        if (!btn || !st || !st.session || !storage) return;
        const q = st.session.questions[st.session.currentIndex];
        if (!q) return;
        storage.toggleFlagLevel(q.key, Number(btn.dataset.quizFlagLevel));
        updateQuizFlagButtons(q.key);
      });
    }
    if (el.quizSpeakPromptBtn) el.quizSpeakPromptBtn.addEventListener('click', speakCurrentQuestionEn);
    if (el.feedbackSpeakBtn) el.feedbackSpeakBtn.addEventListener('click', speakCurrentQuestionEn);
    if (el.quizChoicesArea) {
      el.quizChoicesArea.addEventListener('click', (e) => {
        const btn = closestTarget(e, '.choice-btn');
        const st = getAppState();
        if (!btn || !st || !st.session || st.session.answered) return;
        const idx = Number(btn.dataset.choiceIndex);
        const chosen = st.session.currentChoices[idx];
        const q = st.session.questions[st.session.currentIndex];
        if (!q) return;
        submitAnswer(chosen === q.answer, chosen, idx);
      });
    }
    if (el.quizTypingForm) {
      el.quizTypingForm.addEventListener('submit', (e) => {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        const st = getAppState();
        const grading = getGrading();
        if (!st || !st.session || st.session.answered || !grading || !el.quizTypingInput) return;
        const q = st.session.questions[st.session.currentIndex];
        const value = el.quizTypingInput.value.trim();
        if (!q || !value) return;
        submitAnswer(grading.checkTypedAnswer(q, value), value, -1);
      });
    }
    if (el.quizItemToggleBtn) {
      el.quizItemToggleBtn.addEventListener('click', (e) => {
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
        toggleItemDropdown();
      });
    }
    if (el.quizItemGroups) {
      el.quizItemGroups.addEventListener('click', (e) => {
        const btn = closestTarget(e, '[data-item-id]');
        if (!btn || btn.disabled) return;
        useBattleItem(btn.dataset.itemId);
      });
    }
    if (el.quizSkipBtn) {
      el.quizSkipBtn.addEventListener('click', () => {
        const st = getAppState();
        if (!st || !st.session || st.session.answered) return;
        submitAnswer(false, '', -1);
      });
    }
    if (el.feedbackOverrideBtn) el.feedbackOverrideBtn.addEventListener('click', handleOverrideCorrect);
    if (el.quizNextBtn) el.quizNextBtn.addEventListener('click', advanceQuiz);
  }

  function bindQuizKeyboardEvents() {
    const doc = global.document;
    if (!doc || typeof doc.addEventListener !== 'function') return;

    doc.addEventListener('click', (e) => {
      if (isItemDropdownClosed()) return;
      if (!closestTarget(e, '.quiz-item-dropdown-wrap')) closeItemDropdown();
    });

    doc.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeItemDropdown();
      const st = getAppState();
      if (!st || st.view !== 'quiz' || !st.session) return;

      if (!st.session.answered && st.session.inputMode === 'choice') {
        if (['1', '2', '3', '4'].includes(e.key)) {
          const idx = Number(e.key) - 1;
          if (idx < st.session.currentChoices.length) {
            if (typeof e.preventDefault === 'function') e.preventDefault();
            const chosen = st.session.currentChoices[idx];
            const q = st.session.questions[st.session.currentIndex];
            submitAnswer(chosen === q.answer, chosen, idx);
          }
        }
      } else if (st.session.answered && e.key === 'Enter') {
        if (callEffectsUI('hasOpenOverlay') || Boolean(notifyHook('hasBlockingModal'))) {
          return;
        }
        const activeEl = doc.activeElement;
        if (
          activeEl &&
          typeof activeEl.closest === 'function' &&
          activeEl.closest('button, a, input, select, textarea')
        ) {
          return;
        }
        if (typeof e.preventDefault === 'function') e.preventDefault();
        advanceQuiz();
      }
    });
  }

  function bindEvents() {
    if (listenersBound) return;
    listenersBound = true;
    const el = ensureElements();
    bindQuizClickEvents(el);
    bindQuizKeyboardEvents();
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

  global.EigoQuizUI = {
    init,
    renderQuizStatusBar,
    updateQuizFlagButtons,
    updateQuizRecordsButton,
    renderChoiceLabelHtml,
    renderChoiceButtons,
    renderCurrentQuestion,
    syncAfterCloudReload,
    canUseItemNow,
    closeItemDropdown,
    toggleItemDropdown,
    isItemDropdownClosed,
    renderQuizItemDeck,
    useBattleItem,
    advanceBuffsAfterQuestion,
    prepareLeaveForRecords,
    clearPendingDropTimers,
    submitAnswer,
    handleOverrideCorrect,
    advanceQuiz,
  };
})(window);
