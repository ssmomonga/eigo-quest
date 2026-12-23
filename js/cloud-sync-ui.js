/**
 * Eigo Quest — クラウド同期・ランキング連携・名前変更モーダル UI モジュール
 *
 * - ゼロビルド（IIFE + window.EigoCloudSyncUI）
 * - 単方向依存: EigoStorage / EigoBattleStats -> EigoCloudSync -> EigoRanking -> EigoCloudSyncUI <- app.js
 * - すべての動的描画は textContent のみを使用（XSS 完全防止）
 */
(function (global) {
  'use strict';

  const hooks = {
    onDataApplied: null,
    onRenderLevelCard: null,
    onShowToast: null,
  };

  let els = null;
  let listenersBound = false;
  let isReservingPlayerName = false;
  let activeCloudConflict = null;
  let activeNameDuplicate = null;

  // =========================================================================
  // 参照取得・DOM 収集・共通ヘルパー
  // =========================================================================

  function getStorage() {
    return global.EigoStorage || null;
  }

  function getCloudSync() {
    return global.EigoCloudSync || null;
  }

  function getSyncState() {
    const cloudSync = getCloudSync();
    return cloudSync && typeof cloudSync.getState === 'function' ? cloudSync.getState() : null;
  }

  function hasPlayerName() {
    const storage = getStorage();
    return Boolean(storage && typeof storage.hasPlayerName === 'function' && storage.hasPlayerName());
  }

  function focusElement(el) {
    if (el && typeof el.focus === 'function') el.focus();
  }

  function invokeAsync(fn) {
    try {
      return Promise.resolve(fn());
    } catch (err) {
      return Promise.reject(err);
    }
  }

  function notifyHook(name, arg) {
    if (typeof hooks[name] === 'function') hooks[name](arg);
  }

  function collectElements() {
    const doc = global.document;
    if (!doc || typeof doc.getElementById !== 'function') {
      els = {};
      return els;
    }
    const byId = (id) => doc.getElementById(id);
    els = {
      cloudSyncControls: byId('cloud-sync-controls'),
      cloudSyncStatus: byId('cloud-sync-status'),
      cloudAuthBtn: byId('cloud-auth-btn'),
      cloudSyncSettingsBtn: byId('cloud-sync-settings-btn'),
      cloudConflictModal: byId('cloud-conflict-modal'),
      cloudConflictCloudDetail: byId('cloud-conflict-cloud-detail'),
      cloudConflictLocalDetail: byId('cloud-conflict-local-detail'),
      cloudUseCloudBtn: byId('cloud-use-cloud-btn'),
      cloudUseLocalBtn: byId('cloud-use-local-btn'),
      cloudConflictCancelBtn: byId('cloud-conflict-cancel-btn'),
      cloudSyncSettingsModal: byId('cloud-sync-settings-modal'),
      cloudSyncSettingsCloseBtn: byId('cloud-sync-settings-close-btn'),
      cloudSyncSettingsState: byId('cloud-sync-settings-state'),
      cloudSyncSettingsRankingStatus: byId('cloud-sync-settings-ranking-status'),
      cloudSyncManualPushBtn: byId('cloud-sync-manual-push-btn'),
      cloudSyncManualPullBtn: byId('cloud-sync-manual-pull-btn'),
      cloudSyncLogoutBtn: byId('cloud-sync-logout-btn'),
      cloudSyncSettingsFeedback: byId('cloud-sync-settings-feedback'),
      playerNameRenameModal: byId('player-name-rename-modal'),
      playerNameRenameCurrent: byId('player-name-rename-current'),
      playerNameRenameForm: byId('player-name-rename-form'),
      playerNameRenameInput: byId('player-name-rename-input'),
      playerNameRenameError: byId('player-name-rename-error'),
      playerNameRenameSubmitBtn: byId('player-name-rename-submit-btn'),
      playerNameRenameCancelBtn: byId('player-name-rename-cancel-btn'),
      playerNameSetupForm: byId('player-name-setup-form'),
      playerNameInput: byId('player-name-input'),
      playerNameSaveBtn: byId('player-name-save-btn'),
      playerNameSubNotice: byId('player-name-sub-notice'),
      playerNameError: byId('player-name-error'),
    };
    return els;
  }

  function ensureElements() {
    if (!els) collectElements();
    return els;
  }

  // =========================================================================
  // 公開ランキング安全呼出ラッパー
  // =========================================================================

  function invokeRankingMethod(methodName) {
    const ranking = global.EigoRanking;
    if (!ranking || typeof ranking[methodName] !== 'function') {
      return Promise.resolve();
    }
    return invokeAsync(() => ranking[methodName]()).then(
      () => undefined,
      () => undefined
    );
  }

  function publishOwnRanking() {
    return invokeRankingMethod('publishOwnRanking');
  }

  function deleteOwnRanking() {
    return invokeRankingMethod('deleteOwnRanking');
  }

  // =========================================================================
  // 純粋 UI ヘルパー
  // =========================================================================

  function setInlineError(el, message) {
    if (!el) return;
    el.textContent = message || '';
    el.hidden = !message;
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
    const nav =
      typeof global.navigator !== 'undefined'
        ? global.navigator
        : typeof navigator !== 'undefined'
          ? navigator
          : null;
    return (
      Boolean(nav && nav.onLine === false) ||
      Boolean(syncState && syncState.status === 'offline')
    );
  }

  function formatCloudSummaryText(summary) {
    if (!summary) return '-';
    return [
      `主人公：${summary.playerName}`,
      `Lv.${summary.level}（${summary.exp} EXP）`,
      `学習記録：${summary.historyCount}問`,
      `中断データ：${summary.hasAutosave ? 'あり' : 'なし'}`,
    ].join('\n');
  }

  function setCloudSettingsFeedback(message, isError) {
    const feedbackEl = ensureElements().cloudSyncSettingsFeedback;
    if (!feedbackEl) return;
    if (!message) {
      feedbackEl.textContent = '';
      feedbackEl.hidden = true;
      feedbackEl.classList.remove('is-error');
      return;
    }
    feedbackEl.textContent = message;
    feedbackEl.classList.toggle('is-error', Boolean(isError));
    feedbackEl.hidden = false;
  }

  // =========================================================================
  // 主人公名初回設定フォーム
  // =========================================================================

  function applyPlayerNameSubNotice(noticeEl, text, isOfflineWarning) {
    if (!noticeEl) return;
    noticeEl.textContent = text;
    noticeEl.classList.toggle('is-offline-warning', Boolean(isOfflineWarning));
    noticeEl.hidden = !text;
  }

  function updatePlayerNameFormState() {
    const dom = ensureElements();
    const alreadyNamed = hasPlayerName();
    if (dom.playerNameSetupForm) {
      dom.playerNameSetupForm.hidden = alreadyNamed;
    }
    if (!dom.playerNameSetupForm || alreadyNamed) {
      setInlineError(dom.playerNameError, '');
      return;
    }
    const syncState = getSyncState();
    const isSignedIn = Boolean(syncState && syncState.signedIn);
    const isOffline = isCloudOffline(syncState);

    if (isSignedIn && isOffline) {
      if (dom.playerNameSaveBtn) dom.playerNameSaveBtn.disabled = true;
      applyPlayerNameSubNotice(
        dom.playerNameSubNotice,
        '通信できる場所で名前を設定してください。',
        true
      );
      return;
    }
    if (dom.playerNameSaveBtn) dom.playerNameSaveBtn.disabled = isReservingPlayerName;
    if (!isSignedIn) {
      applyPlayerNameSubNotice(
        dom.playerNameSubNotice,
        '※未ログインで設定した名前は、後からGoogleログインした際に他の冒険者と重複していた場合のみ変更が必要になります。',
        false
      );
      return;
    }
    applyPlayerNameSubNotice(dom.playerNameSubNotice, '', false);
  }

  function reserveAndSavePlayerName(validatedName, cloudSync, storage) {
    const dom = ensureElements();
    isReservingPlayerName = true;
    if (dom.playerNameSaveBtn) dom.playerNameSaveBtn.disabled = true;
    invokeAsync(() => cloudSync.reservePlayerName(validatedName))
      .then((reserveRes) => {
        if (!reserveRes || !reserveRes.ok) {
          setInlineError(dom.playerNameError, getNameReserveErrorMessage(reserveRes));
          focusElement(dom.playerNameInput);
          return;
        }
        const saved = storage.setPlayerName(validatedName);
        if (!saved || !saved.ok) {
          setInlineError(
            dom.playerNameError,
            (saved && saved.message) || '名前の保存に失敗しました。'
          );
          return;
        }
        updatePlayerNameFormState();
        notifyHook('onRenderLevelCard');
        notifyHook('onShowToast', `🧙 主人公「${saved.name}」が誕生した！`);
        if (typeof cloudSync.pushNow === 'function') {
          invokeAsync(() => cloudSync.pushNow())
            .then((pushed) => {
              if (pushed) publishOwnRanking();
            })
            .catch(() => {});
        } else {
          publishOwnRanking();
        }
      })
      .catch(() => {
        setInlineError(dom.playerNameError, getNameReserveErrorMessage(null));
        focusElement(dom.playerNameInput);
      })
      .finally(() => {
        isReservingPlayerName = false;
        updatePlayerNameFormState();
      });
  }

  function handlePlayerNameSetupSubmit(e) {
    e.preventDefault();
    const dom = ensureElements();
    const storage = getStorage();
    if (!storage || hasPlayerName() || isReservingPlayerName) return;
    setInlineError(dom.playerNameError, '');

    const raw = dom.playerNameInput ? dom.playerNameInput.value : '';
    const validated = storage.validatePlayerName(raw);
    if (!validated.ok) {
      setInlineError(dom.playerNameError, validated.message);
      focusElement(dom.playerNameInput);
      return;
    }

    const cloudSync = getCloudSync();
    const syncState = getSyncState();
    const isSignedIn = Boolean(syncState && syncState.signedIn);
    if (isSignedIn && isCloudOffline(syncState)) {
      setInlineError(dom.playerNameError, '通信できる場所で名前を設定してください。');
      updatePlayerNameFormState();
      return;
    }

    const confirmMsg = isSignedIn
      ? `主人公の名前を「${validated.name}」に決定しますか？\n※ランキングに表示されます。本名・学校名・連絡先は入力しないでください。\n※一度設定すると変更できません（クラウド同期時に重複していた場合のみ変更可）。`
      : `主人公の名前を「${validated.name}」に決定しますか？\n※ランキングに表示されます。本名・学校名・連絡先は入力しないでください。\n※一度設定すると変更できません（後からGoogleログインした際に他の冒険者と重複していた場合のみ変更可）。`;
    if (!global.confirm(confirmMsg)) return;

    if (!isSignedIn || !cloudSync || typeof cloudSync.reservePlayerName !== 'function') {
      const res = storage.setPlayerName(validated.name);
      if (res && res.ok) {
        updatePlayerNameFormState();
        notifyHook('onRenderLevelCard');
        notifyHook('onShowToast', `🧙 主人公「${res.name}」が誕生した！`);
      } else if (res && res.message) {
        setInlineError(dom.playerNameError, res.message);
      }
      return;
    }

    reserveAndSavePlayerName(validated.name, cloudSync, storage);
  }

  // =========================================================================
  // クラウド同期バー描画
  // =========================================================================

  function renderCloudSyncStatusBadge(statusEl, syncState) {
    if (!statusEl) return;
    statusEl.classList.remove('is-synced', 'is-syncing', 'is-offline', 'is-error');
    if (syncState.status === 'synced') {
      statusEl.classList.add('is-synced');
      statusEl.textContent = '☁️ 同期済み';
    } else if (syncState.status === 'syncing' || syncState.status === 'signing_in') {
      statusEl.classList.add('is-syncing');
      statusEl.textContent = `⏳ ${syncState.message || '同期中…'}`;
    } else if (syncState.status === 'offline') {
      statusEl.classList.add('is-offline');
      statusEl.textContent = '⚠️ オフライン保存中';
    } else if (syncState.status === 'error') {
      statusEl.classList.add('is-error');
      statusEl.textContent = `⚠️ ${syncState.message || '同期エラー'}`;
    } else {
      statusEl.textContent = '💾 この端末のみ';
    }
  }

  function renderCloudSyncUI(syncState) {
    const dom = ensureElements();
    if (!dom.cloudSyncControls) return;
    if (!syncState || syncState.status === 'disabled') {
      dom.cloudSyncControls.hidden = true;
      closeCloudSyncSettingsModal();
      updatePlayerNameFormState();
      return;
    }
    dom.cloudSyncControls.hidden = false;
    renderCloudSyncStatusBadge(dom.cloudSyncStatus, syncState);

    if (dom.cloudAuthBtn) {
      dom.cloudAuthBtn.disabled = syncState.status === 'signing_in';
      dom.cloudAuthBtn.hidden = Boolean(syncState.signedIn);
      if (!syncState.signedIn) {
        dom.cloudAuthBtn.classList.remove('is-signed-in');
        dom.cloudAuthBtn.textContent = '☁️ Googleログイン';
        dom.cloudAuthBtn.setAttribute('aria-label', 'Googleログインでクラウド同期');
      }
    }

    if (dom.cloudSyncSettingsBtn) {
      dom.cloudSyncSettingsBtn.hidden = !syncState.signedIn;
    }
    if (!syncState.signedIn) {
      closeCloudSyncSettingsModal();
    } else if (dom.cloudSyncSettingsModal && !dom.cloudSyncSettingsModal.hidden) {
      updateCloudSyncSettingsModal();
    }
    updatePlayerNameFormState();
  }

  // =========================================================================
  // 競合解決モーダル
  // =========================================================================

  function closeCloudConflictModal() {
    const dom = ensureElements();
    if (dom.cloudConflictModal) dom.cloudConflictModal.hidden = true;
    activeCloudConflict = null;
  }

  function openCloudConflictModal(conflict) {
    const dom = ensureElements();
    activeCloudConflict = conflict || null;
    if (dom.cloudConflictCloudDetail) {
      dom.cloudConflictCloudDetail.textContent = formatCloudSummaryText(
        conflict && conflict.cloudSummary
      );
    }
    if (dom.cloudConflictLocalDetail) {
      dom.cloudConflictLocalDetail.textContent = formatCloudSummaryText(
        conflict && conflict.localSummary
      );
    }
    if (dom.cloudConflictModal) dom.cloudConflictModal.hidden = false;
  }

  function resolveCloudConflict(actionName) {
    const conflict = activeCloudConflict;
    closeCloudConflictModal();
    if (conflict && typeof conflict[actionName] === 'function') {
      conflict[actionName]();
    }
  }

  // =========================================================================
  // クラウド同期設定モーダル
  // =========================================================================

  function updateCloudSyncSettingsModal() {
    const dom = ensureElements();
    const syncState = getSyncState();
    if (dom.cloudSyncSettingsState) {
      dom.cloudSyncSettingsState.textContent = isCloudOffline(syncState)
        ? 'ON（常時・オフライン待機中）'
        : 'ON（常時）';
    }
    if (dom.cloudSyncSettingsRankingStatus) {
      dom.cloudSyncSettingsRankingStatus.textContent = hasPlayerName()
        ? '参加中（強制）'
        : '主人公名を設定すると自動参加';
    }
  }

  function openCloudSyncSettingsModal() {
    const dom = ensureElements();
    if (!dom.cloudSyncSettingsModal) return;
    updateCloudSyncSettingsModal();
    setCloudSettingsFeedback('', false);
    dom.cloudSyncSettingsModal.hidden = false;
  }

  function closeCloudSyncSettingsModal() {
    const dom = ensureElements();
    if (dom.cloudSyncSettingsModal) dom.cloudSyncSettingsModal.hidden = true;
  }

  function runManualSyncAction(btn, methodName, progressMsg, fallbackErrorMsg, onResult) {
    const cloudSync = getCloudSync();
    if (!cloudSync || typeof cloudSync[methodName] !== 'function') return;
    if (btn) btn.disabled = true;
    setCloudSettingsFeedback(progressMsg, false);
    invokeAsync(() => cloudSync[methodName]())
      .then(onResult)
      .catch(() => {
        setCloudSettingsFeedback(fallbackErrorMsg, true);
      })
      .finally(() => {
        if (btn) btn.disabled = false;
      });
  }

  function handleManualPushClick() {
    const btn = ensureElements().cloudSyncManualPushBtn;
    runManualSyncAction(
      btn,
      'manualPush',
      'クラウドへ保存中…',
      '⚠️ クラウドへの保存に失敗しました。',
      (res) => {
        if (res && res.ok) {
          setCloudSettingsFeedback('✅ クラウドへ最新データを保存しました。', false);
        } else if (res && res.reason === 'offline') {
          setCloudSettingsFeedback(
            '⚠️ オフラインのため保存できません。通信できる場所でお試しください。',
            true
          );
        } else {
          setCloudSettingsFeedback('⚠️ クラウドへの保存に失敗しました。', true);
        }
      }
    );
  }

  function handleManualPullClick() {
    const btn = ensureElements().cloudSyncManualPullBtn;
    runManualSyncAction(
      btn,
      'manualPull',
      'クラウドから読み込み中…',
      '⚠️ クラウドからの読み込みを完了できませんでした。',
      (res) => {
        if (res && res.ok) {
          setCloudSettingsFeedback('✅ クラウドから最新データを読み込みました。', false);
        } else if (res && res.reason === 'no_cloud_data') {
          setCloudSettingsFeedback('クラウドにまだ保存データがありません。', false);
        } else if (res && res.reason === 'offline') {
          setCloudSettingsFeedback(
            '⚠️ オフラインのため読み込めません。通信できる場所でお試しください。',
            true
          );
        } else {
          setCloudSettingsFeedback('⚠️ クラウドからの読み込みを完了できませんでした。', true);
        }
      }
    );
  }

  function handleCloudLogoutClick() {
    const cloudSync = getCloudSync();
    const ok = global.confirm(
      'クラウド同期を停止してログアウトしますか？（この端末のデータはそのまま残ります）'
    );
    if (!ok) return;
    closeCloudSyncSettingsModal();
    if (cloudSync && typeof cloudSync.signOut === 'function') {
      cloudSync.signOut();
    }
  }

  // =========================================================================
  // 主人公名重複時の例外変更モーダル
  // =========================================================================

  function closePlayerNameRenameModal() {
    const dom = ensureElements();
    if (dom.playerNameRenameModal) dom.playerNameRenameModal.hidden = true;
    setInlineError(dom.playerNameRenameError, '');
    if (dom.playerNameRenameSubmitBtn) dom.playerNameRenameSubmitBtn.disabled = false;
    activeNameDuplicate = null;
  }

  function openPlayerNameRenameModal(dup) {
    const dom = ensureElements();
    activeNameDuplicate = dup || null;
    if (dom.playerNameRenameCurrent) {
      dom.playerNameRenameCurrent.textContent = dup && dup.currentName ? dup.currentName : '-';
    }
    if (dom.playerNameRenameInput) dom.playerNameRenameInput.value = '';
    setInlineError(dom.playerNameRenameError, '');
    if (dom.playerNameRenameSubmitBtn) dom.playerNameRenameSubmitBtn.disabled = false;
    if (dom.playerNameRenameModal) dom.playerNameRenameModal.hidden = false;
    focusElement(dom.playerNameRenameInput);
  }

  function cancelNameDuplicate() {
    const dup = activeNameDuplicate;
    closePlayerNameRenameModal();
    if (dup && typeof dup.cancel === 'function') {
      dup.cancel();
    }
  }

  function handlePlayerNameRenameSubmit(e) {
    e.preventDefault();
    const dom = ensureElements();
    const storage = getStorage();
    const dup = activeNameDuplicate;
    if (!storage || !dup || typeof dup.rename !== 'function') return;
    setInlineError(dom.playerNameRenameError, '');

    const raw = dom.playerNameRenameInput ? dom.playerNameRenameInput.value : '';
    const validated = storage.validatePlayerName(raw);
    if (!validated.ok) {
      setInlineError(dom.playerNameRenameError, validated.message);
      focusElement(dom.playerNameRenameInput);
      return;
    }
    if (dom.playerNameRenameSubmitBtn) dom.playerNameRenameSubmitBtn.disabled = true;

    const handleFailure = (message) => {
      if (activeNameDuplicate !== dup) return;
      if (dom.playerNameRenameSubmitBtn) dom.playerNameRenameSubmitBtn.disabled = false;
      setInlineError(dom.playerNameRenameError, message);
      focusElement(dom.playerNameRenameInput);
    };

    invokeAsync(() => dup.rename(validated.name))
      .then((res) => {
        if (activeNameDuplicate !== dup) return;
        if (res && res.ok) {
          closePlayerNameRenameModal();
          updatePlayerNameFormState();
          notifyHook('onRenderLevelCard');
          notifyHook('onShowToast', `🧙 主人公名を「${res.name}」に変更して同期しました！`);
        } else {
          handleFailure(getNameReserveErrorMessage(res));
        }
      })
      .catch(() => {
        handleFailure('名前の変更に失敗しました。');
      });
  }

  // =========================================================================
  // ネットワーク監視・キーボード連携・イベント配線・初期化
  // =========================================================================

  function refreshStateDependentUI() {
    updatePlayerNameFormState();
    const dom = ensureElements();
    if (dom.cloudSyncSettingsModal && !dom.cloudSyncSettingsModal.hidden) {
      updateCloudSyncSettingsModal();
    }
  }

  function hasOpenModal() {
    const dom = ensureElements();
    return Boolean(
      (dom.cloudConflictModal && !dom.cloudConflictModal.hidden) ||
        (dom.cloudSyncSettingsModal && !dom.cloudSyncSettingsModal.hidden) ||
        (dom.playerNameRenameModal && !dom.playerNameRenameModal.hidden)
    );
  }

  function handleEscapeKey() {
    const dom = ensureElements();
    let handled = false;
    if (dom.cloudSyncSettingsModal && !dom.cloudSyncSettingsModal.hidden) {
      closeCloudSyncSettingsModal();
      handled = true;
    }
    if (activeCloudConflict || (dom.cloudConflictModal && !dom.cloudConflictModal.hidden)) {
      resolveCloudConflict('cancel');
      handled = true;
    }
    if (activeNameDuplicate || (dom.playerNameRenameModal && !dom.playerNameRenameModal.hidden)) {
      cancelNameDuplicate();
      handled = true;
    }
    return handled;
  }

  function bindSyncSettingsEvents(dom) {
    if (dom.cloudSyncSettingsBtn) {
      dom.cloudSyncSettingsBtn.addEventListener('click', openCloudSyncSettingsModal);
    }
    if (dom.cloudSyncSettingsCloseBtn) {
      dom.cloudSyncSettingsCloseBtn.addEventListener('click', closeCloudSyncSettingsModal);
    }
    if (dom.cloudSyncSettingsModal) {
      dom.cloudSyncSettingsModal.addEventListener('click', (e) => {
        if (e.target === dom.cloudSyncSettingsModal) closeCloudSyncSettingsModal();
      });
    }
    if (dom.cloudSyncManualPushBtn) {
      dom.cloudSyncManualPushBtn.addEventListener('click', handleManualPushClick);
    }
    if (dom.cloudSyncManualPullBtn) {
      dom.cloudSyncManualPullBtn.addEventListener('click', handleManualPullClick);
    }
    if (dom.cloudSyncLogoutBtn) {
      dom.cloudSyncLogoutBtn.addEventListener('click', handleCloudLogoutClick);
    }
  }

  function bindConflictAndRenameEvents(dom) {
    if (dom.playerNameRenameForm) {
      dom.playerNameRenameForm.addEventListener('submit', handlePlayerNameRenameSubmit);
    }
    if (dom.playerNameRenameCancelBtn) {
      dom.playerNameRenameCancelBtn.addEventListener('click', cancelNameDuplicate);
    }
    if (dom.cloudUseCloudBtn) {
      dom.cloudUseCloudBtn.addEventListener('click', () => resolveCloudConflict('useCloud'));
    }
    if (dom.cloudUseLocalBtn) {
      dom.cloudUseLocalBtn.addEventListener('click', () => resolveCloudConflict('useLocal'));
    }
    if (dom.cloudConflictCancelBtn) {
      dom.cloudConflictCancelBtn.addEventListener('click', () => resolveCloudConflict('cancel'));
    }
  }

  function bindEvents() {
    if (listenersBound) return;
    listenersBound = true;
    const dom = ensureElements();

    if (dom.playerNameSetupForm) {
      dom.playerNameSetupForm.addEventListener('submit', handlePlayerNameSetupSubmit);
    }
    if (dom.cloudAuthBtn) {
      dom.cloudAuthBtn.addEventListener('click', () => {
        const cloudSync = getCloudSync();
        if (
          !cloudSync ||
          typeof cloudSync.getState !== 'function' ||
          typeof cloudSync.signInWithGoogle !== 'function'
        ) {
          return;
        }
        const cur = cloudSync.getState();
        if (!cur || !cur.signedIn) cloudSync.signInWithGoogle();
      });
    }

    bindSyncSettingsEvents(dom);
    bindConflictAndRenameEvents(dom);

    if (typeof global.addEventListener === 'function') {
      global.addEventListener('online', refreshStateDependentUI);
      global.addEventListener('offline', refreshStateDependentUI);
    }
  }

  function init(options) {
    const opts = options && typeof options === 'object' ? options : {};
    hooks.onDataApplied = typeof opts.onDataApplied === 'function' ? opts.onDataApplied : null;
    hooks.onRenderLevelCard =
      typeof opts.onRenderLevelCard === 'function' ? opts.onRenderLevelCard : null;
    hooks.onShowToast = typeof opts.onShowToast === 'function' ? opts.onShowToast : null;

    collectElements();
    bindEvents();

    const cloudSync = getCloudSync();
    if (!cloudSync || typeof cloudSync.init !== 'function') {
      if (els.cloudSyncControls) els.cloudSyncControls.hidden = true;
      closeCloudSyncSettingsModal();
      updatePlayerNameFormState();
      return false;
    }

    const initialized = cloudSync.init({
      onStateChange: renderCloudSyncUI,
      onDataApplied: (source) => {
        notifyHook('onDataApplied', source);
        refreshStateDependentUI();
      },
      onConflict: (conflict) => {
        openCloudConflictModal(conflict);
      },
      onNameDuplicate: (dup) => {
        closeCloudSyncSettingsModal();
        openPlayerNameRenameModal(dup);
      },
    });
    return Boolean(initialized);
  }

  global.EigoCloudSyncUI = {
    init,
    updatePlayerNameFormState,
    renderCloudSyncUI,
    openCloudSyncSettingsModal,
    closeCloudSyncSettingsModal,
    updateCloudSyncSettingsModal,
    openCloudConflictModal,
    closeCloudConflictModal,
    openPlayerNameRenameModal,
    closePlayerNameRenameModal,
    hasOpenModal,
    handleEscapeKey,
    publishOwnRanking,
    deleteOwnRanking,
    isCloudOffline,
    formatCloudSummaryText,
    getNameReserveErrorMessage,
  };
})(window);
