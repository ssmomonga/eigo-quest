#!/usr/bin/env node
/**
 * Eigo Quest — 問題データ（JSON）管理 CLI（ゼロ依存 / Node.js 標準ライブラリのみ）
 *
 * 使い方:
 *   node scripts/questions-cli.mjs validate [--grade j1]
 *   node scripts/questions-cli.mjs init-enabled [--grade j1]
 *   node scripts/questions-cli.mjs init-difficulty [--grade j1] [--force]
 *   node scripts/questions-cli.mjs disable --id <ID>
 *   node scripts/questions-cli.mjs --delete <ID>
 *   node scripts/questions-cli.mjs enable --id <ID>
 *   node scripts/questions-cli.mjs build [--grade j1] [--out <path>]
 *   node scripts/questions-cli.mjs stats [--grade j1]
 *
 * セキュリティ方針（IPA 1.2 / 1.3 準拠）:
 *   - シェル実行（exec / execSync 等）は一切使用しない
 *   - ID・学年・ファイルパスは正規表現とベースディレクトリ境界チェックで厳格に検証する
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DEFAULT_QUESTIONS_ROOT = path.resolve(ROOT, 'data', 'questions');
const DEFAULT_BUNDLE_OUT = path.resolve(ROOT, 'data', 'questions-bundle.js');

export const ID_REGEX = /^j[1-3]-(GR|P(0[1-9]|1[0-9])|WM)-0[1-9]-[0-9]{3}$/;
export const GRADE_REGEX = /^j[1-3]$/;
export const UNIT_CODE_REGEX = /^(GR|P(0[1-9]|1[0-9])|WM)$/;

export const PATTERN_CODE_TO_TYPE = Object.freeze({
  '01': 'word_en_to_ja_choice',
  '02': 'word_ja_to_en_choice',
  '03': 'word_ja_to_en_input',
  '04': 'sentence_en_to_ja_choice',
  '05': 'sentence_ja_to_en_choice',
  '06': 'sentence_ja_to_en_input',
  '07': 'idiom_en_to_ja_choice',
  '08': 'idiom_ja_to_en_choice',
  '09': 'idiom_ja_to_en_input',
});

export const TYPE_TO_PATTERN_CODE = Object.freeze(
  Object.fromEntries(Object.entries(PATTERN_CODE_TO_TYPE).map(([k, v]) => [v, k]))
);

const REQUIRED_KEYS = [
  'id',
  'unit',
  'type',
  'question',
  'answer',
  'choices',
  'alts',
  'note',
  'enabled',
  'difficulty',
];

export function isValidDifficulty(val) {
  return typeof val === 'number' && Number.isInteger(val) && val >= 1 && val <= 3;
}

function computeContentScore(type, { alphaLen, wordCount, hasApostrophe, hasTilde, isLate, isVeryLate }) {
  if (type.startsWith('word_')) {
    const base = alphaLen <= 4 ? 0 : Math.min(4, alphaLen - 4);
    return base + (hasApostrophe || (isVeryLate && alphaLen >= 6) ? 1 : 0);
  }
  if (type.startsWith('idiom_')) {
    let base;
    if (wordCount <= 2 && alphaLen <= 7) base = 0;
    else if (wordCount <= 2 && alphaLen <= 10) base = 2;
    else if ((wordCount === 3 && alphaLen <= 11) || (wordCount <= 2 && alphaLen >= 11)) base = 3;
    else base = 4;
    return base + (hasTilde || hasApostrophe ? 1 : 0);
  }
  if (type.startsWith('sentence_')) {
    const base = wordCount <= 4 ? 1 : Math.min(4, wordCount - 3);
    return base + (isLate ? 1 : 0) + (wordCount >= 8 ? 1 : 0);
  }
  return null;
}

/**
 * 問題の素材スコア（語彙・スペル・文構造・単元進行）＋出題形式スコアから
 * 3段階の難易度（1: かんたん / 2: ふつう / 3: むずかしい）を決定論的に算出する。
 */
