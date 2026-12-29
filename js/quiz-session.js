/**
 * Eigo Quest — セッション生成・出題プール・制限時間タイマー・オートセーブ モジュール
 *
 * - ゼロビルド（IIFE + window.EigoQuizSession）
 * - 単方向依存: data/* + EigoStorage / EigoGrading / EigoBattleStats -> EigoQuizSession <- 上位UI / app.js
 * - すべての動的描画は textContent のみを使用（HTML直接挿入を一切使用しない）
 */
(function (global) {
  'use strict';

  const QUESTIONS_PER_SET = 10;
  const BOSS_MAX_HP = 3;

  const hooks = {
    getState: null,
    onTimerTimeout: null,
    onTimerTickWarning: null,
    onResumeSession: null,
    onDiscardAutosave: null,
    onPublishRanking: null,
    now: null,
  };

  let els = null;
  let listenersBound = false;
  let questionTimerInterval = null;
  let timerGen = 0;
  let questionTimerState = {
    totalSec: 0,
    remainingMs: 0,
    lastTickAt: 0,
    lastWholeSec: -1,
    paused: false,
  };

  // =========================================================================
  // 依存参照・DOM 収集・共通ヘルパー
  // =========================================================================

  function getChapters() {
    const bank = global.EigoQuestionBank;
    return bank && typeof bank.getChapters === 'function' ? bank.getChapters() : [];
  }

  function getDungeonsApi() {
    return global.EIGO_QUEST_DUNGEONS || null;
  }

  function getStorage() {
    return global.EigoStorage || null;
  }

  function getGrading() {
    return global.EigoGrading || null;
  }

  function getBattleStats() {
    return global.EigoBattleStats || null;
  }

  function getAppState() {
    return typeof hooks.getState === 'function' ? hooks.getState() : null;
  }

  function nowMs() {
    return typeof hooks.now === 'function' ? hooks.now() : Date.now();
  }

  function notifyHook(name, arg) {
    if (typeof hooks[name] === 'function') {
      return hooks[name](arg);
    }
    return undefined;
  }

  function collectElements() {
    const doc = global.document;
    if (!doc || typeof doc.getElementById !== 'function') {
      els = {};
      return els;
    }
    const byId = (id) => doc.getElementById(id);
    els = {
      quizTimerWrap: byId('quiz-timer-wrap'),
      quizTimerText: byId('quiz-timer-text'),
      quizTimerFill: byId('quiz-timer-fill'),
      autosaveBanner: byId('autosave-banner'),
      autosaveBannerDetail: byId('autosave-banner-detail'),
      autosaveResumeBtn: byId('autosave-resume-btn'),
      autosaveDiscardBtn: byId('autosave-discard-btn'),
    };
    return els;
  }

  function ensureElements() {
    if (!els) collectElements();
    return els;
  }

  function finalizeAbandonedRun() {
    const battleStats = getBattleStats();
    if (!battleStats) return;
    battleStats.finalizeCurrentRun('return');
    notifyHook('onPublishRanking');
  }

  // =========================================================================
  // 純粋ユーティリティ
  // =========================================================================

  function normalizeDungeonStreak(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 1) return 1;
    return Math.min(999, Math.floor(n));
  }

  function sanitizeNonNegativeInt(value) {
    if (typeof value === 'boolean') return 0;
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }

  function isBossQuestion(sess) {
    return Boolean(
      sess &&
        sess.recordHistory !== false &&
        Array.isArray(sess.questions) &&
        sess.questions.length >= QUESTIONS_PER_SET &&
        sess.currentIndex >= QUESTIONS_PER_SET - 1
    );
  }

  // =========================================================================
  // 出題プール抽出
  // =========================================================================

  function getAllQuestions() {
    const grading = getGrading();
    if (!grading || typeof grading.buildQuestionPool !== 'function') return [];
    const chapters = getChapters();
    return grading.buildQuestionPool(
      chapters,
      chapters.map((c) => c.id),
      grading.PATTERN_ORDER
    );
  }

  function getEligibleInputModesForPattern(pattern, modes) {
    const allowed =
      pattern && Array.isArray(pattern.allowedInputModes)
        ? pattern.allowedInputModes
        : ['choice', 'typing'];
    let modeSet = null;
    if (modes instanceof Set) {
      modeSet = modes;
    } else if (Array.isArray(modes)) {
      modeSet = new Set(modes);
    } else {
      const st = getAppState();
      modeSet = st && st.selectedInputModes instanceof Set ? st.selectedInputModes : new Set();
    }
    return allowed.filter((m) => modeSet.has(m));
  }

  function getRawSelectedPool(appState) {
    const st = appState || getAppState();
    const grading = getGrading();
    if (!st || !grading || !st.selectedInputModes || st.selectedInputModes.size === 0) {
      return [];
    }
    const compatiblePatterns = Array.from(st.selectedPatternIds || []).filter((pid) => {
      const p = grading.PATTERNS && grading.PATTERNS[pid];
      return Boolean(p && getEligibleInputModesForPattern(p, st.selectedInputModes).length > 0);
    });
    return grading.buildQuestionPool(
      getChapters(),
      Array.from(st.selectedChapterIds || []),
      compatiblePatterns,
      { inputModes: st.selectedInputModes }
    );
  }

  function getSelectedPool(appState) {
    const st = appState || getAppState();
    const storage = getStorage();
    if (!st || !storage || !st.includedFlagLevels || !st.includedDifficulties) return [];
    return getRawSelectedPool(st).filter(
      (q) =>
        st.includedFlagLevels.has(storage.getFlagLevel(q.key)) &&
        st.includedDifficulties.has(storage.normalizeDifficulty(q.difficulty))
    );
  }

  function getWeakQuestionsFromPool(pool) {
    const storage = getStorage();
    if (!Array.isArray(pool) || !storage) return [];
    return pool
      .map((q) => ({ q, stats: storage.getStats(q.key) }))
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

  // =========================================================================
  // セッション生成 ＆ ボス追問
  // =========================================================================

  function pickDungeonForSession(appState, overrideStudyMode, options) {
    if (options && options.dungeonState) {
      return options.dungeonState;
    }
    if (overrideStudyMode === 'retry' && appState.dungeonState) {
      return appState.dungeonState;
    }
    const dungeonsApi = getDungeonsApi();
    if (!dungeonsApi || typeof dungeonsApi.pickNextDungeonState !== 'function') {
      return null;
    }
    const currentForAdvance = options && options.advanceDungeon ? appState.dungeonState : null;
    return dungeonsApi.pickNextDungeonState(currentForAdvance);
  }

  function createSession(customQuestions, overrideStudyMode, options) {
    const appState = (options && options.state) || getAppState();
    const grading = getGrading();
    if (!appState || !grading || !appState.selectedInputModes) return null;

    const availableModes = Array.from(appState.selectedInputModes);
    if (availableModes.length === 0) return null;

    const studyMode = overrideStudyMode || appState.studyMode;
    const recordHistory = options && options.recordHistory === false ? false : true;

    let questions;
    if (Array.isArray(customQuestions) && customQuestions.length > 0) {
      questions = customQuestions.slice();
    } else {
      const pool = getSelectedPool(appState);
      const source =
        studyMode === 'weak' ? getWeakQuestionsFromPool(pool) : grading.shuffleArray(pool);
      questions = source.slice(0, Math.min(QUESTIONS_PER_SET, source.length));
    }
    if (questions.length === 0) return null;

    const dungeonState = pickDungeonForSession(appState, overrideStudyMode, options);
    const dungeonStreak =
      options && options.advanceDungeon
        ? normalizeDungeonStreak(appState.dungeonStreak + 1)
        : overrideStudyMode === 'retry'
          ? normalizeDungeonStreak(appState.dungeonStreak)
          : 1;

    const questionInputModes = questions.map((q) => {
      if (q && (q.lockedInputMode === 'choice' || q.lockedInputMode === 'typing')) {
        return q.lockedInputMode;
      }
      const eligible = getEligibleInputModesForPattern(q.pattern, appState.selectedInputModes);
      const modesForQ = eligible.length > 0 ? eligible : q.pattern.allowedInputModes || ['choice'];
      return modesForQ[Math.floor(Math.random() * modesForQ.length)];
    });

    const hasBoss = recordHistory !== false && questions.length >= QUESTIONS_PER_SET;
    const session = {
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
      dungeonState,
      dungeonStreak,
      bossHp: hasBoss ? BOSS_MAX_HP : 0,
      bossMaxHp: hasBoss ? BOSS_MAX_HP : 0,
      bossAccumulatedExp: 0,
      bossIntroShown: false,
      bossEngaged: false,
      clearRecorded: false,
      questionMonsters: {},
    };

    const shouldStartNewRun = recordHistory !== false && !(options && options.advanceDungeon);
    return { session, dungeonState, dungeonStreak, recordHistory, shouldStartNewRun };
  }

  function appendNextBossQuestion(sess) {
    if (!sess || !isBossQuestion(sess) || sess.bossHp <= 0) return false;
    if (sess.currentIndex < sess.questions.length - 1) return false;

    const pool = getSelectedPool();
    let candidates = sess.studyMode === 'weak' ? getWeakQuestionsFromPool(pool) : pool;
    if (!candidates || candidates.length === 0) {
      candidates = pool;
    }
    if (!candidates || candidates.length === 0) {
      candidates = getRawSelectedPool();
    }
    if (!candidates || candidates.length === 0) {
      candidates = Array.isArray(sess.questions) ? sess.questions : [];
    }
    if (candidates.length === 0) return false;

    const recentKeys = new Set(
      sess.questions.slice(-Math.min(5, sess.questions.length)).map((q) => q.key)
    );
    let fresh = candidates.filter((q) => !recentKeys.has(q.key));
    if (fresh.length === 0) {
      const lastKey = sess.questions[sess.questions.length - 1].key;
      fresh = candidates.filter((q) => q.key !== lastKey);
    }
    if (fresh.length === 0) {
      fresh = candidates;
    }

    const fixedMode =
      sess.isMixedInputMode === false &&
      Array.isArray(sess.questionInputModes) &&
      (sess.questionInputModes[0] === 'choice' || sess.questionInputModes[0] === 'typing')
        ? sess.questionInputModes[0]
        : null;
    if (fixedMode) {
      const modeCompatible = fresh.filter(
        (q) =>
          (!q.lockedInputMode || q.lockedInputMode === fixedMode) &&
          (!Array.isArray(q.pattern.allowedInputModes) ||
            q.pattern.allowedInputModes.includes(fixedMode))
      );
      if (modeCompatible.length > 0) {
        fresh = modeCompatible;
      }
    }

    const nextQ = fresh[Math.floor(Math.random() * fresh.length)];
    const allowedModes = Array.isArray(nextQ.pattern.allowedInputModes)
      ? nextQ.pattern.allowedInputModes
      : ['choice', 'typing'];
    let nextMode;
    if (nextQ && (nextQ.lockedInputMode === 'choice' || nextQ.lockedInputMode === 'typing')) {
      nextMode = nextQ.lockedInputMode;
    } else if (fixedMode && allowedModes.includes(fixedMode)) {
      nextMode = fixedMode;
    } else {
      const eligible = getEligibleInputModesForPattern(nextQ.pattern);
      const modesForQ = eligible.length > 0 ? eligible : allowedModes;
      nextMode = modesForQ[Math.floor(Math.random() * modesForQ.length)];
    }

    sess.questions.push(nextQ);
    sess.questionInputModes.push(nextMode);
    return true;
  }

  // =========================================================================
  // 問題制限時間タイマー（Task #7 / #17 / #24・世代管理付き）
  // =========================================================================

  function getTimeLimitSeconds(q, inputMode) {
    const kind =
      (q && (q.kind || (q.pattern && q.pattern.kind))) ||
      (q && typeof q.patternId === 'string'
        ? q.patternId.includes('word')
          ? 'word'
          : q.patternId.includes('idiom')
            ? 'idiom'
            : 'sentence'
        : 'sentence');
    if (inputMode === 'typing') {
      if (kind === 'word') return 60;
      if (kind === 'idiom') return 90;
      return 180;
    }
    if (kind === 'word') return 30;
    if (kind === 'idiom') return 45;
    return 60;
  }

  function formatTimerSeconds(sec) {
    const s = Math.max(0, Math.ceil(sec));
    if (s >= 60) {
      const m = Math.floor(s / 60);
      const rem = s % 60;
      return `⏱ ${m}:${String(rem).padStart(2, '0')}`;
    }
    return `⏱ ${s}秒`;
  }

  function renderTimerUi() {
    const el = ensureElements();
    if (!el.quizTimerWrap) return;
    const totalMs = Math.max(1000, questionTimerState.totalSec * 1000);
    const remSec = Math.max(0, questionTimerState.remainingMs / 1000);
    const pct = Math.max(0, Math.min(100, (questionTimerState.remainingMs / totalMs) * 100));
    if (el.quizTimerText) el.quizTimerText.textContent = formatTimerSeconds(remSec);
    if (el.quizTimerFill) el.quizTimerFill.style.width = `${pct}%`;
    el.quizTimerWrap.classList.toggle('is-danger', remSec <= 3);
    el.quizTimerWrap.classList.toggle('is-warning', remSec > 3 && remSec <= 10);
  }

  function stopTimer() {
    timerGen += 1;
    if (questionTimerInterval !== null) {
      global.clearInterval(questionTimerInterval);
      questionTimerInterval = null;
    }
    questionTimerState.paused = false;
  }

  function handleTimerTick(myGen) {
    if (myGen !== timerGen) return;
    const st = getAppState();
    if (
      questionTimerState.paused ||
      !st ||
      !st.session ||
      st.session.answered ||
      st.view !== 'quiz'
    ) {
      questionTimerState.lastTickAt = nowMs();
      return;
    }
    const now = nowMs();
    const dt = Math.max(0, now - questionTimerState.lastTickAt);
    questionTimerState.lastTickAt = now;
    questionTimerState.remainingMs = Math.max(0, questionTimerState.remainingMs - dt);
    renderTimerUi();

    const whole = Math.ceil(questionTimerState.remainingMs / 1000);
    if (whole !== questionTimerState.lastWholeSec) {
      questionTimerState.lastWholeSec = whole;
      if (whole > 0 && whole <= 3) {
        notifyHook('onTimerTickWarning', whole);
      }
    }

    if (questionTimerState.remainingMs <= 0) {
      stopTimer();
      notifyHook('onTimerTimeout');
    }
  }

  function startTimer(seconds) {
    stopTimer();
    const el = ensureElements();
    if (!el.quizTimerWrap) return;
    const myGen = timerGen;
    questionTimerState = {
      totalSec: seconds,
      remainingMs: seconds * 1000,
      lastTickAt: nowMs(),
      lastWholeSec: seconds,
      paused: false,
    };
    el.quizTimerWrap.hidden = false;
    renderTimerUi();
    questionTimerInterval = global.setInterval(() => handleTimerTick(myGen), 100);
  }

  function pauseTimer() {
    questionTimerState.paused = true;
  }

  function resumeTimer() {
    if (!questionTimerState.paused) return;
    const st = getAppState();
    if (
      !st ||
      st.view !== 'quiz' ||
      !st.session ||
      st.session.answered ||
      st.pendingTownReturn
    ) {
      return;
    }
    questionTimerState.lastTickAt = nowMs();
    questionTimerState.paused = false;
  }

  function clampTimerLimit(newLimitSec) {
    const limit = Number(newLimitSec);
    if (!Number.isFinite(limit) || limit <= 0) return false;
    const limitMs = limit * 1000;
    if (questionTimerState.remainingMs > limitMs) {
      questionTimerState.totalSec = limit;
      questionTimerState.remainingMs = limitMs;
      questionTimerState.lastWholeSec = Math.ceil(limit);
      renderTimerUi();
      return true;
    }
    return false;
  }

  function getTimerState() {
    return { ...questionTimerState };
  }

  // =========================================================================
  // オートセーブ ＆ 中断再開バナー（Task #15 / #21 / #30 / #32）
  // =========================================================================

  function buildAutosavePayload(sess, appState) {
    if (!sess || !Array.isArray(sess.questions) || sess.questions.length === 0) return null;
    const st = appState || getAppState() || {};
    return {
      v: 1,
      savedAt: nowMs(),
      questionKeys: sess.questions.map((q) => q.key),
      currentIndex: sess.currentIndex,
      answered: Boolean(sess.answered),
      questionInputModes: sess.questionInputModes,
      isMixedInputMode: Boolean(sess.isMixedInputMode),
      studyMode: sess.studyMode,
      recordHistory: sess.recordHistory !== false,
      totalGainedExp: sanitizeNonNegativeInt(sess.totalGainedExp),
      dungeonState: sess.dungeonState || st.dungeonState || null,
      dungeonStreak: normalizeDungeonStreak(sess.dungeonStreak || st.dungeonStreak),
      buffs: st.buffs || {
        overdrive: { active: false, guaranteedLeft: 0 },
        darkAegis: { active: false, guaranteedLeft: 0 },
      },
      bossHp: typeof sess.bossHp === 'number' ? sess.bossHp : 0,
      bossMaxHp: typeof sess.bossMaxHp === 'number' ? sess.bossMaxHp : 0,
      bossAccumulatedExp: sanitizeNonNegativeInt(sess.bossAccumulatedExp),
      bossIntroShown: Boolean(sess.bossIntroShown),
      bossEngaged: Boolean(sess.bossEngaged),
      questionMonsters: sess.questionMonsters || {},
      results: Array.isArray(sess.results)
        ? sess.results.map((r) => ({
            key: r.question.key,
            isCorrect: Boolean(r.isCorrect),
            userAnswer: r.userAnswer || '',
            gainedExp: r.gainedExp || 0,
            damageTaken: r.damageTaken || 0,
          }))
        : [],
    };
  }

  function saveAutosave(sess) {
    const storage = getStorage();
    if (!storage) return false;
    const st = getAppState();
    const targetSess = sess || (st && st.session);
    const payload = buildAutosavePayload(targetSess, st);
    if (!payload) return false;
    storage.saveAutosave(payload);
    return true;
  }

  function restoreSavedResults(savedResults, qMap) {
    if (!Array.isArray(savedResults)) return [];
    return savedResults
      .map((r) => {
        const q = r && qMap.get(r.key);
        if (!q) return null;
        return {
          question: q,
          isCorrect: Boolean(r.isCorrect),
          userAnswer: typeof r.userAnswer === 'string' ? r.userAnswer : '',
          gainedExp: sanitizeNonNegativeInt(r.gainedExp),
          damageTaken: sanitizeNonNegativeInt(r.damageTaken),
        };
      })
      .filter(Boolean);
  }

  function restoreSavedBuffs(savedBuffs) {
    if (!savedBuffs || !savedBuffs.overdrive || !savedBuffs.darkAegis) return null;
    return {
      overdrive: {
        active: Boolean(savedBuffs.overdrive.active),
        guaranteedLeft: sanitizeNonNegativeInt(savedBuffs.overdrive.guaranteedLeft),
      },
      darkAegis: {
        active: Boolean(savedBuffs.darkAegis.active),
        guaranteedLeft: sanitizeNonNegativeInt(savedBuffs.darkAegis.guaranteedLeft),
      },
    };
  }

  function restoreAutosaveSession(savedRun) {
    if (!savedRun || !Array.isArray(savedRun.questionKeys) || savedRun.questionKeys.length === 0) {
      return { ok: false, reason: 'empty' };
    }
    const qMap = new Map(
      getAllQuestions()
        .filter((q) => q && q.enabled !== false)
        .map((q) => [q.key, q])
    );
    const restoredQuestions = savedRun.questionKeys.map((k) => qMap.get(k)).filter(Boolean);
    if (restoredQuestions.length !== savedRun.questionKeys.length) {
      return { ok: false, reason: 'mismatch' };
    }

    const restoredResults = restoreSavedResults(savedRun.results, qMap);
    const buffs = restoreSavedBuffs(savedRun.buffs);
    const baseIndex = sanitizeNonNegativeInt(savedRun.currentIndex);
    const resumeIndex = savedRun.answered ? baseIndex + 1 : baseIndex;
    const restoredStreak = normalizeDungeonStreak(savedRun.dungeonStreak);
    const hasBoss = savedRun.recordHistory !== false && restoredQuestions.length >= QUESTIONS_PER_SET;
    const restoredBossMaxHp = hasBoss
      ? Math.max(1, sanitizeNonNegativeInt(savedRun.bossMaxHp) || BOSS_MAX_HP)
      : 0;
    const restoredBossHp = hasBoss
      ? typeof savedRun.bossHp === 'number' && Number.isFinite(savedRun.bossHp)
        ? Math.max(0, Math.min(restoredBossMaxHp, Math.floor(savedRun.bossHp)))
        : restoredBossMaxHp
      : 0;
    const dungeonState = savedRun.dungeonState || null;
    const savedMonsters =
      savedRun.questionMonsters &&
      typeof savedRun.questionMonsters === 'object' &&
      !Array.isArray(savedRun.questionMonsters)
        ? savedRun.questionMonsters
        : {};

    const session = {
      questions: restoredQuestions,
      currentIndex: Math.min(resumeIndex, restoredQuestions.length - 1),
      answered: false,
      currentChoices: [],
      results: restoredResults,
      questionInputModes:
        Array.isArray(savedRun.questionInputModes) &&
        savedRun.questionInputModes.length === restoredQuestions.length
          ? savedRun.questionInputModes.map((m) => (m === 'typing' ? 'typing' : 'choice'))
          : restoredQuestions.map(() => 'choice'),
      isMixedInputMode: Boolean(savedRun.isMixedInputMode),
      inputMode: 'choice',
      studyMode: savedRun.studyMode || 'normal',
      recordHistory: savedRun.recordHistory !== false,
      totalGainedExp: sanitizeNonNegativeInt(savedRun.totalGainedExp),
      dungeonState,
      dungeonStreak: restoredStreak,
      bossHp: restoredBossHp,
      bossMaxHp: restoredBossMaxHp,
      bossAccumulatedExp: hasBoss ? sanitizeNonNegativeInt(savedRun.bossAccumulatedExp) : 0,
      bossIntroShown: Boolean(savedRun.bossIntroShown),
      bossEngaged: Boolean(savedRun.bossEngaged),
      clearRecorded: false,
      questionMonsters: savedMonsters,
    };

    return {
      ok: true,
      session,
      dungeonState,
      dungeonStreak: restoredStreak,
      buffs,
      resumeIndex,
      isCompleted: resumeIndex >= restoredQuestions.length,
    };
  }

  function renderAutosaveBanner() {
    const el = ensureElements();
    const storage = getStorage();
    if (!el.autosaveBanner || !storage) return;
    const savedRun = storage.loadAutosave();
    if (!savedRun || !Array.isArray(savedRun.questionKeys) || savedRun.questionKeys.length === 0) {
      el.autosaveBanner.hidden = true;
      return;
    }
    const baseIdx = sanitizeNonNegativeInt(savedRun.currentIndex);
    const nextIdx = savedRun.answered ? baseIdx + 1 : baseIdx;
    if (nextIdx >= savedRun.questionKeys.length) {
      storage.clearAutosave();
      finalizeAbandonedRun();
      el.autosaveBanner.hidden = true;
      return;
    }
    const validKeySet = new Set(
      getAllQuestions()
        .filter((q) => q && q.enabled !== false)
        .map((q) => q.key)
    );
    const hasAllValidKeys = savedRun.questionKeys.every(
      (k) => typeof k === 'string' && validKeySet.has(k)
    );
    if (!hasAllValidKeys) {
      storage.clearAutosave();
      finalizeAbandonedRun();
      el.autosaveBanner.hidden = true;
      return;
    }
    const dState = savedRun.dungeonState;
    const dungeonText =
      dState && dState.dungeon
        ? `🗺️ ${dState.dungeon.name}（${dState.floorLabel}）`
        : 'ダンジョン探索中';
    const savedStreak = normalizeDungeonStreak(savedRun.dungeonStreak);
    const streakText = savedStreak >= 2 ? `（🔥 ${savedStreak}連戦目）` : '';
    if (el.autosaveBannerDetail) {
      el.autosaveBannerDetail.textContent = `${dungeonText}${streakText} — ${nextIdx + 1} / ${savedRun.questionKeys.length}問目`;
    }
    el.autosaveBanner.hidden = false;
  }

  function resumeFromAutosave() {
    const storage = getStorage();
    if (!storage) return null;
    const savedRun = storage.loadAutosave();
    const restored = restoreAutosaveSession(savedRun);
    if (!restored.ok) {
      if (restored.reason === 'mismatch') {
        storage.clearAutosave();
        finalizeAbandonedRun();
      }
      renderAutosaveBanner();
      return null;
    }
    notifyHook('onResumeSession', restored);
    return restored;
  }

  function discardAutosave() {
    const storage = getStorage();
    if (storage) {
      storage.clearAutosave();
    }
    finalizeAbandonedRun();
    const st = getAppState();
    if (st) {
      st.dungeonStreak = 1;
      st.dungeonState = null;
    }
    notifyHook('onDiscardAutosave');
    renderAutosaveBanner();
  }

  // =========================================================================
  // イベント登録 ＆ 初期化
  // =========================================================================

  function bindEvents() {
    if (listenersBound) return;
    listenersBound = true;
    const el = ensureElements();
    if (el.autosaveResumeBtn) {
      el.autosaveResumeBtn.addEventListener('click', resumeFromAutosave);
    }
    if (el.autosaveDiscardBtn) {
      el.autosaveDiscardBtn.addEventListener('click', discardAutosave);
    }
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

  global.EigoQuizSession = {
    QUESTIONS_PER_SET,
    BOSS_MAX_HP,
    init,
    normalizeDungeonStreak,
    sanitizeNonNegativeInt,
    isBossQuestion,
    getAllQuestions,
    getEligibleInputModesForPattern,
    getRawSelectedPool,
    getSelectedPool,
    getWeakQuestionsFromPool,
    createSession,
    appendNextBossQuestion,
    getTimeLimitSeconds,
    formatTimerSeconds,
    startTimer,
    stopTimer,
    pauseTimer,
    resumeTimer,
    clampTimerLimit,
    getTimerState,
    renderTimerUi,
    buildAutosavePayload,
    saveAutosave,
    restoreAutosaveSession,
    renderAutosaveBanner,
    resumeFromAutosave,
    discardAutosave,
  };
})(window);
