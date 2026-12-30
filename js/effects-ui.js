/**
 * Eigo Quest — 共通 UI 描画部品・敵／ボスステージ・バトル演出・オーバーレイ・モーダル モジュール
 *
 * - ゼロビルド（IIFE + window.EigoEffectsUI）
 * - 単方向依存: EigoStorage / EIGO_QUEST_MONSTERS / EigoAudio / (任意)EigoQuizSession -> EigoEffectsUI <- 上位UI / app.js
 * - 動的文字列は textContent または escapeHtml() を徹底（SVG は静的定義のみ）
 */
(function (global) {
  'use strict';

  const DEFAULT_BOSS_MAX_HP = 3;

  const FLAG_COLOR_META = Object.freeze({
    1: { label: 'フラグ1', colorName: '青' },
    2: { label: 'フラグ2', colorName: '黄' },
    3: { label: 'フラグ3', colorName: '赤' },
  });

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

  const hooks = {
    getState: null,
    onCancelAutoSpeech: null,
    onCallAudio: null,
    onReviveClosed: null,
  };

  let els = null;
  let listenersBound = false;
  let enemyRenderGen = 0;

  let bossAppearTimer = null;
  let bossAppearGen = 0;
  let deleteHalfTimer = null;
  let deleteHalfGen = 0;
  let hintFlashTimer = null;
  let hintFlashGen = 0;
  let judgeTimer = null;
  let judgeGen = 0;
  let dropToastTimer = null;
  let dropToastGen = 0;
  let rareFlashTimer = null;
  let rareFlashGen = 0;
  let effectToastTimer = null;
  let effectToastGen = 0;
  let levelUpTimer = null;
  let levelUpGen = 0;

  // =========================================================================
  // 依存参照・DOM 収集・共通ヘルパー
  // =========================================================================

  function getStorage() {
    return global.EigoStorage || null;
  }

  function getAppState() {
    return typeof hooks.getState === 'function' ? hooks.getState() : null;
  }

  function getBossMaxHpDefault() {
    const qs = global.EigoQuizSession;
    return qs && typeof qs.BOSS_MAX_HP === 'number' ? qs.BOSS_MAX_HP : DEFAULT_BOSS_MAX_HP;
  }

  function normalizeStreak(value) {
    const qs = global.EigoQuizSession;
    if (qs && typeof qs.normalizeDungeonStreak === 'function') {
      return qs.normalizeDungeonStreak(value);
    }
    const n = Number(value);
    if (!Number.isFinite(n) || n < 1) return 1;
    return Math.min(999, Math.floor(n));
  }

  function callAudio(methodName, ...args) {
    if (typeof hooks.onCallAudio === 'function') {
      return hooks.onCallAudio(methodName, ...args);
    }
    const api = global.EigoAudio;
    if (api && typeof api[methodName] === 'function') {
      return api[methodName](...args);
    }
    return undefined;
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
      // Enemy stage (7)
      quizEnemyStage: byId('quiz-enemy-stage'),
      quizEnemyBadge: byId('quiz-enemy-badge'),
      quizEnemyName: byId('quiz-enemy-name'),
      quizBossHpWrap: byId('quiz-boss-hp-wrap'),
      quizBossHpBars: byId('quiz-boss-hp-bars'),
      quizBossHpText: byId('quiz-boss-hp-text'),
      quizEnemyArt: byId('quiz-enemy-art'),
      // Judge / Card / Flash / Low-HP (7)
      quizCard: byId('quiz-card'),
      judgeOverlay: byId('judge-overlay'),
      judgeMark: byId('judge-mark'),
      judgeExpBadge: byId('judge-exp-badge'),
      rareFlashOverlay: byId('rare-flash-overlay'),
      lowHpVignette: byId('low-hp-vignette'),
      quizLowHpBadge: byId('quiz-low-hp-badge'),
      // Hint & Toasts (13)
      hintFlashPopup: byId('hint-flash-popup'),
      hintFlashSec: byId('hint-flash-sec'),
      hintFlashBody: byId('hint-flash-body'),
      hintFlashBarFill: byId('hint-flash-bar-fill'),
      dropToast: byId('drop-toast'),
      dropToastKicker: byId('drop-toast-kicker'),
      dropToastIcon: byId('drop-toast-icon'),
      dropToastName: byId('drop-toast-name'),
      dropToastSub: byId('drop-toast-sub'),
      effectToast: byId('effect-toast'),
      levelupToast: byId('levelup-toast'),
      levelupToastText: byId('levelup-toast-text'),
      levelupToastTitle: byId('levelup-toast-title'),
      // Overlays & Help Modal (8)
      bossAppearOverlay: byId('boss-appear-overlay'),
      bossAppearName: byId('boss-appear-name'),
      reviveOverlay: byId('revive-overlay'),
      revivePenaltyText: byId('revive-penalty-text'),
      reviveContinueBtn: byId('revive-continue-btn'),
      helpOpenBtn: byId('help-open-btn'),
      helpModal: byId('help-modal'),
      helpCloseBtn: byId('help-close-btn'),
    };
    return els;
  }

  function ensureElements() {
    if (!els) collectElements();
    return els;
  }

  // =========================================================================
  // 共通描画部品
  // =========================================================================

  function escapeHtml(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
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
    const storage = getStorage();
    const maxHp = storage ? storage.MAX_HP : 10;
    const hp =
      options && typeof options.overrideHp === 'number'
        ? Math.min(maxHp, Math.max(0, Math.floor(options.overrideHp)))
        : storage
          ? storage.getHp()
          : maxHp;
    if (heartsEl) {
      heartsEl.innerHTML = renderHeartsHtml(hp, maxHp);
      heartsEl.classList.toggle('is-low', hp === 1);
    }
    if (textEl) {
      textEl.textContent = `${hp} / ${maxHp}`;
    }
  }

  function renderHistoryStripHtml(history) {
    const storage = getStorage();
    const max = storage ? storage.MAX_HISTORY_LENGTH : 10;
    const list = Array.isArray(history) ? history : [];
    const dots = [];
    for (let i = 0; i < max; i += 1) {
      if (i < list.length) {
        const ok = list[i];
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

  function getFlagAriaLabel(level, isActive) {
    const meta = FLAG_COLOR_META[level];
    if (!meta) return 'フラグ設定';
    return isActive
      ? `${meta.label}（${meta.colorName}・選択中、もう一度押すと解除）`
      : `${meta.label}（${meta.colorName}）`;
  }

  function renderFlagGroupHtml(key) {
    const storage = getStorage();
    const rawLevel = storage ? storage.getFlagLevel(key) : 0;
    const activeLevel = rawLevel === 1 || rawLevel === 2 || rawLevel === 3 ? rawLevel : 0;
    const safeKey = escapeHtml(key);
    const btns = [1, 2, 3]
      .map((lv) => {
        const isActive = activeLevel === lv;
        const isLit = activeLevel > 0 && lv <= activeLevel;
        const label = escapeHtml(getFlagAriaLabel(lv, isActive));
        const classes = ['flag-level-btn', 'flag-level-btn-sm', `is-level-${lv}`];
        if (isLit) classes.push('is-lit');
        if (isActive) classes.push('is-active');
        const litAttr = isLit ? ` data-lit-level="${activeLevel}"` : '';
        return `
          <button
            type="button"
            class="${classes.join(' ')}"
            data-flag-key="${safeKey}"
            data-flag-level="${lv}"${litAttr}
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

  // =========================================================================
  // 敵モンスター ＆ ボスステージ（Task #5 / #13 / #25 / #26 / #30 / #31）
  // =========================================================================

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
    const st = getAppState();
    const streak = normalizeStreak((sess && sess.dungeonStreak) || (st && st.dungeonStreak));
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

  function renderBossHpBar(sess, isBoss) {
    const el = ensureElements();
    if (!el.quizBossHpWrap) return;
    if (!isBoss || !sess || !sess.bossMaxHp) {
      el.quizBossHpWrap.hidden = true;
      return;
    }
    const maxHp = Math.max(1, Number(sess.bossMaxHp) || getBossMaxHpDefault());
    const curHp = Math.max(0, Math.min(maxHp, Number(sess.bossHp) || 0));
    el.quizBossHpWrap.hidden = false;
    if (el.quizBossHpBars) {
      const segs = el.quizBossHpBars.querySelectorAll('.quiz-boss-hp-seg');
      segs.forEach((seg, idx) => {
        seg.classList.toggle('is-lost', idx >= curHp);
      });
    }
    if (el.quizBossHpText) {
      el.quizBossHpText.textContent = `BOSS HP ${curHp}/${maxHp}`;
    }
  }

  function renderEnemyStage(sess, isBoss) {
    const el = ensureElements();
    const hideEnemy = !sess || sess.studyMode === 'retry' || sess.recordHistory === false;
    enemyRenderGen += 1;
    const myGen = enemyRenderGen;

    if (el.quizCard) {
      el.quizCard.classList.toggle('is-boss-battle', Boolean(isBoss) && !hideEnemy);
    }
    if (!el.quizEnemyStage) return null;

    el.quizEnemyStage.classList.remove('is-hit', 'is-defeated', 'is-attacking');
    if (hideEnemy) {
      el.quizEnemyStage.hidden = true;
      el.quizEnemyStage.classList.remove('is-boss', 'is-mob');
      if (el.quizEnemyBadge) el.quizEnemyBadge.hidden = true;
      renderBossHpBar(sess, false);
      if (el.quizEnemyName) el.quizEnemyName.textContent = '';
      if (el.quizEnemyArt) el.quizEnemyArt.textContent = '';
      return null;
    }

    const monster = getOrPickQuestionMonster(sess, isBoss);
    el.quizEnemyStage.hidden = false;
    el.quizEnemyStage.classList.toggle('is-boss', Boolean(isBoss));
    el.quizEnemyStage.classList.toggle('is-mob', !isBoss);
    if (el.quizEnemyBadge) {
      el.quizEnemyBadge.hidden = !isBoss;
    }
    renderBossHpBar(sess, isBoss);
    if (el.quizEnemyName) {
      el.quizEnemyName.textContent = monster.name || '';
    }
    if (el.quizEnemyArt) {
      el.quizEnemyArt.textContent = '';
      if (monster.image && global.document && typeof global.document.createElement === 'function') {
        const img = global.document.createElement('img');
        img.src = monster.image;
        img.alt = monster.name || 'ボスモンスター';
        img.loading = 'eager';
        img.decoding = 'async';
        if (monster.svg) {
          img.onerror = () => {
            if (myGen !== enemyRenderGen) return;
            const currentEls = ensureElements();
            if (currentEls.quizEnemyArt) {
              currentEls.quizEnemyArt.innerHTML = monster.svg;
            }
          };
        }
        el.quizEnemyArt.appendChild(img);
      } else if (monster.svg) {
        el.quizEnemyArt.innerHTML = monster.svg;
      }
    }
    return monster;
  }

  function playEnemyReaction(isCorrect, isBossHit) {
    const el = ensureElements();
    if (!el.quizEnemyStage || el.quizEnemyStage.hidden) return;
    el.quizEnemyStage.classList.remove('is-hit', 'is-defeated', 'is-attacking');
    void el.quizEnemyStage.offsetWidth;
    if (isCorrect) {
      el.quizEnemyStage.classList.add(isBossHit ? 'is-hit' : 'is-defeated');
    } else {
      el.quizEnemyStage.classList.add('is-attacking');
    }
  }

  // =========================================================================
  // トースト・フラッシュ・アイテム演出タイマー・判定オーバーレイ
  // =========================================================================

  function showBossAppearOverlay(bossName) {
    const el = ensureElements();
    if (!el.bossAppearOverlay) return;
    bossAppearGen += 1;
    const myGen = bossAppearGen;
    if (bossAppearTimer !== null) {
      global.clearTimeout(bossAppearTimer);
      bossAppearTimer = null;
    }
    if (el.bossAppearName) el.bossAppearName.textContent = bossName || '';
    el.bossAppearOverlay.hidden = false;
    bossAppearTimer = global.setTimeout(() => {
      if (myGen !== bossAppearGen) return;
      bossAppearTimer = null;
      const cur = ensureElements();
      if (cur.bossAppearOverlay) cur.bossAppearOverlay.hidden = true;
    }, 1850);
  }

  function showEffectToast(message) {
    const el = ensureElements();
    if (!el.effectToast || !message) return;
    effectToastGen += 1;
    const myGen = effectToastGen;
    if (effectToastTimer !== null) {
      global.clearTimeout(effectToastTimer);
      effectToastTimer = null;
    }
    el.effectToast.textContent = message;
    el.effectToast.hidden = true;
    void el.effectToast.offsetWidth;
    el.effectToast.hidden = false;
    effectToastTimer = global.setTimeout(() => {
      if (myGen !== effectToastGen) return;
      effectToastTimer = null;
      const cur = ensureElements();
      if (cur.effectToast) cur.effectToast.hidden = true;
    }, 2650);
  }

  function showDropToast(dropResult) {
    const el = ensureElements();
    if (!el.dropToast || !dropResult || !dropResult.dropped || !dropResult.item) return;
    dropToastGen += 1;
    const myDropGen = dropToastGen;
    if (dropToastTimer !== null) {
      global.clearTimeout(dropToastTimer);
      dropToastTimer = null;
    }
    const item = dropResult.item;
    el.dropToast.classList.remove('is-common', 'is-uncommon', 'is-rare');
    el.dropToast.classList.add(`is-${item.rarity}`);
    if (el.dropToastKicker) {
      el.dropToastKicker.textContent =
        item.rarity === 'rare'
          ? '★ RARE DROP!! ★'
          : item.rarity === 'uncommon'
            ? '★★ UNCOMMON DROP!'
            : '★ ITEM DROP!';
    }
    if (el.dropToastIcon) el.dropToastIcon.textContent = item.icon;
    if (el.dropToastName) el.dropToastName.textContent = `${item.fullName} を入手！`;
    if (el.dropToastSub) {
      el.dropToastSub.textContent = `${item.shortDesc}（所持 ${dropResult.count}/${dropResult.maxStock}）`;
    }
    el.dropToast.hidden = true;
    void el.dropToast.offsetWidth;
    el.dropToast.hidden = false;

    if (item.rarity === 'rare' && el.rareFlashOverlay) {
      rareFlashGen += 1;
      const myFlashGen = rareFlashGen;
      if (rareFlashTimer !== null) {
        global.clearTimeout(rareFlashTimer);
        rareFlashTimer = null;
      }
      el.rareFlashOverlay.classList.remove('is-flashing');
      void el.rareFlashOverlay.offsetWidth;
      el.rareFlashOverlay.classList.add('is-flashing');
      rareFlashTimer = global.setTimeout(() => {
        if (myFlashGen !== rareFlashGen) return;
        rareFlashTimer = null;
        const cur = ensureElements();
        if (cur.rareFlashOverlay) cur.rareFlashOverlay.classList.remove('is-flashing');
      }, 780);
    }

    dropToastTimer = global.setTimeout(() => {
      if (myDropGen !== dropToastGen) return;
      dropToastTimer = null;
      const cur = ensureElements();
      if (cur.dropToast) cur.dropToast.hidden = true;
    }, 3150);
  }

  function showLevelUpToast(fromLv, toLv, newTitle, titleChanged) {
    const el = ensureElements();
    if (!el.levelupToast || !el.levelupToastText) return;
    const isTitleChanged = titleChanged === undefined ? true : Boolean(titleChanged);
    levelUpGen += 1;
    const myGen = levelUpGen;
    if (levelUpTimer !== null) {
      global.clearTimeout(levelUpTimer);
      levelUpTimer = null;
    }
    const storage = getStorage();
    const pName = storage ? storage.getDisplayPlayerName() : '名もなき見習い';
    el.levelupToastText.textContent = `${pName}：Lv.${fromLv} → Lv.${toLv}`;
    if (el.levelupToastTitle) {
      const prefix = isTitleChanged ? '新称号' : '現在の称号';
      el.levelupToastTitle.textContent = newTitle ? `${prefix}「${newTitle}」` : '';
    }
    el.levelupToast.hidden = true;
    void el.levelupToast.offsetWidth;
    el.levelupToast.hidden = false;
    levelUpTimer = global.setTimeout(() => {
      if (myGen !== levelUpGen) return;
      levelUpTimer = null;
      const cur = ensureElements();
      if (cur.levelupToast) cur.levelupToast.hidden = true;
    }, 3450);
  }

  function clearQuestionItemTimers() {
    deleteHalfGen += 1;
    hintFlashGen += 1;
    if (deleteHalfTimer !== null) {
      global.clearTimeout(deleteHalfTimer);
      deleteHalfTimer = null;
    }
    if (hintFlashTimer !== null) {
      global.clearTimeout(hintFlashTimer);
      hintFlashTimer = null;
    }
    const el = ensureElements();
    if (el.hintFlashPopup) {
      el.hintFlashPopup.hidden = true;
    }
  }

  function clearTransientQuizEffects() {
    clearQuestionItemTimers();
    bossAppearGen += 1;
    if (bossAppearTimer !== null) {
      global.clearTimeout(bossAppearTimer);
      bossAppearTimer = null;
    }
    judgeGen += 1;
    if (judgeTimer !== null) {
      global.clearTimeout(judgeTimer);
      judgeTimer = null;
    }
    const el = ensureElements();
    if (el.bossAppearOverlay) {
      el.bossAppearOverlay.hidden = true;
    }
    if (el.judgeOverlay) {
      el.judgeOverlay.classList.remove('is-visible', 'is-correct', 'is-wrong');
    }
  }

  function showGrimoireFlashPopup(hintText) {
    const el = ensureElements();
    if (!el.hintFlashPopup || !el.hintFlashBody) return;
    clearQuestionItemTimers();
    const myGen = hintFlashGen;
    el.hintFlashBody.textContent = hintText;
    if (el.hintFlashBarFill) {
      el.hintFlashBarFill.classList.remove('is-draining');
      void el.hintFlashBarFill.offsetWidth;
      el.hintFlashBarFill.classList.add('is-draining');
    }
    el.hintFlashPopup.hidden = false;

    hintFlashTimer = global.setTimeout(() => {
      if (myGen !== hintFlashGen) return;
      hintFlashTimer = null;
      const cur = ensureElements();
      if (cur.hintFlashPopup) cur.hintFlashPopup.hidden = true;
    }, 5000);
  }

  function scheduleDeleteHalfReset(buttons, ms) {
    deleteHalfGen += 1;
    const myGen = deleteHalfGen;
    if (deleteHalfTimer !== null) {
      global.clearTimeout(deleteHalfTimer);
      deleteHalfTimer = null;
    }
    const delay = typeof ms === 'number' && ms >= 0 ? ms : 1000;
    const list = Array.isArray(buttons) ? buttons : [];
    deleteHalfTimer = global.setTimeout(() => {
      if (myGen !== deleteHalfGen) return;
      deleteHalfTimer = null;
      list.forEach((btn) => {
        if (btn && btn.classList) btn.classList.remove('is-flash-eliminated');
      });
    }, delay);
  }

  function renderJudgeBadge(badgeEl, isCorrect, feedbackMeta) {
    if (!badgeEl) return;
    const expInfo = feedbackMeta && feedbackMeta.expInfo;
    const dmgInfo = feedbackMeta && feedbackMeta.dmgInfo;
    const hpResult = feedbackMeta && feedbackMeta.hpResult;
    const blockedByAegis = Boolean(feedbackMeta && feedbackMeta.blockedByAegis);
    const isBossHit = Boolean(feedbackMeta && feedbackMeta.isBossHit);
    const bossHp = feedbackMeta && typeof feedbackMeta.bossHp === 'number' ? feedbackMeta.bossHp : 0;
    const bossMaxHp =
      feedbackMeta && typeof feedbackMeta.bossMaxHp === 'number'
        ? feedbackMeta.bossMaxHp
        : getBossMaxHpDefault();

    badgeEl.classList.remove('has-bonus', 'is-damage', 'is-blocked');
    if (isCorrect && isBossHit) {
      badgeEl.textContent = `⚔️ BOSSにダメージ！（残り ${bossHp}/${bossMaxHp}）`;
      badgeEl.hidden = false;
    } else if (isCorrect && expInfo && expInfo.total > 0) {
      const tags = [];
      if (expInfo.weakBonus > 0) tags.push(`苦手克服 +${expInfo.weakBonus}`);
      if (expInfo.streakBonus > 0) tags.push(`連戦 +${expInfo.streakBonus}`);
      if (expInfo.bossApplied) tags.push('👑BOSS撃破×2!');
      if (expInfo.overdriveApplied) tags.push('EXP×2!');
      badgeEl.textContent =
        tags.length > 0 ? `+${expInfo.total} EXP（${tags.join('・')}）` : `+${expInfo.total} EXP`;
      badgeEl.classList.toggle(
        'has-bonus',
        expInfo.weakBonus > 0 ||
          expInfo.streakBonus > 0 ||
          Boolean(expInfo.overdriveApplied) ||
          Boolean(expInfo.bossApplied)
      );
      badgeEl.hidden = false;
    } else if (!isCorrect && blockedByAegis) {
      badgeEl.textContent = '🛡️ 結界でダメージ無効！';
      badgeEl.classList.add('is-blocked');
      badgeEl.hidden = false;
    } else if (!isCorrect && dmgInfo) {
      const critText = dmgInfo.damage >= 3 ? '（大ダメージ！）' : '';
      const reviveText = hpResult && hpResult.revived ? ' → 街へ帰還！' : '';
      badgeEl.textContent = `-${dmgInfo.damage} HP${critText}${reviveText}`;
      badgeEl.classList.add('is-damage');
      badgeEl.hidden = false;
    } else {
      badgeEl.hidden = true;
    }
  }

  function triggerJudgeEffect(isCorrect, feedbackMeta) {
    const el = ensureElements();
    const dmgInfo = feedbackMeta && feedbackMeta.dmgInfo;
    const blockedByAegis = Boolean(feedbackMeta && feedbackMeta.blockedByAegis);

    if (isCorrect) {
      callAudio('playCorrectSound');
    } else if (blockedByAegis) {
      callAudio('playShieldBlockSound');
    } else {
      callAudio('playDamageSound', Boolean(dmgInfo && dmgInfo.damage >= 3));
    }

    if (el.judgeOverlay && el.judgeMark) {
      judgeGen += 1;
      const myGen = judgeGen;
      if (judgeTimer !== null) {
        global.clearTimeout(judgeTimer);
        judgeTimer = null;
      }
      el.judgeOverlay.classList.remove('is-visible', 'is-correct', 'is-wrong');
      void el.judgeOverlay.offsetWidth;

      if (isCorrect) {
        el.judgeMark.innerHTML =
          '<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round"><circle cx="50" cy="50" r="36"/></svg>';
        el.judgeOverlay.classList.add('is-correct', 'is-visible');
      } else {
        el.judgeMark.innerHTML =
          '<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round"><line x1="22" y1="22" x2="78" y2="78"/><line x1="78" y1="22" x2="22" y2="78"/></svg>';
        el.judgeOverlay.classList.add('is-wrong', 'is-visible');
      }

      renderJudgeBadge(el.judgeExpBadge, isCorrect, feedbackMeta);

      judgeTimer = global.setTimeout(() => {
        if (myGen !== judgeGen) return;
        judgeTimer = null;
        const cur = ensureElements();
        if (cur.judgeOverlay) cur.judgeOverlay.classList.remove('is-visible');
      }, 880);
    }

    if (el.quizCard) {
      el.quizCard.classList.remove('is-shaking', 'is-correct-pop');
      void el.quizCard.offsetWidth;
      el.quizCard.classList.add(isCorrect ? 'is-correct-pop' : 'is-shaking');
    }
  }

  // =========================================================================
  // ピンチ演出（Task #40）・復活オーバーレイ（#6/#22/#38）・ヘルプモーダル（#3）
  // =========================================================================

  function syncLowHpEffect() {
    const el = ensureElements();
    const st = getAppState();
    const storage = getStorage();
    let level = 'none';
    if (st && st.view === 'quiz' && st.session) {
      if (st.pendingTownReturn) {
        level = 'ko';
      } else {
        const hp = storage ? storage.getHp() : 10;
        if (hp === 1) {
          level = 'critical';
        } else if (hp === 2 || hp === 3) {
          level = 'warn';
        }
      }
    }
    if (el.lowHpVignette) {
      el.lowHpVignette.hidden = level === 'none';
      el.lowHpVignette.classList.toggle('is-warn', level === 'warn');
      el.lowHpVignette.classList.toggle('is-critical', level === 'critical' || level === 'ko');
      el.lowHpVignette.classList.toggle('is-ko', level === 'ko');
    }
    if (el.quizLowHpBadge) {
      el.quizLowHpBadge.hidden = level === 'none';
      el.quizLowHpBadge.textContent = level === 'ko' ? '⚠️ 力尽き…' : '⚠️ ピンチ！';
      el.quizLowHpBadge.classList.toggle('is-critical', level === 'critical' || level === 'ko');
    }
  }

  function isReviveOverlayOpen() {
    const el = ensureElements();
    return Boolean(el.reviveOverlay && !el.reviveOverlay.hidden);
  }

  function showReviveOverlay(penaltyRes, lostStreak, options) {
    notifyHook('onCancelAutoSpeech');
    const el = ensureElements();
    if (!el.reviveOverlay) return;
    if (el.revivePenaltyText) {
      const lost = penaltyRes ? penaltyRes.lost : 0;
      const lvText =
        penaltyRes && penaltyRes.leveledDown
          ? `（Lv.${penaltyRes.before.level} → Lv.${penaltyRes.after.level}）`
          : '';
      const streakText =
        lostStreak && lostStreak >= 2 ? ` ／ 連戦リセット（${lostStreak}連戦 → 1）` : '';
      el.revivePenaltyText.textContent = `復活の代償：累計 EXP -${lost}${lvText}${streakText}`;
    }
    el.reviveOverlay.hidden = false;
    callAudio('playReviveSound');
    if (
      options &&
      options.focusContinue &&
      el.reviveContinueBtn &&
      typeof el.reviveContinueBtn.focus === 'function'
    ) {
      el.reviveContinueBtn.focus();
    }
  }

  function closeReviveOverlay() {
    const el = ensureElements();
    if (el.reviveOverlay) el.reviveOverlay.hidden = true;
    const st = getAppState();
    if (st && st.pendingTownReturn) {
      if (typeof hooks.onReviveClosed === 'function') {
        hooks.onReviveClosed();
      } else {
        st.pendingTownReturn = false;
        st.pendingReviveInfo = null;
        st.recordsReturnView = 'setup';
        st.session = null;
      }
      showEffectToast('🏠 力尽きたため街へ帰還し、HPが全回復した！');
    }
  }

  function openHelpModal() {
    const el = ensureElements();
    if (el.helpModal) el.helpModal.hidden = false;
  }

  function closeHelpModal() {
    const el = ensureElements();
    if (el.helpModal) el.helpModal.hidden = true;
  }

  function hasOpenOverlay() {
    const el = ensureElements();
    return Boolean(
      (el.reviveOverlay && !el.reviveOverlay.hidden) || (el.helpModal && !el.helpModal.hidden)
    );
  }

  function handleEscapeKey() {
    const el = ensureElements();
    let handled = false;
    if (el.helpModal && !el.helpModal.hidden) {
      closeHelpModal();
      handled = true;
    }
    if (el.reviveOverlay && !el.reviveOverlay.hidden) {
      closeReviveOverlay();
      handled = true;
    }
    return handled;
  }

  // =========================================================================
  // イベント登録 ＆ 初期化
  // =========================================================================

  function bindEvents() {
    if (listenersBound) return;
    listenersBound = true;
    const el = ensureElements();
    if (el.helpOpenBtn) {
      el.helpOpenBtn.addEventListener('click', openHelpModal);
    }
    if (el.helpCloseBtn) {
      el.helpCloseBtn.addEventListener('click', closeHelpModal);
    }
    if (el.helpModal) {
      el.helpModal.addEventListener('click', (e) => {
        if (e && e.target === el.helpModal) closeHelpModal();
      });
    }
    if (el.reviveContinueBtn) {
      el.reviveContinueBtn.addEventListener('click', closeReviveOverlay);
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

  global.EigoEffectsUI = {
    FLAG_COLOR_META,
    BOSS_PROFILES,
    init,
    escapeHtml,
    renderHeartsHtml,
    renderHpInto,
    renderHistoryStripHtml,
    getStatusLabel,
    getFlagAriaLabel,
    renderFlagGroupHtml,
    getBossProfile,
    getOrPickQuestionMonster,
    renderBossHpBar,
    renderEnemyStage,
    playEnemyReaction,
    showBossAppearOverlay,
    showEffectToast,
    showDropToast,
    showLevelUpToast,
    showGrimoireFlashPopup,
    scheduleDeleteHalfReset,
    clearQuestionItemTimers,
    clearTransientQuizEffects,
    triggerJudgeEffect,
    syncLowHpEffect,
    isReviveOverlayOpen,
    showReviveOverlay,
    closeReviveOverlay,
    openHelpModal,
    closeHelpModal,
    hasOpenOverlay,
    handleEscapeKey,
  };
})(window);