export function computeDifficulty(record) {
  if (!record || typeof record !== 'object') return 2;
  const type = typeof record.type === 'string' ? record.type : '';
  if (!(type in TYPE_TO_PATTERN_CODE)) return 2;

  const formatScore = type.endsWith('_en_to_ja_choice')
    ? 0
    : type.endsWith('_ja_to_en_choice')
      ? 1
      : type.endsWith('_ja_to_en_input')
        ? 2
        : null;
  if (formatScore === null) return 2;

  const en = String(formatScore === 0 ? record.question || '' : record.answer || '');
  const alphaLen = (en.match(/[A-Za-z]/g) || []).length;
  const wordCount = en.replace(/[~～〜]/g, ' ').trim().split(/\s+/).filter(Boolean).length;
  const unitMatch = /^P(\d+)$/.exec(String(record.unit || ''));
  const unitNum = unitMatch ? Number.parseInt(unitMatch[1], 10) : 0;

  const contentScore = computeContentScore(type, {
    alphaLen,
    wordCount,
    hasApostrophe: /['’]/.test(en),
    hasTilde: /[~～〜]/.test(en),
    isLate: unitNum >= 5,
    isVeryLate: unitNum >= 8,
  });
  if (contentScore === null) return 2;

  const total = contentScore + formatScore;
  if (total <= 2) return 1;
  return total <= 4 ? 2 : 3;
}

const XSS_WARNING_PATTERNS = [
  /<script\b/i,
  /<\/script>/i,
  /javascript\s*:/i,
  /\bon[a-z]+\s*=/i,
  /<iframe\b/i,
  /<svg\b/i,
  /<img\b[^>]*onerror/i,
];

const DEFAULT_UNIT_TITLES = Object.freeze({
  GR: 'Get Ready',
  WM: 'Word Map',
});

/**
 * パスが baseDir 配下に厳密に収まることを検証する（IPA 1.3 パストラバーサル防止）
 */
export function resolveSafeSubpath(baseDir, ...segments) {
  const resolvedBase = path.resolve(baseDir);
  for (const seg of segments) {
    if (typeof seg !== 'string' || seg.length === 0) {
      throw new Error('空のパスセグメントは許可されていません');
    }
    if (seg.includes('..') || seg.includes('\0') || path.isAbsolute(seg)) {
      throw new Error(`不正なパスセグメントを検出しました: ${seg}`);
    }
  }
  const target = path.resolve(resolvedBase, ...segments);
  const rel = path.relative(resolvedBase, target);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`ベースディレクトリ外への参照は禁止されています: ${target}`);
  }
  // 既存ファイル／ディレクトリの場合はシンボリックリンク先も境界内か検査
  if (fs.existsSync(resolvedBase) && fs.existsSync(target)) {
    const realBase = fs.realpathSync(resolvedBase);
    const realTarget = fs.realpathSync(target);
    const realRel = path.relative(realBase, realTarget);
    if (realRel.startsWith('..') || path.isAbsolute(realRel)) {
      throw new Error(`シンボリックリンクによるルート外参照を拒否しました: ${target}`);
    }
  }
  return target;
}

export function assertValidGrade(grade) {
  if (typeof grade !== 'string' || !GRADE_REGEX.test(grade)) {
    throw new Error(`不正な学年指定です（j1〜j3 を指定してください）: ${String(grade)}`);
  }
  return grade;
}

export function parseQuestionId(id) {
  if (typeof id !== 'string' || !ID_REGEX.test(id)) {
    throw new Error(`不正な問題 ID 形式です: ${String(id)}`);
  }
  const [grade, unit, patternCode, serial] = id.split('-');
  return { id, grade, unit, patternCode, serial };
}

/**
 * 単元コードの決定論的ソート順（GR -> P01..P19 -> WM）
 */
