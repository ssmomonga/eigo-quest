/**
 * Eigo Quest — 学習履歴・設定の永続化（localStorage）
 *
 * 各問題（itemId × 出題パターン）ごとに、過去10回分の正誤（boolean[]）を保存します。
 */
(function (global) {
  'use strict';

  const HISTORY_STORAGE_KEY = 'eigo_quest_history_v1';
  const FLAGS_STORAGE_KEY = 'eigo_quest_flags_v1';
  const SETTINGS_STORAGE_KEY = 'eigo_quest_settings_v1';
  const MAX_HISTORY_LENGTH = 10;
  const WEAK_ACCURACY_THRESHOLD = 0.7; // 70%未満を苦手と判定

  let historyCache = null;
  let flagsCache = null;
  const changeListeners = new Set();
  let suppressChangeEvents = false;
  const LOCAL_ONLY_SETTINGS_KEYS = new Set(['soundEnabled', 'theme']);
  const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const VALID_THEMES = new Set(['system', 'light', 'dark']);
  const FLAG_LEVELS = Object.freeze([0, 1, 2, 3]);
  const DEFAULT_FLAG_LEVEL = 3;
  const FLAG_LABELS = Object.freeze({
    0: 'フラグなし',
    1: 'フラグ1',
    2: 'フラグ2',
    3: 'フラグ3',
  });
  let lastCloudSettingsJson = null;

  function onChange(listener) {
    if (typeof listener !== 'function') return function () {};
    changeListeners.add(listener);
    return function unsubscribe() {
      changeListeners.delete(listener);
    };
  }

  function notifyChange(reason) {
    if (suppressChangeEvents) return;
    changeListeners.forEach((fn) => {
      try {
        fn(reason || 'update');
      } catch (_err) {
        // ignore listener errors
      }
    });
  }

  function notifyExternalChange(reason) {
    notifyChange(reason || 'external');
  }

  function stripLocalOnlySettings(settings) {
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return null;
    const copy = {};
    Object.keys(settings)
      .sort()
      .forEach((key) => {
        if (LOCAL_ONLY_SETTINGS_KEYS.has(key) || UNSAFE_OBJECT_KEYS.has(key)) return;
        copy[key] = settings[key];
      });
    return copy;
  }

  function toCloudSettingsJson(settings) {
    const stripped = stripLocalOnlySettings(settings);
    return stripped ? JSON.stringify(stripped) : null;
  }

  function loadHistoryMap() {
    if (historyCache) return historyCache;
    try {
      const raw = global.localStorage.getItem(HISTORY_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      historyCache = parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_err) {
      historyCache = {};
    }
    return historyCache;
  }

  function normalizeFlagLevel(val) {
    return typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 3
      ? val
      : DEFAULT_FLAG_LEVEL;
  }

  function sanitizeFlagsMap(rawMap) {
    const clean = {};
    if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return clean;
    Object.keys(rawMap).forEach((key) => {
      if (UNSAFE_OBJECT_KEYS.has(key)) return;
      clean[key] = normalizeFlagLevel(rawMap[key]);
    });
    return clean;
  }

  function loadFlagsMap() {
    if (flagsCache) return flagsCache;
    try {
      const raw = global.localStorage.getItem(FLAGS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      flagsCache = sanitizeFlagsMap(parsed);
    } catch (_err) {
      flagsCache = {};
    }
    return flagsCache;
  }

  function persistFlagsMap() {
    try {
      global.localStorage.setItem(FLAGS_STORAGE_KEY, JSON.stringify(flagsCache || {}));
    } catch (_err) {
      // ignore
    }
    notifyChange('flags');
  }

  function persistHistoryMap() {
    try {
      global.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(historyCache || {}));
    } catch (_err) {
      // localStorage が無効・容量超過の場合はメモリ上で継続
    }
    notifyChange('history');
  }

  function makeQuestionKey(itemId, pattern) {
    return `${itemId}::${pattern}`;
  }

  function getHistory(key) {
    const map = loadHistoryMap();
    const list = map[key];
    return Array.isArray(list) ? list.slice(-MAX_HISTORY_LENGTH) : [];
  }

  function recordResult(key, isCorrect) {
    const map = loadHistoryMap();
    const current = Array.isArray(map[key]) ? map[key].slice() : [];
    current.push(Boolean(isCorrect));
    const trimmed = current.slice(-MAX_HISTORY_LENGTH);
    map[key] = trimmed;
    persistHistoryMap();
    return trimmed;
  }

  function overrideLastResult(key, isCorrect) {
    const map = loadHistoryMap();
    const current = Array.isArray(map[key]) ? map[key].slice() : [];
    if (current.length === 0) {
      return recordResult(key, isCorrect);
    }
    current[current.length - 1] = Boolean(isCorrect);
    map[key] = current;
    persistHistoryMap();
    return current;
  }

  function getStats(key) {
    const history = getHistory(key);
    const attempts = history.length;
    if (attempts === 0) {
      return {
        history: [],
        attempts: 0,
        correctCount: 0,
        accuracy: null,
        lastResult: null,
        isWeak: false,
        status: 'unattempted',
      };
    }

    const correctCount = history.filter(Boolean).length;
    const accuracy = correctCount / attempts;
    const lastResult = history[attempts - 1];
    const isWeak = accuracy < WEAK_ACCURACY_THRESHOLD || lastResult === false;

    let status = 'learning';
    if (isWeak) {
      status = 'weak';
    } else if (attempts >= 3 && accuracy >= 0.8 && lastResult === true) {
      status = 'mastered';
    }

    return {
      history,
      attempts,
      correctCount,
      accuracy,
      lastResult,
      isWeak,
      status,
    };
  }

  function clearAllHistory() {
    historyCache = {};
    try {
      global.localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch (_err) {
      // ignore
    }
    notifyChange('history');
  }

  function loadSettings() {
    try {
      const raw = global.localStorage.getItem(SETTINGS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (lastCloudSettingsJson === null && parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        lastCloudSettingsJson = toCloudSettingsJson(parsed);
      }
      return parsed;
    } catch (_err) {
      return null;
    }
  }

  function saveSettings(settings) {
    try {
      global.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch (_err) {
      // ignore
    }
    // 効果音ON/OFF・テーマ設定のみの変更ではクラウド同期を発火しない
    const nextJson = toCloudSettingsJson(settings);
    if (nextJson !== lastCloudSettingsJson) {
      lastCloudSettingsJson = nextJson;
      notifyChange('settings');
    }
  }

  function getFlagLevel(key) {
    if (typeof key !== 'string' || !key || UNSAFE_OBJECT_KEYS.has(key)) {
      return DEFAULT_FLAG_LEVEL;
    }
    const map = loadFlagsMap();
    return Object.prototype.hasOwnProperty.call(map, key)
      ? normalizeFlagLevel(map[key])
      : DEFAULT_FLAG_LEVEL;
  }

  function setFlagLevel(key, level) {
    if (typeof key !== 'string' || !key || UNSAFE_OBJECT_KEYS.has(key)) {
      return DEFAULT_FLAG_LEVEL;
    }
    const next = normalizeFlagLevel(level);
    const map = loadFlagsMap();
    map[key] = next;
    persistFlagsMap();
    return next;
  }

  function toggleFlagLevel(key, targetLevel) {
    if (typeof key !== 'string' || !key || UNSAFE_OBJECT_KEYS.has(key)) {
      return DEFAULT_FLAG_LEVEL;
    }
    const target = normalizeFlagLevel(targetLevel);
    if (target === 0) {
      return setFlagLevel(key, 0);
    }
    const current = getFlagLevel(key);
    return setFlagLevel(key, current === target ? 0 : target);
  }

  function normalizeIncludedFlagLevels(settings) {
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
      return FLAG_LEVELS.slice();
    }
    if (Object.prototype.hasOwnProperty.call(settings, 'includedFlagLevels')) {
      const raw = settings.includedFlagLevels;
      if (!Array.isArray(raw)) {
        return FLAG_LEVELS.slice();
      }
      if (raw.length === 0) {
        return [];
      }
      const validSet = new Set();
      raw.forEach((v) => {
        if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 3) {
          validSet.add(v);
        }
      });
      if (validSet.size === 0) {
        return FLAG_LEVELS.slice();
      }
      return FLAG_LEVELS.filter((lv) => validSet.has(lv));
    }
    const hasLegacyFlagged = Object.prototype.hasOwnProperty.call(settings, 'includeFlagged');
    const hasLegacyUnflagged = Object.prototype.hasOwnProperty.call(settings, 'includeUnflagged');
    if (hasLegacyFlagged || hasLegacyUnflagged) {
      const incUnflagged = hasLegacyUnflagged ? Boolean(settings.includeUnflagged) : true;
      const incFlagged = hasLegacyFlagged ? Boolean(settings.includeFlagged) : true;
      const next = [];
      if (incUnflagged) next.push(0);
      if (incFlagged) next.push(1, 2, 3);
      return next;
    }
    return FLAG_LEVELS.slice();
  }

  function matchesFlagFilter(level, filterValue) {
    const lv = normalizeFlagLevel(level);
    const fv = filterValue === undefined || filterValue === null ? 'all' : String(filterValue);
    if (fv === 'all') return true;
    if (fv === 'any' || fv === 'flagged') return lv >= 1;
    if (fv === '0' || fv === 'unflagged') return lv === 0;
    if (fv === '1' || fv === '2' || fv === '3') return lv === Number(fv);
    return true;
  }

  function isFlagged(key) {
    return getFlagLevel(key) > 0;
  }

  function setFlag(key, flagged) {
    return setFlagLevel(key, flagged ? DEFAULT_FLAG_LEVEL : 0) > 0;
  }

  function toggleFlag(key) {
    return setFlagLevel(key, isFlagged(key) ? 0 : DEFAULT_FLAG_LEVEL) > 0;
  }

  const EXP_STORAGE_KEY = 'eigo_quest_xp_v1';
  // Lv 1〜50 の累計必要経験値（index 0 = Lv1, index 49 = Lv50 / 1セット3分・約50時間基準・案B）
  const LEVEL_THRESHOLDS = [
    0, 20, 50, 90, 140, 200, 280, 380, 500, 650,
    820, 1010, 1220, 1450, 1700, 1980, 2290, 2630, 3000, 3400,
    3850, 4350, 4900, 5500, 6150, 6850, 7600, 8400, 9250, 10150,
    11100, 12100, 13150, 14250, 15400, 16600, 17850, 19150, 20500, 21900,
    23400, 25000, 26700, 28500, 30400, 32400, 34500, 36800, 39300, 42000,
  ];
  // 5の倍数レベルごとに変化する全11段階の称号（Math.floor(level / 5) で参照）
  const LEVEL_TITLES = [
    'スペル『ハロー』すら噛む無力な民', // Lv.1〜4
    'ノリと勘で禁呪を紡ぐ見習い術師', // Lv.5〜9
    'be動詞の呪いで魔力が暴走する初心者', // Lv.10〜14
    '終止の印（ピリオド）を毎回忘れるうっかり魔術師', // Lv.15〜19
    '『三単現のs』を8割封印し忘れる呪術師', // Lv.20〜24
    '少しエイゴが扱えて右腕がうずき始めた中堅', // Lv.25〜29
    'テスト前夜の闇にのみ覚醒するエイゴ魔導士', // Lv.30〜34
    '魔導書（辞書）なしでエイゴを放つ危険因子', // Lv.35〜39
    'エイゴのスペルを無限連射する詠唱狂（チャントマスター）', // Lv.40〜44
    '禁呪『エイゴ』を統べる異界の絶対魔王', // Lv.45〜49
    'すべてのエイゴを完全支配せし伝説の創造神', // Lv.50
  ];
  let expCache = null;

  function getTotalExp() {
    if (expCache !== null) return expCache;
    try {
      const raw = global.localStorage.getItem(EXP_STORAGE_KEY);
      const num = raw ? Number(raw) : 0;
      expCache = Number.isFinite(num) && num >= 0 ? Math.floor(num) : 0;
    } catch (_err) {
      expCache = 0;
    }
    return expCache;
  }

  function persistExp(val) {
    expCache = Math.max(0, Math.floor(Number(val) || 0));
    try {
      global.localStorage.setItem(EXP_STORAGE_KEY, String(expCache));
    } catch (_err) {
      // ignore
    }
    notifyChange('exp');
  }

  function getLevelInfo(expValue) {
    const totalExp = expValue !== undefined ? Math.max(0, Math.floor(expValue)) : getTotalExp();
    const maxLevel = LEVEL_THRESHOLDS.length;
    let level = 1;
    for (let i = maxLevel - 1; i >= 0; i -= 1) {
      if (totalExp >= LEVEL_THRESHOLDS[i]) {
        level = i + 1;
        break;
      }
    }
    const isMax = level >= maxLevel;
    const currentFloor = LEVEL_THRESHOLDS[level - 1];
    const nextCeiling = isMax ? LEVEL_THRESHOLDS[maxLevel - 1] : LEVEL_THRESHOLDS[level];
    const expIntoLevel = totalExp - currentFloor;
    const expNeededForNext = isMax ? 0 : nextCeiling - currentFloor;
    const expToNext = isMax ? 0 : Math.max(0, nextCeiling - totalExp);
    const progressPct = isMax
      ? 100
      : Math.min(100, Math.max(0, Math.round((expIntoLevel / expNeededForNext) * 100)));
    const titleIndex = Math.min(LEVEL_TITLES.length - 1, Math.floor(level / 5));
    const title = LEVEL_TITLES[titleIndex] || LEVEL_TITLES[0];

    return {
      level,
      maxLevel,
      title,
      titleIndex,
      totalExp,
      currentFloor,
      nextCeiling,
      expIntoLevel,
      expNeededForNext,
      expToNext,
      progressPct,
      isMax,
    };
  }

  function addExp(amount) {
    const delta = Math.max(0, Math.floor(Number(amount) || 0));
    const before = getLevelInfo(getTotalExp());
    persistExp(before.totalExp + delta);
    const after = getLevelInfo(getTotalExp());
    return {
      gained: delta,
      before,
      after,
      leveledUp: after.level > before.level,
    };
  }

  function deductExp(amount) {
    const delta = Math.max(0, Math.floor(Number(amount) || 0));
    const before = getLevelInfo(getTotalExp());
    const nextExp = Math.max(0, before.totalExp - delta);
    const lost = before.totalExp - nextExp;
    persistExp(nextExp);
    const after = getLevelInfo(getTotalExp());
    return {
      lost,
      before,
      after,
      leveledDown: after.level < before.level,
    };
  }

  const HP_STORAGE_KEY = 'eigo_quest_hp_v1';
  const MAX_HP = 10;
  let hpCache = null;

  function getHp() {
    if (hpCache !== null) return hpCache;
    try {
      const raw = global.localStorage.getItem(HP_STORAGE_KEY);
      if (raw === null) {
        hpCache = MAX_HP;
      } else {
        const num = Number(raw);
        hpCache = Number.isFinite(num) ? Math.min(MAX_HP, Math.max(0, Math.floor(num))) : MAX_HP;
      }
    } catch (_err) {
      hpCache = MAX_HP;
    }
    return hpCache;
  }

  function persistHp(val) {
    hpCache = Math.min(MAX_HP, Math.max(0, Math.floor(Number(val) || 0)));
    try {
      global.localStorage.setItem(HP_STORAGE_KEY, String(hpCache));
    } catch (_err) {
      // ignore
    }
    notifyChange('hp');
    return hpCache;
  }

  function resetHp() {
    return persistHp(MAX_HP);
  }

  function healHp(amount) {
    const before = getHp();
    const delta = Math.max(0, Math.floor(Number(amount) || 0));
    const after = persistHp(Math.min(MAX_HP, before + delta));
    return {
      before,
      after,
      healed: after - before,
      maxHp: MAX_HP,
    };
  }

  function applyDamage(amount) {
    const dmg = Math.max(1, Math.min(3, Math.floor(Number(amount) || 1)));
    const before = getHp();
    const rawAfter = Math.max(0, before - dmg);
    const revived = rawAfter <= 0;
    const after = revived ? persistHp(MAX_HP) : persistHp(rawAfter);
    return {
      damage: dmg,
      before,
      after,
      revived,
      maxHp: MAX_HP,
    };
  }

  const ITEMS_STORAGE_KEY = 'eigo_quest_items_v1';
  const MAX_ITEM_STOCK = 3;

  // 全8種・3カテゴリ・合計ドロップ率 20.0%（コモン 3.25%×4 / アンコモン 2.0%×3 / レア 1.0%×1）
  const ITEM_DEFS = [
    {
      id: 'delete_half',
      category: 'rewrite',
      rarity: 'common',
      icon: '👁️',
      kanjiName: '刹那の二択眼',
      kanaName: 'デリート・ハーフ',
      fullName: '刹那の二択眼《デリート・ハーフ》',
      shortDesc: '不正解2択を1秒グレーアウト',
      dropRate: 0.0325,
    },
    {
      id: 'grimoire_flash',
      category: 'rewrite',
      rarity: 'common',
      icon: '📜',
      kanjiName: '禁書の一閃',
      kanaName: 'グリモワ・フラッシュ',
      fullName: '禁書の一閃《グリモワ・フラッシュ》',
      shortDesc: 'ヒントを5秒ポップアップ',
      dropRate: 0.0325,
    },
    {
      id: 'spell_rewrite',
      category: 'rewrite',
      rarity: 'common',
      icon: '📖',
      kanjiName: 'スペル改変の禁書',
      kanaName: 'スペル・リライト',
      fullName: 'スペル改変の禁書《スペル・リライト》',
      shortDesc: '文字入力→4択に変換',
      dropRate: 0.0325,
    },
    {
      id: 'heal_drop',
      category: 'heal',
      rarity: 'common',
      icon: '🧪',
      kanjiName: '蒼き生命の雫',
      kanaName: 'ヒール・ドロップ',
      fullName: '蒼き生命の雫《ヒール・ドロップ》',
      shortDesc: 'HPを+3回復',
      dropRate: 0.0325,
    },
    {
      id: 'genesis_elixir',
      category: 'heal',
      rarity: 'rare',
      icon: '✨',
      kanjiName: '創世の完全秘薬',
      kanaName: 'ジェネシス・エリクサー',
      fullName: '創世の完全秘薬《ジェネシス・エリクサー》',
      shortDesc: 'HPをMAXまで全回復',
      dropRate: 0.01,
    },
    {
      id: 'dark_warp',
      category: 'special',
      rarity: 'uncommon',
      icon: '🌀',
      kanjiName: '漆黒の次元転移',
      kanaName: 'ダーク・ワープ',
      fullName: '漆黒の次元転移《ダーク・ワープ》',
      shortDesc: 'ノーダメージでスキップ',
      dropRate: 0.02,
    },
    {
      id: 'overdrive',
      category: 'special',
      rarity: 'uncommon',
      icon: '🔥',
      kanjiName: '限界突破の魔薬',
      kanaName: 'オーバードライブ',
      fullName: '限界突破の魔薬《オーバードライブ》',
      shortDesc: 'EXP2倍（2問＋70%継続）',
      dropRate: 0.02,
    },
    {
      id: 'dark_aegis',
      category: 'special',
      rarity: 'uncommon',
      icon: '🛡️',
      kanjiName: '漆黒の絶対結界',
      kanaName: 'ダーク・イージス',
      fullName: '漆黒の絶対結界《ダーク・イージス》',
      shortDesc: 'ダメージ0（2問＋70%継続）',
      dropRate: 0.02,
    },
  ];

  const ITEM_MAP = ITEM_DEFS.reduce((acc, item) => {
    acc[item.id] = item;
    return acc;
  }, {});

  let itemsCache = null;

  function loadItemsMap() {
    if (itemsCache !== null) return itemsCache;
    const base = {};
    for (const def of ITEM_DEFS) base[def.id] = 0;
    try {
      const raw = global.localStorage.getItem(ITEMS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          for (const def of ITEM_DEFS) {
            const n = Number(parsed[def.id]);
            if (Number.isFinite(n) && n >= 0) {
              base[def.id] = Math.min(MAX_ITEM_STOCK, Math.floor(n));
            }
          }
        }
      }
    } catch (_err) {
      // ignore
    }
    itemsCache = base;
    return itemsCache;
  }

  function persistItemsMap() {
    try {
      global.localStorage.setItem(ITEMS_STORAGE_KEY, JSON.stringify(itemsCache || {}));
    } catch (_err) {
      // ignore
    }
    notifyChange('items');
  }

  function getItems() {
    return { ...loadItemsMap() };
  }

  function getItemCount(id) {
    const map = loadItemsMap();
    return map[id] || 0;
  }

  function addItem(id, delta = 1) {
    if (!ITEM_MAP[id]) return 0;
    const map = loadItemsMap();
    const cur = map[id] || 0;
    const next = Math.min(MAX_ITEM_STOCK, Math.max(0, cur + Math.floor(Number(delta) || 0)));
    map[id] = next;
    persistItemsMap();
    return next;
  }

  function consumeItem(id) {
    if (!ITEM_MAP[id]) return false;
    const map = loadItemsMap();
    const cur = map[id] || 0;
    if (cur <= 0) return false;
    map[id] = cur - 1;
    persistItemsMap();
    return true;
  }

  function resetItems() {
    const base = {};
    for (const def of ITEM_DEFS) base[def.id] = 0;
    itemsCache = base;
    try {
      global.localStorage.removeItem(ITEMS_STORAGE_KEY);
    } catch (_err) {
      // ignore
    }
    notifyChange('items');
    return { ...itemsCache };
  }

  function rollItemDrop(randomFn) {
    const r = typeof randomFn === 'function' ? randomFn() : Math.random();
    let acc = 0;
    let picked = null;
    for (const def of ITEM_DEFS) {
      acc += def.dropRate;
      if (r < acc) {
        picked = def;
        break;
      }
    }
    if (!picked) {
      return { dropped: false, item: null, count: 0, maxStock: MAX_ITEM_STOCK };
    }
    // 所持上限（3個）に達している場合はドロップしない（他アイテムへの再配分もしない）
    const cur = getItemCount(picked.id);
    if (cur >= MAX_ITEM_STOCK) {
      return { dropped: false, capped: true, item: picked, count: cur, maxStock: MAX_ITEM_STOCK };
    }
    const next = addItem(picked.id, 1);
    return { dropped: true, item: picked, count: next, maxStock: MAX_ITEM_STOCK };
  }

  const AUTOSAVE_STORAGE_KEY = 'eigo_quest_autosave_v1';

  function saveAutosave(payload) {
    if (!payload) return;
    try {
      global.localStorage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(payload));
    } catch (_err) {
      // ignore
    }
    notifyChange('autosave');
  }

  function loadAutosave() {
    try {
      const raw = global.localStorage.getItem(AUTOSAVE_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_err) {
      return null;
    }
  }

  function clearAutosave() {
    try {
      global.localStorage.removeItem(AUTOSAVE_STORAGE_KEY);
    } catch (_err) {
      // ignore
    }
    notifyChange('autosave');
  }

  const PLAYER_NAME_STORAGE_KEY = 'eigo_quest_player_name_v1';
  const RANKING_KEY_STORAGE_KEY = 'eigo_quest_ranking_key_v1';
  const DEFAULT_PLAYER_NAME = '名もなき見習い';
  const PLAYER_NAME_MAX_LENGTH = 12;
  const RANKING_KEY_REGEX = /^[a-zA-Z0-9_-]{16,64}$/;
  const CONTROL_AND_INVISIBLE_CHARS_REGEX = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD\u034F\u180E]/g;
  const PLAYER_NAME_NG_PATTERNS = [
    /[@＠]/,
    /https?:\/\/|www\./i,
    /\d{10,}/,
    /0\d{1,3}-\d{2,4}-\d{3,4}/,
    /死ね|しね|シネ|ばか|バカ|あほ|アホ|くそ|クソ|ころす|殺す/i,
    /\b(?:fuck|shit|bitch|asshole|cunt)\b/i,
  ];
  let playerNameCache = null;
  let rankingKeyCache = null;

  function sanitizePlayerName(rawName) {
    if (rawName === null || rawName === undefined) return '';
    return String(rawName).replace(CONTROL_AND_INVISIBLE_CHARS_REGEX, '').trim();
  }

  function validatePlayerName(rawName) {
    const name = sanitizePlayerName(rawName);
    if (!name) {
      return { ok: false, reason: 'empty', name: '', message: '名前を入力してください。' };
    }
    if (name.length > PLAYER_NAME_MAX_LENGTH || Array.from(name).length > PLAYER_NAME_MAX_LENGTH) {
      return {
        ok: false,
        reason: 'too_long',
        name,
        message: `名前は${PLAYER_NAME_MAX_LENGTH}文字以内で入力してください。`,
      };
    }
    if (name === DEFAULT_PLAYER_NAME) {
      return {
        ok: false,
        reason: 'reserved',
        name,
        message: `「${DEFAULT_PLAYER_NAME}」は使用できません。別の名前を入力してください。`,
      };
    }
    for (let i = 0; i < PLAYER_NAME_NG_PATTERNS.length; i += 1) {
      if (PLAYER_NAME_NG_PATTERNS[i].test(name)) {
        return {
          ok: false,
          reason: 'ng_word',
          name,
          message: '使用できない文字または言葉が含まれています。別の名前を入力してください。',
        };
      }
    }
    return { ok: true, name };
  }

  function getPlayerName() {
    if (playerNameCache !== null) return playerNameCache;
    try {
      const raw = global.localStorage.getItem(PLAYER_NAME_STORAGE_KEY);
      playerNameCache = raw ? sanitizePlayerName(raw).slice(0, PLAYER_NAME_MAX_LENGTH) : '';
    } catch (_err) {
      playerNameCache = '';
    }
    return playerNameCache;
  }

  function hasPlayerName() {
    return getPlayerName().length > 0;
  }

  function getDisplayPlayerName() {
    return getPlayerName() || DEFAULT_PLAYER_NAME;
  }

  function setPlayerName(rawName) {
    if (hasPlayerName()) {
      return { ok: false, locked: true, name: getPlayerName() };
    }
    const truncated = sanitizePlayerName(rawName).slice(0, PLAYER_NAME_MAX_LENGTH);
    const validated = validatePlayerName(truncated);
    if (!validated.ok) {
      return {
        ok: false,
        locked: false,
        name: '',
        reason: validated.reason,
        message: validated.message,
      };
    }
    playerNameCache = validated.name;
    try {
      global.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, validated.name);
    } catch (_err) {
      // ignore
    }
    notifyChange('playerName');
    return { ok: true, locked: true, name: validated.name };
  }

  function renamePlayerNameForDuplicate(rawName, options) {
    const validated = validatePlayerName(rawName);
    if (!validated.ok) {
      return {
        ok: false,
        locked: hasPlayerName(),
        name: getPlayerName(),
        reason: validated.reason,
        message: validated.message,
      };
    }
    playerNameCache = validated.name;
    try {
      global.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, validated.name);
    } catch (_err) {
      // ignore
    }
    if (!options || !options.suppressNotify) {
      notifyChange('playerName');
    }
    return { ok: true, locked: true, name: validated.name };
  }

  function isValidRankingKey(key) {
    return typeof key === 'string' && RANKING_KEY_REGEX.test(key);
  }

  function generateRankingKey() {
    if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      global.crypto.getRandomValues(bytes);
      let hex = '';
      for (let i = 0; i < bytes.length; i += 1) {
        hex += bytes[i].toString(16).padStart(2, '0');
      }
      return hex;
    }
    const chars = '0123456789abcdef';
    let out = '';
    for (let i = 0; i < 32; i += 1) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }

  function getRankingKey() {
    if (rankingKeyCache !== null) return rankingKeyCache;
    try {
      const raw = global.localStorage.getItem(RANKING_KEY_STORAGE_KEY);
      rankingKeyCache = isValidRankingKey(raw) ? raw : '';
    } catch (_err) {
      rankingKeyCache = '';
    }
    return rankingKeyCache;
  }

  function setRankingKey(key) {
    if (!isValidRankingKey(key)) return '';
    rankingKeyCache = key;
    try {
      global.localStorage.setItem(RANKING_KEY_STORAGE_KEY, key);
    } catch (_err) {
      // ignore
    }
    return rankingKeyCache;
  }

  function ensureRankingKey() {
    const existing = getRankingKey();
    if (isValidRankingKey(existing)) return existing;
    return setRankingKey(generateRankingKey());
  }

  function clearRankingKey() {
    rankingKeyCache = '';
    try {
      global.localStorage.removeItem(RANKING_KEY_STORAGE_KEY);
    } catch (_err) {
      // ignore
    }
  }

  function resetBattleRecord() {
    suppressChangeEvents = true;
    try {
      expCache = 0;
      try {
        global.localStorage.removeItem(EXP_STORAGE_KEY);
      } catch (_err) {
        // ignore
      }
      resetHp();
      resetItems();
      clearAutosave();
      if (global.EigoBattleStats && typeof global.EigoBattleStats.resetAll === 'function') {
        global.EigoBattleStats.resetAll({ suppressNotify: true });
      }
    } finally {
      suppressChangeEvents = false;
    }
    notifyChange('resetBattleRecord');
    return getLevelInfo(0);
  }

  function resetExp() {
    return resetBattleRecord();
  }

  /**
   * クラウド同期用スナップショットを出力する（効果音ON/OFF・テーマは端末ローカル専用のため除外）
   */
  function exportCloudSnapshot() {
    const rawHistory = loadHistoryMap();
    const safeHistory = {};
    Object.keys(rawHistory).forEach((key) => {
      if (Array.isArray(rawHistory[key])) {
        safeHistory[key] = rawHistory[key].slice(-MAX_HISTORY_LENGTH).map(Boolean);
      }
    });

    const safeFlags = sanitizeFlagsMap(loadFlagsMap());

    const settings = stripLocalOnlySettings(loadSettings());
    if (lastCloudSettingsJson === null) {
      lastCloudSettingsJson = settings ? JSON.stringify(settings) : null;
    }
    const autosave = loadAutosave();
    const battleStats =
      global.EigoBattleStats && typeof global.EigoBattleStats.exportSnapshot === 'function'
        ? global.EigoBattleStats.exportSnapshot()
        : null;

    const rankingKey = getRankingKey();
    return {
      schemaVersion: 1,
      playerName: getPlayerName() || null,
      rankingKey: isValidRankingKey(rankingKey) ? rankingKey : null,
      exp: getTotalExp(),
      hp: getHp(),
      items: getItems(),
      history: safeHistory,
      flags: safeFlags,
      settings: settings || null,
      autosave: autosave || null,
      battleStats,
      updatedAt: Date.now(),
    };
  }

  /**
   * クラウドスナップショットを検証・サニタイズしてローカルへ反映する
   * （端末の soundEnabled / theme は上書きせず維持する）
   */
  function importCloudSnapshot(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') return false;

    suppressChangeEvents = true;
    try {
      // 1. 主人公名
      const nextName =
        typeof snapshot.playerName === 'string'
          ? sanitizePlayerName(snapshot.playerName).slice(0, PLAYER_NAME_MAX_LENGTH)
          : '';
      playerNameCache = nextName;
      try {
        if (nextName) {
          global.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, nextName);
        } else {
          global.localStorage.removeItem(PLAYER_NAME_STORAGE_KEY);
        }
      } catch (_err) {
        // ignore
      }

      // 1b. rankingKey（有効値のみ復元。旧クラウドに無い場合はローカルの有効値を維持）
      if (isValidRankingKey(snapshot.rankingKey)) {
        setRankingKey(snapshot.rankingKey);
      }

      // 2. EXP
      const rawExp = Number(snapshot.exp);
      const safeExp = Number.isFinite(rawExp) && rawExp >= 0 ? Math.floor(rawExp) : 0;
      expCache = safeExp;
      try {
        global.localStorage.setItem(EXP_STORAGE_KEY, String(safeExp));
      } catch (_err) {
        // ignore
      }

      // 3. HP
      const rawHp = snapshot.hp === undefined || snapshot.hp === null ? MAX_HP : Number(snapshot.hp);
      const safeHp = Number.isFinite(rawHp)
        ? Math.min(MAX_HP, Math.max(0, Math.floor(rawHp)))
        : MAX_HP;
      hpCache = safeHp;
      try {
        global.localStorage.setItem(HP_STORAGE_KEY, String(safeHp));
      } catch (_err) {
        // ignore
      }

      // 4. 所持アイテム
      const baseItems = {};
      for (const def of ITEM_DEFS) baseItems[def.id] = 0;
      if (snapshot.items && typeof snapshot.items === 'object') {
        for (const def of ITEM_DEFS) {
          const n = Number(snapshot.items[def.id]);
          if (Number.isFinite(n) && n >= 0) {
            baseItems[def.id] = Math.min(MAX_ITEM_STOCK, Math.floor(n));
          }
        }
      }
      itemsCache = baseItems;
      try {
        global.localStorage.setItem(ITEMS_STORAGE_KEY, JSON.stringify(itemsCache));
      } catch (_err) {
        // ignore
      }

      // 5. 学習履歴
      const nextHistory = {};
      if (snapshot.history && typeof snapshot.history === 'object') {
        Object.keys(snapshot.history).forEach((key) => {
          const val = snapshot.history[key];
          if (Array.isArray(val)) {
            nextHistory[key] = val.slice(-MAX_HISTORY_LENGTH).map(Boolean);
          }
        });
      }
      historyCache = nextHistory;
      try {
        global.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(historyCache));
      } catch (_err) {
        // ignore
      }

      // 6. フラグ（4状態 0〜3 / 旧 boolean・不正値は 3 へ移行 / 危険キー・配列除外）
      flagsCache = sanitizeFlagsMap(snapshot.flags);
      try {
        global.localStorage.setItem(FLAGS_STORAGE_KEY, JSON.stringify(flagsCache));
      } catch (_err) {
        // ignore
      }

      // 7. 出題設定（端末の soundEnabled / theme を保持しつつマージ）
      const currentSettings = loadSettings();
      const preservedSound =
        currentSettings && typeof currentSettings.soundEnabled === 'boolean'
          ? currentSettings.soundEnabled
          : undefined;
      const preservedTheme =
        currentSettings &&
        typeof currentSettings.theme === 'string' &&
        VALID_THEMES.has(currentSettings.theme)
          ? currentSettings.theme
          : undefined;
      if (snapshot.settings && typeof snapshot.settings === 'object' && !Array.isArray(snapshot.settings)) {
        const merged = stripLocalOnlySettings(snapshot.settings) || {};
        const hasFlagSetting =
          Object.prototype.hasOwnProperty.call(snapshot.settings, 'includedFlagLevels') ||
          Object.prototype.hasOwnProperty.call(snapshot.settings, 'includeFlagged') ||
          Object.prototype.hasOwnProperty.call(snapshot.settings, 'includeUnflagged');
        if (hasFlagSetting) {
          merged.includedFlagLevels = normalizeIncludedFlagLevels(snapshot.settings);
          delete merged.includeFlagged;
          delete merged.includeUnflagged;
        }
        if (preservedSound !== undefined) {
          merged.soundEnabled = preservedSound;
        }
        if (preservedTheme !== undefined) {
          merged.theme = preservedTheme;
        }
        try {
          global.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(merged));
        } catch (_err) {
          // ignore
        }
        lastCloudSettingsJson = toCloudSettingsJson(merged);
      }

      // 8. オートセーブ
      try {
        if (snapshot.autosave && typeof snapshot.autosave === 'object' && !Array.isArray(snapshot.autosave)) {
          global.localStorage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(snapshot.autosave));
        } else {
          global.localStorage.removeItem(AUTOSAVE_STORAGE_KEY);
        }
      } catch (_err) {
        // ignore
      }

      // 9. 戦績・ランキング・図鑑・日別カレンダー（未保存クラウド互換あり）
      if (global.EigoBattleStats && typeof global.EigoBattleStats.importSnapshot === 'function') {
        global.EigoBattleStats.importSnapshot(snapshot.battleStats || null, {
          suppressNotify: true,
          fallbackLevel: getLevelInfo(safeExp).level,
        });
      }
    } finally {
      suppressChangeEvents = false;
    }
    return true;
  }

  /**
   * 端末側に初期状態以外の進捗データが存在するかどうかを判定する
   */
  function hasLocalProgress() {
    if (hasPlayerName()) return true;
    if (getTotalExp() > 0) return true;
    const hist = loadHistoryMap();
    if (Object.keys(hist).some((k) => Array.isArray(hist[k]) && hist[k].length > 0)) {
      return true;
    }
    const items = getItems();
    if (Object.values(items).some((cnt) => cnt > 0)) return true;
    if (loadAutosave()) return true;
    if (
      global.EigoBattleStats &&
      typeof global.EigoBattleStats.hasProgress === 'function' &&
      global.EigoBattleStats.hasProgress()
    ) {
      return true;
    }
    return false;
  }

  /**
   * スナップショットの概要（競合ダイアログの比較表示用）を返す
   */
  function summarizeSnapshot(snapshot) {
    const exp = snapshot && Number.isFinite(Number(snapshot.exp)) && Number(snapshot.exp) >= 0
      ? Math.floor(Number(snapshot.exp))
      : 0;
    const lvl = getLevelInfo(exp);
    const historyCount = snapshot && snapshot.history && typeof snapshot.history === 'object'
      ? Object.keys(snapshot.history).filter((k) => Array.isArray(snapshot.history[k]) && snapshot.history[k].length > 0).length
      : 0;
    const rawName = snapshot && typeof snapshot.playerName === 'string'
      ? sanitizePlayerName(snapshot.playerName).slice(0, PLAYER_NAME_MAX_LENGTH)
      : '';
    const name = rawName || DEFAULT_PLAYER_NAME;
    return {
      playerName: name,
      level: lvl.level,
      exp,
      historyCount,
      hasAutosave: Boolean(snapshot && snapshot.autosave),
      updatedAt: snapshot && Number.isFinite(Number(snapshot.updatedAt)) ? Number(snapshot.updatedAt) : null,
    };
  }

  global.EigoStorage = {
    MAX_HISTORY_LENGTH,
    WEAK_ACCURACY_THRESHOLD,
    LEVEL_THRESHOLDS,
    LEVEL_TITLES,
    MAX_HP,
    MAX_ITEM_STOCK,
    ITEM_DEFS,
    ITEM_MAP,
    DEFAULT_PLAYER_NAME,
    PLAYER_NAME_MAX_LENGTH,
    makeQuestionKey,
    getHistory,
    recordResult,
    overrideLastResult,
    getStats,
    clearAllHistory,
    FLAG_LEVELS,
    DEFAULT_FLAG_LEVEL,
    FLAG_LABELS,
    normalizeFlagLevel,
    sanitizeFlagsMap,
    getFlagLevel,
    setFlagLevel,
    toggleFlagLevel,
    normalizeIncludedFlagLevels,
    matchesFlagFilter,
    isFlagged,
    setFlag,
    toggleFlag,
    getTotalExp,
    getLevelInfo,
    addExp,
    deductExp,
    resetExp,
    resetBattleRecord,
    getHp,
    healHp,
    applyDamage,
    resetHp,
    getItems,
    getItemCount,
    addItem,
    consumeItem,
    resetItems,
    rollItemDrop,
    loadSettings,
    saveSettings,
    saveAutosave,
    loadAutosave,
    clearAutosave,
    sanitizePlayerName,
    validatePlayerName,
    getPlayerName,
    hasPlayerName,
    getDisplayPlayerName,
    setPlayerName,
    renamePlayerNameForDuplicate,
    isValidRankingKey,
    generateRankingKey,
    getRankingKey,
    setRankingKey,
    ensureRankingKey,
    clearRankingKey,
    onChange,
    notifyExternalChange,
    exportCloudSnapshot,
    importCloudSnapshot,
    hasLocalProgress,
    summarizeSnapshot,
  };
})(window);

