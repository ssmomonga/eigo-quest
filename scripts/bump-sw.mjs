#!/usr/bin/env node
/**
 * Eigo Quest — sw.js キャッシュバージョン自動バンプ ＆ PRECACHE_ASSETS 検証
 * （ゼロ依存 / Node.js 標準ライブラリのみ）
 *
 * 実行方法:
 *   node scripts/bump-sw.mjs            # sw.js の CACHE_NAME を +1 して上書き
 *   node scripts/bump-sw.mjs --dry-run  # 書き換えず変更予定とプリキャッシュ検査のみ表示
 *   node scripts/bump-sw.mjs --check    # --dry-run のエイリアス
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const SW_PATH = path.join(ROOT, 'sw.js');

const args = new Set(process.argv.slice(2));
if (args.has('--help') || args.has('-h')) {
  console.log(`使い方: node scripts/bump-sw.mjs [オプション]

オプション:
  --dry-run, --check   sw.js を書き換えず、バージョン変更予定と PRECACHE_ASSETS の検査のみ実行
  -h, --help           このヘルプを表示
`);
  process.exit(0);
}

const dryRun = args.has('--dry-run') || args.has('--check');

function listRelFiles(dirRel, ext) {
  const abs = path.join(ROOT, dirRel);
  if (!fs.existsSync(abs)) return [];
  return fs
    .readdirSync(abs)
    .filter((name) => name.endsWith(ext))
    .sort()
    .map((name) => `./${dirRel}/${name}`);
}

console.log(`=== Eigo Quest sw.js キャッシュチェック${dryRun ? '（dry-run）' : ''} ===`);

if (!fs.existsSync(SW_PATH)) {
  console.error('[FAIL] sw.js が見つかりません');
  process.exit(1);
}

const swContent = fs.readFileSync(SW_PATH, 'utf8');
let hasFailure = false;

// ---------------------------------------------------------------------------
// 1. CACHE_NAME の検出 ＆ +1 バンプ
// ---------------------------------------------------------------------------
console.log('\n[1] CACHE_NAME バージョン検出');
const cacheRegex = /^(const\s+CACHE_NAME\s*=\s*['"])([^'"]*?v)(\d+)(['"];?)/m;
const cacheMatch = swContent.match(cacheRegex);

if (!cacheMatch) {
  console.error("  [FAIL] sw.js から `const CACHE_NAME = '...-vN';` を検出できませんでした");
  hasFailure = true;
} else {
  const [, prefixCode, namePrefix, versionStr, suffixCode] = cacheMatch;
  const currentNum = Number.parseInt(versionStr, 10);
  const nextNum = currentNum + 1;
  const currentName = `${namePrefix}${currentNum}`;
  const nextName = `${namePrefix}${nextNum}`;

  if (dryRun) {
    console.log(`  [PASS] 変更予定: ${currentName} -> ${nextName} (dry-run のため未書き換え)`);
  } else {
    const updated = swContent.replace(
      cacheRegex,
      `${prefixCode}${namePrefix}${nextNum}${suffixCode}`
    );
    fs.writeFileSync(SW_PATH, updated, 'utf8');
    console.log(`  [PASS] sw.js を更新しました: ${currentName} -> ${nextName}`);
  }
}

// ---------------------------------------------------------------------------
// 2. PRECACHE_ASSETS の実在確認 ＆ 主要アプリファイルの未登録チェック
// ---------------------------------------------------------------------------
console.log('\n[2] PRECACHE_ASSETS 整合性チェック');
const precacheMatch = swContent.match(/const\s+PRECACHE_ASSETS\s*=\s*\[([\s\S]*?)\];/);

if (!precacheMatch) {
  console.error('  [FAIL] sw.js から PRECACHE_ASSETS 配列を抽出できませんでした');
  hasFailure = true;
} else {
  const assets = [...precacheMatch[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]);
  const missingOnDisk = [];
  const invalidPrefix = [];

  for (const asset of assets) {
    if (!asset.startsWith('./')) {
      invalidPrefix.push(asset);
      continue;
    }
    if (asset === './') continue;
    const abs = path.join(ROOT, asset);
    if (!fs.existsSync(abs)) {
      missingOnDisk.push(asset);
    }
  }

  if (invalidPrefix.length > 0) {
    console.error(`  [FAIL] ./ 始まりでないエントリ: ${invalidPrefix.join(', ')}`);
    hasFailure = true;
  }
  if (missingOnDisk.length > 0) {
    console.error(`  [FAIL] 実在しない PRECACHE_ASSETS: ${missingOnDisk.join(', ')}`);
    hasFailure = true;
  }
  if (assets.length === 0) {
    console.error('  [FAIL] PRECACHE_ASSETS が空です');
    hasFailure = true;
  } else if (invalidPrefix.length === 0 && missingOnDisk.length === 0) {
    console.log(`  [PASS] PRECACHE_ASSETS の全エントリ（${assets.length} 件）が ./ 始まりかつ実在`);
  }

  // 主要アプリファイルが PRECACHE_ASSETS に登録されているか検査
  const assetSet = new Set(assets);
  const coreAppFiles = [
    './index.html',
    './styles.css',
    ...listRelFiles('css', '.css'),
    './manifest.webmanifest',
    ...listRelFiles('data', '.js'),
    ...listRelFiles('js', '.js'),
  ];
  const unregistered = coreAppFiles.filter((f) => !assetSet.has(f));

  if (unregistered.length === 0) {
    console.log(
      `  [PASS] 主要アプリファイル（${coreAppFiles.length} 件）はすべて PRECACHE_ASSETS に登録済み`
    );
  } else {
    console.warn(
      `  [WARN] PRECACHE_ASSETS に未登録の主要アプリファイルがあります (${unregistered.length} 件):`
    );
    for (const f of unregistered) {
      console.warn(`         - ${f}`);
    }
  }
}

if (hasFailure) {
  process.exit(1);
}
