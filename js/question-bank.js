/**
 * Eigo Quest — 問題データ統合アダプタ（本番 JSON バンドル層）
 *
 * - ゼロビルド（IIFE + window.EigoQuestionBank）
 * - 単方向依存: data/* -> EigoQuestionBank -> EigoGrading / 上位モジュール
 * - DOM / localStorage 非依存の純粋データ層
 */
(function (global) {
  'use strict';

  const JSON_ID_REGEX = /^j[1-3]-(GR|P(0[1-9]|1[0-9])|WM)-0[1-9]-[0-9]{3}$/;

  const TYPE_META = Object.freeze({
    word_en_to_ja_choice: Object.freeze({
      code: '01',
      kind: 'word',
      patternId: 'en_to_ja_word',
      inputMode: 'choice',
      promptLang: 'en',
      answerLang: 'ja',
    }),
    word_ja_to_en_choice: Object.freeze({
      code: '02',
      kind: 'word',
      patternId: 'ja_to_en_word',
      inputMode: 'choice',
      promptLang: 'ja',
      answerLang: 'en',
    }),
    word_ja_to_en_input: Object.freeze({
      code: '03',
      kind: 'word',
      patternId: 'ja_to_en_word',
      inputMode: 'typing',
      promptLang: 'ja',
      answerLang: 'en',
    }),
    sentence_en_to_ja_choice: Object.freeze({
      code: '04',
      kind: 'sentence',
      patternId: 'en_to_ja_sentence',
      inputMode: 'choice',
      promptLang: 'en',
      answerLang: 'ja',
    }),
    sentence_ja_to_en_choice: Object.freeze({
      code: '05',
      kind: 'sentence',
      patternId: 'ja_to_en_sentence',
      inputMode: 'choice',
      promptLang: 'ja',
      answerLang: 'en',
    }),
    sentence_ja_to_en_input: Object.freeze({
      code: '06',
      kind: 'sentence',
      patternId: 'ja_to_en_sentence',
      inputMode: 'typing',
      promptLang: 'ja',
      answerLang: 'en',
    }),
    idiom_en_to_ja_choice: Object.freeze({
      code: '07',
      kind: 'idiom',
      patternId: 'en_to_ja_idiom',
      inputMode: 'choice',
      promptLang: 'en',
      answerLang: 'ja',
    }),
    idiom_ja_to_en_choice: Object.freeze({
      code: '08',
      kind: 'idiom',
      patternId: 'ja_to_en_idiom',
      inputMode: 'choice',
      promptLang: 'ja',
      answerLang: 'en',
    }),
    idiom_ja_to_en_input: Object.freeze({
      code: '09',
      kind: 'idiom',
      patternId: 'ja_to_en_idiom',
      inputMode: 'typing',
      promptLang: 'ja',
      answerLang: 'en',
    }),
  });

  const INPUT_TO_PAIR_CHOICE_CODE = Object.freeze({
    '03': '02',
    '06': '05',
    '09': '08',
  });

  function isJsonQuestionId(id) {
    return typeof id === 'string' && JSON_ID_REGEX.test(id);
  }

  function getPairChoiceId(inputId) {
    if (!isJsonQuestionId(inputId)) return null;
    const parts = inputId.split('-');
    const pairCode = INPUT_TO_PAIR_CHOICE_CODE[parts[2]];
    if (!pairCode) return null;
    return `${parts[0]}-${parts[1]}-${pairCode}-${parts[3]}`;
  }

  function isValidFixedChoices(choices, answer) {
    if (!Array.isArray(choices) || choices.length !== 4) return false;
    if (typeof answer !== 'string' || !answer) return false;
    const seen = new Set();
    let hasAnswer = false;
    for (const c of choices) {
      if (typeof c !== 'string' || c.length === 0) return false;
      if (seen.has(c)) return false;
      seen.add(c);
      if (c === answer) hasAnswer = true;
    }
    return hasAnswer;
  }

  function sanitizeAlts(alts) {
    if (!Array.isArray(alts)) return [];
    return alts.filter((a) => typeof a === 'string' && a.trim().length > 0);
  }

  function normalizeDifficulty(val) {
    return typeof val === 'number' && Number.isInteger(val) && val >= 1 && val <= 3 ? val : 2;
  }

  function buildEnabledChoiceMap(questions) {
    const map = new Map();
    if (!Array.isArray(questions)) return map;
    for (const rec of questions) {
      if (!rec || rec.enabled === false) continue;
      if (!isJsonQuestionId(rec.id)) continue;
      if (isValidFixedChoices(rec.choices, rec.answer)) {
        map.set(rec.id, rec.choices.slice());
      }
    }
    return map;
  }

  function convertBundleRecordToItem(rec, enabledChoiceMap) {
    if (!rec || typeof rec !== 'object') return null;
    const meta = TYPE_META[rec.type];
    if (!meta) return null;

    const isEnPrompt = meta.promptLang === 'en';
    const en = isEnPrompt ? rec.question : rec.answer;
    const ja = isEnPrompt ? rec.answer : rec.question;
    const altsList = sanitizeAlts(rec.alts);
    const alts = meta.answerLang === 'en' ? { en: altsList, ja: [] } : { en: [], ja: altsList };

    const fixedChoices =
      meta.inputMode === 'choice' && isValidFixedChoices(rec.choices, rec.answer)
        ? rec.choices.slice()
        : null;

    let pairChoices = null;
    const pairChoiceId = meta.inputMode === 'typing' ? getPairChoiceId(rec.id) : null;
    if (pairChoiceId && enabledChoiceMap && enabledChoiceMap.has(pairChoiceId)) {
      const cand = enabledChoiceMap.get(pairChoiceId);
      if (isValidFixedChoices(cand, rec.answer)) {
        pairChoices = cand.slice();
      }
    }

    return {
      id: rec.id,
      unit: rec.unit,
      type: rec.type,
      source: 'bundle',
      enabled: rec.enabled !== false,
      difficulty: normalizeDifficulty(rec.difficulty),
      kind: meta.kind,
      patternId: meta.patternId,
      inputMode: meta.inputMode,
      en,
      ja,
      prompt: rec.question,
      answer: rec.answer,
      fixedChoices,
      pairChoiceId,
      pairChoices,
      alts,
      note: typeof rec.note === 'string' ? rec.note : '',
      pos: null,
    };
  }

  function normalizeBundleToChapters(bundle) {
    if (!bundle || typeof bundle !== 'object' || !Array.isArray(bundle.questions)) {
      return [];
    }

    const grade = typeof bundle.grade === 'string' && bundle.grade ? bundle.grade : 'j1';
    const enabledChoiceMap = buildEnabledChoiceMap(bundle.questions);
    const chapterMap = new Map();
    const chapters = [];

    const ensureChapter = (unitMeta) => {
      const code = unitMeta.code;
      if (chapterMap.has(code)) return chapterMap.get(code);
      const ch = {
        id: unitMeta.id || `${grade}-${code}`,
        code,
        title: unitMeta.title || code,
        description: unitMeta.description || '',
        isSample: false,
        sentences: [],
        words: [],
        idioms: [],
      };
      chapterMap.set(code, ch);
      chapters.push(ch);
      return ch;
    };

    if (Array.isArray(bundle.units)) {
      for (const u of bundle.units) {
        if (u && typeof u.code === 'string' && u.code) {
          ensureChapter(u);
        }
      }
    }

    for (const rec of bundle.questions) {
      if (!rec || rec.enabled === false) continue;
      const item = convertBundleRecordToItem(rec, enabledChoiceMap);
      if (!item) continue;
      const ch = ensureChapter({ code: rec.unit });
      if (item.kind === 'sentence') ch.sentences.push(item);
      else if (item.kind === 'word') ch.words.push(item);
      else if (item.kind === 'idiom') ch.idioms.push(item);
    }

    return chapters;
  }

  let cachedBundleRef = null;
  let cachedBundleChapters = null;

  function getChapters() {
    const bundle = global.EIGO_QUEST_QUESTIONS_BUNDLE;
    if (!bundle) {
      cachedBundleRef = null;
      cachedBundleChapters = null;
      return [];
    }
    if (bundle === cachedBundleRef && Array.isArray(cachedBundleChapters)) {
      return cachedBundleChapters;
    }
    cachedBundleRef = bundle;
    cachedBundleChapters = normalizeBundleToChapters(bundle);
    return cachedBundleChapters;
  }

  function getBundleChapters(bundleOverride) {
    if (bundleOverride === undefined) {
      return getChapters();
    }
    return normalizeBundleToChapters(bundleOverride);
  }

  function resolvePairChoices(bundle, inputId, expectedAnswer) {
    const pairId = getPairChoiceId(inputId);
    if (!pairId || !bundle || !Array.isArray(bundle.questions)) return null;
    const pair = bundle.questions.find((q) => q && q.id === pairId && q.enabled !== false);
    if (!pair) return null;
    const targetAnswer = typeof expectedAnswer === 'string' && expectedAnswer ? expectedAnswer : pair.answer;
    return isValidFixedChoices(pair.choices, targetAnswer) ? pair.choices.slice() : null;
  }

  global.EigoQuestionBank = {
    JSON_ID_REGEX,
    TYPE_META,
    INPUT_TO_PAIR_CHOICE_CODE,
    isJsonQuestionId,
    getPairChoiceId,
    isValidFixedChoices,
    normalizeDifficulty,
    normalizeBundleToChapters,
    getChapters,
    getBundleChapters,
    resolvePairChoices,
  };
})(window);
