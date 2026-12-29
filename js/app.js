/**
 * Eigo Quest — メインアプリケーション司令塔
 *
 * - アプリ state 所有・画面遷移・攻略中戦績連携（#37）
 * - 下位 4 モジュール（EigoQuizSession / EigoEffectsUI / EigoScreensUI / EigoQuizUI）への init(hooks) 接続
 * - 音声ブリッジ（EigoAudio）・クラウド同期ブリッジ（EigoCloudSyncUI）・グローバル Escape・PWA 登録
 */
(function (global) {
  'use strict';

  const QuestionBank = global.EigoQuestionBank || null;
  const CHAPTERS =
    QuestionBank && typeof QuestionBank.getChapters === 'function'
      ? QuestionBank.getChapters()
      : [];
  const Storage = global.EigoStorage;
  const Grading = global.EigoGrading;
  const BattleStats = global.EigoBattleStats || null;
  const BattleRecordUI = global.EigoBattleRecordUI || null;
  const Theme = global.EigoTheme || null;
  const Audio = global.EigoAudio || null;

  const validChapterIds = new Set(CHAPTERS.map((c) => c.id));

  // =========================================================================
  // Application State & Settings Persistence
  // =========================================================================

  function parseSyncedSettings(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const chapters = Array.isArray(src.selectedChapterIds)
      ? src.selectedChapterIds.filter((id) => validChapterIds.has(id))
      : [];
    const patterns = Array.isArray(src.selectedPatternIds)
      ? src.selectedPatternIds.filter((id) => Boolean(Grading.PATTERNS[id]))
      : [];
    const inputModes = Array.isArray(src.selectedInputModes)
      ? src.selectedInputModes.filter((m) => m === 'choice' || m === 'typing')
      : ['choice', 'typing'];

    return {
      selectedChapterIds: new Set(chapters.length > 0 ? chapters : CHAPTERS.map((c) => c.id)),
      // 既存ユーザーの保存済み selectedPatternIds はそのまま維持し、新規ユーザーのみ全6種ON（Task #14 確定仕様）
      selectedPatternIds: new Set(patterns.length > 0 ? patterns : Grading.PATTERN_ORDER),
      studyMode: src.studyMode === 'weak' ? 'weak' : 'normal',
      selectedInputModes: new Set(inputModes.length > 0 ? inputModes : ['choice', 'typing']),
      includedFlagLevels: new Set(Storage.normalizeIncludedFlagLevels(src)),
      includedDifficulties: new Set(Storage.normalizeIncludedDifficulties(src)),
    };
  }

  const saved = Storage.loadSettings() || {};
  const initialSynced = parseSyncedSettings(saved);

  const state = {
    view: 'setup',
    selectedChapterIds: initialSynced.selectedChapterIds,
    selectedPatternIds: initialSynced.selectedPatternIds,
    studyMode: initialSynced.studyMode,
    selectedInputModes: initialSynced.selectedInputModes,
    includedFlagLevels: initialSynced.includedFlagLevels,
    includedDifficulties: initialSynced.includedDifficulties,
    soundEnabled: saved.soundEnabled !== undefined ? Boolean(saved.soundEnabled) : true,
    theme: Theme
      ? Theme.getMode()
      : saved.theme === 'dark' || saved.theme === 'light' || saved.theme === 'system'
        ? saved.theme
        : 'system',
    buffs: {
      overdrive: { active: false, guaranteedLeft: 0 },
      darkAegis: { active: false, guaranteedLeft: 0 },
    },
    dungeonState: null,
    dungeonStreak: 1,
    pendingTownReturn: false,
    pendingReviveInfo: null,
    recordsReturnView: 'setup',
    session: null,
    recordsFilter: {
      chapterId: 'all',
      patternId: 'all',
      flag: 'all',
      difficulty: 'all',
      status: 'all',
    },
  };

  function persistSettings() {
    Storage.saveSettings({
      selectedChapterIds: Array.from(state.selectedChapterIds),
      selectedPatternIds: Array.from(state.selectedPatternIds),
      studyMode: state.studyMode,
      selectedInputModes: Array.from(state.selectedInputModes),
      includedFlagLevels: Storage.FLAG_LEVELS.filter((lv) => state.includedFlagLevels.has(lv)),
      includedDifficulties: Storage.DIFFICULTY_LEVELS.filter((lv) =>
        state.includedDifficulties.has(lv)
      ),
      soundEnabled: state.soundEnabled,
      theme: state.theme,
    });
  }

  // =========================================================================
  // DOM References (Commander-owned: 10 elements)
  // =========================================================================

  const els = {
    navBrandLink: document.getElementById('nav-brand-link'),
    navTabSetup: document.getElementById('nav-tab-setup'),
    navTabRecords: document.getElementById('nav-tab-records'),
    viewSetup: document.getElementById('view-setup'),
    viewQuiz: document.getElementById('view-quiz'),
    viewResult: document.getElementById('view-result'),
    viewRecords: document.getElementById('view-records'),
    recordsBackSetupBtn: document.getElementById('records-back-setup-btn'),
    quizSoundBtn: document.getElementById('quiz-sound-btn'),
    pwaInstallBtn: document.getElementById('pwa-install-btn'),
  };

  // =========================================================================
  // Dynamic Module Dispatchers
  // =========================================================================

  function callGlobalModule(globalName, methodName, ...args) {
    const api = global[globalName];
    if (api && typeof api[methodName] === 'function') {
      return api[methodName](...args);
    }
    return undefined;
  }

  function callAudio(methodName, ...args) {
    const api = global.EigoAudio || Audio || null;
    if (api && typeof api[methodName] === 'function') {
      return api[methodName](...args);
    }
    return undefined;
  }

  function callCloudSyncUI(methodName, ...args) {
    return callGlobalModule('EigoCloudSyncUI', methodName, ...args);
  }

  function callQuizSession(methodName, ...args) {
    return callGlobalModule('EigoQuizSession', methodName, ...args);
  }

  function callEffectsUI(methodName, ...args) {
    return callGlobalModule('EigoEffectsUI', methodName, ...args);
  }

  function callScreensUI(methodName, ...args) {
    return callGlobalModule('EigoScreensUI', methodName, ...args);
  }

  function callQuizUI(methodName, ...args) {
    return callGlobalModule('EigoQuizUI', methodName, ...args);
  }

  function invokeRankingFallback(methodName) {
    const api = global.EigoCloudSyncUI;
    if (api && typeof api[methodName] === 'function') {
      return api[methodName]();
    }
    if (global.EigoRanking && typeof global.EigoRanking[methodName] === 'function') {
      try {
        return Promise.resolve(global.EigoRanking[methodName]()).catch(() => {});
      } catch (_err) {
        return undefined;
      }
    }
    return undefined;
  }

  function publishOwnRankingSafe() {
    return invokeRankingFallback('publishOwnRanking');
  }

  function deleteOwnRankingSafe() {
    return invokeRankingFallback('deleteOwnRanking');
  }

  // =========================================================================
  // Audio Bridge (480ms Delayed TTS with Generation Guard — Task #11 / #41)
  // =========================================================================

  let fallbackSpeechTimer = null;
  let speechGen = 0;

  function cancelScheduledAutoSpeech() {
    speechGen += 1;
    if (fallbackSpeechTimer !== null) {
      global.clearTimeout(fallbackSpeechTimer);
      fallbackSpeechTimer = null;
    }
    callAudio('cancelScheduledSpeech');
  }

  function scheduleAutoSpeechAfterSe(text) {
    if (!state.soundEnabled || !text) return;
    const api = global.EigoAudio || Audio || null;
    if (api && typeof api.scheduleSpeechAfterSe === 'function') {
      api.scheduleSpeechAfterSe(() => {
        Grading.speakEnglish(text);
      });
      return;
    }
    cancelScheduledAutoSpeech();
    const myGen = speechGen;
    fallbackSpeechTimer = global.setTimeout(() => {
      if (myGen !== speechGen) return;
      fallbackSpeechTimer = null;
      if (state.view !== 'quiz' || !state.soundEnabled) return;
      Grading.speakEnglish(text);
    }, 480);
  }

  function updateSoundButton() {
    if (!els.quizSoundBtn) return;
    els.quizSoundBtn.textContent = state.soundEnabled ? '🔊' : '🔇';
    els.quizSoundBtn.setAttribute('aria-pressed', String(state.soundEnabled));
    els.quizSoundBtn.setAttribute('aria-label', state.soundEnabled ? '音声ON' : '音声OFF');
    els.quizSoundBtn.title = state.soundEnabled ? '音声ON（タップでOFF）' : '音声OFF（タップでON）';
    els.quizSoundBtn.classList.toggle('is-muted', !state.soundEnabled);
  }

  callAudio('configure', {
    isSoundEnabled: () => Boolean(state.soundEnabled),
    canPlayClearBgm: () => state.view === 'result',
    canAutoSpeak: () => state.view === 'quiz',
  });

  // =========================================================================
  // Navigation, In-Dungeon Records (#37) & Session Orchestration
  // =========================================================================

  function updateRecordsBackButton() {
    if (!els.recordsBackSetupBtn) return;
    const backToQuiz = state.recordsReturnView === 'quiz' && Boolean(state.session);
    els.recordsBackSetupBtn.textContent = backToQuiz ? '← クイズに戻る' : '← 街に戻る';
    els.recordsBackSetupBtn.setAttribute('aria-label', backToQuiz ? 'クイズに戻る' : '街に戻る');
    els.recordsBackSetupBtn.title = backToQuiz ? 'クイズに戻る' : '街に戻る';
  }

  function switchView(viewName) {
    if (viewName !== 'quiz') {
      cancelScheduledAutoSpeech();
      callEffectsUI('clearTransientQuizEffects');
      if (viewName === 'records' && state.recordsReturnView === 'quiz' && state.session) {
        callQuizSession('pauseTimer');
      } else {
        callQuizSession('stopTimer');
      }
    }
    if (viewName !== 'result') {
      callAudio('stopClearBgm');
    }
    if (viewName === 'setup' || viewName === 'result') {
      state.recordsReturnView = 'setup';
      updateRecordsBackButton();
    }
    state.view = viewName;
    if (els.viewSetup) els.viewSetup.hidden = viewName !== 'setup';
    if (els.viewQuiz) els.viewQuiz.hidden = viewName !== 'quiz';
    if (els.viewResult) els.viewResult.hidden = viewName !== 'result';
    if (els.viewRecords) els.viewRecords.hidden = viewName !== 'records';

    if (els.navTabSetup) {
      els.navTabSetup.classList.toggle(
        'is-active',
        viewName === 'setup' || viewName === 'quiz' || viewName === 'result'
      );
    }
    if (els.navTabRecords) {
      els.navTabRecords.classList.toggle('is-active', viewName === 'records');
    }

    if (viewName === 'setup') {
      callScreensUI('renderSetupView');
    } else if (viewName === 'records') {
      const dungeonLocked = state.recordsReturnView === 'quiz' && Boolean(state.session);
      updateRecordsBackButton();
      if (BattleRecordUI && typeof BattleRecordUI.openDefaultTab === 'function') {
        BattleRecordUI.openDefaultTab({ dungeonLocked });
      } else {
        callScreensUI('renderRecordsView');
      }
    }
    callEffectsUI('syncLowHpEffect');
    callScreensUI('updateGlobalWeakBadge');
    global.scrollTo({ top: 0, behavior: 'instant' });
  }

  function openRecordsFromQuiz() {
    if (!state.session || state.pendingTownReturn || state.view !== 'quiz') return;
    callQuizUI('prepareLeaveForRecords');
    state.recordsReturnView = 'quiz';
    callQuizSession('pauseTimer');
    switchView('records');
  }

  function openRecordsFromSetup() {
    state.recordsReturnView = 'setup';
    switchView('records');
  }

  function returnFromRecords() {
    if (state.recordsReturnView === 'quiz' && state.session) {
      switchView('quiz');
      const dropdownClosed = Boolean(callQuizUI('isItemDropdownClosed'));
      if (!state.session.answered && !state.pendingTownReturn && dropdownClosed) {
        callQuizSession('resumeTimer');
      }
      return;
    }
    state.recordsReturnView = 'setup';
    updateRecordsBackButton();
    switchView('setup');
  }

  function startQuizSession(customQuestions, overrideStudyMode, options) {
    const created = callQuizSession('createSession', customQuestions, overrideStudyMode, options);
    if (!created) return;

    callQuizUI('clearPendingDropTimers');
    state.dungeonState = created.dungeonState;
    state.dungeonStreak = created.dungeonStreak;
    state.pendingTownReturn = false;
    state.pendingReviveInfo = null;
    state.recordsReturnView = 'setup';
    updateRecordsBackButton();
    state.session = created.session;

    if (BattleStats && created.shouldStartNewRun) {
      BattleStats.startNewRun(created.dungeonState);
    }

    switchView('quiz');
    callQuizUI('renderCurrentQuestion');
  }

  function handleResumeSession(restored) {
    if (!restored || !restored.ok) return;
    callQuizUI('clearPendingDropTimers');
    if (restored.buffs) {
      state.buffs = restored.buffs;
    }
    state.dungeonState = restored.dungeonState;
    state.dungeonStreak = restored.dungeonStreak;
    state.pendingTownReturn = false;
    state.pendingReviveInfo = null;
    state.recordsReturnView = 'setup';
    updateRecordsBackButton();
    state.session = restored.session;

    if (restored.isCompleted) {
      callScreensUI('renderResultView', { playBgm: true });
    } else {
      switchView('quiz');
      callQuizUI('renderCurrentQuestion');
    }
  }

  function handleReviveClosed() {
    state.pendingTownReturn = false;
    state.pendingReviveInfo = null;
    state.recordsReturnView = 'setup';
    state.session = null;
    callQuizUI('clearPendingDropTimers');
    updateRecordsBackButton();
    switchView('setup');
  }

  function reloadStateFromStorage() {
    const synced = parseSyncedSettings(Storage.loadSettings());
    state.selectedChapterIds = synced.selectedChapterIds;
    state.selectedPatternIds = synced.selectedPatternIds;
    state.studyMode = synced.studyMode;
    state.selectedInputModes = synced.selectedInputModes;
    state.includedFlagLevels = synced.includedFlagLevels;
    state.includedDifficulties = synced.includedDifficulties;
    // 効果音ON/OFF・テーマ設定は端末ローカル専用のため上書きせず保持
    callScreensUI('updateThemeButton');

    if (BattleStats) {
      BattleStats.syncUnlockedTitles(Storage.getLevelInfo().level, { suppressNotify: true });
    }
    callScreensUI('renderSetupView');
    callScreensUI('updateGlobalWeakBadge');
    if (state.view === 'quiz' && state.session) {
      callQuizUI('syncAfterCloudReload');
    } else if (state.view === 'records') {
      if (BattleRecordUI && typeof BattleRecordUI.renderActiveTab === 'function') {
        BattleRecordUI.renderActiveTab();
      } else {
        callScreensUI('renderRecordsView');
      }
    }
  }

  // =========================================================================
  // Global Event Listeners & PWA Registration
  // =========================================================================

  function bindGlobalEvents() {
    if (els.navBrandLink) {
      els.navBrandLink.addEventListener('click', (e) => {
        e.preventDefault();
        switchView('setup');
      });
    }
    if (els.navTabSetup) {
      els.navTabSetup.addEventListener('click', () => switchView('setup'));
    }
    if (els.navTabRecords) {
      els.navTabRecords.addEventListener('click', () => switchView('records'));
    }
    if (els.recordsBackSetupBtn) {
      els.recordsBackSetupBtn.addEventListener('click', returnFromRecords);
    }

    if (els.quizSoundBtn) {
      els.quizSoundBtn.addEventListener('click', () => {
        state.soundEnabled = !state.soundEnabled;
        persistSettings();
        updateSoundButton();
        if (state.soundEnabled) {
          callAudio('playCorrectSound');
        } else {
          callAudio('stopClearBgm');
          cancelScheduledAutoSpeech();
        }
      });
    }

    if (Theme && typeof Theme.subscribe === 'function') {
      Theme.subscribe(({ mode }) => {
        state.theme = mode;
        callScreensUI('updateThemeButton');
      });
    }

    // Pre-unlock AudioContext on user gesture so SE never drops on first answer
    ['pointerdown', 'keydown'].forEach((evt) => {
      document.addEventListener(
        evt,
        () => {
          callAudio('unlock');
        },
        { passive: true }
      );
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        callEffectsUI('handleEscapeKey');
        callCloudSyncUI('handleEscapeKey');
      }
    });
  }

  function setupPwa() {
    let deferredInstallPrompt = null;
    const installBtn = els.pwaInstallBtn;

    global.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (installBtn) installBtn.hidden = false;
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
      if (installBtn) installBtn.hidden = true;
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
  }

  // =========================================================================
  // Initialize Modules & Startup Sequence
  // =========================================================================

  function initModules() {
    callQuizSession('init', {
      getState: () => state,
      onTimerTimeout: () => callQuizUI('submitAnswer', false, '', -1, { isTimeout: true }),
      onTimerTickWarning: () => callAudio('playTimerTickSound'),
      onResumeSession: handleResumeSession,
      onDiscardAutosave: () => callQuizUI('clearPendingDropTimers'),
      onPublishRanking: publishOwnRankingSafe,
    });

    callEffectsUI('init', {
      getState: () => state,
      onCancelAutoSpeech: cancelScheduledAutoSpeech,
      onCallAudio: callAudio,
      onReviveClosed: handleReviveClosed,
    });

    callScreensUI('init', {
      getState: () => state,
      onPersistSettings: persistSettings,
      onSwitchView: switchView,
      onStartQuiz: startQuizSession,
      onOpenRecordsFromSetup: openRecordsFromSetup,
      onUpdatePlayerNameForm: () => callCloudSyncUI('updatePlayerNameFormState'),
      onPublishRanking: publishOwnRankingSafe,
      onDeleteRanking: deleteOwnRankingSafe,
      onAfterBattleRecordReset: () => callQuizUI('clearPendingDropTimers'),
      onCallAudio: callAudio,
    });

    callQuizUI('init', {
      getState: () => state,
      onSwitchView: switchView,
      onShowResult: (opts) => callScreensUI('renderResultView', opts),
      onOpenRecordsFromQuiz: openRecordsFromQuiz,
      onCancelAutoSpeech: cancelScheduledAutoSpeech,
      onScheduleAutoSpeech: scheduleAutoSpeechAfterSe,
      onCallAudio: callAudio,
      onPublishRanking: publishOwnRankingSafe,
      hasBlockingModal: () => Boolean(callCloudSyncUI('hasOpenModal')),
    });
  }

  initModules();
  bindGlobalEvents();
  setupPwa();

  if (BattleRecordUI && typeof BattleRecordUI.init === 'function') {
    const renderHeartsHtml =
      global.EigoEffectsUI && typeof global.EigoEffectsUI.renderHeartsHtml === 'function'
        ? global.EigoEffectsUI.renderHeartsHtml
        : undefined;
    BattleRecordUI.init({
      onRenderQuestionsTab: () => callScreensUI('renderRecordsView'),
      renderHeartsHtml,
    });
  }

  if (BattleStats) {
    // 結果画面離脱等でオートセーブ無し＆進行中ランが残っていれば安全に確定
    if (!Storage.loadAutosave()) {
      const initStats = BattleStats.getState();
      if (initStats && initStats.currentRun) {
        BattleStats.finalizeCurrentRun('return');
        publishOwnRankingSafe();
      }
    }
    BattleStats.syncUnlockedTitles(Storage.getLevelInfo().level, { suppressNotify: true });
  }

  updateSoundButton();
  callScreensUI('updateThemeButton');
  callScreensUI('renderSetupView');
  callScreensUI('updateGlobalWeakBadge');
  callCloudSyncUI('init', {
    onDataApplied: reloadStateFromStorage,
    onRenderLevelCard: () => callScreensUI('renderLevelCard'),
    onShowToast: (msg) => callEffectsUI('showEffectToast', msg),
  });
})(window);
