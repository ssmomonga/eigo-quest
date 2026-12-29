#!/usr/bin/env node
/**
 * Eigo Quest — 静的・構文・規約チェック（ゼロ依存 / Node.js 標準ライブラリのみ）
 *
 * 実行方法: node test/check-static.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

let passCount = 0;
let failCount = 0;

function pass(label, detail = '') {
  passCount += 1;
  console.log(`  [PASS] ${label}${detail ? ` (${detail})` : ''}`);
}

function fail(label, detail = '') {
  failCount += 1;
  console.error(`  [FAIL] ${label}${detail ? `: ${detail}` : ''}`);
}

function listJsFiles(dirRel) {
  const abs = path.join(ROOT, dirRel);
  if (!fs.existsSync(abs)) return [];
  return fs
    .readdirSync(abs)
    .filter((f) => f.endsWith('.js'))
    .sort()
    .map((f) => path.join(dirRel, f));
}

function stripJsComments(source) {
  // 文字列リテラルを保護しつつ // コメントと /* */ コメントを除去する簡易スキャナ
  let out = '';
  let i = 0;
  const len = source.length;
  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];

    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      out += ch;
      i += 1;
      while (i < len) {
        const c = source[i];
        out += c;
        if (c === '\\') {
          i += 1;
          if (i < len) out += source[i];
        } else if (c === quote) {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    if (ch === '/' && next === '/') {
      i += 2;
      while (i < len && source[i] !== '\n') i += 1;
      continue;
    }

    if (ch === '/' && next === '*') {
      i += 2;
      while (i < len && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') out += '\n';
        i += 1;
      }
      i += 2;
      continue;
    }

    out += ch;
    i += 1;
  }
  return out;
}

function scanCss(source) {
  let cleaned = '';
  let hasUnclosedComment = false;
  let i = 0;
  const len = source.length;
  while (i < len) {
    const ch = source[i];
    if (ch === '/' && source[i + 1] === '*') {
      i += 2;
      let closed = false;
      while (i < len) {
        if (source[i] === '*' && source[i + 1] === '/') {
          i += 2;
          closed = true;
          break;
        }
        i += 1;
      }
      if (!closed) hasUnclosedComment = true;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i += 1;
      while (i < len) {
        if (source[i] === '\\') {
          i += 2;
          continue;
        }
        if (source[i] === quote) {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }
    cleaned += ch;
    i += 1;
  }
  return { cleaned, hasUnclosedComment };
}

console.log('=== Eigo Quest 静的チェック ===');

// ---------------------------------------------------------------------------
// 1. 全 JS ファイルの構文検証 (node --check)
// ---------------------------------------------------------------------------
console.log('\n[1] JavaScript 構文チェック (node --check)');
const jsFiles = [...listJsFiles('data'), ...listJsFiles('js'), 'sw.js'];
for (const rel of jsFiles) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) {
    fail(`構文チェック: ${rel}`, 'ファイルが存在しません');
    continue;
  }
  try {
    execFileSync(process.execPath, ['--check', abs], { stdio: 'pipe' });
    pass(`構文 OK: ${rel}`);
  } catch (err) {
    fail(`構文エラー: ${rel}`, String(err.stderr || err.message).trim());
  }
}

const cliPath = path.join(ROOT, 'scripts/questions-cli.mjs');
if (!fs.existsSync(cliPath)) {
  fail('scripts/questions-cli.mjs が見つかりません');
} else {
  try {
    execFileSync(process.execPath, ['--check', cliPath], { stdio: 'pipe' });
    pass('構文 OK: scripts/questions-cli.mjs');
  } catch (err) {
    fail('構文エラー: scripts/questions-cli.mjs', String(err.stderr || err.message).trim());
  }
  const cliCode = stripJsComments(fs.readFileSync(cliPath, 'utf8'));
  const shellHits = cliCode.match(/\b(?:child_process|execSync|execFileSync|execFile|spawnSync|spawn)\b/g);
  if (!shellHits) {
    pass('scripts/questions-cli.mjs にシェル実行 API の使用なし（IPA 1.2 準拠）');
  } else {
    fail('scripts/questions-cli.mjs に禁止されたシェル実行 API を検出', [...new Set(shellHits)].join(', '));
  }
  try {
    execFileSync(process.execPath, [cliPath, 'validate', '--grade', 'j1'], { stdio: 'pipe' });
    pass('scripts/questions-cli.mjs validate --grade j1 エラー 0 件');
  } catch (err) {
    fail('scripts/questions-cli.mjs validate --grade j1 失敗', String(err.stderr || err.stdout || err.message).trim());
  }
}

// ---------------------------------------------------------------------------
// 2. CSS ファイル（styles.css / css/*.css）の { と } の対応数・バランスチェック
// ---------------------------------------------------------------------------
console.log('\n[2] CSS ブレース整合性チェック');
function listCssFiles(dirRel) {
  const abs = path.join(ROOT, dirRel);
  if (!fs.existsSync(abs)) return [];
  return fs
    .readdirSync(abs)
    .filter((f) => f.endsWith('.css'))
    .sort()
    .map((f) => path.join(dirRel, f));
}

