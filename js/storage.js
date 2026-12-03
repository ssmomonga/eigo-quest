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

  function loadFlagsMap() {
    if (flagsCache) return flagsCache;
    try {
      const raw = global.localStorage.getItem(FLAGS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      flagsCache = parsed && typeof parsed === 'object' ? parsed : {};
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
  }

  function persistHistoryMap() {
    try {
      global.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(historyCache || {}));
    } catch (_err) {
      // localStorage が無効・容量超過の場合はメモリ上で継続
    }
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
  }

  function loadSettings() {
    try {
      const raw = global.localStorage.getItem(SETTINGS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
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
  }

  function isFlagged(key) {
    const map = loadFlagsMap();
    return Object.prototype.hasOwnProperty.call(map, key) ? Boolean(map[key]) : true;
  }

  function setFlag(key, flagged) {
    const map = loadFlagsMap();
    map[key] = Boolean(flagged);
    persistFlagsMap();
    return Boolean(flagged);
  }

  function toggleFlag(key) {
    return setFlag(key, !isFlagged(key));
  }

  global.EigoStorage = {
    MAX_HISTORY_LENGTH,
    WEAK_ACCURACY_THRESHOLD,
    makeQuestionKey,
    getHistory,
    recordResult,
    overrideLastResult,
    getStats,
    clearAllHistory,
    isFlagged,
    setFlag,
    toggleFlag,
    loadSettings,
    saveSettings,
  };
})(window);