export function compareUnitCodes(a, b) {
  const rank = (code) => {
    if (code === 'GR') return 0;
    if (code === 'WM') return 200;
    const m = /^P(\d+)$/.exec(code);
    if (m) return Number.parseInt(m[1], 10);
    return 100;
  };
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  return a.localeCompare(b, 'en');
}

function listGradeUnitFiles(baseDir, grade) {
  assertValidGrade(grade);
  const gradeDir = resolveSafeSubpath(baseDir, grade);
  if (!fs.existsSync(gradeDir)) {
    throw new Error(`学年ディレクトリが見つかりません: ${gradeDir}`);
  }
  const entries = fs.readdirSync(gradeDir, { withFileTypes: true });
  const unitFiles = [];
  for (const entry of entries) {
    if (entry.name.startsWith('_') || !entry.name.endsWith('.json')) continue;
    const unitCode = entry.name.slice(0, -5);
    if (!UNIT_CODE_REGEX.test(unitCode)) continue;
    const filePath = resolveSafeSubpath(baseDir, grade, entry.name);
    if (!fs.statSync(filePath).isFile()) continue;
    unitFiles.push({ unitCode, fileName: entry.name, filePath });
  }
  unitFiles.sort((a, b) => compareUnitCodes(a.unitCode, b.unitCode));
  return unitFiles;
}

function readJsonArrayFile(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(`JSON パースエラー (${path.basename(filePath)}): ${err.message}`);
  }
  if (!Array.isArray(parsed)) {
    throw new Error(`トップレベルが配列ではありません (${path.basename(filePath)})`);
  }
  return parsed;
}

function detectXssWarnings(rec) {
  const warnings = [];
  const fields = [
    ['question', rec.question],
    ['answer', rec.answer],
    ['note', rec.note],
    ...(Array.isArray(rec.choices) ? rec.choices.map((c, i) => [`choices[${i}]`, c]) : []),
    ...(Array.isArray(rec.alts) ? rec.alts.map((a, i) => [`alts[${i}]`, a]) : []),
  ];
  for (const [field, val] of fields) {
    if (typeof val !== 'string') continue;
    for (const regex of XSS_WARNING_PATTERNS) {
      if (regex.test(val)) {
        warnings.push(`${rec.id || '?'} (${field}): XSS 危険文字列パターンを検出`);
        break;
      }
    }
  }
  return warnings;
}

