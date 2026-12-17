#!/usr/bin/env node
/**
 * Eigo Quest — リリース前（PR 作成前）安全性・整合性チェッカー
 * （読み取り専用・ゼロ依存 / Node.js 標準ライブラリのみ）
 *
 * 実行方法: node scripts/check-release.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

let passCount = 0;
let warnCount = 0;
let failCount = 0;

function pass(label, detail = '') {
  passCount += 1;
  console.log(`  [PASS] ${label}${detail ? ` (${detail})` : ''}`);
}

function warn(label, detail = '') {
  warnCount += 1;
  console.warn(`  [WARN] ${label}${detail ? `: ${detail}` : ''}`);
}

function fail(label, detail = '') {
  failCount += 1;
  console.error(`  [FAIL] ${label}${detail ? `: ${detail}` : ''}`);
}

function runGit(gitArgs, { allowFailure = false } = {}) {
  try {
    return execFileSync('git', gitArgs, {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (err) {
    if (allowFailure) return null;
    throw err;
  }
}

function normalizeRelPath(p) {
  return p.replace(/\\/g, '/').replace(/^\.\//, '');
}

/**
 * `git status --porcelain -uall -z` の出力をパースする
 */
function parseGitStatusZ(raw) {
  const entries = [];
  if (!raw) return entries;
  const parts = raw.split('\0');
  let i = 0;
  while (i < parts.length) {
    const token = parts[i];
    i += 1;
    if (!token) continue;
    const xy = token.slice(0, 2);
    const filePath = normalizeRelPath(token.slice(3));
    if (xy.includes('R') || xy.includes('C')) {
      // Rename/Copy の場合は次のトークンが元パス
      const oldPath = i < parts.length ? normalizeRelPath(parts[i]) : '';
      i += 1;
      entries.push({ xy, path: filePath, oldPath });
    } else {
      entries.push({ xy, path: filePath, oldPath: null });
    }
  }
  return entries;
}

/**
 * `git diff --name-status -z <range>` の出力をパースする
 */
function parseNameStatusZ(raw) {
  const entries = [];
  if (!raw) return entries;
  const parts = raw.split('\0');
  let i = 0;
  while (i < parts.length) {
    const status = parts[i];
    i += 1;
    if (!status) continue;
    const code = status[0];
    if (code === 'R' || code === 'C') {
      const oldPath = normalizeRelPath(parts[i] || '');
      const newPath = normalizeRelPath(parts[i + 1] || '');
      i += 2;
      entries.push({ status: code, path: newPath, oldPath });
    } else {
      const filePath = normalizeRelPath(parts[i] || '');
      i += 1;
      entries.push({ status: code, path: filePath, oldPath: null });
    }
  }
  return entries;
}

const BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.pdf',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.mp3',
  '.wav',
  '.ogg',
  '.zip',
  '.gz',
]);

function isTextFile(relPath) {
  const ext = path.extname(relPath).toLowerCase();
  if (BINARY_EXTENSIONS.has(ext)) return false;
  const abs = path.join(ROOT, relPath);
  if (!fs.existsSync(abs)) return false;
  const stat = fs.statSync(abs);
  if (!stat.isFile()) return false;
  // NUL バイトを含むファイルはバイナリとみなす
  const buf = fs.readFileSync(abs);
  const sampleLen = Math.min(buf.length, 4096);
  for (let i = 0; i < sampleLen; i += 1) {
    if (buf[i] === 0) return false;
  }
  return true;
}

function isAppBodyFile(relPath) {
  if (
    relPath === 'index.html' ||
    relPath === 'styles.css' ||
    relPath === 'manifest.webmanifest'
  ) {
    return true;
  }
  if (/^css\/[^/]+\.css$/.test(relPath)) return true;
  if (/^data\/[^/]+\.js$/.test(relPath)) return true;
  if (/^js\/[^/]+\.js$/.test(relPath)) return true;
  if (relPath.startsWith('icons/') || relPath.startsWith('images/')) return true;
  return false;
}

