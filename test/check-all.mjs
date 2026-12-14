#!/usr/bin/env node
/**
 * Eigo Quest — 全自動テスト一括ランナー（ゼロ依存 / Node.js 標準ライブラリのみ）
 *
 * 実行方法:
 *   node test/check-all.mjs
 *   node test/check-all.mjs --skip-e2e
 */
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const args = new Set(process.argv.slice(2));
if (args.has('--help') || args.has('-h')) {
  console.log(`使い方: node test/check-all.mjs [オプション]

オプション:
  --skip-e2e   E2E ブラウザテスト (test/test-e2e.py) をスキップして静的＋単体のみ実行
  -h, --help   このヘルプを表示
`);
  process.exit(0);
}

const skipE2e = args.has('--skip-e2e');

const steps = [
  {
    name: '静的・構文チェック',
    cmdLabel: 'node test/check-static.mjs',
    command: process.execPath,
    cmdArgs: [path.join(__dirname, 'check-static.mjs')],
    skip: false,
  },
  {
    name: '単体・異常データテスト',
    cmdLabel: 'node test/test-unit.mjs',
    command: process.execPath,
    cmdArgs: [path.join(__dirname, 'test-unit.mjs')],
    skip: false,
  },
  {
    name: 'ブラウザ E2E テスト',
    cmdLabel: 'python3 test/test-e2e.py',
    command: 'python3',
    cmdArgs: [path.join(__dirname, 'test-e2e.py')],
    skip: skipE2e,
  },
];

function formatDuration(ms) {
  return `${(ms / 1000).toFixed(2)}s`;
}

console.log('============================================================');
console.log('Eigo Quest 全自動チェック実行');
console.log('============================================================');

const results = [];
const totalStart = performance.now();

for (const step of steps) {
  if (step.skip) {
    console.log(`\n>>> [SKIP] ${step.name} (${step.cmdLabel})`);
    results.push({
      name: step.name,
      cmdLabel: step.cmdLabel,
      status: 'SKIP',
      durationMs: 0,
      exitCode: 0,
    });
    continue;
  }

  console.log(`\n>>> [RUN] ${step.name} (${step.cmdLabel})`);
  const start = performance.now();
  const proc = spawnSync(step.command, step.cmdArgs, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: false,
  });
  const durationMs = performance.now() - start;

  const ok = !proc.error && proc.status === 0;
  if (proc.error) {
    console.error(`  [ERROR] コマンド起動に失敗しました: ${proc.error.message}`);
  }

  results.push({
    name: step.name,
    cmdLabel: step.cmdLabel,
    status: ok ? 'PASS' : 'FAIL',
    durationMs,
    exitCode: proc.error ? 1 : (proc.status ?? 1),
  });
}

const totalMs = performance.now() - totalStart;
const failCount = results.filter((r) => r.status === 'FAIL').length;
const passCount = results.filter((r) => r.status === 'PASS').length;
const skipCount = results.filter((r) => r.status === 'SKIP').length;

console.log('\n============================================================');
console.log('サマリー');
console.log('============================================================');
for (const r of results) {
  const badge = r.status.padEnd(4, ' ');
  const dur = r.status === 'SKIP' ? '-' : formatDuration(r.durationMs);
  console.log(`  [${badge}] ${r.name} (${r.cmdLabel}) — ${dur}`);
}
console.log('------------------------------------------------------------');
console.log(
  `合計: ${passCount} PASS / ${failCount} FAIL` +
    (skipCount > 0 ? ` / ${skipCount} SKIP` : '') +
    ` (総実行時間: ${formatDuration(totalMs)})`
);

if (failCount > 0) {
  process.exit(1);
}
