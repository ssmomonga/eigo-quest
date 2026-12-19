/**
 * Eigo Quest — テーマ初期化・切替管理（FOUC 防止のため <head> で同期読み込み）
 *
 * モードは 'system' | 'dark' | 'light'（初期デフォルト: 'system'）。
 * localStorage への書き込みは js/app.js の persistSettings() -> EigoStorage.saveSettings()
 * に一本化し、本モジュールは起動時の読み取り・DOM 適用・OS 設定変更追従のみを担う。
 */
(function (global) {
  'use strict';

  const SETTINGS_STORAGE_KEY = 'eigo_quest_settings_v1';
  const VALID_MODES = ['system', 'dark', 'light'];
  const DEFAULT_MODE = 'system';
  const THEME_COLORS = {
    light: '#1B62D6',
    dark: '#0F172A',
  };
  const MODE_META = {
    system: { icon: '🌓', label: '自動' },
    dark: { icon: '🌙', label: 'ダーク' },
    light: { icon: '☀️', label: 'ライト' },
  };

  let currentMode = DEFAULT_MODE;
  let currentEffective = 'light';
  let mediaQueryList = null;
  const subscribers = new Set();

  function normalizeMode(value) {
    return typeof value === 'string' && VALID_MODES.includes(value) ? value : DEFAULT_MODE;
  }

  function getSystemTheme() {
    try {
      if (typeof global.matchMedia !== 'function') return 'light';
      const mql = global.matchMedia('(prefers-color-scheme: dark)');
      return mql && mql.matches ? 'dark' : 'light';
    } catch (_err) {
      return 'light';
    }
  }

  function resolveEffectiveTheme(mode) {
    const normalized = normalizeMode(mode);
    return normalized === 'system' ? getSystemTheme() : normalized;
  }

  function readStoredMode() {
    try {
      if (!global.localStorage || typeof global.localStorage.getItem !== 'function') {
        return DEFAULT_MODE;
      }
      const raw = global.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return DEFAULT_MODE;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return DEFAULT_MODE;
      }
      return normalizeMode(parsed.theme);
    } catch (_err) {
      return DEFAULT_MODE;
    }
  }

  function updateThemeColorMeta(effective) {
    try {
      if (!global.document || typeof global.document.querySelector !== 'function') return;
      const meta = global.document.querySelector('meta[name="theme-color"]');
      if (!meta || typeof meta.setAttribute !== 'function') return;
      meta.setAttribute('content', THEME_COLORS[effective] || THEME_COLORS.light);
    } catch (_err) {
      // ignore meta update failures
    }
  }

  function applyDom(mode, effective) {
    const doc = global.document;
    if (doc && doc.documentElement) {
      const root = doc.documentElement;
      if (root.dataset) {
        root.dataset.theme = effective;
        root.dataset.themeMode = mode;
      } else if (typeof root.setAttribute === 'function') {
        root.setAttribute('data-theme', effective);
        root.setAttribute('data-theme-mode', mode);
      }
    }
    updateThemeColorMeta(effective);
  }

  function notifySubscribers() {
    const payload = { mode: currentMode, effective: currentEffective };
    subscribers.forEach((fn) => {
      try {
        fn(payload);
      } catch (_err) {
        // ignore listener errors
      }
    });
  }

  function getMode() {
    return currentMode;
  }

  function getEffectiveTheme() {
    return currentEffective;
  }

  function getNextMode(mode) {
    const idx = VALID_MODES.indexOf(normalizeMode(mode));
    return VALID_MODES[(idx + 1) % VALID_MODES.length];
  }

  function applyTheme(mode) {
    currentMode = normalizeMode(mode);
    currentEffective = resolveEffectiveTheme(currentMode);
    applyDom(currentMode, currentEffective);
    return currentEffective;
  }

  function setMode(mode) {
    applyTheme(mode);
    notifySubscribers();
    return currentMode;
  }

  function cycleMode() {
    return setMode(getNextMode(currentMode));
  }

  function getToggleLabelInfo(mode, effective) {
    const m = normalizeMode(mode);
    const eff = effective === 'dark' || effective === 'light' ? effective : resolveEffectiveTheme(m);
    const next = getNextMode(m);
    const curMeta = MODE_META[m];
    const nextMeta = MODE_META[next];
    const effLabel = eff === 'dark' ? 'ダーク' : 'ライト';
    const stateText = m === 'system' ? `${curMeta.label}（現在${effLabel}）` : curMeta.label;
    const ariaLabel = `テーマ: ${stateText} — タップで${nextMeta.label}に切替`;
    return {
      mode: m,
      effective: eff,
      nextMode: next,
      icon: curMeta.icon,
      label: curMeta.label,
      text: `${curMeta.icon} ${curMeta.label}`,
      ariaLabel,
      title: ariaLabel,
    };
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') return function () {};
    subscribers.add(listener);
    return function unsubscribe() {
      subscribers.delete(listener);
    };
  }

  function handleSystemThemeChange(event) {
    if (currentMode !== 'system') return;
    const nextEffective =
      event && typeof event.matches === 'boolean'
        ? event.matches
          ? 'dark'
          : 'light'
        : getSystemTheme();
    if (nextEffective === currentEffective) return;
    currentEffective = nextEffective;
    applyDom(currentMode, currentEffective);
    notifySubscribers();
  }

  function watchSystemTheme() {
    try {
      if (typeof global.matchMedia !== 'function') return;
      mediaQueryList = global.matchMedia('(prefers-color-scheme: dark)');
      if (!mediaQueryList) return;
      if (typeof mediaQueryList.addEventListener === 'function') {
        mediaQueryList.addEventListener('change', handleSystemThemeChange);
      } else if (typeof mediaQueryList.addListener === 'function') {
        mediaQueryList.addListener(handleSystemThemeChange);
      }
    } catch (_err) {
      mediaQueryList = null;
    }
  }

  applyTheme(readStoredMode());
  watchSystemTheme();

  global.EigoTheme = {
    VALID_MODES: VALID_MODES.slice(),
    DEFAULT_MODE,
    normalizeMode,
    getSystemTheme,
    resolveEffectiveTheme,
    getMode,
    getEffectiveTheme,
    getNextMode,
    applyTheme,
    setMode,
    cycleMode,
    getToggleLabelInfo,
    subscribe,
  };
})(window);