function extractCacheName(swSource) {
  if (!swSource) return null;
  const m = swSource.match(/const\s+CACHE_NAME\s*=\s*['"]([^'"]+)['"]/);
  return m ? m[1] : null;
}

console.log('=== Eigo Quest リリース前チェック (check-release) ===');

// 基準ブランチ（origin/main）の存在確認
const hasOriginMain = runGit(['rev-parse', '--verify', 'origin/main'], { allowFailure: true }) !== null;
const baseRef = hasOriginMain ? 'origin/main' : 'HEAD';

// 変更ファイル一覧の収集
const statusRaw = runGit(['status', '--porcelain', '-uall', '-z']) || '';
const statusEntries = parseGitStatusZ(statusRaw);

const diffRaw = hasOriginMain
  ? runGit(['diff', '--name-status', '-z', 'origin/main...HEAD'], { allowFailure: true }) || ''
  : '';
const committedEntries = parseNameStatusZ(diffRaw);

const changedFiles = new Set();
const deletedFiles = new Set();
const allTouchedFiles = new Set();

for (const e of committedEntries) {
  if (!e.path) continue;
  allTouchedFiles.add(e.path);
  if (e.status === 'D') {
    deletedFiles.add(e.path);
  } else {
    changedFiles.add(e.path);
  }
}

for (const e of statusEntries) {
  if (!e.path) continue;
  allTouchedFiles.add(e.path);
  const isDeleted = e.xy[0] === 'D' || e.xy[1] === 'D';
  if (isDeleted) {
    deletedFiles.add(e.path);
    changedFiles.delete(e.path);
  } else {
    changedFiles.add(e.path);
    deletedFiles.delete(e.path);
  }
}

console.log(
  `対象ファイル: 変更・新規 ${changedFiles.size} 件 / 削除 ${deletedFiles.size} 件 (基準: ${baseRef})`
);

// ---------------------------------------------------------------------------
// 1. 秘密情報・個人パス混入チェック
// ---------------------------------------------------------------------------
console.log('\n[1] 秘密情報・個人パス混入チェック');

const SECRET_RULES = [
  { name: '秘密鍵ヘッダ (PRIVATE KEY)', regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/ },
  { name: 'AWS アクセスキー ID', regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: 'GitHub トークン', regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b/ },
  { name: 'GitHub Fine-grained PAT', regex: /\bgithub_pat_[A-Za-z0-9_]{22,}\b/ },
  { name: 'Slack トークン', regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/ },
  { name: 'Google サービスアカウント秘密鍵', regex: /"private_key"\s*:\s*"-----BEGIN/ },
  { name: 'Google サービスアカウント JSON', regex: /"type"\s*:\s*"service_account"/ },
  { name: 'firebase-adminsdk 参照', regex: /firebase-adminsdk/i },
  { name: 'macOS ローカル個人パス', regex: /\/Users\/[A-Za-z0-9._-]+\// },
  { name: 'Windows ローカル個人パス', regex: /[A-Za-z]:[\\/]Users[\\/][A-Za-z0-9._-]+[\\/]/ },
];

const SELF_SCRIPT = 'scripts/check-release.mjs';
const PUBLIC_FIREBASE_CONFIG = 'js/firebase-config.js';

const secretFindings = [];
let scannedFileCount = 0;

for (const relPath of [...changedFiles].sort()) {
  if (relPath === SELF_SCRIPT) continue;
  if (!isTextFile(relPath)) continue;
  scannedFileCount += 1;

  const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  const lines = content.split(/\r?\n/);

  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx];
    for (const rule of SECRET_RULES) {
      if (rule.regex.test(line)) {
        secretFindings.push(`${relPath}:${idx + 1} [${rule.name}]`);
      }
    }
  }
}

if (secretFindings.length === 0) {
  pass(
    '秘密情報・個人パスの混入なし',
    `${scannedFileCount} ファイルを検査 / ${PUBLIC_FIREBASE_CONFIG} の公開設定は許可`
  );
} else {
  fail('秘密情報または個人パスの混入を検出', secretFindings.join(' / '));
}