const REQUIRED_CSS_FILES = [
  'styles.css',
  'css/screens.css',
  'css/quiz.css',
  'css/effects.css',
  'css/modals.css',
  'css/battle-record.css',
  'css/theme-dark.css',
];
const REQUIRED_CSS_REL_PATHS = REQUIRED_CSS_FILES.map((rel) => `./${rel}`);
const REFACTORED_CSS_FILES = [
  'styles.css',
  'css/screens.css',
  'css/quiz.css',
  'css/effects.css',
  'css/modals.css',
];

const missingCssFiles = REQUIRED_CSS_FILES.filter((rel) => !fs.existsSync(path.join(ROOT, rel)));
if (missingCssFiles.length === 0) {
  pass('必須 7 CSS ファイルがすべて実在', `${REQUIRED_CSS_FILES.length} 件`);
} else {
  fail('必須 CSS ファイルが不足', missingCssFiles.join(', '));
}

const cssFiles = ['styles.css', ...listCssFiles('css')];
const cssSyntaxIssues = [];
const mediaOrderIssues = [];

for (const rel of cssFiles) {
  const cssPath = path.join(ROOT, rel);
  if (!fs.existsSync(cssPath)) {
    fail(`CSS ファイルが存在しません: ${rel}`);
    continue;
  }
  const cssContent = fs.readFileSync(cssPath, 'utf8');
  const { cleaned: cleanedCss, hasUnclosedComment } = scanCss(cssContent);
  if (hasUnclosedComment) {
    cssSyntaxIssues.push(`${rel}: 未閉鎖コメント /* を検出`);
  }
  if (/\bdivide-y\s*:/i.test(cleanedCss)) {
    cssSyntaxIssues.push(`${rel}: 無効プロパティ divide-y: を検出`);
  }
  let openBraces = 0;
  let closeBraces = 0;
  let balance = 0;
  let minBalance = 0;
  for (const ch of cleanedCss) {
    if (ch === '{') {
      openBraces += 1;
      balance += 1;
    } else if (ch === '}') {
      closeBraces += 1;
      balance -= 1;
      if (balance < minBalance) minBalance = balance;
    }
  }
  if (openBraces === closeBraces && minBalance === 0 && openBraces > 0) {
    pass(`${rel} の { と } の対応数が一致`, `${openBraces} ペア`);
  } else {
    fail(
      `${rel} の { と } の対応数が不一致`,
      `open=${openBraces}, close=${closeBraces}, minBalance=${minBalance}`
    );
  }

  if (REFACTORED_CSS_FILES.includes(rel)) {
    const widths = [...cleanedCss.matchAll(/@media\s*\(\s*max-width\s*:\s*(\d+(?:\.\d+)?)px\s*\)/gi)].map((m) =>
      Number(m[1])
    );
    for (let idx = 1; idx < widths.length; idx += 1) {
      if (widths[idx] >= widths[idx - 1]) {
        mediaOrderIssues.push(`${rel}: [${widths.join(', ')}]`);
        break;
      }
    }
  }
}

if (cssSyntaxIssues.length === 0) {
  pass('全 CSS に未閉鎖コメントおよび無効プロパティ divide-y: なし', `${cssFiles.length} 件`);
} else {
  fail('CSS 基本構文チェック NG', cssSyntaxIssues.join(' / '));
}

if (mediaOrderIssues.length === 0) {
  pass('整理対象 5 CSS の @media (max-width) が重複なし・厳密降順', `${REFACTORED_CSS_FILES.length} 件`);
} else {
  fail('整理対象 5 CSS の @media (max-width) 順序・重複 NG', mediaOrderIssues.join(' / '));
}

// ---------------------------------------------------------------------------
// 3. index.html 必須 DOM ID 存在チェック ＆ ID 重複チェック
// ---------------------------------------------------------------------------
console.log('\n[3] index.html DOM ID・パス統一チェック');
const htmlPath = path.join(ROOT, 'index.html');
const htmlContent = fs.readFileSync(htmlPath, 'utf8');