function validateRecord(rec, ctx) {
  const errors = [];
  const warnings = [];
  const label = `${ctx.fileName}[${ctx.index}]${rec && rec.id ? ` (${rec.id})` : ''}`;

  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) {
    errors.push(`${label}: レコードがオブジェクトではありません`);
    return { errors, warnings };
  }

  for (const key of REQUIRED_KEYS) {
    if (!(key in rec)) {
      errors.push(`${label}: 必須キー "${key}" が欠落しています`);
    }
  }

  if (typeof rec.id !== 'string' || !ID_REGEX.test(rec.id)) {
    errors.push(`${label}: id が正規表現に一致しません (${String(rec.id)})`);
  } else {
    const [idGrade, idUnit, idPatternCode] = rec.id.split('-');
    if (idGrade !== ctx.grade) {
      errors.push(`${label}: id の学年 "${idGrade}" がディレクトリ "${ctx.grade}" と不一致`);
    }
    if (idUnit !== ctx.unitCode) {
      errors.push(`${label}: id の単元 "${idUnit}" がファイル名 "${ctx.unitCode}" と不一致`);
    }
    if (PATTERN_CODE_TO_TYPE[idPatternCode] !== rec.type) {
      errors.push(
        `${label}: id のパターンコード "${idPatternCode}" と type "${String(rec.type)}" が不一致`
      );
    }
    if (ctx.seenGlobalIds.has(rec.id)) {
      errors.push(`${label}: id "${rec.id}" がファイル横断で重複しています`);
    } else {
      ctx.seenGlobalIds.add(rec.id);
    }
  }

  if (typeof rec.unit !== 'string' || rec.unit !== ctx.unitCode) {
    errors.push(`${label}: unit "${String(rec.unit)}" がファイル名 "${ctx.unitCode}" と不一致`);
  }

  if (typeof rec.type !== 'string' || !(rec.type in TYPE_TO_PATTERN_CODE)) {
    errors.push(`${label}: 未知の type "${String(rec.type)}"`);
  }

  if (typeof rec.question !== 'string' || rec.question.trim().length === 0) {
    errors.push(`${label}: question が空または文字列ではありません`);
  }
  if (typeof rec.answer !== 'string' || rec.answer.trim().length === 0) {
    errors.push(`${label}: answer が空または文字列ではありません`);
  }
  if (typeof rec.note !== 'string') {
    errors.push(`${label}: note が文字列ではありません`);
  }
  if (typeof rec.enabled !== 'boolean') {
    errors.push(`${label}: enabled が boolean ではありません (${typeof rec.enabled})`);
  }
  if (!isValidDifficulty(rec.difficulty)) {
    errors.push(`${label}: difficulty が 1〜3 の整数ではありません (${String(rec.difficulty)})`);
  }

  if (!Array.isArray(rec.alts) || !rec.alts.every((a) => typeof a === 'string')) {
    errors.push(`${label}: alts が文字列配列ではありません`);
  }

  if (!Array.isArray(rec.choices) || !rec.choices.every((c) => typeof c === 'string')) {
    errors.push(`${label}: choices が文字列配列ではありません`);
  } else if (typeof rec.type === 'string') {
    if (rec.type.endsWith('_choice')) {
      if (rec.choices.length !== 4) {
        errors.push(`${label}: 選択式は choices が 4 件必須です（現在 ${rec.choices.length} 件）`);
      }
      if (new Set(rec.choices).size !== rec.choices.length) {
        errors.push(`${label}: choices に重複する選択肢があります`);
      }
      if (typeof rec.answer === 'string' && !rec.choices.includes(rec.answer)) {
        errors.push(`${label}: choices に正解 answer が含まれていません`);
      }
    } else if (rec.type.endsWith('_input')) {
      if (rec.choices.length !== 0) {
        errors.push(`${label}: 入力式は choices が空配列 [] である必要があります`);
      }
    }
  }

  if (typeof rec.type === 'string' && typeof rec.question === 'string') {
    const dupKey = `${rec.type}\u0000${rec.question}`;
    if (ctx.seenFileTypeQuestion.has(dupKey)) {
      errors.push(`${label}: 同一ファイル内で (type, question) が重複しています`);
    } else {
      ctx.seenFileTypeQuestion.add(dupKey);
    }
  }

  warnings.push(...detectXssWarnings(rec));
  return { errors, warnings };
}

export function validateGrade({ baseDir = DEFAULT_QUESTIONS_ROOT, grade = 'j1' } = {}) {
  const unitFiles = listGradeUnitFiles(baseDir, grade);
  const errors = [];
  const warnings = [];
  const seenGlobalIds = new Set();
  let totalRecords = 0;
  let enabledCount = 0;
  let disabledCount = 0;

  for (const uf of unitFiles) {
    let records;
    try {
      records = readJsonArrayFile(uf.filePath);
    } catch (err) {
      errors.push(err.message);
      continue;
    }
    const seenFileTypeQuestion = new Set();
    records.forEach((rec, index) => {
      totalRecords += 1;
      if (rec && rec.enabled === true) enabledCount += 1;
      else if (rec && rec.enabled === false) disabledCount += 1;
      const res = validateRecord(rec, {
        grade,
        unitCode: uf.unitCode,
        fileName: uf.fileName,
        index,
        seenGlobalIds,
        seenFileTypeQuestion,
      });
      errors.push(...res.errors);
      warnings.push(...res.warnings);
    });
  }

  return {
    ok: errors.length === 0,
    grade,
    fileCount: unitFiles.length,
    totalRecords,
    enabledCount,
    disabledCount,
    errors,
    warnings,
  };
}

