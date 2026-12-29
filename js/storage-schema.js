/**
 * Eigo Quest — ストレージ定義・正規化・検証・RPG 純粋計算層
 *
 * localStorage / DOM / 可変グローバル状態へ一切アクセスしない純粋・ステートレスモジュール。
 * 永続化・キャッシュ・変更通知は js/storage.js (window.EigoStorage) が担当する。
 */
(function (global) {
  'use strict';

  const STORAGE_KEYS = Object.freeze({
    HISTORY: 'eigo_quest_history_v1',
    FLAGS: 'eigo_quest_flags_v1',
    SETTINGS: 'eigo_quest_settings_v1',
    EXP: 'eigo_quest_xp_v1',
    HP: 'eigo_quest_hp_v1',
    ITEMS: 'eigo_quest_items_v1',
    AUTOSAVE: 'eigo_quest_autosave_v1',
    PLAYER_NAME: 'eigo_quest_player_name_v1',
    RANKING_KEY: 'eigo_quest_ranking_key_v1',
  });

  const MAX_HISTORY_LENGTH = 10;
  const WEAK_ACCURACY_THRESHOLD = 0.7; // 70%未満を苦手と判定
  const LOCAL_ONLY_SETTINGS_KEYS = new Set(['soundEnabled', 'theme']);
  const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const VALID_THEMES = new Set(['system', 'light', 'dark']);
  const MAX_SANITIZE_DEPTH = 16;

  const FLAG_LEVELS = Object.freeze([0, 1, 2, 3]);
  const DEFAULT_FLAG_LEVEL = 3;
  const FLAG_LABELS = Object.freeze({
    0: 'フラグなし',
    1: 'フラグ1',
    2: 'フラグ2',
    3: 'フラグ3',
  });

  const DIFFICULTY_LEVELS = Object.freeze([1, 2, 3]);
  const DEFAULT_DIFFICULTY = 2;
  const DIFFICULTY_LABELS = Object.freeze({
    1: '★ かんたん',
    2: '★★ ふつう',
    3: '★★★ むずかしい',
  });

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

  const MAX_HP = 10;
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

  const DEFAULT_PLAYER_NAME = '名もなき見習い';
  const PLAYER_NAME_MAX_LENGTH = 12;
  const RANKING_KEY_REGEX = /^[a-zA-Z0-9_-]{16,64}$/;
  const CONTROL_AND_INVISIBLE_CHARS_REGEX =
    /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD\u034F\u180E]/g;
  const PLAYER_NAME_NG_PATTERNS = [
    /[@＠]/,
    /https?:\/\/|www\./i,
    /\d{10,}/,
    /0\d{1,3}-\d{2,4}-\d{3,4}/,
    /死ね|しね|シネ|ばか|バカ|あほ|アホ|くそ|クソ|ころす|殺す/i,
    /\b(?:fuck|shit|bitch|asshole|cunt)\b/i,
  ];

  // ---------------------------------------------------------------------------
  // 共通バリデーション ＆ プロトタイプ汚染防御
  // ---------------------------------------------------------------------------
  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function isPlainObject(value) {
    return Boolean(value && typeof value === 'object' && !Array.isArray(value));
  }

  function isSafeStorageKey(key) {
    return typeof key === 'string' && key.length > 0 && !UNSAFE_OBJECT_KEYS.has(key);
  }

  function isBlankOrBoolean(value) {
    return (
      value === null ||
      value === undefined ||
      typeof value === 'boolean' ||
      (typeof value === 'string' && value.trim() === '')
    );
  }

  function createPlainObject() {
    return global && typeof global.Object === 'function' ? new global.Object() : {};
  }

  function createPlainArray(source, mapper) {
    const out = global && typeof global.Array === 'function' ? new global.Array() : [];
    for (let i = 0; i < source.length; i += 1) {
      out.push(mapper(source[i]));
    }
    return out;
  }

  function stripUnsafeKeysDeep(value, depth) {
    const currentDepth = typeof depth === 'number' ? depth : 0;
    if (value === null || typeof value !== 'object') {
      return value;
    }
    if (currentDepth >= MAX_SANITIZE_DEPTH) {
      return Array.isArray(value) ? createPlainArray([], (item) => item) : createPlainObject();
    }
    if (Array.isArray(value)) {
      return createPlainArray(value, (item) => stripUnsafeKeysDeep(item, currentDepth + 1));
    }
    const clean = createPlainObject();
    Object.keys(value).forEach((key) => {
      if (UNSAFE_OBJECT_KEYS.has(key)) return;
      clean[key] = stripUnsafeKeysDeep(value[key], currentDepth + 1);
    });
    return clean;
  }

  function sanitizePlainObject(raw) {
    return isPlainObject(raw) ? stripUnsafeKeysDeep(raw, 0) : null;
  }

  function sanitizeAutosave(raw) {
    return sanitizePlainObject(raw);
  }

  // ---------------------------------------------------------------------------
  // 学習履歴・統計の純粋処理
  // ---------------------------------------------------------------------------
  function makeQuestionKey(itemId, pattern) {
    return `${itemId}::${pattern}`;
  }

  function sanitizeHistoryMap(rawMap) {
    const clean = createPlainObject();
    if (!isPlainObject(rawMap)) return clean;
    Object.keys(rawMap).forEach((key) => {
      if (!isSafeStorageKey(key)) return;
      const list = rawMap[key];
      if (Array.isArray(list)) {
        clean[key] = list.slice(-MAX_HISTORY_LENGTH).map(Boolean);
      }
    });
    return clean;
  }

  function computeQuestionStats(historyList) {
    const history = Array.isArray(historyList)
      ? historyList.slice(-MAX_HISTORY_LENGTH).map(Boolean)
      : [];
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

  // ---------------------------------------------------------------------------
  // 3段階フラグ（B案移行）＆ 絞り込み
  // ---------------------------------------------------------------------------
  function isValidFlagLevel(val) {
    return typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 3;
  }

  function normalizeFlagLevel(val) {
    return isValidFlagLevel(val) ? val : DEFAULT_FLAG_LEVEL;
  }

  function sanitizeFlagsMap(rawMap) {
    const clean = createPlainObject();
    if (!isPlainObject(rawMap)) return clean;
    Object.keys(rawMap).forEach((key) => {
      if (!isSafeStorageKey(key)) return;
      clean[key] = normalizeFlagLevel(rawMap[key]);
    });
    return clean;
  }

  function normalizeIncludedFlagLevels(settings) {
    if (!isPlainObject(settings)) return FLAG_LEVELS.slice();
    if (hasOwn(settings, 'includedFlagLevels')) {
      const raw = settings.includedFlagLevels;
      if (!Array.isArray(raw)) return FLAG_LEVELS.slice();
      if (raw.length === 0) return [];
      const validSet = new Set(raw.filter(isValidFlagLevel));
      return validSet.size === 0 ? FLAG_LEVELS.slice() : FLAG_LEVELS.filter((lv) => validSet.has(lv));
    }
    const hasLegacyFlagged = hasOwn(settings, 'includeFlagged');
    const hasLegacyUnflagged = hasOwn(settings, 'includeUnflagged');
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

  // ---------------------------------------------------------------------------
  // 3段階難易度（1: かんたん / 2: ふつう / 3: むずかしい）＆ 絞り込み
  // ---------------------------------------------------------------------------
  function isValidDifficulty(val) {
    return typeof val === 'number' && Number.isInteger(val) && val >= 1 && val <= 3;
  }

  function normalizeDifficulty(val) {
    return isValidDifficulty(val) ? val : DEFAULT_DIFFICULTY;
  }

  function normalizeIncludedDifficulties(settings) {
    if (!isPlainObject(settings)) return DIFFICULTY_LEVELS.slice();
    if (!hasOwn(settings, 'includedDifficulties')) return DIFFICULTY_LEVELS.slice();
    const raw = settings.includedDifficulties;
    if (!Array.isArray(raw)) return DIFFICULTY_LEVELS.slice();
    if (raw.length === 0) return [];
    const validSet = new Set(raw.filter(isValidDifficulty));
    return validSet.size === 0
      ? DIFFICULTY_LEVELS.slice()
      : DIFFICULTY_LEVELS.filter((lv) => validSet.has(lv));
  }

  function matchesDifficultyFilter(difficulty, filterValue) {
    const lv = normalizeDifficulty(difficulty);
    const fv = filterValue === undefined || filterValue === null ? 'all' : String(filterValue);
    if (fv === 'all') return true;
    if (fv === '1' || fv === '2' || fv === '3') return lv === Number(fv);
    return true;
  }

  // ---------------------------------------------------------------------------
  // 端末ローカル専用設定の隔離・キー順非依存シリアライズ・インポートマージ
  // ---------------------------------------------------------------------------
  function stripLocalOnlySettings(settings) {
    if (!isPlainObject(settings)) return null;
    const copy = createPlainObject();
    Object.keys(settings)
      .sort()
      .forEach((key) => {
        if (LOCAL_ONLY_SETTINGS_KEYS.has(key) || UNSAFE_OBJECT_KEYS.has(key)) return;
        copy[key] = stripUnsafeKeysDeep(settings[key], 1);
      });
    return copy;
  }

  function toCloudSettingsJson(settings) {
    const stripped = stripLocalOnlySettings(settings);
    return stripped ? JSON.stringify(stripped) : null;
  }

  function mergeImportedSettings(rawCloudSettings, currentLocalSettings) {
    if (!isPlainObject(rawCloudSettings)) return null;
    const merged = stripLocalOnlySettings(rawCloudSettings) || {};
    const hasFlagSetting =
      hasOwn(rawCloudSettings, 'includedFlagLevels') ||
      hasOwn(rawCloudSettings, 'includeFlagged') ||
      hasOwn(rawCloudSettings, 'includeUnflagged');
    if (hasFlagSetting) {
      merged.includedFlagLevels = normalizeIncludedFlagLevels(rawCloudSettings);
      delete merged.includeFlagged;
      delete merged.includeUnflagged;
    }
    if (hasOwn(rawCloudSettings, 'includedDifficulties')) {
      merged.includedDifficulties = normalizeIncludedDifficulties(rawCloudSettings);
    }
    if (isPlainObject(currentLocalSettings)) {
      if (typeof currentLocalSettings.soundEnabled === 'boolean') {
        merged.soundEnabled = currentLocalSettings.soundEnabled;
      }
      if (
        typeof currentLocalSettings.theme === 'string' &&
        VALID_THEMES.has(currentLocalSettings.theme)
      ) {
        merged.theme = currentLocalSettings.theme;
      }
    }
    return merged;
  }

  // ---------------------------------------------------------------------------
  // RPG 純粋計算・正規化（EXP / Lv / HP / ダメージ / アイテム）
  // ---------------------------------------------------------------------------
  function sanitizeExp(raw) {
    if (isBlankOrBoolean(raw)) return 0;
    const num = Number(raw);
    return Number.isFinite(num) && num >= 0 ? Math.floor(num) : 0;
  }

  function getLevelInfo(expValue) {
    const totalExp = sanitizeExp(expValue);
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

  function clampHpValue(num) {
    return Math.min(MAX_HP, Math.max(0, Math.floor(num)));
  }

  function sanitizeHp(raw, fallback) {
    const defaultVal =
      typeof fallback === 'number' && Number.isFinite(fallback) ? clampHpValue(fallback) : MAX_HP;
    if (isBlankOrBoolean(raw)) return defaultVal;
    const num = Number(raw);
    return Number.isFinite(num) ? clampHpValue(num) : defaultVal;
  }

  function clampDamage(amount) {
    if (isBlankOrBoolean(amount)) return 1;
    const num = Number(amount);
    const base = Number.isFinite(num) && num !== 0 ? Math.floor(num) : 1;
    return Math.max(1, Math.min(3, base));
  }

  function sanitizeItemDelta(delta) {
    if (isBlankOrBoolean(delta)) return 0;
    const num = Number(delta);
    return Number.isFinite(num) ? Math.floor(num) : 0;
  }

  function createEmptyItemsMap() {
    const base = createPlainObject();
    for (let i = 0; i < ITEM_DEFS.length; i += 1) {
      base[ITEM_DEFS[i].id] = 0;
    }
    return base;
  }

  function sanitizeItemsMap(rawMap) {
    const base = createEmptyItemsMap();
    if (!isPlainObject(rawMap)) return base;
    for (let i = 0; i < ITEM_DEFS.length; i += 1) {
      const id = ITEM_DEFS[i].id;
      if (!hasOwn(rawMap, id)) continue;
      const rawVal = rawMap[id];
      if (isBlankOrBoolean(rawVal)) continue;
      const n = Number(rawVal);
      if (Number.isFinite(n) && n >= 0) {
        base[id] = Math.min(MAX_ITEM_STOCK, Math.floor(n));
      }
    }
    return base;
  }

  function pickItemDropDef(rollValue) {
    if (typeof rollValue !== 'number' || !Number.isFinite(rollValue) || rollValue < 0) {
      return null;
    }
    let acc = 0;
    for (let i = 0; i < ITEM_DEFS.length; i += 1) {
      acc += ITEM_DEFS[i].dropRate;
      if (rollValue < acc) {
        return ITEM_DEFS[i];
      }
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // 主人公名 ＆ 公開ランキングキー検証・生成
  // ---------------------------------------------------------------------------
  function sanitizePlayerName(rawName) {
    if (rawName === null || rawName === undefined) return '';
    return String(rawName).replace(CONTROL_AND_INVISIBLE_CHARS_REGEX, '').trim();
  }

  function normalizeStoredPlayerName(rawName) {
    return typeof rawName === 'string'
      ? sanitizePlayerName(rawName).slice(0, PLAYER_NAME_MAX_LENGTH)
      : '';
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

  // ---------------------------------------------------------------------------
  // スナップショット概要集計
  // ---------------------------------------------------------------------------
  function sanitizeTimestamp(raw) {
    if (isBlankOrBoolean(raw)) return null;
    const num = Number(raw);
    return Number.isFinite(num) ? num : null;
  }

  function summarizeSnapshot(snapshot) {
    const snap = isPlainObject(snapshot) ? snapshot : null;
    const exp = sanitizeExp(snap ? snap.exp : 0);
    const lvl = getLevelInfo(exp);
    const historyMap = snap && isPlainObject(snap.history) ? snap.history : null;
    const historyCount = historyMap
      ? Object.keys(historyMap).filter(
          (k) => isSafeStorageKey(k) && Array.isArray(historyMap[k]) && historyMap[k].length > 0
        ).length
      : 0;
    const name = normalizeStoredPlayerName(snap ? snap.playerName : '') || DEFAULT_PLAYER_NAME;
    return {
      playerName: name,
      level: lvl.level,
      exp,
      historyCount,
      hasAutosave: Boolean(snap && sanitizeAutosave(snap.autosave)),
      updatedAt: sanitizeTimestamp(snap ? snap.updatedAt : null),
    };
  }

  global.EigoStorageSchema = {
    STORAGE_KEYS,
    MAX_HISTORY_LENGTH,
    WEAK_ACCURACY_THRESHOLD,
    LOCAL_ONLY_SETTINGS_KEYS,
    UNSAFE_OBJECT_KEYS,
    VALID_THEMES,
    FLAG_LEVELS,
    DEFAULT_FLAG_LEVEL,
    FLAG_LABELS,
    DIFFICULTY_LEVELS,
    DEFAULT_DIFFICULTY,
    DIFFICULTY_LABELS,
    LEVEL_THRESHOLDS,
    LEVEL_TITLES,
    MAX_HP,
    MAX_ITEM_STOCK,
    ITEM_DEFS,
    ITEM_MAP,
    DEFAULT_PLAYER_NAME,
    PLAYER_NAME_MAX_LENGTH,
    RANKING_KEY_REGEX,
    CONTROL_AND_INVISIBLE_CHARS_REGEX,
    PLAYER_NAME_NG_PATTERNS,
    isPlainObject,
    isSafeStorageKey,
    sanitizePlainObject,
    sanitizeAutosave,
    makeQuestionKey,
    sanitizeHistoryMap,
    computeQuestionStats,
    normalizeFlagLevel,
    sanitizeFlagsMap,
    normalizeIncludedFlagLevels,
    matchesFlagFilter,
    normalizeDifficulty,
    normalizeIncludedDifficulties,
    matchesDifficultyFilter,
    stripLocalOnlySettings,
    toCloudSettingsJson,
    mergeImportedSettings,
    sanitizeExp,
    getLevelInfo,
    sanitizeHp,
    clampDamage,
    sanitizeItemDelta,
    createEmptyItemsMap,
    sanitizeItemsMap,
    pickItemDropDef,
    sanitizePlayerName,
    normalizeStoredPlayerName,
    validatePlayerName,
    isValidRankingKey,
    generateRankingKey,
    summarizeSnapshot,
  };
})(window);