const idMatches = [...htmlContent.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
const idCounts = new Map();
for (const id of idMatches) {
  idCounts.set(id, (idCounts.get(id) || 0) + 1);
}
const duplicateIds = [...idCounts.entries()].filter(([, cnt]) => cnt > 1).map(([id]) => id);
if (duplicateIds.length === 0) {
  pass('index.html の id 属性に重複なし', `計 ${idCounts.size} 件`);
} else {
  fail('index.html の id 属性に重複あり', duplicateIds.join(', '));
}

const REQUIRED_IDS = [
  // 主要 4 ビュー
  'view-setup',
  'view-quiz',
  'view-result',
  'view-records',
  // 設定・主人公名・クラウド同期・ヘルプ・オートセーブ
  'theme-toggle-btn',
  'cloud-sync-controls',
  'cloud-auth-btn',
  'cloud-sync-settings-btn',
  'cloud-conflict-modal',
  'cloud-sync-settings-modal',
  'cloud-sync-manual-push-btn',
  'cloud-sync-manual-pull-btn',
  'cloud-sync-logout-btn',
  'player-name-rename-modal',
  'player-name-rename-form',
  'player-name-rename-input',
  'help-open-btn',
  'help-modal',
  'help-close-btn',
  'autosave-banner',
  'autosave-resume-btn',
  'autosave-discard-btn',
  'setup-level-card',
  'setup-player-name',
  'player-name-setup-form',
  'player-name-input',
  'player-name-save-btn',
  'mode-normal-btn',
  'mode-weak-btn',
  'input-choice-btn',
  'input-typing-btn',
  'chapter-list',
  'pattern-list',
  'difficulty-filter-list',
  'difficulty-filter-select-all',
  'setup-difficulty-1-btn',
  'setup-difficulty-2-btn',
  'setup-difficulty-3-btn',
  'setup-difficulty-1-count',
  'setup-difficulty-2-count',
  'setup-difficulty-3-count',
  'start-quiz-btn',
  // クイズ画面
  'quiz-dungeon-pill',
  'quiz-records-btn',
  'quiz-counter',
  'quiz-hp-hearts',
  'quiz-low-hp-badge',
  'low-hp-vignette',
  'quiz-flag-group',
  'quiz-enemy-stage',
  'quiz-enemy-name',
  'quiz-enemy-art',
  'quiz-prompt',
  'quiz-choices-area',
  'quiz-typing-form',
  'quiz-typing-input',
  'quiz-feedback-panel',
  'quiz-next-btn',
  'quiz-item-toggle-btn',
  'quiz-item-dropdown',
  // 結果・記録・戦績・ランキング・復活モーダル
  'records-open-btn',
  'records-back-setup-btn',
  'result-percent',
  'result-retry-same-btn',
  'result-back-setup-btn',
  'filter-difficulty',
  'records-list',
  'br-ranking-mode-group',
  'br-ranking-global-bar',
  'br-ranking-refresh-btn',
  'br-ranking-own-card',
  'revive-overlay',
];

const missingIds = REQUIRED_IDS.filter((id) => !idCounts.has(id));
if (missingIds.length === 0) {
  pass('index.html の必須 DOM ID がすべて存在', `${REQUIRED_IDS.length} 件`);
} else {
  fail('index.html に必須 DOM ID が不足', missingIds.join(', '));
}

// ---------------------------------------------------------------------------
// 4. index.html 外部読み込み・アセット相対パス統一チェック
// ---------------------------------------------------------------------------
const ALLOWED_EXTERNAL_SCRIPT_PREFIX = 'https://www.gstatic.com/firebasejs/';
const ALLOWED_EXTERNAL_LINK_PREFIXES = [
  'https://fonts.googleapis.com',
  'https://fonts.gstatic.com',
];

const scriptSrcs = [...htmlContent.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/gi)].map((m) => m[1]);
const badScripts = [];
for (const src of scriptSrcs) {
  if (/^https?:\/\//i.test(src) || src.startsWith('//')) {
    if (!src.startsWith(ALLOWED_EXTERNAL_SCRIPT_PREFIX)) {
      badScripts.push(`未許可の外部スクリプト: ${src}`);
    }
  } else {
    if (!src.startsWith('./')) {
      badScripts.push(`./ 相対パスではない script src: ${src}`);
    } else if (!fs.existsSync(path.join(ROOT, src))) {
      badScripts.push(`存在しない script src: ${src}`);
    }
  }
}
if (badScripts.length === 0) {
  pass('index.html の <script> 読み込み規約準拠（Firebase SDK 例外・ローカル ./ 統一・実在）', `${scriptSrcs.length} 件`);
} else {
  fail('index.html の <script> に規約違反あり', badScripts.join(' / '));
}

const audioScriptIdx = scriptSrcs.indexOf('./js/audio.js');
const appScriptIdx = scriptSrcs.indexOf('./js/app.js');
if (audioScriptIdx !== -1 && appScriptIdx !== -1 && audioScriptIdx < appScriptIdx) {
  pass('index.html 読み込み順 OK: ./js/audio.js が ./js/app.js より前');
} else {
  fail('index.html 読み込み順 NG: ./js/audio.js が ./js/app.js より前になっていません');
}

const cloudSyncScriptIdx = scriptSrcs.indexOf('./js/cloud-sync.js');
const rankingScriptIdx = scriptSrcs.indexOf('./js/ranking.js');
const cloudSyncUiScriptIdx = scriptSrcs.indexOf('./js/cloud-sync-ui.js');
if (
  cloudSyncScriptIdx !== -1 &&
  rankingScriptIdx !== -1 &&
  cloudSyncUiScriptIdx !== -1 &&
  appScriptIdx !== -1 &&
  cloudSyncScriptIdx < cloudSyncUiScriptIdx &&
  rankingScriptIdx < cloudSyncUiScriptIdx &&
  cloudSyncUiScriptIdx < appScriptIdx
) {
  pass('index.html 読み込み順 OK: ./js/cloud-sync.js / ./js/ranking.js -> ./js/cloud-sync-ui.js -> ./js/app.js');
} else {
  fail('index.html 読み込み順 NG: ./js/cloud-sync-ui.js の読み込み順が不正です');
}