function updateGradeRecords({ baseDir, grade }, transformRecord) {
  const unitFiles = listGradeUnitFiles(baseDir, grade);
  let updatedFiles = 0;
  let updatedRecords = 0;
  let skippedRecords = 0;

  for (const uf of unitFiles) {
    const records = readJsonArrayFile(uf.filePath);
    let fileChanged = false;
    const nextRecords = records.map((rec) => {
      if (!rec || typeof rec !== 'object' || Array.isArray(rec)) {
        return rec;
      }
      const next = transformRecord(rec);
      if (next === null) {
        skippedRecords += 1;
        return rec;
      }
      fileChanged = true;
      updatedRecords += 1;
      return next;
    });
    if (fileChanged) {
      fs.writeFileSync(uf.filePath, `${JSON.stringify(nextRecords, null, 2)}\n`, 'utf8');
      updatedFiles += 1;
    }
  }

  return { grade, fileCount: unitFiles.length, updatedFiles, updatedRecords, skippedRecords };
}

export function initEnabled({ baseDir = DEFAULT_QUESTIONS_ROOT, grade = 'j1' } = {}) {
  return updateGradeRecords({ baseDir, grade }, (rec) =>
    typeof rec.enabled === 'boolean' ? null : { ...rec, enabled: true }
  );
}

export function initDifficulty({
  baseDir = DEFAULT_QUESTIONS_ROOT,
  grade = 'j1',
  force = false,
} = {}) {
  return updateGradeRecords({ baseDir, grade }, (rec) => {
    if (!force && isValidDifficulty(rec.difficulty)) return null;
    const nextDiff = computeDifficulty(rec);
    return rec.difficulty === nextDiff ? null : { ...rec, difficulty: nextDiff };
  });
}

export function setRecordEnabled({ baseDir = DEFAULT_QUESTIONS_ROOT, id, enabled }) {
  const parsed = parseQuestionId(id);
  const filePath = resolveSafeSubpath(baseDir, parsed.grade, `${parsed.unit}.json`);
  if (!fs.existsSync(filePath)) {
    throw new Error(`対象単元ファイルが見つかりません: ${filePath}`);
  }
  const records = readJsonArrayFile(filePath);
  const idx = records.findIndex((r) => r && r.id === parsed.id);
  if (idx === -1) {
    throw new Error(`問題 ID が見つかりません: ${parsed.id}`);
  }
  const prev = records[idx].enabled;
  records[idx] = { ...records[idx], enabled: Boolean(enabled) };
  fs.writeFileSync(filePath, `${JSON.stringify(records, null, 2)}\n`, 'utf8');

  const validation = validateGrade({ baseDir, grade: parsed.grade });
  return {
    id: parsed.id,
    grade: parsed.grade,
    unit: parsed.unit,
    previousEnabled: prev,
    enabled: Boolean(enabled),
    validation,
  };
}

function loadUnitMetadata(baseDir, grade, unitFiles) {
  const metaPath = resolveSafeSubpath(baseDir, grade, '_units.json');
  let metaMap = new Map();
  if (fs.existsSync(metaPath)) {
    const raw = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    if (Array.isArray(raw)) {
      for (const entry of raw) {
        if (entry && typeof entry.code === 'string') {
          metaMap.set(entry.code, entry);
        }
      }
    } else if (raw && typeof raw === 'object') {
      for (const [code, entry] of Object.entries(raw)) {
        if (entry && typeof entry === 'object') {
          metaMap.set(code, { code, ...entry });
        }
      }
    }
  }

  return unitFiles.map((uf) => {
    const m = metaMap.get(uf.unitCode) || {};
    const defaultTitle = DEFAULT_UNIT_TITLES[uf.unitCode] || uf.unitCode;
    return {
      id: `${grade}-${uf.unitCode}`,
      code: uf.unitCode,
      title: typeof m.title === 'string' && m.title.trim() ? m.title.trim() : defaultTitle,
      description: typeof m.description === 'string' ? m.description.trim() : '',
    };
  });
}