// ---------------------------------------------------------------------------
// 2. 不要・一時ファイルチェック
// ---------------------------------------------------------------------------
console.log('\n[2] 不要・一時ファイルチェック');

const UNWANTED_FILE_RULES = [
  { name: '.env ファイル', test: (base) => base === '.env' || base.startsWith('.env.') },
  { name: 'ログファイル (*.log)', test: (base) => /\.log$/i.test(base) },
  { name: 'バックアップファイル (*.bak)', test: (base) => /\.bak$/i.test(base) },
  { name: '一時ファイル (*.tmp / *.swp / *~)', test: (base) => /\.(?:tmp|swp|swo)$/i.test(base) || base.endsWith('~') },
  { name: 'OS メタデータ (.DS_Store / Thumbs.db)', test: (base) => base === '.DS_Store' || base === 'Thumbs.db' || base === 'desktop.ini' },
  { name: 'Firebase Admin 鍵 JSON', test: (base) => /firebase-adminsdk.*\.json$/i.test(base) || /serviceAccountKey.*\.json$/i.test(base) },
];

const unwantedHits = [];
for (const relPath of [...allTouchedFiles].sort()) {
  if (deletedFiles.has(relPath)) continue;
  const base = path.basename(relPath);
  for (const rule of UNWANTED_FILE_RULES) {
    if (rule.test(base)) {
      unwantedHits.push(`${relPath} [${rule.name}]`);
      break;
    }
  }
}

if (unwantedHits.length === 0) {
  pass('不要ファイル・一時ファイルなし');
} else {
  fail('不要ファイル・一時ファイルを検出', unwantedHits.join(' / '));
}

// ---------------------------------------------------------------------------
// 3. ファイル削除の検知（事前承認確認用）
// ---------------------------------------------------------------------------
console.log('\n[3] ファイル削除の検知');
if (deletedFiles.size === 0) {
  pass('削除されたファイルなし');
} else {
  warn(
    `削除されたファイルが ${deletedFiles.size} 件あります（必ずユーザー事前承認を確認してください）`,
    [...deletedFiles].sort().join(', ')
  );
}

// ---------------------------------------------------------------------------
// 4. sw.js バンプ忘れチェック
// ---------------------------------------------------------------------------
console.log('\n[4] sw.js CACHE_NAME バンプチェック');
const touchedAppFiles = [...allTouchedFiles].filter((f) => isAppBodyFile(f)).sort();

if (touchedAppFiles.length === 0) {
  pass('アプリ本体ファイルに変更なし（sw.js バンプ不要）');
} else if (!hasOriginMain) {
  warn(
    'origin/main が取得できないため sw.js バンプ比較をスキップ',
    `変更アプリファイル: ${touchedAppFiles.join(', ')}`
  );
} else {
  const baseSwContent = runGit(['show', 'origin/main:sw.js'], { allowFailure: true });
  const currentSwPath = path.join(ROOT, 'sw.js');
  const currentSwContent = fs.existsSync(currentSwPath)
    ? fs.readFileSync(currentSwPath, 'utf8')
    : null;

  const baseCache = extractCacheName(baseSwContent);
  const currentCache = extractCacheName(currentSwContent);

  if (!currentCache) {
    fail('現在の sw.js から CACHE_NAME を取得できませんでした');
  } else if (baseCache && baseCache === currentCache) {
    fail(
      `アプリ本体に変更がありますが sw.js の CACHE_NAME (${currentCache}) が origin/main から更新されていません`,
      `変更ファイル: ${touchedAppFiles.join(', ')} — \`node scripts/bump-sw.mjs\` を実行してください`
    );
  } else {
    pass(
      'アプリ本体変更に伴う sw.js CACHE_NAME の更新を確認',
      `${baseCache || '(none)'} -> ${currentCache}`
    );
  }
}

// ---------------------------------------------------------------------------
// サマリー
// ---------------------------------------------------------------------------
console.log(`\n結果: ${passCount} PASS / ${warnCount} WARN / ${failCount} FAIL`);
if (failCount > 0) {
  process.exit(1);
}