const storageSchemaScriptIdx = scriptSrcs.indexOf('./js/storage-schema.js');
const storageScriptIdx = scriptSrcs.indexOf('./js/storage.js');
if (
  storageSchemaScriptIdx !== -1 &&
  storageScriptIdx !== -1 &&
  storageSchemaScriptIdx < storageScriptIdx
) {
  pass('index.html 読み込み順 OK: ./js/storage-schema.js -> ./js/storage.js');
} else {
  fail('index.html 読み込み順 NG: ./js/storage-schema.js が ./js/storage.js より前になっていません');
}
const chaptersScriptIdx = scriptSrcs.indexOf('./data/chapters.js');
const questionsBundleScriptIdx = scriptSrcs.indexOf('./data/questions-bundle.js');
const questionBankScriptIdx = scriptSrcs.indexOf('./js/question-bank.js');
const gradingScriptIdx = scriptSrcs.indexOf('./js/grading.js');
if (chaptersScriptIdx === -1 && !fs.existsSync(path.join(ROOT, 'data/chapters.js'))) {
  pass('旧仮データ data/chapters.js は削除済みかつ index.html から参照除去済み');
} else {
  fail('旧仮データ data/chapters.js のファイルまたは index.html 参照が残っています');
}
if (
  questionsBundleScriptIdx !== -1 &&
  questionBankScriptIdx !== -1 &&
  gradingScriptIdx !== -1 &&
  questionsBundleScriptIdx < questionBankScriptIdx &&
  questionBankScriptIdx < gradingScriptIdx
) {
  pass('index.html 読み込み順 OK: ./data/questions-bundle.js -> ./js/question-bank.js -> ./js/grading.js');
} else {
  fail('index.html 読み込み順 NG: questions-bundle.js / question-bank.js の読み込み順が不正です');
}
const dungeonsScriptIdx = scriptSrcs.indexOf('./data/dungeons.js');
const monstersScriptIdx = scriptSrcs.indexOf('./data/monsters.js');
const quizSessionScriptIdx = scriptSrcs.indexOf('./js/quiz-session.js');
const effectsUiScriptIdx = scriptSrcs.indexOf('./js/effects-ui.js');
const screensUiScriptIdx = scriptSrcs.indexOf('./js/screens-ui.js');
const quizUiScriptIdx = scriptSrcs.indexOf('./js/quiz-ui.js');

if (
  cloudSyncUiScriptIdx !== -1 &&
  quizSessionScriptIdx !== -1 &&
  effectsUiScriptIdx !== -1 &&
  screensUiScriptIdx !== -1 &&
  quizUiScriptIdx !== -1 &&
  appScriptIdx !== -1 &&
  cloudSyncUiScriptIdx < quizSessionScriptIdx &&
  quizSessionScriptIdx < effectsUiScriptIdx &&
  effectsUiScriptIdx < screensUiScriptIdx &&
  screensUiScriptIdx < quizUiScriptIdx &&
  quizUiScriptIdx < appScriptIdx
) {
  pass(
    'index.html 読み込み順 OK: ./js/cloud-sync-ui.js -> ./js/quiz-session.js -> ./js/effects-ui.js -> ./js/screens-ui.js -> ./js/quiz-ui.js -> ./js/app.js'
  );
} else {
  fail('index.html 読み込み順 NG: Task #43 分割 4 モジュールの読み込み順が不正です');
}

if (
  storageScriptIdx !== -1 &&
  gradingScriptIdx !== -1 &&
  dungeonsScriptIdx !== -1 &&
  monstersScriptIdx !== -1 &&
  quizSessionScriptIdx !== -1 &&
  effectsUiScriptIdx !== -1 &&
  storageScriptIdx < quizSessionScriptIdx &&
  gradingScriptIdx < quizSessionScriptIdx &&
  dungeonsScriptIdx < quizSessionScriptIdx &&
  monstersScriptIdx < effectsUiScriptIdx
) {
  pass('index.html 読み込み順 OK: storage/grading/dungeons -> quiz-session.js, monsters -> effects-ui.js');
} else {
  fail('index.html 読み込み順 NG: 依存元データ／コアJSの読み込み順が不正です');
}

const linkHrefs = [...htmlContent.matchAll(/<link\b[^>]*\bhref="([^"]+)"/gi)].map((m) => m[1]);
const badLinks = [];
const warnLinks = [];
for (const href of linkHrefs) {
  if (/^https?:\/\//i.test(href) || href.startsWith('//')) {
    const allowed = ALLOWED_EXTERNAL_LINK_PREFIXES.some((p) => href.startsWith(p));
    if (!allowed) {
      badLinks.push(`未許可の外部 link: ${href}`);
    }
  } else if (href.startsWith('/')) {
    badLinks.push(`ルート絶対パス禁止: ${href}`);
  } else {
    const cleanHref = href.split('?')[0].split('#')[0];
    if (!fs.existsSync(path.join(ROOT, cleanHref))) {
      badLinks.push(`存在しないローカル link: ${href}`);
    } else if (!href.startsWith('./')) {
      warnLinks.push(href);
    }
  }
}
if (badLinks.length === 0) {
  pass('index.html の <link> 参照が相対パス統一・実在・許可ドメインのみ', `${linkHrefs.length} 件`);
  if (warnLinks.length > 0) {
    console.warn(`  [WARN] ./ 始まりでないローカル <link href> を検出（将来的に ./ 統一推奨）: ${warnLinks.join(', ')}`);
  }
} else {
  fail('index.html の <link> に規約違反あり', badLinks.join(' / '));
}