export function buildBundle({
  baseDir = DEFAULT_QUESTIONS_ROOT,
  grade = 'j1',
  outPath = DEFAULT_BUNDLE_OUT,
} = {}) {
  const validation = validateGrade({ baseDir, grade });
  if (!validation.ok) {
    return { ok: false, validation };
  }

  const unitFiles = listGradeUnitFiles(baseDir, grade);
  const units = loadUnitMetadata(baseDir, grade, unitFiles);
  const questions = [];

  for (const uf of unitFiles) {
    const records = readJsonArrayFile(uf.filePath);
    const sorted = records.slice().sort((a, b) => a.id.localeCompare(b.id, 'en'));
    for (const rec of sorted) {
      questions.push({
        id: rec.id,
        unit: rec.unit,
        type: rec.type,
        question: rec.question,
        answer: rec.answer,
        choices: rec.choices,
        alts: rec.alts,
        note: rec.note,
        enabled: rec.enabled,
        difficulty: rec.difficulty,
      });
    }
  }

  const payload = {
    version: 1,
    grade,
    units,
    questions,
  };

  // JS 文字列内で </script> 誤解釈されないよう念のためエスケープ
  const serialized = JSON.stringify(payload).replace(/<\/script>/gi, '<\\/script>');
  const content = [
    '/**',
    ' * Eigo Quest — 問題データバンドル（scripts/questions-cli.mjs build により自動生成）',
    ' * 正本は data/questions/j{1,2,3}/*.json です。直接編集しないでください。',
    ' */',
    '(function (global) {',
    "  'use strict';",
    `  global.EIGO_QUEST_QUESTIONS_BUNDLE = ${serialized};`,
    '})(window);',
    '',
  ].join('\n');

  const resolvedOut = path.resolve(outPath);
  fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
  fs.writeFileSync(resolvedOut, content, 'utf8');

  return {
    ok: true,
    grade,
    outPath: resolvedOut,
    unitCount: units.length,
    totalCount: questions.length,
    enabledCount: validation.enabledCount,
    disabledCount: validation.disabledCount,
    bytes: Buffer.byteLength(content, 'utf8'),
    validation,
  };
}

export function computeStats({ baseDir = DEFAULT_QUESTIONS_ROOT, grade = 'j1' } = {}) {
  const unitFiles = listGradeUnitFiles(baseDir, grade);
  const byUnit = {};
  const byType = {};
  const byDifficulty = { 1: 0, 2: 0, 3: 0 };
  let total = 0;
  let enabled = 0;
  let disabled = 0;
  let emptyAlts = 0;
  let tildeCount = 0;

  for (const uf of unitFiles) {
    const records = readJsonArrayFile(uf.filePath);
    byUnit[uf.unitCode] = {
      total: 0,
      enabled: 0,
      disabled: 0,
      byDifficulty: { 1: 0, 2: 0, 3: 0 },
    };
    for (const rec of records) {
      total += 1;
      byUnit[uf.unitCode].total += 1;
      if (rec.enabled === false) {
        disabled += 1;
        byUnit[uf.unitCode].disabled += 1;
      } else {
        enabled += 1;
        byUnit[uf.unitCode].enabled += 1;
      }
      if (isValidDifficulty(rec.difficulty)) {
        byDifficulty[rec.difficulty] += 1;
        byUnit[uf.unitCode].byDifficulty[rec.difficulty] += 1;
      }
      byType[rec.type] = (byType[rec.type] || 0) + 1;
      if (Array.isArray(rec.alts) && rec.alts.length === 0) emptyAlts += 1;
      if (
        (typeof rec.question === 'string' && /[~～]/.test(rec.question)) ||
        (typeof rec.answer === 'string' && /[~～]/.test(rec.answer))
      ) {
        tildeCount += 1;
      }
    }
  }

  return {
    grade,
    fileCount: unitFiles.length,
    total,
    enabled,
    disabled,
    emptyAlts,
    tildeCount,
    byDifficulty,
    byUnit,
    byType,
  };
}

