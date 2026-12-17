/**
 * Eigo Quest — 戦績・日別カレンダー・連続ダンジョンランキング・図鑑データ管理
 *
 * - ゼロビルド（IIFE + window.EigoBattleStats）
 * - localStorage キー: eigo_quest_battle_stats_v1
 * - すべての日付・日時処理は端末タイムゾーンに依存しない日本時間（JST: UTC+9）固定
 * - 日別カレンダー最大 1,095 日（古い順自動トリム）・ランキング上位 10 件
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'eigo_quest_battle_stats_v1';
  const MAX_DAILY_DAYS = 1095;
  const MAX_RANKING_ITEMS = 10;
  const MAX_COUNT = 999999;
  const MAX_ANSWER_COUNT = 9999999;
  const MAX_EXP_VALUE = 9999999;
  const MAX_TITLE_INDEX = 10;
  const MAX_PLAYER_LEVEL = 50;
  const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
  const MAX_TIMESTAMP_MS = Date.UTC(2100, 11, 31, 23, 59, 59);
  const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  const RANKING_SORT_KEYS = ['floors', 'battles', 'bosses', 'perfects', 'exp'];

  let statsCache = null;

  // =========================================================================
  // Whitelists & Sanitizers
  // =========================================================================

  function getValidDungeonIdSet() {
    const api = global.EIGO_QUEST_DUNGEONS;
    if (api && Array.isArray(api.DUNGEONS) && api.DUNGEONS.length > 0) {
      return new Set(api.DUNGEONS.map((d) => d.id));
    }
    return null;
  }

  function getValidBossIdSet() {
    const api = global.EIGO_QUEST_MONSTERS;
    if (api && Array.isArray(api.BOSSES) && api.BOSSES.length > 0) {
      return new Set(api.BOSSES.map((b) => b.id));
    }
    return null;
  }

  function isValidDungeonId(id, validSet) {
    if (typeof id !== 'string' || !id) return false;
    if (validSet) return validSet.has(id);
    return /^d\d{3}$/.test(id);
  }

  function isValidBossId(id, validSet) {
    if (typeof id !== 'string' || !id) return false;
    if (validSet) return validSet.has(id);
    return /^b_d\d{3}$/.test(id);
  }

  function clampInt(val, min, max) {
    if (typeof val === 'boolean' || val === null || val === undefined || val === '') {
      return min;
    }
    const num = Number(val);
    if (!Number.isFinite(num)) return min;
    const floored = Math.floor(num);
    if (floored < min) return min;
    if (floored > max) return max;
    return floored;
  }

  function parseValidTimestamp(val) {
    if (typeof val === 'boolean' || val === null || val === undefined || val === '') {
      return null;
    }
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0 || num > MAX_TIMESTAMP_MS) return null;
    const d = new Date(num + JST_OFFSET_MS);
    if (Number.isNaN(d.getTime())) return null;
    return num;
  }

  function clampTimestamp(val, fallback) {
    const num = parseValidTimestamp(val);
    return num === null ? fallback : Math.floor(num);
  }

  function cleanText(val, maxLen) {
    if (typeof val !== 'string') return '';
    return val.trim().slice(0, maxLen);
  }

  // =========================================================================
  // Deterministic JST Date / Time Helpers
  // =========================================================================

  function pad2(n) {
    return n < 10 ? `0${n}` : String(n);
  }

  function getJstParts(ms) {
    const num = Number(ms);
    const safeMs = Number.isFinite(num) && num <= MAX_TIMESTAMP_MS ? num : Date.now();
    let d = new Date(safeMs + JST_OFFSET_MS);
    if (Number.isNaN(d.getTime())) {
      d = new Date(Date.now() + JST_OFFSET_MS);
    }
    return {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth() + 1,
      day: d.getUTCDate(),
      hour: d.getUTCHours(),
      minute: d.getUTCMinutes(),
    };
  }

  function getJstDateKey(ms) {
    const p = getJstParts(ms);
    return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
  }

  function formatJstDate(ms) {
    const num = parseValidTimestamp(ms);
    if (num === null) return '—';
    const p = getJstParts(num);
    return `${p.year}/${pad2(p.month)}/${pad2(p.day)}`;
  }

  function formatJstDateTime(ms) {
    const num = parseValidTimestamp(ms);
    if (num === null) return '—';
    const p = getJstParts(num);
    return `${p.year}/${pad2(p.month)}/${pad2(p.day)} ${pad2(p.hour)}:${pad2(p.minute)}`;
  }

  function isValidDateKey(key) {
    if (typeof key !== 'string') return false;
    const m = key.match(DATE_KEY_RE);
    if (!m) return false;
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
      return false;
    }
    const probe = new Date(Date.UTC(year, month - 1, day));
    return (
      probe.getUTCFullYear() === year &&
      probe.getUTCMonth() === month - 1 &&
      probe.getUTCDate() === day
    );
  }

  // =========================================================================
  // Schema & Sanitization
  // =========================================================================

  function createEmptyStats() {
    return {
      v: 1,
      totals: {
        clearedFloors: 0,
        totalBattles: 0,
        bestStreakBattles: 0,
        bossDefeats: 0,
        perfectClears: 0,
        defeats: 0,
        totalAnswered: 0,
        totalCorrect: 0,
      },
      unlockedTitleMaxIndex: 0,
      daily: {},
      ranking: [],
      dungeons: {},
      bosses: {},
      currentRun: null,
      lastAnswerDateKey: null,
    };
  }

  function compareRankingEntries(a, b, sortKey) {
    const key = RANKING_SORT_KEYS.includes(sortKey) ? sortKey : 'floors';
    const orderMap = {
      floors: ['clearedFloors', 'battles', 'gainedExp', 'endedAt'],
      battles: ['battles', 'clearedFloors', 'gainedExp', 'endedAt'],
      bosses: ['bossDefeats', 'clearedFloors', 'battles', 'gainedExp', 'endedAt'],
      perfects: ['perfectClears', 'clearedFloors', 'battles', 'gainedExp', 'endedAt'],
      exp: ['gainedExp', 'clearedFloors', 'battles', 'endedAt'],
    };
    const fields = orderMap[key];
    for (let i = 0; i < fields.length; i += 1) {
      const f = fields[i];
      const diff = (Number(b[f]) || 0) - (Number(a[f]) || 0);
      if (diff !== 0) return diff;
    }
    return String(a.id || '').localeCompare(String(b.id || ''));
  }

  function sanitizeRunObject(raw, validDungeonIds, isFinished) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const clearedFloors = clampInt(raw.clearedFloors, 0, MAX_COUNT);
    const battles = clampInt(raw.battles, 0, MAX_COUNT);
    const bossDefeats = clampInt(raw.bossDefeats, 0, MAX_COUNT);
    const perfectClears = clampInt(raw.perfectClears, 0, clearedFloors);
    const gainedExp = clampInt(raw.gainedExp, 0, MAX_EXP_VALUE);
    const rawDungeonId = typeof raw.lastDungeonId === 'string' ? raw.lastDungeonId : null;
    const lastDungeonId = isValidDungeonId(rawDungeonId, validDungeonIds) ? rawDungeonId : null;
    const lastDungeonName = cleanText(raw.lastDungeonName, 40);
    const lastFloorLabel = cleanText(raw.lastFloorLabel, 20);

    if (isFinished) {
      const endedAt = clampTimestamp(raw.endedAt, Date.now());
      const endReason = raw.endReason === 'ko' ? 'ko' : 'return';
      const id = cleanText(raw.id, 48) || `run_${endedAt}_${clearedFloors}_${battles}`;
      return {
        id,
        endedAt,
        clearedFloors,
        battles,
        bossDefeats,
        perfectClears,
        gainedExp,
        lastDungeonId,
        lastDungeonName,
        lastFloorLabel,
        endReason,
      };
    }

    return {
      startedAt: clampTimestamp(raw.startedAt, Date.now()),
      clearedFloors,
      battles,
      bossDefeats,
      perfectClears,
      gainedExp,
      lastDungeonId,
      lastDungeonName,
      lastFloorLabel,
    };
  }

  function trimDailyMap(dailyMap) {
    const keys = Object.keys(dailyMap).sort();
    if (keys.length <= MAX_DAILY_DAYS) return dailyMap;
    const removeCount = keys.length - MAX_DAILY_DAYS;
    for (let i = 0; i < removeCount; i += 1) {
      delete dailyMap[keys[i]];
    }
    return dailyMap;
  }

  function sanitizeTotals(rawTotals) {
    const empty = createEmptyStats().totals;
    if (!rawTotals || typeof rawTotals !== 'object' || Array.isArray(rawTotals)) return empty;
    const totalAnswered = clampInt(rawTotals.totalAnswered, 0, MAX_ANSWER_COUNT);
    const totalCorrect = clampInt(rawTotals.totalCorrect, 0, totalAnswered);
    return {
      clearedFloors: clampInt(rawTotals.clearedFloors, 0, MAX_COUNT),
      totalBattles: clampInt(rawTotals.totalBattles, 0, MAX_COUNT),
      bestStreakBattles: clampInt(rawTotals.bestStreakBattles, 0, MAX_COUNT),
      bossDefeats: clampInt(rawTotals.bossDefeats, 0, MAX_COUNT),
      perfectClears: clampInt(rawTotals.perfectClears, 0, MAX_COUNT),
      defeats: clampInt(rawTotals.defeats, 0, MAX_COUNT),
      totalAnswered,
      totalCorrect,
    };
  }

  function sanitizeDailyMap(rawDaily) {
    const out = {};
    if (!rawDaily || typeof rawDaily !== 'object' || Array.isArray(rawDaily)) return out;
    const validEntries = [];
    const validKeys = Object.keys(rawDaily).filter(isValidDateKey).sort();
    for (let i = 0; i < validKeys.length; i += 1) {
      const key = validKeys[i];
      const entry = rawDaily[key];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const a = clampInt(entry.a, 0, MAX_ANSWER_COUNT);
      const c = clampInt(entry.c, 0, a);
      const f = clampInt(entry.f, 0, MAX_COUNT);
      if (a > 0 || f > 0) {
        validEntries.push([key, { a, c, f }]);
      }
    }
    const startIdx = Math.max(0, validEntries.length - MAX_DAILY_DAYS);
    for (let i = startIdx; i < validEntries.length; i += 1) {
      out[validEntries[i][0]] = validEntries[i][1];
    }
    return out;
  }

  function sanitizeRankingList(rawRanking, validDungeonIds) {
    if (!Array.isArray(rawRanking)) return [];
    const cleaned = [];
    for (let i = 0; i < rawRanking.length; i += 1) {
      const item = sanitizeRunObject(rawRanking[i], validDungeonIds, true);
      if (item && (item.battles > 0 || item.clearedFloors > 0)) {
        cleaned.push(item);
      }
    }
    cleaned.sort((a, b) => compareRankingEntries(a, b, 'floors'));
    return cleaned.slice(0, MAX_RANKING_ITEMS);
  }

  function sanitizeDungeonMap(rawDungeons, validDungeonIds) {
    const out = {};
    if (!rawDungeons || typeof rawDungeons !== 'object' || Array.isArray(rawDungeons)) return out;
    Object.keys(rawDungeons).forEach((id) => {
      if (!isValidDungeonId(id, validDungeonIds)) return;
      const d = rawDungeons[id];
      if (!d || typeof d !== 'object' || Array.isArray(d)) return;
      const clears = clampInt(d.clears, 0, MAX_COUNT);
      if (clears <= 0) return;
      out[id] = {
        maxFloor: clampInt(d.maxFloor, 1, 3),
        clears,
        firstAt: clampTimestamp(d.firstAt, 0),
        firstLv: clampInt(d.firstLv, 1, MAX_PLAYER_LEVEL),
      };
    });
    return out;
  }

  function sanitizeBossMap(rawBosses, validBossIds) {
    const out = {};
    if (!rawBosses || typeof rawBosses !== 'object' || Array.isArray(rawBosses)) return out;
    Object.keys(rawBosses).forEach((id) => {
      if (!isValidBossId(id, validBossIds)) return;
      const b = rawBosses[id];
      if (!b || typeof b !== 'object' || Array.isArray(b)) return;
      const defeats = clampInt(b.defeats, 0, MAX_COUNT);
      if (defeats <= 0) return;
      out[id] = {
        defeats,
        firstAt: clampTimestamp(b.firstAt, 0),
        firstLv: clampInt(b.firstLv, 1, MAX_PLAYER_LEVEL),
      };
    });
    return out;
  }

  function sanitizeBattleStats(raw) {
    const base = createEmptyStats();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return base;
    }

    const validDungeonIds = getValidDungeonIdSet();
    const validBossIds = getValidBossIdSet();

    base.totals = sanitizeTotals(raw.totals);
    base.unlockedTitleMaxIndex = clampInt(raw.unlockedTitleMaxIndex, 0, MAX_TITLE_INDEX);
    base.daily = sanitizeDailyMap(raw.daily);
    base.ranking = sanitizeRankingList(raw.ranking, validDungeonIds);
    base.dungeons = sanitizeDungeonMap(raw.dungeons, validDungeonIds);
    base.bosses = sanitizeBossMap(raw.bosses, validBossIds);

    if (raw.currentRun && typeof raw.currentRun === 'object' && !Array.isArray(raw.currentRun)) {
      base.currentRun = sanitizeRunObject(raw.currentRun, validDungeonIds, false);
      if (base.currentRun && base.currentRun.battles > base.totals.bestStreakBattles) {
        base.totals.bestStreakBattles = base.currentRun.battles;
      }
    }

    if (typeof raw.lastAnswerDateKey === 'string' && isValidDateKey(raw.lastAnswerDateKey)) {
      base.lastAnswerDateKey = raw.lastAnswerDateKey;
    }

    return base;
  }

  // =========================================================================
  // Persistence & Cache
  // =========================================================================

  function cloneData(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadStats() {
    if (statsCache) return statsCache;
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        statsCache = createEmptyStats();
      } else {
        statsCache = sanitizeBattleStats(JSON.parse(raw));
      }
    } catch (_err) {
      statsCache = createEmptyStats();
    }
    return statsCache;
  }

  function notifyStorageChange(suppressNotify) {
    if (
      !suppressNotify &&
      global.EigoStorage &&
      typeof global.EigoStorage.notifyExternalChange === 'function'
    ) {
      global.EigoStorage.notifyExternalChange('battleStats');
    }
  }

  function persistStats(suppressNotify) {
    if (!statsCache) statsCache = createEmptyStats();
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(statsCache));
    } catch (_err) {
      // localStorage 無効・容量超過時はメモリ上で継続
    }
    notifyStorageChange(suppressNotify);
  }

  function createRunRecord(meta, startedAt) {
    return {
      startedAt,
      clearedFloors: 0,
      battles: 0,
      bossDefeats: 0,
      perfectClears: 0,
      gainedExp: 0,
      lastDungeonId: meta.id,
      lastDungeonName: meta.name,
      lastFloorLabel: meta.floorLabel,
    };
  }

  function extractDungeonMeta(dungeonState) {
    const validDungeonIds = getValidDungeonIdSet();
    if (!dungeonState || typeof dungeonState !== 'object') {
      return { id: null, name: '', floorIndex: 0, floorLabel: '' };
    }
    const dg = dungeonState.dungeon && typeof dungeonState.dungeon === 'object' ? dungeonState.dungeon : null;
    const rawId = dg && typeof dg.id === 'string' ? dg.id : null;
    const id = isValidDungeonId(rawId, validDungeonIds) ? rawId : null;
    const name = dg ? cleanText(dg.name, 40) : '';
    const floorIndex = clampInt(dungeonState.floorIndex, 0, 2);
    const floorLabel = cleanText(dungeonState.floorLabel, 20);
    return { id, name, floorIndex, floorLabel };
  }

  function ensureCurrentRun(stats, dungeonState, nowMs) {
    const meta = extractDungeonMeta(dungeonState);
    if (!stats.currentRun) {
      stats.currentRun = createRunRecord(meta, clampTimestamp(nowMs, Date.now()));
    } else if (meta.id || meta.name) {
      stats.currentRun.lastDungeonId = meta.id || stats.currentRun.lastDungeonId;
      stats.currentRun.lastDungeonName = meta.name || stats.currentRun.lastDungeonName;
      stats.currentRun.lastFloorLabel = meta.floorLabel || stats.currentRun.lastFloorLabel;
    }
    return stats.currentRun;
  }

  function ensureDailyEntry(stats, dateKey) {
    if (!stats.daily[dateKey]) {
      stats.daily[dateKey] = { a: 0, c: 0, f: 0 };
      trimDailyMap(stats.daily);
    }
    return stats.daily[dateKey];
  }

  // =========================================================================
  // Public Mutation APIs
  // =========================================================================

  function syncUnlockedTitles(level, opts) {
    const stats = loadStats();
    const safeLv = clampInt(level, 1, MAX_PLAYER_LEVEL);
    const idx = clampInt(Math.floor(safeLv / 5), 0, MAX_TITLE_INDEX);
    if (idx > stats.unlockedTitleMaxIndex) {
      stats.unlockedTitleMaxIndex = idx;
      persistStats(Boolean(opts && opts.suppressNotify));
    }
    return stats.unlockedTitleMaxIndex;
  }

  function finalizeCurrentRun(endReason, nowMs) {
    const stats = loadStats();
    const run = stats.currentRun;
    if (!run) return null;

    const safeNow = clampTimestamp(nowMs, Date.now());
    const reason = endReason === 'ko' ? 'ko' : 'return';
    let entry = null;

    if (run.battles > 0 || run.clearedFloors > 0) {
      const safeClearedFloors = clampInt(run.clearedFloors, 0, MAX_COUNT);
      entry = {
        id: `run_${safeNow}_${Math.random().toString(36).slice(2, 7)}`,
        endedAt: safeNow,
        clearedFloors: safeClearedFloors,
        battles: clampInt(run.battles, 0, MAX_COUNT),
        bossDefeats: clampInt(run.bossDefeats, 0, MAX_COUNT),
        perfectClears: clampInt(run.perfectClears, 0, safeClearedFloors),
        gainedExp: clampInt(run.gainedExp, 0, MAX_EXP_VALUE),
        lastDungeonId: run.lastDungeonId || null,
        lastDungeonName: cleanText(run.lastDungeonName, 40),
        lastFloorLabel: cleanText(run.lastFloorLabel, 20),
        endReason: reason,
      };
      stats.ranking.push(entry);
      stats.ranking.sort((a, b) => compareRankingEntries(a, b, 'floors'));
      if (stats.ranking.length > MAX_RANKING_ITEMS) {
        stats.ranking = stats.ranking.slice(0, MAX_RANKING_ITEMS);
      }
    }

    stats.currentRun = null;
    persistStats(false);
    return entry ? { ...entry } : null;
  }

  function startNewRun(dungeonState, nowMs) {
    const stats = loadStats();
    const safeNow = clampTimestamp(nowMs, Date.now());
    if (stats.currentRun) {
      finalizeCurrentRun('return', safeNow);
    }
    stats.currentRun = createRunRecord(extractDungeonMeta(dungeonState), safeNow);
    persistStats(false);
    return { ...stats.currentRun };
  }

  function recordAnswer(isCorrect, nowMs) {
    const stats = loadStats();
    const safeNow = clampTimestamp(nowMs, Date.now());
    const dateKey = getJstDateKey(safeNow);
    const correct = Boolean(isCorrect);

    stats.totals.totalAnswered = clampInt(stats.totals.totalAnswered + 1, 0, MAX_ANSWER_COUNT);
    if (correct) {
      stats.totals.totalCorrect = clampInt(
        stats.totals.totalCorrect + 1,
        0,
        stats.totals.totalAnswered
      );
    }

    const day = ensureDailyEntry(stats, dateKey);
    day.a = clampInt(day.a + 1, 0, MAX_ANSWER_COUNT);
    if (correct) {
      day.c = clampInt(day.c + 1, 0, day.a);
    }
    stats.lastAnswerDateKey = correct ? null : dateKey;
    persistStats(false);
    return { dateKey, totals: { ...stats.totals } };
  }

  function overrideLastAnswerToCorrect() {
    const stats = loadStats();
    const dateKey = stats.lastAnswerDateKey;
    if (!dateKey) {
      return { totals: { ...stats.totals } };
    }
    if (stats.totals.totalCorrect < stats.totals.totalAnswered) {
      stats.totals.totalCorrect += 1;
    }
    if (stats.daily[dateKey]) {
      const day = stats.daily[dateKey];
      if (day.c < day.a) {
        day.c += 1;
      }
    }
    stats.lastAnswerDateKey = null;
    persistStats(false);
    return { totals: { ...stats.totals } };
  }

  function recordBattle(dungeonState, nowMs) {
    const stats = loadStats();
    const run = ensureCurrentRun(stats, dungeonState, nowMs);
    stats.totals.totalBattles = clampInt(stats.totals.totalBattles + 1, 0, MAX_COUNT);
    run.battles = clampInt(run.battles + 1, 0, MAX_COUNT);
    if (run.battles > stats.totals.bestStreakBattles) {
      stats.totals.bestStreakBattles = run.battles;
    }
    persistStats(false);
    return {
      totalBattles: stats.totals.totalBattles,
      runBattles: run.battles,
      bestStreakBattles: stats.totals.bestStreakBattles,
    };
  }

  function recordRunExp(gainedExp) {
    const delta = clampInt(gainedExp, 0, MAX_EXP_VALUE);
    if (delta <= 0) return 0;
    const stats = loadStats();
    const run = ensureCurrentRun(stats, null, Date.now());
    run.gainedExp = clampInt(run.gainedExp + delta, 0, MAX_EXP_VALUE);
    persistStats(false);
    return run.gainedExp;
  }

  function recordBossDefeat(bossId, dungeonId, playerLevel, nowMs) {
    const stats = loadStats();
    const safeNow = clampTimestamp(nowMs, Date.now());
    const safeLv = clampInt(playerLevel, 1, MAX_PLAYER_LEVEL);
    const validBossIds = getValidBossIdSet();
    const resolvedBossId =
      typeof bossId === 'string' && bossId
        ? bossId
        : typeof dungeonId === 'string' && dungeonId
        ? `b_${dungeonId}`
        : null;

    stats.totals.bossDefeats = clampInt(stats.totals.bossDefeats + 1, 0, MAX_COUNT);
    const run = ensureCurrentRun(stats, null, safeNow);
    run.bossDefeats = clampInt(run.bossDefeats + 1, 0, MAX_COUNT);

    if (isValidBossId(resolvedBossId, validBossIds)) {
      const prev = stats.bosses[resolvedBossId];
      if (prev) {
        prev.defeats = clampInt(prev.defeats + 1, 1, MAX_COUNT);
      } else {
        stats.bosses[resolvedBossId] = {
          defeats: 1,
          firstAt: safeNow,
          firstLv: safeLv,
        };
      }
    }

    persistStats(false);
    return {
      bossDefeats: stats.totals.bossDefeats,
      bossEntry: resolvedBossId && stats.bosses[resolvedBossId] ? { ...stats.bosses[resolvedBossId] } : null,
    };
  }

  function recordFloorClear(opts) {
    const options = opts && typeof opts === 'object' ? opts : {};
    const stats = loadStats();
    const safeNow = clampTimestamp(options.nowMs, Date.now());
    const dateKey = getJstDateKey(safeNow);
    const isPerfect = Boolean(options.isPerfect);
    const safeLv = clampInt(options.playerLevel, 1, MAX_PLAYER_LEVEL);
    const meta = extractDungeonMeta(options.dungeonState);

    stats.totals.clearedFloors = clampInt(stats.totals.clearedFloors + 1, 0, MAX_COUNT);
    const run = ensureCurrentRun(stats, options.dungeonState, safeNow);
    run.clearedFloors = clampInt(run.clearedFloors + 1, 0, MAX_COUNT);
    if (meta.id) run.lastDungeonId = meta.id;
    if (meta.name) run.lastDungeonName = meta.name;
    if (meta.floorLabel) run.lastFloorLabel = meta.floorLabel;

    if (isPerfect) {
      stats.totals.perfectClears = clampInt(stats.totals.perfectClears + 1, 0, MAX_COUNT);
      run.perfectClears = clampInt(run.perfectClears + 1, 0, MAX_COUNT);
    }

    const day = ensureDailyEntry(stats, dateKey);
    day.f = clampInt(day.f + 1, 0, MAX_COUNT);

    if (meta.id) {
      const floorNum = clampInt(meta.floorIndex + 1, 1, 3);
      const prev = stats.dungeons[meta.id];
      if (prev) {
        prev.maxFloor = Math.max(prev.maxFloor, floorNum);
        prev.clears = clampInt(prev.clears + 1, 1, MAX_COUNT);
      } else {
        stats.dungeons[meta.id] = {
          maxFloor: floorNum,
          clears: 1,
          firstAt: safeNow,
          firstLv: safeLv,
        };
      }
    }

    persistStats(false);
    return {
      clearedFloors: stats.totals.clearedFloors,
      perfectClears: stats.totals.perfectClears,
      dungeonEntry: meta.id && stats.dungeons[meta.id] ? { ...stats.dungeons[meta.id] } : null,
    };
  }

  function recordDefeatAndFinalizeRun(nowMs) {
    const stats = loadStats();
    const safeNow = clampTimestamp(nowMs, Date.now());
    stats.totals.defeats = clampInt(stats.totals.defeats + 1, 0, MAX_COUNT);
    if (stats.currentRun) {
      return finalizeCurrentRun('ko', safeNow);
    }
    persistStats(false);
    return null;
  }

  // =========================================================================
  // Query, Cloud Snapshot & Reset APIs
  // =========================================================================

  function getState() {
    return cloneData(loadStats());
  }

  function getSortedRanking(sortKey) {
    const stats = loadStats();
    return stats.ranking
      .map((item) => ({ ...item }))
      .sort((a, b) => compareRankingEntries(a, b, sortKey));
  }

  function hasProgress() {
    const stats = loadStats();
    const t = stats.totals;
    if (
      t.clearedFloors > 0 ||
      t.totalBattles > 0 ||
      t.bestStreakBattles > 0 ||
      t.bossDefeats > 0 ||
      t.perfectClears > 0 ||
      t.defeats > 0 ||
      t.totalAnswered > 0
    ) {
      return true;
    }
    if (stats.ranking.length > 0) return true;
    if (Object.keys(stats.daily).length > 0) return true;
    if (Object.keys(stats.dungeons).length > 0) return true;
    if (Object.keys(stats.bosses).length > 0) return true;
    if (stats.currentRun && (stats.currentRun.battles > 0 || stats.currentRun.clearedFloors > 0)) {
      return true;
    }
    return false;
  }

  function resetAll(opts) {
    statsCache = createEmptyStats();
    try {
      global.localStorage.removeItem(STORAGE_KEY);
    } catch (_err) {
      // ignore
    }
    notifyStorageChange(Boolean(opts && opts.suppressNotify));
    return cloneData(statsCache);
  }

  function exportSnapshot() {
    return cloneData(loadStats());
  }

  function importSnapshot(raw, opts) {
    const options = opts && typeof opts === 'object' ? opts : {};
    const sanitized = raw ? sanitizeBattleStats(raw) : createEmptyStats();
    if (Number.isFinite(Number(options.fallbackLevel))) {
      const safeLv = clampInt(options.fallbackLevel, 1, MAX_PLAYER_LEVEL);
      const minIdx = clampInt(Math.floor(safeLv / 5), 0, MAX_TITLE_INDEX);
      if (minIdx > sanitized.unlockedTitleMaxIndex) {
        sanitized.unlockedTitleMaxIndex = minIdx;
      }
    }
    statsCache = sanitized;
    persistStats(Boolean(options.suppressNotify));
    return cloneData(statsCache);
  }

  function getComparisonSummary(raw, fallbackLevel) {
    const s = sanitizeBattleStats(raw);
    let unlockedTitleMaxIndex = s.unlockedTitleMaxIndex;
    if (Number.isFinite(Number(fallbackLevel))) {
      const safeLv = clampInt(fallbackLevel, 1, MAX_PLAYER_LEVEL);
      const minIdx = clampInt(Math.floor(safeLv / 5), 0, MAX_TITLE_INDEX);
      if (minIdx > unlockedTitleMaxIndex) {
        unlockedTitleMaxIndex = minIdx;
      }
    }
    return {
      clearedFloors: s.totals.clearedFloors,
      totalBattles: s.totals.totalBattles,
      bossDefeats: s.totals.bossDefeats,
      totalAnswered: s.totals.totalAnswered,
      totalCorrect: s.totals.totalCorrect,
      defeats: s.totals.defeats,
      unlockedTitleMaxIndex,
      rankingCount: s.ranking.length,
      dungeonCount: Object.keys(s.dungeons).length,
      bossCount: Object.keys(s.bosses).length,
      dailyCount: Object.keys(s.daily).length,
    };
  }

  global.EigoBattleStats = {
    STORAGE_KEY,
    MAX_DAILY_DAYS,
    MAX_RANKING_ITEMS,
    RANKING_SORT_KEYS,
    getJstDateKey,
    formatJstDate,
    formatJstDateTime,
    isValidDateKey,
    sanitizeBattleStats,
    getState,
    getSortedRanking,
    syncUnlockedTitles,
    startNewRun,
    recordAnswer,
    overrideLastAnswerToCorrect,
    recordBattle,
    recordRunExp,
    recordBossDefeat,
    recordFloorClear,
    finalizeCurrentRun,
    recordDefeatAndFinalizeRun,
    hasProgress,
    resetAll,
    exportSnapshot,
    importSnapshot,
    getComparisonSummary,
  };
})(window);
