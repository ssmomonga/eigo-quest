/**
 * Eigo Quest — Firebase Authentication（Googleログイン）＋ Cloud Firestore 同期
 *
 * - 未ログイン時は localStorage のみで動作（ゲストモード維持）
 * - ログイン時は users/{uid}/save/profile の 1 ドキュメントへ 300ms デバウンスで自動同期
 * - 効果音 ON/OFF は端末ローカル専用のため同期対象外
 * - Google の本名・メールアドレス・プロフィール画像等の個人情報は Firestore へ保存しない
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
  let pushTimer = null;
  let unsubscribeStorage = null;
  let unsubscribeAuth = null;

  let callbacks = {
    onStateChange: null,
    onDataApplied: null,
    onConflict: null,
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

  function isSameProgress(cloudData, localData) {
    if (!cloudData || !localData) return false;
    const cName = typeof cloudData.playerName === 'string' ? cloudData.playerName.trim() : '';
    const lName = typeof localData.playerName === 'string' ? localData.playerName.trim() : '';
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

  function pushNow() {
    if (!db || !currentUser || !isSyncEnabled || !global.EigoStorage) {
      return Promise.resolve(false);
    }
    const snapshot = global.EigoStorage.exportCloudSnapshot();
    const docRef = getProfileDocRef(currentUser.uid);
    emitState({ status: 'syncing', signedIn: true, message: '同期中…' });
    return docRef
      .set(snapshot)
      .then(() => {
        setLastSyncedUid(currentUser.uid);
        emitState({ status: 'synced', signedIn: true, message: 'クラウド同期済み' });
        return true;
      })
      .catch((err) => {
        const code = err && err.code ? String(err.code) : '';
        const isOffline =
          (typeof navigator !== 'undefined' && navigator.onLine === false) ||
          code.includes('unavailable') ||
          code.includes('network');
        emitState({
          status: isOffline ? 'offline' : 'error',
          signedIn: true,
          message: isOffline ? 'オフライン保存中（復帰時に同期）' : '同期エラー（ローカルに保存済み）',
        });
        return false;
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

  function handleSignedInUser(user) {
    currentUser = user;
    isSyncEnabled = false;
    emitState({ status: 'syncing', signedIn: true, message: 'クラウド確認中…' });

    const docRef = getProfileDocRef(user.uid);
    return docRef
      .get()
      .then((docSnap) => {
        const exists = docSnap && (typeof docSnap.exists === 'function' ? docSnap.exists() : Boolean(docSnap.exists));
        const cloudData = exists && typeof docSnap.data === 'function' ? docSnap.data() : null;

        if (!cloudData) {
          // 初回ログイン（クラウド空）→ 現在の端末データを自動アップロード
          isSyncEnabled = true;
          return pushNow();
        }

        const localData = global.EigoStorage.exportCloudSnapshot();
        const hasLocal = global.EigoStorage.hasLocalProgress();
        const sameDeviceAccount = getLastSyncedUid() === user.uid;

        // 1. 端末が初期状態 → クラウドデータを自動適用
        // 2. 同一ブラウザで既に同期済みの同アカウント → クラウドデータを自動適用（リロード時の不要ダイアログ防止）
        // 3. 進捗内容が完全一致 → そのまま同期有効化
        if (!hasLocal || sameDeviceAccount || isSameProgress(cloudData, localData)) {
          global.EigoStorage.importCloudSnapshot(cloudData);
          setLastSyncedUid(user.uid);
          isSyncEnabled = true;
          emitState({ status: 'synced', signedIn: true, message: 'クラウド同期済み' });
          if (typeof callbacks.onDataApplied === 'function') {
            callbacks.onDataApplied('cloud');
          }
          return true;
        }

        // クラウドにも端末にも異なる進捗あり → ユーザーに選択してもらう
        const cloudSummary = global.EigoStorage.summarizeSnapshot(cloudData);
        const localSummary = global.EigoStorage.summarizeSnapshot(localData);

        if (typeof callbacks.onConflict === 'function') {
          callbacks.onConflict({
            cloudSummary,
            localSummary,
            useCloud: () => {
              global.EigoStorage.importCloudSnapshot(cloudData);
              setLastSyncedUid(user.uid);
              isSyncEnabled = true;
              emitState({ status: 'synced', signedIn: true, message: 'クラウドデータを適用しました' });
              if (typeof callbacks.onDataApplied === 'function') {
                callbacks.onDataApplied('cloud');
              }
            },
            useLocal: () => {
              setLastSyncedUid(user.uid);
              isSyncEnabled = true;
              return pushNow();
            },
            cancel: () => {
              return signOut();
            },
          });
        } else {
          // コールバック未指定時は安全側（クラウド優先）
          global.EigoStorage.importCloudSnapshot(cloudData);
          setLastSyncedUid(user.uid);
          isSyncEnabled = true;
          emitState({ status: 'synced', signedIn: true, message: 'クラウド同期済み' });
          if (typeof callbacks.onDataApplied === 'function') {
            callbacks.onDataApplied('cloud');
          }
        }
        return true;
      })
      .catch((err) => {
        const code = err && err.code ? String(err.code) : '';
        const isOffline =
          (typeof navigator !== 'undefined' && navigator.onLine === false) ||
          code.includes('unavailable') ||
          code.includes('network');
        // オフラインでもローカル操作後に再同期できるよう有効化
        isSyncEnabled = true;
        emitState({
          status: isOffline ? 'offline' : 'error',
          signedIn: true,
          message: isOffline ? 'オフライン（ローカルデータで継続中）' : 'クラウド読込に失敗（ローカルで継続中）',
        });
        return false;
      });
  }

  function init(options) {
    const opts = options || {};
    callbacks.onStateChange = opts.onStateChange || null;
    callbacks.onDataApplied = opts.onDataApplied || null;
    callbacks.onConflict = opts.onConflict || null;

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
          if (pushTimer) {
            global.clearTimeout(pushTimer);
            pushTimer = null;
          }
          emitState({ status: 'signed_out', signedIn: false, message: '未ログイン（この端末のみ保存）' });
        }
      });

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
    setLastSyncedUid('');
    return auth.signOut().catch(() => {});
  }

  function getState() {
    return { ...state };
  }

  global.EigoCloudSync = {
    DEBOUNCE_MS,
    init,
    signInWithGoogle,
    signOut,
    pushNow,
    getState,
    isConfigured: () => Boolean(fb && auth && db),
  };
})(window);