// ---------------------------------------------------------------------------
// 5. 禁止パターン検知（JS & HTML）
// ---------------------------------------------------------------------------
console.log('\n[4] 禁止パターン検知');
const FORBIDDEN_JS_PATTERNS = [
  { name: 'eval(', regex: /\beval\s*\(/g },
  { name: 'new Function', regex: /\bnew\s+Function\s*\(/g },
  { name: '文字列 setTimeout/setInterval', regex: /\bset(?:Timeout|Interval)\s*\(\s*['"`]/g },
  { name: 'console.log(', regex: /\bconsole\.log\s*\(/g },
];

const forbiddenHits = [];
for (const rel of jsFiles) {
  const raw = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const code = stripJsComments(raw);
  const lines = code.split('\n');
  for (const pat of FORBIDDEN_JS_PATTERNS) {
    lines.forEach((line, idx) => {
      pat.regex.lastIndex = 0;
      if (pat.regex.test(line)) {
        forbiddenHits.push(`${rel}:${idx + 1} [${pat.name}]`);
      }
    });
  }
}
if (forbiddenHits.length === 0) {
  pass('全 JS ファイルに禁止パターン（eval / new Function / 文字列タイマー / console.log）なし');
} else {
  fail('禁止パターンを検出', forbiddenHits.join(', '));
}

const cloudSyncUiPath = path.join(ROOT, 'js/cloud-sync-ui.js');
if (!fs.existsSync(cloudSyncUiPath)) {
  fail('js/cloud-sync-ui.js が見つかりません');
} else {
  const cloudSyncUiCode = stripJsComments(fs.readFileSync(cloudSyncUiPath, 'utf8'));
  const htmlSinkMatches = cloudSyncUiCode.match(/\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/g);
  if (!htmlSinkMatches) {
    pass('js/cloud-sync-ui.js に innerHTML / outerHTML / insertAdjacentHTML の使用なし（textContent 徹底）');
  } else {
    fail('js/cloud-sync-ui.js に HTML 直接挿入を検出', htmlSinkMatches.join(', '));
  }
}

const quizSessionPath = path.join(ROOT, 'js/quiz-session.js');
if (!fs.existsSync(quizSessionPath)) {
  fail('js/quiz-session.js が見つかりません');
} else {
  const quizSessionCode = stripJsComments(fs.readFileSync(quizSessionPath, 'utf8'));
  const htmlSinkMatches = quizSessionCode.match(/\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/g);
  if (!htmlSinkMatches) {
    pass('js/quiz-session.js に innerHTML / outerHTML / insertAdjacentHTML の使用なし（textContent 徹底）');
  } else {
    fail('js/quiz-session.js に HTML 直接挿入を検出', htmlSinkMatches.join(', '));
  }
}

const storageSchemaPath = path.join(ROOT, 'js/storage-schema.js');
if (!fs.existsSync(storageSchemaPath)) {
  fail('js/storage-schema.js が見つかりません');
} else {
  const storageSchemaCode = stripJsComments(fs.readFileSync(storageSchemaPath, 'utf8'));
  const impureMatches = storageSchemaCode.match(
    /\b(?:localStorage|document|innerHTML|outerHTML|insertAdjacentHTML|EigoStorage)\b/g
  );
  if (!impureMatches) {
    pass(
      'js/storage-schema.js は純粋層（localStorage / document / HTML シンク / EigoStorage 非参照）'
    );
  } else {
    fail('js/storage-schema.js に純粋層違反の参照を検出', [...new Set(impureMatches)].join(', '));
  }
}

const questionBankPath = path.join(ROOT, 'js/question-bank.js');
if (!fs.existsSync(questionBankPath)) {
  fail('js/question-bank.js が見つかりません');
} else {
  const questionBankCode = stripJsComments(fs.readFileSync(questionBankPath, 'utf8'));
  const impureBankMatches = questionBankCode.match(
    /\b(?:localStorage|document|innerHTML|outerHTML|insertAdjacentHTML)\b/g
  );
  if (!impureBankMatches) {
    pass('js/question-bank.js は純粋データ層（localStorage / document / HTML シンク非参照）');
  } else {
    fail('js/question-bank.js に純粋層違反の参照を検出', [...new Set(impureBankMatches)].join(', '));
  }
}

const htmlWithoutComments = htmlContent.replace(/<!--[\s\S]*?-->/g, '');
const inlineHandlers = [...htmlWithoutComments.matchAll(/\son[a-z]+\s*=\s*["']/gi)].map((m) => m[0].trim());
if (inlineHandlers.length === 0) {
  pass('index.html にインラインイベントハンドラ（onclick 等）なし');
} else {
  fail('index.html にインラインイベントハンドラを検出', inlineHandlers.join(', '));
}

// Task #35: <head> 内のインライン <script> 禁止・読み込み順・配置制約
const headMatch = htmlWithoutComments.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
if (!headMatch) {
  fail('index.html から <head> を抽出できませんでした');
} else {
  const headHtml = headMatch[1];
  const inlineHeadScripts = [...headHtml.matchAll(/<script\b([^>]*)>/gi)].filter(
    (m) => !/\bsrc\s*=/i.test(m[1])
  );
  if (inlineHeadScripts.length === 0) {
    pass('index.html の <head> にインライン <script> なし');
  } else {
    fail('index.html の <head> にインライン <script> を検出', `${inlineHeadScripts.length} 件`);
  }

  if (/<meta\b[^>]*name=["']color-scheme["'][^>]*content=["']light dark["']/i.test(headHtml)) {
    pass('<head> に meta[name="color-scheme" content="light dark"] あり');
  } else {
    fail('<head> に meta[name="color-scheme" content="light dark"] がありません');
  }

  const themeInitIdx = headHtml.indexOf('./js/theme-init.js');
  const stylesIdx = headHtml.search(/href=["'](?:\.\/)?styles\.css["']/);
  if (themeInitIdx !== -1 && stylesIdx !== -1 && themeInitIdx < stylesIdx) {
    pass('<head> 読み込み順 OK: theme-init.js が styles.css より前');
  } else {
    fail('<head> 読み込み順 NG: theme-init.js が styles.css より前になっていません');
  }

  const brCssIdx = headHtml.indexOf('./css/battle-record.css');
  const darkCssIdx = headHtml.indexOf('./css/theme-dark.css');
  if (brCssIdx !== -1 && darkCssIdx !== -1 && darkCssIdx > brCssIdx) {
    pass('<head> 読み込み順 OK: theme-dark.css が battle-record.css の後');
  } else {
    fail('<head> 読み込み順 NG: theme-dark.css が battle-record.css の後になっていません');
  }

  // Task #44: <head> 内のローカル stylesheet ./ 統一 ＆ 全 7 CSS 読み込み順（theme-dark.css 最後尾）
  const localHeadStylesheets = [...headHtml.matchAll(/<link\b([^>]*)>/gi)]
    .filter((m) => /\brel\s*=\s*["']stylesheet["']/i.test(m[1]))
    .map((m) => {
      const hrefMatch = m[1].match(/\bhref\s*=\s*["']([^"']+)["']/i);
      return hrefMatch ? hrefMatch[1] : null;
    })
    .filter((href) => href && !/^https?:\/\//i.test(href) && !href.startsWith('//'));

  const nonDotSlashStylesheets = localHeadStylesheets.filter((h) => !h.startsWith('./'));
  if (localHeadStylesheets.length > 0 && nonDotSlashStylesheets.length === 0) {
    pass('<head> のローカル stylesheet がすべて ./ 相対パス統一', `${localHeadStylesheets.length} 件`);
  } else {
    fail(
      '<head> のローカル stylesheet に ./ 始まりでない参照あり',
      nonDotSlashStylesheets.join(', ') || 'stylesheet なし'
    );
  }

  const cssIndices = REQUIRED_CSS_REL_PATHS.map((href) => localHeadStylesheets.indexOf(href));
  const isStrictOrder =
    cssIndices.every((idx) => idx !== -1) &&
    cssIndices.every((idx, i) => i === 0 || idx > cssIndices[i - 1]);
  const isDarkCssLast =
    localHeadStylesheets.length > 0 &&
    localHeadStylesheets[localHeadStylesheets.length - 1] === './css/theme-dark.css';
  const firstCssPosInHead = headHtml.search(/<link\b[^>]*\bhref\s*=\s*["']\.\/styles\.css["']/i);
  if (themeInitIdx !== -1 && firstCssPosInHead > themeInitIdx && isStrictOrder && isDarkCssLast) {
    pass(
      '<head> 読み込み順 OK: theme-init.js -> 全 7 CSS（styles -> screens -> quiz -> effects -> modals -> battle-record -> theme-dark 最後尾）'
    );
  } else {
    fail(
      '<head> 全 7 CSS 読み込み順 NG',
      `検出順: [${localHeadStylesheets.join(', ')}]`
    );
  }
}

const setupStartIdx = htmlWithoutComments.indexOf('id="view-setup"');
const quizStartIdx = htmlWithoutComments.indexOf('id="view-quiz"');
const resultStartIdx = htmlWithoutComments.indexOf('id="view-result"');
if (setupStartIdx !== -1 && quizStartIdx !== -1 && resultStartIdx !== -1) {
  const setupHtml = htmlWithoutComments.slice(setupStartIdx, quizStartIdx);
  const quizHtml = htmlWithoutComments.slice(quizStartIdx, resultStartIdx);
  if (setupHtml.includes('id="theme-toggle-btn"') && !quizHtml.includes('id="theme-toggle-btn"')) {
    pass('theme-toggle-btn は #view-setup に配置され #view-quiz には非設置');
  } else {
    fail('theme-toggle-btn の配置が仕様外（#view-setup のみ設置すること）');
  }
  const quizDifficultyHits = quizHtml.match(/difficulty-filter|tag-difficulty|quiz-difficulty|data-difficulty/i);
  if (!quizDifficultyHits) {
    pass('#view-quiz に難易度UI・バッジの混入なし（Task #1 シンプル化方針維持）');
  } else {
    fail('#view-quiz に難易度UI・バッジが混入しています', quizDifficultyHits[0]);
  }
} else {
  fail('index.html から #view-setup / #view-quiz / #view-result 領域を抽出できませんでした');
}

// ---------------------------------------------------------------------------
// 6. sw.js の PRECACHE_ASSETS 実在・相対パス・同一オリジン制限チェック
// ---------------------------------------------------------------------------
console.log('\n[5] sw.js プリキャッシュ整合性チェック');
const swContent = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const precacheMatch = swContent.match(/const\s+PRECACHE_ASSETS\s*=\s*\[([\s\S]*?)\];/);
if (!precacheMatch) {
  fail('sw.js から PRECACHE_ASSETS を抽出できませんでした');
} else {
  const assets = [...precacheMatch[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]);
  const badAssets = [];
  for (const asset of assets) {
    if (!asset.startsWith('./')) {
      badAssets.push(`./ 始まりでない: ${asset}`);
      continue;
    }
    if (asset === './') continue;
    if (!fs.existsSync(path.join(ROOT, asset))) {
      badAssets.push(`未存在: ${asset}`);
    }
  }
  if (assets.length > 0 && badAssets.length === 0) {
    pass('sw.js の PRECACHE_ASSETS 全件が ./ 相対パスかつ実在', `${assets.length} 件`);
  } else {
    fail('sw.js の PRECACHE_ASSETS に問題あり', badAssets.join(', ') || '配列が空');
  }
  const requiredThemeAssets = ['./css/theme-dark.css', './js/theme-init.js', './js/ranking.js'];
  const missingThemeAssets = requiredThemeAssets.filter((a) => !assets.includes(a));
  if (missingThemeAssets.length === 0) {
    pass('sw.js の PRECACHE_ASSETS にダークモード・ランキング資産が登録済み');
  } else {
    fail('sw.js の PRECACHE_ASSETS に必須資産が未登録', missingThemeAssets.join(', '));
  }
  if (assets.includes('./js/audio.js')) {
    pass('sw.js の PRECACHE_ASSETS に ./js/audio.js が登録済み');
  } else {
    fail('sw.js の PRECACHE_ASSETS に ./js/audio.js が未登録');
  }
  if (assets.includes('./js/cloud-sync-ui.js')) {
    pass('sw.js の PRECACHE_ASSETS に ./js/cloud-sync-ui.js が登録済み');
  } else {
    fail('sw.js の PRECACHE_ASSETS に ./js/cloud-sync-ui.js が未登録');
  }
  const requiredSplitModules = [
    './js/quiz-session.js',
    './js/effects-ui.js',
    './js/screens-ui.js',
    './js/quiz-ui.js',
  ];
  const missingSplitModules = requiredSplitModules.filter((a) => !assets.includes(a));
  if (missingSplitModules.length === 0) {
    pass('sw.js の PRECACHE_ASSETS に Task #43 分割 4 モジュールがすべて登録済み');
  } else {
    fail('sw.js の PRECACHE_ASSETS に分割モジュールが未登録', missingSplitModules.join(', '));
  }
  if (assets.includes('./js/storage-schema.js')) {
    pass('sw.js の PRECACHE_ASSETS に ./js/storage-schema.js が登録済み');
  } else {
    fail('sw.js の PRECACHE_ASSETS に ./js/storage-schema.js が未登録');
  }
  const requiredTask14Assets = ['./data/questions-bundle.js', './js/question-bank.js'];
  const missingTask14Assets = requiredTask14Assets.filter((a) => !assets.includes(a));
  if (missingTask14Assets.length === 0) {
    pass('sw.js の PRECACHE_ASSETS に Task #14 資産（questions-bundle.js / question-bank.js）が登録済み');
  } else {
    fail('sw.js の PRECACHE_ASSETS に Task #14 資産が未登録', missingTask14Assets.join(', '));
  }
  const missingCssPrecache = REQUIRED_CSS_REL_PATHS.filter((a) => !assets.includes(a));
  if (missingCssPrecache.length === 0) {
    pass(
      'sw.js の PRECACHE_ASSETS に全 7 CSS（新設 4 CSS 含む）がすべて登録済み',
      `${REQUIRED_CSS_REL_PATHS.length} 件`
    );
  } else {
    fail('sw.js の PRECACHE_ASSETS に CSS が未登録', missingCssPrecache.join(', '));
  }
  const seenAssets = new Set();
  const duplicateAssets = [];
  for (const asset of assets) {
    if (seenAssets.has(asset)) duplicateAssets.push(asset);
    else seenAssets.add(asset);
  }
  if (duplicateAssets.length === 0) {
    pass('sw.js の PRECACHE_ASSETS に重複エントリなし', `${assets.length} 件`);
  } else {
    fail('sw.js の PRECACHE_ASSETS に重複エントリあり', duplicateAssets.join(', '));
  }
}

if (swContent.includes('self.location.origin') && /const\s+CACHE_NAME\s*=\s*['"][^'"]+['"]/.test(swContent)) {
  pass('sw.js の同一オリジン制限および CACHE_NAME 定義を確認');
} else {
  fail('sw.js に同一オリジン制限または CACHE_NAME 定義がありません');
}

// ---------------------------------------------------------------------------
// 7. ヘルプモーダル内のアイテムレア度表記チェック
// ---------------------------------------------------------------------------
console.log('\n[6] ヘルプモーダル仕様制約チェック');
const helpStartIdx = htmlContent.indexOf('id="help-modal"');
const nextModalIdx = htmlContent.indexOf('id="cloud-conflict-modal"', helpStartIdx);
if (helpStartIdx === -1 || nextModalIdx === -1) {
  fail('index.html からヘルプモーダル領域を抽出できませんでした');
} else {
  const helpHtml = htmlContent
    .slice(helpStartIdx, nextModalIdx)
    .replace(/<!--[\s\S]*?-->/g, '');
  const rarityRegex = /レア度|レアリティ|希少度|\bSSR\b|\bSR\b|\bUR\b|コモン|アンコモン/i;
  const match = helpHtml.match(rarityRegex);
  if (!match) {
    pass('ヘルプモーダルにアイテムのレア度表記なし');
  } else {
    fail('ヘルプモーダルにレア度表記が混入', `検出語: "${match[0]}"`);
  }
}

// ---------------------------------------------------------------------------
// 8. Task #33 / #34 モーダル配置 ＆ firestore.rules セキュリティ制約チェック
// ---------------------------------------------------------------------------
console.log('\n[7] firestore.rules ＆ モーダル配置チェック（Task #33 / #34）');
const settingsModalIdx = htmlContent.indexOf('id="cloud-sync-settings-modal"');
const renameModalIdx = htmlContent.indexOf('id="player-name-rename-modal"');
if (nextModalIdx !== -1 && settingsModalIdx > nextModalIdx && renameModalIdx > nextModalIdx) {
  pass('#cloud-sync-settings-modal / #player-name-rename-modal は #cloud-conflict-modal の後ろに配置');
} else {
  fail('新規モーダルが #cloud-conflict-modal の後ろに配置されていません');
}

const rulesPath = path.join(ROOT, 'firestore.rules');
if (!fs.existsSync(rulesPath)) {
  fail('firestore.rules が見つかりません');
} else {
  const rulesText = fs.readFileSync(rulesPath, 'utf8');
  const requiredRuleSnippets = [
    'match /users/{userId}/save/{docId}',
    'request.resource.data.rankingKey == resource.data.rankingKey',
    'match /ranking_owners/{rankingKey}',
    'ranking_owners/$(key)',
    "rankingKey.matches('^[a-zA-Z0-9_-]{16,64}$')",
    'match /rankings/{rankingKey}',
    'ownsRankingKey(',
    'keys().hasOnly(',
    'perfectClears <= data.clearedFloors',
    'match /player_names/{nameHash}',
    'allow list: if false;',
    '^[0-9a-f]{64}$',
    'allow update, delete: if false;',
  ];
  const missingSnippets = requiredRuleSnippets.filter((s) => !rulesText.includes(s));
  if (missingSnippets.length === 0) {
    pass('firestore.rules に #33 / #34 の必須セキュリティ制約がすべて含まれている', `${requiredRuleSnippets.length} 項目`);
  } else {
    fail('firestore.rules に必須セキュリティ制約が不足', missingSnippets.join(', '));
  }

  if (
    !/allow\s+read,\s*create,\s*delete\s*:/.test(rulesText) &&
    /allow\s+delete\s*:[\s\S]*?docId\s*!=\s*'profile'/.test(rulesText)
  ) {
    pass("firestore.rules が users/{userId}/save/profile の削除を禁止している");
  } else {
    fail("firestore.rules で users/{userId}/save/profile の削除禁止ルールが不足しています");
  }

  if (/function\s+ownsRankingKey\([\s\S]*?ranking_owners\/\$\(key\)[\s\S]*?save\/profile/.test(rulesText)) {
    pass('firestore.rules の ownsRankingKey が ranking_owners と save/profile を二重検証している');
  } else {
    fail('firestore.rules の ownsRankingKey が ranking_owners と save/profile の二重検証になっていません');
  }
}

// ---------------------------------------------------------------------------
// サマリー
// ---------------------------------------------------------------------------
console.log(`\n結果: ${passCount} PASS / ${failCount} FAIL`);
if (failCount > 0) {
  process.exit(1);
}
