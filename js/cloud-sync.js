/**
 * Eigo Quest — Firebase Authentication（Googleログイン）＋ Cloud Firestore 同期
 *
 * - 未ログイン時は localStorage のみで動作（ゲストモード維持）
 * - ログイン時は users/{uid}/save/profile の 1 ドキュメントへ 300ms デバウンスで自動同期（強制ON）
 * - 効果音 ON/OFF・ダークモード設定は端末ローカル専用のため同期対象外
 * - Google の本名・メールアドレス・プロフィール画像等の個人情報は Firestore へ保存しない
 * - #33: rankingKey の自動付与・保持・signOut 時ローカルクリア
 * - #34: player_names/{sha256(trimmedName)} による一意予約・レイジー移行・重複時の例外変更・手動同期
 */
(function (global) {
  'use strict';

  const LAST_SYNCED_UID_KEY = 'eigo_quest_cloud_uid_v1';
  const DEBOUNCE_MS = 300;

  let fb = null;
  let auth = null;
  let db = null;
  let currentUser = null;
  let isSyncEnabled = false;
  let profileSyncedUid = '';
  let rankingOwnerClaimedUid = '';
  let rankingOwnerClaimedKey = '';
  let pushTimer = null;
  let unsubscribeStorage = null;
  let unsubscribeAuth = null;
  let unsubscribeOnline = null;

  let callbacks = {
    onStateChange: null,
    onDataApplied: null,
    onConflict: null,
    onNameDuplicate: null,
  };

  let state = {
    status: 'disabled', // 'disabled' | 'signed_out' | 'signing_in' | 'syncing' | 'synced' | 'offline' | 'error'
    signedIn: false,
    message: '',
  };

  function emitState(patch) {
    state = { ...state, ...patch };
    if (typeof callbacks.onStateChange === 'function') {
      try {
        callbacks.onStateChange({ ...state });
      } catch (_err) {
        // ignore UI callback error
      }
    }
  }

  function hasValidConfig(cfg) {
    return Boolean(
      cfg &&
      typeof cfg === 'object' &&
      typeof cfg.apiKey === 'string' && cfg.apiKey.trim() &&
      typeof cfg.authDomain === 'string' && cfg.authDomain.trim() &&
      typeof cfg.projectId === 'string' && cfg.projectId.trim()
    );
  }

  function isOfflineError(err) {
    const code = err && err.code ? String(err.code) : '';
    return (
      (typeof navigator !== 'undefined' && navigator.onLine === false) ||
      code.includes('unavailable') ||
      code.includes('network')
    );
  }

  function handleOnline() {
    if (!currentUser || state.status !== 'offline') return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    emitState({
      status: 'synced',
      signedIn: true,
      message: 'オンライン復帰（同期可能）',
    });
  }

  function getServerTimestamp() {
    if (
      fb &&
      fb.firestore &&
      fb.firestore.FieldValue &&
      typeof fb.firestore.FieldValue.serverTimestamp === 'function'
    ) {
      return fb.firestore.FieldValue.serverTimestamp();
    }
    return Date.now();
  }

  function getLastSyncedUid() {
    try {
      return global.localStorage.getItem(LAST_SYNCED_UID_KEY) || '';
    } catch (_err) {
      return '';
    }
  }

  function setLastSyncedUid(uid) {
    try {
      if (uid) {
        global.localStorage.setItem(LAST_SYNCED_UID_KEY, String(uid));
      } else {
        global.localStorage.removeItem(LAST_SYNCED_UID_KEY);
      }
    } catch (_err) {
      // ignore
    }
  }

  function getProfileDocRef(uid) {
    return db.collection('users').doc(uid).collection('save').doc('profile');
  }

  function sanitizeCandidateName(raw) {
    if (typeof raw !== 'string') return '';
    if (global.EigoStorage && typeof global.EigoStorage.sanitizePlayerName === 'function') {
      return global.EigoStorage.sanitizePlayerName(raw).slice(0, 12);
    }
    return raw.trim().slice(0, 12);
  }

  function isSameProgress(cloudData, localData) {
    if (!cloudData || !localData) return false;
    const cName = sanitizeCandidateName(cloudData.playerName);
    const lName = sanitizeCandidateName(localData.playerName);
    if (cName !== lName) return false;
    if ((Number(cloudData.exp) || 0) !== (Number(localData.exp) || 0)) return false;
    if ((Number(cloudData.hp) || 0) !== (Number(localData.hp) || 0)) return false;
    const cHistCount = cloudData.history && typeof cloudData.history === 'object'
      ? Object.keys(cloudData.history).length
      : 0;
    const lHistCount = localData.history && typeof localData.history === 'object'
      ? Object.keys(localData.history).length
      : 0;
    if (cHistCount !== lHistCount) return false;
    const cAuto = cloudData.autosave ? JSON.stringify(cloudData.autosave) : '';
    const lAuto = localData.autosave ? JSON.stringify(localData.autosave) : '';
    if (cAuto !== lAuto) return false;
    if (
      global.EigoBattleStats &&
      typeof global.EigoBattleStats.getComparisonSummary === 'function'
    ) {
      const resolveLevel =
        global.EigoStorage && typeof global.EigoStorage.getLevelInfo === 'function'
          ? (expVal) => global.EigoStorage.getLevelInfo(Math.max(0, Number(expVal) || 0)).level
          : () => undefined;
      const cBs = JSON.stringify(
        global.EigoBattleStats.getComparisonSummary(cloudData.battleStats || null, resolveLevel(cloudData.exp))
      );
      const lBs = JSON.stringify(
        global.EigoBattleStats.getComparisonSummary(localData.battleStats || null, resolveLevel(localData.exp))
      );
      if (cBs !== lBs) return false;
    }
    return true;
  }

  function hashPlayerName(trimmedName) {
    const text = String(trimmedName || '');
    const subtle = global.crypto && global.crypto.subtle;
    if (!subtle || typeof subtle.digest !== 'function' || typeof TextEncoder === 'undefined') {
      const err = new Error('Web Crypto API is unavailable');
      err.code = 'web_crypto_unavailable';
      return Promise.reject(err);
    }
    const bytes = new TextEncoder().encode(text);
    return subtle.digest('SHA-256', bytes).then((buf) => {
      const arr = new Uint8Array(buf);
      let hex = '';
      for (let i = 0; i < arr.length; i += 1) {
        hex += arr[i].toString(16).padStart(2, '0');
      }
      return hex;
    });
  }

  function reservePlayerName(rawName) {
    if (!db || !currentUser) {
      return Promise.resolve({ ok: false, status: 'not_signed_in', hash: '' });
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return Promise.resolve({ ok: false, status: 'offline', hash: '' });
    }
    const Storage = global.EigoStorage;
    const validated =
      Storage && typeof Storage.validatePlayerName === 'function'
        ? Storage.validatePlayerName(rawName)
        : { ok: Boolean(sanitizeCandidateName(rawName)), name: sanitizeCandidateName(rawName), reason: 'empty', message: '名前を入力してください。' };
    if (!validated.ok) {
      return Promise.resolve({
        ok: false,
        status: 'invalid',
        reason: validated.reason,
        message: validated.message,
        hash: '',
      });
    }

    const targetName = validated.name;
    const uid = currentUser.uid;
    return hashPlayerName(targetName)
      .then((hash) => {
        const nameRef = db.collection('player_names').doc(hash);
        const claimPayload = {
          ownerUid: uid,
          createdAt: getServerTimestamp(),
        };
        const runOp =
          typeof db.runTransaction === 'function'
            ? db.runTransaction((tx) =>
                tx.get(nameRef).then((snap) => {
                  const exists = snap && (typeof snap.exists === 'function' ? snap.exists() : Boolean(snap.exists));
                  if (exists) {
                    return { ok: true, status: 'owned', hash, name: targetName };
                  }
                  tx.set(nameRef, claimPayload);
                  return { ok: true, status: 'claimed', hash, name: targetName };
                })
              )
            : nameRef.get().then((snap) => {
                const exists = snap && (typeof snap.exists === 'function' ? snap.exists() : Boolean(snap.exists));
                if (exists) {
                  return { ok: true, status: 'owned', hash, name: targetName };
                }
                return nameRef.set(claimPayload).then(() => ({
                  ok: true,
                  status: 'claimed',
                  hash,
                  name: targetName,
                }));
              });

        return runOp.catch((err) => {
          const code = err && err.code ? String(err.code) : '';
          if (code.includes('permission-denied') || code.includes('already-exists')) {
            return { ok: false, status: 'taken', hash, name: targetName };
          }
          if (isOfflineError(err)) {
            return { ok: false, status: 'offline', hash, name: targetName };
          }
          return { ok: false, status: 'error', hash, name: targetName, code };
        });
      })
      .catch((err) => {
        const code = err && err.code ? String(err.code) : '';
        if (code === 'web_crypto_unavailable') {
          return { ok: false, status: 'web_crypto_unavailable', hash: '' };
        }
        return { ok: false, status: 'error', hash: '', code };
      });
  }

  function claimRankingKeyOwner(rankingKey) {
    if (!db || !currentUser) {
      return Promise.resolve({ ok: false, status: 'not_signed_in', rankingKey: '' });
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return Promise.resolve({ ok: false, status: 'offline', rankingKey: '' });
    }
    const Storage = global.EigoStorage;
    const key = typeof rankingKey === 'string' ? rankingKey.trim() : '';
    const isValid =
      Storage && typeof Storage.isValidRankingKey === 'function'
        ? Storage.isValidRankingKey(key)
        : /^[a-zA-Z0-9_-]{16,64}$/.test(key);
    if (!isValid) {
      return Promise.resolve({ ok: false, status: 'invalid', rankingKey: '' });
    }

    const uid = currentUser.uid;
    const ownerRef = db.collection('ranking_owners').doc(key);
    const claimPayload = {
      ownerUid: uid,
      createdAt: getServerTimestamp(),
    };

    return Promise.resolve()
      .then(() => {
        if (typeof db.runTransaction === 'function') {
          return db.runTransaction((tx) =>
            tx.get(ownerRef).then((snap) => {
              const exists =
                snap && (typeof snap.exists === 'function' ? snap.exists() : Boolean(snap.exists));
              if (exists) {
                return { ok: true, status: 'owned', rankingKey: key };
              }
              tx.set(ownerRef, claimPayload);
              return { ok: true, status: 'claimed', rankingKey: key };
            })
          );
        }
        return ownerRef.get().then((snap) => {
          const exists =
            snap && (typeof snap.exists === 'function' ? snap.exists() : Boolean(snap.exists));
          if (exists) {
            return { ok: true, status: 'owned', rankingKey: key };
          }
          return ownerRef.set(claimPayload).then(() => ({
            ok: true,
            status: 'claimed',
            rankingKey: key,
          }));
        });
      })
      .catch((err) => {
        const code = err && err.code ? String(err.code) : '';
        if (code.includes('permission-denied') || code.includes('already-exists')) {
          return { ok: false, status: 'taken', rankingKey: key };
        }
        if (isOfflineError(err)) {
          return { ok: false, status: 'offline', rankingKey: key };
        }
        return { ok: false, status: 'error', rankingKey: key, code };
      });
  }

  function triggerRankingPublishIfEligible() {
    if (
      global.EigoRanking &&
      typeof global.EigoRanking.publishOwnRanking === 'function' &&
      global.EigoStorage &&
      typeof global.EigoStorage.hasPlayerName === 'function' &&
      global.EigoStorage.hasPlayerName()
    ) {
      return global.EigoRanking.publishOwnRanking().catch(() => ({ ok: false, reason: 'error' }));
    }
    return Promise.resolve({ ok: false, reason: 'skipped' });
  }

  function pushNow() {
    if (!db || !currentUser || !isSyncEnabled || !global.EigoStorage) {
      return Promise.resolve(false);
    }
    if (typeof global.EigoStorage.ensureRankingKey === 'function') {
      global.EigoStorage.ensureRankingKey();
    }
    const snapshot = global.EigoStorage.exportCloudSnapshot();
    const uid = currentUser.uid;
    const docRef = getProfileDocRef(uid);
    emitState({ status: 'syncing', signedIn: true, message: '同期中…' });
    return docRef
      .set(snapshot)
      .then(() => {
        profileSyncedUid = uid;
        setLastSyncedUid(uid);
        emitState({ status: 'synced', signedIn: true, message: 'クラウド同期済み' });
        return true;
      })
      .catch((err) => {
        const offline = isOfflineError(err);
        emitState({
          status: offline ? 'offline' : 'error',
          signedIn: true,
          message: offline ? 'オフライン保存中（復帰時に同期）' : '同期エラー（ローカルに保存済み）',
        });
        return false;
      });
  }

  function ensureProfileSynced() {
    if (!db || !currentUser || !isSyncEnabled || !global.EigoStorage) {
      return Promise.resolve(false);
    }
    const uid = currentUser.uid;
    const key =
      typeof global.EigoStorage.getRankingKey === 'function'
        ? global.EigoStorage.getRankingKey()
        : '';
    const validKey =
      typeof global.EigoStorage.isValidRankingKey === 'function' &&
      global.EigoStorage.isValidRankingKey(key);

    const ensureProfilePromise =
      profileSyncedUid === uid && validKey ? Promise.resolve(true) : pushNow();

    return ensureProfilePromise.then((profileOk) => {
      if (!profileOk || !currentUser || currentUser.uid !== uid || !isSyncEnabled) {
        return false;
      }
      const latestKey =
        typeof global.EigoStorage.getRankingKey === 'function'
          ? global.EigoStorage.getRankingKey()
          : '';
      if (
        typeof global.EigoStorage.isValidRankingKey !== 'function' ||
        !global.EigoStorage.isValidRankingKey(latestKey)
      ) {
        return false;
      }
      if (rankingOwnerClaimedUid === uid && rankingOwnerClaimedKey === latestKey) {
        return true;
      }
      return claimRankingKeyOwner(latestKey).then((claimRes) => {
        if (!currentUser || currentUser.uid !== uid) {
          return false;
        }
        if (claimRes && claimRes.ok) {
          rankingOwnerClaimedUid = uid;
          rankingOwnerClaimedKey = latestKey;
          return true;
        }
        return false;
      });
    });
  }

  function schedulePush() {
    if (!isSyncEnabled || !currentUser) return;
    if (pushTimer) {
      global.clearTimeout(pushTimer);
    }
    pushTimer = global.setTimeout(() => {
      pushTimer = null;
      pushNow();
    }, DEBOUNCE_MS);
  }

  function applyCloudAndFinishSync(user, cloudData, options) {
    const opts = options || {};
    const Storage = global.EigoStorage;
    Storage.importCloudSnapshot(cloudData);
    setLastSyncedUid(user.uid);
    isSyncEnabled = true;

    const hasValidCloudKey =
      typeof Storage.isValidRankingKey === 'function' &&
      Storage.isValidRankingKey(cloudData && cloudData.rankingKey);

    if (hasValidCloudKey) {
      profileSyncedUid = user.uid;
      emitState({
        status: 'synced',
        signedIn: true,
        message: opts.appliedMessage || 'クラウド同期済み',
      });
      if (typeof callbacks.onDataApplied === 'function') {
        callbacks.onDataApplied('cloud');
      }
      if (opts.publishRanking) {
        triggerRankingPublishIfEligible();
      }
      return true;
    }

    // 旧クラウドに rankingKey が無い場合（名前あり時または明示要求時）は rankingKey を補完保存
    if (opts.ensureRankingKeyPush) {
      return pushNow().then((pushed) => {
        if (typeof callbacks.onDataApplied === 'function') {
          callbacks.onDataApplied('cloud');
        }
        if (pushed && opts.publishRanking) {
          return triggerRankingPublishIfEligible().then(() => true);
        }
        return pushed;
      });
    }

    emitState({
      status: 'synced',
      signedIn: true,
      message: opts.appliedMessage || 'クラウド同期済み',
    });
    if (typeof callbacks.onDataApplied === 'function') {
      callbacks.onDataApplied('cloud');
    }
    return true;
  }

  function finalizeSyncWithNameCheck(user, source, snapshotToApply, options) {
    const opts = options || {};
    const Storage = global.EigoStorage;
    const candidateName =
      source === 'cloud' && snapshotToApply
        ? sanitizeCandidateName(snapshotToApply.playerName)
        : Storage.getPlayerName();

    // 名前未設定時は既存同期 thenable 単体テスト互換のため async/await を挟まず .then() で完了させる
    if (!candidateName) {
      if (source === 'cloud' && snapshotToApply) {
        return applyCloudAndFinishSync(user, snapshotToApply, opts);
      }
      setLastSyncedUid(user.uid);
      isSyncEnabled = true;
      return pushNow();
    }

    // 名前設定済み時は player_names/{hash} のレイジー移行・重複チェックを実行
    return reservePlayerName(candidateName).then((res) => {
      if (!currentUser || currentUser.uid !== user.uid) {
        return false;
      }
      if (res.ok) {
        if (source === 'cloud' && snapshotToApply) {
          return applyCloudAndFinishSync(user, snapshotToApply, {
            ...opts,
            ensureRankingKeyPush: true,
            publishRanking: true,
          });
        }
        setLastSyncedUid(user.uid);
        isSyncEnabled = true;
        return pushNow().then((pushed) => {
          if (pushed) {
            return triggerRankingPublishIfEligible().then(() => true);
          }
          return false;
        });
      }

      if (res.status === 'taken') {
        isSyncEnabled = false;
        emitState({
          status: 'syncing',
          signedIn: true,
          message: '主人公名の変更が必要です',
        });

        if (typeof callbacks.onNameDuplicate === 'function') {
          callbacks.onNameDuplicate({
            currentName: candidateName,
            source,
            rename: (newName) => {
              const v = Storage.validatePlayerName(newName);
              if (!v.ok) {
                return Promise.resolve({
                  ok: false,
                  status: 'invalid',
                  reason: v.reason,
                  message: v.message,
                });
              }
              return reservePlayerName(v.name).then((r2) => {
                if (!r2.ok) return r2;
                if (source === 'cloud' && snapshotToApply) {
                  Storage.importCloudSnapshot(snapshotToApply);
                }
                const renamed = Storage.renamePlayerNameForDuplicate(v.name, { suppressNotify: true });
                if (!renamed.ok) {
                  return {
                    ok: false,
                    status: 'invalid',
                    reason: renamed.reason,
                    message: renamed.message,
                  };
                }
                setLastSyncedUid(user.uid);
                isSyncEnabled = true;
                return pushNow().then((pushed) => {
                  const done = () => {
                    if (typeof callbacks.onDataApplied === 'function') {
                      callbacks.onDataApplied('rename');
                    }
                    return { ok: true, name: renamed.name, pushed };
                  };
                  if (pushed) {
                    return triggerRankingPublishIfEligible().then(done);
                  }
                  return done();
                });
              });
            },
            cancel: () => signOut(),
          });
          return false;
        }
        return signOut().then(() => false);
      }

      // オフライン・一時エラー時はローカル継続できるようフォールバック
      if (source === 'cloud' && snapshotToApply) {
        Storage.importCloudSnapshot(snapshotToApply);
        if (typeof callbacks.onDataApplied === 'function') {
          callbacks.onDataApplied('cloud');
        }
      }
      isSyncEnabled = true;
      emitState({
        status: res.status === 'offline' ? 'offline' : 'error',
        signedIn: true,
        message:
          res.status === 'offline'
            ? 'オフライン（ローカルデータで継続中）'
            : '名前の確認に失敗（ローカルで継続中）',
      });
      return false;
    });
  }

  function handleSignedInUser(user) {
    currentUser = user;
    isSyncEnabled = false;
    profileSyncedUid = '';
    rankingOwnerClaimedUid = '';
    rankingOwnerClaimedKey = '';
    emitState({ status: 'syncing', signedIn: true, message: 'クラウド確認中…' });

    const docRef = getProfileDocRef(user.uid);
    return docRef
      .get()
      .then((docSnap) => {
        const exists = docSnap && (typeof docSnap.exists === 'function' ? docSnap.exists() : Boolean(docSnap.exists));
        const cloudData = exists && typeof docSnap.data === 'function' ? docSnap.data() : null;

        if (!cloudData) {
          // 初回ログイン（クラウド空）→ 現在の端末データを自動アップロード（名前があれば一意予約）
          return finalizeSyncWithNameCheck(user, 'local', null);
        }

        const localData = global.EigoStorage.exportCloudSnapshot();
        const hasLocal = global.EigoStorage.hasLocalProgress();
        const sameDeviceAccount = getLastSyncedUid() === user.uid;

        // 1. 端末が初期状態 → クラウドデータを自動適用
        // 2. 同一ブラウザで既に同期済みの同アカウント → クラウドデータを自動適用（リロード時の不要ダイアログ防止）
        // 3. 進捗内容が完全一致 → そのまま同期有効化
        if (!hasLocal || sameDeviceAccount || isSameProgress(cloudData, localData)) {
          return finalizeSyncWithNameCheck(user, 'cloud', cloudData);
        }

        // クラウドにも端末にも異なる進捗あり → ユーザーに選択してもらう
        const cloudSummary = global.EigoStorage.summarizeSnapshot(cloudData);
        const localSummary = global.EigoStorage.summarizeSnapshot(localData);

        if (typeof callbacks.onConflict === 'function') {
          callbacks.onConflict({
            cloudSummary,
            localSummary,
            useCloud: () =>
              finalizeSyncWithNameCheck(user, 'cloud', cloudData, {
                appliedMessage: 'クラウドデータを適用しました',
              }),
            useLocal: () => {
              if (!currentUser || currentUser.uid !== user.uid) {
                return Promise.resolve(false);
              }
              if (
                global.EigoStorage &&
                typeof global.EigoStorage.isValidRankingKey === 'function' &&
                typeof global.EigoStorage.setRankingKey === 'function' &&
                global.EigoStorage.isValidRankingKey(cloudData.rankingKey)
              ) {
                global.EigoStorage.setRankingKey(cloudData.rankingKey);
              }
              return finalizeSyncWithNameCheck(user, 'local', null);
            },
            cancel: () => signOut(),
          });
        } else {
          // コールバック未指定時は安全側（クラウド優先）
          return finalizeSyncWithNameCheck(user, 'cloud', cloudData);
        }
        return true;
      })
      .catch((err) => {
        const offline = isOfflineError(err);
        // オフラインでもローカル操作後に再同期できるよう有効化
        isSyncEnabled = true;
        emitState({
          status: offline ? 'offline' : 'error',
          signedIn: true,
          message: offline ? 'オフライン（ローカルデータで継続中）' : 'クラウド読込に失敗（ローカルで継続中）',
        });
        return false;
      });
  }

  function manualPush() {
    if (!db || !currentUser || !isSyncEnabled) {
      return Promise.resolve({ ok: false, reason: 'not_signed_in' });
    }
    if (pushTimer) {
      global.clearTimeout(pushTimer);
      pushTimer = null;
    }
    return pushNow().then((pushed) => {
      if (!pushed) {
        return { ok: false, reason: state.status === 'offline' ? 'offline' : 'error' };
      }
      return triggerRankingPublishIfEligible().then(() => ({ ok: true }));
    });
  }

  function manualPull() {
    if (!db || !currentUser) {
      return Promise.resolve({ ok: false, reason: 'not_signed_in' });
    }
    const user = currentUser;
    emitState({ status: 'syncing', signedIn: true, message: 'クラウドから読込中…' });
    return getProfileDocRef(user.uid)
      .get()
      .then((docSnap) => {
        const exists = docSnap && (typeof docSnap.exists === 'function' ? docSnap.exists() : Boolean(docSnap.exists));
        const cloudData = exists && typeof docSnap.data === 'function' ? docSnap.data() : null;
        if (!cloudData) {
          emitState({ status: 'synced', signedIn: true, message: 'クラウドに保存データがありません' });
          return { ok: false, reason: 'no_cloud_data' };
        }
        return Promise.resolve(
          finalizeSyncWithNameCheck(user, 'cloud', cloudData, {
            appliedMessage: 'クラウドから最新を読み込みました',
            publishRanking: true,
          })
        ).then((applied) => ({ ok: Boolean(applied), reason: applied ? 'ok' : 'pending_or_failed' }));
      })
      .catch((err) => {
        const offline = isOfflineError(err);
        emitState({
          status: offline ? 'offline' : 'error',
          signedIn: true,
          message: offline ? 'オフラインのため読み込めません' : 'クラウド読込に失敗しました',
        });
        return { ok: false, reason: offline ? 'offline' : 'error' };
      });
  }

  function init(options) {
    const opts = options || {};
    callbacks.onStateChange = opts.onStateChange || null;
    callbacks.onDataApplied = opts.onDataApplied || null;
    callbacks.onConflict = opts.onConflict || null;
    callbacks.onNameDuplicate = opts.onNameDuplicate || null;

    if (unsubscribeOnline) {
      unsubscribeOnline();
      unsubscribeOnline = null;
    }

    const sdk = opts.firebaseSdk || global.firebase;
    const config = opts.config || global.EIGO_FIREBASE_CONFIG;

    if (!sdk || !hasValidConfig(config)) {
      emitState({ status: 'disabled', signedIn: false, message: '' });
      return false;
    }

    try {
      fb = sdk;
      if (!fb.apps || fb.apps.length === 0) {
        fb.initializeApp(config);
      }
      auth = fb.auth();
      db = fb.firestore();

      // オフライン永続化（対応環境のみ・失敗しても続行）
      if (db && typeof db.enablePersistence === 'function') {
        try {
          const p = db.enablePersistence({ synchronizeTabs: true });
          if (p && typeof p.catch === 'function') {
            p.catch(() => {});
          }
        } catch (_err) {
          // ignore persistence error
        }
      }

      if (auth && typeof auth.getRedirectResult === 'function') {
        try {
          const rp = auth.getRedirectResult();
          if (rp && typeof rp.catch === 'function') {
            rp.catch(() => {});
          }
        } catch (_err) {
          // ignore
        }
      }

      if (unsubscribeStorage) unsubscribeStorage();
      if (global.EigoStorage && typeof global.EigoStorage.onChange === 'function') {
        unsubscribeStorage = global.EigoStorage.onChange(() => {
          schedulePush();
        });
      }

      if (unsubscribeAuth) unsubscribeAuth();
      emitState({ status: 'signed_out', signedIn: false, message: '未ログイン（この端末のみ保存）' });

      unsubscribeAuth = auth.onAuthStateChanged((user) => {
        if (user) {
          handleSignedInUser(user);
        } else {
          currentUser = null;
          isSyncEnabled = false;
          profileSyncedUid = '';
          rankingOwnerClaimedUid = '';
          rankingOwnerClaimedKey = '';
          if (pushTimer) {
            global.clearTimeout(pushTimer);
            pushTimer = null;
          }
          if (global.EigoStorage && typeof global.EigoStorage.clearRankingKey === 'function') {
            global.EigoStorage.clearRankingKey();
          }
          emitState({ status: 'signed_out', signedIn: false, message: '未ログイン（この端末のみ保存）' });
        }
      });

      if (typeof global.addEventListener === 'function') {
        const onOnline = () => {
          handleOnline();
        };
        global.addEventListener('online', onOnline);
        unsubscribeOnline = () => {
          if (typeof global.removeEventListener === 'function') {
            global.removeEventListener('online', onOnline);
          }
        };
      }

      return true;
    } catch (_err) {
      emitState({ status: 'disabled', signedIn: false, message: '' });
      return false;
    }
  }

  function signInWithGoogle() {
    if (!fb || !auth) {
      return Promise.resolve({ ok: false, reason: 'disabled' });
    }
    emitState({ status: 'signing_in', signedIn: false, message: 'ログイン中…' });
    const provider = new fb.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    return auth
      .signInWithPopup(provider)
      .then(() => ({ ok: true }))
      .catch((err) => {
        const code = err && err.code ? String(err.code) : '';
        // モバイルPWA等でポップアップが使えない場合はリダイレクト認証へフォールバック
        if (
          (code === 'auth/popup-blocked' ||
            code === 'auth/operation-not-supported-in-this-environment' ||
            code === 'auth/web-storage-unsupported') &&
          typeof auth.signInWithRedirect === 'function'
        ) {
          return auth.signInWithRedirect(provider).then(() => ({ ok: true, redirect: true }));
        }
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          emitState({ status: 'signed_out', signedIn: false, message: '未ログイン（この端末のみ保存）' });
          return { ok: false, cancelled: true };
        }
        emitState({ status: 'error', signedIn: false, message: 'ログインに失敗しました' });
        return { ok: false, code };
      });
  }

  function signOut() {
    if (!auth) return Promise.resolve();
    if (pushTimer) {
      global.clearTimeout(pushTimer);
      pushTimer = null;
    }
    isSyncEnabled = false;
    currentUser = null;
    profileSyncedUid = '';
    rankingOwnerClaimedUid = '';
    rankingOwnerClaimedKey = '';
    setLastSyncedUid('');
    // 別 Google アカウントへの誤継承防止のためローカルの rankingKey のみ消去（Firestore 上の rankings は保持）
    if (global.EigoStorage && typeof global.EigoStorage.clearRankingKey === 'function') {
      global.EigoStorage.clearRankingKey();
    }
    return auth.signOut().catch(() => {});
  }

  function getState() {
    return { ...state };
  }

  function getFirestore() {
    return db;
  }

  function getCurrentUser() {
    return currentUser;
  }

  global.EigoCloudSync = {
    DEBOUNCE_MS,
    init,
    signInWithGoogle,
    signOut,
    pushNow,
    manualPush,
    manualPull,
    ensureProfileSynced,
    claimRankingKeyOwner,
    hashPlayerName,
    reservePlayerName,
    getState,
    getFirestore,
    getCurrentUser,
    getServerTimestamp,
    isConfigured: () => Boolean(fb && auth && db),
  };
})(window);
