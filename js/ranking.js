/**
 * Eigo Quest — 全プレイヤー累計戦績ランキング（#33）
 *
 * - ゼロビルド（IIFE + window.EigoRanking）
 * - 単方向依存: EigoStorage / EigoBattleStats / EigoCloudSync → EigoRanking ← battle-record-ui.js / app.js
 * - 公開コレクション rankings/{rankingKey}（1プレイヤー＝1ドキュメント・Auth UID 非露出）
 * - 単一フィールド orderBy(axis, 'desc').limit(20) ＋ クライアント側タイブレーク整列
 * - 60秒インメモリキャッシュ ＋ 進行中リクエスト重複排除
 */
(function (global) {
  'use strict';

  const CACHE_TTL_MS = 60000;
  const TOP_LIMIT = 20;
  const MAX_COUNT = 999999;
  const MAX_EXP = 9999999;

  const SORT_AXES = Object.freeze({
    floors: 'clearedFloors',
    battles: 'battles',
    bosses: 'bossDefeats',
    perfects: 'perfectClears',
    exp: 'exp',
  });

  const TIEBREAK_FIELDS = Object.freeze([
    'clearedFloors',
    'battles',
    'bossDefeats',
    'perfectClears',
    'exp',
    'level',
  ]);

  let deps = {
    getFirestore: null,
    getAuthState: null,
    getServerTimestamp: null,
    ensureProfileSynced: null,
    now: null,
  };

  const cacheByAxis = Object.create(null);
  const inFlightByAxis = Object.create(null);
  const requestSeqByAxis = Object.create(null);
  let cacheGeneration = 0;

  function getNow() {
    return typeof deps.now === 'function' ? deps.now() : Date.now();
  }

  function resolveFirestore() {
    if (typeof deps.getFirestore === 'function') {
      return deps.getFirestore();
    }
    if (global.EigoCloudSync && typeof global.EigoCloudSync.getFirestore === 'function') {
      return global.EigoCloudSync.getFirestore();
    }
    return null;
  }

  function resolveAuthState() {
    if (typeof deps.getAuthState === 'function') {
      return deps.getAuthState() || { signedIn: false, user: null };
    }
    const cs = global.EigoCloudSync;
    if (!cs) return { signedIn: false, user: null };
    const st = typeof cs.getState === 'function' ? cs.getState() : { signedIn: false };
    const user = typeof cs.getCurrentUser === 'function' ? cs.getCurrentUser() : null;
    return {
      signedIn: Boolean(st && st.signedIn && user && user.uid),
      user: user || null,
    };
  }

  function resolveServerTimestamp() {
    if (typeof deps.getServerTimestamp === 'function') {
      return deps.getServerTimestamp();
    }
    if (global.EigoCloudSync && typeof global.EigoCloudSync.getServerTimestamp === 'function') {
      return global.EigoCloudSync.getServerTimestamp();
    }
    return getNow();
  }

  function resolveEnsureProfileSynced() {
    if (typeof deps.ensureProfileSynced === 'function') {
      return Promise.resolve(deps.ensureProfileSynced());
    }
    if (global.EigoCloudSync && typeof global.EigoCloudSync.ensureProfileSynced === 'function') {
      return Promise.resolve(global.EigoCloudSync.ensureProfileSynced());
    }
    return Promise.resolve(false);
  }

  function clampInt(val, min, max, fallback) {
    if (
      val === null ||
      val === undefined ||
      typeof val === 'boolean' ||
      (typeof val === 'string' && val.trim() === '')
    ) {
      return fallback;
    }
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.floor(n)));
  }

  function extractTimestampMs(val) {
    if (!val) return 0;
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      return Math.floor(val);
    }
    if (typeof val === 'object') {
      if (typeof val.toMillis === 'function') {
        try {
          const ms = Number(val.toMillis());
          return Number.isFinite(ms) && ms > 0 ? Math.floor(ms) : 0;
        } catch (_err) {
          return 0;
        }
      }
      if (typeof val.seconds === 'number' && Number.isFinite(val.seconds)) {
        return Math.max(0, Math.floor(val.seconds * 1000));
      }
    }
    return 0;
  }

  function isOfflineError(err) {
    const code = err && err.code ? String(err.code) : '';
    return (
      (typeof navigator !== 'undefined' && navigator.onLine === false) ||
      code.includes('unavailable') ||
      code.includes('network')
    );
  }

  function normalizeAxis(axis) {
    return Object.prototype.hasOwnProperty.call(SORT_AXES, axis) ? axis : 'floors';
  }

  function resolveTitleText(titleIndex) {
    const Storage = global.EigoStorage;
    const titles = Storage && Array.isArray(Storage.LEVEL_TITLES) ? Storage.LEVEL_TITLES : [];
    const idx = clampInt(titleIndex, 0, Math.max(0, titles.length - 1), 0);
    return titles[idx] || titles[0] || '';
  }

  function sanitizeRankingEntry(id, raw) {
    const Storage = global.EigoStorage;
    const src = raw && typeof raw === 'object' ? raw : {};
    const maxLen = Storage && Storage.PLAYER_NAME_MAX_LENGTH ? Storage.PLAYER_NAME_MAX_LENGTH : 12;
    const rawName =
      typeof src.playerName === 'string'
        ? Storage && typeof Storage.sanitizePlayerName === 'function'
          ? Storage.sanitizePlayerName(src.playerName).slice(0, maxLen)
          : src.playerName.trim().slice(0, maxLen)
        : '';
    const defaultName = (Storage && Storage.DEFAULT_PLAYER_NAME) || '名もなき見習い';
    const playerName = rawName || defaultName;
    const level = clampInt(src.level, 1, 50, 1);
    const defaultTitleIdx = Math.min(10, Math.floor(level / 5));
    const titleIndex = clampInt(src.titleIndex, 0, 10, defaultTitleIdx);
    const clearedFloors = clampInt(src.clearedFloors, 0, MAX_COUNT, 0);
    const battles = clampInt(src.battles, 0, MAX_COUNT, 0);
    const bossDefeats = clampInt(src.bossDefeats, 0, MAX_COUNT, 0);
    const perfectClears = clampInt(src.perfectClears, 0, clearedFloors, 0);
    const exp = clampInt(src.exp, 0, MAX_EXP, 0);
    const updatedAtMs = extractTimestampMs(src.updatedAt);

    return {
      rankingKey: String(id || ''),
      playerName,
      level,
      titleIndex,
      title: resolveTitleText(titleIndex),
      clearedFloors,
      battles,
      bossDefeats,
      perfectClears,
      exp,
      updatedAtMs,
    };
  }

  function compareGlobalEntries(a, b, axis) {
    const normAxis = normalizeAxis(axis);
    const primaryField = SORT_AXES[normAxis];
    if (b[primaryField] !== a[primaryField]) {
      return b[primaryField] - a[primaryField];
    }
    for (let i = 0; i < TIEBREAK_FIELDS.length; i += 1) {
      const f = TIEBREAK_FIELDS[i];
      if (f === primaryField) continue;
      if (b[f] !== a[f]) {
        return b[f] - a[f];
      }
    }
    const aTime = a.updatedAtMs > 0 ? a.updatedAtMs : Number.MAX_SAFE_INTEGER;
    const bTime = b.updatedAtMs > 0 ? b.updatedAtMs : Number.MAX_SAFE_INTEGER;
    if (aTime !== bTime) {
      return aTime - bTime;
    }
    return String(a.rankingKey || '').localeCompare(String(b.rankingKey || ''));
  }

  function buildOwnRankingPayload() {
    const Storage = global.EigoStorage;
    const BattleStats = global.EigoBattleStats;
    if (!Storage || !BattleStats) return null;

    const authState = resolveAuthState();
    if (!authState.signedIn) return null;

    const rawName = Storage.getPlayerName();
    const defaultName = Storage.DEFAULT_PLAYER_NAME || '名もなき見習い';
    if (!rawName || rawName === defaultName) return null;

    if (typeof Storage.validatePlayerName === 'function') {
      const v = Storage.validatePlayerName(rawName);
      if (!v.ok) return null;
    }

    const exp = clampInt(Storage.getTotalExp(), 0, MAX_EXP, 0);
    const lvInfo = Storage.getLevelInfo(exp);
    const level = clampInt(lvInfo.level, 1, 50, 1);
    const titleIndex = clampInt(
      lvInfo.titleIndex !== undefined ? lvInfo.titleIndex : Math.floor(level / 5),
      0,
      10,
      0
    );

    const stats = BattleStats.getState();
    const totals = (stats && stats.totals) || {};
    const clearedFloors = clampInt(totals.clearedFloors, 0, MAX_COUNT, 0);
    const battles = clampInt(totals.totalBattles, 0, MAX_COUNT, 0);
    const bossDefeats = clampInt(totals.bossDefeats, 0, MAX_COUNT, 0);
    const perfectClears = clampInt(totals.perfectClears, 0, clearedFloors, 0);

    return {
      playerName: rawName,
      level,
      titleIndex,
      clearedFloors,
      battles,
      bossDefeats,
      perfectClears,
      exp,
      updatedAt: resolveServerTimestamp(),
    };
  }

  function getOwnDisplaySummary() {
    const Storage = global.EigoStorage;
    const payload = buildOwnRankingPayload();
    if (!payload) return null;
    const rankingKey = Storage && typeof Storage.getRankingKey === 'function' ? Storage.getRankingKey() : '';
    return sanitizeRankingEntry(rankingKey, payload);
  }

  function invalidateCache() {
    cacheGeneration += 1;
    Object.keys(cacheByAxis).forEach((k) => {
      delete cacheByAxis[k];
    });
    Object.keys(inFlightByAxis).forEach((k) => {
      delete inFlightByAxis[k];
    });
  }

  function fetchRanking(axis, options) {
    const normAxis = normalizeAxis(axis);
    const opts = options || {};
    const forceRefresh = Boolean(opts.forceRefresh);
    const cached = cacheByAxis[normAxis] || null;
    const nowMs = getNow();

    if (!forceRefresh && cached && nowMs - cached.fetchedAt < CACHE_TTL_MS) {
      return Promise.resolve({
        ok: true,
        axis: normAxis,
        entries: cached.entries.slice(),
        fetchedAt: cached.fetchedAt,
        fromCache: true,
      });
    }

    if (!forceRefresh && inFlightByAxis[normAxis]) {
      return inFlightByAxis[normAxis];
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return Promise.resolve({
        ok: false,
        reason: 'offline',
        axis: normAxis,
        entries: cached ? cached.entries.slice() : [],
        fetchedAt: cached ? cached.fetchedAt : null,
      });
    }

    const db = resolveFirestore();
    if (!db || typeof db.collection !== 'function') {
      return Promise.resolve({
        ok: false,
        reason: 'disabled',
        axis: normAxis,
        entries: [],
        fetchedAt: null,
      });
    }

    const field = SORT_AXES[normAxis];
    const reqGen = cacheGeneration;
    const reqSeq = (requestSeqByAxis[normAxis] || 0) + 1;
    requestSeqByAxis[normAxis] = reqSeq;

    const req = Promise.resolve()
      .then(() => db.collection('rankings').orderBy(field, 'desc').limit(TOP_LIMIT).get())
      .then((querySnap) => {
        const docs = querySnap && Array.isArray(querySnap.docs) ? querySnap.docs : [];
        const entries = docs
          .map((doc) => {
            const data = typeof doc.data === 'function' ? doc.data() : doc.data;
            return sanitizeRankingEntry(doc.id, data);
          })
          .sort((a, b) => compareGlobalEntries(a, b, normAxis))
          .slice(0, TOP_LIMIT);
        const fetchedAt = getNow();
        if (reqGen === cacheGeneration && reqSeq === requestSeqByAxis[normAxis]) {
          cacheByAxis[normAxis] = { entries, fetchedAt };
        }
        if (inFlightByAxis[normAxis] === req) {
          delete inFlightByAxis[normAxis];
        }
        return {
          ok: true,
          axis: normAxis,
          entries: entries.slice(),
          fetchedAt,
          fromCache: false,
        };
      })
      .catch((err) => {
        if (inFlightByAxis[normAxis] === req) {
          delete inFlightByAxis[normAxis];
        }
        const offline = isOfflineError(err);
        const latestCached = cacheByAxis[normAxis] || null;
        return {
          ok: false,
          reason: offline ? 'offline' : 'error',
          axis: normAxis,
          entries: latestCached ? latestCached.entries.slice() : [],
          fetchedAt: latestCached ? latestCached.fetchedAt : null,
        };
      });

    inFlightByAxis[normAxis] = req;
    return req;
  }

  function publishOwnRanking() {
    const Storage = global.EigoStorage;
    const db = resolveFirestore();
    const authState = resolveAuthState();
    if (!db || !authState.signedIn || !Storage) {
      return Promise.resolve({ ok: false, reason: 'not_signed_in' });
    }
    const payload = buildOwnRankingPayload();
    if (!payload) {
      return Promise.resolve({ ok: false, reason: 'not_eligible' });
    }

    // Firestore Rules の get() 検証を通すため、必ず users/{uid}/save/profile の rankingKey 保存完了後に書き込む
    return resolveEnsureProfileSynced()
      .then((profileReady) => {
        if (!profileReady) {
          return { ok: false, reason: 'profile_not_synced' };
        }
        const rankingKey = Storage.getRankingKey();
        if (!Storage.isValidRankingKey(rankingKey)) {
          return { ok: false, reason: 'invalid_key' };
        }
        return db
          .collection('rankings')
          .doc(rankingKey)
          .set(payload)
          .then(() => {
            invalidateCache();
            return { ok: true, rankingKey };
          });
      })
      .catch((err) => {
        const offline = isOfflineError(err);
        const code = err && err.code ? String(err.code) : '';
        return { ok: false, reason: offline ? 'offline' : 'error', code };
      });
  }

  function deleteOwnRanking() {
    const Storage = global.EigoStorage;
    const db = resolveFirestore();
    const authState = resolveAuthState();
    if (!db || !authState.signedIn || !Storage) {
      return Promise.resolve({ ok: false, reason: 'not_signed_in' });
    }
    const rankingKey = Storage.getRankingKey();
    if (!Storage.isValidRankingKey(rankingKey)) {
      return Promise.resolve({ ok: false, reason: 'no_key' });
    }

    return resolveEnsureProfileSynced()
      .then((profileReady) => {
        if (!profileReady) {
          return { ok: false, reason: 'profile_not_synced' };
        }
        return db
          .collection('rankings')
          .doc(rankingKey)
          .delete()
          .then(() => {
            invalidateCache();
            return { ok: true, rankingKey };
          });
      })
      .catch((err) => {
        const offline = isOfflineError(err);
        const code = err && err.code ? String(err.code) : '';
        return { ok: false, reason: offline ? 'offline' : 'error', code };
      });
  }

  function init(options) {
    const opts = options || {};
    deps.getFirestore = typeof opts.getFirestore === 'function' ? opts.getFirestore : null;
    deps.getAuthState = typeof opts.getAuthState === 'function' ? opts.getAuthState : null;
    deps.getServerTimestamp =
      typeof opts.getServerTimestamp === 'function' ? opts.getServerTimestamp : null;
    deps.ensureProfileSynced =
      typeof opts.ensureProfileSynced === 'function' ? opts.ensureProfileSynced : null;
    deps.now = typeof opts.now === 'function' ? opts.now : null;
    invalidateCache();
  }

  global.EigoRanking = {
    CACHE_TTL_MS,
    TOP_LIMIT,
    SORT_AXES,
    init,
    normalizeAxis,
    buildOwnRankingPayload,
    getOwnDisplaySummary,
    sanitizeRankingEntry,
    compareGlobalEntries,
    fetchRanking,
    publishOwnRanking,
    deleteOwnRanking,
    invalidateCache,
  };
})(window);
