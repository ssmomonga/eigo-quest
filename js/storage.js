/**
 * Eigo Quest — 学習履歴・RPGステータス・設定の永続化ファサード（localStorage）
 *
 * 純粋な定数・正規化・検証・RPG 計算は js/storage-schema.js (window.EigoStorageSchema) へ委譲し、
 * 本ファイルではキャッシュ管理・安全な localStorage I/O・変更通知・クラウド同期スナップショットを一元管理する。
 */
(function (global) {
  'use strict';

  const Schema = global.EigoStorageSchema;
  if (!Schema) {
    throw new Error('EigoStorage requires window.EigoStorageSchema to be loaded first.');
  }

  const KEYS = Schema.STORAGE_KEYS;
  const {
    MAX_HISTORY_LENGTH,
    MAX_HP,
    MAX_ITEM_STOCK,
    ITEM_MAP,
    DEFAULT_PLAYER_NAME,
    PLAYER_NAME_MAX_LENGTH,
    DEFAULT_FLAG_LEVEL,
  } = Schema;

  // ---------------------------------------------------------------------------
  // 内部キャッシュ ＆ 変更通知状態（一元所有）
  // ---------------------------------------------------------------------------
  let historyCache = null;
  let flagsCache = null;
  let expCache = null;
  let hpCache = null;
  let itemsCache = null;
  let playerNameCache = null;
  let rankingKeyCache = null;
  let lastCloudSettingsJson = null;
  const changeListeners = new Set();
  let suppressChangeDepth = 0;

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  // ---------------------------------------------------------------------------
  // 共通 localStorage 安全 I/O ヘルパー（例外吸収・無効環境フォールバック）
  // ---------------------------------------------------------------------------
  function readStorageItem(key) {
    try {
      return global.localStorage.getItem(key);
    } catch (_err) {
      return null;
    }
  }

  function writeStorageItem(key, value) {
    try {
      global.localStorage.setItem(key, String(value));
      return true;
    } catch (_err) {
      return false;
    }
  }

  function removeStorageItem(key) {
    try {
      global.localStorage.removeItem(key);
      return true;
    } catch (_err) {
      return false;
    }
  }

  function readStorageJson(key, fallback) {
    const raw = readStorageItem(key);
    if (!raw) return fallback;
    try {
      return JSON.parse(raw);
    } catch (_err) {
      return fallback;
    }
  }

  function writeStorageJson(key, value) {
    try {
      return writeStorageItem(key, JSON.stringify(value));
    } catch (_err) {
      return false;
    }
  }

  // ---------------------------------------------------------------------------
  // 変更通知 ＆ ネスト安全なイベント抑止
  // ---------------------------------------------------------------------------
  function runWithSuppressedChangeEvents(fn) {
    suppressChangeDepth += 1;
    try {
      return fn();
    } finally {
      suppressChangeDepth = Math.max(0, suppressChangeDepth - 1);
    }
  }

  function onChange(listener) {
    if (typeof listener !== 'function') return function () {};
    changeListeners.add(listener);
    return function unsubscribe() {
      changeListeners.delete(listener);
    };
  }

  function notifyChange(reason) {
    if (suppressChangeDepth > 0) return;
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

  // ---------------------------------------------------------------------------
  // 学習履歴（過去10回分の正誤）
  // ---------------------------------------------------------------------------
  function loadHistoryMap() {
    if (historyCache) return historyCache;
    historyCache = Schema.sanitizeHistoryMap(readStorageJson(KEYS.HISTORY, {}));
    return historyCache;
  }

  function persistHistoryMap() {
    writeStorageJson(KEYS.HISTORY, historyCache || {});
    notifyChange('history');
  }

  function getMutableHistoryList(map, key) {
    return hasOwn(map, key) && Array.isArray(map[key]) ? map[key].slice() : [];
  }

  function getHistory(key) {
    if (!Schema.isSafeStorageKey(key)) return [];
    const map = loadHistoryMap();
    return hasOwn(map, key) && Array.isArray(map[key]) ? map[key].slice(-MAX_HISTORY_LENGTH) : [];
  }

  function recordResult(key, isCorrect) {
    if (!Schema.isSafeStorageKey(key)) return [];
    const map = loadHistoryMap();
    const current = getMutableHistoryList(map, key);
    current.push(Boolean(isCorrect));
    const trimmed = current.slice(-MAX_HISTORY_LENGTH);
    map[key] = trimmed;
    persistHistoryMap();
    return trimmed;
  }

  function overrideLastResult(key, isCorrect) {
    if (!Schema.isSafeStorageKey(key)) return [];
    const map = loadHistoryMap();
    const current = getMutableHistoryList(map, key);
    if (current.length === 0) {
      return recordResult(key, isCorrect);
    }
    current[current.length - 1] = Boolean(isCorrect);
    map[key] = current;
    persistHistoryMap();
    return current;
  }

  function getStats(key) {
    return Schema.computeQuestionStats(getHistory(key));
  }

  function clearAllHistory() {
    historyCache = {};
    removeStorageItem(KEYS.HISTORY);
    notifyChange('history');
  }

  // ---------------------------------------------------------------------------
  // 3段階フラグ（0: なし / 1〜3: フラグ1〜3、既存未設定・旧 boolean は 3 へ移行）
  // ---------------------------------------------------------------------------
  function loadFlagsMap() {
    if (flagsCache) return flagsCache;
    flagsCache = Schema.sanitizeFlagsMap(readStorageJson(KEYS.FLAGS, {}));
    return flagsCache;
  }

  function persistFlagsMap() {
    writeStorageJson(KEYS.FLAGS, flagsCache || {});
    notifyChange('flags');
  }

  function getFlagLevel(key) {
    if (!Schema.isSafeStorageKey(key)) return DEFAULT_FLAG_LEVEL;
    const map = loadFlagsMap();
    return hasOwn(map, key) ? Schema.normalizeFlagLevel(map[key]) : DEFAULT_FLAG_LEVEL;
  }

  function setFlagLevel(key, level) {
    if (!Schema.isSafeStorageKey(key)) return DEFAULT_FLAG_LEVEL;
    const next = Schema.normalizeFlagLevel(level);
    const map = loadFlagsMap();
    map[key] = next;
    persistFlagsMap();
    return next;
  }

  function toggleFlagLevel(key, targetLevel) {
    if (!Schema.isSafeStorageKey(key)) return DEFAULT_FLAG_LEVEL;
    const target = Schema.normalizeFlagLevel(targetLevel);
    if (target === 0) {
      return setFlagLevel(key, 0);
    }
    const current = getFlagLevel(key);
    return setFlagLevel(key, current === target ? 0 : target);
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

  // ---------------------------------------------------------------------------
  // 出題設定 ＆ 端末ローカル専用設定（soundEnabled / theme）
  // ---------------------------------------------------------------------------
  function loadSettings() {
    const parsed = readStorageJson(KEYS.SETTINGS, null);
    const safe = Schema.sanitizePlainObject(parsed);
    if (lastCloudSettingsJson === null && safe) {
      lastCloudSettingsJson = Schema.toCloudSettingsJson(safe);
    }
    return safe;
  }

  function saveSettings(settings) {
    const payload = Schema.isPlainObject(settings) ? Schema.sanitizePlainObject(settings) : settings;
    writeStorageJson(KEYS.SETTINGS, payload);
    // 効果音ON/OFF・テーマ設定のみの変更ではクラウド同期を発火しない
    const nextJson = Schema.toCloudSettingsJson(payload);
    if (nextJson !== lastCloudSettingsJson) {
      lastCloudSettingsJson = nextJson;
      notifyChange('settings');
    }
  }

  // ---------------------------------------------------------------------------
  // EXP・レベル
  // ---------------------------------------------------------------------------
  function getTotalExp() {
    if (expCache !== null) return expCache;
    expCache = Schema.sanitizeExp(readStorageItem(KEYS.EXP));
    return expCache;
  }

  function persistExp(val) {
    expCache = Schema.sanitizeExp(val);
    writeStorageItem(KEYS.EXP, String(expCache));
    notifyChange('exp');
    return expCache;
  }

  function getLevelInfo(expValue) {
    const targetExp = expValue !== undefined ? expValue : getTotalExp();
    return Schema.getLevelInfo(targetExp);
  }

  function addExp(amount) {
    const delta = Schema.sanitizeExp(amount);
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
    const delta = Schema.sanitizeExp(amount);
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

  // ---------------------------------------------------------------------------
  // 体力 HP
  // ---------------------------------------------------------------------------
  function getHp() {
    if (hpCache !== null) return hpCache;
    hpCache = Schema.sanitizeHp(readStorageItem(KEYS.HP), MAX_HP);
    return hpCache;
  }

  function persistHp(val) {
    hpCache = Schema.sanitizeHp(val, 0);
    writeStorageItem(KEYS.HP, String(hpCache));
    notifyChange('hp');
    return hpCache;
  }

  function resetHp() {
    return persistHp(MAX_HP);
  }

  function healHp(amount) {
    const before = getHp();
    const delta = Schema.sanitizeExp(amount);
    const after = persistHp(Math.min(MAX_HP, before + delta));
    return {
      before,
      after,
      healed: after - before,
      maxHp: MAX_HP,
    };
  }

  function applyDamage(amount) {
    const dmg = Schema.clampDamage(amount);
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

  // ---------------------------------------------------------------------------
  // 所持アイテム ＆ ドロップ抽選
  // ---------------------------------------------------------------------------
  function loadItemsMap() {
    if (itemsCache !== null) return itemsCache;
    itemsCache = Schema.sanitizeItemsMap(readStorageJson(KEYS.ITEMS, null));
    return itemsCache;
  }

  function persistItemsMap() {
    writeStorageJson(KEYS.ITEMS, itemsCache || {});
    notifyChange('items');
  }

  function isValidItemId(id) {
    return typeof id === 'string' && hasOwn(ITEM_MAP, id);
  }

  function getItems() {
    return { ...loadItemsMap() };
  }

  function getItemCount(id) {
    if (!isValidItemId(id)) return 0;
    return loadItemsMap()[id] || 0;
  }

  function addItem(id, delta = 1) {
    if (!isValidItemId(id)) return 0;
    const map = loadItemsMap();
    const cur = map[id] || 0;
    const next = Math.min(MAX_ITEM_STOCK, Math.max(0, cur + Schema.sanitizeItemDelta(delta)));
    map[id] = next;
    persistItemsMap();
    return next;
  }

  function consumeItem(id) {
    if (!isValidItemId(id)) return false;
    const map = loadItemsMap();
    const cur = map[id] || 0;
    if (cur <= 0) return false;
    map[id] = cur - 1;
    persistItemsMap();
    return true;
  }

  function resetItems() {
    itemsCache = Schema.createEmptyItemsMap();
    removeStorageItem(KEYS.ITEMS);
    notifyChange('items');
    return { ...itemsCache };
  }

  function rollItemDrop(randomFn) {
    const r = typeof randomFn === 'function' ? randomFn() : Math.random();
    const picked = Schema.pickItemDropDef(r);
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

  // ---------------------------------------------------------------------------
  // オートセーブ
  // ---------------------------------------------------------------------------
  function saveAutosave(payload) {
    const safe = Schema.sanitizeAutosave(payload);
    if (!safe) return;
    writeStorageJson(KEYS.AUTOSAVE, safe);
    notifyChange('autosave');
  }

  function loadAutosave() {
    return Schema.sanitizeAutosave(readStorageJson(KEYS.AUTOSAVE, null));
  }

  function clearAutosave() {
    removeStorageItem(KEYS.AUTOSAVE);
    notifyChange('autosave');
  }

  // ---------------------------------------------------------------------------
  // 主人公名（初回設定ロック ＆ 重複時例外リネーム）
  // ---------------------------------------------------------------------------
  function getPlayerName() {
    if (playerNameCache !== null) return playerNameCache;
    playerNameCache = Schema.normalizeStoredPlayerName(readStorageItem(KEYS.PLAYER_NAME));
    return playerNameCache;
  }

  function hasPlayerName() {
    return getPlayerName().length > 0;
  }

  function getDisplayPlayerName() {
    return getPlayerName() || DEFAULT_PLAYER_NAME;
  }

  function persistPlayerName(name, suppressNotify) {
    playerNameCache = name;
    if (name) {
      writeStorageItem(KEYS.PLAYER_NAME, name);
    } else {
      removeStorageItem(KEYS.PLAYER_NAME);
    }
    if (!suppressNotify) {
      notifyChange('playerName');
    }
  }

  function setPlayerName(rawName) {
    if (hasPlayerName()) {
      return { ok: false, locked: true, name: getPlayerName() };
    }
    const truncated = Schema.sanitizePlayerName(rawName).slice(0, PLAYER_NAME_MAX_LENGTH);
    const validated = Schema.validatePlayerName(truncated);
    if (!validated.ok) {
      return {
        ok: false,
        locked: false,
        name: '',
        reason: validated.reason,
        message: validated.message,
      };
    }
    persistPlayerName(validated.name, false);
    return { ok: true, locked: true, name: validated.name };
  }

  function renamePlayerNameForDuplicate(rawName, options) {
    const validated = Schema.validatePlayerName(rawName);
    if (!validated.ok) {
      return {
        ok: false,
        locked: hasPlayerName(),
        name: getPlayerName(),
        reason: validated.reason,
        message: validated.message,
      };
    }
    persistPlayerName(validated.name, Boolean(options && options.suppressNotify));
    return { ok: true, locked: true, name: validated.name };
  }

  // ---------------------------------------------------------------------------
  // 公開ランキングキー（onChange 非発火）
  // ---------------------------------------------------------------------------
  function getRankingKey() {
    if (rankingKeyCache !== null) return rankingKeyCache;
    const raw = readStorageItem(KEYS.RANKING_KEY);
    rankingKeyCache = Schema.isValidRankingKey(raw) ? raw : '';
    return rankingKeyCache;
  }

  function setRankingKey(key) {
    if (!Schema.isValidRankingKey(key)) return '';
    rankingKeyCache = key;
    writeStorageItem(KEYS.RANKING_KEY, key);
    return rankingKeyCache;
  }

  function ensureRankingKey() {
    const existing = getRankingKey();
    if (Schema.isValidRankingKey(existing)) return existing;
    return setRankingKey(Schema.generateRankingKey());
  }

  function clearRankingKey() {
    rankingKeyCache = '';
    removeStorageItem(KEYS.RANKING_KEY);
  }

  // ---------------------------------------------------------------------------
  // 統合戦績リセット ＆ クラウド同期スナップショット
  // ---------------------------------------------------------------------------
  function resetBattleRecord() {
    runWithSuppressedChangeEvents(() => {
      expCache = 0;
      removeStorageItem(KEYS.EXP);
      resetHp();
      resetItems();
      clearAutosave();
      if (global.EigoBattleStats && typeof global.EigoBattleStats.resetAll === 'function') {
        global.EigoBattleStats.resetAll({ suppressNotify: true });
      }
    });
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
    const safeHistory = Schema.sanitizeHistoryMap(loadHistoryMap());
    const safeFlags = Schema.sanitizeFlagsMap(loadFlagsMap());
    const settings = Schema.stripLocalOnlySettings(loadSettings());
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
      rankingKey: Schema.isValidRankingKey(rankingKey) ? rankingKey : null,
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

  function applyImportedPlayerState(snapshot) {
    persistPlayerName(Schema.normalizeStoredPlayerName(snapshot.playerName), true);

    // 有効値のみ復元。旧クラウドに無い／不正な場合はローカルの有効値を維持
    if (Schema.isValidRankingKey(snapshot.rankingKey)) {
      setRankingKey(snapshot.rankingKey);
    }

    const safeExp = persistExp(snapshot.exp);
    persistHp(Schema.sanitizeHp(snapshot.hp, MAX_HP));

    itemsCache = Schema.sanitizeItemsMap(snapshot.items);
    persistItemsMap();

    return safeExp;
  }

  function applyImportedLearningAndSettings(snapshot) {
    historyCache = Schema.sanitizeHistoryMap(snapshot.history);
    persistHistoryMap();

    flagsCache = Schema.sanitizeFlagsMap(snapshot.flags);
    persistFlagsMap();

    const mergedSettings = Schema.mergeImportedSettings(snapshot.settings, loadSettings());
    if (mergedSettings) {
      writeStorageJson(KEYS.SETTINGS, mergedSettings);
      lastCloudSettingsJson = Schema.toCloudSettingsJson(mergedSettings);
    }

    const safeAutosave = Schema.sanitizeAutosave(snapshot.autosave);
    if (safeAutosave) {
      writeStorageJson(KEYS.AUTOSAVE, safeAutosave);
    } else {
      removeStorageItem(KEYS.AUTOSAVE);
    }
  }

  /**
   * クラウドスナップショットを検証・サニタイズしてローカルへ反映する
   * （端末の soundEnabled / theme は上書きせず維持する）
   */
  function importCloudSnapshot(snapshot) {
    if (!Schema.isPlainObject(snapshot)) return false;

    runWithSuppressedChangeEvents(() => {
      const safeExp = applyImportedPlayerState(snapshot);
      applyImportedLearningAndSettings(snapshot);
      if (global.EigoBattleStats && typeof global.EigoBattleStats.importSnapshot === 'function') {
        global.EigoBattleStats.importSnapshot(snapshot.battleStats || null, {
          suppressNotify: true,
          fallbackLevel: Schema.getLevelInfo(safeExp).level,
        });
      }
    });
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

  global.EigoStorage = {
    MAX_HISTORY_LENGTH,
    WEAK_ACCURACY_THRESHOLD: Schema.WEAK_ACCURACY_THRESHOLD,
    LEVEL_THRESHOLDS: Schema.LEVEL_THRESHOLDS,
    LEVEL_TITLES: Schema.LEVEL_TITLES,
    MAX_HP,
    MAX_ITEM_STOCK,
    ITEM_DEFS: Schema.ITEM_DEFS,
    ITEM_MAP,
    DEFAULT_PLAYER_NAME,
    PLAYER_NAME_MAX_LENGTH,
    makeQuestionKey: Schema.makeQuestionKey,
    getHistory,
    recordResult,
    overrideLastResult,
    getStats,
    clearAllHistory,
    FLAG_LEVELS: Schema.FLAG_LEVELS,
    DEFAULT_FLAG_LEVEL,
    FLAG_LABELS: Schema.FLAG_LABELS,
    normalizeFlagLevel: Schema.normalizeFlagLevel,
    sanitizeFlagsMap: Schema.sanitizeFlagsMap,
    getFlagLevel,
    setFlagLevel,
    toggleFlagLevel,
    normalizeIncludedFlagLevels: Schema.normalizeIncludedFlagLevels,
    matchesFlagFilter: Schema.matchesFlagFilter,
    isFlagged,
    setFlag,
    toggleFlag,
    DIFFICULTY_LEVELS: Schema.DIFFICULTY_LEVELS,
    DEFAULT_DIFFICULTY: Schema.DEFAULT_DIFFICULTY,
    DIFFICULTY_LABELS: Schema.DIFFICULTY_LABELS,
    normalizeDifficulty: Schema.normalizeDifficulty,
    normalizeIncludedDifficulties: Schema.normalizeIncludedDifficulties,
    matchesDifficultyFilter: Schema.matchesDifficultyFilter,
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
    sanitizePlayerName: Schema.sanitizePlayerName,
    validatePlayerName: Schema.validatePlayerName,
    getPlayerName,
    hasPlayerName,
    getDisplayPlayerName,
    setPlayerName,
    renamePlayerNameForDuplicate,
    isValidRankingKey: Schema.isValidRankingKey,
    generateRankingKey: Schema.generateRankingKey,
    getRankingKey,
    setRankingKey,
    ensureRankingKey,
    clearRankingKey,
    onChange,
    notifyExternalChange,
    exportCloudSnapshot,
    importCloudSnapshot,
    hasLocalProgress,
    summarizeSnapshot: Schema.summarizeSnapshot,
  };
})(window);
