/**
 * Eigo Quest — メインアプリケーションロジック
 */
(function (global) {
  'use strict';

  const CHAPTERS = Array.isArray(global.EIGO_QUEST_CHAPTERS) ? global.EIGO_QUEST_CHAPTERS : [];
  const Storage = global.EigoStorage;
  const Grading = global.EigoGrading;
  const BattleStats = global.EigoBattleStats || null;
  const BattleRecordUI = global.EigoBattleRecordUI || null;
  const Theme = global.EigoTheme || null;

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

  const QUESTIONS_PER_SET = 10;
  const DUNGEONS_API = window.EIGO_QUEST_DUNGEONS || null;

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
    includedFlagLevels: new Set(Storage.normalizeIncludedFlagLevels(saved)),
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
      soundEnabled: state.soundEnabled,
      theme: state.theme,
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
    chapterList: document.getElementById('chapter-list'),
    chaptersSelectAll: document.getElementById('chapters-select-all'),
    chaptersClearAll: document.getElementById('chapters-clear-all'),
    patternList: document.getElementById('pattern-list'),
    patternsSelectAll: document.getElementById('patterns-select-all'),
    flagFilterList: document.getElementById('flag-filter-list'),
    flagFilterSelectAll: document.getElementById('flag-filter-select-all'),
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
    setupItemStrip: document.getElementById('setup-item-strip'),

    quizCard: document.getElementById('quiz-card'),
    quizQuitBtn: document.getElementById('quiz-quit-btn'),
    quizDungeonPill: document.getElementById('quiz-dungeon-pill'),
    quizRecordsBtn: document.getElementById('quiz-records-btn'),
    quizSoundBtn: document.getElementById('quiz-sound-btn'),
    quizCounter: document.getElementById('quiz-counter'),
    quizModePill: document.getElementById('quiz-mode-pill'),
    quizLevelBadge: document.getElementById('quiz-level-badge'),
    quizLevelTitle: document.getElementById('quiz-level-title'),
    quizActiveBuffs: document.getElementById('quiz-active-buffs'),
    quizLowHpBadge: document.getElementById('quiz-low-hp-badge'),
    quizHpHearts: document.getElementById('quiz-hp-hearts'),
    quizHpText: document.getElementById('quiz-hp-text'),
    quizItemToggleBtn: document.getElementById('quiz-item-toggle-btn'),
    quizItemTotalBadge: document.getElementById('quiz-item-total-badge'),
    quizItemDropdown: document.getElementById('quiz-item-dropdown'),
    quizItemGroups: document.getElementById('quiz-item-groups'),
    judgeOverlay: document.getElementById('judge-overlay'),
    judgeMark: document.getElementById('judge-mark'),
    judgeExpBadge: document.getElementById('judge-exp-badge'),
    rareFlashOverlay: document.getElementById('rare-flash-overlay'),
    lowHpVignette: document.getElementById('low-hp-vignette'),
    hintFlashPopup: document.getElementById('hint-flash-popup'),
    hintFlashSec: document.getElementById('hint-flash-sec'),
    hintFlashBody: document.getElementById('hint-flash-body'),
    hintFlashBarFill: document.getElementById('hint-flash-bar-fill'),
    dropToast: document.getElementById('drop-toast'),
    dropToastKicker: document.getElementById('drop-toast-kicker'),
    dropToastIcon: document.getElementById('drop-toast-icon'),
    dropToastName: document.getElementById('drop-toast-name'),
    dropToastSub: document.getElementById('drop-toast-sub'),
    effectToast: document.getElementById('effect-toast'),
    levelupToast: document.getElementById('levelup-toast'),
    levelupToastText: document.getElementById('levelup-toast-text'),
    levelupToastTitle: document.getElementById('levelup-toast-title'),
    quizProgressFill: document.getElementById('quiz-progress-fill'),
    quizChapterTag: document.getElementById('quiz-chapter-tag'),
    quizPatternTag: document.getElementById('quiz-pattern-tag'),
    quizPosTag: document.getElementById('quiz-pos-tag'),
    quizFlagGroup: document.getElementById('quiz-flag-group'),
    quizFlagBtn1: document.getElementById('quiz-flag-btn-1'),
    quizFlagBtn2: document.getElementById('quiz-flag-btn-2'),
    quizFlagBtn3: document.getElementById('quiz-flag-btn-3'),
    quizHistoryStrip: document.getElementById('quiz-history-strip'),
    quizInstruction: document.getElementById('quiz-instruction'),
    quizPrompt: document.getElementById('quiz-prompt'),
    quizSpeakPromptBtn: document.getElementById('quiz-speak-prompt-btn'),
    quizChoicesArea: document.getElementById('quiz-choices-area'),
    quizTypingForm: document.getElementById('quiz-typing-form'),
    quizTypingInput: document.getElementById('quiz-typing-input'),
    quizTypingSubmit: document.getElementById('quiz-typing-submit'),
    quizSkipBtn: document.getElementById('quiz-skip-btn'),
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
    resultStreakPreview: document.getElementById('result-streak-preview'),
    resultRetryWrongBtn: document.getElementById('result-retry-wrong-btn'),
    resultRetrySameBtn: document.getElementById('result-retry-same-btn'),
    resultBackSetupBtn: document.getElementById('result-back-setup-btn'),
    resultItemList: document.getElementById('result-item-list'),

    themeToggleBtn: document.getElementById('theme-toggle-btn'),
    recordsOpenBtn: document.getElementById('records-open-btn'),
    recordsBackSetupBtn: document.getElementById('records-back-setup-btn'),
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

    helpOpenBtn: document.getElementById('help-open-btn'),
    helpModal: document.getElementById('help-modal'),
    helpCloseBtn: document.getElementById('help-close-btn'),

    cloudSyncControls: document.getElementById('cloud-sync-controls'),
    cloudSyncStatus: document.getElementById('cloud-sync-status'),
    cloudAuthBtn: document.getElementById('cloud-auth-btn'),
    cloudSyncSettingsBtn: document.getElementById('cloud-sync-settings-btn'),
    cloudConflictModal: document.getElementById('cloud-conflict-modal'),
    cloudConflictCloudDetail: document.getElementById('cloud-conflict-cloud-detail'),
    cloudConflictLocalDetail: document.getElementById('cloud-conflict-local-detail'),
    cloudUseCloudBtn: document.getElementById('cloud-use-cloud-btn'),
    cloudUseLocalBtn: document.getElementById('cloud-use-local-btn'),
    cloudConflictCancelBtn: document.getElementById('cloud-conflict-cancel-btn'),
    cloudSyncSettingsModal: document.getElementById('cloud-sync-settings-modal'),
    cloudSyncSettingsCloseBtn: document.getElementById('cloud-sync-settings-close-btn'),
    cloudSyncSettingsState: document.getElementById('cloud-sync-settings-state'),
    cloudSyncSettingsRankingStatus: document.getElementById('cloud-sync-settings-ranking-status'),
    cloudSyncManualPushBtn: document.getElementById('cloud-sync-manual-push-btn'),
    cloudSyncManualPullBtn: document.getElementById('cloud-sync-manual-pull-btn'),
    cloudSyncLogoutBtn: document.getElementById('cloud-sync-logout-btn'),
    cloudSyncSettingsFeedback: document.getElementById('cloud-sync-settings-feedback'),
    playerNameRenameModal: document.getElementById('player-name-rename-modal'),
    playerNameRenameCurrent: document.getElementById('player-name-rename-current'),
    playerNameRenameForm: document.getElementById('player-name-rename-form'),
    playerNameRenameInput: document.getElementById('player-name-rename-input'),
    playerNameRenameError: document.getElementById('player-name-rename-error'),
    playerNameRenameSubmitBtn: document.getElementById('player-name-rename-submit-btn'),
    playerNameRenameCancelBtn: document.getElementById('player-name-rename-cancel-btn'),

    autosaveBanner: document.getElementById('autosave-banner'),
    autosaveBannerDetail: document.getElementById('autosave-banner-detail'),
    autosaveResumeBtn: document.getElementById('autosave-resume-btn'),
    autosaveDiscardBtn: document.getElementById('autosave-discard-btn'),

    quizTimerWrap: document.getElementById('quiz-timer-wrap'),
    quizTimerText: document.getElementById('quiz-timer-text'),
    quizTimerFill: document.getElementById('quiz-timer-fill'),

    quizEnemyStage: document.getElementById('quiz-enemy-stage'),
    quizEnemyBadge: document.getElementById('quiz-enemy-badge'),
    quizEnemyName: document.getElementById('quiz-enemy-name'),
    quizBossHpWrap: document.getElementById('quiz-boss-hp-wrap'),
    quizBossHpBars: document.getElementById('quiz-boss-hp-bars'),
    quizBossHpText: document.getElementById('quiz-boss-hp-text'),
    quizEnemyArt: document.getElementById('quiz-enemy-art'),
    bossAppearOverlay: document.getElementById('boss-appear-overlay'),
    bossAppearName: document.getElementById('boss-appear-name'),

    reviveOverlay: document.getElementById('revive-overlay'),
    revivePenaltyText: document.getElementById('revive-penalty-text'),
    reviveContinueBtn: document.getElementById('revive-continue-btn'),

    setupPlayerName: document.getElementById('setup-player-name'),
    playerNameSetupForm: document.getElementById('player-name-setup-form'),
    playerNameInput: document.getElementById('player-name-input'),
    playerNameSaveBtn: document.getElementById('player-name-save-btn'),
    playerNameSubNotice: document.getElementById('player-name-sub-notice'),
    playerNameError: document.getElementById('player-name-error'),
    quizPlayerName: document.getElementById('quiz-player-name'),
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
          `<span class="h-dot ${ok ? 'is-ok' : 'is-ng'}" title="${i + 1}回目: ${ok ? '正解' : '不正解'}">${ok ? '○' : '●'}</span>`
        );
      } else {
        dots.push('<span class="h-dot" title="未挑戦">·</span>');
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
    if (!els.navWeakBadge) return;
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

  // =========================================================================
  // Boss Profiles (Dedicated Boss Graphics for 10th Question — Task #13)
  // =========================================================================

  const BOSS_PROFILES = {
    cave: {
      name: '深淵の魔竜《アビス・ドラゴン》',
      svg: '<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="bCave" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#a855f7"/><stop offset="100%" stop-color="#dc2626"/></linearGradient></defs><path d="M8 46 L22 22 L32 34 L48 34 L58 22 L72 46 L58 42 L48 56 L32 56 L22 42 Z" fill="url(#bCave)" stroke="#fde047" stroke-width="2.2"/><path d="M26 24 L20 10 L33 19 M54 24 L60 10 L47 19" fill="#facc15" stroke="#fff" stroke-width="1.5"/><circle cx="32" cy="40" r="4" fill="#fef08a"/><circle cx="48" cy="40" r="4" fill="#fef08a"/><circle cx="32" cy="40" r="1.8" fill="#7f1d1d"/><circle cx="48" cy="40" r="1.8" fill="#7f1d1d"/><path d="M32 50 L36 54 L40 50 L44 54 L48 50" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>',
    },
    tower: {
      name: '禁呪の大賢者《アーク・グリモワール》',
      svg: '<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg"><circle cx="40" cy="44" r="24" fill="#312e81" stroke="#c084fc" stroke-width="2.5"/><path d="M18 34 L40 6 L62 34 Z" fill="#581c87" stroke="#fde047" stroke-width="2"/><ellipse cx="40" cy="34" rx="24" ry="5" fill="#7e22ce" stroke="#fde047" stroke-width="1.5"/><circle cx="33" cy="44" r="3.6" fill="#38bdf8"/><circle cx="47" cy="44" r="3.6" fill="#38bdf8"/><path d="M30 56 Q40 64 50 56" fill="none" stroke="#e9d5ff" stroke-width="2.4" stroke-linecap="round"/><polygon points="40,14 42,20 48,20 43,24 45,30 40,26 35,30 37,24 32,20 38,20" fill="#fde047"/></svg>',
    },
    field: {
      name: '漆黒の魔獣王《フェンリル・キング》',
      svg: '<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg"><path d="M16 20 L28 32 L40 24 L52 32 L64 20 L62 52 L40 68 L18 52 Z" fill="#1e293b" stroke="#f97316" stroke-width="2.4"/><path d="M22 36 L34 40 L26 46 Z M58 36 L46 40 L54 46 Z" fill="#fb923c"/><circle cx="31" cy="41" r="2.2" fill="#fef08a"/><circle cx="49" cy="41" r="2.2" fill="#fef08a"/><path d="M30 54 L35 60 L40 53 L45 60 L50 54" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M34 16 L40 10 L46 16" fill="none" stroke="#facc15" stroke-width="2.5" stroke-linecap="round"/></svg>',
    },
    castle: {
      name: 'エイゴ魔王《ロード・オブ・スペル》',
      svg: '<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg"><path d="M20 26 L26 12 L34 22 L40 8 L46 22 L54 12 L60 26 Z" fill="#facc15" stroke="#fff" stroke-width="1.6"/><path d="M18 30 Q40 22 62 30 L58 64 Q40 72 22 64 Z" fill="#4c1d95" stroke="#f43f5e" stroke-width="2.4"/><path d="M28 42 L37 45 L29 48 Z M52 42 L43 45 L51 48 Z" fill="#fb7185"/><path d="M31 56 Q40 50 49 56" fill="none" stroke="#fde047" stroke-width="2.4" stroke-linecap="round"/></svg>',
    },
    school: {
      name: '悪魔の英語教頭《デビル・ディレクター》',
      svg: '<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg"><path d="M24 24 C16 14 20 8 28 14 M56 24 C64 14 60 8 52 14" fill="none" stroke="#ef4444" stroke-width="4" stroke-linecap="round"/><circle cx="40" cy="42" r="22" fill="#3b0764" stroke="#f43f5e" stroke-width="2.4"/><rect x="24" y="35" width="13" height="9" rx="2.5" fill="#fef08a" stroke="#fff" stroke-width="1.6"/><rect x="43" y="35" width="13" height="9" rx="2.5" fill="#fef08a" stroke="#fff" stroke-width="1.6"/><line x1="37" y1="39" x2="43" y2="39" stroke="#fff" stroke-width="2"/><polygon points="40,58 35,70 40,74 45,70" fill="#ef4444"/><path d="M32 52 Q40 57 48 52" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
    },
  };

  const BOSS_MAX_HP = 3;

  function isBossQuestion(sess) {
    return Boolean(
      sess &&
        sess.recordHistory !== false &&
        sess.questions.length >= QUESTIONS_PER_SET &&
        sess.currentIndex >= QUESTIONS_PER_SET - 1
    );
  }

  function renderBossHpBar(sess, isBoss) {
    if (!els.quizBossHpWrap) return;
    if (!isBoss || !sess || !sess.bossMaxHp) {
      els.quizBossHpWrap.hidden = true;
      return;
    }
    const maxHp = Math.max(1, Number(sess.bossMaxHp) || BOSS_MAX_HP);
    const curHp = Math.max(0, Math.min(maxHp, Number(sess.bossHp) || 0));
    els.quizBossHpWrap.hidden = false;
    if (els.quizBossHpBars) {
      const segs = els.quizBossHpBars.querySelectorAll('.quiz-boss-hp-seg');
      segs.forEach((seg, idx) => {
        seg.classList.toggle('is-lost', idx >= curHp);
      });
    }
    if (els.quizBossHpText) {
      els.quizBossHpText.textContent = `BOSS HP ${curHp}/${maxHp}`;
    }
  }

  function appendNextBossQuestion(sess) {
    if (!sess || !isBossQuestion(sess) || sess.bossHp <= 0) return false;
    if (sess.currentIndex < sess.questions.length - 1) return false;

    const pool = getSelectedPool();
    let candidates =
      sess.studyMode === 'weak' ? getWeakQuestionsFromPool(pool) : pool;
    if (!candidates || candidates.length === 0) {
      candidates = pool;
    }
    if (!candidates || candidates.length === 0) return false;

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
          !Array.isArray(q.pattern.allowedInputModes) ||
          q.pattern.allowedInputModes.includes(fixedMode)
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
    if (fixedMode && allowedModes.includes(fixedMode)) {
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

  function getBossProfile(sess) {
    const type =
      sess && sess.dungeonState && sess.dungeonState.dungeon && sess.dungeonState.dungeon.type;
    return BOSS_PROFILES[type] || BOSS_PROFILES.cave;
  }

  function getOrPickQuestionMonster(sess, isBoss) {
    const Monsters = global.EIGO_QUEST_MONSTERS;
    if (!Monsters || typeof Monsters.pickMonster !== 'function') {
      const fb = getBossProfile(sess);
      return { id: 'fallback', name: fb.name, isBoss, image: null, svg: fb.svg };
    }
    const dungeon = sess && sess.dungeonState && sess.dungeonState.dungeon;
    const dungeonId = dungeon && dungeon.id ? dungeon.id : null;
    const dungeonType = dungeon && dungeon.type ? dungeon.type : null;
    if (!sess.questionMonsters || typeof sess.questionMonsters !== 'object') {
      sess.questionMonsters = {};
    }
    const key = isBoss ? 'boss' : String(sess.currentIndex);
    const saved = sess.questionMonsters[key];
    if (saved && saved.id && Boolean(saved.isBoss) === Boolean(isBoss)) {
      const restored = Monsters.getMonsterById(saved.id, saved.paletteId);
      if (restored && (!isBoss || !dungeonId || restored.dungeonId === dungeonId)) {
        return restored;
      }
    }
    const streak = normalizeDungeonStreak(sess.dungeonStreak || state.dungeonStreak);
    const picked = Monsters.pickMonster({
      isBoss,
      dungeonStreak: streak,
      dungeonId,
      dungeonType,
    });
    if (picked) {
      sess.questionMonsters[key] = {
        id: picked.id,
        paletteId: picked.paletteId || null,
        isBoss: Boolean(picked.isBoss),
      };
      return picked;
    }
    const fb = getBossProfile(sess);
    return { id: 'fallback', name: fb.name, isBoss, image: null, svg: fb.svg };
  }

  function renderEnemyStage(sess, isBoss) {
    if (!els.quizEnemyStage) return null;
    const hideEnemy = !sess || sess.studyMode === 'retry' || sess.recordHistory === false;
    els.quizEnemyStage.classList.remove('is-hit', 'is-defeated', 'is-attacking');
    if (hideEnemy) {
      els.quizEnemyStage.hidden = true;
      els.quizEnemyStage.classList.remove('is-boss', 'is-mob');
      if (els.quizEnemyBadge) els.quizEnemyBadge.hidden = true;
      renderBossHpBar(sess, false);
      if (els.quizEnemyName) els.quizEnemyName.textContent = '';
      if (els.quizEnemyArt) els.quizEnemyArt.textContent = '';
      return null;
    }
    const monster = getOrPickQuestionMonster(sess, isBoss);
    els.quizEnemyStage.hidden = false;
    els.quizEnemyStage.classList.toggle('is-boss', Boolean(isBoss));
    els.quizEnemyStage.classList.toggle('is-mob', !isBoss);
    if (els.quizEnemyBadge) {
      els.quizEnemyBadge.hidden = !isBoss;
    }
    renderBossHpBar(sess, isBoss);
    if (els.quizEnemyName) {
      els.quizEnemyName.textContent = monster.name || '';
    }
    if (els.quizEnemyArt) {
      els.quizEnemyArt.textContent = '';
      if (monster.image) {
        const img = document.createElement('img');
        img.src = monster.image;
        img.alt = monster.name || 'ボスモンスター';
        img.loading = 'eager';
        img.decoding = 'async';
        if (monster.svg) {
          img.onerror = () => {
            if (els.quizEnemyArt) {
              els.quizEnemyArt.innerHTML = monster.svg;
            }
          };
        }
        els.quizEnemyArt.appendChild(img);
      } else if (monster.svg) {
        els.quizEnemyArt.innerHTML = monster.svg;
      }
    }
    return monster;
  }

  let bossAppearTimer = null;
  function showBossAppearOverlay(bossName) {
    if (!els.bossAppearOverlay) return;
    if (bossAppearTimer) global.clearTimeout(bossAppearTimer);
    if (els.bossAppearName) els.bossAppearName.textContent = bossName;
    els.bossAppearOverlay.hidden = false;
    bossAppearTimer = global.setTimeout(() => {
      els.bossAppearOverlay.hidden = true;
    }, 1850);
  }

  // =========================================================================
  // Question Countdown Timer (Task #7: 20s / 60s / 60s / 180s)
  // =========================================================================

  let questionTimerInterval = null;
  let questionTimerState = {
    totalSec: 0,
    remainingMs: 0,
    lastTickAt: 0,
    lastWholeSec: -1,
    paused: false,
  };

  function getTimeLimitSeconds(q, inputMode) {
    const isWord = Boolean(q && q.patternId && q.patternId.includes('word'));
    if (inputMode === 'typing') {
      return isWord ? 60 : 180;
    }
    return isWord ? 30 : 60;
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

  function stopQuestionTimer() {
    if (questionTimerInterval) {
      global.clearInterval(questionTimerInterval);
      questionTimerInterval = null;
    }
    questionTimerState.paused = false;
  }

  function renderQuestionTimerUi() {
    if (!els.quizTimerWrap) return;
    const totalMs = Math.max(1000, questionTimerState.totalSec * 1000);
    const remSec = Math.max(0, questionTimerState.remainingMs / 1000);
    const pct = Math.max(0, Math.min(100, (questionTimerState.remainingMs / totalMs) * 100));
    if (els.quizTimerText) els.quizTimerText.textContent = formatTimerSeconds(remSec);
    if (els.quizTimerFill) els.quizTimerFill.style.width = `${pct}%`;
    els.quizTimerWrap.classList.toggle('is-danger', remSec <= 3);
    els.quizTimerWrap.classList.toggle('is-warning', remSec > 3 && remSec <= 10);
  }

  function startQuestionTimer(seconds) {
    stopQuestionTimer();
    if (!els.quizTimerWrap) return;
    questionTimerState = {
      totalSec: seconds,
      remainingMs: seconds * 1000,
      lastTickAt: Date.now(),
      lastWholeSec: seconds,
      paused: false,
    };
    els.quizTimerWrap.hidden = false;
    renderQuestionTimerUi();
    questionTimerInterval = global.setInterval(() => {
      if (questionTimerState.paused || !state.session || state.session.answered || state.view !== 'quiz') {
        questionTimerState.lastTickAt = Date.now();
        return;
      }
      const now = Date.now();
      const dt = Math.max(0, now - questionTimerState.lastTickAt);
      questionTimerState.lastTickAt = now;
      questionTimerState.remainingMs = Math.max(0, questionTimerState.remainingMs - dt);
      renderQuestionTimerUi();

      const whole = Math.ceil(questionTimerState.remainingMs / 1000);
      if (whole !== questionTimerState.lastWholeSec) {
        questionTimerState.lastWholeSec = whole;
        if (whole > 0 && whole <= 3) {
          playTimerTickSound();
        }
      }

      if (questionTimerState.remainingMs <= 0) {
        stopQuestionTimer();
        submitAnswer(false, '', -1, { isTimeout: true });
      }
    }, 100);
  }

  function pauseQuestionTimer() {
    questionTimerState.paused = true;
  }

  function resumeQuestionTimer() {
    if (state.view !== 'quiz' || !state.session || state.session.answered || state.pendingTownReturn) {
      return;
    }
    questionTimerState.lastTickAt = Date.now();
    questionTimerState.paused = false;
  }

  // =========================================================================
  // Autosave & Resume (Task #15)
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

  function saveCurrentAutosave() {
    const sess = state.session;
    if (!sess || !Array.isArray(sess.questions) || sess.questions.length === 0) return;
    Storage.saveAutosave({
      v: 1,
      savedAt: Date.now(),
      questionKeys: sess.questions.map((q) => q.key),
      currentIndex: sess.currentIndex,
      answered: Boolean(sess.answered),
      questionInputModes: sess.questionInputModes,
      isMixedInputMode: Boolean(sess.isMixedInputMode),
      studyMode: sess.studyMode,
      recordHistory: sess.recordHistory !== false,
      totalGainedExp: sanitizeNonNegativeInt(sess.totalGainedExp),
      dungeonState: sess.dungeonState || state.dungeonState || null,
      dungeonStreak: normalizeDungeonStreak(sess.dungeonStreak || state.dungeonStreak),
      buffs: state.buffs,
      bossHp: typeof sess.bossHp === 'number' ? sess.bossHp : 0,
      bossMaxHp: typeof sess.bossMaxHp === 'number' ? sess.bossMaxHp : 0,
      bossAccumulatedExp: sanitizeNonNegativeInt(sess.bossAccumulatedExp),
      bossIntroShown: Boolean(sess.bossIntroShown),
      bossEngaged: Boolean(sess.bossEngaged),
      questionMonsters: sess.questionMonsters || {},
      results: sess.results.map((r) => ({
        key: r.question.key,
        isCorrect: Boolean(r.isCorrect),
        userAnswer: r.userAnswer || '',
        gainedExp: r.gainedExp || 0,
        damageTaken: r.damageTaken || 0,
      })),
    });
  }

  function renderAutosaveBanner() {
    if (!els.autosaveBanner) return;
    const savedRun = Storage.loadAutosave();
    if (!savedRun || !Array.isArray(savedRun.questionKeys) || savedRun.questionKeys.length === 0) {
      els.autosaveBanner.hidden = true;
      return;
    }
    const nextIdx = savedRun.answered ? savedRun.currentIndex + 1 : savedRun.currentIndex;
    if (nextIdx >= savedRun.questionKeys.length) {
      Storage.clearAutosave();
      if (BattleStats) {
        BattleStats.finalizeCurrentRun('return');
        publishOwnRankingSafe();
      }
      els.autosaveBanner.hidden = true;
      return;
    }
    const dState = savedRun.dungeonState;
    const dungeonText =
      dState && dState.dungeon
        ? `🗺️ ${dState.dungeon.name}（${dState.floorLabel}）`
        : 'ダンジョン探索中';
    const savedStreak = normalizeDungeonStreak(savedRun.dungeonStreak);
    const streakText = savedStreak >= 2 ? `（🔥 ${savedStreak}連戦目）` : '';
    if (els.autosaveBannerDetail) {
      els.autosaveBannerDetail.textContent = `${dungeonText}${streakText} — ${nextIdx + 1} / ${savedRun.questionKeys.length}問目`;
    }
    els.autosaveBanner.hidden = false;
  }

  function resumeFromAutosave() {
    const savedRun = Storage.loadAutosave();
    if (!savedRun || !Array.isArray(savedRun.questionKeys) || savedRun.questionKeys.length === 0) {
      renderAutosaveBanner();
      return;
    }
    const allQuestions = Grading.buildQuestionPool(
      CHAPTERS,
      CHAPTERS.map((c) => c.id),
      Grading.PATTERN_ORDER
    );
    const qMap = new Map(allQuestions.map((q) => [q.key, q]));
    const restoredQuestions = savedRun.questionKeys.map((k) => qMap.get(k)).filter(Boolean);
    if (restoredQuestions.length !== savedRun.questionKeys.length) {
      Storage.clearAutosave();
      if (BattleStats) {
        BattleStats.finalizeCurrentRun('return');
        publishOwnRankingSafe();
      }
      renderAutosaveBanner();
      return;
    }

    const restoredResults = Array.isArray(savedRun.results)
      ? savedRun.results
          .map((r) => {
            const q = qMap.get(r.key);
            return q
              ? {
                  question: q,
                  isCorrect: Boolean(r.isCorrect),
                  userAnswer: r.userAnswer || '',
                  gainedExp: r.gainedExp || 0,
                  damageTaken: r.damageTaken || 0,
                }
              : null;
          })
          .filter(Boolean)
      : [];

    if (savedRun.buffs && savedRun.buffs.overdrive && savedRun.buffs.darkAegis) {
      state.buffs = {
        overdrive: {
          active: Boolean(savedRun.buffs.overdrive.active),
          guaranteedLeft: Number(savedRun.buffs.overdrive.guaranteedLeft) || 0,
        },
        darkAegis: {
          active: Boolean(savedRun.buffs.darkAegis.active),
          guaranteedLeft: Number(savedRun.buffs.darkAegis.guaranteedLeft) || 0,
        },
      };
    }

    const resumeIndex = savedRun.answered ? savedRun.currentIndex + 1 : savedRun.currentIndex;
    const restoredStreak = normalizeDungeonStreak(savedRun.dungeonStreak);
    const hasBoss = savedRun.recordHistory !== false && restoredQuestions.length >= QUESTIONS_PER_SET;
    const restoredBossMaxHp = hasBoss
      ? Math.max(1, Number(savedRun.bossMaxHp) || BOSS_MAX_HP)
      : 0;
    const restoredBossHp = hasBoss
      ? typeof savedRun.bossHp === 'number'
        ? Math.max(0, Math.min(restoredBossMaxHp, Math.floor(savedRun.bossHp)))
        : restoredBossMaxHp
      : 0;
    state.dungeonState = savedRun.dungeonState || null;
    state.dungeonStreak = restoredStreak;
    state.pendingTownReturn = false;
    state.pendingReviveInfo = null;
    state.recordsReturnView = 'setup';
    updateRecordsBackButton();
    state.session = {
      questions: restoredQuestions,
      currentIndex: Math.min(resumeIndex, restoredQuestions.length - 1),
      answered: false,
      currentChoices: [],
      results: restoredResults,
      questionInputModes:
        Array.isArray(savedRun.questionInputModes) &&
        savedRun.questionInputModes.length === restoredQuestions.length
          ? savedRun.questionInputModes
          : restoredQuestions.map(() => 'choice'),
      isMixedInputMode: Boolean(savedRun.isMixedInputMode),
      inputMode: 'choice',
      studyMode: savedRun.studyMode || 'normal',
      recordHistory: savedRun.recordHistory !== false,
      totalGainedExp: sanitizeNonNegativeInt(savedRun.totalGainedExp),
      dungeonState: state.dungeonState,
      dungeonStreak: restoredStreak,
      bossHp: restoredBossHp,
      bossMaxHp: restoredBossMaxHp,
      bossAccumulatedExp: hasBoss ? sanitizeNonNegativeInt(savedRun.bossAccumulatedExp) : 0,
      bossIntroShown: Boolean(savedRun.bossIntroShown),
      bossEngaged: Boolean(savedRun.bossEngaged),
      clearRecorded: false,
      questionMonsters:
        savedRun.questionMonsters && typeof savedRun.questionMonsters === 'object'
          ? savedRun.questionMonsters
          : {},
    };

    if (resumeIndex >= restoredQuestions.length) {
      renderResultView({ playBgm: true });
    } else {
      switchView('quiz');
      renderCurrentQuestion();
    }
  }

  // =========================================================================
  // Revive Overlay (Task #6 / #22) & Help Modal (Task #3)
  // =========================================================================

  function showReviveOverlay(penaltyRes, lostStreak) {
    if (!els.reviveOverlay) return;
    if (els.revivePenaltyText) {
      const lost = penaltyRes ? penaltyRes.lost : 0;
      const lvText =
        penaltyRes && penaltyRes.leveledDown
          ? `（Lv.${penaltyRes.before.level} → Lv.${penaltyRes.after.level}）`
          : '';
      const streakText =
        lostStreak && lostStreak >= 2 ? ` ／ 連戦リセット（${lostStreak}連戦 → 1）` : '';
      els.revivePenaltyText.textContent = `復活の代償：累計 EXP -${lost}${lvText}${streakText}`;
    }
    els.reviveOverlay.hidden = false;
    playReviveSound();
  }

  function closeReviveOverlay() {
    if (els.reviveOverlay) els.reviveOverlay.hidden = true;
    if (state.pendingTownReturn) {
      state.pendingTownReturn = false;
      state.pendingReviveInfo = null;
      state.recordsReturnView = 'setup';
      state.session = null;
      updateRecordsBackButton();
      switchView('setup');
      showEffectToast('🏠 力尽きたため街へ帰還し、HPが全回復した！');
    }
  }

  function openHelpModal() {
    if (els.helpModal) els.helpModal.hidden = false;
  }

  function closeHelpModal() {
    if (els.helpModal) els.helpModal.hidden = true;
  }

  function updateRecordsBackButton() {
    if (!els.recordsBackSetupBtn) return;
    const backToQuiz = state.recordsReturnView === 'quiz' && Boolean(state.session);
    els.recordsBackSetupBtn.textContent = backToQuiz ? '← クイズに戻る' : '← 街に戻る';
    els.recordsBackSetupBtn.setAttribute('aria-label', backToQuiz ? 'クイズに戻る' : '街に戻る');
    els.recordsBackSetupBtn.title = backToQuiz ? 'クイズに戻る' : '街に戻る';
  }

  function updateQuizRecordsButton() {
    if (!els.quizRecordsBtn) return;
    const blocked = Boolean(state.pendingTownReturn);
    els.quizRecordsBtn.disabled = blocked;
    els.quizRecordsBtn.setAttribute('aria-disabled', String(blocked));
    const label = blocked ? '力尽きた後は戦績を開けません' : '戦績を見る';
    els.quizRecordsBtn.title = label;
    els.quizRecordsBtn.setAttribute('aria-label', label);
  }

  function openRecordsFromQuiz() {
    if (!state.session || state.pendingTownReturn || state.view !== 'quiz') return;
    closeItemDropdown({ skipResume: true });
    clearQuestionItemTimers();
    if (els.quizChoicesArea) {
      els.quizChoicesArea.querySelectorAll('.choice-btn.is-flash-eliminated').forEach((btn) => {
        btn.classList.remove('is-flash-eliminated');
      });
    }
    state.recordsReturnView = 'quiz';
    pauseQuestionTimer();
    switchView('records');
  }

  function openRecordsFromSetup() {
    state.recordsReturnView = 'setup';
    switchView('records');
  }

  function returnFromRecords() {
    if (state.recordsReturnView === 'quiz' && state.session) {
      switchView('quiz');
      const dropdownClosed = !els.quizItemDropdown || els.quizItemDropdown.hidden;
      if (!state.session.answered && !state.pendingTownReturn && dropdownClosed) {
        resumeQuestionTimer();
      }
      return;
    }
    state.recordsReturnView = 'setup';
    updateRecordsBackButton();
    switchView('setup');
  }

  function syncLowHpEffect() {
    let level = 'none';
    if (state.view === 'quiz' && state.session) {
      if (state.pendingTownReturn) {
        level = 'ko';
      } else {
        const hp = Storage.getHp();
        if (hp === 1) {
          level = 'critical';
        } else if (hp === 2 || hp === 3) {
          level = 'warn';
        }
      }
    }
    if (els.lowHpVignette) {
      els.lowHpVignette.hidden = level === 'none';
      els.lowHpVignette.classList.toggle('is-warn', level === 'warn');
      els.lowHpVignette.classList.toggle('is-critical', level === 'critical' || level === 'ko');
      els.lowHpVignette.classList.toggle('is-ko', level === 'ko');
    }
    if (els.quizLowHpBadge) {
      els.quizLowHpBadge.hidden = level === 'none';
      els.quizLowHpBadge.textContent = level === 'ko' ? '⚠️ 力尽き…' : '⚠️ ピンチ！';
      els.quizLowHpBadge.classList.toggle('is-critical', level === 'critical' || level === 'ko');
    }
  }

  function switchView(viewName) {
    if (viewName !== 'quiz') {
      if (viewName === 'records' && state.recordsReturnView === 'quiz' && state.session) {
        pauseQuestionTimer();
      } else {
        stopQuestionTimer();
      }
    }
    if (viewName !== 'result') {
      stopClearBgm();
    }
    if (viewName === 'setup' || viewName === 'result') {
      state.recordsReturnView = 'setup';
      updateRecordsBackButton();
    }
    state.view = viewName;
    els.viewSetup.hidden = viewName !== 'setup';
    els.viewQuiz.hidden = viewName !== 'quiz';
    els.viewResult.hidden = viewName !== 'result';
    els.viewRecords.hidden = viewName !== 'records';

    if (els.navTabSetup) {
      els.navTabSetup.classList.toggle('is-active', viewName === 'setup' || viewName === 'quiz' || viewName === 'result');
    }
    if (els.navTabRecords) {
      els.navTabRecords.classList.toggle('is-active', viewName === 'records');
    }

    if (viewName === 'setup') {
      renderSetupView();
    } else if (viewName === 'records') {
      const dungeonLocked = state.recordsReturnView === 'quiz' && Boolean(state.session);
      updateRecordsBackButton();
      if (BattleRecordUI && typeof BattleRecordUI.openDefaultTab === 'function') {
        BattleRecordUI.openDefaultTab({ dungeonLocked });
      } else {
        renderRecordsView();
      }
    }
    syncLowHpEffect();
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
    return getRawSelectedPool().filter((q) =>
      state.includedFlagLevels.has(Storage.getFlagLevel(q.key))
    );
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

  function renderHpInto(heartsEl, textEl, options) {
    const maxHp = Storage.MAX_HP;
    const hp =
      options && typeof options.overrideHp === 'number'
        ? Math.min(maxHp, Math.max(0, Math.floor(options.overrideHp)))
        : Storage.getHp();
    if (heartsEl) {
      heartsEl.innerHTML = renderHeartsHtml(hp, maxHp);
      heartsEl.classList.toggle('is-low', hp === 1);
    }
    if (textEl) {
      textEl.textContent = `${hp} / ${maxHp}`;
    }
  }

  function renderSetupItemStrip() {
    if (!els.setupItemStrip) return;
    const items = Storage.getItems();
    const total = Object.values(items).reduce((s, n) => s + n, 0);
    if (total === 0) {
      els.setupItemStrip.innerHTML =
        '<span class="setup-item-chip is-empty">🎒 所持アイテムなし（正解すると20%でドロップ！）</span>';
      return;
    }
    els.setupItemStrip.innerHTML = Storage.ITEM_DEFS.filter((def) => (items[def.id] || 0) > 0)
      .map((def) => {
        const count = items[def.id] || 0;
        const rarityCls =
          def.rarity === 'rare' ? 'is-rare' : def.rarity === 'uncommon' ? 'is-uncommon' : '';
        return `<span class="setup-item-chip ${rarityCls}" title="${escapeHtml(def.fullName)}：${escapeHtml(def.shortDesc)}">${def.icon} ${escapeHtml(def.kanaName)} ×${count}</span>`;
      })
      .join('');
  }

  function renderLevelCard() {
    const info = Storage.getLevelInfo();
    if (els.setupPlayerName) {
      els.setupPlayerName.textContent = Storage.getDisplayPlayerName();
    }
    if (els.playerNameSetupForm) {
      els.playerNameSetupForm.hidden = Storage.hasPlayerName();
      updatePlayerNameFormState();
    }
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
    renderSetupItemStrip();
  }

  function renderQuizStatusBar() {
    const info = Storage.getLevelInfo();
    if (els.quizPlayerName) {
      els.quizPlayerName.textContent = Storage.getDisplayPlayerName();
    }
    if (els.quizLevelBadge) {
      els.quizLevelBadge.textContent = info.isMax ? `Lv.${info.level} MAX` : `Lv.${info.level}`;
    }
    if (els.quizLevelTitle) {
      els.quizLevelTitle.textContent = info.title;
    }
    if (els.quizActiveBuffs) {
      const pills = [];
      const curStreak = normalizeDungeonStreak(
        (state.session && state.session.dungeonStreak) || state.dungeonStreak
      );
      if (curStreak >= 2) {
        pills.push(
          `<span class="buff-pill is-streak">🔥 ${curStreak}連戦目 (+${curStreak - 1} EXP)</span>`
        );
      }
      if (state.buffs.overdrive.active) {
        pills.push('<span class="buff-pill is-overdrive">🔥 EXP×2</span>');
      }
      if (state.buffs.darkAegis.active) {
        pills.push('<span class="buff-pill is-aegis">🛡️ 結界中</span>');
      }
      els.quizActiveBuffs.innerHTML = pills.join('');
    }
    renderHpInto(els.quizHpHearts, els.quizHpText, {
      overrideHp: state.pendingTownReturn ? 0 : undefined,
    });
    updateQuizRecordsButton();
    syncLowHpEffect();
  }

  function renderSetupView() {
    renderAutosaveBanner();
    renderLevelCard();

    // Sample notice
    if (els.sampleDataNotice) {
      const hasSample = CHAPTERS.some((c) => c.isSample);
      els.sampleDataNotice.hidden = !hasSample;
    }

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

    // Flag filter cards & counts (Task #39: 4 states 0..3)
    const rawPool = getRawSelectedPool();
    const flagCounts = [0, 0, 0, 0];
    for (const q of rawPool) {
      flagCounts[Storage.getFlagLevel(q.key)] += 1;
    }

    Storage.FLAG_LEVELS.forEach((lv) => {
      const btn = document.getElementById(`setup-flag-level-${lv}-btn`);
      const countEl = document.getElementById(`setup-flag-level-${lv}-count`);
      const isSelected = state.includedFlagLevels.has(lv);
      if (btn) {
        btn.classList.toggle('is-selected', isSelected);
        btn.setAttribute('aria-pressed', String(isSelected));
      }
      if (countEl) {
        countEl.textContent = `該当：${flagCounts[lv]}問`;
      }
    });

    // Summary & Weak count
    const pool = getSelectedPool();
    const weakPool = getWeakQuestionsFromPool(pool);

    els.setupWeakCount.textContent = `${weakPool.length}問`;
    els.setupWeakCount.classList.toggle('is-zero', weakPool.length === 0);

    const activePool = state.studyMode === 'weak' ? weakPool : pool;
    const limitNum = Math.min(QUESTIONS_PER_SET, activePool.length);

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
    } else if (state.includedFlagLevels.size === 0) {
      els.setupMatchSummary.textContent = '出題候補：0問';
      els.setupMatchHint.textContent =
        '「フラグなし」「フラグ1」「フラグ2」「フラグ3」から1つ以上選択してください';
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
        state.includedFlagLevels.size === Storage.FLAG_LEVELS.length
          ? 'フラグすべて'
          : `${Storage.FLAG_LEVELS.filter((lv) => state.includedFlagLevels.has(lv))
              .map((lv) => Storage.FLAG_LABELS[lv])
              .join('・')}のみ`;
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
      const count = Math.min(QUESTIONS_PER_SET, source.length);
      questions = source.slice(0, count);
    }

    if (questions.length === 0) return;

    let dungeonState = null;
    if (options && options.dungeonState) {
      dungeonState = options.dungeonState;
    } else if (overrideStudyMode === 'retry' && state.dungeonState) {
      dungeonState = state.dungeonState;
    } else if (DUNGEONS_API) {
      const currentForAdvance = options && options.advanceDungeon ? state.dungeonState : null;
      dungeonState = DUNGEONS_API.pickNextDungeonState(currentForAdvance);
    }
    state.dungeonState = dungeonState;

    if (options && options.advanceDungeon) {
      state.dungeonStreak = normalizeDungeonStreak(state.dungeonStreak + 1);
    } else if (overrideStudyMode === 'retry') {
      state.dungeonStreak = normalizeDungeonStreak(state.dungeonStreak);
    } else {
      state.dungeonStreak = 1;
    }
    state.pendingTownReturn = false;
    state.pendingReviveInfo = null;
    state.recordsReturnView = 'setup';
    updateRecordsBackButton();

    const questionInputModes = questions.map((q) => {
      const eligible = getEligibleInputModesForPattern(q.pattern);
      const modesForQ = eligible.length > 0 ? eligible : q.pattern.allowedInputModes || ['choice'];
      return modesForQ[Math.floor(Math.random() * modesForQ.length)];
    });

    const hasBoss = recordHistory !== false && questions.length >= QUESTIONS_PER_SET;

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
      dungeonState,
      dungeonStreak: state.dungeonStreak,
      bossHp: hasBoss ? BOSS_MAX_HP : 0,
      bossMaxHp: hasBoss ? BOSS_MAX_HP : 0,
      bossAccumulatedExp: 0,
      bossIntroShown: false,
      bossEngaged: false,
      clearRecorded: false,
      questionMonsters: {},
    };

    if (BattleStats && recordHistory !== false && !(options && options.advanceDungeon)) {
      BattleStats.startNewRun(dungeonState);
    }

    switchView('quiz');
    renderCurrentQuestion();
  }

  const FLAG_COLOR_META = Object.freeze({
    1: { label: 'フラグ1', colorName: '青' },
    2: { label: 'フラグ2', colorName: '黄' },
    3: { label: 'フラグ3', colorName: '赤' },
  });

  function getFlagAriaLabel(level, isActive) {
    const meta = FLAG_COLOR_META[level];
    if (!meta) return 'フラグ設定';
    return isActive
      ? `${meta.label}（${meta.colorName}・選択中、もう一度押すと解除）`
      : `${meta.label}（${meta.colorName}）`;
  }

  function updateQuizFlagButtons(key) {
    const activeLevel = Storage.getFlagLevel(key);
    const buttons = [
      { lv: 1, el: els.quizFlagBtn1 },
      { lv: 2, el: els.quizFlagBtn2 },
      { lv: 3, el: els.quizFlagBtn3 },
    ];
    buttons.forEach(({ lv, el }) => {
      if (!el) return;
      const isActive = activeLevel === lv;
      const label = getFlagAriaLabel(lv, isActive);
      el.classList.toggle('is-active', isActive);
      el.setAttribute('aria-pressed', String(isActive));
      el.setAttribute('aria-label', label);
      el.title = label;
    });
  }

  function renderFlagGroupHtml(key) {
    const activeLevel = Storage.getFlagLevel(key);
    const safeKey = escapeHtml(key);
    const btns = [1, 2, 3]
      .map((lv) => {
        const isActive = activeLevel === lv;
        const label = escapeHtml(getFlagAriaLabel(lv, isActive));
        return `
          <button
            type="button"
            class="flag-level-btn flag-level-btn-sm is-level-${lv}${isActive ? ' is-active' : ''}"
            data-flag-key="${safeKey}"
            data-flag-level="${lv}"
            aria-pressed="${isActive}"
            aria-label="${label}"
            title="${label}"
          >
            <span class="flag-icon" aria-hidden="true">⚑</span>
            <span>${lv}</span>
          </button>
        `;
      })
      .join('');
    return `<div class="flag-group flag-group-sm" role="group" aria-label="フラグ設定">${btns}</div>`;
  }

  let deleteHalfTimer = null;
  let hintFlashTimer = null;
  let hintFlashInterval = null;
  let dropToastTimer = null;
  let effectToastTimer = null;
  let rareFlashTimer = null;

  function clearQuestionItemTimers() {
    if (deleteHalfTimer) {
      global.clearTimeout(deleteHalfTimer);
      deleteHalfTimer = null;
    }
    if (hintFlashTimer) {
      global.clearTimeout(hintFlashTimer);
      hintFlashTimer = null;
    }
    if (hintFlashInterval) {
      global.clearInterval(hintFlashInterval);
      hintFlashInterval = null;
    }
    if (els.hintFlashPopup) {
      els.hintFlashPopup.hidden = true;
    }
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
    els.quizTypingForm.hidden = true;
    els.quizTypingInput.value = '';
    els.quizChoicesArea.hidden = false;

    const choices = Grading.generateChoices(
      q,
      CHAPTERS,
      Array.from(state.selectedChapterIds)
    );
    sess.currentChoices = choices;
    const diffSegmentsList =
      q && q.kind === 'sentence' && typeof Grading.computeChoiceDiffSegments === 'function'
        ? Grading.computeChoiceDiffSegments(choices, q.pattern && q.pattern.answerLang)
        : null;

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
            <span>${renderChoiceLabelHtml(choiceText, diffSegmentsList ? diffSegmentsList[idx] : null)}</span>
          </button>
        `
      )
      .join('');
  }

  function canUseItemNow(def, sess) {
    if (!sess || state.pendingTownReturn) return false;
    const count = Storage.getItemCount(def.id);
    if (count <= 0) return false;

    if (def.category === 'heal') {
      return Storage.getHp() < Storage.MAX_HP;
    }
    // 回答書き換え・特殊効果は解答前のみ使用可能
    if (sess.answered) return false;

    if (def.category === 'rewrite') {
      if (sess.rewriteUsed) return false;
      if (def.id === 'delete_half') return sess.inputMode === 'choice';
      if (def.id === 'spell_rewrite') return sess.inputMode === 'typing';
      return true;
    }
    if (def.id === 'overdrive') return !state.buffs.overdrive.active;
    if (def.id === 'dark_aegis') return !state.buffs.darkAegis.active;
    return true;
  }

  function closeItemDropdown(options) {
    const skipResume = Boolean(options && options.skipResume);
    if (els.quizItemDropdown) els.quizItemDropdown.hidden = true;
    if (els.quizItemToggleBtn) els.quizItemToggleBtn.setAttribute('aria-expanded', 'false');
    if (!skipResume && state.view === 'quiz' && !state.pendingTownReturn) {
      resumeQuestionTimer();
    }
  }

  function toggleItemDropdown() {
    if (!els.quizItemDropdown || !els.quizItemToggleBtn || state.pendingTownReturn) return;
    const willOpen = els.quizItemDropdown.hidden;
    els.quizItemDropdown.hidden = !willOpen;
    els.quizItemToggleBtn.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) {
      pauseQuestionTimer();
    } else {
      resumeQuestionTimer();
    }
  }

  function renderQuizItemDeck() {
    const sess = state.session;
    if (!sess) return;

    const ownedDefs = Storage.ITEM_DEFS.filter((def) => Storage.getItemCount(def.id) > 0);
    const totalCount = ownedDefs.reduce((sum, def) => sum + Storage.getItemCount(def.id), 0);

    if (els.quizItemTotalBadge) {
      els.quizItemTotalBadge.textContent = String(totalCount);
    }
    if (els.quizItemToggleBtn) {
      const blocked = Boolean(state.pendingTownReturn);
      els.quizItemToggleBtn.disabled = blocked;
      els.quizItemToggleBtn.setAttribute('aria-disabled', String(blocked));
    }

    if (!els.quizItemGroups) return;
    if (ownedDefs.length === 0) {
      els.quizItemGroups.innerHTML = '<div class="quiz-item-empty">所持アイテムはありません</div>';
      return;
    }

    els.quizItemGroups.innerHTML = ownedDefs
      .map((def) => {
        const count = Storage.getItemCount(def.id);
        const usable = canUseItemNow(def, sess);
        return `
          <button
            type="button"
            class="item-use-btn is-rarity-${def.rarity}"
            data-item-id="${def.id}"
            role="menuitem"
            ${usable ? '' : 'disabled'}
          >
            <span class="item-use-main">
              <span class="item-use-icon" aria-hidden="true">${def.icon}</span>
              <span class="item-use-text">
                <span class="item-use-name">${escapeHtml(def.kanaName)}</span>
              </span>
            </span>
            <span class="item-stock-badge">×${count}</span>
          </button>
        `;
      })
      .join('');
  }

  function renderCurrentQuestion() {
    const sess = state.session;
    if (!sess) return;

    closeItemDropdown();
    clearQuestionItemTimers();
    renderQuizStatusBar();

    const q = sess.questions[sess.currentIndex];
    const total = sess.questions.length;
    const stats = Storage.getStats(q.key);

    sess.answered = false;
    sess.rewriteUsed = false;
    sess.currentChoices = [];
    sess.inputMode = sess.questionInputModes[sess.currentIndex];

    // Header & Progress
    if (els.quizDungeonPill) {
      const dState = sess.dungeonState || state.dungeonState;
      if (dState && dState.dungeon) {
        const retrySuffix = sess.recordHistory === false ? '・復習' : '';
        els.quizDungeonPill.textContent = `🗺️ ${dState.dungeon.name}（${dState.floorLabel}${retrySuffix}）`;
        els.quizDungeonPill.hidden = false;
      } else {
        els.quizDungeonPill.hidden = true;
      }
    }
    const isBoss = isBossQuestion(sess);
    els.quizCounter.textContent = isBoss
      ? `BOSS戦（残り体力 ${sess.bossHp}/${sess.bossMaxHp}）`
      : `${sess.currentIndex + 1} / ${total}`;
    if (els.quizModePill) {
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
    }
    els.quizProgressFill.style.width = isBoss ? '100%' : `${(sess.currentIndex / total) * 100}%`;

    // Tags, Flag & History
    els.quizChapterTag.textContent = q.chapterCode;
    if (els.quizPatternTag) els.quizPatternTag.textContent = q.pattern.label;
    if (q.pos) {
      els.quizPosTag.textContent = q.pos;
      els.quizPosTag.hidden = false;
    } else {
      els.quizPosTag.hidden = true;
    }
    updateQuizFlagButtons(q.key);
    els.quizHistoryStrip.innerHTML = renderHistoryStripHtml(stats.history);

    // Instruction & Prompt
    if (els.quizInstruction) {
      const instructionMap = {
        en_to_ja_sentence: '次の英文を日本語に訳しましょう',
        ja_to_en_sentence: '次の日本語を英語で表しましょう',
        en_to_ja_word: '次の英単語の意味を答えましょう',
        ja_to_en_word: '次の日本語にあたる英単語を答えましょう',
      };
      els.quizInstruction.textContent = instructionMap[q.patternId] || '';
    }
    els.quizPrompt.textContent = q.prompt;
    els.quizSpeakPromptBtn.hidden = q.pattern.promptLang !== 'en';

    // Reset feedback & next button state
    els.quizFeedbackPanel.hidden = true;
    els.quizFeedbackPanel.classList.remove('is-correct', 'is-wrong');
    if (els.quizNextBtn) {
      els.quizNextBtn.classList.remove('is-revive-next');
    }

    // Input area
    if (sess.inputMode === 'choice') {
      renderChoiceButtons(q, sess);
    } else {
      els.quizChoicesArea.innerHTML = '';
      els.quizChoicesArea.hidden = true;
      els.quizTypingForm.hidden = false;
      els.quizTypingInput.value = '';
      els.quizTypingInput.disabled = false;
      els.quizTypingSubmit.disabled = false;
      if (els.quizSkipBtn) els.quizSkipBtn.disabled = false;
      els.quizTypingInput.placeholder =
        q.pattern.answerLang === 'en'
          ? '英語で入力してください（Enterで解答）'
          : '日本語で入力してください（Enterで解答）';
      els.quizTypingInput.focus();
    }

    renderQuizItemDeck();

    // Enemy Monster Stage (Task #5: Mobs on Q1-9, Boss on Q10+)
    if (els.quizCard) {
      els.quizCard.classList.toggle('is-boss-battle', isBoss);
    }
    const activeMonster = renderEnemyStage(sess, isBoss);
    if (isBoss && !sess.bossIntroShown) {
      sess.bossIntroShown = true;
      playBossAppearSound();
      showBossAppearOverlay(activeMonster ? activeMonster.name : getBossProfile(sess).name);
    }

    // Start countdown timer for all question types (Task #7)
    startQuestionTimer(getTimeLimitSeconds(q, sess.inputMode));

    // Autosave current progress (Task #15)
    saveCurrentAutosave();

    // 和訳問題（英語が出題される問題）は問題が開いた時に自動で英語を読み上げる
    if (state.soundEnabled && q.pattern.promptLang === 'en' && q.en) {
      Grading.speakEnglish(q.en);
    }
  }

  // =========================================================================
  // Game Feedback: Sound Effects (Web Audio API) & Animations
  // =========================================================================

  let audioCtx = null;

  function getAudioContext() {
    if (audioCtx) {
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

  function withAudioCtx(fn) {
    if (!state.soundEnabled) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          fn(ctx);
        })
        .catch(() => {});
    } else {
      fn(ctx);
    }
  }

  function playCorrectSound() {
    withAudioCtx((ctx) => {
      const now = ctx.currentTime;
      // クイズの「ピンポーン♪」（B5 → E6 の2音チャイム）
      const notes = [
        { freq: 987.77, start: 0, dur: 0.13, peak: 0.24 },
        { freq: 1318.51, start: 0.11, dur: 0.44, peak: 0.28 },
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
    });
  }

  function playDamageSound(isCritical) {
    withAudioCtx((ctx) => {
      const now = ctx.currentTime;
      const dur = isCritical ? 0.36 : 0.26;

      // 1. 打撃ノイズ（バシッ！と聞こえる中高域アタック）
      const noiseDur = isCritical ? 0.24 : 0.17;
      const sampleCount = Math.floor(ctx.sampleRate * noiseDur);
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i += 1) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.32));
      }

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = buffer;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(isCritical ? 1100 : 1400, now);
      noiseFilter.Q.setValueAtTime(0.8, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(isCritical ? 0.48 : 0.38, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + noiseDur);

      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noiseSrc.start(now);

      // 2. RPG被弾の重み（「ガツン！」と下がる鋸歯状波＋ローパス）
      const crunchOsc = ctx.createOscillator();
      const crunchFilter = ctx.createBiquadFilter();
      const crunchGain = ctx.createGain();
      crunchOsc.type = 'sawtooth';
      crunchOsc.frequency.setValueAtTime(isCritical ? 220 : 260, now);
      crunchOsc.frequency.exponentialRampToValueAtTime(isCritical ? 55 : 72, now + dur);

      crunchFilter.type = 'lowpass';
      crunchFilter.frequency.setValueAtTime(1500, now);
      crunchFilter.frequency.exponentialRampToValueAtTime(260, now + dur);

      crunchGain.gain.setValueAtTime(0.0001, now);
      crunchGain.gain.linearRampToValueAtTime(isCritical ? 0.38 : 0.3, now + 0.012);
      crunchGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      crunchOsc.connect(crunchFilter);
      crunchFilter.connect(crunchGain);
      crunchGain.connect(ctx.destination);
      crunchOsc.start(now);
      crunchOsc.stop(now + dur + 0.02);

      // 3. 低音の衝撃（ドスッ）
      const thudOsc = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thudOsc.type = 'triangle';
      thudOsc.frequency.setValueAtTime(140, now);
      thudOsc.frequency.exponentialRampToValueAtTime(42, now + 0.22);

      thudGain.gain.setValueAtTime(0.0001, now);
      thudGain.gain.linearRampToValueAtTime(isCritical ? 0.42 : 0.32, now + 0.01);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

      thudOsc.connect(thudGain);
      thudGain.connect(ctx.destination);
      thudOsc.start(now);
      thudOsc.stop(now + 0.26);
    });
  }

  function playShieldBlockSound() {
    withAudioCtx((ctx) => {
      const now = ctx.currentTime;
      // 結界で攻撃を弾く金属的な「キィン！」
      [
        { freq: 880, start: 0, dur: 0.16, peak: 0.22 },
        { freq: 1480, start: 0.04, dur: 0.28, peak: 0.2 },
      ].forEach((n) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.freq, now + n.start);
        gain.gain.setValueAtTime(0.0001, now + n.start);
        gain.gain.linearRampToValueAtTime(n.peak, now + n.start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.02);
      });
    });
  }

  function playHealSound() {
    withAudioCtx((ctx) => {
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t = now + idx * 0.065;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.18, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.24);
      });
    });
  }

  function playItemUseSound() {
    withAudioCtx((ctx) => {
      const now = ctx.currentTime;
      [660, 990].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const t = now + idx * 0.055;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.18, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.18);
      });
    });
  }

  function playWarpSound() {
    withAudioCtx((ctx) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.12);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.28);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.32);
    });
  }

  function playDropSound(rarity) {
    withAudioCtx((ctx) => {
      const now = ctx.currentTime;
      const seq =
        rarity === 'rare'
          ? [
              { freq: 587.33, start: 0, dur: 0.11, peak: 0.2 },
              { freq: 783.99, start: 0.09, dur: 0.11, peak: 0.22 },
              { freq: 987.77, start: 0.18, dur: 0.12, peak: 0.24 },
              { freq: 1174.66, start: 0.27, dur: 0.14, peak: 0.25 },
              { freq: 1567.98, start: 0.38, dur: 0.55, peak: 0.28 },
            ]
          : rarity === 'uncommon'
          ? [
              { freq: 659.25, start: 0, dur: 0.12, peak: 0.18 },
              { freq: 880, start: 0.09, dur: 0.14, peak: 0.2 },
              { freq: 1318.51, start: 0.18, dur: 0.34, peak: 0.22 },
            ]
          : [
              { freq: 783.99, start: 0, dur: 0.11, peak: 0.16 },
              { freq: 1046.5, start: 0.09, dur: 0.24, peak: 0.18 },
            ];
      seq.forEach((n) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = rarity === 'rare' ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(n.freq, now + n.start);
        gain.gain.setValueAtTime(0.0001, now + n.start);
        gain.gain.linearRampToValueAtTime(n.peak, now + n.start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.02);
      });
    });
  }

  function playLevelUpSound() {
    withAudioCtx((ctx) => {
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
    });
  }

  function playTimerTickSound() {
    withAudioCtx((ctx) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(980, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    });
  }

  function playBossAppearSound() {
    withAudioCtx((ctx) => {
      const now = ctx.currentTime;
      const seq = [
        { freq: 146.83, start: 0, dur: 0.28, peak: 0.34, type: 'sawtooth' },
        { freq: 138.59, start: 0.24, dur: 0.32, peak: 0.36, type: 'sawtooth' },
        { freq: 110.0, start: 0.5, dur: 0.65, peak: 0.42, type: 'sawtooth' },
        { freq: 220.0, start: 0.5, dur: 0.65, peak: 0.22, type: 'triangle' },
      ];
      seq.forEach((n) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = n.type;
        osc.frequency.setValueAtTime(n.freq, now + n.start);
        gain.gain.setValueAtTime(0.0001, now + n.start);
        gain.gain.linearRampToValueAtTime(n.peak, now + n.start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.03);
      });
    });
  }

  function playReviveSound() {
    withAudioCtx((ctx) => {
      const now = ctx.currentTime;
      const notes = [
        { freq: 392.0, start: 0, dur: 0.22, peak: 0.22 },
        { freq: 493.88, start: 0.1, dur: 0.24, peak: 0.24 },
        { freq: 587.33, start: 0.2, dur: 0.26, peak: 0.26 },
        { freq: 783.99, start: 0.32, dur: 0.45, peak: 0.3 },
        { freq: 1046.5, start: 0.46, dur: 0.65, peak: 0.32 },
      ];
      notes.forEach((n) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.freq, now + n.start);
        gain.gain.setValueAtTime(0.0001, now + n.start);
        gain.gain.linearRampToValueAtTime(n.peak, now + n.start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.03);
      });
    });
  }

  // Task #20: ダンジョンクリアBGM（Web Audio API 合成・通常4曲ランダム＋100%専用P2）
  let clearBgmDelayTimer = null;
  let activeClearBgmNodes = [];
  let lastClearTrackIndex = -1;

  function stopClearBgm() {
    if (clearBgmDelayTimer) {
      global.clearTimeout(clearBgmDelayTimer);
      clearBgmDelayTimer = null;
    }
    if (activeClearBgmNodes.length > 0) {
      const nodes = activeClearBgmNodes;
      activeClearBgmNodes = [];
      nodes.forEach((node) => {
        try {
          if (typeof node.stop === 'function') node.stop();
        } catch (_err) {
          // already stopped
        }
        try {
          if (typeof node.disconnect === 'function') node.disconnect();
        } catch (_err) {
          // ignore
        }
      });
    }
  }

  function playClearBgm(isPerfect) {
    stopClearBgm();
    if (!state.soundEnabled) return;
    withAudioCtx((ctx) => {
      if (state.view !== 'result' || !state.soundEnabled) return;
      const now = ctx.currentTime + 0.02;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.85, now);
      master.connect(ctx.destination);
      activeClearBgmNodes.push(master);

      const note = (freq, start, dur, type, peak) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + start);
        gain.gain.setValueAtTime(0.0001, now + start);
        gain.gain.linearRampToValueAtTime(peak, now + start + 0.018);
        gain.gain.setValueAtTime(peak * 0.78, now + start + Math.max(0.02, dur * 0.65));
        gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
        osc.connect(gain);
        gain.connect(master);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.03);
        activeClearBgmNodes.push(osc, gain);
      };

      if (isPerfect) {
        // 100% パーフェクト専用曲 P2: 禁呪完全詠唱・創造神の覚醒 (E Major / 約5.4秒)
        const harp = [329.63, 415.3, 493.88, 659.25, 830.61, 987.77, 1318.51];
        harp.forEach((f, i) => note(f, 0.0 + i * 0.075, 0.45, 'sine', 0.13));

        const melody = [
          { f: 659.25, t: 0.56, d: 0.46 },
          { f: 830.61, t: 1.06, d: 0.44 },
          { f: 987.77, t: 1.54, d: 0.56 },
          { f: 1108.73, t: 2.16, d: 0.34 },
          { f: 987.77, t: 2.54, d: 0.34 },
          { f: 1244.51, t: 2.92, d: 0.46 },
          { f: 1318.51, t: 3.44, d: 1.45 },
        ];
        const choir = [
          { f: 329.63, t: 0.56, d: 1.5 },
          { f: 415.3, t: 0.56, d: 1.5 },
          { f: 440.0, t: 2.16, d: 0.72 },
          { f: 493.88, t: 2.92, d: 0.48 },
          { f: 659.25, t: 3.44, d: 1.45 },
          { f: 830.61, t: 3.44, d: 1.45 },
          { f: 987.77, t: 3.44, d: 1.45 },
        ];
        const bass = [
          { f: 164.81, t: 0.56, d: 1.5 },
          { f: 110.0, t: 2.16, d: 0.72 },
          { f: 123.47, t: 2.92, d: 0.48 },
          { f: 164.81, t: 3.44, d: 1.5 },
        ];
        melody.forEach((n) => {
          note(n.f, n.t, n.d, 'sawtooth', 0.08);
          note(n.f, n.t, n.d, 'sine', 0.16);
        });
        choir.forEach((n) => note(n.f, n.t, n.d, 'triangle', 0.11));
        bass.forEach((n) => note(n.f, n.t, n.d, 'triangle', 0.2));

        [1318.51, 1661.22, 1975.53, 2637.02].forEach((f, i) => {
          note(f, 3.8 + i * 0.12, 0.85, 'sine', 0.11);
        });
        return;
      }

      // 通常クリア曲（4曲からランダム再生・直前と同じ曲を避ける）
      const normalTracks = [
        // 案A: 王道ファンタジー・凱旋ファンファーレ (G Major)
        () => {
          const melody = [
            { f: 392.0, t: 0.0, d: 0.16 },
            { f: 493.88, t: 0.17, d: 0.16 },
            { f: 587.33, t: 0.34, d: 0.28 },
            { f: 783.99, t: 0.65, d: 0.44 },
            { f: 739.99, t: 1.12, d: 0.18 },
            { f: 783.99, t: 1.32, d: 0.18 },
            { f: 880.0, t: 1.52, d: 0.36 },
            { f: 659.25, t: 1.92, d: 0.22 },
            { f: 783.99, t: 2.16, d: 0.22 },
            { f: 880.0, t: 2.4, d: 0.22 },
            { f: 987.77, t: 2.64, d: 0.34 },
            { f: 1174.66, t: 3.02, d: 0.95 },
          ];
          const bass = [
            { f: 196.0, t: 0.0, d: 1.05 },
            { f: 146.83, t: 1.12, d: 0.76 },
            { f: 164.81, t: 1.92, d: 0.46 },
            { f: 196.0, t: 2.4, d: 0.58 },
            { f: 196.0, t: 3.02, d: 1.0 },
          ];
          melody.forEach((n) => {
            note(n.f, n.t, n.d, 'triangle', 0.2);
            note(n.f, n.t, n.d, 'square', 0.06);
          });
          bass.forEach((n) => note(n.f, n.t, n.d, 'triangle', 0.18));
        },
        // 案B: 魔導・エイゴ詠唱クリア風 (D Dorian -> D Major)
        () => {
          const melody = [
            { f: 587.33, t: 0.0, d: 0.22 },
            { f: 698.46, t: 0.24, d: 0.22 },
            { f: 880.0, t: 0.48, d: 0.42 },
            { f: 783.99, t: 0.94, d: 0.24 },
            { f: 880.0, t: 1.2, d: 0.24 },
            { f: 1046.5, t: 1.46, d: 0.46 },
            { f: 987.77, t: 1.98, d: 0.24 },
            { f: 880.0, t: 2.24, d: 0.24 },
            { f: 987.77, t: 2.5, d: 0.28 },
            { f: 1174.66, t: 2.82, d: 0.32 },
            { f: 1479.98, t: 3.18, d: 1.05 },
          ];
          const pad = [
            { f: 293.66, t: 0.0, d: 0.9 },
            { f: 261.63, t: 0.94, d: 0.98 },
            { f: 246.94, t: 1.98, d: 0.8 },
            { f: 293.66, t: 2.82, d: 1.4 },
            { f: 369.99, t: 3.18, d: 1.05 },
            { f: 440.0, t: 3.18, d: 1.05 },
          ];
          melody.forEach((n) => {
            note(n.f, n.t, n.d, 'sine', 0.2);
            note(n.f, n.t, n.d, 'triangle', 0.11);
          });
          pad.forEach((n) => note(n.f, n.t, n.d, 'triangle', 0.13));
        },
        // 案C: ポップ＆チップチューン・ステージクリア風 (F Major)
        () => {
          const melody = [
            { f: 698.46, t: 0.0, d: 0.12 },
            { f: 880.0, t: 0.13, d: 0.12 },
            { f: 1046.5, t: 0.26, d: 0.18 },
            { f: 880.0, t: 0.46, d: 0.12 },
            { f: 932.33, t: 0.6, d: 0.14 },
            { f: 1174.66, t: 0.76, d: 0.24 },
            { f: 1046.5, t: 1.04, d: 0.14 },
            { f: 932.33, t: 1.2, d: 0.14 },
            { f: 880.0, t: 1.36, d: 0.14 },
            { f: 783.99, t: 1.52, d: 0.22 },
            { f: 880.0, t: 1.8, d: 0.14 },
            { f: 1046.5, t: 1.96, d: 0.14 },
            { f: 1174.66, t: 2.12, d: 0.16 },
            { f: 1318.51, t: 2.3, d: 0.18 },
            { f: 1396.91, t: 2.52, d: 0.9 },
          ];
          const bass = [
            { f: 174.61, t: 0.0, d: 0.56 },
            { f: 233.08, t: 0.6, d: 0.4 },
            { f: 261.63, t: 1.04, d: 0.72 },
            { f: 174.61, t: 1.8, d: 0.66 },
            { f: 174.61, t: 2.52, d: 0.92 },
          ];
          melody.forEach((n) => note(n.f, n.t, n.d, 'square', 0.1));
          bass.forEach((n) => note(n.f, n.t, n.d, 'triangle', 0.18));
        },
        // 案D: ダンジョン制覇・荘厳ブラス風 (Eb Major)
        () => {
          const melody = [
            { f: 466.16, t: 0.0, d: 0.24 },
            { f: 622.25, t: 0.26, d: 0.44 },
            { f: 587.33, t: 0.74, d: 0.24 },
            { f: 622.25, t: 1.0, d: 0.24 },
            { f: 783.99, t: 1.26, d: 0.52 },
            { f: 698.46, t: 1.84, d: 0.34 },
            { f: 783.99, t: 2.22, d: 0.34 },
            { f: 932.33, t: 2.6, d: 0.46 },
            { f: 1244.51, t: 3.12, d: 1.15 },
          ];
          const brass = [
            { f: 311.13, t: 0.26, d: 0.96 },
            { f: 392.0, t: 1.26, d: 0.52 },
            { f: 349.23, t: 1.84, d: 0.72 },
            { f: 466.16, t: 2.6, d: 0.46 },
            { f: 622.25, t: 3.12, d: 1.15 },
            { f: 783.99, t: 3.12, d: 1.15 },
          ];
          const bass = [
            { f: 155.56, t: 0.0, d: 1.2 },
            { f: 130.81, t: 1.26, d: 0.52 },
            { f: 116.54, t: 1.84, d: 1.22 },
            { f: 155.56, t: 3.12, d: 1.2 },
          ];
          melody.forEach((n) => {
            note(n.f, n.t, n.d, 'sawtooth', 0.09);
            note(n.f, n.t, n.d, 'triangle', 0.14);
          });
          brass.forEach((n) => note(n.f, n.t, n.d, 'triangle', 0.12));
          bass.forEach((n) => note(n.f, n.t, n.d, 'triangle', 0.2));
        },
      ];

      let idx = Math.floor(Math.random() * normalTracks.length);
      if (normalTracks.length > 1 && idx === lastClearTrackIndex) {
        idx = (idx + 1 + Math.floor(Math.random() * (normalTracks.length - 1))) % normalTracks.length;
      }
      lastClearTrackIndex = idx;
      normalTracks[idx]();
    });
  }

  let judgeTimer = null;
  let levelUpTimer = null;

  function showEffectToast(message) {
    if (!els.effectToast || !message) return;
    if (effectToastTimer) {
      global.clearTimeout(effectToastTimer);
      effectToastTimer = null;
    }
    els.effectToast.textContent = message;
    els.effectToast.hidden = true;
    void els.effectToast.offsetWidth;
    els.effectToast.hidden = false;
    effectToastTimer = global.setTimeout(() => {
      els.effectToast.hidden = true;
    }, 2650);
  }

  function showDropToast(dropResult) {
    if (!els.dropToast || !dropResult || !dropResult.dropped || !dropResult.item) return;
    if (dropToastTimer) {
      global.clearTimeout(dropToastTimer);
      dropToastTimer = null;
    }
    const item = dropResult.item;
    els.dropToast.classList.remove('is-common', 'is-uncommon', 'is-rare');
    els.dropToast.classList.add(`is-${item.rarity}`);
    if (els.dropToastKicker) {
      els.dropToastKicker.textContent =
        item.rarity === 'rare'
          ? '★ RARE DROP!! ★'
          : item.rarity === 'uncommon'
          ? '★★ UNCOMMON DROP!'
          : '★ ITEM DROP!';
    }
    if (els.dropToastIcon) els.dropToastIcon.textContent = item.icon;
    if (els.dropToastName) els.dropToastName.textContent = `${item.fullName} を入手！`;
    if (els.dropToastSub) {
      els.dropToastSub.textContent = `${item.shortDesc}（所持 ${dropResult.count}/${dropResult.maxStock}）`;
    }
    els.dropToast.hidden = true;
    void els.dropToast.offsetWidth;
    els.dropToast.hidden = false;

    if (item.rarity === 'rare' && els.rareFlashOverlay) {
      if (rareFlashTimer) global.clearTimeout(rareFlashTimer);
      els.rareFlashOverlay.classList.remove('is-flashing');
      void els.rareFlashOverlay.offsetWidth;
      els.rareFlashOverlay.classList.add('is-flashing');
      rareFlashTimer = global.setTimeout(() => {
        els.rareFlashOverlay.classList.remove('is-flashing');
      }, 780);
    }

    dropToastTimer = global.setTimeout(() => {
      els.dropToast.hidden = true;
    }, 3150);
  }

  function showGrimoireFlashPopup(hintText) {
    if (!els.hintFlashPopup || !els.hintFlashBody) return;
    clearQuestionItemTimers();
    els.hintFlashBody.textContent = hintText;
    if (els.hintFlashBarFill) {
      els.hintFlashBarFill.classList.remove('is-draining');
      void els.hintFlashBarFill.offsetWidth;
      els.hintFlashBarFill.classList.add('is-draining');
    }
    els.hintFlashPopup.hidden = false;

    hintFlashTimer = global.setTimeout(() => {
      els.hintFlashPopup.hidden = true;
    }, 5000);
  }

  function showLevelUpToast(fromLv, toLv, newTitle, titleChanged = true) {
    if (!els.levelupToast || !els.levelupToastText) return;
    if (levelUpTimer) {
      global.clearTimeout(levelUpTimer);
      levelUpTimer = null;
    }
    const pName = Storage.getDisplayPlayerName();
    els.levelupToastText.textContent = `${pName}：Lv.${fromLv} → Lv.${toLv}`;
    if (els.levelupToastTitle) {
      const prefix = titleChanged ? '新称号' : '現在の称号';
      els.levelupToastTitle.textContent = newTitle ? `${prefix}「${newTitle}」` : '';
    }
    els.levelupToast.hidden = true;
    void els.levelupToast.offsetWidth;
    els.levelupToast.hidden = false;
    levelUpTimer = global.setTimeout(() => {
      els.levelupToast.hidden = true;
    }, 3450);
  }

  function useBattleItem(itemId) {
    if (state.pendingTownReturn) return;
    const sess = state.session;
    const def = Storage.ITEM_MAP[itemId];
    if (!sess || !def || !canUseItemNow(def, sess)) return;

    const q = sess.questions[sess.currentIndex];
    if (!Storage.consumeItem(itemId)) return;

    closeItemDropdown();

    if (def.category === 'rewrite') {
      sess.rewriteUsed = true;
    }

    if (itemId === 'delete_half') {
      // 選択式の不正解2つを一時的にグレーアウト
      const wrongBtns = [];
      els.quizChoicesArea.querySelectorAll('.choice-btn').forEach((btn, idx) => {
        if (sess.currentChoices[idx] !== q.answer) {
          wrongBtns.push(btn);
        }
      });
      const toHide = Grading.shuffleArray(wrongBtns).slice(0, 2);
      toHide.forEach((btn) => btn.classList.add('is-flash-eliminated'));
      playItemUseSound();
      showEffectToast('👁️ 刹那の二択眼《デリート・ハーフ》発動！不正解を2つ消した！');
      if (deleteHalfTimer) global.clearTimeout(deleteHalfTimer);
      deleteHalfTimer = global.setTimeout(() => {
        toHide.forEach((btn) => btn.classList.remove('is-flash-eliminated'));
        deleteHalfTimer = null;
      }, 1000);
    } else if (itemId === 'grimoire_flash') {
      playItemUseSound();
      showGrimoireFlashPopup(Grading.buildHint(q));
      if (sess.inputMode === 'typing' && els.quizTypingInput) {
        els.quizTypingInput.focus();
      }
    } else if (itemId === 'spell_rewrite') {
      sess.inputMode = 'choice';
      renderChoiceButtons(q, sess);
      const newLimit = getTimeLimitSeconds(q, 'choice');
      if (questionTimerState.remainingMs > newLimit * 1000) {
        questionTimerState.totalSec = newLimit;
        questionTimerState.remainingMs = newLimit * 1000;
        renderQuestionTimerUi();
      }
      if (els.quizModePill) {
        const modeLabel =
          sess.recordHistory === false
            ? '間違え直し（記録なし）'
            : sess.studyMode === 'weak'
            ? '苦手復習'
            : '通常';
        els.quizModePill.textContent = `${modeLabel}・選択式（改変）`;
      }
      playItemUseSound();
      showEffectToast('📖 スペル改変の禁書発動！4択に書き換えた！');
    } else if (itemId === 'heal_drop') {
      const res = Storage.healHp(3);
      playHealSound();
      renderQuizStatusBar();
      showEffectToast(`🧪 蒼き生命の雫！ HPが ${res.healed} 回復した！`);
    } else if (itemId === 'genesis_elixir') {
      Storage.healHp(Storage.MAX_HP);
      playHealSound();
      renderQuizStatusBar();
      showEffectToast('✨ 創世の完全秘薬！ HPが全回復した！');
    } else if (itemId === 'dark_warp') {
      // Task #8: ノーダメージ・記録なしで回避メッセージ＋正解＋英語読み上げを表示し、「次の問題へ」で進む
      stopQuestionTimer();
      clearQuestionItemTimers();
      sess.answered = true;
      playWarpSound();
      showEffectToast('🌀 漆黒の次元転移！ノーダメージで回避した！');

      if (sess.inputMode === 'choice') {
        els.quizChoicesArea.querySelectorAll('.choice-btn').forEach((btn, idx) => {
          btn.disabled = true;
          btn.classList.remove('is-flash-eliminated');
          if (sess.currentChoices[idx] === q.answer) {
            btn.classList.add('is-correct');
          } else {
            btn.classList.add('is-dimmed');
          }
        });
      } else {
        els.quizTypingInput.disabled = true;
        els.quizTypingSubmit.disabled = true;
        if (els.quizSkipBtn) els.quizSkipBtn.disabled = true;
      }

      els.quizProgressFill.style.width = `${((sess.currentIndex + 1) / sess.questions.length) * 100}%`;
      els.quizFeedbackPanel.hidden = false;
      els.quizFeedbackPanel.classList.remove('is-correct', 'is-wrong');
      els.feedbackBadge.textContent = '🌀 次元転移で回避！（ノーダメージ・記録なし）';
      els.feedbackYourAnswerRow.hidden = true;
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
      els.feedbackOverrideBtn.hidden = true;

      if (isBossQuestion(sess) && sess.bossHp > 0) {
        appendNextBossQuestion(sess);
      }
      const isLast =
        sess.currentIndex === sess.questions.length - 1 &&
        !(isBossQuestion(sess) && sess.bossHp > 0);
      els.quizNextBtn.textContent = '→';
      els.quizNextBtn.setAttribute('aria-label', isLast ? '結果を見る' : '次の問題へ');
      els.quizNextBtn.title = isLast ? '結果を見る' : '次の問題へ';
      els.quizNextBtn.classList.remove('is-revive-next');
      els.quizNextBtn.focus();

      if (state.soundEnabled && q.en) {
        global.setTimeout(() => {
          if (state.view !== 'quiz') return;
          Grading.speakEnglish(q.en);
        }, 480);
      }
      renderQuizItemDeck();
      saveCurrentAutosave();
      return;
    } else if (itemId === 'overdrive') {
      state.buffs.overdrive = { active: true, guaranteedLeft: 2 };
      playItemUseSound();
      renderQuizStatusBar();
      showEffectToast('🔥 オーバードライブ発動！獲得EXPが2倍になる！');
    } else if (itemId === 'dark_aegis') {
      state.buffs.darkAegis = { active: true, guaranteedLeft: 2 };
      playItemUseSound();
      renderQuizStatusBar();
      showEffectToast('🛡️ ダーク・イージス発動！ダメージを無効化する！');
    }

    renderQuizItemDeck();
    saveCurrentAutosave();
  }

  function advanceBuffsAfterQuestion() {
    const expired = [];
    const checkOne = (buff, expireText) => {
      if (!buff.active) return;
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
    checkOne(state.buffs.overdrive, '🔥 オーバードライブの効果が切れた…');
    checkOne(state.buffs.darkAegis, '🛡️ ダーク・イージスの結界が砕け散った！');
    if (expired.length > 0) {
      showEffectToast(expired.join(' ／ '));
    }
  }

  function triggerJudgeEffect(isCorrect, feedbackMeta) {
    const expInfo = feedbackMeta && feedbackMeta.expInfo;
    const dmgInfo = feedbackMeta && feedbackMeta.dmgInfo;
    const hpResult = feedbackMeta && feedbackMeta.hpResult;
    const blockedByAegis = Boolean(feedbackMeta && feedbackMeta.blockedByAegis);
    const isBossHit = Boolean(feedbackMeta && feedbackMeta.isBossHit);
    const bossHp = feedbackMeta && typeof feedbackMeta.bossHp === 'number' ? feedbackMeta.bossHp : 0;
    const bossMaxHp =
      feedbackMeta && typeof feedbackMeta.bossMaxHp === 'number' ? feedbackMeta.bossMaxHp : BOSS_MAX_HP;

    if (isCorrect) {
      playCorrectSound();
    } else if (blockedByAegis) {
      playShieldBlockSound();
    } else {
      playDamageSound(Boolean(dmgInfo && dmgInfo.damage >= 3));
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
        els.judgeExpBadge.classList.remove('has-bonus', 'is-damage', 'is-blocked');
        if (isCorrect && isBossHit) {
          els.judgeExpBadge.textContent = `⚔️ BOSSにダメージ！（残り ${bossHp}/${bossMaxHp}）`;
          els.judgeExpBadge.hidden = false;
        } else if (isCorrect && expInfo && expInfo.total > 0) {
          const tags = [];
          if (expInfo.weakBonus > 0) tags.push(`苦手克服 +${expInfo.weakBonus}`);
          if (expInfo.streakBonus > 0) tags.push(`連戦 +${expInfo.streakBonus}`);
          if (expInfo.bossApplied) tags.push('👑BOSS撃破×2!');
          if (expInfo.overdriveApplied) tags.push('EXP×2!');
          els.judgeExpBadge.textContent =
            tags.length > 0 ? `+${expInfo.total} EXP（${tags.join('・')}）` : `+${expInfo.total} EXP`;
          els.judgeExpBadge.classList.toggle(
            'has-bonus',
            expInfo.weakBonus > 0 ||
              expInfo.streakBonus > 0 ||
              Boolean(expInfo.overdriveApplied) ||
              Boolean(expInfo.bossApplied)
          );
          els.judgeExpBadge.hidden = false;
        } else if (!isCorrect && blockedByAegis) {
          els.judgeExpBadge.textContent = '🛡️ 結界でダメージ無効！';
          els.judgeExpBadge.classList.add('is-blocked');
          els.judgeExpBadge.hidden = false;
        } else if (!isCorrect && dmgInfo) {
          const critText = dmgInfo.damage >= 3 ? '（大ダメージ！）' : '';
          const reviveText = hpResult && hpResult.revived ? ' → 街へ帰還！' : '';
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
    els.quizSoundBtn.textContent = state.soundEnabled ? '🔊' : '🔇';
    els.quizSoundBtn.setAttribute('aria-pressed', String(state.soundEnabled));
    els.quizSoundBtn.setAttribute('aria-label', state.soundEnabled ? '音声ON' : '音声OFF');
    els.quizSoundBtn.title = state.soundEnabled ? '音声ON（タップでOFF）' : '音声OFF（タップでON）';
    els.quizSoundBtn.classList.toggle('is-muted', !state.soundEnabled);
  }

  function updateThemeButton() {
    if (!els.themeToggleBtn) return;
    const mode = Theme ? Theme.getMode() : state.theme;
    const effective = Theme ? Theme.getEffectiveTheme() : mode === 'dark' ? 'dark' : 'light';
    const info = Theme
      ? Theme.getToggleLabelInfo(mode, effective)
      : {
          mode,
          text: mode === 'dark' ? '🌙 ダーク' : mode === 'light' ? '☀️ ライト' : '🌓 自動',
          ariaLabel: `テーマ: ${mode}`,
          title: `テーマ: ${mode}`,
        };
    els.themeToggleBtn.textContent = info.text;
    els.themeToggleBtn.setAttribute('data-theme-mode', info.mode);
    els.themeToggleBtn.setAttribute('aria-label', info.ariaLabel);
    els.themeToggleBtn.title = info.title;
  }

  function submitAnswer(isCorrect, userAnswer, chosenIndex, submitOpts) {
    const sess = state.session;
    if (!sess || sess.answered) return;

    const isTimeout = Boolean(submitOpts && submitOpts.isTimeout);
    stopQuestionTimer();
    clearQuestionItemTimers();
    sess.answered = true;
    const q = sess.questions[sess.currentIndex];
    const isBoss = isBossQuestion(sess);
    const isTrackedBattle = sess.recordHistory !== false;
    const statsBefore = Storage.getStats(q.key);
    const updatedHistory = isTrackedBattle
      ? Storage.recordResult(q.key, isCorrect)
      : Storage.getHistory(q.key);

    if (BattleStats && isTrackedBattle) {
      BattleStats.recordAnswer(isCorrect);
      if (isBoss) {
        if (!sess.bossEngaged) {
          sess.bossEngaged = true;
          BattleStats.recordBattle(sess.dungeonState || state.dungeonState);
        }
      } else {
        BattleStats.recordBattle(sess.dungeonState || state.dungeonState);
      }
    }

    // 「間違えた問題だけ復習（recordHistory: false）」でもEXP獲得・HPダメージ・アイテムドロップすべて有効
    const hadOverdrive = state.buffs.overdrive.active;
    const hadAegis = state.buffs.darkAegis.active;
    let expInfo = null;
    let dmgInfo = null;
    let hpResult = null;
    let blockedByAegis = false;
    let revivePenaltyRes = null;
    let lostStreakOnRevive = 1;

    let isBossDefeated = false;
    let isBossHit = false;

    if (isCorrect) {
      const curStreak = normalizeDungeonStreak(sess.dungeonStreak || state.dungeonStreak);
      const streakBonus = Math.max(0, curStreak - 1);
      expInfo = Grading.calculateQuestionExp(q, sess.inputMode, statsBefore.isWeak);
      expInfo = {
        ...expInfo,
        streakBonus,
        total: expInfo.total + streakBonus,
      };
      if (hadOverdrive) {
        expInfo = {
          ...expInfo,
          total: expInfo.total * 2,
          overdriveApplied: true,
        };
      }
      if (isBoss && sess.bossHp > 0) {
        sess.bossAccumulatedExp = (sess.bossAccumulatedExp || 0) + expInfo.total;
        sess.bossHp = Math.max(0, sess.bossHp - 1);
        if (sess.bossHp === 0) {
          isBossDefeated = true;
          const totalBossReward = sess.bossAccumulatedExp * 2;
          expInfo = {
            ...expInfo,
            total: totalBossReward,
            bossBonus: sess.bossAccumulatedExp,
            bossApplied: true,
          };
        } else {
          isBossHit = true;
        }
        renderBossHpBar(sess, true);
      }
      if (!isBossHit) {
        const expResult = Storage.addExp(expInfo.total);
        sess.totalGainedExp = (sess.totalGainedExp || 0) + expInfo.total;
        if (BattleStats) {
          if (isTrackedBattle) {
            BattleStats.recordRunExp(expInfo.total);
          }
          BattleStats.syncUnlockedTitles(expResult.after.level);
        }
        if (expResult.leveledUp) {
          playLevelUpSound();
          const titleChanged = expResult.after.title !== expResult.before.title;
          showLevelUpToast(expResult.before.level, expResult.after.level, expResult.after.title, titleChanged);
        }

        const dropResult = Storage.rollItemDrop();
        if (dropResult.dropped) {
          global.setTimeout(() => {
            playDropSound(dropResult.item.rarity);
            showDropToast(dropResult);
            renderQuizItemDeck();
          }, 320);
        }
      }
      if (isBossDefeated && BattleStats && isTrackedBattle) {
        const dState = sess.dungeonState || state.dungeonState;
        const dungeonId = dState && dState.dungeon ? dState.dungeon.id : null;
        const savedBoss =
          sess.questionMonsters && sess.questionMonsters.boss ? sess.questionMonsters.boss : null;
        const bossId =
          (savedBoss && savedBoss.id) || (dState && dState.dungeon ? dState.dungeon.bossId : null);
        BattleStats.recordBossDefeat(bossId, dungeonId, Storage.getLevelInfo().level);
      }
    } else if (hadAegis) {
      blockedByAegis = true;
      dmgInfo = { damage: 0, blocked: true };
    } else {
      dmgInfo = Grading.calculateQuestionDamage(q, sess.inputMode, statsBefore);
      hpResult = Storage.applyDamage(dmgInfo.damage);
      if (hpResult && hpResult.revived) {
        // Task #6 / #22: HP 0 時は累計EXP -300（下限0）・連戦リセット・オートセーブクリア・街へ強制帰還
        revivePenaltyRes = Storage.deductExp(300);
        lostStreakOnRevive = normalizeDungeonStreak(sess.dungeonStreak || state.dungeonStreak);
        state.dungeonStreak = 1;
        state.dungeonState = null;
        Storage.clearAutosave();
        if (BattleStats) {
          BattleStats.recordDefeatAndFinalizeRun();
          publishOwnRankingSafe();
        }
        state.pendingTownReturn = true;
        state.pendingReviveInfo = {
          penaltyRes: revivePenaltyRes,
          lostStreak: lostStreakOnRevive,
        };
      }
    }

    // 敵モンスター撃破／被弾／攻撃アニメーション（Task #5 / #13 / #30）
    if (els.quizEnemyStage && !els.quizEnemyStage.hidden) {
      els.quizEnemyStage.classList.remove('is-hit', 'is-defeated', 'is-attacking');
      void els.quizEnemyStage.offsetWidth;
      if (isCorrect) {
        els.quizEnemyStage.classList.add(isBossHit ? 'is-hit' : 'is-defeated');
      } else {
        els.quizEnemyStage.classList.add('is-attacking');
      }
    }

    // 最低2問継続 → 3問目以降は70%継続の抽選
    advanceBuffsAfterQuestion();

    sess.results.push({
      question: q,
      isCorrect,
      userAnswer,
      gainedExp: isBossHit ? 0 : expInfo ? expInfo.total : 0,
      damageTaken: dmgInfo ? dmgInfo.damage : 0,
    });

    if (!revivePenaltyRes && isBoss && sess.bossHp > 0) {
      appendNextBossQuestion(sess);
    }

    renderQuizStatusBar();
    renderQuizItemDeck();
    triggerJudgeEffect(isCorrect, {
      expInfo,
      dmgInfo,
      hpResult,
      blockedByAegis,
      isBossHit,
      bossHp: sess.bossHp,
      bossMaxHp: sess.bossMaxHp,
    });

    if (revivePenaltyRes) {
      closeItemDropdown({ skipResume: true });
    }

    // 効果音のアタックが聞こえた直後（480ms後）に英語を自動読み上げして競合を防ぐ
    if (state.soundEnabled && (q.pattern.answerLang === 'en' || isTimeout) && q.en) {
      global.setTimeout(() => {
        if (state.view !== 'quiz') return;
        Grading.speakEnglish(q.en);
      }, 480);
    }

    // Update 10-slot history strip immediately
    els.quizHistoryStrip.innerHTML = renderHistoryStripHtml(updatedHistory);
    els.quizProgressFill.style.width = isBoss ? '100%' : `${((sess.currentIndex + 1) / sess.questions.length) * 100}%`;

    // Lock inputs
    if (sess.inputMode === 'choice') {
      els.quizChoicesArea.querySelectorAll('.choice-btn').forEach((btn, idx) => {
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
      els.quizTypingInput.disabled = true;
      els.quizTypingSubmit.disabled = true;
      if (els.quizSkipBtn) els.quizSkipBtn.disabled = true;
    }

    // Show feedback
    els.quizFeedbackPanel.hidden = false;
    els.quizFeedbackPanel.classList.toggle('is-correct', isCorrect);
    els.quizFeedbackPanel.classList.toggle('is-wrong', !isCorrect);
    els.feedbackBadge.textContent = isCorrect
      ? isBossDefeated
        ? `👑 BOSS 撃破！報酬まとめて獲得（+${expInfo.total} EXP・×2ボーナス）！`
        : isBossHit
        ? `⚔️ BOSS にダメージ！（残り体力 ${sess.bossHp}/${sess.bossMaxHp}・報酬は撃破時にまとめて獲得！）`
        : '○ 正解！'
      : isTimeout
      ? '⏰ タイムアップ！（不正解）'
      : '× 不正解';

    if (sess.inputMode === 'typing' && !isTimeout) {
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

    // 日本語の文字入力で不正解になった場合、言い回しの違いを自己採点できるボタンを表示（時間切れ・強制帰還時は非表示）
    const canSelfGrade =
      !isTimeout &&
      !revivePenaltyRes &&
      sess.inputMode === 'typing' &&
      !isCorrect &&
      q.pattern.answerLang === 'ja' &&
      Boolean(userAnswer && userAnswer.trim());
    els.feedbackOverrideBtn.hidden = !canSelfGrade;

    const isLast = sess.currentIndex === sess.questions.length - 1 && !(isBoss && sess.bossHp > 0);
    if (revivePenaltyRes) {
      els.quizNextBtn.textContent = '復活して街へ戻る →';
      els.quizNextBtn.setAttribute('aria-label', '復活して街へ戻る');
      els.quizNextBtn.title = '復活して街へ戻る';
      els.quizNextBtn.classList.add('is-revive-next');
    } else {
      els.quizNextBtn.textContent = '→';
      els.quizNextBtn.setAttribute('aria-label', isLast ? '結果を見る' : '次の問題へ');
      els.quizNextBtn.title = isLast ? '結果を見る' : '次の問題へ';
      els.quizNextBtn.classList.remove('is-revive-next');
    }
    els.quizNextBtn.focus();

    if (!revivePenaltyRes) {
      saveCurrentAutosave();
    }
  }

  function handleOverrideCorrect() {
    const sess = state.session;
    if (!sess || !sess.answered || state.pendingTownReturn) return;

    const lastResult = sess.results[sess.results.length - 1];
    if (!lastResult || lastResult.isCorrect) return;

    lastResult.isCorrect = true;
    const updatedHistory =
      sess.recordHistory !== false
        ? Storage.overrideLastResult(lastResult.question.key, true)
        : Storage.getHistory(lastResult.question.key);
    if (BattleStats && sess.recordHistory !== false) {
      BattleStats.overrideLastAnswerToCorrect();
    }

    els.quizHistoryStrip.innerHTML = renderHistoryStripHtml(updatedHistory);
    els.quizFeedbackPanel.classList.remove('is-wrong');
    els.quizFeedbackPanel.classList.add('is-correct');
    els.feedbackBadge.textContent = '○ 正解にしました（自己採点）';
    els.feedbackOverrideBtn.hidden = true;
    saveCurrentAutosave();
  }

  function advanceQuiz() {
    if (state.pendingTownReturn) {
      if (els.reviveOverlay && els.reviveOverlay.hidden) {
        const info = state.pendingReviveInfo || { penaltyRes: null, lostStreak: 1 };
        showReviveOverlay(info.penaltyRes, info.lostStreak);
        if (els.reviveContinueBtn) els.reviveContinueBtn.focus();
      }
      return;
    }
    const sess = state.session;
    if (!sess || !sess.answered) return;

    if (sess.currentIndex < sess.questions.length - 1) {
      sess.currentIndex += 1;
      renderCurrentQuestion();
    } else {
      renderResultView({ playBgm: true });
    }
  }

  // =========================================================================
  // 3. Result View
  // =========================================================================

  function renderResultView(options) {
    const sess = state.session;
    if (!sess) return;

    Storage.clearAutosave();
    switchView('result');

    const total = sess.results.length;
    const correctCount = sess.results.filter((r) => r.isCorrect).length;
    const percent = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const wrongQuestions = sess.results.filter((r) => !r.isCorrect).map((r) => r.question);

    if (BattleStats && sess.recordHistory !== false && !sess.clearRecorded) {
      sess.clearRecorded = true;
      BattleStats.recordFloorClear({
        dungeonState: sess.dungeonState || state.dungeonState,
        isPerfect: total > 0 && correctCount === total,
        playerLevel: Storage.getLevelInfo().level,
      });
    }

    if (options && options.playBgm && state.soundEnabled) {
      stopClearBgm();
      clearBgmDelayTimer = global.setTimeout(() => {
        clearBgmDelayTimer = null;
        playClearBgm(percent === 100);
      }, 250);
    }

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
    const dState = sess.dungeonState || state.dungeonState;
    const dungeonPrefix =
      dState && dState.dungeon
        ? `🗺️ ${dState.dungeon.name}（${dState.floorLabel}） クリア！ — `
        : '';
    els.resultSubtitle.textContent = `${dungeonPrefix}${total}問中 ${correctCount}問 正解しました${noRecordSuffix}`;
    if (els.resultExpSummary) {
      const lvInfo = Storage.getLevelInfo();
      const gained = sess.totalGainedExp || 0;
      const nextText = lvInfo.isMax ? '最大レベル到達！' : `次のLvまであと ${lvInfo.expToNext} EXP`;
      const pName = Storage.getDisplayPlayerName();
      els.resultExpSummary.innerHTML = `
        <span class="result-exp-pill">獲得 +${gained} EXP</span>
        <span>${escapeHtml(pName)}（Lv.${lvInfo.level}「${escapeHtml(lvInfo.title)}」・${nextText}）</span>
      `;
    }
    if (els.resultStreakPreview) {
      const curStreak = normalizeDungeonStreak(sess.dungeonStreak || state.dungeonStreak);
      const nextStreak = curStreak + 1;
      const nextBonus = nextStreak - 1;
      els.resultStreakPreview.textContent = `🔥 現在 ${curStreak}連戦目！このまま「次のダンジョンへ進む」と次は全問 +${nextBonus} EXP ボーナス（※街に戻るとリセット）`;
      els.resultStreakPreview.hidden = false;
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
                ${renderFlagGroupHtml(q.key)}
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

  function matchesRecordsFilter(q, stats, flagLevel) {
    if (state.recordsFilter.chapterId !== 'all' && q.chapterId !== state.recordsFilter.chapterId) {
      return false;
    }
    if (state.recordsFilter.patternId !== 'all' && q.patternId !== state.recordsFilter.patternId) {
      return false;
    }
    if (!Storage.matchesFlagFilter(flagLevel, state.recordsFilter.flag)) {
      return false;
    }
    if (state.recordsFilter.status !== 'all' && stats.status !== state.recordsFilter.status) {
      return false;
    }
    return true;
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
      return { q, stats, flagLevel: Storage.getFlagLevel(q.key) };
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
    const filtered = enriched.filter(({ q, stats, flagLevel }) =>
      matchesRecordsFilter(q, stats, flagLevel)
    );

    const filteredWeakQuestions = filtered.filter((e) => e.stats.isWeak).map((e) => e.q);
    els.recordsPracticeWeakBtn.hidden =
      filteredWeakQuestions.length === 0 || state.recordsReturnView === 'quiz';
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
                ${renderFlagGroupHtml(q.key)}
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

  // Setup: Flag filter multi-select (Task #39: 4 states 0..3)
  els.flagFilterList.addEventListener('click', (e) => {
    const card = e.target.closest('[data-flag-level]');
    if (!card) return;
    const lv = Number(card.dataset.flagLevel);
    if (!Number.isInteger(lv) || lv < 0 || lv > 3) return;
    if (state.includedFlagLevels.has(lv)) {
      state.includedFlagLevels.delete(lv);
    } else {
      state.includedFlagLevels.add(lv);
    }
    persistSettings();
    renderSetupView();
  });

  els.flagFilterSelectAll.addEventListener('click', () => {
    state.includedFlagLevels = new Set(Storage.FLAG_LEVELS);
    persistSettings();
    renderSetupView();
  });

  // Start Quiz
  els.startQuizBtn.addEventListener('click', () => startQuizSession());

  // Quiz: Quit (removed during dungeon battle per Task #18; null-guarded)
  if (els.quizQuitBtn) {
    els.quizQuitBtn.addEventListener('click', () => {
      state.session = null;
      switchView('setup');
    });
  }

  // Quiz: Open records during dungeon (Task #37)
  if (els.quizRecordsBtn) {
    els.quizRecordsBtn.addEventListener('click', openRecordsFromQuiz);
  }

  // Quiz: 3-level Flag toggle (Task #39; stays enabled during KO explanation per Task #38)
  if (els.quizFlagGroup) {
    els.quizFlagGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-quiz-flag-level]');
      if (!btn || !state.session) return;
      const targetLevel = Number(btn.dataset.quizFlagLevel);
      const q = state.session.questions[state.session.currentIndex];
      Storage.toggleFlagLevel(q.key, targetLevel);
      updateQuizFlagButtons(q.key);
    });
  }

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

  // Quiz: Battle Item Dropdown toggle & click
  if (els.quizItemToggleBtn) {
    els.quizItemToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleItemDropdown();
    });
  }

  if (els.quizItemGroups) {
    els.quizItemGroups.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-item-id]');
      if (!btn || btn.disabled) return;
      useBattleItem(btn.dataset.itemId);
    });
  }

  document.addEventListener('click', (e) => {
    if (!els.quizItemDropdown || els.quizItemDropdown.hidden) return;
    if (!e.target.closest('.quiz-item-dropdown-wrap')) {
      closeItemDropdown();
    }
  });

  // Quiz: Skip (give up)
  if (els.quizSkipBtn) {
    els.quizSkipBtn.addEventListener('click', () => {
      if (!state.session || state.session.answered) return;
      submitAnswer(false, '', -1);
    });
  }

  // Quiz: Self-grade override & Next
  els.feedbackOverrideBtn.addEventListener('click', handleOverrideCorrect);
  els.quizNextBtn.addEventListener('click', advanceQuiz);

  // Keyboard shortcuts during Quiz
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeItemDropdown();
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
      if (
        (els.reviveOverlay && !els.reviveOverlay.hidden) ||
        (els.helpModal && !els.helpModal.hidden) ||
        (els.cloudConflictModal && !els.cloudConflictModal.hidden) ||
        (els.cloudSyncSettingsModal && !els.cloudSyncSettingsModal.hidden) ||
        (els.playerNameRenameModal && !els.playerNameRenameModal.hidden)
      ) {
        return;
      }
      const activeEl = document.activeElement;
      if (activeEl && typeof activeEl.closest === 'function' && activeEl.closest('button, a, input, select, textarea')) {
        return;
      }
      e.preventDefault();
      advanceQuiz();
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

  els.resultRetrySameBtn.addEventListener('click', () =>
    startQuizSession(null, null, { advanceDungeon: true })
  );
  els.resultBackSetupBtn.addEventListener('click', () => {
    const needHeal = Storage.getHp() < Storage.MAX_HP;
    if (BattleStats) {
      BattleStats.finalizeCurrentRun('return');
      publishOwnRankingSafe();
    }
    state.dungeonStreak = 1;
    state.dungeonState = null;
    if (needHeal) {
      Storage.healHp(Storage.MAX_HP);
      playHealSound();
    }
    switchView('setup');
    if (needHeal) {
      showEffectToast('🏠 街の宿屋で休み、HPが全回復した！');
    }
  });

  if (els.playerNameSetupForm) {
    els.playerNameSetupForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (Storage.hasPlayerName()) return;
      setInlineError(els.playerNameError, '');

      const raw = els.playerNameInput ? els.playerNameInput.value : '';
      const validated = Storage.validatePlayerName(raw);
      if (!validated.ok) {
        setInlineError(els.playerNameError, validated.message);
        if (els.playerNameInput) els.playerNameInput.focus();
        return;
      }

      const CloudSync = global.EigoCloudSync;
      const syncState = CloudSync && typeof CloudSync.getState === 'function' ? CloudSync.getState() : null;
      const isSignedIn = Boolean(syncState && syncState.signedIn);
      const isOffline = isCloudOffline(syncState);

      if (isSignedIn && isOffline) {
        setInlineError(els.playerNameError, '通信できる場所で名前を設定してください。');
        updatePlayerNameFormState();
        return;
      }

      const confirmMsg = isSignedIn
        ? `主人公の名前を「${validated.name}」に決定しますか？\n※ランキングに表示されます。本名・学校名・連絡先は入力しないでください。\n※一度設定すると変更できません（クラウド同期時に重複していた場合のみ変更可）。`
        : `主人公の名前を「${validated.name}」に決定しますか？\n※ランキングに表示されます。本名・学校名・連絡先は入力しないでください。\n※一度設定すると変更できません（後からGoogleログインした際に他の冒険者と重複していた場合のみ変更可）。`;
      const ok = global.confirm(confirmMsg);
      if (!ok) return;

      if (!isSignedIn || !CloudSync || typeof CloudSync.reservePlayerName !== 'function') {
        const res = Storage.setPlayerName(validated.name);
        if (res.ok) {
          renderLevelCard();
          showEffectToast(`🧙 主人公「${res.name}」が誕生した！`);
        } else if (res.message) {
          setInlineError(els.playerNameError, res.message);
        }
        return;
      }

      if (els.playerNameSaveBtn) els.playerNameSaveBtn.disabled = true;
      CloudSync.reservePlayerName(validated.name)
        .then((reserveRes) => {
          if (!reserveRes || !reserveRes.ok) {
            setInlineError(els.playerNameError, getNameReserveErrorMessage(reserveRes));
            if (els.playerNameInput) els.playerNameInput.focus();
            return;
          }
          const saved = Storage.setPlayerName(validated.name);
          if (!saved.ok) {
            setInlineError(els.playerNameError, saved.message || '名前の保存に失敗しました。');
            return;
          }
          renderLevelCard();
          showEffectToast(`🧙 主人公「${saved.name}」が誕生した！`);
          if (typeof CloudSync.pushNow === 'function') {
            CloudSync.pushNow().then((pushed) => {
              if (pushed) publishOwnRankingSafe();
            });
          } else {
            publishOwnRankingSafe();
          }
        })
        .finally(() => {
          updatePlayerNameFormState();
        });
    });
  }

  els.resultItemList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-flag-key][data-flag-level]');
    if (!btn) return;
    Storage.toggleFlagLevel(btn.dataset.flagKey, Number(btn.dataset.flagLevel));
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
    const btn = e.target.closest('[data-flag-key][data-flag-level]');
    if (!btn) return;
    Storage.toggleFlagLevel(btn.dataset.flagKey, Number(btn.dataset.flagLevel));
    renderRecordsView();
  });

  els.recordsPracticeWeakBtn.addEventListener('click', () => {
    if (state.recordsReturnView === 'quiz') return;
    const all = getAllQuestions();
    const targets = all.filter((q) => {
      const stats = Storage.getStats(q.key);
      if (!stats.isWeak) return false;
      return matchesRecordsFilter(q, stats, Storage.getFlagLevel(q.key));
    });
    if (targets.length > 0) {
      startQuizSession(targets, 'weak');
    }
  });

  if (els.recordsOpenBtn) {
    els.recordsOpenBtn.addEventListener('click', openRecordsFromSetup);
  }
  if (els.recordsBackSetupBtn) {
    els.recordsBackSetupBtn.addEventListener('click', returnFromRecords);
  }

  if (els.recordsResetLevelBtn) {
    els.recordsResetLevelBtn.addEventListener('click', () => {
      if (state.recordsReturnView === 'quiz') return;
      const ok = global.confirm(
        '戦績をリセットしますか？\nLv（Lv.1 / 0 EXP）・HP（10/10）・所持アイテム（すべて0個）・発動中バフ・累計戦績・連続ダンジョンランキング・図鑑・日別カレンダーがリセットされます。\n※みんなの順位の登録データも削除されます。\n※過去10回の成績・フラグ・主人公名はそのまま残ります。'
      );
      if (!ok) return;
      Storage.resetBattleRecord();
      deleteOwnRankingSafe();
      state.buffs.overdrive = { active: false, guaranteedLeft: 0 };
      state.buffs.darkAegis = { active: false, guaranteedLeft: 0 };
      state.dungeonStreak = 1;
      state.dungeonState = null;
      renderLevelCard();
      renderAutosaveBanner();
      if (state.view === 'records' && BattleRecordUI && typeof BattleRecordUI.renderActiveTab === 'function') {
        BattleRecordUI.renderActiveTab();
      }
    });
  }

  els.recordsResetBtn.addEventListener('click', () => {
    if (state.recordsReturnView === 'quiz') return;
    const ok = global.confirm(
      '成績をリセットしますか？\nこれまでの過去10回分の正誤記録がすべて削除されます。\n※Lv・経験値・HP・所持アイテム・累計戦績・ランキング・図鑑はそのまま残ります。'
    );
    if (!ok) return;
    Storage.clearAllHistory();
    renderRecordsView();
    updateGlobalWeakBadge();
    if (
      state.view === 'records' &&
      BattleRecordUI &&
      typeof BattleRecordUI.renderActiveTab === 'function' &&
      BattleRecordUI.getActiveTab() !== 'questions'
    ) {
      BattleRecordUI.renderActiveTab();
    }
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
      } else {
        stopClearBgm();
      }
    });
  }

  if (els.themeToggleBtn) {
    els.themeToggleBtn.addEventListener('click', () => {
      if (Theme) {
        state.theme = Theme.cycleMode();
      } else {
        const order = ['system', 'dark', 'light'];
        state.theme = order[(order.indexOf(state.theme) + 1) % order.length];
      }
      persistSettings();
      updateThemeButton();
    });
  }

  if (Theme && typeof Theme.subscribe === 'function') {
    Theme.subscribe(({ mode }) => {
      state.theme = mode;
      updateThemeButton();
    });
  }

  // Pre-unlock AudioContext on user gesture so SE never drops on first answer
  ['pointerdown', 'keydown'].forEach((evt) => {
    document.addEventListener(
      evt,
      () => {
        if (!state.soundEnabled) return;
        const ctx = getAudioContext();
        if (ctx && ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
      },
      { passive: true }
    );
  });

  // Help Modal, Autosave & Revive Overlay Listeners
  if (els.helpOpenBtn) {
    els.helpOpenBtn.addEventListener('click', openHelpModal);
  }
  if (els.helpCloseBtn) {
    els.helpCloseBtn.addEventListener('click', closeHelpModal);
  }
  if (els.helpModal) {
    els.helpModal.addEventListener('click', (e) => {
      if (e.target === els.helpModal) closeHelpModal();
    });
  }
  if (els.autosaveResumeBtn) {
    els.autosaveResumeBtn.addEventListener('click', resumeFromAutosave);
  }
  if (els.autosaveDiscardBtn) {
    els.autosaveDiscardBtn.addEventListener('click', () => {
      Storage.clearAutosave();
      if (BattleStats) {
        BattleStats.finalizeCurrentRun('return');
        publishOwnRankingSafe();
      }
      state.dungeonStreak = 1;
      state.dungeonState = null;
      renderAutosaveBanner();
    });
  }
  if (els.reviveContinueBtn) {
    els.reviveContinueBtn.addEventListener('click', closeReviveOverlay);
  }
  // =========================================================================
  // Cloud Sync (Firebase Authentication + Cloud Firestore) & Ranking (#33/#34)
  // =========================================================================

  let activeCloudConflict = null;
  let activeNameDuplicate = null;

  function publishOwnRankingSafe() {
    if (global.EigoRanking && typeof global.EigoRanking.publishOwnRanking === 'function') {
      global.EigoRanking.publishOwnRanking().catch(() => {});
    }
  }

  function deleteOwnRankingSafe() {
    if (global.EigoRanking && typeof global.EigoRanking.deleteOwnRanking === 'function') {
      global.EigoRanking.deleteOwnRanking().catch(() => {});
    }
  }

  function setInlineError(el, message) {
    if (!el) return;
    if (message) {
      el.textContent = message;
      el.hidden = false;
    } else {
      el.textContent = '';
      el.hidden = true;
    }
  }

  function getNameReserveErrorMessage(res) {
    if (!res) return '名前の登録に失敗しました。しばらくしてからもう一度お試しください。';
    if (res.status === 'taken') {
      return 'この名前はすでに他の冒険者が使用しています。別の名前を入力してください。';
    }
    if (res.status === 'offline') {
      return '通信できる場所で名前を設定してください。';
    }
    if (res.status === 'invalid' && res.message) {
      return res.message;
    }
    if (res.status === 'web_crypto_unavailable') {
      return 'お使いの環境では名前の確認ができません。HTTPS接続または対応ブラウザでお試しください。';
    }
    return '名前の登録に失敗しました。しばらくしてからもう一度お試しください。';
  }

  function isCloudOffline(syncState) {
    return (
      (typeof navigator !== 'undefined' && navigator.onLine === false) ||
      Boolean(syncState && syncState.status === 'offline')
    );
  }

  function updatePlayerNameFormState() {
    if (!els.playerNameSetupForm || Storage.hasPlayerName()) {
      setInlineError(els.playerNameError, '');
      return;
    }
    const CloudSync = global.EigoCloudSync;
    const syncState = CloudSync && typeof CloudSync.getState === 'function' ? CloudSync.getState() : null;
    const isSignedIn = Boolean(syncState && syncState.signedIn);
    const isOffline = isCloudOffline(syncState);

    if (isSignedIn && isOffline) {
      if (els.playerNameSaveBtn) els.playerNameSaveBtn.disabled = true;
      if (els.playerNameSubNotice) {
        els.playerNameSubNotice.textContent = '通信できる場所で名前を設定してください。';
        els.playerNameSubNotice.classList.add('is-offline-warning');
        els.playerNameSubNotice.hidden = false;
      }
    } else if (!isSignedIn) {
      if (els.playerNameSaveBtn) els.playerNameSaveBtn.disabled = false;
      if (els.playerNameSubNotice) {
        els.playerNameSubNotice.textContent =
          '※未ログインで設定した名前は、後からGoogleログインした際に他の冒険者と重複していた場合のみ変更が必要になります。';
        els.playerNameSubNotice.classList.remove('is-offline-warning');
        els.playerNameSubNotice.hidden = false;
      }
    } else {
      if (els.playerNameSaveBtn) els.playerNameSaveBtn.disabled = false;
      if (els.playerNameSubNotice) {
        els.playerNameSubNotice.textContent = '';
        els.playerNameSubNotice.classList.remove('is-offline-warning');
        els.playerNameSubNotice.hidden = true;
      }
    }
  }

  function formatCloudSummaryText(summary) {
    if (!summary) return '-';
    const lines = [
      `主人公：${summary.playerName}`,
      `Lv.${summary.level}（${summary.exp} EXP）`,
      `学習記録：${summary.historyCount}問`,
      `中断データ：${summary.hasAutosave ? 'あり' : 'なし'}`,
    ];
    return lines.join('\n');
  }

  function closeCloudConflictModal() {
    if (els.cloudConflictModal) {
      els.cloudConflictModal.hidden = true;
    }
    activeCloudConflict = null;
  }

  function openCloudConflictModal(conflict) {
    activeCloudConflict = conflict;
    if (els.cloudConflictCloudDetail) {
      els.cloudConflictCloudDetail.textContent = formatCloudSummaryText(conflict.cloudSummary);
    }
    if (els.cloudConflictLocalDetail) {
      els.cloudConflictLocalDetail.textContent = formatCloudSummaryText(conflict.localSummary);
    }
    if (els.cloudConflictModal) {
      els.cloudConflictModal.hidden = false;
    }
  }

  function setCloudSettingsFeedback(message, isError) {
    if (!els.cloudSyncSettingsFeedback) return;
    if (!message) {
      els.cloudSyncSettingsFeedback.textContent = '';
      els.cloudSyncSettingsFeedback.hidden = true;
      els.cloudSyncSettingsFeedback.classList.remove('is-error');
      return;
    }
    els.cloudSyncSettingsFeedback.textContent = message;
    els.cloudSyncSettingsFeedback.classList.toggle('is-error', Boolean(isError));
    els.cloudSyncSettingsFeedback.hidden = false;
  }

  function updateCloudSyncSettingsModal() {
    const CloudSync = global.EigoCloudSync;
    const syncState = CloudSync && typeof CloudSync.getState === 'function' ? CloudSync.getState() : null;
    if (els.cloudSyncSettingsState) {
      const isOffline = isCloudOffline(syncState);
      els.cloudSyncSettingsState.textContent = isOffline
        ? 'ON（常時・オフライン待機中）'
        : 'ON（常時）';
    }
    if (els.cloudSyncSettingsRankingStatus) {
      els.cloudSyncSettingsRankingStatus.textContent = Storage.hasPlayerName()
        ? '参加中（強制）'
        : '主人公名を設定すると自動参加';
    }
  }

  function openCloudSyncSettingsModal() {
    if (!els.cloudSyncSettingsModal) return;
    updateCloudSyncSettingsModal();
    setCloudSettingsFeedback('', false);
    els.cloudSyncSettingsModal.hidden = false;
  }

  function closeCloudSyncSettingsModal() {
    if (els.cloudSyncSettingsModal) {
      els.cloudSyncSettingsModal.hidden = true;
    }
  }

  function closePlayerNameRenameModal() {
    if (els.playerNameRenameModal) {
      els.playerNameRenameModal.hidden = true;
    }
    setInlineError(els.playerNameRenameError, '');
    if (els.playerNameRenameSubmitBtn) {
      els.playerNameRenameSubmitBtn.disabled = false;
    }
    activeNameDuplicate = null;
  }

  function openPlayerNameRenameModal(dup) {
    activeNameDuplicate = dup;
    if (els.playerNameRenameCurrent) {
      els.playerNameRenameCurrent.textContent = dup && dup.currentName ? dup.currentName : '-';
    }
    if (els.playerNameRenameInput) {
      els.playerNameRenameInput.value = '';
    }
    setInlineError(els.playerNameRenameError, '');
    if (els.playerNameRenameSubmitBtn) {
      els.playerNameRenameSubmitBtn.disabled = false;
    }
    if (els.playerNameRenameModal) {
      els.playerNameRenameModal.hidden = false;
    }
    if (els.playerNameRenameInput) {
      els.playerNameRenameInput.focus();
    }
  }

  function reloadStateFromStorage() {
    const latest = Storage.loadSettings() || {};
    const nextChapters = Array.isArray(latest.selectedChapterIds)
      ? latest.selectedChapterIds.filter((id) => validChapterIds.has(id))
      : [];
    const nextPatterns = Array.isArray(latest.selectedPatternIds)
      ? latest.selectedPatternIds.filter((id) => Boolean(Grading.PATTERNS[id]))
      : [];
    const nextInputModes = Array.isArray(latest.selectedInputModes)
      ? latest.selectedInputModes.filter((m) => m === 'choice' || m === 'typing')
      : ['choice', 'typing'];

    state.selectedChapterIds = new Set(
      nextChapters.length > 0 ? nextChapters : CHAPTERS.map((c) => c.id)
    );
    state.selectedPatternIds = new Set(
      nextPatterns.length > 0 ? nextPatterns : Grading.PATTERN_ORDER
    );
    state.studyMode = latest.studyMode === 'weak' ? 'weak' : 'normal';
    state.selectedInputModes = new Set(
      nextInputModes.length > 0 ? nextInputModes : ['choice', 'typing']
    );
    state.includedFlagLevels = new Set(Storage.normalizeIncludedFlagLevels(latest));
    // 効果音ON/OFF・テーマ設定は端末ローカル専用のため上書きせず保持
    updateThemeButton();

    if (BattleStats) {
      BattleStats.syncUnlockedTitles(Storage.getLevelInfo().level, { suppressNotify: true });
    }
    renderSetupView();
    updateGlobalWeakBadge();
    if (els.cloudSyncSettingsModal && !els.cloudSyncSettingsModal.hidden) {
      updateCloudSyncSettingsModal();
    }
    if (state.view === 'quiz' && state.session) {
      renderQuizStatusBar();
      const curQ = state.session.questions[state.session.currentIndex];
      if (curQ) updateQuizFlagButtons(curQ.key);
      renderQuizItemDeck();
    } else if (state.view === 'records') {
      if (BattleRecordUI && typeof BattleRecordUI.renderActiveTab === 'function') {
        BattleRecordUI.renderActiveTab();
      } else {
        renderRecordsView();
      }
    }
  }

  function renderCloudSyncUI(syncState) {
    if (!els.cloudSyncControls) return;
    if (!syncState || syncState.status === 'disabled') {
      els.cloudSyncControls.hidden = true;
      closeCloudSyncSettingsModal();
      updatePlayerNameFormState();
      return;
    }
    els.cloudSyncControls.hidden = false;

    if (els.cloudSyncStatus) {
      els.cloudSyncStatus.classList.remove('is-synced', 'is-syncing', 'is-offline', 'is-error');
      if (syncState.status === 'synced') {
        els.cloudSyncStatus.classList.add('is-synced');
        els.cloudSyncStatus.textContent = '☁️ 同期済み';
      } else if (syncState.status === 'syncing' || syncState.status === 'signing_in') {
        els.cloudSyncStatus.classList.add('is-syncing');
        els.cloudSyncStatus.textContent = `⏳ ${syncState.message || '同期中…'}`;
      } else if (syncState.status === 'offline') {
        els.cloudSyncStatus.classList.add('is-offline');
        els.cloudSyncStatus.textContent = '⚠️ オフライン保存中';
      } else if (syncState.status === 'error') {
        els.cloudSyncStatus.classList.add('is-error');
        els.cloudSyncStatus.textContent = `⚠️ ${syncState.message || '同期エラー'}`;
      } else {
        els.cloudSyncStatus.textContent = '💾 この端末のみ';
      }
    }

    if (els.cloudAuthBtn) {
      const busy = syncState.status === 'signing_in';
      els.cloudAuthBtn.disabled = busy;
      els.cloudAuthBtn.hidden = Boolean(syncState.signedIn);
      if (!syncState.signedIn) {
        els.cloudAuthBtn.classList.remove('is-signed-in');
        els.cloudAuthBtn.textContent = '☁️ Googleログイン';
        els.cloudAuthBtn.setAttribute('aria-label', 'Googleログインでクラウド同期');
      }
    }

    if (els.cloudSyncSettingsBtn) {
      els.cloudSyncSettingsBtn.hidden = !syncState.signedIn;
    }
    if (!syncState.signedIn) {
      closeCloudSyncSettingsModal();
    } else if (els.cloudSyncSettingsModal && !els.cloudSyncSettingsModal.hidden) {
      updateCloudSyncSettingsModal();
    }

    updatePlayerNameFormState();
  }

  function setupCloudSync() {
    const CloudSync = global.EigoCloudSync;
    if (!CloudSync) return;

    if (els.cloudAuthBtn) {
      els.cloudAuthBtn.addEventListener('click', () => {
        const cur = CloudSync.getState();
        if (!cur.signedIn) {
          CloudSync.signInWithGoogle();
        }
      });
    }

    if (els.cloudSyncSettingsBtn) {
      els.cloudSyncSettingsBtn.addEventListener('click', openCloudSyncSettingsModal);
    }
    if (els.cloudSyncSettingsCloseBtn) {
      els.cloudSyncSettingsCloseBtn.addEventListener('click', closeCloudSyncSettingsModal);
    }
    if (els.cloudSyncSettingsModal) {
      els.cloudSyncSettingsModal.addEventListener('click', (e) => {
        if (e.target === els.cloudSyncSettingsModal) closeCloudSyncSettingsModal();
      });
    }
    if (els.cloudSyncManualPushBtn) {
      els.cloudSyncManualPushBtn.addEventListener('click', () => {
        if (typeof CloudSync.manualPush !== 'function') return;
        els.cloudSyncManualPushBtn.disabled = true;
        setCloudSettingsFeedback('クラウドへ保存中…', false);
        CloudSync.manualPush()
          .then((res) => {
            if (res && res.ok) {
              setCloudSettingsFeedback('✅ クラウドへ最新データを保存しました。', false);
            } else if (res && res.reason === 'offline') {
              setCloudSettingsFeedback('⚠️ オフラインのため保存できません。通信できる場所でお試しください。', true);
            } else {
              setCloudSettingsFeedback('⚠️ クラウドへの保存に失敗しました。', true);
            }
          })
          .finally(() => {
            els.cloudSyncManualPushBtn.disabled = false;
          });
      });
    }
    if (els.cloudSyncManualPullBtn) {
      els.cloudSyncManualPullBtn.addEventListener('click', () => {
        if (typeof CloudSync.manualPull !== 'function') return;
        els.cloudSyncManualPullBtn.disabled = true;
        setCloudSettingsFeedback('クラウドから読み込み中…', false);
        CloudSync.manualPull()
          .then((res) => {
            if (res && res.ok) {
              setCloudSettingsFeedback('✅ クラウドから最新データを読み込みました。', false);
            } else if (res && res.reason === 'no_cloud_data') {
              setCloudSettingsFeedback('クラウドにまだ保存データがありません。', false);
            } else if (res && res.reason === 'offline') {
              setCloudSettingsFeedback('⚠️ オフラインのため読み込めません。通信できる場所でお試しください。', true);
            } else {
              setCloudSettingsFeedback('⚠️ クラウドからの読み込みを完了できませんでした。', true);
            }
          })
          .finally(() => {
            els.cloudSyncManualPullBtn.disabled = false;
          });
      });
    }
    if (els.cloudSyncLogoutBtn) {
      els.cloudSyncLogoutBtn.addEventListener('click', () => {
        const ok = global.confirm(
          'クラウド同期を停止してログアウトしますか？（この端末のデータはそのまま残ります）'
        );
        if (!ok) return;
        closeCloudSyncSettingsModal();
        CloudSync.signOut();
      });
    }

    if (els.playerNameRenameForm) {
      els.playerNameRenameForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const dup = activeNameDuplicate;
        if (!dup || typeof dup.rename !== 'function') return;
        setInlineError(els.playerNameRenameError, '');
        const raw = els.playerNameRenameInput ? els.playerNameRenameInput.value : '';
        const validated = Storage.validatePlayerName(raw);
        if (!validated.ok) {
          setInlineError(els.playerNameRenameError, validated.message);
          if (els.playerNameRenameInput) els.playerNameRenameInput.focus();
          return;
        }
        if (els.playerNameRenameSubmitBtn) {
          els.playerNameRenameSubmitBtn.disabled = true;
        }
        dup
          .rename(validated.name)
          .then((res) => {
            if (res && res.ok) {
              closePlayerNameRenameModal();
              renderLevelCard();
              showEffectToast(`🧙 主人公名を「${res.name}」に変更して同期しました！`);
            } else {
              if (els.playerNameRenameSubmitBtn) {
                els.playerNameRenameSubmitBtn.disabled = false;
              }
              setInlineError(els.playerNameRenameError, getNameReserveErrorMessage(res));
              if (els.playerNameRenameInput) els.playerNameRenameInput.focus();
            }
          })
          .catch(() => {
            if (els.playerNameRenameSubmitBtn) {
              els.playerNameRenameSubmitBtn.disabled = false;
            }
            setInlineError(els.playerNameRenameError, '名前の変更に失敗しました。');
          });
      });
    }

    if (els.playerNameRenameCancelBtn) {
      els.playerNameRenameCancelBtn.addEventListener('click', () => {
        const dup = activeNameDuplicate;
        closePlayerNameRenameModal();
        if (dup && typeof dup.cancel === 'function') {
          dup.cancel();
        }
      });
    }

    if (els.cloudUseCloudBtn) {
      els.cloudUseCloudBtn.addEventListener('click', () => {
        const conflict = activeCloudConflict;
        closeCloudConflictModal();
        if (conflict && typeof conflict.useCloud === 'function') {
          conflict.useCloud();
        }
      });
    }

    if (els.cloudUseLocalBtn) {
      els.cloudUseLocalBtn.addEventListener('click', () => {
        const conflict = activeCloudConflict;
        closeCloudConflictModal();
        if (conflict && typeof conflict.useLocal === 'function') {
          conflict.useLocal();
        }
      });
    }

    if (els.cloudConflictCancelBtn) {
      els.cloudConflictCancelBtn.addEventListener('click', () => {
        const conflict = activeCloudConflict;
        closeCloudConflictModal();
        if (conflict && typeof conflict.cancel === 'function') {
          conflict.cancel();
        }
      });
    }

    global.addEventListener('online', () => {
      updatePlayerNameFormState();
      if (els.cloudSyncSettingsModal && !els.cloudSyncSettingsModal.hidden) {
        updateCloudSyncSettingsModal();
      }
    });
    global.addEventListener('offline', () => {
      updatePlayerNameFormState();
      if (els.cloudSyncSettingsModal && !els.cloudSyncSettingsModal.hidden) {
        updateCloudSyncSettingsModal();
      }
    });

    CloudSync.init({
      onStateChange: renderCloudSyncUI,
      onDataApplied: () => {
        reloadStateFromStorage();
      },
      onConflict: (conflict) => {
        openCloudConflictModal(conflict);
      },
      onNameDuplicate: (dup) => {
        closeCloudSyncSettingsModal();
        openPlayerNameRenameModal(dup);
      },
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeHelpModal();
      closeCloudSyncSettingsModal();
      if (els.reviveOverlay && !els.reviveOverlay.hidden) {
        closeReviveOverlay();
      }
      if (activeCloudConflict) {
        const conflict = activeCloudConflict;
        closeCloudConflictModal();
        if (typeof conflict.cancel === 'function') {
          conflict.cancel();
        }
      }
      if (activeNameDuplicate) {
        const dup = activeNameDuplicate;
        closePlayerNameRenameModal();
        if (typeof dup.cancel === 'function') {
          dup.cancel();
        }
      }
    }
  });

  // =========================================================================
  // Initialize
  // =========================================================================

  if (BattleRecordUI && typeof BattleRecordUI.init === 'function') {
    BattleRecordUI.init({
      onRenderQuestionsTab: renderRecordsView,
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
  updateThemeButton();
  renderSetupView();
  updateGlobalWeakBadge();
  setupCloudSync();
})(window);