function parseCliArgs(argv) {
  const args = argv.slice(2);
  let command = null;
  let grade = 'j1';
  let id = null;
  let outPath = DEFAULT_BUNDLE_OUT;
  let baseDir = DEFAULT_QUESTIONS_ROOT;
  let force = false;

  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--help' || a === '-h') {
      return { command: 'help' };
    }
    if (a === '--force') {
      force = true;
      continue;
    }
    if (a === '--delete' || a === '--disable') {
      command = 'disable';
      id = args[i + 1] || null;
      i += 1;
      continue;
    }
    if (a === '--grade') {
      grade = args[i + 1] || '';
      i += 1;
      continue;
    }
    if (a === '--id') {
      id = args[i + 1] || '';
      i += 1;
      continue;
    }
    if (a === '--out') {
      outPath = args[i + 1] || '';
      i += 1;
      continue;
    }
    if (a === '--base-dir') {
      baseDir = args[i + 1] || '';
      i += 1;
      continue;
    }
    if (!command && !a.startsWith('-')) {
      command = a;
      continue;
    }
    if ((command === 'disable' || command === 'delete' || command === 'enable') && !id && !a.startsWith('-')) {
      id = a;
      continue;
    }
    throw new Error(`未対応の引数です: ${a}`);
  }

  if (command === 'delete') command = 'disable';
  return { command, grade, id, outPath, baseDir, force };
}

function printHelp() {
  console.log(`使い方:
  node scripts/questions-cli.mjs validate [--grade j1]
  node scripts/questions-cli.mjs init-enabled [--grade j1]
  node scripts/questions-cli.mjs init-difficulty [--grade j1] [--force]
  node scripts/questions-cli.mjs disable --id <ID>
  node scripts/questions-cli.mjs --delete <ID>
  node scripts/questions-cli.mjs enable --id <ID>
  node scripts/questions-cli.mjs build [--grade j1] [--out <path>]
  node scripts/questions-cli.mjs stats [--grade j1]`);
}

