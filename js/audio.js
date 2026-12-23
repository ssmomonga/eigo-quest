/**
 * Eigo Quest — Web Audio API 効果音・クリアBGM・SE後遅延読み上げスケジューラ
 *
 * DOM・localStorage・他 Eigo* モジュールへ直接依存せず、
 * 設定コールバック注入（configure）による単方向依存で動作する。
 */
(function (global) {
  'use strict';

  const SE_SPEECH_DELAY_MS = 480;
  const CLEAR_BGM_DELAY_MS = 250;

  // 100% パーフェクト専用曲 P2: 禁呪完全詠唱・創造神の覚醒 (E Major / 約5.4秒)
  const PERFECT_CLEAR_SCORE = [
    {
      layers: [{ type: 'sine', peak: 0.13 }],
      arpeggio: {
        freqs: [329.63, 415.3, 493.88, 659.25, 830.61, 987.77, 1318.51],
        start: 0.0,
        step: 0.075,
        dur: 0.45,
      },
    },
    {
      layers: [
        { type: 'sawtooth', peak: 0.08 },
        { type: 'sine', peak: 0.16 },
      ],
      notes: [
        { f: 659.25, t: 0.56, d: 0.46 },
        { f: 830.61, t: 1.06, d: 0.44 },
        { f: 987.77, t: 1.54, d: 0.56 },
        { f: 1108.73, t: 2.16, d: 0.34 },
        { f: 987.77, t: 2.54, d: 0.34 },
        { f: 1244.51, t: 2.92, d: 0.46 },
        { f: 1318.51, t: 3.44, d: 1.45 },
      ],
    },
    {
      layers: [{ type: 'triangle', peak: 0.11 }],
      notes: [
        { f: 329.63, t: 0.56, d: 1.5 },
        { f: 415.3, t: 0.56, d: 1.5 },
        { f: 440.0, t: 2.16, d: 0.72 },
        { f: 493.88, t: 2.92, d: 0.48 },
        { f: 659.25, t: 3.44, d: 1.45 },
        { f: 830.61, t: 3.44, d: 1.45 },
        { f: 987.77, t: 3.44, d: 1.45 },
      ],
    },
    {
      layers: [{ type: 'triangle', peak: 0.2 }],
      notes: [
        { f: 164.81, t: 0.56, d: 1.5 },
        { f: 110.0, t: 2.16, d: 0.72 },
        { f: 123.47, t: 2.92, d: 0.48 },
        { f: 164.81, t: 3.44, d: 1.5 },
      ],
    },
    {
      layers: [{ type: 'sine', peak: 0.11 }],
      arpeggio: {
        freqs: [1318.51, 1661.22, 1975.53, 2637.02],
        start: 3.8,
        step: 0.12,
        dur: 0.85,
      },
    },
  ];

  // 通常クリア曲（4曲からランダム再生・直前と同じ曲を避ける）
  const NORMAL_CLEAR_SCORES = [
    // 案A: 王道ファンタジー・凱旋ファンファーレ (G Major)
    [
      {
        layers: [
          { type: 'triangle', peak: 0.2 },
          { type: 'square', peak: 0.06 },
        ],
        notes: [
          { f: 392.0, t: 0.0, d: 0.16 },
          { f: 493.88, t: 0.17, d: 0.16 },
          { f: 587.33, t: 0.34, d: 0.28 },
          { f: 783.99, t: 0.65, d: 0.44 },
          { f: 739.99, t: 1.12, d: 0.18 },
          { f: 783.99, t: 1.32, d: 0.18 },
          { f: 880.0, t: 1.52, d: 0.36 },
          { f: 659.25, t: 1.92, d: 0.22 },
          { f: 783.99, t: 2.16, d: 0.22 },
          { f: 880.0, t: 2.4, d: 0.22 },
          { f: 987.77, t: 2.64, d: 0.34 },
          { f: 1174.66, t: 3.02, d: 0.95 },
        ],
      },
      {
        layers: [{ type: 'triangle', peak: 0.18 }],
        notes: [
          { f: 196.0, t: 0.0, d: 1.05 },
          { f: 146.83, t: 1.12, d: 0.76 },
          { f: 164.81, t: 1.92, d: 0.46 },
          { f: 196.0, t: 2.4, d: 0.58 },
          { f: 196.0, t: 3.02, d: 1.0 },
        ],
      },
    ],
    // 案B: 魔導・エイゴ詠唱クリア風 (D Dorian -> D Major)
    [
      {
        layers: [
          { type: 'sine', peak: 0.2 },
          { type: 'triangle', peak: 0.11 },
        ],
        notes: [
          { f: 587.33, t: 0.0, d: 0.22 },
          { f: 698.46, t: 0.24, d: 0.22 },
          { f: 880.0, t: 0.48, d: 0.42 },
          { f: 783.99, t: 0.94, d: 0.24 },
          { f: 880.0, t: 1.2, d: 0.24 },
          { f: 1046.5, t: 1.46, d: 0.46 },
          { f: 987.77, t: 1.98, d: 0.24 },
          { f: 880.0, t: 2.24, d: 0.24 },
          { f: 987.77, t: 2.5, d: 0.28 },
          { f: 1174.66, t: 2.82, d: 0.32 },
          { f: 1479.98, t: 3.18, d: 1.05 },
        ],
      },
      {
        layers: [{ type: 'triangle', peak: 0.13 }],
        notes: [
          { f: 293.66, t: 0.0, d: 0.9 },
          { f: 261.63, t: 0.94, d: 0.98 },
          { f: 246.94, t: 1.98, d: 0.8 },
          { f: 293.66, t: 2.82, d: 1.4 },
          { f: 369.99, t: 3.18, d: 1.05 },
          { f: 440.0, t: 3.18, d: 1.05 },
        ],
      },
    ],
    // 案C: ポップ＆チップチューン・ステージクリア風 (F Major)
    [
      {
        layers: [{ type: 'square', peak: 0.1 }],
        notes: [
          { f: 698.46, t: 0.0, d: 0.12 },
          { f: 880.0, t: 0.13, d: 0.12 },
          { f: 1046.5, t: 0.26, d: 0.18 },
          { f: 880.0, t: 0.46, d: 0.12 },
          { f: 932.33, t: 0.6, d: 0.14 },
          { f: 1174.66, t: 0.76, d: 0.24 },
          { f: 1046.5, t: 1.04, d: 0.14 },
          { f: 932.33, t: 1.2, d: 0.14 },
          { f: 880.0, t: 1.36, d: 0.14 },
          { f: 783.99, t: 1.52, d: 0.22 },
          { f: 880.0, t: 1.8, d: 0.14 },
          { f: 1046.5, t: 1.96, d: 0.14 },
          { f: 1174.66, t: 2.12, d: 0.16 },
          { f: 1318.51, t: 2.3, d: 0.18 },
          { f: 1396.91, t: 2.52, d: 0.9 },
        ],
      },
      {
        layers: [{ type: 'triangle', peak: 0.18 }],
        notes: [
          { f: 174.61, t: 0.0, d: 0.56 },
          { f: 233.08, t: 0.6, d: 0.4 },
          { f: 261.63, t: 1.04, d: 0.72 },
          { f: 174.61, t: 1.8, d: 0.66 },
          { f: 174.61, t: 2.52, d: 0.92 },
        ],
      },
    ],
    // 案D: ダンジョン制覇・荘厳ブラス風 (Eb Major)
    [
      {
        layers: [
          { type: 'sawtooth', peak: 0.09 },
          { type: 'triangle', peak: 0.14 },
        ],
        notes: [
          { f: 466.16, t: 0.0, d: 0.24 },
          { f: 622.25, t: 0.26, d: 0.44 },
          { f: 587.33, t: 0.74, d: 0.24 },
          { f: 622.25, t: 1.0, d: 0.24 },
          { f: 783.99, t: 1.26, d: 0.52 },
          { f: 698.46, t: 1.84, d: 0.34 },
          { f: 783.99, t: 2.22, d: 0.34 },
          { f: 932.33, t: 2.6, d: 0.46 },
          { f: 1244.51, t: 3.12, d: 1.15 },
        ],
      },
      {
        layers: [{ type: 'triangle', peak: 0.12 }],
        notes: [
          { f: 311.13, t: 0.26, d: 0.96 },
          { f: 392.0, t: 1.26, d: 0.52 },
          { f: 349.23, t: 1.84, d: 0.72 },
          { f: 466.16, t: 2.6, d: 0.46 },
          { f: 622.25, t: 3.12, d: 1.15 },
          { f: 783.99, t: 3.12, d: 1.15 },
        ],
      },
      {
        layers: [{ type: 'triangle', peak: 0.2 }],
        notes: [
          { f: 155.56, t: 0.0, d: 1.2 },
          { f: 130.81, t: 1.26, d: 0.52 },
          { f: 116.54, t: 1.84, d: 1.22 },
          { f: 155.56, t: 3.12, d: 1.2 },
        ],
      },
    ],
  ];

  const NORMAL_CLEAR_TRACK_COUNT = NORMAL_CLEAR_SCORES.length;

  const config = {
    isSoundEnabled: () => true,
    canPlayClearBgm: () => true,
    canAutoSpeak: () => true,
  };

  let audioCtx = null;
  let clearBgmDelayTimer = null;
  let clearBgmGeneration = 0;
  let activeClearBgmNodes = [];
  let lastClearTrackIndex = -1;
  let speechDelayTimer = null;
  let speechGeneration = 0;

  function safePredicate(fn) {
    if (typeof fn !== 'function') return true;
    try {
      return Boolean(fn());
    } catch (_err) {
      return false;
    }
  }

  function isSoundEnabled() {
    return safePredicate(config.isSoundEnabled);
  }

  function canPlayClearBgm(overrideFn) {
    return safePredicate(typeof overrideFn === 'function' ? overrideFn : config.canPlayClearBgm);
  }

  function canAutoSpeak(overrideFn) {
    return safePredicate(typeof overrideFn === 'function' ? overrideFn : config.canAutoSpeak);
  }

  function normalizeDelayMs(value, fallback) {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
  }

  function configure(options) {
    if (!options || typeof options !== 'object') return;
    if (typeof options.isSoundEnabled === 'function') {
      config.isSoundEnabled = options.isSoundEnabled;
    }
    if (typeof options.canPlayClearBgm === 'function') {
      config.canPlayClearBgm = options.canPlayClearBgm;
    }
    if (typeof options.canAutoSpeak === 'function') {
      config.canAutoSpeak = options.canAutoSpeak;
    }
  }

  function getAudioContext() {
    if (audioCtx && audioCtx.state !== 'closed') {
      return audioCtx;
    }
    audioCtx = null;
    const Ctx = global.AudioContext || global.webkitAudioContext;
    if (!Ctx) return null;
    try {
      audioCtx = new Ctx();
      return audioCtx;
    } catch (_err) {
      audioCtx = null;
      return null;
    }
  }

  function unlock() {
    if (!isSoundEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx || ctx.state !== 'suspended' || typeof ctx.resume !== 'function') return;
    try {
      const res = ctx.resume();
      if (res && typeof res.catch === 'function') {
        res.catch(() => {});
      }
    } catch (_err) {
      // ignore resume failures
    }
  }

  function runWithCtxSafe(ctx, fn) {
    if (!isSoundEnabled()) return;
    try {
      fn(ctx);
    } catch (_err) {
      // ignore synthesis errors and fall back to silence
    }
  }

  function withAudioCtx(fn) {
    if (!isSoundEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        const res = ctx.resume();
        if (res && typeof res.then === 'function') {
          res
            .then(() => {
              runWithCtxSafe(ctx, fn);
            })
            .catch(() => {});
          return;
        }
      } catch (_err) {
        return;
      }
    }
    runWithCtxSafe(ctx, fn);
  }

  function playTone(ctx, now, spec) {
    const t = now + spec.start;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = spec.type;
    osc.frequency.setValueAtTime(spec.freq, t);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(spec.peak, t + spec.attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + spec.dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + spec.dur + spec.stopPad);
  }

  function playToneSequence(ctx, now, notes, defaults) {
    notes.forEach((n) => {
      playTone(ctx, now, {
        freq: n.freq,
        start: n.start,
        dur: n.dur !== undefined ? n.dur : defaults.dur,
        peak: n.peak !== undefined ? n.peak : defaults.peak,
        type: n.type || defaults.type,
        attack: n.attack !== undefined ? n.attack : defaults.attack,
        stopPad: n.stopPad !== undefined ? n.stopPad : defaults.stopPad,
      });
    });
  }

  // =========================================================================
  // Sound Effects (11 types)
  // =========================================================================

  function playCorrectSound() {
    withAudioCtx((ctx) => {
      // クイズの「ピンポーン♪」（B5 → E6 の2音チャイム）
      playToneSequence(
        ctx,
        ctx.currentTime,
        [
          { freq: 987.77, start: 0, dur: 0.13, peak: 0.24 },
          { freq: 1318.51, start: 0.11, dur: 0.44, peak: 0.28 },
        ],
        { type: 'sine', attack: 0.015, stopPad: 0.02 }
      );
    });
  }

  function playDamageSound(isCritical) {
    withAudioCtx((ctx) => {
      const now = ctx.currentTime;
      const dur = isCritical ? 0.36 : 0.26;

      // 1. 打撃ノイズ（バシッ！と聞こえる中高域アタック）
      const noiseDur = isCritical ? 0.24 : 0.17;
      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * noiseDur));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i += 1) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.32));
      }

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = buffer;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(isCritical ? 1100 : 1400, now);
      noiseFilter.Q.setValueAtTime(0.8, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(isCritical ? 0.48 : 0.38, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + noiseDur);

      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noiseSrc.start(now);

      // 2. RPG被弾の重み（「ガツン！」と下がる鋸歯状波＋ローパス）
      const crunchOsc = ctx.createOscillator();
      const crunchFilter = ctx.createBiquadFilter();
      const crunchGain = ctx.createGain();
      crunchOsc.type = 'sawtooth';
      crunchOsc.frequency.setValueAtTime(isCritical ? 220 : 260, now);
      crunchOsc.frequency.exponentialRampToValueAtTime(isCritical ? 55 : 72, now + dur);

      crunchFilter.type = 'lowpass';
      crunchFilter.frequency.setValueAtTime(1500, now);
      crunchFilter.frequency.exponentialRampToValueAtTime(260, now + dur);

      crunchGain.gain.setValueAtTime(0.0001, now);
      crunchGain.gain.linearRampToValueAtTime(isCritical ? 0.38 : 0.3, now + 0.012);
      crunchGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      crunchOsc.connect(crunchFilter);
      crunchFilter.connect(crunchGain);
      crunchGain.connect(ctx.destination);
      crunchOsc.start(now);
      crunchOsc.stop(now + dur + 0.02);

      // 3. 低音の衝撃（ドスッ）
      const thudOsc = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thudOsc.type = 'triangle';
      thudOsc.frequency.setValueAtTime(140, now);
      thudOsc.frequency.exponentialRampToValueAtTime(42, now + 0.22);

      thudGain.gain.setValueAtTime(0.0001, now);
      thudGain.gain.linearRampToValueAtTime(isCritical ? 0.42 : 0.32, now + 0.01);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

      thudOsc.connect(thudGain);
      thudGain.connect(ctx.destination);
      thudOsc.start(now);
      thudOsc.stop(now + 0.26);
    });
  }

  function playShieldBlockSound() {
    withAudioCtx((ctx) => {
      // 結界で攻撃を弾く金属的な「キィン！」
      playToneSequence(
        ctx,
        ctx.currentTime,
        [
          { freq: 880, start: 0, dur: 0.16, peak: 0.22 },
          { freq: 1480, start: 0.04, dur: 0.28, peak: 0.2 },
        ],
        { type: 'triangle', attack: 0.01, stopPad: 0.02 }
      );
    });
  }

  function playHealSound() {
    withAudioCtx((ctx) => {
      const notes = [523.25, 659.25, 783.99, 1046.5].map((freq, idx) => ({
        freq,
        start: idx * 0.065,
      }));
      playToneSequence(ctx, ctx.currentTime, notes, {
        type: 'sine',
        dur: 0.22,
        peak: 0.18,
        attack: 0.012,
        stopPad: 0.02,
      });
    });
  }

  function playItemUseSound() {
    withAudioCtx((ctx) => {
      const notes = [660, 990].map((freq, idx) => ({
        freq,
        start: idx * 0.055,
      }));
      playToneSequence(ctx, ctx.currentTime, notes, {
        type: 'triangle',
        dur: 0.16,
        peak: 0.18,
        attack: 0.01,
        stopPad: 0.02,
      });
    });
  }

  function playWarpSound() {
    withAudioCtx((ctx) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.12);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.28);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.32);
    });
  }

  function playDropSound(rarity) {
    withAudioCtx((ctx) => {
      const seq =
        rarity === 'rare'
          ? [
              { freq: 587.33, start: 0, dur: 0.11, peak: 0.2 },
              { freq: 783.99, start: 0.09, dur: 0.11, peak: 0.22 },
              { freq: 987.77, start: 0.18, dur: 0.12, peak: 0.24 },
              { freq: 1174.66, start: 0.27, dur: 0.14, peak: 0.25 },
              { freq: 1567.98, start: 0.38, dur: 0.55, peak: 0.28 },
            ]
          : rarity === 'uncommon'
          ? [
              { freq: 659.25, start: 0, dur: 0.12, peak: 0.18 },
              { freq: 880, start: 0.09, dur: 0.14, peak: 0.2 },
              { freq: 1318.51, start: 0.18, dur: 0.34, peak: 0.22 },
            ]
          : [
              { freq: 783.99, start: 0, dur: 0.11, peak: 0.16 },
              { freq: 1046.5, start: 0.09, dur: 0.24, peak: 0.18 },
            ];
      playToneSequence(ctx, ctx.currentTime, seq, {
        type: rarity === 'rare' ? 'triangle' : 'sine',
        attack: 0.012,
        stopPad: 0.02,
      });
    });
  }

  function playLevelUpSound() {
    withAudioCtx((ctx) => {
      // レベルアップのファンファーレ（C5 → E5 → G5 → C6）
      playToneSequence(
        ctx,
        ctx.currentTime + 0.12,
        [
          { freq: 523.25, start: 0, dur: 0.13, peak: 0.22 },
          { freq: 659.25, start: 0.11, dur: 0.13, peak: 0.22 },
          { freq: 783.99, start: 0.22, dur: 0.14, peak: 0.24 },
          { freq: 1046.5, start: 0.35, dur: 0.55, peak: 0.28 },
        ],
        { type: 'triangle', attack: 0.015, stopPad: 0.02 }
      );
    });
  }

  function playTimerTickSound() {
    withAudioCtx((ctx) => {
      playTone(ctx, ctx.currentTime, {
        freq: 980,
        start: 0,
        dur: 0.08,
        peak: 0.14,
        type: 'sine',
        attack: 0.008,
        stopPad: 0.01,
      });
    });
  }

  function playBossAppearSound() {
    withAudioCtx((ctx) => {
      playToneSequence(
        ctx,
        ctx.currentTime,
        [
          { freq: 146.83, start: 0, dur: 0.28, peak: 0.34, type: 'sawtooth' },
          { freq: 138.59, start: 0.24, dur: 0.32, peak: 0.36, type: 'sawtooth' },
          { freq: 110.0, start: 0.5, dur: 0.65, peak: 0.42, type: 'sawtooth' },
          { freq: 220.0, start: 0.5, dur: 0.65, peak: 0.22, type: 'triangle' },
        ],
        { attack: 0.02, stopPad: 0.03 }
      );
    });
  }

  function playReviveSound() {
    withAudioCtx((ctx) => {
      playToneSequence(
        ctx,
        ctx.currentTime,
        [
          { freq: 392.0, start: 0, dur: 0.22, peak: 0.22 },
          { freq: 493.88, start: 0.1, dur: 0.24, peak: 0.24 },
          { freq: 587.33, start: 0.2, dur: 0.26, peak: 0.26 },
          { freq: 783.99, start: 0.32, dur: 0.45, peak: 0.3 },
          { freq: 1046.5, start: 0.46, dur: 0.65, peak: 0.32 },
        ],
        { type: 'triangle', attack: 0.02, stopPad: 0.03 }
      );
    });
  }

  // =========================================================================
  // Dungeon Clear BGM (Task #20)
  // =========================================================================

  function createClearBgmNotePlayer(ctx, master, now) {
    return (freq, start, dur, type, peak) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.linearRampToValueAtTime(peak, now + start + 0.018);
      gain.gain.setValueAtTime(peak * 0.78, now + start + Math.max(0.02, dur * 0.65));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.03);
      activeClearBgmNodes.push(osc, gain);
    };
  }

  function playClearBgmScore(playNote, score) {
    score.forEach((part) => {
      if (part.arpeggio) {
        const arp = part.arpeggio;
        arp.freqs.forEach((freq, idx) => {
          const start = arp.start + idx * arp.step;
          part.layers.forEach((layer) => {
            playNote(freq, start, arp.dur, layer.type, layer.peak);
          });
        });
        return;
      }
      part.notes.forEach((n) => {
        part.layers.forEach((layer) => {
          playNote(n.f, n.t, n.d, layer.type, layer.peak);
        });
      });
    });
  }

  function pickNextNormalTrackIndex() {
    const count = NORMAL_CLEAR_SCORES.length;
    let idx = Math.floor(Math.random() * count);
    if (count > 1 && idx === lastClearTrackIndex) {
      idx = (idx + 1 + Math.floor(Math.random() * (count - 1))) % count;
    }
    lastClearTrackIndex = idx;
    return idx;
  }

  function stopClearBgm() {
    clearBgmGeneration += 1;
    if (clearBgmDelayTimer !== null) {
      global.clearTimeout(clearBgmDelayTimer);
      clearBgmDelayTimer = null;
    }
    if (activeClearBgmNodes.length > 0) {
      const nodes = activeClearBgmNodes;
      activeClearBgmNodes = [];
      nodes.forEach((node) => {
        try {
          if (node && typeof node.stop === 'function') node.stop();
        } catch (_err) {
          // already stopped
        }
        try {
          if (node && typeof node.disconnect === 'function') node.disconnect();
        } catch (_err) {
          // ignore
        }
      });
    }
  }

  function playClearBgm(isPerfect, options) {
    stopClearBgm();
    const canPlayOverride =
      options && typeof options.canPlay === 'function' ? options.canPlay : null;
    if (!isSoundEnabled() || !canPlayClearBgm(canPlayOverride)) return;
    const gen = clearBgmGeneration;
    withAudioCtx((ctx) => {
      if (gen !== clearBgmGeneration || !isSoundEnabled() || !canPlayClearBgm(canPlayOverride)) {
        return;
      }
      const now = ctx.currentTime + 0.02;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.85, now);
      master.connect(ctx.destination);
      activeClearBgmNodes.push(master);

      const playNote = createClearBgmNotePlayer(ctx, master, now);
      if (isPerfect) {
        playClearBgmScore(playNote, PERFECT_CLEAR_SCORE);
        return;
      }
      const idx = pickNextNormalTrackIndex();
      playClearBgmScore(playNote, NORMAL_CLEAR_SCORES[idx]);
    });
  }

  function scheduleClearBgm(isPerfect, delayMs, options) {
    stopClearBgm();
    if (!isSoundEnabled()) return;
    const delay = normalizeDelayMs(delayMs, CLEAR_BGM_DELAY_MS);
    const gen = clearBgmGeneration;
    clearBgmDelayTimer = global.setTimeout(() => {
      clearBgmDelayTimer = null;
      if (gen !== clearBgmGeneration) return;
      playClearBgm(Boolean(isPerfect), options);
    }, delay);
  }

  function getLastClearTrackIndex() {
    return lastClearTrackIndex;
  }

  // =========================================================================
  // Post-SE Delayed Auto Speech Scheduler (Task #11: 480ms conflict avoidance)
  // =========================================================================

  function cancelScheduledSpeech() {
    speechGeneration += 1;
    if (speechDelayTimer !== null) {
      global.clearTimeout(speechDelayTimer);
      speechDelayTimer = null;
    }
  }

  function scheduleSpeechAfterSe(speakFn, options) {
    cancelScheduledSpeech();
    if (typeof speakFn !== 'function' || !isSoundEnabled()) {
      return null;
    }
    const delay = normalizeDelayMs(options && options.delayMs, SE_SPEECH_DELAY_MS);
    const canSpeakOverride =
      options && typeof options.canSpeak === 'function' ? options.canSpeak : null;
    const gen = speechGeneration;
    speechDelayTimer = global.setTimeout(() => {
      speechDelayTimer = null;
      if (gen !== speechGeneration) return;
      if (!isSoundEnabled() || !canAutoSpeak(canSpeakOverride)) return;
      try {
        speakFn();
      } catch (_err) {
        // ignore speech callback failures
      }
    }, delay);
    return speechDelayTimer;
  }

  global.EigoAudio = {
    SE_SPEECH_DELAY_MS,
    CLEAR_BGM_DELAY_MS,
    NORMAL_CLEAR_TRACK_COUNT,
    configure,
    getAudioContext,
    unlock,
    playCorrectSound,
    playDamageSound,
    playShieldBlockSound,
    playHealSound,
    playItemUseSound,
    playWarpSound,
    playDropSound,
    playLevelUpSound,
    playTimerTickSound,
    playBossAppearSound,
    playReviveSound,
    playClearBgm,
    scheduleClearBgm,
    stopClearBgm,
    getLastClearTrackIndex,
    scheduleSpeechAfterSe,
    cancelScheduledSpeech,
  };
})(window);