function main() {
  let opts;
  try {
    opts = parseCliArgs(process.argv);
  } catch (err) {
    console.error(`[ERROR] ${err.message}`);
    process.exit(1);
  }

  if (!opts.command || opts.command === 'help') {
    printHelp();
    process.exit(opts.command === 'help' ? 0 : 1);
  }

  try {
    if (opts.command === 'validate') {
      const res = validateGrade({ baseDir: opts.baseDir, grade: opts.grade });
      console.log(
        `[validate] grade=${res.grade} files=${res.fileCount} total=${res.totalRecords} (enabled=${res.enabledCount}, disabled=${res.disabledCount})`
      );
      if (res.warnings.length > 0) {
        console.warn(`[WARN] XSS 警告 ${res.warnings.length} 件:`);
        res.warnings.slice(0, 20).forEach((w) => console.warn(`  - ${w}`));
      }
      if (!res.ok) {
        console.error(`[FAIL] エラー ${res.errors.length} 件:`);
        res.errors.slice(0, 50).forEach((e) => console.error(`  - ${e}`));
        process.exit(1);
      }
      console.log('[PASS] バリデーションエラー 0 件');
      return;
    }

    if (opts.command === 'init-enabled') {
      const res = initEnabled({ baseDir: opts.baseDir, grade: opts.grade });
      console.log(
        `[init-enabled] grade=${res.grade} files=${res.fileCount} updatedFiles=${res.updatedFiles} updatedRecords=${res.updatedRecords} skipped=${res.skippedRecords}`
      );
      return;
    }

    if (opts.command === 'init-difficulty') {
      const res = initDifficulty({
        baseDir: opts.baseDir,
        grade: opts.grade,
        force: opts.force,
      });
      console.log(
        `[init-difficulty] grade=${res.grade} files=${res.fileCount} updatedFiles=${res.updatedFiles} updatedRecords=${res.updatedRecords} skipped=${res.skippedRecords}`
      );
      return;
    }

    if (opts.command === 'disable' || opts.command === 'enable') {
      if (!opts.id) {
        console.error(`[ERROR] --id <ID> を指定してください`);
        process.exit(1);
      }
      const nextEnabled = opts.command === 'enable';
      const res = setRecordEnabled({ baseDir: opts.baseDir, id: opts.id, enabled: nextEnabled });
      console.log(
        `[${opts.command}] ${res.id}: enabled ${String(res.previousEnabled)} -> ${String(res.enabled)}`
      );
      if (!res.validation.ok) {
        console.error(`[FAIL] 更新後の validate でエラー ${res.validation.errors.length} 件:`);
        res.validation.errors.slice(0, 20).forEach((e) => console.error(`  - ${e}`));
        process.exit(1);
      }
      console.log(`[PASS] 更新後 validate OK (enabled=${res.validation.enabledCount}, disabled=${res.validation.disabledCount})`);
      return;
    }

    if (opts.command === 'build') {
      const res = buildBundle({ baseDir: opts.baseDir, grade: opts.grade, outPath: opts.outPath });
      if (!res.ok) {
        console.error(`[FAIL] validate エラーのため build を中止しました (${res.validation.errors.length} 件)`);
        res.validation.errors.slice(0, 20).forEach((e) => console.error(`  - ${e}`));
        process.exit(1);
      }
      console.log(
        `[build] grade=${res.grade} units=${res.unitCount} total=${res.totalCount} (enabled=${res.enabledCount}, disabled=${res.disabledCount}) size=${res.bytes}B -> ${res.outPath}`
      );
      return;
    }

    if (opts.command === 'stats') {
      const res = computeStats({ baseDir: opts.baseDir, grade: opts.grade });
      const pct = (n) => (res.total > 0 ? `${((n / res.total) * 100).toFixed(1)}%` : '0.0%');
      console.log(
        `[stats] grade=${res.grade} files=${res.fileCount} total=${res.total} (enabled=${res.enabled}, disabled=${res.disabled}) emptyAlts=${res.emptyAlts} tilde=${res.tildeCount}`
      );
      console.log(
        `  難易度別: ★かんたん=${res.byDifficulty[1]} (${pct(res.byDifficulty[1])}) / ★★ふつう=${res.byDifficulty[2]} (${pct(res.byDifficulty[2])}) / ★★★むずかしい=${res.byDifficulty[3]} (${pct(res.byDifficulty[3])})`
      );
      console.log('  単元別:');
      for (const [u, c] of Object.entries(res.byUnit)) {
        const d = c.byDifficulty;
        console.log(
          `    ${u}: total=${c.total} (enabled=${c.enabled}, disabled=${c.disabled}) [★1=${d[1]}, ★2=${d[2]}, ★3=${d[3]}]`
        );
      }
      console.log('  パターン別:');
      for (const [t, c] of Object.entries(res.byType).sort((a, b) => a[0].localeCompare(b[0]))) {
        console.log(`    ${t}: ${c}`);
      }
      return;
    }

    console.error(`[ERROR] 未知のサブコマンドです: ${opts.command}`);
    printHelp();
    process.exit(1);
  } catch (err) {
    console.error(`[ERROR] ${err.message}`);
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main();
}
