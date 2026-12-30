#!/usr/bin/env node
/**
 * Eigo Quest — コアロジック・データ整合性・異常データ耐性 単体テスト
 * （ゼロ依存 / Node.js 標準ライブラリ assert / vm / fs / path のみ）
 *
 * 実行方法: node test/test-unit.mjs
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const DATA_AND_CORE_FILES = [
  'data/questions-bundle.js',
  'data/dungeons.js',
  'data/monsters.js',
  'js/storage-schema.js',
  'js/storage.js',
  'js/battle-stats.js',
  'js/question-bank.js',
  'js/grading.js',
];

function createMockLocalStorage(initial = {}) {
  const store = new Map(Object.entries(initial).map(([k, v]) => [String(k), String(v)]));
  return {
    get length() {
      return store.size;
    },
    key(i) {
      return [...store.keys()][i] ?? null;
    },
    getItem(k) {
      const key = String(k);
      return store.has(key) ? store.get(key) : null;
    },
    setItem(k, v) {
      store.set(String(k), String(v));
    },
    removeItem(k) {
      store.delete(String(k));
    },
    clear() {
      store.clear();
    },
  };
}

function createSandbox(initialStorage = {}) {
  const localStorage = createMockLocalStorage(initialStorage);
  const sandbox = {
    console,
    Math,
    Date,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    RegExp,
    Error,
    localStorage,
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  for (const rel of DATA_AND_CORE_FILES) {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(code, sandbox, { filename: rel });
  }
  return sandbox;
}

let passCount = 0;
let failCount = 0;

function test(name, fn) {
  try {
    fn();
    passCount += 1;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    failCount += 1;
    console.error(`  [FAIL] ${name}`);
    console.error(`         ${err && err.stack ? err.stack.split('\n').slice(0, 3).join('\n         ') : err}`);
  }
}

console.log('=== Eigo Quest 単体テスト ===');

// ---------------------------------------------------------------------------
// 1. データ整合性テスト
// ---------------------------------------------------------------------------
console.log('\n[1] データ整合性（questions-bundle / dungeons / monsters）');

test('questions-bundle.js: 全12単元・1,884問・ID一意性・必須項目・WM英文0問', () => {
  const { EigoQuestionBank: bank } = createSandbox();
  const chapters = bank.getChapters();
  assert.equal(chapters.length, 12, '中1本番データは12単元であること');

  const chapterIds = new Set();
  const itemIds = new Set();
  let sentenceCount = 0;
  let wordCount = 0;
  let idiomCount = 0;

  for (const ch of chapters) {
    assert.ok(typeof ch.id === 'string' && ch.id.trim().length > 0, '章 ID が不正');
    assert.ok(!chapterIds.has(ch.id), `章 ID が重複: ${ch.id}`);
    chapterIds.add(ch.id);

    assert.ok(typeof ch.code === 'string' && ch.code.length > 0, `章 code が空: ${ch.id}`);
    assert.ok(typeof ch.title === 'string' && ch.title.length > 0, `章 title が空: ${ch.id}`);
    assert.ok(Array.isArray(ch.sentences), `sentences が配列でない: ${ch.id}`);
    assert.ok(Array.isArray(ch.words) && ch.words.length > 0, `words が空: ${ch.id}`);
    assert.ok(Array.isArray(ch.idioms) && ch.idioms.length > 0, `idioms が空: ${ch.id}`);
    if (ch.code === 'WM') {
      assert.equal(ch.sentences.length, 0, 'WM は英文 0 問であること');
    } else {
      assert.ok(ch.sentences.length > 0, `sentences が空: ${ch.id}`);
    }

    for (const s of ch.sentences) {
      assert.ok(bank.isJsonQuestionId(s.id), `sentence id 形式不正: ${s.id}`);
      assert.ok(!itemIds.has(s.id), `問題 ID 重複: ${s.id}`);
      itemIds.add(s.id);
      assert.ok(typeof s.en === 'string' && s.en.trim().length > 0, `en が空: ${s.id}`);
      assert.ok(typeof s.ja === 'string' && s.ja.trim().length > 0, `ja が空: ${s.id}`);
      sentenceCount += 1;
    }

    for (const w of ch.words) {
      assert.ok(bank.isJsonQuestionId(w.id), `word id 形式不正: ${w.id}`);
      assert.ok(!itemIds.has(w.id), `問題 ID 重複: ${w.id}`);
      itemIds.add(w.id);
      assert.ok(typeof w.en === 'string' && w.en.trim().length > 0, `en が空: ${w.id}`);
      assert.ok(typeof w.ja === 'string' && w.ja.trim().length > 0, `ja が空: ${w.id}`);
      wordCount += 1;
    }

    for (const idm of ch.idioms) {
      assert.ok(bank.isJsonQuestionId(idm.id), `idiom id 形式不正: ${idm.id}`);
      assert.ok(!itemIds.has(idm.id), `問題 ID 重複: ${idm.id}`);
      itemIds.add(idm.id);
      assert.ok(typeof idm.en === 'string' && idm.en.trim().length > 0, `en が空: ${idm.id}`);
      assert.ok(typeof idm.ja === 'string' && idm.ja.trim().length > 0, `ja が空: ${idm.id}`);
      idiomCount += 1;
    }
  }

  assert.equal(sentenceCount + wordCount + idiomCount, 1884, '合計1,884問であること');
  assert.ok(sentenceCount >= 500, '文章問題が十分にあること');
  assert.ok(wordCount >= 800, '単語問題が十分にあること');
  assert.ok(idiomCount >= 300, '熟語問題が十分にあること');
});

test('dungeons.js: 全100ダンジョン・ID 一意・bossId 紐付け・階層遷移', () => {
  const { EIGO_QUEST_DUNGEONS: dg } = createSandbox();
  assert.equal(dg.DUNGEONS.length, 100, 'ダンジョン数は 100 件であること');

  const ids = new Set();
  for (const d of dg.DUNGEONS) {
    assert.match(d.id, /^d\d{3}$/, `不正なダンジョン ID: ${d.id}`);
    assert.ok(!ids.has(d.id), `ダンジョン ID 重複: ${d.id}`);
    ids.add(d.id);
    assert.ok(typeof d.name === 'string' && d.name.length > 0, `ダンジョン名が空: ${d.id}`);
    assert.ok(dg.FLOOR_SEQUENCES[d.type], `未定義のダンジョン type: ${d.type}`);
    assert.equal(d.bossId, `b_${d.id}`, `bossId 不一致: ${d.id}`);
  }

  // 階層進行テスト（0 → 1 → 2 → 別ダンジョンの 0）
  const first = { dungeon: dg.DUNGEONS[0], floorIndex: 0 };
  const f1 = dg.pickNextDungeonState(first);
  assert.equal(f1.dungeon.id, first.dungeon.id);
  assert.equal(f1.floorIndex, 1);
  const f2 = dg.pickNextDungeonState(f1);
  assert.equal(f2.dungeon.id, first.dungeon.id);
  assert.equal(f2.floorIndex, 2);
  const nextDg = dg.pickNextDungeonState(f2);
  assert.notEqual(nextDg.dungeon.id, first.dungeon.id);
  assert.equal(nextDg.floorIndex, 0);
});

test('monsters.js: 7系統・雑魚100種・固定ボス100種・Lv 配分・WebP 画像実在', () => {
  const { EIGO_QUEST_MONSTERS: mon, EIGO_QUEST_DUNGEONS: dg } = createSandbox();
  const categoryKeys = Object.keys(mon.CATEGORIES);
  assert.equal(categoryKeys.length, 7, 'モンスター系統は 7 系統であること');
  assert.equal(mon.MOBS.length, 100, '雑魚モンスターは 100 種であること');
  assert.equal(mon.BOSSES.length, 100, '固定ボスは 100 種であること');

  const mobIds = new Set();
  const mobCatCounts = new Map();
  const mobLevels = new Set();
  for (const m of mon.MOBS) {
    assert.ok(!mobIds.has(m.id), `雑魚 ID 重複: ${m.id}`);
    mobIds.add(m.id);
    assert.equal(m.isBoss, false);
    assert.ok(mon.CATEGORIES[m.category], `未知カテゴリ: ${m.category}`);
    assert.ok(Number.isInteger(m.level) && m.level >= 1 && m.level <= 10, `不正な Lv: ${m.id}`);
    mobCatCounts.set(m.category, (mobCatCounts.get(m.category) || 0) + 1);
    mobLevels.add(m.level);
  }
  for (const cat of categoryKeys) {
    assert.ok((mobCatCounts.get(cat) || 0) >= 14, `系統 ${cat} の雑魚数が不足`);
  }
  assert.equal(mobLevels.size, 10, 'Lv.1〜10 がすべて網羅されていること');

  // 全100ダンジョンに固定ボスが存在
  for (const d of dg.DUNGEONS) {
    const boss = mon.getBossForDungeon(d.id);
    assert.ok(boss, `固定ボス未定義: ${d.id}`);
    assert.equal(boss.isBoss, true);
    assert.equal(boss.id, d.bossId);
    assert.ok(boss.image || boss.svg, `ボス描画データなし: ${boss.id}`);
    if (boss.image) {
      assert.ok(boss.image.startsWith('./'), `ボス画像が ./ 相対パスでない: ${boss.image}`);
      assert.ok(fs.existsSync(path.join(ROOT, boss.image)), `ボス画像が存在しない: ${boss.image}`);
    }
  }

  // 雑魚選出
  const pickedMob = mon.pickMonster({ isBoss: false, dungeonStreak: 1, dungeonType: 'cave' });
  assert.ok(pickedMob && !pickedMob.isBoss && typeof pickedMob.svg === 'string' && pickedMob.svg.includes('<svg'));
});

// ---------------------------------------------------------------------------
// 2. 採点ロジックテスト (EigoGrading)
// ---------------------------------------------------------------------------
console.log('\n[2] 採点・出題ロジック（EigoGrading）');

test('EigoGrading: 英語採点（大文字小文字・句読点・短縮形表記ゆれ・誤答）', () => {
  const { EigoGrading: g } = createSandbox();
  const sampleChapter = { id: 'j1-P01', code: 'P01', title: 'PROGRAM 1' };
  const s1 = { id: 'j1-P01-06-001', en: 'I am Ken.', ja: '私はケンです。', alts: { en: [], ja: [] } };
  const qEn = g.buildQuestion(sampleChapter, s1, 'ja_to_en_sentence');

  assert.equal(g.checkTypedAnswer(qEn, 'I am Ken.'), true);
  assert.equal(g.checkTypedAnswer(qEn, 'i am ken'), true);
  assert.equal(g.checkTypedAnswer(qEn, '  I   am   Ken!  '), true);
  assert.equal(g.checkTypedAnswer(qEn, "I'm Ken."), true);
  assert.equal(g.checkTypedAnswer(qEn, "i’m ken"), true);
  assert.equal(g.checkTypedAnswer(qEn, 'You are Ken.'), false);
  assert.equal(g.checkTypedAnswer(qEn, ''), false);
  assert.equal(g.checkTypedAnswer(qEn, '   '), false);

  // 否定文の短縮形表記ゆれ（She is not from Canada.）
  const s6 = {
    id: 'j1-P01-06-002',
    en: 'She is not from Canada.',
    ja: '彼女はカナダ出身ではありません。',
    alts: { en: [], ja: [] },
  };
  const qNeg = g.buildQuestion(sampleChapter, s6, 'ja_to_en_sentence');
  assert.equal(g.checkTypedAnswer(qNeg, "She isn't from Canada."), true);
  assert.equal(g.checkTypedAnswer(qNeg, "She's not from Canada"), true);
  assert.equal(g.checkTypedAnswer(qNeg, 'She is from Canada.'), false);
});

test('EigoGrading: 日本語採点（表記ゆれ・句読点・誤答判定）', () => {
  const { EigoGrading: g } = createSandbox();
  const sampleChapter = { id: 'j1-P01', code: 'P01', title: 'PROGRAM 1' };
  const s1 = {
    id: 'j1-P01-04-001',
    en: 'I am Ken.',
    ja: '私はケンです。',
    alts: { en: [], ja: ['わたしはケンです', '僕はケンです'] },
  };
  const qJa = g.buildQuestion(sampleChapter, s1, 'en_to_ja_sentence');

  assert.equal(g.checkTypedAnswer(qJa, '私はケンです。'), true);
  assert.equal(g.checkTypedAnswer(qJa, 'わたしはケンです'), true);
  assert.equal(g.checkTypedAnswer(qJa, '僕はケンです'), true);
  assert.equal(g.checkTypedAnswer(qJa, '彼はケンです。'), false);
  assert.equal(g.checkTypedAnswer(qJa, '私はケンではありません。'), false);
  assert.equal(g.checkTypedAnswer(qJa, ''), false);

  const w1 = {
    id: 'j1-P01-01-001',
    en: 'friend',
    ja: '友達',
    alts: { en: [], ja: ['ともだち'] },
  };
  const qWordJa = g.buildQuestion(sampleChapter, w1, 'en_to_ja_word');
  assert.equal(g.checkTypedAnswer(qWordJa, '友達'), true);
  assert.equal(g.checkTypedAnswer(qWordJa, 'ともだち'), true);
  assert.equal(g.checkTypedAnswer(qWordJa, '先生'), false);
});

test('EigoGrading: 4択生成と EXP 計算（苦手ボーナス含む）', () => {
  const { EigoQuestionBank: bank, EigoGrading: g } = createSandbox();
  const chapters = bank.getChapters();
  const pool = g.buildQuestionPool(chapters, [chapters[0].id], g.PATTERN_ORDER);
  assert.ok(pool.length >= 20);

  const target = pool.find((q) => q.patternId === 'en_to_ja_word');
  const choices = g.generateChoices(target, chapters);
  assert.equal(choices.length, 4, '選択肢は 4 つであること');
  assert.equal(new Set(choices).size, 4, '選択肢に重複がないこと');
  assert.ok(choices.includes(target.answer), '選択肢に正解が含まれること');

  const normalExp = g.calculateQuestionExp(target, 'choice', false);
  const weakExp = g.calculateQuestionExp(target, 'choice', true);
  assert.equal(normalExp.base, 1);
  assert.equal(normalExp.weakBonus, 0);
  assert.equal(weakExp.weakBonus, 2);
  assert.equal(weakExp.total, normalExp.base + 2);
});

// ---------------------------------------------------------------------------
// 3. ストレージ・RPG 計算テスト (EigoStorage)
// ---------------------------------------------------------------------------
console.log('\n[3] ストレージ・RPG 計算（EigoStorage）');

test('EigoStorage: EXP / Lv テーブル（Lv.1〜50・5の倍数称号・増減）', () => {
  const { EigoStorage: st } = createSandbox();
  assert.equal(st.LEVEL_THRESHOLDS.length, 50, 'Lv.1〜50 の50段階');
  assert.equal(st.LEVEL_TITLES.length, 11, '称号は全11段階');

  for (let i = 1; i < st.LEVEL_THRESHOLDS.length; i += 1) {
    assert.ok(
      st.LEVEL_THRESHOLDS[i] > st.LEVEL_THRESHOLDS[i - 1],
      `EXP 閾値が単調増加でない: Lv.${i + 1}`
    );
  }

  // 境界確認: Lv.1, Lv.4, Lv.5, Lv.50
  const lv1 = st.getLevelInfo(0);
  assert.equal(lv1.level, 1);
  assert.equal(lv1.title, st.LEVEL_TITLES[0]);

  const lv4 = st.getLevelInfo(st.LEVEL_THRESHOLDS[3]);
  assert.equal(lv4.level, 4);
  assert.equal(lv4.title, st.LEVEL_TITLES[0]);

  const lv5 = st.getLevelInfo(st.LEVEL_THRESHOLDS[4]);
  assert.equal(lv5.level, 5);
  assert.equal(lv5.title, st.LEVEL_TITLES[1]);

  const lv50 = st.getLevelInfo(st.LEVEL_THRESHOLDS[49]);
  assert.equal(lv50.level, 50);
  assert.equal(lv50.isMax, true);
  assert.equal(lv50.title, st.LEVEL_TITLES[10]);

  // addExp / deductExp（下限 0 クランプ）
  const up = st.addExp(20);
  assert.equal(up.leveledUp, true);
  assert.equal(up.after.level, 2);

  const down = st.deductExp(300);
  assert.equal(down.after.totalExp, 0);
  assert.equal(down.after.level, 1);
});

test('EigoStorage: HP ダメージ・回復・HP 0 復活と EXP -300（下限 0）', () => {
  const { EigoStorage: st } = createSandbox();
  assert.equal(st.MAX_HP, 10);
  assert.equal(st.getHp(), 10);

  const d1 = st.applyDamage(3);
  assert.equal(d1.before, 10);
  assert.equal(d1.after, 7);
  assert.equal(d1.revived, false);

  const h1 = st.healHp(5);
  assert.equal(h1.after, 10, '回復は MAX_HP (10) でクランプ');

  // 連続ダメージで HP 0 → 復活（HP 10 に回復）
  st.applyDamage(3); // 7
  st.applyDamage(3); // 4
  st.applyDamage(3); // 1
  const fatal = st.applyDamage(2);
  assert.equal(fatal.revived, true);
  assert.equal(fatal.after, 10, '復活後は HP 10 に全回復');

  // 復活時の EXP -300 ペナルティ確認（500 → 200、200 → 0）
  st.addExp(500);
  const pen1 = st.deductExp(300);
  assert.equal(pen1.lost, 300);
  assert.equal(pen1.after.totalExp, 200);
  const pen2 = st.deductExp(300);
  assert.equal(pen2.lost, 200);
  assert.equal(pen2.after.totalExp, 0);
});

test('EigoStorage: 主人公名ロック・文字数上限 12・空白拒否', () => {
  const { EigoStorage: st } = createSandbox();
  assert.equal(st.hasPlayerName(), false);
  assert.equal(st.getDisplayPlayerName(), '名もなき見習い');

  const emptyRes = st.setPlayerName('   ');
  assert.equal(emptyRes.ok, false);
  assert.equal(st.hasPlayerName(), false);

  // 12 文字超過は 12 文字に切り詰め＆ロック
  const okRes = st.setPlayerName('あいうえおかきくけこさしすせそ');
  assert.equal(okRes.ok, true);
  assert.equal(okRes.locked, true);
  assert.equal(okRes.name.length, 12);
  assert.equal(st.hasPlayerName(), true);

  // 2 回目は変更不可
  const secondRes = st.setPlayerName('別の名前');
  assert.equal(secondRes.ok, false);
  assert.equal(secondRes.locked, true);
  assert.equal(st.getPlayerName(), okRes.name);
});

test('EigoStorage: アイテム追加・消費・所持上限 3・ドロップ上限動作', () => {
  const { EigoStorage: st } = createSandbox();
  assert.equal(st.MAX_ITEM_STOCK, 3);
  assert.equal(st.ITEM_DEFS.length, 8);

  const totalRate = st.ITEM_DEFS.reduce((sum, d) => sum + d.dropRate, 0);
  assert.ok(Math.abs(totalRate - 0.2) < 1e-9, `合計ドロップ率が 0.2 でない: ${totalRate}`);

  const id = st.ITEM_DEFS[0].id;
  assert.equal(st.getItemCount(id), 0);
  assert.equal(st.consumeItem(id), false);

  assert.equal(st.addItem(id, 2), 2);
  assert.equal(st.addItem(id, 5), 3, '所持上限 3 でクランプ');
  assert.equal(st.getItemCount(id), 3);

  // 上限 3 に達しているアイテムを引いた場合は capped: true, dropped: false
  const cappedRoll = st.rollItemDrop(() => 0.001);
  assert.equal(cappedRoll.dropped, false);
  assert.equal(cappedRoll.capped, true);
  assert.equal(st.getItemCount(id), 3);

  assert.equal(st.consumeItem(id), true);
  assert.equal(st.getItemCount(id), 2);

  // 上限未満ならドロップ成功
  const okRoll = st.rollItemDrop(() => 0.001);
  assert.equal(okRoll.dropped, true);
  assert.equal(st.getItemCount(id), 3);

  // ドロップ外れ（r >= 0.20）
  const missRoll = st.rollItemDrop(() => 0.99);
  assert.equal(missRoll.dropped, false);
  assert.equal(missRoll.item, null);
});

test('EigoStorage: オートセーブ保存 / 復元 / クリア・過去10回履歴・苦手判定', () => {
  const { EigoStorage: st } = createSandbox();
  assert.equal(st.loadAutosave(), null);

  const payload = { dungeonId: 'd001', currentIndex: 3, savedAt: 1700000000000 };
  st.saveAutosave(payload);
  assert.deepEqual(st.loadAutosave(), payload);

  st.clearAutosave();
  assert.equal(st.loadAutosave(), null);

  // 過去 10 回履歴と苦手/マスター判定
  const key = st.makeQuestionKey('u1_s1', 'ja_to_en_sentence');
  for (let i = 0; i < 12; i += 1) {
    st.recordResult(key, true);
  }
  assert.equal(st.getHistory(key).length, 10, '履歴は最大10件にトリム');
  assert.equal(st.getStats(key).status, 'mastered');

  // 直近不正解で苦手判定になる
  st.recordResult(key, false);
  assert.equal(st.getStats(key).isWeak, true);
  assert.equal(st.getStats(key).status, 'weak');
});

// ---------------------------------------------------------------------------
// 4. 異常データ耐性テスト
// ---------------------------------------------------------------------------
console.log('\n[4] 異常データ耐性テスト（破損 JSON / 負数 / NaN / 極端値 / 想定外の型）');

test('異常 localStorage データでも例外なく安全な初期値・範囲内にフォールバック', () => {
  const brokenStorage = {
    eigo_quest_history_v1: '{broken_json',
    eigo_quest_flags_v1: '[]not-json',
    eigo_quest_settings_v1: '{{{',
    eigo_quest_xp_v1: '-9999',
    eigo_quest_hp_v1: 'NaN',
    eigo_quest_items_v1: '{"delete_half": 999, "heal_drop": -5, "overdrive": "NaN", "unknown_item": 3}',
    eigo_quest_autosave_v1: 'not-valid-json',
    eigo_quest_player_name_v1: '   ',
  };
  const { EigoStorage: st } = createSandbox(brokenStorage);

  assert.equal(st.getTotalExp(), 0, '負の EXP は 0 にフォールバック');
  assert.equal(st.getLevelInfo().level, 1);
  assert.equal(st.getHp(), 10, 'NaN HP は MAX_HP にフォールバック');
  assert.equal(st.getItemCount('delete_half'), 3, '極端なアイテム数は上限 3 にクランプ');
  assert.equal(st.getItemCount('heal_drop'), 0, '負のアイテム数は 0 にフォールバック');
  assert.equal(st.getItemCount('overdrive'), 0, 'NaN アイテム数は 0 にフォールバック');
  assert.deepEqual(Array.from(st.getHistory('u1_s1::en_to_ja_sentence')), []);
  assert.equal(st.loadSettings(), null);
  assert.equal(st.loadAutosave(), null);
  assert.equal(st.getPlayerName(), '');
  assert.equal(st.getDisplayPlayerName(), '名もなき見習い');
});

test('極端値（Infinity / 巨大値 / 配列混入）でも安全にクランプ・フォールバック', () => {
  const extremeStorage = {
    eigo_quest_xp_v1: 'Infinity',
    eigo_quest_hp_v1: '999999',
    eigo_quest_history_v1: '{"u1_s1::en_to_ja_sentence": "not-an-array"}',
    eigo_quest_items_v1: '12345',
    eigo_quest_autosave_v1: '"just-a-string"',
  };
  const { EigoStorage: st } = createSandbox(extremeStorage);

  assert.equal(st.getTotalExp(), 0, 'Infinity EXP は 0 にフォールバック');
  assert.equal(st.getHp(), 10, '超過 HP は MAX_HP (10) にクランプ');
  assert.deepEqual(Array.from(st.getHistory('u1_s1::en_to_ja_sentence')), []);
  assert.equal(st.getItemCount('delete_half'), 0);
  assert.equal(st.loadAutosave(), null);

  // importCloudSnapshot の異常値サニタイズ
  assert.equal(st.importCloudSnapshot(null), false);
  assert.equal(st.importCloudSnapshot('invalid'), false);
  assert.equal(
    st.importCloudSnapshot({
      playerName: '  123456789012345  ',
      exp: -500,
      hp: 999,
      items: { delete_half: 50, heal_drop: -3 },
      history: { k1: 'not-array', k2: [1, 0, true, false] },
      autosave: [1, 2, 3],
    }),
    true
  );
  assert.equal(st.getPlayerName(), '123456789012');
  assert.equal(st.getTotalExp(), 0);
  assert.equal(st.getHp(), 10);
  assert.equal(st.getItemCount('delete_half'), 3);
  assert.equal(st.getItemCount('heal_drop'), 0);
  assert.deepEqual(Array.from(st.getHistory('k1')), []);
  assert.deepEqual(Array.from(st.getHistory('k2')), [true, false, true, false]);
  assert.equal(st.loadAutosave(), null);
});

// ---------------------------------------------------------------------------
// 5. 戦績・日別カレンダー・ランキング・図鑑テスト (EigoBattleStats / Task #19)
// ---------------------------------------------------------------------------
console.log('\n[5] 戦績・日別カレンダー・ランキング・図鑑（EigoBattleStats）');

test('EigoBattleStats: JST 日付境界（UTC 14:59:59 vs 15:00:00）と日時フォーマット', () => {
  const { EigoBattleStats: bs } = createSandbox();
  const beforeMidnightJst = Date.UTC(2026, 4, 1, 14, 59, 59); // 2026-05-01 23:59:59 JST
  const atMidnightJst = Date.UTC(2026, 4, 1, 15, 0, 0);      // 2026-05-02 00:00:00 JST

  assert.equal(bs.getJstDateKey(beforeMidnightJst), '2026-05-01');
  assert.equal(bs.getJstDateKey(atMidnightJst), '2026-05-02');
  assert.equal(bs.formatJstDate(beforeMidnightJst), '2026/05/01');
  assert.equal(bs.formatJstDateTime(beforeMidnightJst), '2026/05/01 23:59');
  assert.equal(bs.formatJstDateTime(atMidnightJst), '2026/05/02 00:00');
  assert.equal(bs.isValidDateKey('2026-02-28'), true);
  assert.equal(bs.isValidDateKey('2026-02-30'), false);
  assert.equal(bs.isValidDateKey('invalid'), false);
});

test('EigoBattleStats: 累計戦績6項目・自己採点補正・最高連続戦闘数・図鑑（初回日時/Lv不変）', () => {
  const { EigoBattleStats: bs, EIGO_QUEST_DUNGEONS: dg } = createSandbox();
  const t1 = Date.UTC(2026, 5, 10, 3, 15, 0); // 2026/06/10 12:15 JST
  const t2 = Date.UTC(2026, 5, 11, 5, 30, 0); // 2026/06/11 14:30 JST
  const d001 = dg.DUNGEONS[0];
  const floor1 = { dungeon: d001, floorIndex: 0, floorLabel: '地下1階' };
  const floor3 = { dungeon: d001, floorIndex: 2, floorLabel: '地下3階' };

  bs.startNewRun(floor1, t1);
  // 雑魚3体＋ボス1体（ボスは1回だけ recordBattle、解答は3回）
  for (let i = 0; i < 3; i += 1) {
    bs.recordAnswer(true, t1);
    bs.recordBattle(floor1, t1);
    bs.recordRunExp(4);
  }
  bs.recordAnswer(false, t1); // ミス→自己採点で正解に補正
  bs.overrideLastAnswerToCorrect();
  bs.recordBattle(floor1, t1); // ボス戦開始 1体カウント
  bs.recordAnswer(true, t1);
  bs.recordAnswer(true, t1);
  bs.recordRunExp(24);
  bs.recordBossDefeat('b_d001', 'd001', 7, t1);
  bs.recordFloorClear({ dungeonState: floor1, isPerfect: true, playerLevel: 7, nowMs: t1 });

  // 2回目クリア（3階層到達・Lv.12・別日時）→ firstAt / firstLv は初回値のまま保持
  bs.recordBossDefeat('b_d001', 'd001', 12, t2);
  bs.recordFloorClear({ dungeonState: floor3, isPerfect: false, playerLevel: 12, nowMs: t2 });

  const finalized = bs.finalizeCurrentRun('return', t2);
  assert.ok(finalized);
  assert.equal(finalized.clearedFloors, 2);
  assert.equal(finalized.battles, 4);
  assert.equal(finalized.bossDefeats, 2);
  assert.equal(finalized.perfectClears, 1);
  assert.equal(finalized.gainedExp, 36);
  assert.equal(finalized.endReason, 'return');

  const st = bs.getState();
  assert.equal(st.totals.clearedFloors, 2);
  assert.equal(st.totals.totalBattles, 4);
  assert.equal(st.totals.bestStreakBattles, 4);
  assert.equal(st.totals.bossDefeats, 2);
  assert.equal(st.totals.perfectClears, 1);
  assert.equal(st.totals.totalAnswered, 6);
  assert.equal(st.totals.totalCorrect, 6);
  assert.equal(st.daily['2026-06-10'].a, 6);
  assert.equal(st.daily['2026-06-10'].c, 6);
  assert.equal(st.daily['2026-06-10'].f, 1);
  assert.equal(st.daily['2026-06-11'].f, 1);

  assert.equal(st.dungeons.d001.maxFloor, 3);
  assert.equal(st.dungeons.d001.clears, 2);
  assert.equal(st.dungeons.d001.firstAt, t1, '初回踏破日時は不変');
  assert.equal(st.dungeons.d001.firstLv, 7, '初回踏破時Lvは不変');

  assert.equal(st.bosses.b_d001.defeats, 2);
  assert.equal(st.bosses.b_d001.firstAt, t1, '初回撃破日時は不変');
  assert.equal(st.bosses.b_d001.firstLv, 7, '初回撃破時Lvは不変');

  // HP 0 強制帰還
  bs.startNewRun(floor1, t2);
  bs.recordBattle(floor1, t2);
  const koRun = bs.recordDefeatAndFinalizeRun(t2 + 1000);
  assert.ok(koRun);
  assert.equal(koRun.endReason, 'ko');
  assert.equal(bs.getState().totals.defeats, 1);
});

test('EigoBattleStats: 日別カレンダー 1,095日上限トリム（最古から自動削除）', () => {
  const { EigoBattleStats: bs } = createSandbox();
  const baseMs = Date.UTC(2023, 0, 1, 3, 0, 0); // 2023-01-01 12:00 JST
  const dayMs = 24 * 60 * 60 * 1000;
  for (let i = 0; i < 1100; i += 1) {
    bs.recordAnswer(true, baseMs + i * dayMs);
  }
  const keys = Object.keys(bs.getState().daily).sort();
  assert.equal(keys.length, 1095, '最大1,095日にトリムされること');
  assert.equal(keys[0], bs.getJstDateKey(baseMs + 5 * dayMs), '最古5日分が削除されていること');
  assert.equal(keys[keys.length - 1], bs.getJstDateKey(baseMs + 1099 * dayMs));
});

test('EigoBattleStats: 連続ダンジョンランキング 15件投入→上位10件保持 ＆ 5軸ソート切替', () => {
  const { EigoBattleStats: bs, EIGO_QUEST_DUNGEONS: dg } = createSandbox();
  const d001 = dg.DUNGEONS[0];
  const baseMs = Date.UTC(2026, 0, 1, 3, 0, 0);

  for (let i = 1; i <= 15; i += 1) {
    const now = baseMs + i * 60000;
    const fState = { dungeon: d001, floorIndex: 0, floorLabel: '地下1階' };
    bs.startNewRun(fState, now);
    // 階層数 i（1..15）、戦闘数 20-i、EXPはi=12が最大など変化をつける
    const battleCount = i === 11 ? 50 : i;
    for (let b = 0; b < battleCount; b += 1) {
      bs.recordBattle(fState, now);
    }
    const bossCount = i === 10 ? 9 : 1;
    for (let k = 0; k < bossCount; k += 1) {
      bs.recordBossDefeat('b_d001', 'd001', 5, now);
    }
    bs.recordRunExp(i === 12 ? 999 : i * 10);
    for (let f = 0; f < i; f += 1) {
      bs.recordFloorClear({
        dungeonState: fState,
        isPerfect: i === 13 && f < 5,
        playerLevel: 5,
        nowMs: now,
      });
    }
    bs.finalizeCurrentRun('return', now + 1000);
  }

  const state = bs.getState();
  assert.equal(state.ranking.length, 10, 'ランキングは上位10件のみ保持');
  assert.equal(state.ranking[0].clearedFloors, 15, 'デフォルト1位はクリア階層数15');
  assert.equal(state.ranking[9].clearedFloors, 6, 'デフォルト10位はクリア階層数6');

  assert.equal(bs.getSortedRanking('battles')[0].battles, 50, '連続戦闘数順の1位が正しい');
  assert.equal(bs.getSortedRanking('bosses')[0].bossDefeats, 9, 'ボス撃破数順の1位が正しい');
  assert.equal(bs.getSortedRanking('perfects')[0].perfectClears, 5, 'パーフェクト回数順の1位が正しい');
  assert.equal(bs.getSortedRanking('exp')[0].gainedExp, 999, '獲得EXP順の1位が正しい');
});

test('EigoBattleStats: 解放済み称号の単調増加（Lvダウンしても保持）', () => {
  const { EigoBattleStats: bs, EigoStorage: st } = createSandbox();
  st.addExp(st.LEVEL_THRESHOLDS[9]); // Lv.10 -> title index 2
  assert.equal(st.getLevelInfo().level, 10);
  bs.syncUnlockedTitles(st.getLevelInfo().level);
  assert.equal(bs.getState().unlockedTitleMaxIndex, 2);

  // HP 0 ペナルティで EXP -300 → Lv.7（title index 1）へ低下しても解放済みは 2 のまま
  st.deductExp(300);
  assert.ok(st.getLevelInfo().level < 10);
  bs.syncUnlockedTitles(st.getLevelInfo().level);
  assert.equal(bs.getState().unlockedTitleMaxIndex, 2);
});

test('EigoBattleStats: 異常データ耐性 ＆ クラウドスナップショット往復・戦績リセット連携', () => {
  const broken = {
    eigo_quest_battle_stats_v1: JSON.stringify({
      totals: {
        clearedFloors: -5,
        totalBattles: 'NaN',
        bestStreakBattles: Infinity,
        totalAnswered: 5,
        totalCorrect: 99,
      },
      unlockedTitleMaxIndex: 999,
      daily: {
        '2026-02-30': { a: 10, c: 5, f: 1 },
        'bad-key': { a: 10, c: 5, f: 1 },
        '2026-06-01': { a: 4, c: 99, f: -2 },
      },
      dungeons: {
        d001: { maxFloor: 9, clears: 2, firstAt: 1700000000000, firstLv: 99 },
        unknown_dungeon: { maxFloor: 3, clears: 5, firstAt: 1700000000000, firstLv: 10 },
      },
      bosses: {
        b_d001: { defeats: 3, firstAt: 1700000000000, firstLv: -4 },
        b_unknown: { defeats: 10, firstAt: 1700000000000, firstLv: 10 },
      },
      ranking: [
        { clearedFloors: 0, battles: 0, endReason: 'invalid' },
        { clearedFloors: 2, battles: 10, endReason: 'invalid', lastDungeonName: 'A'.repeat(60) },
      ],
    }),
  };
  const { EigoBattleStats: bs, EigoStorage: st } = createSandbox(broken);
  const s = bs.getState();

  assert.equal(s.totals.clearedFloors, 0);
  assert.equal(s.totals.totalBattles, 0);
  assert.equal(s.totals.bestStreakBattles, 0);
  assert.equal(s.totals.totalAnswered, 5);
  assert.equal(s.totals.totalCorrect, 5, 'totalCorrect <= totalAnswered にクランプ');
  assert.equal(s.unlockedTitleMaxIndex, 10, '称号インデックス上限 10 にクランプ');
  assert.deepEqual(Object.keys(s.daily), ['2026-06-01']);
  assert.equal(s.daily['2026-06-01'].c, 4, 'daily.c <= daily.a にクランプ');
  assert.equal(s.daily['2026-06-01'].f, 0);
  assert.deepEqual(Object.keys(s.dungeons), ['d001']);
  assert.equal(s.dungeons.d001.maxFloor, 3);
  assert.equal(s.dungeons.d001.firstLv, 50);
  assert.deepEqual(Object.keys(s.bosses), ['b_d001']);
  assert.equal(s.bosses.b_d001.firstLv, 1);
  assert.equal(s.ranking.length, 1, '空ランは除外');
  assert.equal(s.ranking[0].endReason, 'return');
  assert.equal(s.ranking[0].lastDungeonName.length, 40);

  // クラウドスナップショット往復 ＆ 戦績リセット（過去10回履歴は保持）
  st.recordResult('u1_s1::en_to_ja_sentence', true);
  const snap = st.exportCloudSnapshot();
  assert.ok(snap.battleStats && snap.battleStats.totals.totalAnswered === 5);

  st.resetBattleRecord();
  assert.equal(bs.getState().totals.totalAnswered, 0);
  assert.equal(bs.getState().ranking.length, 0);
  assert.equal(Object.keys(bs.getState().dungeons).length, 0);
  assert.deepEqual(Array.from(st.getHistory('u1_s1::en_to_ja_sentence')), [true], '過去10回履歴は保持');

  // 旧クラウドデータ（battleStats 無し・EXP Lv.10 相当）からの後方互換復元
  assert.equal(
    st.importCloudSnapshot({ exp: st.LEVEL_THRESHOLDS[9], hp: 10, items: {}, history: {} }),
    true
  );
  assert.equal(bs.getState().unlockedTitleMaxIndex, 2, '既存クラウドのLvから解放済み称号を補完');

  // battleStats 付きスナップショット復元
  assert.equal(st.importCloudSnapshot(snap), true);
  assert.equal(bs.getState().totals.totalAnswered, 5);
  assert.equal(st.hasLocalProgress(), true);
});

test('EigoBattleStats 回帰: タイムスタンプ上限(1e20)・perfectClears上限・有効1,095日抽出・override冪等性', () => {
  const { EigoBattleStats: bs } = createSandbox();
  const maxValidTs = Date.UTC(2100, 11, 31, 23, 59, 59);

  // 1. タイムスタンプ上限超え（1e20 等）で NaN を出力しないこと
  assert.equal(bs.formatJstDate(1e20), '—');
  assert.equal(bs.formatJstDateTime(1e20), '—');
  assert.equal(bs.formatJstDate(-1e20), '—');
  assert.equal(bs.formatJstDateTime(NaN), '—');
  assert.match(bs.getJstDateKey(1e20), /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(!bs.getJstDateKey(1e20).includes('NaN'));

  const sanitizedTs = bs.sanitizeBattleStats({
    dungeons: { d001: { maxFloor: 1, clears: 1, firstAt: 1e20, firstLv: 1 } },
    bosses: { b_d001: { defeats: 1, firstAt: 1e20, firstLv: 1 } },
    ranking: [{ clearedFloors: 2, battles: 5, perfectClears: 99, endedAt: 1e20 }],
    currentRun: { clearedFloors: 1, battles: 3, perfectClears: 10, startedAt: 1e20 },
  });
  assert.equal(sanitizedTs.dungeons.d001.firstAt, 0, '上限超え firstAt は 0 フォールバック');
  assert.equal(sanitizedTs.bosses.b_d001.firstAt, 0, '上限超え boss firstAt は 0 フォールバック');
  assert.ok(sanitizedTs.ranking[0].endedAt <= maxValidTs, '上限超え endedAt はフォールバック');
  assert.ok(!bs.formatJstDate(sanitizedTs.ranking[0].endedAt).includes('NaN'));

  // 2. perfectClears <= clearedFloors
  assert.equal(sanitizedTs.ranking[0].perfectClears, 2, 'ranking.perfectClears <= clearedFloors');
  assert.equal(sanitizedTs.currentRun.perfectClears, 1, 'currentRun.perfectClears <= clearedFloors');

  // 3. sanitizeDailyMap: 空・不正エントリ除外後に最新 1,095 件を抽出
  const rawDaily = {};
  const baseMs = Date.UTC(2023, 0, 1, 3, 0, 0);
  const dayMs = 24 * 60 * 60 * 1000;
  for (let i = 0; i < 1095; i += 1) {
    rawDaily[bs.getJstDateKey(baseMs + i * dayMs)] = { a: 1, c: 1, f: 0 };
  }
  for (let j = 0; j < 10; j += 1) {
    const emptyKey = bs.getJstDateKey(baseMs + (1095 + j) * dayMs);
    rawDaily[emptyKey] = j % 2 === 0 ? { a: 0, c: 0, f: 0 } : null;
  }
  const sanitizedDaily = bs.sanitizeBattleStats({ daily: rawDaily }).daily;
  const dailyKeys = Object.keys(sanitizedDaily).sort();
  assert.equal(dailyKeys.length, 1095, '空エントリが末尾にあっても有効1,095日を保持');
  assert.equal(dailyKeys[0], bs.getJstDateKey(baseMs), '最古の有効日が押し出されないこと');

  // 4. overrideLastAnswerToCorrect の冪等性
  const t1 = Date.UTC(2026, 6, 1, 3, 0, 0);
  const k1 = bs.getJstDateKey(t1);
  bs.recordAnswer(true, t1);
  bs.overrideLastAnswerToCorrect();
  assert.equal(bs.getState().totals.totalCorrect, 1, '正解後の override は加算しない');

  bs.recordAnswer(false, t1);
  bs.overrideLastAnswerToCorrect();
  bs.overrideLastAnswerToCorrect(); // 2回目の呼び出しは冪等（加算しない）
  const afterOverride = bs.getState();
  assert.equal(afterOverride.totals.totalAnswered, 2);
  assert.equal(afterOverride.totals.totalCorrect, 2, '不正解後の連続 override でも1回分のみ補正');
  assert.equal(afterOverride.daily[k1].c, 2, '日別正解数も二重加算されない');
  assert.equal(afterOverride.lastAnswerDateKey, null);
});

test('EigoCloudSync 回帰: Firestore フル上書き(merge無し) ＆ 旧クラウド互換比較', () => {
  function makeSyncThenable(val) {
    return {
      then(onFulfilled) {
        const next = typeof onFulfilled === 'function' ? onFulfilled(val) : val;
        return next && typeof next.then === 'function' ? next : makeSyncThenable(next);
      },
      catch() {
        return this;
      },
    };
  }

  function loadCloudSyncSandbox(initialStorage = {}) {
    const sb = createSandbox(initialStorage);
    sb.Promise = Promise;
    sb.setTimeout = setTimeout;
    sb.clearTimeout = clearTimeout;
    const code = fs.readFileSync(path.join(ROOT, 'js/cloud-sync.js'), 'utf8');
    vm.runInContext(code, sb, { filename: 'js/cloud-sync.js' });
    return sb;
  }

  // 1. pushNow() が docRef.set(snapshot) を { merge: true } なしで呼ぶこと
  const sb1 = loadCloudSyncSandbox();
  const setCalls = [];
  const mockSdk1 = {
    apps: [{}],
    initializeApp() {},
    auth() {
      return {
        onAuthStateChanged(cb) {
          cb({ uid: 'uid_full_overwrite' });
          return () => {};
        },
        signOut: () => makeSyncThenable(undefined),
      };
    },
    firestore() {
      return {
        collection: () => ({
          doc: () => ({
            collection: () => ({
              doc: () => ({
                get: () => makeSyncThenable({ exists: () => false, data: () => null }),
                set(...args) {
                  setCalls.push(args);
                  return makeSyncThenable(undefined);
                },
              }),
            }),
          }),
        }),
      };
    },
  };
  sb1.EigoCloudSync.init({
    firebaseSdk: mockSdk1,
    config: { apiKey: 'k', authDomain: 'd', projectId: 'p' },
  });
  assert.equal(setCalls.length, 1, '初回アップロードで docRef.set が呼ばれる');
  assert.equal(setCalls[0].length, 1, 'docRef.set は merge オプション無しの1引数フル上書き');
  assert.ok(setCalls[0][0] && setCalls[0][0].battleStats, 'snapshot に battleStats が含まれる');

  // 2. 旧クラウド（battleStats 無し・Lv.10相当EXP）とローカル（同EXP + 称号同期済み）で不要な競合が起きないこと
  const sb2 = loadCloudSyncSandbox();
  const lv10Exp = sb2.EigoStorage.LEVEL_THRESHOLDS[9];
  sb2.EigoStorage.addExp(lv10Exp);
  sb2.EigoBattleStats.syncUnlockedTitles(10, { suppressNotify: true });

  let conflictCalled = false;
  let appliedSource = null;
  const legacyCloudData = {
    schemaVersion: 1,
    playerName: null,
    exp: lv10Exp,
    hp: 10,
    items: sb2.EigoStorage.getItems(),
    history: {},
    flags: {},
    settings: null,
    autosave: null,
  };
  const mockSdk2 = {
    apps: [{}],
    initializeApp() {},
    auth() {
      return {
        onAuthStateChanged(cb) {
          cb({ uid: 'uid_legacy_cloud' });
          return () => {};
        },
        signOut: () => makeSyncThenable(undefined),
      };
    },
    firestore() {
      return {
        collection: () => ({
          doc: () => ({
            collection: () => ({
              doc: () => ({
                get: () => makeSyncThenable({ exists: () => true, data: () => legacyCloudData }),
                set: () => makeSyncThenable(undefined),
              }),
            }),
          }),
        }),
      };
    },
  };
  sb2.EigoCloudSync.init({
    firebaseSdk: mockSdk2,
    config: { apiKey: 'k', authDomain: 'd', projectId: 'p' },
    onConflict: () => {
      conflictCalled = true;
    },
    onDataApplied: (src) => {
      appliedSource = src;
    },
  });
  assert.equal(conflictCalled, false, '旧クラウドと同一進捗時は不要な競合ダイアログを出さない');
  assert.equal(appliedSource, 'cloud');
});


// ---------------------------------------------------------------------------
// 6. ダークモード・テーマ設定・同期除外テスト (EigoTheme / EigoStorage / Task #35)
// ---------------------------------------------------------------------------
console.log('\n[6] ダークモード・テーマ管理・クラウド同期除外（Task #35）');

function loadThemeSandbox({
  initialStorage = {},
  prefersDark = false,
  hasMatchMedia = true,
  throwOnStorage = false,
  throwOnMatchMedia = false,
} = {}) {
  const backing = createMockLocalStorage(initialStorage);
  let setItemCalls = 0;
  const localStorage = {
    getItem(k) {
      if (throwOnStorage) throw new Error('SecurityError');
      return backing.getItem(k);
    },
    setItem(k, v) {
      setItemCalls += 1;
      if (throwOnStorage) throw new Error('SecurityError');
      return backing.setItem(k, v);
    },
    removeItem(k) {
      if (throwOnStorage) throw new Error('SecurityError');
      return backing.removeItem(k);
    },
  };

  let matches = Boolean(prefersDark);
  const listeners = new Set();
  const metaState = { content: '#1B62D6' };
  const rootDataset = {};
  const sandbox = {
    console,
    Math,
    Date,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    Error,
    localStorage,
    document: {
      documentElement: { dataset: rootDataset },
      querySelector(sel) {
        if (sel === 'meta[name="theme-color"]') {
          return {
            setAttribute(name, val) {
              if (name === 'content') metaState.content = String(val);
            },
          };
        }
        return null;
      },
    },
  };

  if (hasMatchMedia) {
    sandbox.matchMedia = () => {
      if (throwOnMatchMedia) throw new Error('matchMedia error');
      return {
        get matches() {
          return matches;
        },
        addEventListener(type, fn) {
          if (type === 'change' && typeof fn === 'function') listeners.add(fn);
        },
        removeEventListener(type, fn) {
          if (type === 'change') listeners.delete(fn);
        },
      };
    };
  }

  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const code = fs.readFileSync(path.join(ROOT, 'js/theme-init.js'), 'utf8');
  vm.runInContext(code, sandbox, { filename: 'js/theme-init.js' });

  return {
    theme: sandbox.EigoTheme,
    rootDataset,
    metaState,
    getSetItemCalls: () => setItemCalls,
    emitOsDark(nextDark) {
      matches = Boolean(nextDark);
      listeners.forEach((fn) => fn({ matches }));
    },
  };
}

test('EigoTheme: 循環切替・OS設定追従・meta theme-color更新・読み取り専用', () => {
  const env = loadThemeSandbox({ prefersDark: true });
  assert.equal(env.theme.getMode(), 'system');
  assert.equal(env.theme.getEffectiveTheme(), 'dark');
  assert.equal(env.rootDataset.theme, 'dark');
  assert.equal(env.rootDataset.themeMode, 'system');
  assert.equal(env.metaState.content, '#0F172A');

  const autoInfo = env.theme.getToggleLabelInfo('system', 'dark');
  assert.equal(autoInfo.text, '🌓 自動');
  assert.ok(autoInfo.ariaLabel.includes('現在ダーク') && autoInfo.ariaLabel.includes('ダークに切替'));

  const seen = [];
  const unsub = env.theme.subscribe((payload) => seen.push(payload));

  // system 時は OS 変更に追従
  env.emitOsDark(false);
  assert.equal(env.theme.getEffectiveTheme(), 'light');
  assert.equal(env.rootDataset.theme, 'light');
  assert.equal(env.metaState.content, '#1B62D6');
  assert.equal(seen.length, 1);

  // system -> dark -> light -> system
  assert.equal(env.theme.cycleMode(), 'dark');
  assert.equal(env.rootDataset.theme, 'dark');
  assert.equal(env.metaState.content, '#0F172A');
  // dark 固定時は OS 変更に追従しない
  env.emitOsDark(false);
  assert.equal(env.theme.getEffectiveTheme(), 'dark');

  assert.equal(env.theme.cycleMode(), 'light');
  assert.equal(env.rootDataset.theme, 'light');
  assert.equal(env.metaState.content, '#1B62D6');
  env.emitOsDark(true);
  assert.equal(env.theme.getEffectiveTheme(), 'light');

  assert.equal(env.theme.cycleMode(), 'system');
  assert.equal(env.theme.getEffectiveTheme(), 'dark');
  assert.equal(env.metaState.content, '#0F172A');

  // VALID_MODES は破壊的変更不可のコピー
  env.theme.VALID_MODES.push('invalid');
  assert.equal(env.theme.normalizeMode('invalid'), 'system');

  unsub();
  assert.equal(env.getSetItemCalls(), 0, 'theme-init.js は localStorage へ書き込まない');
});

test('EigoTheme: 異常値・破損JSON・localStorage例外・matchMedia非対応でも安全フォールバック', () => {
  const badValues = [
    '{broken',
    JSON.stringify(['dark']),
    JSON.stringify({ theme: 'sepia' }),
    JSON.stringify({ theme: '<script>alert(1)</script>' }),
    JSON.stringify({ theme: 123 }),
    JSON.stringify({ theme: null }),
    JSON.stringify({ theme: { mode: 'dark' } }),
  ];
  for (const raw of badValues) {
    const env = loadThemeSandbox({
      initialStorage: { eigo_quest_settings_v1: raw },
      prefersDark: false,
    });
    assert.equal(env.theme.getMode(), 'system');
    assert.equal(env.theme.getEffectiveTheme(), 'light');
    assert.equal(env.metaState.content, '#1B62D6');
  }

  const throwStorageEnv = loadThemeSandbox({ throwOnStorage: true, prefersDark: true });
  assert.equal(throwStorageEnv.theme.getMode(), 'system');
  assert.equal(throwStorageEnv.theme.getEffectiveTheme(), 'dark');

  const noMqlEnv = loadThemeSandbox({ hasMatchMedia: false });
  assert.equal(noMqlEnv.theme.getSystemTheme(), 'light');
  assert.equal(noMqlEnv.theme.getEffectiveTheme(), 'light');

  const throwMqlEnv = loadThemeSandbox({ throwOnMatchMedia: true });
  assert.equal(throwMqlEnv.theme.getSystemTheme(), 'light');
  assert.equal(throwMqlEnv.theme.getEffectiveTheme(), 'light');
});

test('EigoStorage: theme のクラウド除外・ローカル保持・初回変更誤発火防止・リセット維持', () => {
  const initialSettings = {
    selectedChapterIds: ['unit1'],
    studyMode: 'normal',
    soundEnabled: false,
    theme: 'dark',
  };
  const { EigoStorage: st } = createSandbox({
    eigo_quest_settings_v1: JSON.stringify(initialSettings),
  });

  const changedReasons = [];
  st.onChange((reason) => changedReasons.push(reason));

  // loadSettings() が lastCloudSettingsJson を初期シードするため、直後の theme / sound のみ変更は非発火
  const loaded = st.loadSettings();
  assert.equal(loaded.theme, 'dark');
  st.saveSettings({ ...loaded, theme: 'light' });
  st.saveSettings({ ...loaded, theme: 'light', soundEnabled: true });
  assert.equal(changedReasons.length, 0, 'theme / soundEnabled のみの初回変更で onChange 発火しない');

  // 出題設定変更時は onChange 発火
  st.saveSettings({ ...loaded, theme: 'dark', soundEnabled: false, studyMode: 'weak' });
  assert.deepEqual(changedReasons, ['settings']);

  // exportCloudSnapshot() で soundEnabled と theme が除外される
  const exported = st.exportCloudSnapshot();
  assert.equal(Object.prototype.hasOwnProperty.call(exported.settings, 'soundEnabled'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(exported.settings, 'theme'), false);
  assert.equal(exported.settings.studyMode, 'weak');

  // importCloudSnapshot() でクラウドの theme / soundEnabled を無視し端末ローカルを保持
  assert.equal(
    st.importCloudSnapshot({
      exp: 100,
      hp: 10,
      items: {},
      history: {},
      settings: {
        selectedChapterIds: ['unit2'],
        studyMode: 'normal',
        soundEnabled: true,
        theme: 'light',
      },
    }),
    true
  );
  const afterImport = st.loadSettings();
  assert.equal(afterImport.studyMode, 'normal');
  assert.equal(afterImport.soundEnabled, false, 'ローカル soundEnabled を保持');
  assert.equal(afterImport.theme, 'dark', 'ローカル theme を保持');

  // 旧クラウドスナップショット（settings なし）でもローカル theme を保持
  assert.equal(st.importCloudSnapshot({ exp: 120, hp: 10, items: {}, history: {} }), true);
  assert.equal(st.loadSettings().theme, 'dark');

  // リセット操作後も theme を維持
  st.resetBattleRecord();
  st.clearAllHistory();
  assert.equal(st.loadSettings().theme, 'dark');

  // 配列 settings のクラウド異常データは無視され、不正ローカル theme は引き継がない
  const sbInvalid = createSandbox({
    eigo_quest_settings_v1: JSON.stringify({ selectedChapterIds: ['unit1'], theme: 'sepia' }),
  });
  sbInvalid.EigoStorage.importCloudSnapshot({
    settings: { selectedChapterIds: ['unit2'], theme: 'dark' },
  });
  assert.equal(sbInvalid.EigoStorage.loadSettings().theme, undefined, '不正ローカル・クラウド双方の theme を残さない');
  sbInvalid.EigoStorage.importCloudSnapshot({ settings: ['bad'] });
  assert.deepEqual(Array.from(sbInvalid.EigoStorage.loadSettings().selectedChapterIds), ['unit2']);
});

test('EigoStorage: exportCloudSnapshot() 経由の初期シードでも初回 theme のみ変更が非発火', () => {
  const { EigoStorage: st } = createSandbox({
    eigo_quest_settings_v1: JSON.stringify({
      selectedChapterIds: ['unit1'],
      soundEnabled: true,
      theme: 'system',
    }),
  });
  const changed = [];
  st.onChange((reason) => changed.push(reason));
  const snap = st.exportCloudSnapshot();
  assert.equal(Object.prototype.hasOwnProperty.call(snap.settings, 'theme'), false);
  st.saveSettings({
    selectedChapterIds: ['unit1'],
    soundEnabled: false,
    theme: 'dark',
  });
  assert.equal(changed.length, 0);
});

test('EigoStorage: 設定比較のキー順非依存とプロトタイプ汚染キー除外', () => {
  const polluted = JSON.parse(
    '{"studyMode":"normal","selectedChapterIds":["unit1"],"theme":"light","__proto__":{"polluted":true},"constructor":{"bad":1},"prototype":{"bad":2}}'
  );
  const { EigoStorage: st } = createSandbox({
    eigo_quest_settings_v1: JSON.stringify(polluted),
  });
  const changed = [];
  st.onChange((reason) => changed.push(reason));

  // 初回ロードで正規化シード後、別キー順かつ危険キーなしでも onChange 非発火
  st.loadSettings();
  st.saveSettings({
    theme: 'dark',
    selectedChapterIds: ['unit1'],
    studyMode: 'normal',
  });
  assert.equal(changed.length, 0, 'キー順違い・危険キー有無のみでは onChange 発火しない');

  // 危険キーを含めて保存しても onChange 非発火＆エクスポートに混入しない
  st.saveSettings(
    JSON.parse('{"selectedChapterIds":["unit1"],"studyMode":"normal","__proto__":{"polluted":true},"constructor":{"bad":1},"prototype":{"bad":2}}')
  );
  assert.equal(changed.length, 0, '危険キー追加のみでは onChange 発火しない');

  const snap = st.exportCloudSnapshot();
  assert.equal(Object.prototype.hasOwnProperty.call(snap.settings, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(snap.settings, 'constructor'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(snap.settings, 'prototype'), false);
  assert.equal(({}).polluted, undefined);

  // importCloudSnapshot でも危険キーをローカル設定へ持ち込まない
  const cloudSettings = JSON.parse(
    '{"studyMode":"weak","selectedChapterIds":["unit2"],"__proto__":{"polluted":true},"constructor":{"bad":1},"prototype":{"bad":2}}'
  );
  st.importCloudSnapshot({ settings: cloudSettings });
  const after = st.loadSettings();
  assert.equal(after.studyMode, 'weak');
  assert.equal(Object.prototype.hasOwnProperty.call(after, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(after, 'constructor'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(after, 'prototype'), false);
  assert.equal(({}).polluted, undefined);
});

// ---------------------------------------------------------------------------
// 7. 文章問題の4択対称差分ヘルパー (Task #36)
// ---------------------------------------------------------------------------
console.log('\n[7] 文章問題4択対称差分ヘルパー（Task #36）');

test('computeChoiceDiffSegments: EN/JA トークン分割の可逆性（空白・短縮形・句読点・サロゲートペア）', () => {
  const { EigoGrading: g } = createSandbox();

  const enSamples = [
    "I don't know Emma.",
    "Isn’t   that   Mr. Smith's bag?!",
    'She plays tennis,  and  he swims.',
    '',
  ];
  for (const text of enSamples) {
    const tokens = g.tokenizeForChoiceDiff(text, 'en');
    assert.equal(tokens.join(''), text, `EN トークン分割が可逆であること: "${text}"`);
  }
  const contractionTokens = g.tokenizeForChoiceDiff("I don't know.", 'en');
  assert.ok(contractionTokens.includes("don't"), "短縮形 don't が単語単位で保持されること");

  const jaSamples = ['私はケンです。', '絵文字😀と　全角スペース。', ''];
  for (const text of jaSamples) {
    const tokens = g.tokenizeForChoiceDiff(text, 'ja');
    assert.equal(tokens.join(''), text, `JA トークン分割が可逆であること: "${text}"`);
  }
  assert.ok(g.tokenizeForChoiceDiff('A😀B', 'ja').includes('😀'), 'サロゲートペアを破壊しないこと');
});

test('computeChoiceDiffSegments: 4択全24順列で結果が完全一致（答え漏れなし）', () => {
  const { EigoGrading: g } = createSandbox();
  const base = [
    'Do you play tennis?',
    'Does he play tennis?',
    'Did you play tennis?',
    'Will you play tennis?',
  ];

  function permute(arr) {
    if (arr.length <= 1) return [arr];
    const out = [];
    for (let i = 0; i < arr.length; i += 1) {
      const rest = arr.slice(0, i).concat(arr.slice(i + 1));
      for (const p of permute(rest)) {
        out.push([arr[i]].concat(p));
      }
    }
    return out;
  }

  const perms = permute(base);
  assert.equal(perms.length, 24);

  const mapByText = (choices, segList) => {
    const m = {};
    choices.forEach((c, idx) => {
      m[c] = segList[idx];
    });
    return m;
  };

  const baselineSegs = g.computeChoiceDiffSegments(base, 'en');
  assert.ok(Array.isArray(baselineSegs), '共通率50%以上なら差分配列が返る');
  const expectedMap = mapByText(base, baselineSegs);

  // 元テキストが欠落なく復元され、差分のみフラグされる
  base.forEach((text) => {
    assert.equal(expectedMap[text].map((s) => s.text).join(''), text);
  });
  const toPlain = (v) => JSON.parse(JSON.stringify(v));
  const doDiffs = expectedMap['Do you play tennis?'].filter((s) => s.isDiff).map((s) => s.text);
  assert.deepEqual(toPlain(doDiffs), ['Do', 'you']);
  const doesDiffs = expectedMap['Does he play tennis?'].filter((s) => s.isDiff).map((s) => s.text);
  assert.deepEqual(toPlain(doesDiffs), ['Does', 'he']);

  for (const perm of perms) {
    const res = g.computeChoiceDiffSegments(perm, 'en');
    assert.deepEqual(toPlain(mapByText(perm, res)), toPlain(expectedMap), '順列が変わっても差分結果は100%同一');
  }
});

test('computeChoiceDiffSegments: 共通率 0.5 境界・異常系・重複・250トークン超ガード・実データスモーク', () => {
  const { EigoGrading: g, EigoQuestionBank: bank } = createSandbox();
  const chapters = bank.getChapters();
  const toPlain = (v) => JSON.parse(JSON.stringify(v));

  // 共通率ちょうど 0.5（長さ2のうち共通1）→ 下線あり
  const exactHalf = g.computeChoiceDiffSegments(['ab', 'ac'], 'ja');
  assert.ok(Array.isArray(exactHalf), '共通率 50% ちょうどは下線あり');
  assert.deepEqual(toPlain(exactHalf[0]), [
    { text: 'a', isDiff: false },
    { text: 'b', isDiff: true },
  ]);

  // 共通率 0.4（長さ5のうち共通2）→ null（下線なし）
  const belowHalf = g.computeChoiceDiffSegments(['abxxx', 'abyyy'], 'ja');
  assert.equal(belowHalf, null, '共通率 50% 未満は null');

  // 2〜3択・全同一・重複・空文字・非配列
  assert.equal(g.computeChoiceDiffSegments(null, 'en'), null);
  assert.equal(g.computeChoiceDiffSegments(['only one'], 'en'), null);
  assert.equal(g.computeChoiceDiffSegments(['same', 'same'], 'ja'), null);
  assert.equal(g.computeChoiceDiffSegments(['', ''], 'ja'), null);
  const dupRes = g.computeChoiceDiffSegments(['私はケンです。', '私はケンです。', '私はケンでした。'], 'ja');
  assert.ok(Array.isArray(dupRes));
  assert.equal(dupRes.length, 3);
  assert.ok(dupRes[0].some((s) => s.isDiff && s.text === 'す'));
  assert.ok(dupRes[2].some((s) => s.isDiff && s.text === 'した'));

  // 250トークン超の長文でも LCS セル上限ガード（40000）で例外なく高速処理
  const longPrefix = Array.from({ length: 130 }, (_, i) => `p${i}`).join(' ');
  const longMidA = Array.from({ length: 210 }, (_, i) => `a${i}`).join(' ');
  const longMidB = Array.from({ length: 210 }, (_, i) => `b${i}`).join(' ');
  const longSuffix = Array.from({ length: 130 }, (_, i) => `s${i}`).join(' ');
  const longRes = g.computeChoiceDiffSegments(
    [`${longPrefix} ${longMidA} ${longSuffix}`, `${longPrefix} ${longMidB} ${longSuffix}`],
    'en'
  );
  assert.ok(Array.isArray(longRes));
  assert.ok(longRes[0].some((s) => s.isDiff));

  // 本番データ data/questions-bundle.js の文章問題スモーク
  const pool = g.buildQuestionPool(
    chapters,
    chapters.map((c) => c.id),
    ['en_to_ja_sentence', 'ja_to_en_sentence']
  );
  assert.ok(pool.length > 0);
  for (const q of pool.slice(0, 12)) {
    const choices = g.generateChoices(q, chapters, chapters.map((c) => c.id));
    const segs = g.computeChoiceDiffSegments(choices, q.pattern.answerLang);
    if (segs !== null) {
      assert.equal(segs.length, choices.length);
      choices.forEach((c, idx) => {
        assert.equal(segs[idx].map((s) => s.text).join(''), c);
      });
    }
  }
});

// ---------------------------------------------------------------------------
// 8. フラグ3段階化（4状態 0..3）・B案移行・同期・絞り込み (Task #39)
// ---------------------------------------------------------------------------
console.log('\n[8] フラグ3段階化・B案移行・クラウド同期・絞り込み（Task #39）');

test('EigoStorage フラグ4状態: normalizeFlagLevel / B案移行 / 0保持 / 危険キー・配列除外', () => {
  const { EigoStorage: st } = createSandbox({
    eigo_quest_flags_v1:
      '{"legacyTrue":true,"legacyFalse":false,"kept0":0,"kept1":1,"kept2":2,"kept3":3,"badStr":"0","badNum":4,"neg":-1,"flt":1.5,"nil":null,"__proto__":0,"constructor":1,"prototype":2}',
  });

  assert.equal(st.DEFAULT_FLAG_LEVEL, 3);
  assert.deepEqual(Array.from(st.FLAG_LEVELS), [0, 1, 2, 3]);

  // normalizeFlagLevel 単体
  assert.equal(st.normalizeFlagLevel(0), 0);
  assert.equal(st.normalizeFlagLevel(1), 1);
  assert.equal(st.normalizeFlagLevel(2), 2);
  assert.equal(st.normalizeFlagLevel(3), 3);
  for (const bad of [true, false, undefined, null, NaN, -1, 4, 1.5, '0', {}]) {
    assert.equal(st.normalizeFlagLevel(bad), 3, `不正値 ${String(bad)} は 3 へフォールバック`);
  }

  // B案移行と数値保持
  assert.equal(st.getFlagLevel('unset_key'), 3);
  assert.equal(st.getFlagLevel('legacyTrue'), 3);
  assert.equal(st.getFlagLevel('legacyFalse'), 3);
  assert.equal(st.getFlagLevel('kept0'), 0);
  assert.equal(st.getFlagLevel('kept1'), 1);
  assert.equal(st.getFlagLevel('kept2'), 2);
  assert.equal(st.getFlagLevel('kept3'), 3);
  assert.equal(st.getFlagLevel('badStr'), 3);
  assert.equal(st.getFlagLevel('badNum'), 3);
  assert.equal(st.getFlagLevel('neg'), 3);
  assert.equal(st.getFlagLevel('flt'), 3);
  assert.equal(st.getFlagLevel('nil'), 3);

  // 危険キー拒否＆汚染なし
  assert.equal(st.getFlagLevel('__proto__'), 3);
  assert.equal(st.getFlagLevel('constructor'), 3);
  assert.equal(st.getFlagLevel('prototype'), 3);
  assert.equal(st.setFlagLevel('__proto__', 0), 3);
  assert.equal(st.toggleFlagLevel('constructor', 1), 3);

  // 配列 JSON 破損
  const sbArr = createSandbox({ eigo_quest_flags_v1: '[1,2,0]' });
  assert.equal(sbArr.EigoStorage.getFlagLevel('0'), 3, '配列 JSON は空マップ扱い');
  assert.equal(Object.prototype.hasOwnProperty.call(sbArr.EigoStorage.exportCloudSnapshot().flags, '0'), false);
});

test('EigoStorage フラグ操作: toggleFlagLevel / リロード後0保持 / 既存API互換 / リセット保持', () => {
  const sb = createSandbox();
  const st = sb.EigoStorage;

  assert.equal(st.getFlagLevel('q1'), 3);
  assert.equal(st.toggleFlagLevel('q1', 1), 1, '3 -> 1');
  assert.equal(st.toggleFlagLevel('q1', 1), 0, '1 -> 1 -> 0');
  assert.equal(st.toggleFlagLevel('q1', 2), 2, '0 -> 2');
  assert.equal(st.toggleFlagLevel('q1', 2), 0, '2 -> 2 -> 0');
  assert.equal(st.toggleFlagLevel('q1', 3), 3, '0 -> 3');
  assert.equal(st.toggleFlagLevel('q1', 3), 0, '3 -> 3 -> 0');
  assert.equal(st.toggleFlagLevel('q1', 1), 1);
  assert.equal(st.toggleFlagLevel('q1', 3), 3, '1 -> 3');
  assert.equal(st.toggleFlagLevel('q1', 0), 0);

  // リロード（別サンドボックス）で 0 が 3 に再上書きされないこと
  const rawFlags = sb.localStorage.getItem('eigo_quest_flags_v1');
  const sbReloaded = createSandbox({ eigo_quest_flags_v1: rawFlags });
  assert.equal(sbReloaded.EigoStorage.getFlagLevel('q1'), 0, 'リロード後も 0 を維持');
  assert.equal(sbReloaded.EigoStorage.isFlagged('q1'), false);

  // 既存 API 互換
  assert.equal(st.setFlag('q2', false), false);
  assert.equal(st.getFlagLevel('q2'), 0);
  assert.equal(st.isFlagged('q2'), false);
  assert.equal(st.toggleFlag('q2'), true);
  assert.equal(st.getFlagLevel('q2'), 3);
  assert.equal(st.isFlagged('q2'), true);

  // 履歴・戦績リセットでフラグが消えない
  st.setFlagLevel('keep_zero', 0);
  st.setFlagLevel('keep_one', 1);
  st.clearAllHistory();
  st.resetBattleRecord();
  assert.equal(st.getFlagLevel('keep_zero'), 0);
  assert.equal(st.getFlagLevel('keep_one'), 1);
});

test('EigoStorage フラグ同期: export/importCloudSnapshot・includedFlagLevels・matchesFlagFilter', () => {
  const { EigoStorage: st } = createSandbox();
  st.setFlagLevel('k0', 0);
  st.setFlagLevel('k1', 1);
  st.setFlagLevel('k2', 2);
  st.setFlagLevel('k3', 3);
  st.saveSettings({
    selectedChapterIds: ['unit1'],
    includedFlagLevels: [0, 2],
    soundEnabled: false,
    theme: 'dark',
  });

  const toPlain = (v) => JSON.parse(JSON.stringify(v));
  const snap = st.exportCloudSnapshot();
  assert.deepEqual(toPlain(snap.flags), { k0: 0, k1: 1, k2: 2, k3: 3 });
  assert.deepEqual(toPlain(snap.settings.includedFlagLevels), [0, 2]);
  assert.equal(Object.prototype.hasOwnProperty.call(snap.settings, 'theme'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(snap.settings, 'soundEnabled'), false);

  // 別端末 import: 数値保持 + 旧 boolean 3 移行 + 危険キー除外
  const { EigoStorage: st2 } = createSandbox();
  st2.importCloudSnapshot({
    flags: JSON.parse('{"k0":0,"k1":1,"k2":2,"oldT":true,"oldF":false,"__proto__":0,"constructor":2}'),
    settings: { includedFlagLevels: [3, 1, 1], studyMode: 'weak' },
  });
  assert.equal(st2.getFlagLevel('k0'), 0);
  assert.equal(st2.getFlagLevel('k1'), 1);
  assert.equal(st2.getFlagLevel('k2'), 2);
  assert.equal(st2.getFlagLevel('oldT'), 3);
  assert.equal(st2.getFlagLevel('oldF'), 3);
  assert.deepEqual(toPlain(st2.loadSettings().includedFlagLevels), [1, 3]);

  // 配列 flags は空へサニタイズ
  st2.importCloudSnapshot({ flags: [0, 1, 2], settings: { includedFlagLevels: [] } });
  assert.deepEqual(toPlain(st2.loadSettings().includedFlagLevels), [], '意図的な全OFF [] を保持');

  // normalizeIncludedFlagLevels 全パターン
  assert.deepEqual(toPlain(st.normalizeIncludedFlagLevels(null)), [0, 1, 2, 3]);
  assert.deepEqual(toPlain(st.normalizeIncludedFlagLevels({})), [0, 1, 2, 3]);
  assert.deepEqual(toPlain(st.normalizeIncludedFlagLevels({ includedFlagLevels: [] })), []);
  assert.deepEqual(toPlain(st.normalizeIncludedFlagLevels({ includedFlagLevels: 'bad' })), [0, 1, 2, 3]);
  assert.deepEqual(toPlain(st.normalizeIncludedFlagLevels({ includedFlagLevels: [99, -1, '1'] })), [0, 1, 2, 3]);
  assert.deepEqual(toPlain(st.normalizeIncludedFlagLevels({ includedFlagLevels: [2, 2, 0, 99] })), [0, 2]);
  assert.deepEqual(toPlain(st.normalizeIncludedFlagLevels({ includeFlagged: true, includeUnflagged: true })), [0, 1, 2, 3]);
  assert.deepEqual(toPlain(st.normalizeIncludedFlagLevels({ includeFlagged: true, includeUnflagged: false })), [1, 2, 3]);
  assert.deepEqual(toPlain(st.normalizeIncludedFlagLevels({ includeFlagged: false, includeUnflagged: true })), [0]);
  assert.deepEqual(toPlain(st.normalizeIncludedFlagLevels({ includeFlagged: false, includeUnflagged: false })), []);

  // matchesFlagFilter
  assert.equal(st.matchesFlagFilter(0, 'all'), true);
  assert.equal(st.matchesFlagFilter(0, '0'), true);
  assert.equal(st.matchesFlagFilter(1, '0'), false);
  assert.equal(st.matchesFlagFilter(1, '1'), true);
  assert.equal(st.matchesFlagFilter(2, '2'), true);
  assert.equal(st.matchesFlagFilter(3, '3'), true);
  assert.equal(st.matchesFlagFilter(0, 'any'), false);
  assert.equal(st.matchesFlagFilter(1, 'any'), true);
  assert.equal(st.matchesFlagFilter(3, 'any'), true);
  assert.equal(st.matchesFlagFilter(2, 'flagged'), true);
  assert.equal(st.matchesFlagFilter(0, 'unflagged'), true);
  assert.equal(st.matchesFlagFilter(1, 'unflagged'), false);
});

async function asyncTest(name, fn) {
  try {
    await fn();
    passCount += 1;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    failCount += 1;
    console.error(`  [FAIL] ${name}`);
    console.error(`         ${err.message}`);
  }
}

function loadCloudAndRankingSandbox(initialStorage = {}, options = {}) {
  const sb = createSandbox(initialStorage);
  sb.Promise = Promise;
  sb.setTimeout = setTimeout;
  sb.clearTimeout = clearTimeout;
  sb.TextEncoder = TextEncoder;
  sb.Uint8Array = Uint8Array;
  sb.crypto = options.noCrypto ? undefined : globalThis.crypto;
  if (options.navigator) {
    sb.navigator = options.navigator;
  }
  const eventListeners = new Map();
  sb.addEventListener = (type, fn) => {
    if (!eventListeners.has(type)) eventListeners.set(type, new Set());
    eventListeners.get(type).add(fn);
  };
  sb.removeEventListener = (type, fn) => {
    if (eventListeners.has(type)) eventListeners.get(type).delete(fn);
  };
  sb.dispatchEvent = (type) => {
    const set = eventListeners.get(type);
    if (!set) return;
    for (const fn of Array.from(set)) fn({ type });
  };
  const cloudCode = fs.readFileSync(path.join(ROOT, 'js/cloud-sync.js'), 'utf8');
  vm.runInContext(cloudCode, sb, { filename: 'js/cloud-sync.js' });
  const rankingCode = fs.readFileSync(path.join(ROOT, 'js/ranking.js'), 'utf8');
  vm.runInContext(rankingCode, sb, { filename: 'js/ranking.js' });
  return sb;
}

// ---------------------------------------------------------------------------
// 9. 全プレイヤーランキング（Task #33）
// ---------------------------------------------------------------------------
console.log('\n[9] 全プレイヤーランキング（Task #33）');

test('EigoStorage: rankingKey 生成・検証・スナップショット往復・破損フォールバック', () => {
  const { EigoStorage: st } = createSandbox({
    eigo_quest_ranking_key_v1: 'bad!short',
  });
  assert.equal(st.getRankingKey(), '', '不正な rankingKey は空文字へフォールバック');
  assert.equal(st.isValidRankingKey('abc'), false);
  assert.equal(st.isValidRankingKey('a'.repeat(32)), true);

  const key = st.ensureRankingKey();
  assert.equal(st.isValidRankingKey(key), true, 'ensureRankingKey は有効なランダムIDを生成');
  assert.equal(st.ensureRankingKey(), key, '再呼び出し時は同一キーを維持');

  const snap = st.exportCloudSnapshot();
  assert.equal(snap.rankingKey, key, 'exportCloudSnapshot に rankingKey が含まれる');

  // 別端末で復元
  const { EigoStorage: st2 } = createSandbox();
  st2.importCloudSnapshot(snap);
  assert.equal(st2.getRankingKey(), key, 'importCloudSnapshot で rankingKey が復元される');

  // 旧クラウド（rankingKey無し）をインポートしてもローカル有効キーを維持
  st2.importCloudSnapshot({ playerName: 'Alice', exp: 50 });
  assert.equal(st2.getRankingKey(), key, '旧クラウドで既存 rankingKey が消えない');

  st2.clearRankingKey();
  assert.equal(st2.getRankingKey(), '', 'clearRankingKey でローカルのキーのみ消去');
});

test('EigoRanking: buildOwnRankingPayload / sanitizeRankingEntry / 5軸タイブレーク比較', () => {
  const sb = loadCloudAndRankingSandbox();
  const st = sb.EigoStorage;
  const bs = sb.EigoBattleStats;
  const rk = sb.EigoRanking;

  let signedIn = false;
  rk.init({
    getAuthState: () => ({ signedIn, user: signedIn ? { uid: 'uid_secret_123' } : null }),
    getServerTimestamp: () => 'SERVER_TS',
  });

  // ゲスト・名前未設定は参加不可
  assert.equal(rk.buildOwnRankingPayload(), null, '未ログインは null');
  signedIn = true;
  assert.equal(rk.buildOwnRankingPayload(), null, '名前未設定は null');

  st.setPlayerName('Hero1');
  st.addExp(st.LEVEL_THRESHOLDS[9]); // Lv.10 -> titleIndex 2
  for (let i = 0; i < 10; i += 1) {
    bs.recordBattle({ dungeon: { id: 'd01', name: '洞窟' }, floorLabel: '地下1階' });
  }
  bs.recordBossDefeat('b_d01', 'd01', 10);
  bs.recordFloorClear({
    dungeonId: 'd01',
    dungeonName: '洞窟',
    floorNum: 1,
    floorLabel: '地下1階',
    isPerfect: true,
    playerLevel: 10,
  });

  const payload = rk.buildOwnRankingPayload();
  assert.ok(payload, 'ログイン＋名前設定済みでペイロード生成');
  const keys = Object.keys(payload).sort();
  assert.deepEqual(keys, [
    'battles',
    'bossDefeats',
    'clearedFloors',
    'exp',
    'level',
    'perfectClears',
    'playerName',
    'titleIndex',
    'updatedAt',
  ], '許可9フィールドのみ（UID・個人情報なし）');
  assert.equal(payload.playerName, 'Hero1');
  assert.equal(payload.level, 10);
  assert.equal(payload.titleIndex, 2);
  assert.equal(payload.clearedFloors, 1);
  assert.equal(payload.battles, 10);
  assert.equal(payload.bossDefeats, 1);
  assert.equal(payload.perfectClears, 1);
  assert.equal(payload.updatedAt, 'SERVER_TS');

  // sanitizeRankingEntry 異常データ・XSS・称号ローカル参照
  const san = rk.sanitizeRankingEntry('rk_1234567890abcdef', {
    playerName: '<img src=x>',
    level: 999,
    titleIndex: 99,
    title: '偽装称号',
    clearedFloors: 5,
    battles: -10,
    bossDefeats: NaN,
    perfectClears: 100,
    exp: Infinity,
    updatedAt: { seconds: 1700000000 },
  });
  assert.equal(san.level, 50, 'level 上限 50');
  assert.equal(san.titleIndex, 10, 'titleIndex 上限 10');
  assert.equal(san.title, st.LEVEL_TITLES[10], '称号はローカル LEVEL_TITLES から解決');
  assert.equal(san.battles, 0, '負数は 0 にクランプ');
  assert.equal(san.bossDefeats, 0, 'NaN は 0 にクランプ');
  assert.equal(san.perfectClears, 5, 'perfectClears は clearedFloors 以下にクランプ');
  assert.equal(san.exp, 0, 'Infinity は 0 にクランプ');
  assert.equal(san.playerName, '<img src=x>', 'サニタイズ後も生テキスト保持（描画時 escapeHtml）');

  // タイブレーク: clearedFloors 同率 → battles 降順 → updatedAtMs 昇順
  const e1 = rk.sanitizeRankingEntry('rk_a', { playerName: 'A', clearedFloors: 10, battles: 50, exp: 100, updatedAt: 2000 });
  const e2 = rk.sanitizeRankingEntry('rk_b', { playerName: 'B', clearedFloors: 10, battles: 80, exp: 100, updatedAt: 3000 });
  const e3 = rk.sanitizeRankingEntry('rk_c', { playerName: 'C', clearedFloors: 10, battles: 80, exp: 100, updatedAt: 1000 });
  const sorted = [e1, e2, e3].sort((a, b) => rk.compareGlobalEntries(a, b, 'floors'));
  assert.deepEqual(sorted.map((e) => e.playerName), ['C', 'B', 'A'], '主軸→副次軸→先着順でタイブレーク');
});

await asyncTest('EigoRanking: 60秒キャッシュ・forceRefresh・書き込み順序保証・戦績リセット削除', async () => {
  const sb = loadCloudAndRankingSandbox();
  const st = sb.EigoStorage;
  const rk = sb.EigoRanking;
  st.setPlayerName('RankHero');

  let clock = 100000;
  let queryCalls = 0;
  const ops = [];
  const mockDocs = [
    { id: 'rk_other_1234567890', data: () => ({ playerName: 'Other', level: 5, titleIndex: 1, clearedFloors: 12, battles: 120, bossDefeats: 4, perfectClears: 2, exp: 300, updatedAt: 500 }) },
  ];
  const mockDb = {
    collection(col) {
      assert.equal(col, 'rankings');
      return {
        orderBy() {
          return {
            limit() {
              return {
                get: async () => {
                  queryCalls += 1;
                  return { docs: mockDocs };
                },
              };
            },
          };
        },
        doc(id) {
          return {
            set: async (data) => {
              ops.push({ type: 'ranking_set', id, data });
            },
            delete: async () => {
              ops.push({ type: 'ranking_delete', id });
            },
          };
        },
      };
    },
  };

  rk.init({
    getFirestore: () => mockDb,
    getAuthState: () => ({ signedIn: true, user: { uid: 'u1' } }),
    getServerTimestamp: () => 'TS',
    ensureProfileSynced: async () => {
      st.ensureRankingKey();
      ops.push({ type: 'profile_sync' });
      return true;
    },
    now: () => clock,
  });

  // キャッシュヒット・期限切れ・forceRefresh
  const r1 = await rk.fetchRanking('floors');
  assert.equal(r1.ok, true);
  assert.equal(r1.fromCache, false);
  assert.equal(queryCalls, 1);

  clock += 30000; // 30秒後 → キャッシュヒット
  const r2 = await rk.fetchRanking('floors');
  assert.equal(r2.fromCache, true);
  assert.equal(queryCalls, 1);

  clock += 35000; // 65秒後 → 期限切れで再取得
  const r3 = await rk.fetchRanking('floors');
  assert.equal(r3.fromCache, false);
  assert.equal(queryCalls, 2);

  const r4 = await rk.fetchRanking('floors', { forceRefresh: true });
  assert.equal(r4.fromCache, false);
  assert.equal(queryCalls, 3);

  // publishOwnRanking: profile_sync → ranking_set の順序保証 & キャッシュ無効化
  const pubRes = await rk.publishOwnRanking();
  assert.equal(pubRes.ok, true);
  assert.deepEqual(ops.map((o) => o.type), ['profile_sync', 'ranking_set'], 'profile同期後にrankingsへ書込');
  const r5 = await rk.fetchRanking('floors');
  assert.equal(r5.fromCache, false, 'publish後はキャッシュ無効化');

  // deleteOwnRanking（戦績リセット時）
  const delRes = await rk.deleteOwnRanking();
  assert.equal(delRes.ok, true);
  assert.equal(ops[ops.length - 1].type, 'ranking_delete');
});

// ---------------------------------------------------------------------------
// 10. クラウド同期設定・主人公名一意制約（Task #34）
// ---------------------------------------------------------------------------
console.log('\n[10] クラウド同期設定・主人公名一意制約（Task #34）');

test('EigoStorage: 主人公名サニタイズ・前後空白のみ除去・NG/予約名拒否・例外変更と再ロック', () => {
  const { EigoStorage: st } = createSandbox();

  // 前後 ASCII/全角スペース除去、大小文字・全半角・途中スペースは保持
  assert.equal(st.sanitizePlayerName('  Ken  '), 'Ken');
  assert.equal(st.sanitizePlayerName('　Ken　'), 'Ken');
  assert.equal(st.sanitizePlayerName('K e n'), 'K e n');
  assert.equal(st.sanitizePlayerName('Ｋｅｎ'), 'Ｋｅｎ');
  assert.equal(st.sanitizePlayerName('ke\u200Bn\u0007'), 'ken', '制御文字・ゼロ幅文字を除去');

  // validatePlayerName 境界・拒否
  assert.equal(st.validatePlayerName('   ').reason, 'empty');
  assert.equal(st.validatePlayerName('\u200B\uFEFF').reason, 'empty');
  assert.equal(st.validatePlayerName('Hero12345678').ok, true, '12文字ちょうどはOK');
  assert.equal(st.validatePlayerName('Hero123456789').reason, 'too_long', '13文字は拒否');
  assert.equal(st.validatePlayerName('名もなき見習い').reason, 'reserved');
  assert.equal(st.validatePlayerName('test@mail').reason, 'ng_word');
  assert.equal(st.validatePlayerName('09012345678').reason, 'ng_word');
  assert.equal(st.validatePlayerName('ばか勇者').reason, 'ng_word');

  // 通常ロック＆例外変更で再ロック維持
  const first = st.setPlayerName('Ken');
  assert.equal(first.ok, true);
  assert.equal(st.setPlayerName('Other').ok, false, '通常APIでは変更不可');
  const dupRes = st.renamePlayerNameForDuplicate('Ken2');
  assert.equal(dupRes.ok, true);
  assert.equal(dupRes.locked, true);
  assert.equal(st.getPlayerName(), 'Ken2');
  assert.equal(st.setPlayerName('Ken3').ok, false, '例外変更後も即座に再ロック');
});

await asyncTest('EigoCloudSync: SHA-256 ハッシュ区別・一意予約・重複例外変更/キャンセル・ローカル設定隔離', async () => {
  const sb = loadCloudAndRankingSandbox();
  const cs = sb.EigoCloudSync;
  const st = sb.EigoStorage;

  // ハッシュ区別: " Ken " == "Ken", ただし "Ken" != "ken" != "Ｋｅｎ" != "K e n"
  const hKen = await cs.hashPlayerName(st.sanitizePlayerName(' Ken '));
  const hKenTrim = await cs.hashPlayerName('Ken');
  const hLower = await cs.hashPlayerName('ken');
  const hFull = await cs.hashPlayerName('Ｋｅｎ');
  const hSpace = await cs.hashPlayerName('K e n');
  assert.equal(hKen.length, 64);
  assert.equal(hKen, hKenTrim, '前後スペース除去後は同一ハッシュ');
  assert.notEqual(hKen, hLower, '大小文字は別ハッシュ');
  assert.notEqual(hKen, hFull, '全半角は別ハッシュ');
  assert.notEqual(hKen, hSpace, '途中スペースは別ハッシュ');

  // Web Crypto 不在時の安全エラー
  const sbNoCrypto = loadCloudAndRankingSandbox({}, { noCrypto: true });
  await assert.rejects(
    () => sbNoCrypto.EigoCloudSync.hashPlayerName('Ken'),
    (err) => err && err.code === 'web_crypto_unavailable'
  );

  // モック Firestore でレイジー移行・重複検知・変更＆再ロック・キャンセル→ログアウト・sound/theme 隔離
  const playerNamesDb = new Map();
  playerNamesDb.set(hKen, { ownerUid: 'other_user' }); // "Ken" は他人が占有済み
  const rankingOwnersDb = new Map();

  let profileDoc = null;
  let signedOutCount = 0;
  let duplicateEvent = null;
  let rankingPublished = 0;

  const mockSdk = {
    apps: [{}],
    initializeApp() {},
    auth() {
      return {
        onAuthStateChanged(cb) {
          this._cb = cb;
          return () => {};
        },
        triggerUser(user) {
          if (this._cb) this._cb(user);
        },
        signOut: async () => {
          signedOutCount += 1;
        },
      };
    },
    firestore() {
      return {
        collection(col) {
          if (col === 'player_names') {
            return {
              doc(hash) {
                return {
                  get: async () => {
                    const rec = playerNamesDb.get(hash);
                    if (!rec) return { exists: () => false, data: () => null };
                    if (rec.ownerUid !== currentUid) {
                      const err = new Error('permission-denied');
                      err.code = 'permission-denied';
                      throw err;
                    }
                    return { exists: () => true, data: () => rec };
                  },
                  set: async (data) => {
                    if (playerNamesDb.has(hash)) {
                      const err = new Error('already-exists');
                      err.code = 'already-exists';
                      throw err;
                    }
                    playerNamesDb.set(hash, data);
                  },
                };
              },
            };
          }
          if (col === 'ranking_owners') {
            return {
              doc(key) {
                return {
                  get: async () => {
                    const rec = rankingOwnersDb.get(key);
                    if (!rec) return { exists: () => false, data: () => null };
                    if (rec.ownerUid !== currentUid) {
                      const err = new Error('permission-denied');
                      err.code = 'permission-denied';
                      throw err;
                    }
                    return { exists: () => true, data: () => rec };
                  },
                  set: async (data) => {
                    if (rankingOwnersDb.has(key)) {
                      const err = new Error('already-exists');
                      err.code = 'already-exists';
                      throw err;
                    }
                    rankingOwnersDb.set(key, data);
                  },
                };
              },
            };
          }
          if (col === 'rankings') {
            return {
              doc() {
                return {
                  set: async () => {
                    rankingPublished += 1;
                  },
                };
              },
            };
          }
          return {
            doc() {
              return {
                collection() {
                  return {
                    doc() {
                      return {
                        get: async () => ({
                          exists: () => Boolean(profileDoc),
                          data: () => profileDoc,
                        }),
                        set: async (snap) => {
                          profileDoc = JSON.parse(JSON.stringify(snap));
                        },
                      };
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  };

  let currentUid = 'uid_me';
  const authInst = mockSdk.auth();
  mockSdk.auth = () => authInst;

  // ローカルに soundEnabled=false, theme='dark', playerName='Ken'（重複）をセット
  st.saveSettings({ soundEnabled: false, theme: 'dark', studyMode: 'normal' });
  st.setPlayerName('Ken');

  cs.init({
    firebaseSdk: mockSdk,
    config: { apiKey: 'k', authDomain: 'd', projectId: 'p' },
    onNameDuplicate: (dup) => {
      duplicateEvent = dup;
    },
  });

  // ログイン発火 → "Ken" が重複のため onNameDuplicate 発火
  authInst.triggerUser({ uid: 'uid_me' });
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(duplicateEvent, '重複名ログインで onNameDuplicate が発火');
  assert.equal(duplicateEvent.currentName, 'Ken');

  // 重複名へリネームしようとすると taken で拒否
  const takenAttempt = await duplicateEvent.rename('Ken');
  assert.equal(takenAttempt.ok, false);
  assert.equal(takenAttempt.status, 'taken');

  // 別名 'KenNew' へリネーム成功 → 再ロック＋profile更新＋ranking_owners予約＋ranking更新
  const okRename = await duplicateEvent.rename('KenNew');
  assert.equal(okRename.ok, true);
  assert.equal(st.getPlayerName(), 'KenNew');
  assert.equal(st.setPlayerName('Another').ok, false, '変更後に再ロック');
  assert.equal(profileDoc.playerName, 'KenNew');
  assert.equal(rankingPublished, 1, 'リネーム後にランキング名も更新');
  assert.equal(rankingOwnersDb.get(st.getRankingKey()).ownerUid, 'uid_me', 'ranking_owners に本人UIDで所有権予約');
  assert.equal(Object.prototype.hasOwnProperty.call(profileDoc.settings || {}, 'soundEnabled'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(profileDoc.settings || {}, 'theme'), false);

  // 手動保存・手動読込後も soundEnabled / theme がローカル保持される
  const pushRes = await cs.manualPush();
  assert.equal(pushRes.ok, true);
  const pullRes = await cs.manualPull();
  assert.equal(pullRes.ok, true);
  assert.equal(st.loadSettings().soundEnabled, false, 'soundEnabled ローカル保持');
  assert.equal(st.loadSettings().theme, 'dark', 'theme ローカル保持');

  // signOut でローカル rankingKey が消去される
  assert.ok(st.getRankingKey(), 'ログイン中は rankingKey あり');
  await cs.signOut();
  assert.equal(st.getRankingKey(), '', 'ログアウト後はローカル rankingKey クリア');
  assert.equal(signedOutCount, 1);
});

await asyncTest('EigoRanking: 進行中フェッチのキャッシュ汚染防止（invalidateCache / forceRefresh）＆ clampInt/toMillis 堅牢化', async () => {
  const sb = loadCloudAndRankingSandbox();
  const rk = sb.EigoRanking;

  // clampInt: null / '' / false は fallback を返す（0 は 0 のまま）
  const sanNull = rk.sanitizeRankingEntry('rk_1234567890abcdef', {
    playerName: 'Hero',
    level: 25,
    titleIndex: null,
    updatedAt: { toMillis() { throw new Error('boom'); } },
  });
  assert.equal(sanNull.titleIndex, 5, 'titleIndex: null は defaultTitleIdx (5) にフォールバック');
  assert.equal(sanNull.updatedAtMs, 0, 'toMillis() 例外でも 0 にフォールバックして例外を投げない');

  const sanEmpty = rk.sanitizeRankingEntry('rk_1234567890abcdef', {
    playerName: 'Hero',
    level: 25,
    titleIndex: '   ',
  });
  assert.equal(sanEmpty.titleIndex, 5, 'titleIndex: 空白文字列は defaultTitleIdx にフォールバック');

  const sanBool = rk.sanitizeRankingEntry('rk_1234567890abcdef', {
    playerName: 'Hero',
    level: 25,
    titleIndex: false,
  });
  assert.equal(sanBool.titleIndex, 5, 'titleIndex: false は defaultTitleIdx にフォールバック');

  const sanZero = rk.sanitizeRankingEntry('rk_1234567890abcdef', {
    playerName: 'Hero',
    level: 25,
    titleIndex: 0,
  });
  assert.equal(sanZero.titleIndex, 0, 'titleIndex: 0 はそのまま 0 を維持');

  // 非同期レース検証用の遅延キュー
  let clock = 10000;
  const pendingResolvers = [];
  const mockDb = {
    collection() {
      return {
        orderBy() {
          return {
            limit() {
              return {
                get: () =>
                  new Promise((resolve) => {
                    pendingResolvers.push(resolve);
                  }),
              };
            },
          };
        },
      };
    },
  };

  rk.init({
    getFirestore: () => mockDb,
    now: () => clock,
  });

  // Race 2A: req1 進行中に invalidateCache() → req1 解決後も古いキャッシュは書き込まれない
  const req1 = rk.fetchRanking('floors');
  await Promise.resolve();
  assert.equal(pendingResolvers.length, 1);
  rk.invalidateCache();
  pendingResolvers.shift()({
    docs: [{ id: 'rk_stale', data: () => ({ playerName: 'STALE', clearedFloors: 1 }) }],
  });
  await req1;
  const req2 = rk.fetchRanking('floors');
  await Promise.resolve();
  assert.equal(pendingResolvers.length, 1, 'invalidateCache 後の再取得はキャッシュヒットせず再フェッチ');
  pendingResolvers.shift()({
    docs: [{ id: 'rk_fresh', data: () => ({ playerName: 'FRESH', clearedFloors: 9 }) }],
  });
  const res2 = await req2;
  assert.equal(res2.fromCache, false);
  assert.equal(res2.entries[0].playerName, 'FRESH');

  // Race 2B: reqA 進行中に forceRefresh の reqB が先に解決 → 後から解決した reqA が FRESH を上書きしない
  const reqA = rk.fetchRanking('battles');
  const reqB = rk.fetchRanking('battles', { forceRefresh: true });
  await Promise.resolve();
  assert.equal(pendingResolvers.length, 2);
  const resolveA = pendingResolvers.shift();
  const resolveB = pendingResolvers.shift();
  resolveB({
    docs: [{ id: 'rk_b_fresh', data: () => ({ playerName: 'B_FRESH', battles: 99 }) }],
  });
  await reqB;
  resolveA({
    docs: [{ id: 'rk_a_stale', data: () => ({ playerName: 'A_STALE', battles: 1 }) }],
  });
  await reqA;
  const cachedAfterRace = await rk.fetchRanking('battles');
  assert.equal(cachedAfterRace.fromCache, true);
  assert.equal(cachedAfterRace.entries[0].playerName, 'B_FRESH', '古い reqA が新しい reqB のキャッシュを汚染しない');

  // Race 2B-reverse: reqC 進行中に forceRefresh の reqD を開始 → reqC が先に解決しても reqD の inFlight を消さない
  const reqC = rk.fetchRanking('exp');
  const reqD = rk.fetchRanking('exp', { forceRefresh: true });
  await Promise.resolve();
  assert.equal(pendingResolvers.length, 2);
  const resolveC = pendingResolvers.shift();
  const resolveD = pendingResolvers.shift();
  resolveC({
    docs: [{ id: 'rk_c_stale', data: () => ({ playerName: 'C_STALE', exp: 10 }) }],
  });
  await reqC;
  const reqDJoined = rk.fetchRanking('exp');
  await Promise.resolve();
  assert.equal(pendingResolvers.length, 0, 'reqC 完了後も reqD の inFlight に合流し追加クエリを出さない');
  resolveD({
    docs: [{ id: 'rk_d_fresh', data: () => ({ playerName: 'D_FRESH', exp: 500 }) }],
  });
  const [resD, resDJoined] = await Promise.all([reqD, reqDJoined]);
  assert.equal(resD.entries[0].playerName, 'D_FRESH');
  assert.equal(resDJoined.entries[0].playerName, 'D_FRESH');
});

await asyncTest('EigoCloudSync: ranking_owners 所有権予約（claimed / owned / taken / invalid）＆ ensureProfileSynced 検証', async () => {
  const sb = loadCloudAndRankingSandbox();
  const cs = sb.EigoCloudSync;
  const st = sb.EigoStorage;

  const rankingOwnersDb = new Map();
  const stolenKey = '11112222333344445555666677778888';
  const ownKey = 'aaaa1111bbbb2222cccc3333dddd4444';
  rankingOwnersDb.set(stolenKey, { ownerUid: 'victim_uid' });

  let profileDoc = null;
  let activeUid = 'uid_owner';
  const authInst = {
    onAuthStateChanged(cb) {
      this._cb = cb;
      return () => {};
    },
    triggerUser(user) {
      if (this._cb) this._cb(user);
    },
    signOut: async () => {},
  };
  const mockSdk = {
    apps: [{}],
    initializeApp() {},
    auth: () => authInst,
    firestore() {
      return {
        collection(col) {
          if (col === 'ranking_owners') {
            return {
              doc(key) {
                return {
                  get: async () => {
                    const rec = rankingOwnersDb.get(key);
                    if (!rec) return { exists: () => false, data: () => null };
                    if (rec.ownerUid !== activeUid) {
                      const err = new Error('permission-denied');
                      err.code = 'permission-denied';
                      throw err;
                    }
                    return { exists: () => true, data: () => rec };
                  },
                  set: async (data) => {
                    if (rankingOwnersDb.has(key)) {
                      const err = new Error('already-exists');
                      err.code = 'already-exists';
                      throw err;
                    }
                    rankingOwnersDb.set(key, data);
                  },
                };
              },
            };
          }
          return {
            doc() {
              return {
                collection() {
                  return {
                    doc() {
                      return {
                        get: async () => ({ exists: () => Boolean(profileDoc), data: () => profileDoc }),
                        set: async (snap) => {
                          profileDoc = JSON.parse(JSON.stringify(snap));
                        },
                      };
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  };

  cs.init({
    firebaseSdk: mockSdk,
    config: { apiKey: 'k', authDomain: 'd', projectId: 'p' },
  });
  authInst.triggerUser({ uid: activeUid });
  await new Promise((r) => setTimeout(r, 20));

  const badRes = await cs.claimRankingKeyOwner('short');
  assert.equal(badRes.ok, false);
  assert.equal(badRes.status, 'invalid');

  const claim1 = await cs.claimRankingKeyOwner(ownKey);
  assert.equal(claim1.ok, true);
  assert.equal(claim1.status, 'claimed');

  const claim2 = await cs.claimRankingKeyOwner(ownKey);
  assert.equal(claim2.ok, true);
  assert.equal(claim2.status, 'owned');

  const takenRes = await cs.claimRankingKeyOwner(stolenKey);
  assert.equal(takenRes.ok, false);
  assert.equal(takenRes.status, 'taken');

  // ローカルが他人の rankingKey を指している場合、ensureProfileSynced() は false を返す
  st.setRankingKey(stolenKey);
  const syncedTaken = await cs.ensureProfileSynced();
  assert.equal(syncedTaken, false, '他人の rankingKey では ensureProfileSynced が失敗する');
});

await asyncTest('EigoCloudSync: onConflict -> useLocal で cloudData.rankingKey を継承し firestore.rules 不変性を維持', async () => {
  const existingKey = 'aaaa1111bbbb2222cccc3333dddd4444';

  async function runConflictScenario({ initialCloudDoc, localName, takenNames = [] }) {
    const sb = loadCloudAndRankingSandbox();
    const cs = sb.EigoCloudSync;
    const st = sb.EigoStorage;

    const playerNamesDb = new Map();
    for (const n of takenNames) {
      const h = await cs.hashPlayerName(st.sanitizePlayerName(n));
      playerNamesDb.set(h, { ownerUid: 'other_user' });
    }
    const rankingOwnersDb = new Map();
    if (initialCloudDoc && initialCloudDoc.rankingKey) {
      rankingOwnersDb.set(initialCloudDoc.rankingKey, { ownerUid: 'uid_conflict' });
    }

    let profileDoc = initialCloudDoc ? JSON.parse(JSON.stringify(initialCloudDoc)) : null;
    let rankingDoc = null;
    let signOutCalls = 0;
    let conflictEvt = null;
    let dupEvt = null;

    const authInst = {
      onAuthStateChanged(cb) {
        this._cb = cb;
        return () => {};
      },
      triggerUser(user) {
        if (this._cb) this._cb(user);
      },
      signOut: async () => {
        signOutCalls += 1;
      },
    };
    const mockSdk = {
      apps: [{}],
      initializeApp() {},
      auth: () => authInst,
      firestore() {
        return {
          collection(col) {
            if (col === 'player_names') {
              return {
                doc(hash) {
                  return {
                    get: async () => {
                      const rec = playerNamesDb.get(hash);
                      if (!rec) return { exists: () => false, data: () => null };
                      if (rec.ownerUid !== 'uid_conflict') {
                        const err = new Error('permission-denied');
                        err.code = 'permission-denied';
                        throw err;
                      }
                      return { exists: () => true, data: () => rec };
                    },
                    set: async (data) => {
                      if (playerNamesDb.has(hash)) {
                        const err = new Error('already-exists');
                        err.code = 'already-exists';
                        throw err;
                      }
                      playerNamesDb.set(hash, data);
                    },
                  };
                },
              };
            }
            if (col === 'ranking_owners') {
              return {
                doc(key) {
                  return {
                    get: async () => {
                      const rec = rankingOwnersDb.get(key);
                      if (!rec) return { exists: () => false, data: () => null };
                      if (rec.ownerUid !== 'uid_conflict') {
                        const err = new Error('permission-denied');
                        err.code = 'permission-denied';
                        throw err;
                      }
                      return { exists: () => true, data: () => rec };
                    },
                    set: async (data) => {
                      if (rankingOwnersDb.has(key)) {
                        const err = new Error('already-exists');
                        err.code = 'already-exists';
                        throw err;
                      }
                      rankingOwnersDb.set(key, data);
                    },
                  };
                },
              };
            }
            if (col === 'rankings') {
              return {
                doc(key) {
                  return {
                    set: async (data) => {
                      rankingDoc = { key, data };
                    },
                  };
                },
              };
            }
            return {
              doc() {
                return {
                  collection() {
                    return {
                      doc() {
                        return {
                          get: async () => ({
                            exists: () => Boolean(profileDoc),
                            data: () => profileDoc,
                          }),
                          set: async (snap) => {
                            // firestore.rules の rankingKey 不変性を厳格にシミュレート
                            if (
                              profileDoc &&
                              Object.prototype.hasOwnProperty.call(profileDoc, 'rankingKey') &&
                              profileDoc.rankingKey !== null &&
                              snap.rankingKey !== profileDoc.rankingKey
                            ) {
                              const err = new Error('permission-denied: rankingKey immutable');
                              err.code = 'permission-denied';
                              throw err;
                            }
                            profileDoc = JSON.parse(JSON.stringify(snap));
                          },
                        };
                      },
                    };
                  },
                };
              },
            };
          },
        };
      },
    };

    st.addExp(120);
    st.setPlayerName(localName);
    assert.equal(st.getRankingKey(), '', 'ゲスト端末では rankingKey 未所持');

    cs.init({
      firebaseSdk: mockSdk,
      config: { apiKey: 'k', authDomain: 'd', projectId: 'p' },
      onConflict: (c) => {
        conflictEvt = c;
      },
      onNameDuplicate: (d) => {
        dupEvt = d;
      },
    });
    authInst.triggerUser({ uid: 'uid_conflict' });
    await new Promise((r) => setTimeout(r, 30));
    assert.ok(conflictEvt, 'onConflict が発火');

    return {
      st,
      cs,
      conflictEvt,
      getDup: () => dupEvt,
      getProfile: () => profileDoc,
      getRanking: () => rankingDoc,
      getSignOutCalls: () => signOutCalls,
    };
  }

  // Subcase 1: 通常の useLocal で既存 cloudData.rankingKey を継承して保存＆ランキング公開
  const s1 = await runConflictScenario({
    initialCloudDoc: { playerName: 'CloudHero', exp: 50, hp: 10, rankingKey: existingKey },
    localName: 'LocalHero',
  });
  await s1.conflictEvt.useLocal();
  assert.equal(s1.st.getRankingKey(), existingKey, 'cloudData.rankingKey を継承');
  assert.equal(s1.getProfile().rankingKey, existingKey, 'profileDoc.rankingKey 不変');
  assert.equal(s1.getProfile().playerName, 'LocalHero');
  assert.equal(s1.cs.getState().status, 'synced');
  assert.equal(s1.getRanking().key, existingKey, '同一 rankingKey でランキング更新');

  // Subcase 2: useLocal + 重複名 → rename('FreshLocal') でも同一 rankingKey で保存成功
  const s2 = await runConflictScenario({
    initialCloudDoc: { playerName: 'CloudHero', exp: 50, hp: 10, rankingKey: existingKey },
    localName: 'TakenHero',
    takenNames: ['TakenHero'],
  });
  await s2.conflictEvt.useLocal();
  assert.ok(s2.getDup(), 'useLocal 後に重複名モーダルが発火');
  const renameRes = await s2.getDup().rename('FreshLocal');
  assert.equal(renameRes.ok, true);
  assert.equal(renameRes.pushed, true);
  assert.equal(s2.getProfile().rankingKey, existingKey);
  assert.equal(s2.getProfile().playerName, 'FreshLocal');
  assert.equal(s2.getRanking().key, existingKey);

  // Subcase 3: useLocal + 重複名 → cancel() で signOut ＆ ローカル rankingKey クリア
  const s3 = await runConflictScenario({
    initialCloudDoc: { playerName: 'CloudHero', exp: 50, hp: 10, rankingKey: existingKey },
    localName: 'TakenHero',
    takenNames: ['TakenHero'],
  });
  await s3.conflictEvt.useLocal();
  await s3.getDup().cancel();
  assert.equal(s3.getSignOutCalls(), 1);
  assert.equal(s3.st.getRankingKey(), '', 'キャンセル時は継承済み rankingKey をクリア');

  // Subcase 4: 旧クラウド（rankingKey なし）→ useLocal で新規 32桁 rankingKey を生成して保存
  const s4 = await runConflictScenario({
    initialCloudDoc: { playerName: 'LegacyHero', exp: 50, hp: 10 },
    localName: 'NewLocalHero',
  });
  await s4.conflictEvt.useLocal();
  assert.equal(s4.st.isValidRankingKey(s4.st.getRankingKey()), true);
  assert.equal(s4.getProfile().rankingKey, s4.st.getRankingKey());
  assert.equal(s4.cs.getState().status, 'synced');
});

await asyncTest('EigoCloudSync: オフライン失敗後の online イベントで offline 状態を解除し再initでもリークしない', async () => {
  const sb = loadCloudAndRankingSandbox({}, { navigator: { onLine: false } });
  const cs = sb.EigoCloudSync;

  const authInst = {
    onAuthStateChanged(cb) {
      this._cb = cb;
      return () => {};
    },
    triggerUser(user) {
      if (this._cb) this._cb(user);
    },
    signOut: async () => {},
  };
  const mockSdk = {
    apps: [{}],
    initializeApp() {},
    auth: () => authInst,
    firestore() {
      return {
        collection() {
          return {
            doc() {
              return {
                collection() {
                  return {
                    doc() {
                      return {
                        get: async () => {
                          const err = new Error('unavailable');
                          err.code = 'unavailable';
                          throw err;
                        },
                        set: async () => {
                          const err = new Error('unavailable');
                          err.code = 'unavailable';
                          throw err;
                        },
                      };
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  };

  const stateLog = [];
  cs.init({
    firebaseSdk: mockSdk,
    config: { apiKey: 'k', authDomain: 'd', projectId: 'p' },
    onStateChange: (st) => stateLog.push(st.status),
  });
  authInst.triggerUser({ uid: 'uid_off' });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(cs.getState().status, 'offline');
  assert.equal(cs.getState().signedIn, true);

  // navigator.onLine === false のまま online イベントが来ても復帰しない
  sb.dispatchEvent('online');
  assert.equal(cs.getState().status, 'offline');

  // オンライン復帰で status === 'synced' に回復
  sb.navigator.onLine = true;
  sb.dispatchEvent('online');
  assert.equal(cs.getState().status, 'synced');
  assert.equal(cs.getState().signedIn, true);

  // 再 init しても古い online リスナーがリークしない
  let syncedCount = 0;
  sb.navigator.onLine = false;
  cs.init({
    firebaseSdk: mockSdk,
    config: { apiKey: 'k', authDomain: 'd', projectId: 'p' },
    onStateChange: (st) => {
      if (st.status === 'synced') syncedCount += 1;
    },
  });
  authInst.triggerUser({ uid: 'uid_off' });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(cs.getState().status, 'offline');
  sb.navigator.onLine = true;
  sb.dispatchEvent('online');
  assert.equal(syncedCount, 1, '再 init 後の online 復帰通知は1回のみ');
});

await asyncTest('EigoCloudSync: 外部 onAuthStateChanged(null) でローカル rankingKey をクリア', async () => {
  const sb = loadCloudAndRankingSandbox({
    eigo_quest_ranking_key_v1: 'cccc1111dddd2222eeee3333ffff4444',
  });
  const cs = sb.EigoCloudSync;
  const st = sb.EigoStorage;

  assert.equal(st.getRankingKey(), 'cccc1111dddd2222eeee3333ffff4444');

  const authInst = {
    onAuthStateChanged(cb) {
      this._cb = cb;
      return () => {};
    },
    triggerUser(user) {
      if (this._cb) this._cb(user);
    },
    signOut: async () => {},
  };
  const mockSdk = {
    apps: [{}],
    initializeApp() {},
    auth: () => authInst,
    firestore: () => ({ collection: () => ({}) }),
  };

  cs.init({
    firebaseSdk: mockSdk,
    config: { apiKey: 'k', authDomain: 'd', projectId: 'p' },
  });
  authInst.triggerUser(null);
  assert.equal(st.getRankingKey(), '', 'signOut() を経由しない外部認証失効でもローカル rankingKey をクリア');
  assert.equal(cs.getState().status, 'signed_out');
  assert.equal(cs.getState().signedIn, false);
});

// ---------------------------------------------------------------------------
// 11. Web Audio モジュールテスト (EigoAudio / Task #41)
// ---------------------------------------------------------------------------
console.log('\n[11] Web Audio モジュール（EigoAudio / Task #41）');

function createVirtualTimers() {
  let now = 0;
  let nextId = 1;
  const tasks = new Map();
  return {
    setTimeout(fn, delay = 0) {
      const id = nextId;
      nextId += 1;
      tasks.set(id, { id, fn, due: now + Math.max(0, Number(delay) || 0) });
      return id;
    },
    clearTimeout(id) {
      tasks.delete(id);
    },
    advance(ms) {
      const target = now + Math.max(0, ms);
      while (true) {
        let earliest = null;
        for (const task of tasks.values()) {
          if (task.due <= target && (!earliest || task.due < earliest.due || (task.due === earliest.due && task.id < earliest.id))) {
            earliest = task;
          }
        }
        if (!earliest) break;
        tasks.delete(earliest.id);
        now = earliest.due;
        earliest.fn();
      }
      now = target;
    },
    pendingCount() {
      return tasks.size;
    },
  };
}

function createMockAudioContextClass(options = {}) {
  const instances = [];

  function createAudioParam() {
    const events = [];
    return {
      events,
      setValueAtTime(value, time) {
        events.push({ op: 'setValueAtTime', value, time });
      },
      linearRampToValueAtTime(value, time) {
        events.push({ op: 'linearRampToValueAtTime', value, time });
      },
      exponentialRampToValueAtTime(value, time) {
        events.push({ op: 'exponentialRampToValueAtTime', value, time });
      },
    };
  }

  class MockAudioContext {
    constructor() {
      if (options.throwOnConstruct) {
        throw new Error('AudioContext construct error');
      }
      this.currentTime = options.currentTime ?? 1.0;
      this.sampleRate = options.sampleRate ?? 44100;
      this.state = options.initialState ?? 'running';
      this.destination = { kind: 'destination' };
      this.oscillators = [];
      this.gains = [];
      this.filters = [];
      this.buffers = [];
      this.bufferSources = [];
      this.resumeCalls = 0;
      this._pendingResumes = [];
      instances.push(this);
    }

    resume() {
      this.resumeCalls += 1;
      if (options.throwOnResumeSync) {
        throw new Error('sync resume failure');
      }
      if (options.manualResume) {
        return new Promise((resolve, reject) => {
          this._pendingResumes.push({ resolve, reject });
        });
      }
      if (options.rejectResume) {
        return Promise.reject(new Error('resume rejected'));
      }
      this.state = 'running';
      return Promise.resolve();
    }

    resolveNextResume() {
      const next = this._pendingResumes.shift();
      if (!next) return false;
      this.state = 'running';
      next.resolve();
      return true;
    }

    rejectNextResume(err = new Error('resume failed')) {
      const next = this._pendingResumes.shift();
      if (!next) return false;
      next.reject(err);
      return true;
    }

    createOscillator() {
      if (options.throwOnSynth) {
        throw new Error('synth error');
      }
      const osc = {
        kind: 'oscillator',
        type: 'sine',
        frequency: createAudioParam(),
        connectedTo: [],
        startedAt: null,
        stoppedAt: null,
        stopCalls: 0,
        disconnectCalls: 0,
        connect(dest) {
          this.connectedTo.push(dest);
        },
        start(t) {
          this.startedAt = t;
        },
        stop(t) {
          this.stopCalls += 1;
          if (t !== undefined) this.stoppedAt = t;
        },
        disconnect() {
          this.disconnectCalls += 1;
        },
      };
      this.oscillators.push(osc);
      return osc;
    }

    createGain() {
      if (options.throwOnSynth) {
        throw new Error('synth error');
      }
      const gain = {
        kind: 'gain',
        gain: createAudioParam(),
        connectedTo: [],
        disconnectCalls: 0,
        connect(dest) {
          this.connectedTo.push(dest);
        },
        disconnect() {
          this.disconnectCalls += 1;
        },
      };
      this.gains.push(gain);
      return gain;
    }

    createBiquadFilter() {
      const filter = {
        kind: 'filter',
        type: 'lowpass',
        frequency: createAudioParam(),
        Q: createAudioParam(),
        connectedTo: [],
        connect(dest) {
          this.connectedTo.push(dest);
        },
      };
      this.filters.push(filter);
      return filter;
    }

    createBuffer(channels, length, sampleRate) {
      const data = new Float32Array(length);
      const buf = {
        channels,
        length,
        sampleRate,
        getChannelData() {
          return data;
        },
      };
      this.buffers.push(buf);
      return buf;
    }

    createBufferSource() {
      const src = {
        kind: 'bufferSource',
        buffer: null,
        connectedTo: [],
        startedAt: null,
        connect(dest) {
          this.connectedTo.push(dest);
        },
        start(t) {
          this.startedAt = t;
        },
      };
      this.bufferSources.push(src);
      return src;
    }

    resetRecords() {
      this.oscillators.length = 0;
      this.gains.length = 0;
      this.filters.length = 0;
      this.buffers.length = 0;
      this.bufferSources.length = 0;
    }
  }

  return { MockAudioContext, instances };
}

function loadAudioSandbox(options = {}) {
  const timers = createVirtualTimers();
  const mockAudio = createMockAudioContextClass(options.audioOptions || {});
  const sandboxMath = Object.create(Math);
  if (typeof options.randomFn === 'function') {
    sandboxMath.random = options.randomFn;
  }

  // DOM (document) や localStorage を一切含めない純粋環境で検証
  const sandbox = {
    console,
    Math: sandboxMath,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Promise,
    Error,
    Float32Array,
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout,
  };

  if (options.mode === 'webkitOnly') {
    sandbox.webkitAudioContext = mockAudio.MockAudioContext;
  } else if (options.mode !== 'noWebAudio') {
    sandbox.AudioContext = mockAudio.MockAudioContext;
  }

  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  const code = fs.readFileSync(path.join(ROOT, 'js/audio.js'), 'utf8');
  vm.runInContext(code, sandbox, { filename: 'js/audio.js' });

  return {
    sandbox,
    audio: sandbox.EigoAudio,
    timers,
    instances: mockAudio.instances,
    setRandom(fn) {
      sandboxMath.random = fn;
    },
  };
}

test('EigoAudio: DOM/localStorage 非依存ロードと定数・公開 API 一式', () => {
  const { audio, sandbox } = loadAudioSandbox();
  assert.equal(sandbox.document, undefined, 'document 不在でロード可能であること');
  assert.equal(sandbox.localStorage, undefined, 'localStorage 不在でロード可能であること');
  assert.ok(audio && typeof audio === 'object');
  assert.equal(audio.SE_SPEECH_DELAY_MS, 480);
  assert.equal(audio.CLEAR_BGM_DELAY_MS, 250);
  assert.equal(audio.NORMAL_CLEAR_TRACK_COUNT, 4);

  const expectedMethods = [
    'configure',
    'getAudioContext',
    'unlock',
    'playCorrectSound',
    'playDamageSound',
    'playShieldBlockSound',
    'playHealSound',
    'playItemUseSound',
    'playWarpSound',
    'playDropSound',
    'playLevelUpSound',
    'playTimerTickSound',
    'playBossAppearSound',
    'playReviveSound',
    'playClearBgm',
    'scheduleClearBgm',
    'stopClearBgm',
    'getLastClearTrackIndex',
    'scheduleSpeechAfterSe',
    'cancelScheduledSpeech',
  ];
  for (const name of expectedMethods) {
    assert.equal(typeof audio[name], 'function', `公開メソッド不足: ${name}`);
  }
  assert.equal(audio.getLastClearTrackIndex(), -1);
});

test('EigoAudio: 全 11 効果音（全分岐）の波形・周波数・フィルタ・バッファ・接続検証', () => {
  const { audio } = loadAudioSandbox();
  const ctx = audio.getAudioContext();
  assert.ok(ctx);

  // 1. playCorrectSound
  ctx.resetRecords();
  audio.playCorrectSound();
  assert.equal(ctx.oscillators.length, 2);
  assert.deepEqual(ctx.oscillators.map((o) => o.type), ['sine', 'sine']);
  assert.deepEqual(
    ctx.oscillators.map((o) => o.frequency.events[0].value),
    [987.77, 1318.51]
  );
  assert.ok(ctx.gains.every((g) => g.connectedTo[0] === ctx.destination));
  assert.ok(ctx.oscillators.every((o) => o.startedAt !== null && o.stoppedAt > o.startedAt));

  // 2a. playDamageSound(false)
  ctx.resetRecords();
  audio.playDamageSound(false);
  assert.equal(ctx.buffers.length, 1);
  assert.equal(ctx.bufferSources.length, 1);
  assert.equal(ctx.bufferSources[0].startedAt, ctx.currentTime);
  assert.equal(ctx.filters.length, 2);
  assert.equal(ctx.filters[0].type, 'bandpass');
  assert.equal(ctx.filters[0].frequency.events[0].value, 1400);
  assert.equal(ctx.filters[0].Q.events[0].value, 0.8);
  assert.equal(ctx.filters[1].type, 'lowpass');
  assert.equal(ctx.oscillators.length, 2);
  assert.deepEqual(ctx.oscillators.map((o) => o.type), ['sawtooth', 'triangle']);
  assert.equal(ctx.oscillators[0].frequency.events[0].value, 260);
  assert.equal(ctx.oscillators[0].frequency.events[1].value, 72);
  assert.equal(ctx.oscillators[1].frequency.events[0].value, 140);
  assert.equal(ctx.oscillators[1].frequency.events[1].value, 42);
  assert.equal(ctx.gains.length, 3);
  assert.ok(ctx.gains.every((g) => g.connectedTo[0] === ctx.destination));

  // 2b. playDamageSound(true) - critical
  ctx.resetRecords();
  audio.playDamageSound(true);
  assert.equal(ctx.filters[0].frequency.events[0].value, 1100);
  assert.equal(ctx.oscillators[0].frequency.events[0].value, 220);
  assert.equal(ctx.oscillators[0].frequency.events[1].value, 55);
  assert.equal(ctx.gains[0].gain.events[0].value, 0.48);

  // 3. playShieldBlockSound
  ctx.resetRecords();
  audio.playShieldBlockSound();
  assert.equal(ctx.oscillators.length, 2);
  assert.deepEqual(ctx.oscillators.map((o) => o.type), ['triangle', 'triangle']);
  assert.deepEqual(ctx.oscillators.map((o) => o.frequency.events[0].value), [880, 1480]);

  // 4. playHealSound
  ctx.resetRecords();
  audio.playHealSound();
  assert.equal(ctx.oscillators.length, 4);
  assert.ok(ctx.oscillators.every((o) => o.type === 'sine'));
  assert.deepEqual(
    ctx.oscillators.map((o) => o.frequency.events[0].value),
    [523.25, 659.25, 783.99, 1046.5]
  );

  // 5. playItemUseSound
  ctx.resetRecords();
  audio.playItemUseSound();
  assert.equal(ctx.oscillators.length, 2);
  assert.deepEqual(ctx.oscillators.map((o) => o.type), ['triangle', 'triangle']);
  assert.deepEqual(ctx.oscillators.map((o) => o.frequency.events[0].value), [660, 990]);

  // 6. playWarpSound
  ctx.resetRecords();
  audio.playWarpSound();
  assert.equal(ctx.oscillators.length, 1);
  assert.equal(ctx.oscillators[0].type, 'sine');
  assert.deepEqual(
    ctx.oscillators[0].frequency.events.map((e) => e.value),
    [620, 180, 920]
  );

  // 7. playDropSound (common / uncommon / rare)
  ctx.resetRecords();
  audio.playDropSound('common');
  assert.equal(ctx.oscillators.length, 2);
  assert.ok(ctx.oscillators.every((o) => o.type === 'sine'));

  ctx.resetRecords();
  audio.playDropSound('uncommon');
  assert.equal(ctx.oscillators.length, 3);
  assert.ok(ctx.oscillators.every((o) => o.type === 'sine'));

  ctx.resetRecords();
  audio.playDropSound('rare');
  assert.equal(ctx.oscillators.length, 5);
  assert.ok(ctx.oscillators.every((o) => o.type === 'triangle'));

  // 8. playLevelUpSound (+0.12s 遅延開始)
  ctx.resetRecords();
  audio.playLevelUpSound();
  assert.equal(ctx.oscillators.length, 4);
  assert.ok(ctx.oscillators.every((o) => o.type === 'triangle'));
  assert.ok(Math.abs(ctx.oscillators[0].startedAt - (ctx.currentTime + 0.12)) < 1e-9);

  // 9. playTimerTickSound
  ctx.resetRecords();
  audio.playTimerTickSound();
  assert.equal(ctx.oscillators.length, 1);
  assert.equal(ctx.oscillators[0].type, 'sine');
  assert.equal(ctx.oscillators[0].frequency.events[0].value, 980);
  assert.ok(Math.abs(ctx.oscillators[0].stoppedAt - (ctx.currentTime + 0.09)) < 1e-9);

  // 10. playBossAppearSound
  ctx.resetRecords();
  audio.playBossAppearSound();
  assert.equal(ctx.oscillators.length, 4);
  assert.deepEqual(ctx.oscillators.map((o) => o.type), ['sawtooth', 'sawtooth', 'sawtooth', 'triangle']);
  assert.deepEqual(
    ctx.oscillators.map((o) => o.frequency.events[0].value),
    [146.83, 138.59, 110.0, 220.0]
  );

  // 11. playReviveSound
  ctx.resetRecords();
  audio.playReviveSound();
  assert.equal(ctx.oscillators.length, 5);
  assert.ok(ctx.oscillators.every((o) => o.type === 'triangle'));
  assert.deepEqual(
    ctx.oscillators.map((o) => o.frequency.events[0].value),
    [392.0, 493.88, 587.33, 783.99, 1046.5]
  );
});

test('EigoAudio: クリア BGM（P2 36音 / 通常4曲非連続・各音数 / 250ms遅延 / 即時停止とノード例外耐性）', () => {
  const { audio, timers, setRandom } = loadAudioSandbox();
  const ctx = audio.getAudioContext();

  // P2（100% クリア）: master gain 0.85・36音・lastClearTrackIndex 非更新
  ctx.resetRecords();
  audio.playClearBgm(true);
  assert.equal(ctx.oscillators.length, 36, 'P2 は 36 音生成されること');
  assert.equal(ctx.gains[0].gain.events[0].value, 0.85, 'master gain は 0.85');
  assert.equal(ctx.gains[0].connectedTo[0], ctx.destination);
  assert.equal(audio.getLastClearTrackIndex(), -1, 'P2 は通常曲インデックスを更新しない');

  // 通常 4 曲（案 A〜D）の各音数確認（A:29 / B:28 / C:20 / D:28）
  const expectedCounts = [29, 28, 20, 28];
  const randomForTrack = [0.0, 0.26, 0.51, 0.76];
  for (let i = 0; i < 4; i += 1) {
    setRandom(() => randomForTrack[i]);
    ctx.resetRecords();
    audio.playClearBgm(false);
    assert.equal(audio.getLastClearTrackIndex(), i, `トラック ${i} が選択されること`);
    assert.equal(ctx.oscillators.length, expectedCounts[i], `トラック ${i} の音数が一致`);
  }

  // P2 を挟んでも直近通常トラックインデックスが保持されること
  const beforePerfectIdx = audio.getLastClearTrackIndex();
  audio.playClearBgm(true);
  assert.equal(audio.getLastClearTrackIndex(), beforePerfectIdx);

  // 決定論的 Math.random = () => 0 で連続再生しても同一トラックが連続しない
  setRandom(() => 0);
  let prev = audio.getLastClearTrackIndex();
  for (let i = 0; i < 10; i += 1) {
    audio.playClearBgm(false);
    const curr = audio.getLastClearTrackIndex();
    assert.notEqual(curr, prev, '決定論的乱数でも直前と同一トラックが連続しない');
    prev = curr;
  }

  // 疑似ランダムで連続 40 回再生しても同一トラックが連続しない
  let seed = 42;
  setRandom(() => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  });
  for (let i = 0; i < 40; i += 1) {
    audio.playClearBgm(false);
    const curr = audio.getLastClearTrackIndex();
    assert.notEqual(curr, prev, '40回連続再生で同一トラックが連続しない');
    assert.ok(curr >= 0 && curr < 4);
    prev = curr;
  }

  // 250ms 遅延（scheduleClearBgm）: 249ms は未再生、250ms で発火
  audio.stopClearBgm();
  ctx.resetRecords();
  audio.scheduleClearBgm(true);
  timers.advance(249);
  assert.equal(ctx.oscillators.length, 0, '250ms 未満ではまだ発火しない');
  timers.advance(1);
  assert.equal(ctx.oscillators.length, 36, '250ms 到達で P2 が発火');

  // 遅延途中の stopClearBgm で発火阻止
  audio.stopClearBgm();
  ctx.resetRecords();
  audio.scheduleClearBgm(true);
  timers.advance(100);
  audio.stopClearBgm();
  timers.advance(300);
  assert.equal(ctx.oscillators.length, 0, '途中 stopClearBgm で遅延発火を阻止');

  // 連続予約で古い予約が上書きキャンセルされる
  ctx.resetRecords();
  audio.scheduleClearBgm(false, 100);
  audio.scheduleClearBgm(true, 250);
  timers.advance(150);
  assert.equal(ctx.oscillators.length, 0, '古い 100ms 予約はキャンセルされている');
  timers.advance(100);
  assert.equal(ctx.oscillators.length, 36, '新しい 250ms 予約のみ発火');

  // stopClearBgm で全アクティブノード停止・切断（一部ノード例外でも残り全ノード処理）
  const activeOscs = [...ctx.oscillators];
  const activeGains = [...ctx.gains];
  activeOscs[0].stop = () => {
    throw new Error('already stopped');
  };
  activeOscs[1].disconnect = () => {
    throw new Error('already disconnected');
  };
  audio.stopClearBgm();
  for (let i = 1; i < activeOscs.length; i += 1) {
    assert.equal(activeOscs[i].stopCalls, 2, '各 osc が stop() される（予約 stop + 即時 stop）');
  }
  for (let i = 0; i < activeOscs.length; i += 1) {
    if (i !== 1) assert.equal(activeOscs[i].disconnectCalls, 1);
  }
  assert.ok(activeGains.every((g) => g.disconnectCalls === 1), '全 gain（master 含む）が disconnect() される');
});

await asyncTest('EigoAudio: 非同期 ctx.resume() 世代キャンセル・ミュート連動・unlock 挙動', async () => {
  // 1. suspended で playClearBgm -> resume 解決前に stopClearBgm -> 解決後も鳴り出さない
  {
    const { audio } = loadAudioSandbox({
      audioOptions: { initialState: 'suspended', manualResume: true },
    });
    audio.configure({
      isSoundEnabled: () => true,
      canPlayClearBgm: () => true,
    });
    audio.playClearBgm(true);
    const ctx = audio.getAudioContext();
    assert.equal(ctx.resumeCalls, 1);
    audio.stopClearBgm();
    ctx.resolveNextResume();
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(ctx.oscillators.length, 0, '世代トークンにより古い resume 解決後の発音を阻止');
  }

  // 2. suspended で playClearBgm 連続呼出 -> 古い世代は遮断され新しい P2 のみ再生
  {
    const { audio } = loadAudioSandbox({
      audioOptions: { initialState: 'suspended', manualResume: true },
    });
    audio.playClearBgm(false);
    audio.playClearBgm(true);
    const ctx = audio.getAudioContext();
    assert.equal(ctx.resumeCalls, 2);
    ctx.resolveNextResume(); // 古い通常曲側が先に解決
    ctx.resolveNextResume(); // 新しい P2 側が解決
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(ctx.oscillators.length, 36, '古い呼出は破棄され最新 P2 (36音) のみ再生');
  }

  // 3. resume 解決前に canPlayClearBgm / isSoundEnabled が false になったら鳴り出さない
  {
    const { audio } = loadAudioSandbox({
      audioOptions: { initialState: 'suspended', manualResume: true },
    });
    let onResult = true;
    audio.configure({
      isSoundEnabled: () => true,
      canPlayClearBgm: () => onResult,
    });
    audio.playClearBgm(true);
    onResult = false;
    audio.getAudioContext().resolveNextResume();
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(audio.getAudioContext().oscillators.length, 0, '画面遷移後は resume 解決でも鳴らない');
  }

  {
    const { audio } = loadAudioSandbox({
      audioOptions: { initialState: 'suspended', manualResume: true },
    });
    let enabled = true;
    audio.configure({ isSoundEnabled: () => enabled });
    audio.playCorrectSound();
    enabled = false;
    audio.getAudioContext().resolveNextResume();
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(audio.getAudioContext().oscillators.length, 0, 'ミュート後は resume 解決でも鳴らない');
  }

  // 4. resume() reject でも未処理エラーにならず安全に無音フォールバック
  {
    const { audio } = loadAudioSandbox({
      audioOptions: { initialState: 'suspended', rejectResume: true },
    });
    audio.playCorrectSound();
    audio.playClearBgm(true);
    audio.unlock();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(audio.getAudioContext().oscillators.length, 0);
  }

  // 5. unlock(): ミュート OFF 時は AudioContext を生成しない／ON+suspended のみ resume()
  {
    const { audio, instances } = loadAudioSandbox({
      audioOptions: { initialState: 'suspended' },
    });
    let enabled = false;
    audio.configure({ isSoundEnabled: () => enabled });
    audio.unlock();
    assert.equal(instances.length, 0, 'ミュート OFF の unlock() で AudioContext を生成しない');

    enabled = true;
    audio.unlock();
    assert.equal(instances.length, 1);
    assert.equal(instances[0].resumeCalls, 1, 'suspended 時に resume() される');
    audio.unlock();
    assert.equal(instances[0].resumeCalls, 1, 'running 遷移後は不要な resume() を呼ばない');
  }

  // 6. isSoundEnabled === false のとき全 11 SE・BGM・遅延読み上げが発火しない
  {
    const { audio, timers, instances } = loadAudioSandbox();
    audio.configure({ isSoundEnabled: () => false });
    audio.playCorrectSound();
    audio.playDamageSound(false);
    audio.playDamageSound(true);
    audio.playShieldBlockSound();
    audio.playHealSound();
    audio.playItemUseSound();
    audio.playWarpSound();
    audio.playDropSound('rare');
    audio.playLevelUpSound();
    audio.playTimerTickSound();
    audio.playBossAppearSound();
    audio.playReviveSound();
    audio.playClearBgm(true);
    audio.scheduleClearBgm(false);
    let spoken = 0;
    const timerId = audio.scheduleSpeechAfterSe(() => {
      spoken += 1;
    });
    timers.advance(1000);
    assert.equal(timerId, null);
    assert.equal(spoken, 0);
    assert.equal(instances.length, 0, 'ミュート中は AudioContext 自体を生成しない');
  }

  // 7. configure コールバックが例外を投げた場合は安全側 false 扱い
  {
    const { audio, instances } = loadAudioSandbox();
    audio.configure({
      isSoundEnabled: () => {
        throw new Error('broken predicate');
      },
    });
    audio.playCorrectSound();
    assert.equal(instances.length, 0);
  }
});

test('EigoAudio: 480ms 遅延読み上げスケジューラ（遅延・キャンセル・上書き・条件再検証）', () => {
  const { audio, timers } = loadAudioSandbox();
  let soundOn = true;
  let inQuiz = true;
  audio.configure({
    isSoundEnabled: () => soundOn,
    canAutoSpeak: () => inQuiz,
  });

  // 479ms で未発火、480ms で 1 回発火
  const log = [];
  const id = audio.scheduleSpeechAfterSe(() => log.push('first'));
  assert.notEqual(id, null);
  timers.advance(479);
  assert.deepEqual(log, []);
  timers.advance(1);
  assert.deepEqual(log, ['first']);

  // cancelScheduledSpeech で中止
  audio.scheduleSpeechAfterSe(() => log.push('canceled'));
  timers.advance(200);
  audio.cancelScheduledSpeech();
  timers.advance(500);
  assert.deepEqual(log, ['first']);

  // 連続スケジュールで古い方が上書きキャンセル
  audio.scheduleSpeechAfterSe(() => log.push('old'), { delayMs: 200 });
  audio.scheduleSpeechAfterSe(() => log.push('new'), { delayMs: 480 });
  timers.advance(300);
  assert.deepEqual(log, ['first'], '古い予約は上書きキャンセル済み');
  timers.advance(180);
  assert.deepEqual(log, ['first', 'new']);

  // 発火直前に canAutoSpeak が false なら未発火
  audio.scheduleSpeechAfterSe(() => log.push('left-quiz'));
  timers.advance(200);
  inQuiz = false;
  timers.advance(400);
  assert.deepEqual(log, ['first', 'new']);
  inQuiz = true;

  // 発火直前に isSoundEnabled が false なら未発火
  audio.scheduleSpeechAfterSe(() => log.push('muted'));
  timers.advance(200);
  soundOn = false;
  timers.advance(400);
  assert.deepEqual(log, ['first', 'new']);
  soundOn = true;

  // 非関数・speakFn 例外でも安全
  assert.equal(audio.scheduleSpeechAfterSe(null), null);
  audio.scheduleSpeechAfterSe(() => {
    throw new Error('tts error');
  });
  timers.advance(500);
  assert.deepEqual(log, ['first', 'new']);
});

test('EigoAudio: Web Audio 非対応・webkitAudioContext・コンストラクタ/合成例外・closed 再生成耐性', () => {
  // 1. AudioContext / webkitAudioContext 未定義環境
  {
    const { audio, timers } = loadAudioSandbox({ mode: 'noWebAudio' });
    assert.equal(audio.getAudioContext(), null);
    audio.unlock();
    audio.playCorrectSound();
    audio.playDamageSound(true);
    audio.playClearBgm(true);
    audio.scheduleClearBgm(false);
    timers.advance(300);
    audio.stopClearBgm();
  }

  // 2. webkitAudioContext のみの旧 Safari 互換環境
  {
    const { audio, instances } = loadAudioSandbox({ mode: 'webkitOnly' });
    audio.playCorrectSound();
    assert.equal(instances.length, 1);
    assert.equal(instances[0].oscillators.length, 2);
  }

  // 3. コンストラクタ例外環境
  {
    const { audio } = loadAudioSandbox({ audioOptions: { throwOnConstruct: true } });
    assert.equal(audio.getAudioContext(), null);
    audio.unlock();
    audio.playCorrectSound();
    audio.playClearBgm(false);
  }

  // 4. 合成メソッド例外環境
  {
    const { audio } = loadAudioSandbox({ audioOptions: { throwOnSynth: true } });
    audio.playCorrectSound();
    audio.playClearBgm(true);
    audio.stopClearBgm();
  }

  // 5. AudioContext が closed 状態なら次回 getAudioContext() で再生成
  {
    const { audio, instances } = loadAudioSandbox();
    const ctx1 = audio.getAudioContext();
    ctx1.state = 'closed';
    const ctx2 = audio.getAudioContext();
    assert.notEqual(ctx1, ctx2);
    assert.equal(instances.length, 2);
  }
});

// ---------------------------------------------------------------------------
// 12. クラウド同期・名前変更 UI モジュール（EigoCloudSyncUI / Task #42）
// ---------------------------------------------------------------------------
console.log('\n[12] クラウド同期・名前変更 UI モジュール（EigoCloudSyncUI / Task #42）');

function createMockClassList() {
  const set = new Set();
  return {
    add(...names) {
      for (const n of names) set.add(String(n));
    },
    remove(...names) {
      for (const n of names) set.delete(String(n));
    },
    toggle(name, force) {
      const key = String(name);
      if (force === undefined) {
        if (set.has(key)) {
          set.delete(key);
          return false;
        }
        set.add(key);
        return true;
      }
      if (force) {
        set.add(key);
        return true;
      }
      set.delete(key);
      return false;
    },
    contains(name) {
      return set.has(String(name));
    },
    values() {
      return [...set];
    },
  };
}

function createMockElement(id, initialHidden = false, htmlSpy = null) {
  const listeners = new Map();
  const attrs = new Map();
  const el = {
    id,
    hidden: initialHidden,
    disabled: false,
    value: '',
    textContent: '',
    focusCount: 0,
    classList: createMockClassList(),
    focus() {
      this.focusCount += 1;
    },
    setAttribute(name, val) {
      attrs.set(String(name), String(val));
    },
    getAttribute(name) {
      return attrs.has(String(name)) ? attrs.get(String(name)) : null;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(event) {
      const ev = typeof event === 'string' ? { type: event } : { ...event };
      if (!('target' in ev)) ev.target = el;
      ev.defaultPrevented = false;
      ev.preventDefault = () => {
        ev.defaultPrevented = true;
      };
      const list = listeners.get(ev.type) || [];
      for (const fn of list) {
        fn(ev);
      }
      return ev;
    },
    listenerCount(type) {
      return (listeners.get(type) || []).length;
    },
    insertAdjacentHTML() {
      if (htmlSpy) htmlSpy.push(`${id}.insertAdjacentHTML`);
      throw new Error(`insertAdjacentHTML forbidden on ${id}`);
    },
  };
  Object.defineProperty(el, 'innerHTML', {
    get() {
      return '';
    },
    set() {
      if (htmlSpy) htmlSpy.push(`${id}.innerHTML`);
      throw new Error(`innerHTML forbidden on ${id}`);
    },
    enumerable: true,
    configurable: true,
  });
  Object.defineProperty(el, 'outerHTML', {
    get() {
      return '';
    },
    set() {
      if (htmlSpy) htmlSpy.push(`${id}.outerHTML`);
      throw new Error(`outerHTML forbidden on ${id}`);
    },
    enumerable: true,
    configurable: true,
  });
  return el;
}

function loadCloudSyncUISandbox(options = {}) {
  const sb = createSandbox(options.initialStorage || {});
  sb.Promise = Promise;
  sb.setTimeout = setTimeout;
  sb.clearTimeout = clearTimeout;
  sb.navigator = { onLine: options.onLine !== undefined ? options.onLine : true };

  const htmlSinkCalls = [];
  const hiddenByDefault = new Set([
    'cloud-sync-controls',
    'cloud-sync-settings-btn',
    'cloud-conflict-modal',
    'cloud-sync-settings-modal',
    'cloud-sync-settings-feedback',
    'player-name-rename-modal',
    'player-name-rename-error',
    'player-name-sub-notice',
    'player-name-error',
  ]);
  const allIds = [
    'cloud-sync-controls',
    'cloud-sync-status',
    'cloud-auth-btn',
    'cloud-sync-settings-btn',
    'cloud-conflict-modal',
    'cloud-conflict-cloud-detail',
    'cloud-conflict-local-detail',
    'cloud-use-cloud-btn',
    'cloud-use-local-btn',
    'cloud-conflict-cancel-btn',
    'cloud-sync-settings-modal',
    'cloud-sync-settings-close-btn',
    'cloud-sync-settings-state',
    'cloud-sync-settings-ranking-status',
    'cloud-sync-manual-push-btn',
    'cloud-sync-manual-pull-btn',
    'cloud-sync-logout-btn',
    'cloud-sync-settings-feedback',
    'player-name-rename-modal',
    'player-name-rename-current',
    'player-name-rename-form',
    'player-name-rename-input',
    'player-name-rename-error',
    'player-name-rename-submit-btn',
    'player-name-rename-cancel-btn',
    'player-name-setup-form',
    'player-name-input',
    'player-name-save-btn',
    'player-name-sub-notice',
    'player-name-error',
  ];

  const domMap = new Map();
  for (const id of allIds) {
    domMap.set(id, createMockElement(id, hiddenByDefault.has(id), htmlSinkCalls));
  }
  sb.document = {
    getElementById(id) {
      return domMap.get(id) || null;
    },
  };

  const windowListeners = new Map();
  sb.addEventListener = (type, fn) => {
    if (!windowListeners.has(type)) windowListeners.set(type, []);
    windowListeners.get(type).push(fn);
  };
  sb.removeEventListener = (type, fn) => {
    const arr = windowListeners.get(type);
    if (!arr) return;
    const idx = arr.indexOf(fn);
    if (idx !== -1) arr.splice(idx, 1);
  };
  sb.dispatchWindowEvent = (type) => {
    const arr = windowListeners.get(type) || [];
    for (const fn of [...arr]) fn({ type });
  };
  sb.windowListenerCount = (type) => (windowListeners.get(type) || []).length;

  const confirmQueue = [];
  const confirmMessages = [];
  let defaultConfirmResult = true;
  sb.confirm = (msg) => {
    confirmMessages.push(String(msg));
    return confirmQueue.length > 0 ? confirmQueue.shift() : defaultConfirmResult;
  };

  if (options.cloudSync !== undefined) {
    sb.EigoCloudSync = options.cloudSync;
  }
  if (options.ranking !== undefined) {
    sb.EigoRanking = options.ranking;
  }

  const code = fs.readFileSync(path.join(ROOT, 'js/cloud-sync-ui.js'), 'utf8');
  vm.runInContext(code, sb, { filename: 'js/cloud-sync-ui.js' });

  return {
    sb,
    ui: sb.EigoCloudSyncUI,
    storage: sb.EigoStorage,
    el: (id) => domMap.get(id),
    htmlSinkCalls,
    confirmMessages,
    pushConfirm: (...results) => confirmQueue.push(...results),
    setDefaultConfirm: (val) => {
      defaultConfirmResult = Boolean(val);
    },
  };
}

function flushMicrotasks() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

test('EigoCloudSyncUI: 純粋ヘルパー（isCloudOffline / formatCloudSummaryText / getNameReserveErrorMessage）', () => {
  const { sb, ui } = loadCloudSyncUISandbox({ onLine: true });

  // isCloudOffline
  assert.equal(ui.isCloudOffline(null), false);
  assert.equal(ui.isCloudOffline({ status: 'synced' }), false);
  assert.equal(ui.isCloudOffline({ status: 'offline' }), true);
  sb.navigator.onLine = false;
  assert.equal(ui.isCloudOffline({ status: 'synced' }), true);
  assert.equal(ui.isCloudOffline(null), true);
  sb.navigator.onLine = true;

  // formatCloudSummaryText
  assert.equal(ui.formatCloudSummaryText(null), '-');
  assert.equal(ui.formatCloudSummaryText(undefined), '-');
  assert.equal(
    ui.formatCloudSummaryText({
      playerName: 'Ken',
      level: 12,
      exp: 1450,
      historyCount: 84,
      hasAutosave: true,
    }),
    '主人公：Ken\nLv.12（1450 EXP）\n学習記録：84問\n中断データ：あり'
  );
  assert.equal(
    ui.formatCloudSummaryText({
      playerName: '名もなき見習い',
      level: 1,
      exp: 0,
      historyCount: 0,
      hasAutosave: false,
    }),
    '主人公：名もなき見習い\nLv.1（0 EXP）\n学習記録：0問\n中断データ：なし'
  );

  // getNameReserveErrorMessage
  assert.equal(
    ui.getNameReserveErrorMessage({ status: 'taken' }),
    'この名前はすでに他の冒険者が使用しています。別の名前を入力してください。'
  );
  assert.equal(
    ui.getNameReserveErrorMessage({ status: 'offline' }),
    '通信できる場所で名前を設定してください。'
  );
  assert.equal(
    ui.getNameReserveErrorMessage({ status: 'invalid', message: 'カスタム不正理由' }),
    'カスタム不正理由'
  );
  assert.equal(
    ui.getNameReserveErrorMessage({ status: 'invalid' }),
    '名前の登録に失敗しました。しばらくしてからもう一度お試しください。'
  );
  assert.equal(
    ui.getNameReserveErrorMessage({ status: 'web_crypto_unavailable' }),
    'お使いの環境では名前の確認ができません。HTTPS接続または対応ブラウザでお試しください。'
  );
  assert.equal(
    ui.getNameReserveErrorMessage(null),
    '名前の登録に失敗しました。しばらくしてからもう一度お試しください。'
  );
  assert.equal(
    ui.getNameReserveErrorMessage({ status: 'unknown_err' }),
    '名前の登録に失敗しました。しばらくしてからもう一度お試しください。'
  );
});

test('EigoCloudSyncUI: 同期バー描画（renderCloudSyncUI 全状態・init 前耐性・設定モーダル連動）', () => {
  let currentSyncState = { status: 'signed_out', signedIn: false };
  const { ui, el, storage } = loadCloudSyncUISandbox({
    cloudSync: {
      getState: () => currentSyncState,
      init: () => true,
    },
  });

  // init() 前に呼んでも ensureElements() により例外なく動作する
  assert.equal(ui.hasOpenModal(), false);
  ui.updatePlayerNameFormState();
  assert.equal(el('player-name-setup-form').hidden, false);

  // disabled / null
  ui.openCloudSyncSettingsModal();
  assert.equal(el('cloud-sync-settings-modal').hidden, false);
  ui.renderCloudSyncUI({ status: 'disabled', signedIn: false });
  assert.equal(el('cloud-sync-controls').hidden, true);
  assert.equal(el('cloud-sync-settings-modal').hidden, true);

  ui.renderCloudSyncUI(null);
  assert.equal(el('cloud-sync-controls').hidden, true);

  // signed_out
  currentSyncState = { status: 'signed_out', signedIn: false };
  ui.renderCloudSyncUI(currentSyncState);
  assert.equal(el('cloud-sync-controls').hidden, false);
  assert.equal(el('cloud-sync-status').textContent, '💾 この端末のみ');
  assert.deepEqual(el('cloud-sync-status').classList.values(), []);
  assert.equal(el('cloud-auth-btn').hidden, false);
  assert.equal(el('cloud-auth-btn').disabled, false);
  assert.equal(el('cloud-auth-btn').textContent, '☁️ Googleログイン');
  assert.equal(el('cloud-auth-btn').getAttribute('aria-label'), 'Googleログインでクラウド同期');
  assert.equal(el('cloud-sync-settings-btn').hidden, true);

  // signing_in
  currentSyncState = { status: 'signing_in', signedIn: false, message: 'ログイン中…' };
  ui.renderCloudSyncUI(currentSyncState);
  assert.equal(el('cloud-sync-status').classList.contains('is-syncing'), true);
  assert.equal(el('cloud-sync-status').textContent, '⏳ ログイン中…');
  assert.equal(el('cloud-auth-btn').disabled, true);

  // syncing（message 省略時デフォルト）
  currentSyncState = { status: 'syncing', signedIn: true };
  ui.renderCloudSyncUI(currentSyncState);
  assert.equal(el('cloud-sync-status').classList.contains('is-syncing'), true);
  assert.equal(el('cloud-sync-status').textContent, '⏳ 同期中…');
  assert.equal(el('cloud-auth-btn').hidden, true);
  assert.equal(el('cloud-sync-settings-btn').hidden, false);

  // synced + 同期設定モーダル表示中の連動更新
  ui.openCloudSyncSettingsModal();
  assert.equal(el('cloud-sync-settings-ranking-status').textContent, '主人公名を設定すると自動参加');
  storage.setPlayerName('HeroSync');
  currentSyncState = { status: 'synced', signedIn: true };
  ui.renderCloudSyncUI(currentSyncState);
  assert.equal(el('cloud-sync-status').classList.contains('is-synced'), true);
  assert.equal(el('cloud-sync-status').textContent, '☁️ 同期済み');
  assert.equal(el('cloud-sync-settings-state').textContent, 'ON（常時）');
  assert.equal(el('cloud-sync-settings-ranking-status').textContent, '参加中（強制）');

  // offline
  currentSyncState = { status: 'offline', signedIn: true };
  ui.renderCloudSyncUI(currentSyncState);
  assert.equal(el('cloud-sync-status').classList.contains('is-offline'), true);
  assert.equal(el('cloud-sync-status').textContent, '⚠️ オフライン保存中');
  assert.equal(el('cloud-sync-settings-state').textContent, 'ON（常時・オフライン待機中）');

  // error
  currentSyncState = { status: 'error', signedIn: true, message: '通信失敗' };
  ui.renderCloudSyncUI(currentSyncState);
  assert.equal(el('cloud-sync-status').classList.contains('is-error'), true);
  assert.equal(el('cloud-sync-status').textContent, '⚠️ 通信失敗');

  currentSyncState = { status: 'error', signedIn: true };
  ui.renderCloudSyncUI(currentSyncState);
  assert.equal(el('cloud-sync-status').textContent, '⚠️ 同期エラー');

  // ログアウト遷移時に開いていた同期設定モーダルが自動で閉じる
  currentSyncState = { status: 'signed_out', signedIn: false };
  ui.renderCloudSyncUI(currentSyncState);
  assert.equal(el('cloud-sync-settings-modal').hidden, true);
});

await asyncTest('EigoCloudSyncUI: 主人公名フォーム（EigoCloudSync 未ロード/disabled ゲスト登録・ログイン中オフライン/オンライン・reject 復帰）', async () => {
  // 1. EigoCloudSync 未ロード時のゲスト主人公名登録
  {
    const { ui, el, storage, pushConfirm, confirmMessages } = loadCloudSyncUISandbox();
    let renderCalls = 0;
    const toasts = [];
    const initOk = ui.init({
      onRenderLevelCard: () => {
        renderCalls += 1;
      },
      onShowToast: (msg) => {
        toasts.push(msg);
      },
    });
    assert.equal(initOk, false, 'EigoCloudSync 未ロード時は false');
    assert.equal(el('cloud-sync-controls').hidden, true);
    assert.equal(el('player-name-save-btn').disabled, false);
    assert.equal(el('player-name-sub-notice').hidden, false);
    assert.match(el('player-name-sub-notice').textContent, /未ログインで設定した名前/);

    // バリデーション失敗（空白）
    el('player-name-input').value = '   ';
    el('player-name-setup-form').dispatchEvent('submit');
    assert.equal(el('player-name-error').hidden, false);
    assert.equal(el('player-name-input').focusCount, 1);
    assert.equal(confirmMessages.length, 0);

    // confirm キャンセル → 保存されない
    el('player-name-input').value = 'GuestHero';
    pushConfirm(false);
    el('player-name-setup-form').dispatchEvent('submit');
    assert.equal(confirmMessages.length, 1);
    assert.match(confirmMessages[0], /後からGoogleログイン/);
    assert.equal(storage.hasPlayerName(), false);

    // confirm 承認 → ローカル保存・フォーム非表示・コールバック発火
    pushConfirm(true);
    el('player-name-setup-form').dispatchEvent('submit');
    assert.equal(storage.getPlayerName(), 'GuestHero');
    assert.equal(el('player-name-setup-form').hidden, true);
    assert.equal(renderCalls, 1);
    assert.deepEqual(toasts, ['🧙 主人公「GuestHero」が誕生した！']);
  }

  // 2. EigoCloudSync が disabled 状態でもゲスト登録可能
  {
    const { ui, el, storage } = loadCloudSyncUISandbox({
      cloudSync: {
        getState: () => ({ status: 'disabled', signedIn: false }),
        init: (cbs) => {
          cbs.onStateChange({ status: 'disabled', signedIn: false });
          return false;
        },
      },
    });
    assert.equal(ui.init(), false);
    assert.equal(el('cloud-sync-controls').hidden, true);
    el('player-name-input').value = 'DisabledOk';
    el('player-name-setup-form').dispatchEvent('submit');
    assert.equal(storage.getPlayerName(), 'DisabledOk');
    assert.equal(el('player-name-setup-form').hidden, true);
  }

  // 3. ログイン中＋オフライン制御・online/offline 追従・予約失敗/reject/成功→pushNow→publishOwnRanking
  {
    let syncState = { status: 'offline', signedIn: true };
    let reserveHandler = async () => ({ ok: true });
    let pushNowResult = true;
    let publishCalls = 0;

    const { sb, ui, el, storage } = loadCloudSyncUISandbox({
      onLine: false,
      cloudSync: {
        getState: () => syncState,
        init: (cbs) => {
          cbs.onStateChange(syncState);
          return true;
        },
        reservePlayerName: (name) => reserveHandler(name),
        pushNow: async () => pushNowResult,
      },
      ranking: {
        publishOwnRanking: async () => {
          publishCalls += 1;
        },
      },
    });

    let renderCalls = 0;
    const toasts = [];
    ui.init({
      onRenderLevelCard: () => {
        renderCalls += 1;
      },
      onShowToast: (msg) => {
        toasts.push(msg);
      },
    });

    // ログイン＋オフライン時は決定ボタン無効＆警告
    assert.equal(el('player-name-save-btn').disabled, true);
    assert.equal(el('player-name-sub-notice').classList.contains('is-offline-warning'), true);
    assert.equal(el('player-name-sub-notice').textContent, '通信できる場所で名前を設定してください。');

    // オフライン送信はブロック
    el('player-name-input').value = 'CloudHero';
    el('player-name-setup-form').dispatchEvent('submit');
    assert.equal(el('player-name-error').hidden, false);
    assert.equal(el('player-name-error').textContent, '通信できる場所で名前を設定してください。');

    // 同期設定モーダルを開いた状態で online イベント発火 → フォームとモーダル双方を即時更新
    ui.openCloudSyncSettingsModal();
    assert.equal(el('cloud-sync-settings-state').textContent, 'ON（常時・オフライン待機中）');
    sb.navigator.onLine = true;
    syncState = { status: 'synced', signedIn: true };
    sb.dispatchWindowEvent('online');
    assert.equal(el('player-name-save-btn').disabled, false);
    assert.equal(el('player-name-sub-notice').hidden, true);
    assert.equal(el('cloud-sync-settings-state').textContent, 'ON（常時）');

    // offline イベント発火で再び無効化
    sb.navigator.onLine = false;
    sb.dispatchWindowEvent('offline');
    assert.equal(el('player-name-save-btn').disabled, true);
    assert.equal(el('cloud-sync-settings-state').textContent, 'ON（常時・オフライン待機中）');

    // オンラインへ戻して reservePlayerName 失敗（taken）→ エラー表示＆ボタン復帰
    sb.navigator.onLine = true;
    sb.dispatchWindowEvent('online');
    reserveHandler = async () => ({ ok: false, status: 'taken' });
    el('player-name-input').value = 'TakenName';
    el('player-name-setup-form').dispatchEvent('submit');
    assert.equal(el('player-name-save-btn').disabled, true, '予約実行中はボタン無効');
    await flushMicrotasks();
    assert.equal(el('player-name-save-btn').disabled, false, '失敗後にボタン復帰');
    assert.match(el('player-name-error').textContent, /すでに他の冒険者が使用/);
    assert.equal(storage.hasPlayerName(), false);

    // reservePlayerName Promise reject → エラー表示＆ボタン復帰
    reserveHandler = () => Promise.reject(new Error('network boom'));
    el('player-name-input').value = 'RejectName';
    el('player-name-setup-form').dispatchEvent('submit');
    assert.equal(el('player-name-save-btn').disabled, true);
    await flushMicrotasks();
    assert.equal(el('player-name-save-btn').disabled, false, 'reject 後もボタン復帰');
    assert.equal(el('player-name-error').hidden, false);
    assert.equal(storage.hasPlayerName(), false);

    // reservePlayerName 成功 → 保存・トースト・pushNow → publishOwnRanking
    reserveHandler = async () => ({ ok: true });
    pushNowResult = true;
    el('player-name-input').value = 'CloudHero';
    el('player-name-setup-form').dispatchEvent('submit');
    await flushMicrotasks();
    assert.equal(storage.getPlayerName(), 'CloudHero');
    assert.equal(el('player-name-setup-form').hidden, true);
    assert.equal(renderCalls, 1);
    assert.deepEqual(toasts, ['🧙 主人公「CloudHero」が誕生した！']);
    assert.equal(publishCalls, 1);
  }

  // 4. pushNow が false を返す場合は publishOwnRanking 非呼出／pushNow 非関数の場合は直接呼出
  {
    let publishCalls = 0;
    const { ui, el } = loadCloudSyncUISandbox({
      cloudSync: {
        getState: () => ({ status: 'synced', signedIn: true }),
        init: () => true,
        reservePlayerName: async () => ({ ok: true }),
        pushNow: async () => false,
      },
      ranking: {
        publishOwnRanking: async () => {
          publishCalls += 1;
        },
      },
    });
    ui.init();
    el('player-name-input').value = 'NoPushHero';
    el('player-name-setup-form').dispatchEvent('submit');
    await flushMicrotasks();
    assert.equal(publishCalls, 0, 'pushNow が false なら publishOwnRanking は呼ばれない');
  }
  {
    let publishCalls = 0;
    const { ui, el } = loadCloudSyncUISandbox({
      cloudSync: {
        getState: () => ({ status: 'synced', signedIn: true }),
        init: () => true,
        reservePlayerName: async () => ({ ok: true }),
      },
      ranking: {
        publishOwnRanking: async () => {
          publishCalls += 1;
        },
      },
    });
    ui.init();
    el('player-name-input').value = 'DirectPub';
    el('player-name-setup-form').dispatchEvent('submit');
    await flushMicrotasks();
    assert.equal(publishCalls, 1, 'pushNow 未定義時は直接 publishOwnRanking が呼ばれる');
  }
});

await asyncTest('EigoCloudSyncUI: 3モーダル動作（競合解決・同期設定・重複リネーム）とバックドロップ制御', async () => {
  let cloudCallbacks = null;
  let manualPushHandler = async () => ({ ok: true });
  let manualPullHandler = async () => ({ ok: true });
  let signOutCalls = 0;
  let signInCalls = 0;
  let syncState = { status: 'synced', signedIn: true };

  const { ui, el, storage, pushConfirm } = loadCloudSyncUISandbox({
    cloudSync: {
      getState: () => syncState,
      init: (cbs) => {
        cloudCallbacks = cbs;
        return true;
      },
      signInWithGoogle: () => {
        signInCalls += 1;
      },
      signOut: () => {
        signOutCalls += 1;
      },
      manualPush: () => manualPushHandler(),
      manualPull: () => manualPullHandler(),
    },
  });

  let renderCalls = 0;
  const toasts = [];
  ui.init({
    onRenderLevelCard: () => {
      renderCalls += 1;
    },
    onShowToast: (msg) => {
      toasts.push(msg);
    },
  });

  // Google ログインボタン（未ログイン時のみ signInWithGoogle）
  el('cloud-auth-btn').dispatchEvent('click');
  assert.equal(signInCalls, 0, 'ログイン中は signInWithGoogle を呼ばない');
  syncState = { status: 'signed_out', signedIn: false };
  el('cloud-auth-btn').dispatchEvent('click');
  assert.equal(signInCalls, 1, '未ログイン時は signInWithGoogle を呼ぶ');
  syncState = { status: 'synced', signedIn: true };

  // --- 1. 競合解決モーダル ---
  const conflictLog = [];
  cloudCallbacks.onConflict({
    cloudSummary: { playerName: 'CloudA', level: 5, exp: 300, historyCount: 20, hasAutosave: true },
    localSummary: { playerName: 'LocalB', level: 2, exp: 50, historyCount: 5, hasAutosave: false },
    useCloud: () => conflictLog.push('useCloud'),
    useLocal: () => conflictLog.push('useLocal'),
    cancel: () => conflictLog.push('cancel'),
  });
  assert.equal(el('cloud-conflict-modal').hidden, false);
  assert.match(el('cloud-conflict-cloud-detail').textContent, /主人公：CloudA/);
  assert.match(el('cloud-conflict-local-detail').textContent, /中断データ：なし/);
  // バックドロップクリックでは閉じない
  el('cloud-conflict-modal').dispatchEvent({ type: 'click', target: el('cloud-conflict-modal') });
  assert.equal(el('cloud-conflict-modal').hidden, false);
  // useCloud 実行・再クリックしても二重発火しない
  el('cloud-use-cloud-btn').dispatchEvent('click');
  el('cloud-use-cloud-btn').dispatchEvent('click');
  assert.equal(el('cloud-conflict-modal').hidden, true);
  assert.deepEqual(conflictLog, ['useCloud']);

  // useLocal & cancel
  ui.openCloudConflictModal({ useLocal: () => conflictLog.push('useLocal') });
  el('cloud-use-local-btn').dispatchEvent('click');
  assert.deepEqual(conflictLog, ['useCloud', 'useLocal']);
  ui.openCloudConflictModal({ cancel: () => conflictLog.push('cancel') });
  el('cloud-conflict-cancel-btn').dispatchEvent('click');
  assert.deepEqual(conflictLog, ['useCloud', 'useLocal', 'cancel']);

  // --- 2. 同期設定モーダル ---
  el('cloud-sync-settings-btn').dispatchEvent('click');
  assert.equal(el('cloud-sync-settings-modal').hidden, false);
  assert.equal(el('cloud-sync-settings-feedback').hidden, true);

  // manualPush: 成功 / offline / 失敗 / reject
  manualPushHandler = async () => ({ ok: true });
  el('cloud-sync-manual-push-btn').dispatchEvent('click');
  assert.equal(el('cloud-sync-manual-push-btn').disabled, true);
  await flushMicrotasks();
  assert.equal(el('cloud-sync-manual-push-btn').disabled, false);
  assert.equal(el('cloud-sync-settings-feedback').textContent, '✅ クラウドへ最新データを保存しました。');
  assert.equal(el('cloud-sync-settings-feedback').classList.contains('is-error'), false);

  manualPushHandler = async () => ({ ok: false, reason: 'offline' });
  el('cloud-sync-manual-push-btn').dispatchEvent('click');
  await flushMicrotasks();
  assert.equal(el('cloud-sync-settings-feedback').classList.contains('is-error'), true);
  assert.match(el('cloud-sync-settings-feedback').textContent, /オフラインのため保存できません/);

  manualPushHandler = async () => ({ ok: false, reason: 'error' });
  el('cloud-sync-manual-push-btn').dispatchEvent('click');
  await flushMicrotasks();
  assert.equal(el('cloud-sync-settings-feedback').textContent, '⚠️ クラウドへの保存に失敗しました。');

  manualPushHandler = () => Promise.reject(new Error('push rejected'));
  el('cloud-sync-manual-push-btn').dispatchEvent('click');
  await flushMicrotasks();
  assert.equal(el('cloud-sync-manual-push-btn').disabled, false);
  assert.equal(el('cloud-sync-settings-feedback').classList.contains('is-error'), true);
  assert.equal(el('cloud-sync-settings-feedback').textContent, '⚠️ クラウドへの保存に失敗しました。');

  // manualPull: 成功 / no_cloud_data / offline / 失敗 / reject
  manualPullHandler = async () => ({ ok: true });
  el('cloud-sync-manual-pull-btn').dispatchEvent('click');
  assert.equal(el('cloud-sync-manual-pull-btn').disabled, true);
  await flushMicrotasks();
  assert.equal(el('cloud-sync-manual-pull-btn').disabled, false);
  assert.equal(el('cloud-sync-settings-feedback').textContent, '✅ クラウドから最新データを読み込みました。');
  assert.equal(el('cloud-sync-settings-feedback').classList.contains('is-error'), false);

  manualPullHandler = async () => ({ ok: false, reason: 'no_cloud_data' });
  el('cloud-sync-manual-pull-btn').dispatchEvent('click');
  await flushMicrotasks();
  assert.equal(el('cloud-sync-settings-feedback').textContent, 'クラウドにまだ保存データがありません。');
  assert.equal(el('cloud-sync-settings-feedback').classList.contains('is-error'), false);

  manualPullHandler = async () => ({ ok: false, reason: 'offline' });
  el('cloud-sync-manual-pull-btn').dispatchEvent('click');
  await flushMicrotasks();
  assert.equal(el('cloud-sync-settings-feedback').classList.contains('is-error'), true);
  assert.match(el('cloud-sync-settings-feedback').textContent, /オフラインのため読み込めません/);

  manualPullHandler = () => Promise.reject(new Error('pull rejected'));
  el('cloud-sync-manual-pull-btn').dispatchEvent('click');
  await flushMicrotasks();
  assert.equal(el('cloud-sync-manual-pull-btn').disabled, false);
  assert.equal(el('cloud-sync-settings-feedback').textContent, '⚠️ クラウドからの読み込みを完了できませんでした。');

  // ログアウト confirm キャンセル / 承認
  pushConfirm(false);
  el('cloud-sync-logout-btn').dispatchEvent('click');
  assert.equal(el('cloud-sync-settings-modal').hidden, false);
  assert.equal(signOutCalls, 0);

  pushConfirm(true);
  el('cloud-sync-logout-btn').dispatchEvent('click');
  assert.equal(el('cloud-sync-settings-modal').hidden, true);
  assert.equal(signOutCalls, 1);

  // バックドロップクリックで閉じる（子要素クリックでは閉じない）
  ui.openCloudSyncSettingsModal();
  el('cloud-sync-settings-modal').dispatchEvent({ type: 'click', target: el('cloud-sync-settings-state') });
  assert.equal(el('cloud-sync-settings-modal').hidden, false);
  el('cloud-sync-settings-modal').dispatchEvent({ type: 'click', target: el('cloud-sync-settings-modal') });
  assert.equal(el('cloud-sync-settings-modal').hidden, true);

  // --- 3. 重複リネームモーダル ---
  ui.openCloudSyncSettingsModal();
  let renameHandler = async () => ({ ok: true, name: 'RenamedHero' });
  let dupCancelCalls = 0;
  cloudCallbacks.onNameDuplicate({
    currentName: 'DupHero',
    rename: (name) => renameHandler(name),
    cancel: () => {
      dupCancelCalls += 1;
    },
  });
  assert.equal(el('cloud-sync-settings-modal').hidden, true, '重複モーダル表示前に同期設定モーダルを閉じる');
  assert.equal(el('player-name-rename-modal').hidden, false);
  assert.equal(el('player-name-rename-current').textContent, 'DupHero');
  assert.equal(el('player-name-rename-input').value, '');
  assert.ok(el('player-name-rename-input').focusCount >= 1);

  // バックドロップクリックでは閉じない
  el('player-name-rename-modal').dispatchEvent({ type: 'click', target: el('player-name-rename-modal') });
  assert.equal(el('player-name-rename-modal').hidden, false);

  // バリデーション失敗
  el('player-name-rename-input').value = '   ';
  el('player-name-rename-form').dispatchEvent('submit');
  assert.equal(el('player-name-rename-error').hidden, false);

  // taken 失敗 → ボタン復帰＆エラー
  renameHandler = async () => ({ ok: false, status: 'taken' });
  el('player-name-rename-input').value = 'TakenAgain';
  el('player-name-rename-form').dispatchEvent('submit');
  assert.equal(el('player-name-rename-submit-btn').disabled, true);
  await flushMicrotasks();
  assert.equal(el('player-name-rename-submit-btn').disabled, false);
  assert.match(el('player-name-rename-error').textContent, /すでに他の冒険者が使用/);

  // reject → ボタン復帰＆エラー
  renameHandler = () => Promise.reject(new Error('rename failed'));
  el('player-name-rename-input').value = 'RejectHero';
  el('player-name-rename-form').dispatchEvent('submit');
  await flushMicrotasks();
  assert.equal(el('player-name-rename-submit-btn').disabled, false);
  assert.equal(el('player-name-rename-error').textContent, '名前の変更に失敗しました。');

  // 成功 → 閉鎖・フォーム更新・onRenderLevelCard・onShowToast
  renameHandler = async (name) => {
    storage.renamePlayerNameForDuplicate(name);
    return { ok: true, name };
  };
  el('player-name-rename-input').value = 'FreshHero';
  el('player-name-rename-form').dispatchEvent('submit');
  await flushMicrotasks();
  assert.equal(el('player-name-rename-modal').hidden, true);
  assert.equal(el('player-name-setup-form').hidden, true);
  assert.equal(renderCalls, 1);
  assert.deepEqual(toasts, ['🧙 主人公名を「FreshHero」に変更して同期しました！']);

  // キャンセルボタン
  cloudCallbacks.onNameDuplicate({
    currentName: 'DupHero2',
    rename: async () => ({ ok: true }),
    cancel: () => {
      dupCancelCalls += 1;
    },
  });
  el('player-name-rename-cancel-btn').dispatchEvent('click');
  el('player-name-rename-cancel-btn').dispatchEvent('click');
  assert.equal(el('player-name-rename-modal').hidden, true);
  assert.equal(dupCancelCalls, 1);
});

await asyncTest('EigoCloudSyncUI: 二重 init() ガード・onDataApplied 後同期・キーボード連携・ランキング安全呼出・XSS textContent 徹底', async () => {
  let cloudCallbacks = null;
  const appliedLog = [];
  const { sb, ui, el, storage, htmlSinkCalls } = loadCloudSyncUISandbox({
    cloudSync: {
      getState: () => ({ status: 'synced', signedIn: true }),
      init: (cbs) => {
        cloudCallbacks = cbs;
        return true;
      },
      signOut: () => {},
    },
  });

  // 1. init() を 2 回呼んでもリスナーが重複登録されず、hooks は最新へ更新される
  ui.init({ onDataApplied: () => appliedLog.push('old') });
  ui.init({ onDataApplied: (src) => appliedLog.push(`new:${src}`) });
  assert.equal(sb.windowListenerCount('online'), 1, 'online リスナーは 1 回のみ');
  assert.equal(sb.windowListenerCount('offline'), 1, 'offline リスナーは 1 回のみ');
  assert.equal(el('player-name-setup-form').listenerCount('submit'), 1);
  assert.equal(el('cloud-sync-manual-push-btn').listenerCount('click'), 1);

  // 2. onDataApplied で hooks 実行後にフォーム＆開いている同期設定モーダルが最新 Storage 状態へ更新
  ui.openCloudSyncSettingsModal();
  assert.equal(el('cloud-sync-settings-ranking-status').textContent, '主人公名を設定すると自動参加');
  storage.setPlayerName('AppliedHero');
  cloudCallbacks.onDataApplied('manual_pull');
  assert.deepEqual(appliedLog, ['new:manual_pull']);
  assert.equal(el('player-name-setup-form').hidden, true);
  assert.equal(el('cloud-sync-settings-ranking-status').textContent, '参加中（強制）');

  // 3. hasOpenModal()（3モーダル単体それぞれで true）と handleEscapeKey()
  ui.closeCloudSyncSettingsModal();
  assert.equal(ui.hasOpenModal(), false);
  assert.equal(ui.handleEscapeKey(), false);

  ui.openCloudSyncSettingsModal();
  assert.equal(ui.hasOpenModal(), true, '同期設定モーダル単体で true');
  assert.equal(ui.handleEscapeKey(), true);
  assert.equal(ui.hasOpenModal(), false);
  assert.equal(ui.handleEscapeKey(), false);

  ui.openCloudConflictModal({});
  assert.equal(ui.hasOpenModal(), true, '競合モーダル単体で true');
  ui.closeCloudConflictModal();
  assert.equal(ui.hasOpenModal(), false);

  ui.openPlayerNameRenameModal({ currentName: 'Solo' });
  assert.equal(ui.hasOpenModal(), true, '重複リネームモーダル単体で true');
  ui.closePlayerNameRenameModal();
  assert.equal(ui.hasOpenModal(), false);

  let escConflictCancels = 0;
  let escDupCancels = 0;
  ui.openCloudConflictModal({
    cancel: () => {
      escConflictCancels += 1;
    },
  });
  ui.openPlayerNameRenameModal({
    currentName: 'X',
    cancel: () => {
      escDupCancels += 1;
    },
  });
  ui.openCloudSyncSettingsModal();
  assert.equal(ui.handleEscapeKey(), true);
  assert.equal(ui.hasOpenModal(), false);
  assert.equal(escConflictCancels, 1);
  assert.equal(escDupCancels, 1);
  assert.equal(ui.handleEscapeKey(), false, '再呼出で二重 cancel しない');
  assert.equal(escConflictCancels, 1);
  assert.equal(escDupCancels, 1);

  // 4. publishOwnRanking / deleteOwnRanking: 未ロード・成功・同期例外・reject すべて無害化
  sb.EigoRanking = undefined;
  await ui.publishOwnRanking();
  await ui.deleteOwnRanking();

  let pubOk = 0;
  let delOk = 0;
  sb.EigoRanking = {
    publishOwnRanking: async () => {
      pubOk += 1;
    },
    deleteOwnRanking: async () => {
      delOk += 1;
    },
  };
  await ui.publishOwnRanking();
  await ui.deleteOwnRanking();
  assert.equal(pubOk, 1);
  assert.equal(delOk, 1);

  sb.EigoRanking = {
    publishOwnRanking: () => {
      throw new Error('sync throw');
    },
    deleteOwnRanking: () => Promise.reject(new Error('async reject')),
  };
  await ui.publishOwnRanking();
  await ui.deleteOwnRanking();

  // 5. XSS ペイロードを各描画へ渡しても textContent のみ使用され innerHTML 等は一切呼ばれない
  const xss = '<img src=x onerror=alert(1)>';
  ui.renderCloudSyncUI({ status: 'error', signedIn: true, message: xss });
  assert.equal(el('cloud-sync-status').textContent, `⚠️ ${xss}`);
  ui.openCloudConflictModal({
    cloudSummary: { playerName: xss, level: 1, exp: 0, historyCount: 0, hasAutosave: false },
    localSummary: { playerName: xss, level: 2, exp: 10, historyCount: 1, hasAutosave: true },
  });
  assert.ok(el('cloud-conflict-cloud-detail').textContent.includes(xss));
  ui.openPlayerNameRenameModal({ currentName: xss });
  assert.equal(el('player-name-rename-current').textContent, xss);
  assert.equal(
    ui.getNameReserveErrorMessage({ status: 'invalid', message: xss }),
    xss
  );
  assert.deepEqual(htmlSinkCalls, [], 'innerHTML / outerHTML / insertAdjacentHTML は一度も呼ばれない');
});

await asyncTest('EigoCloudSyncUI 回帰: rename 非同期レース遮断・reservePlayerName 二重送信防止・null モーダル Escape 閉鎖', async () => {
  // 1. handlePlayerNameRenameSubmit: dup1 pending 中に dup2 切替/キャンセル後、dup1 の遅延失敗/reject/成功が一切干渉しない
  {
    const { ui, el } = loadCloudSyncUISandbox({
      cloudSync: {
        getState: () => ({ status: 'synced', signedIn: true }),
        init: () => true,
      },
    });
    let renderCalls = 0;
    const toasts = [];
    ui.init({
      onRenderLevelCard: () => {
        renderCalls += 1;
      },
      onShowToast: (msg) => {
        toasts.push(msg);
      },
    });

    // ケース A: dup1 遅延失敗が送信中 dup2 のボタン disabled とエラー表示へ干渉しない
    let resolveDup1Fail;
    let resolveDup2A;
    ui.openPlayerNameRenameModal({
      currentName: 'Dup1A',
      rename: () => new Promise((r) => { resolveDup1Fail = r; }),
    });
    el('player-name-rename-input').value = 'NewName1A';
    el('player-name-rename-form').dispatchEvent('submit');
    assert.equal(el('player-name-rename-submit-btn').disabled, true);

    ui.openPlayerNameRenameModal({
      currentName: 'Dup2A',
      rename: () => new Promise((r) => { resolveDup2A = r; }),
    });
    el('player-name-rename-input').value = 'NewName2A';
    el('player-name-rename-form').dispatchEvent('submit');
    assert.equal(el('player-name-rename-submit-btn').disabled, true);

    resolveDup1Fail({ ok: false, status: 'taken' });
    await flushMicrotasks();
    assert.equal(el('player-name-rename-submit-btn').disabled, true, '古い dup1 失敗で dup2 のボタンが誤解除されない');
    assert.equal(el('player-name-rename-error').hidden, true, '古い dup1 のエラーが表示されない');
    assert.equal(el('player-name-rename-modal').hidden, false);

    // ケース B: dup1 遅延 reject が送信中 dup2 のボタン disabled へ干渉しない
    let rejectDup1;
    let resolveDup2B;
    ui.openPlayerNameRenameModal({
      currentName: 'Dup1B',
      rename: () => new Promise((_r, rej) => { rejectDup1 = rej; }),
    });
    el('player-name-rename-input').value = 'NewName1B';
    el('player-name-rename-form').dispatchEvent('submit');

    ui.openPlayerNameRenameModal({
      currentName: 'Dup2B',
      rename: () => new Promise((r) => { resolveDup2B = r; }),
    });
    el('player-name-rename-input').value = 'NewName2B';
    el('player-name-rename-form').dispatchEvent('submit');
    assert.equal(el('player-name-rename-submit-btn').disabled, true);

    rejectDup1(new Error('stale reject'));
    await flushMicrotasks();
    assert.equal(el('player-name-rename-submit-btn').disabled, true, '古い dup1 reject で dup2 のボタンが誤解除されない');
    assert.equal(el('player-name-rename-error').hidden, true);
    assert.equal(el('player-name-rename-modal').hidden, false);

    // ケース C: dup1 遅延成功が dup2 モーダルを誤閉鎖・トースト誤発火しない（dup2 自身のみ反映）
    let resolveDup1Success;
    let resolveDup2C;
    ui.openPlayerNameRenameModal({
      currentName: 'Dup1C',
      rename: () => new Promise((r) => { resolveDup1Success = r; }),
    });
    el('player-name-rename-input').value = 'StaleSuccess';
    el('player-name-rename-form').dispatchEvent('submit');

    ui.openPlayerNameRenameModal({
      currentName: 'Dup2C',
      rename: () => new Promise((r) => { resolveDup2C = r; }),
    });
    el('player-name-rename-input').value = 'ActiveHero';
    el('player-name-rename-form').dispatchEvent('submit');

    resolveDup1Success({ ok: true, name: 'StaleSuccess' });
    await flushMicrotasks();
    assert.equal(el('player-name-rename-modal').hidden, false, '古い dup1 成功で dup2 モーダルが誤閉鎖されない');
    assert.equal(el('player-name-rename-submit-btn').disabled, true);
    assert.equal(renderCalls, 0);
    assert.deepEqual(toasts, []);

    resolveDup2C({ ok: true, name: 'ActiveHero' });
    await flushMicrotasks();
    assert.equal(el('player-name-rename-modal').hidden, true, '現在の dup2 成功で正常に閉鎖');
    assert.equal(renderCalls, 1);
    assert.deepEqual(toasts, ['🧙 主人公名を「ActiveHero」に変更して同期しました！']);

    // ケース D: キャンセル後に dup1 が遅延成功してもトースト・コールバック非発火
    let resolveCanceledDup;
    ui.openPlayerNameRenameModal({
      currentName: 'DupCancel',
      rename: () => new Promise((r) => { resolveCanceledDup = r; }),
      cancel: () => {},
    });
    el('player-name-rename-input').value = 'AfterCancel';
    el('player-name-rename-form').dispatchEvent('submit');
    el('player-name-rename-cancel-btn').dispatchEvent('click');
    resolveCanceledDup({ ok: true, name: 'AfterCancel' });
    await flushMicrotasks();
    assert.equal(renderCalls, 1);
    assert.deepEqual(toasts, ['🧙 主人公名を「ActiveHero」に変更して同期しました！']);

    // 未決 Promise を安全にクリーンアップ
    resolveDup2A({ ok: false, status: 'taken' });
    resolveDup2B({ ok: false, status: 'taken' });
    await flushMicrotasks();
  }

  // 2. reservePlayerName() 実行中に updatePlayerNameFormState() / online 発火でもボタン無効維持＆二重送信防止
  {
    let reserveCalls = 0;
    let resolveReserve;
    const { sb, ui, el, confirmMessages } = loadCloudSyncUISandbox({
      onLine: true,
      cloudSync: {
        getState: () => ({ status: 'synced', signedIn: true }),
        init: () => true,
        reservePlayerName: () => {
          reserveCalls += 1;
          return new Promise((r) => {
            resolveReserve = r;
          });
        },
        pushNow: async () => true,
      },
    });
    ui.init();

    el('player-name-input').value = 'NoDouble';
    el('player-name-setup-form').dispatchEvent('submit');
    assert.equal(reserveCalls, 1);
    assert.equal(confirmMessages.length, 1);
    assert.equal(el('player-name-save-btn').disabled, true);

    // 実行中に updatePlayerNameFormState() や online イベントが来ても無効維持
    ui.updatePlayerNameFormState();
    sb.dispatchWindowEvent('online');
    assert.equal(el('player-name-save-btn').disabled, true, '予約実行中は online/状態更新でもボタン無効を維持');

    // 実行中の再 submit はブロック（confirm も reservePlayerName も再実行されない）
    el('player-name-setup-form').dispatchEvent('submit');
    assert.equal(confirmMessages.length, 1, '予約実行中は二重 confirm しない');
    assert.equal(reserveCalls, 1, '予約実行中は二重 reservePlayerName しない');

    // 失敗で終了後は .finally でフラグ解除されボタン復帰し、再送信可能
    resolveReserve({ ok: false, status: 'taken' });
    await flushMicrotasks();
    assert.equal(el('player-name-save-btn').disabled, false, '予約完了後にボタン復帰');

    el('player-name-input').value = 'RetryHero';
    el('player-name-setup-form').dispatchEvent('submit');
    assert.equal(reserveCalls, 2, '復帰後は再送信可能');
    resolveReserve({ ok: true });
    await flushMicrotasks();
    assert.equal(el('player-name-setup-form').hidden, true);
  }

  // 3. activeCloudConflict / activeNameDuplicate が null でも可視モーダルを Escape で確実に閉じる
  {
    const { ui, el } = loadCloudSyncUISandbox();
    ui.openCloudConflictModal(null);
    ui.openPlayerNameRenameModal(null);
    assert.equal(el('cloud-conflict-modal').hidden, false);
    assert.equal(el('player-name-rename-modal').hidden, false);
    assert.equal(ui.hasOpenModal(), true);
    assert.equal(ui.handleEscapeKey(), true);
    assert.equal(el('cloud-conflict-modal').hidden, true);
    assert.equal(el('player-name-rename-modal').hidden, true);
    assert.equal(ui.hasOpenModal(), false);
    assert.equal(ui.handleEscapeKey(), false);
  }
});

// ===========================================================================
// Task #43 分割 4 モジュール用 共通モック DOM・仮想タイマー ヘルパー
// ===========================================================================

function createFakeTimers() {
  let now = 100000;
  let nextId = 1;
  const tasks = new Map();

  function setTimeoutFn(fn, delay = 0) {
    const id = nextId++;
    tasks.set(id, { id, fn, at: now + Math.max(0, Number(delay) || 0), interval: null });
    return id;
  }
  function clearTimeoutFn(id) {
    tasks.delete(id);
  }
  function setIntervalFn(fn, interval = 0) {
    const ms = Math.max(1, Number(interval) || 1);
    const id = nextId++;
    tasks.set(id, { id, fn, at: now + ms, interval: ms });
    return id;
  }
  function clearIntervalFn(id) {
    tasks.delete(id);
  }
  function advance(ms) {
    const target = now + Math.max(0, Number(ms) || 0);
    while (true) {
      let nextTask = null;
      for (const t of tasks.values()) {
        if (t.at <= target && (!nextTask || t.at < nextTask.at || (t.at === nextTask.at && t.id < nextTask.id))) {
          nextTask = t;
        }
      }
      if (!nextTask) break;
      now = nextTask.at;
      if (nextTask.interval !== null) {
        nextTask.at = now + nextTask.interval;
      } else {
        tasks.delete(nextTask.id);
      }
      nextTask.fn();
    }
    now = target;
  }
  return {
    now: () => now,
    setTimeout: setTimeoutFn,
    clearTimeout: clearTimeoutFn,
    setInterval: setIntervalFn,
    clearInterval: clearIntervalFn,
    advance,
    pendingCount: () => tasks.size,
  };
}

function createRichMockElement(id, opts = {}) {
  const classes = new Set(opts.classes || []);
  const attrs = new Map();
  const listeners = new Map();
  const styleProps = new Map();
  let innerHtmlVal = '';
  const el = {
    id,
    tagName: (opts.tagName || 'DIV').toUpperCase(),
    hidden: Boolean(opts.hidden),
    disabled: Boolean(opts.disabled),
    value: opts.value || '',
    title: '',
    textContent: '',
    placeholder: '',
    dataset: { ...(opts.dataset || {}) },
    children: [],
    offsetWidth: 0,
    focusCount: 0,
    _queryResults: new Map(),
    style: {
      width: '',
      setProperty(k, v) {
        styleProps.set(k, String(v));
      },
      getPropertyValue(k) {
        return styleProps.get(k) || '';
      },
    },
    classList: {
      add(...cls) {
        cls.forEach((c) => {
          if (c) classes.add(c);
        });
      },
      remove(...cls) {
        cls.forEach((c) => classes.delete(c));
      },
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) {
            classes.delete(c);
            return false;
          }
          classes.add(c);
          return true;
        }
        if (force) classes.add(c);
        else classes.delete(c);
        return Boolean(force);
      },
      contains(c) {
        return classes.has(c);
      },
      values() {
        return [...classes];
      },
    },
    focus() {
      el.focusCount += 1;
    },
    setAttribute(name, val) {
      attrs.set(String(name), String(val));
    },
    getAttribute(name) {
      return attrs.has(String(name)) ? attrs.get(String(name)) : null;
    },
    removeAttribute(name) {
      attrs.delete(String(name));
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(event) {
      const ev = typeof event === 'string' ? { type: event } : { ...event };
      if (!('target' in ev)) ev.target = el;
      ev.defaultPrevented = false;
      ev.preventDefault = () => {
        ev.defaultPrevented = true;
      };
      ev.stopPropagation = () => {};
      for (const fn of [...(listeners.get(ev.type) || [])]) {
        fn(ev);
      }
      return ev;
    },
    listenerCount(type) {
      return (listeners.get(type) || []).length;
    },
    appendChild(child) {
      el.children.push(child);
      return child;
    },
    querySelectorAll(sel) {
      if (el._queryResults.has(sel)) return el._queryResults.get(sel);
      return [];
    },
    setQueryResult(sel, list) {
      el._queryResults.set(sel, list);
    },
    closest(sel) {
      if (opts.closestMap && sel in opts.closestMap) return opts.closestMap[sel];
      if (sel.startsWith('.') && classes.has(sel.slice(1))) return el;
      if (sel.includes('[data-')) return el;
      return null;
    },
    insertAdjacentHTML() {
      if (opts.htmlSpy) opts.htmlSpy.push(`${id}.insertAdjacentHTML`);
      if (opts.forbidHtmlSink) throw new Error(`insertAdjacentHTML forbidden on ${id}`);
    },
  };
  Object.defineProperty(el, 'innerHTML', {
    get() {
      return innerHtmlVal;
    },
    set(val) {
      if (opts.htmlSpy) opts.htmlSpy.push(`${id}.innerHTML`);
      if (opts.forbidHtmlSink) throw new Error(`innerHTML forbidden on ${id}`);
      innerHtmlVal = String(val === null || val === undefined ? '' : val);
      el.children = [];
    },
    enumerable: true,
    configurable: true,
  });
  Object.defineProperty(el, 'outerHTML', {
    get() {
      return '';
    },
    set() {
      if (opts.htmlSpy) opts.htmlSpy.push(`${id}.outerHTML`);
      if (opts.forbidHtmlSink) throw new Error(`outerHTML forbidden on ${id}`);
    },
    enumerable: true,
    configurable: true,
  });
  return el;
}

function loadAppModulesSandbox(moduleFiles, options = {}) {
  const sb = createSandbox(options.initialStorage || {});
  const timers = createFakeTimers();
  sb.setTimeout = timers.setTimeout;
  sb.clearTimeout = timers.clearTimeout;
  sb.setInterval = timers.setInterval;
  sb.clearInterval = timers.clearInterval;
  sb.Promise = Promise;

  const domMap = new Map();
  const docListeners = new Map();
  const htmlSpy = [];
  const hiddenIds = new Set(options.hiddenIds || []);
  const forbidHtmlIds = new Set(options.forbidHtmlIds || []);

  function getOrCreateEl(id) {
    if (!domMap.has(id)) {
      domMap.set(
        id,
        createRichMockElement(id, {
          hidden: hiddenIds.has(id),
          forbidHtmlSink: Boolean(options.forbidAllHtml) || forbidHtmlIds.has(id),
          htmlSpy,
        })
      );
    }
    return domMap.get(id);
  }

  for (const id of options.elementIds || []) {
    getOrCreateEl(id);
  }

  sb.document = {
    activeElement: null,
    getElementById(id) {
      return domMap.get(id) || null;
    },
    createElement(tag) {
      return createRichMockElement(`created:${tag}`, { tagName: tag });
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    dispatchEvent(event) {
      const ev = typeof event === 'string' ? { type: event } : { ...event };
      ev.defaultPrevented = false;
      ev.preventDefault = () => {
        ev.defaultPrevented = true;
      };
      for (const fn of [...(docListeners.get(ev.type) || [])]) {
        fn(ev);
      }
      return ev;
    },
    listenerCount(type) {
      return (docListeners.get(type) || []).length;
    },
  };

  const confirmQueue = [];
  const confirmMessages = [];
  sb.confirm = (msg) => {
    confirmMessages.push(String(msg));
    return confirmQueue.length > 0 ? confirmQueue.shift() : true;
  };
  sb.scrollTo = () => {};

  if (options.audio) sb.EigoAudio = options.audio;
  if (options.theme) sb.EigoTheme = options.theme;
  if (options.battleRecordUI) sb.EigoBattleRecordUI = options.battleRecordUI;

  for (const rel of moduleFiles) {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(code, sb, { filename: rel });
  }

  return {
    sb,
    timers,
    el: (id) => domMap.get(id),
    htmlSpy,
    confirmMessages,
    pushConfirm: (...vals) => confirmQueue.push(...vals),
  };
}

function createDefaultAppState(sb) {
  return {
    view: 'setup',
    selectedChapterIds: new Set(sb.EigoQuestionBank.getChapters().map((c) => c.id)),
    selectedPatternIds: new Set(sb.EigoGrading.PATTERN_ORDER),
    studyMode: 'normal',
    selectedInputModes: new Set(['choice', 'typing']),
    includedFlagLevels: new Set(sb.EigoStorage.FLAG_LEVELS),
    includedDifficulties: new Set(sb.EigoStorage.DIFFICULTY_LEVELS),
    soundEnabled: true,
    theme: 'system',
    buffs: {
      overdrive: { active: false, guaranteedLeft: 0 },
      darkAegis: { active: false, guaranteedLeft: 0 },
    },
    dungeonState: null,
    dungeonStreak: 1,
    pendingTownReturn: false,
    pendingReviveInfo: null,
    recordsReturnView: 'setup',
    session: null,
    recordsFilter: {
      chapterId: 'all',
      patternId: 'all',
      flag: 'all',
      difficulty: 'all',
      status: 'all',
    },
  };
}

function damageToHp(storage, targetHp) {
  while (storage.getHp() > targetHp) {
    const diff = storage.getHp() - targetHp;
    storage.applyDamage(Math.min(3, diff));
  }
}

// ---------------------------------------------------------------------------
// 13. EigoQuizSession 単体・回帰テスト（Task #43）
// ---------------------------------------------------------------------------
console.log('\n[13] EigoQuizSession（セッション・タイマー・オートセーブ／Task #43）');

test('EigoQuizSession: 純粋ユーティリティ・3段階フラグ絞り込み＆苦手ソート・createSession / appendNextBossQuestion', () => {
  const { sb } = loadAppModulesSandbox(['js/quiz-session.js'], { forbidAllHtml: true });
  const qs = sb.EigoQuizSession;
  const st = createDefaultAppState(sb);
  qs.init({ getState: () => st });

  assert.equal(qs.QUESTIONS_PER_SET, 10);
  assert.equal(qs.BOSS_MAX_HP, 3);
  assert.equal(qs.normalizeDungeonStreak(0), 1);
  assert.equal(qs.normalizeDungeonStreak(-3), 1);
  assert.equal(qs.normalizeDungeonStreak(NaN), 1);
  assert.equal(qs.normalizeDungeonStreak(1500), 999);
  assert.equal(qs.normalizeDungeonStreak(4.9), 4);

  assert.equal(qs.sanitizeNonNegativeInt(true), 0);
  assert.equal(qs.sanitizeNonNegativeInt(false), 0);
  assert.equal(qs.sanitizeNonNegativeInt(-5), 0);
  assert.equal(qs.sanitizeNonNegativeInt('abc'), 0);
  assert.equal(qs.sanitizeNonNegativeInt(12.8), 12);

  // 3段階フラグ絞り込み
  const all = qs.getAllQuestions();
  assert.ok(all.length >= 20);
  sb.EigoStorage.setFlagLevel(all[0].key, 1);
  sb.EigoStorage.setFlagLevel(all[1].key, 2);
  sb.EigoStorage.setFlagLevel(all[2].key, 0);
  st.includedFlagLevels = new Set([1]);
  const onlyLv1 = qs.getSelectedPool(st);
  assert.equal(onlyLv1.length, 1);
  assert.equal(onlyLv1[0].key, all[0].key);
  st.includedFlagLevels = new Set(sb.EigoStorage.FLAG_LEVELS);

  // 和訳のみ × typing のみは候補 0 件
  const jaOnlyState = {
    ...st,
    selectedPatternIds: new Set(['en_to_ja_sentence', 'en_to_ja_word']),
    selectedInputModes: new Set(['typing']),
  };
  assert.equal(qs.getRawSelectedPool(jaOnlyState).length, 0);
  assert.equal(qs.createSession(null, null, { state: jaOnlyState }), null);

  // 苦手ソート（正答率昇順→直近不正解優先）
  const qA = all[0];
  const qB = all[1];
  const qC = all[2];
  sb.EigoStorage.recordResult(qA.key, true);
  sb.EigoStorage.recordResult(qA.key, false); // 50%, last=false
  sb.EigoStorage.recordResult(qB.key, false);
  sb.EigoStorage.recordResult(qB.key, true); // 50%, last=true
  sb.EigoStorage.recordResult(qC.key, false); // 0%, last=false
  const weakSorted = qs.getWeakQuestionsFromPool([qB, qA, qC]);
  assert.deepEqual(
    weakSorted.map((q) => q.key),
    [qC.key, qA.key, qB.key],
    '正答率昇順→同率は直近不正解優先'
  );

  // createSession（通常 10問・ボスあり / advanceDungeon / retry 記録なし）
  const created = qs.createSession();
  assert.ok(created && created.session);
  assert.equal(created.session.questions.length, 10);
  assert.equal(created.session.bossHp, 3);
  assert.equal(created.session.bossMaxHp, 3);
  assert.equal(created.shouldStartNewRun, true);
  assert.equal(qs.isBossQuestion(created.session), false);
  created.session.currentIndex = 9;
  assert.equal(qs.isBossQuestion(created.session), true);

  st.dungeonState = created.dungeonState;
  st.dungeonStreak = 2;
  const adv = qs.createSession(null, null, { advanceDungeon: true });
  assert.equal(adv.dungeonStreak, 3);
  assert.equal(adv.shouldStartNewRun, false);

  const retry = qs.createSession([qA, qB], 'retry', { recordHistory: false });
  assert.equal(retry.session.bossHp, 0);
  assert.equal(retry.shouldStartNewRun, false);
  assert.equal(qs.isBossQuestion(retry.session), false);

  // appendNextBossQuestion（直近5問重複回避＋固定モード維持）
  const fixedChoiceState = { ...st, selectedInputModes: new Set(['choice']) };
  const bossRes = qs.createSession(null, null, { state: fixedChoiceState });
  bossRes.session.currentIndex = 9;
  assert.equal(qs.appendNextBossQuestion(bossRes.session), true);
  assert.equal(bossRes.session.questions.length, 11);
  assert.equal(bossRes.session.questionInputModes[10], 'choice');
  bossRes.session.bossHp = 0;
  bossRes.session.currentIndex = 10;
  assert.equal(qs.appendNextBossQuestion(bossRes.session), false, 'ボスHP 0では追加しない');
});

test('EigoQuizSession: タイマー（一時停止・!paused連打保護・クランプ・世代キャンセル・3-2-1警告＆時間切れ）', () => {
  const { sb, timers, el } = loadAppModulesSandbox(['js/quiz-session.js'], {
    elementIds: ['quiz-timer-wrap', 'quiz-timer-text', 'quiz-timer-fill'],
    hiddenIds: ['quiz-timer-wrap'],
    forbidAllHtml: true,
  });
  const qs = sb.EigoQuizSession;
  const st = createDefaultAppState(sb);
  st.view = 'quiz';
  st.session = { answered: false };

  const warnings = [];
  let timeouts = 0;
  qs.init({
    getState: () => st,
    now: timers.now,
    onTimerTickWarning: (s) => warnings.push(s),
    onTimerTimeout: () => {
      timeouts += 1;
    },
  });

  // 制限時間とフォーマット
  assert.equal(qs.getTimeLimitSeconds({ patternId: 'en_to_ja_word' }, 'choice'), 30);
  assert.equal(qs.getTimeLimitSeconds({ patternId: 'en_to_ja_sentence' }, 'choice'), 60);
  assert.equal(qs.getTimeLimitSeconds({ patternId: 'ja_to_en_word' }, 'typing'), 60);
  assert.equal(qs.getTimeLimitSeconds({ patternId: 'ja_to_en_sentence' }, 'typing'), 180);
  assert.equal(qs.formatTimerSeconds(60), '⏱ 1:00');
  assert.equal(qs.formatTimerSeconds(59), '⏱ 59秒');
  assert.equal(qs.formatTimerSeconds(125), '⏱ 2:05');

  // 15秒開始 → 5秒経過で is-warning、連打 resumeTimer() でも停滞しない
  qs.startTimer(15);
  assert.equal(el('quiz-timer-wrap').hidden, false);
  timers.advance(2500);
  qs.resumeTimer(); // !paused なので lastTickAt を上書きしない
  timers.advance(2500);
  assert.equal(qs.getTimerState().remainingMs, 10000);
  assert.equal(el('quiz-timer-wrap').classList.contains('is-warning'), true);
  assert.equal(el('quiz-timer-wrap').classList.contains('is-danger'), false);

  // 一時停止中は時間経過しても減らない
  qs.pauseTimer();
  timers.advance(5000);
  assert.equal(qs.getTimerState().remainingMs, 10000);

  // KO 解説中（pendingTownReturn）は再開しない
  st.pendingTownReturn = true;
  qs.resumeTimer();
  assert.equal(qs.getTimerState().paused, true);
  st.pendingTownReturn = false;

  // 再開 → クランプテスト（超過時のみ短縮）
  qs.resumeTimer();
  assert.equal(qs.clampTimerLimit(30), false, '残り10秒に30秒クランプは据え置き');
  assert.equal(qs.clampTimerLimit(4), true, '残り10秒に4秒クランプは短縮');
  assert.equal(qs.getTimerState().remainingMs, 4000);

  // 4秒経過で 3,2,1 警告＋タイムアウト 1回
  timers.advance(4100);
  assert.deepEqual(warnings, [3, 2, 1]);
  assert.equal(timeouts, 1);
  assert.equal(el('quiz-timer-wrap').classList.contains('is-danger'), true);

  // 世代キャンセル: stopTimer() 後に時間経過しても進まない
  qs.startTimer(5);
  timers.advance(1000);
  qs.stopTimer();
  timers.advance(10000);
  assert.equal(timeouts, 1, 'stopTimer 後はタイムアウトしない');
});

test('EigoQuizSession: オートセーブ復元・異常値サニタイズ・不整合/完了済み掃除・破棄・二重init・XSS textContent徹底', () => {
  const { sb, el, htmlSpy } = loadAppModulesSandbox(['js/quiz-session.js'], {
    elementIds: [
      'quiz-timer-wrap',
      'quiz-timer-text',
      'quiz-timer-fill',
      'autosave-banner',
      'autosave-banner-detail',
      'autosave-resume-btn',
      'autosave-discard-btn',
    ],
    hiddenIds: ['autosave-banner'],
    forbidAllHtml: true,
  });
  const qs = sb.EigoQuizSession;
  const storage = sb.EigoStorage;
  const st = createDefaultAppState(sb);

  let resumeCalls = 0;
  let discardCalls = 0;
  let publishCalls = 0;
  qs.init({ getState: () => st, onResumeSession: () => (resumeCalls += 100) });
  qs.init({
    getState: () => st,
    onResumeSession: () => (resumeCalls += 1),
    onDiscardAutosave: () => (discardCalls += 1),
    onPublishRanking: () => (publishCalls += 1),
  });
  assert.equal(el('autosave-resume-btn').listenerCount('click'), 1, '二重 init でもリスナーは 1 回');
  assert.equal(el('autosave-discard-btn').listenerCount('click'), 1);

  // 異常値含むオートセーブのサニタイズ復元＋XSS ダンジョン名の textContent 描画
  const created = qs.createSession();
  const xssDungeon = { dungeon: { id: 'd001', name: '<img src=x onerror=alert(1)>', type: 'cave' }, floorLabel: 'B1F' };
  created.session.dungeonState = xssDungeon;
  created.session.dungeonStreak = 3;
  created.session.currentIndex = 1;
  created.session.bossHp = 2;
  created.session.bossAccumulatedExp = 40;
  st.session = created.session;
  st.dungeonState = xssDungeon;
  st.dungeonStreak = 3;

  const payload = qs.buildAutosavePayload(created.session, st);
  assert.equal(payload.v, 1);
  assert.equal(payload.questionKeys.length, 10);
  qs.saveAutosave(created.session);

  qs.renderAutosaveBanner();
  assert.equal(el('autosave-banner').hidden, false);
  assert.ok(el('autosave-banner-detail').textContent.includes('<img src=x onerror=alert(1)>'));
  assert.ok(el('autosave-banner-detail').textContent.includes('🔥 3連戦目'));
  assert.ok(el('autosave-banner-detail').textContent.includes('2 / 10問目'));

  // 異常値改ざんデータでも安全復元
  const tampered = qs.restoreAutosaveSession({
    ...payload,
    dungeonStreak: -99,
    totalGainedExp: true,
    bossHp: 999,
    bossAccumulatedExp: -50,
    questionInputModes: ['typing', 'evil', 'choice'],
  });
  assert.equal(tampered.ok, true);
  assert.equal(tampered.dungeonStreak, 1);
  assert.equal(tampered.session.totalGainedExp, 0);
  assert.equal(tampered.session.bossHp, 3);
  assert.equal(tampered.session.bossAccumulatedExp, 0);
  assert.equal(tampered.session.questionInputModes.length, 10);

  // 再開ボタンクリックで onResumeSession が 1 回発火
  el('autosave-resume-btn').dispatchEvent('click');
  assert.equal(resumeCalls, 1);

  // 完了済みオートセーブは renderAutosaveBanner で自動掃除＆公開ランキング通知
  sb.EigoBattleStats.startNewRun(xssDungeon);
  storage.saveAutosave({ ...payload, currentIndex: 9, answered: true });
  qs.renderAutosaveBanner();
  assert.equal(el('autosave-banner').hidden, true);
  assert.equal(storage.loadAutosave(), null);
  assert.ok(publishCalls >= 1);

  // 不整合キーのオートセーブは resumeFromAutosave で掃除
  const pubBeforeMismatch = publishCalls;
  sb.EigoBattleStats.startNewRun(xssDungeon);
  storage.saveAutosave({ ...payload, questionKeys: ['non_existent_key_xyz'] });
  assert.equal(qs.resumeFromAutosave(), null);
  assert.equal(storage.loadAutosave(), null);
  assert.equal(publishCalls, pubBeforeMismatch + 1);

  // 破棄ボタンで掃除＆連戦リセット＆onDiscardAutosave
  storage.saveAutosave(payload);
  st.dungeonStreak = 5;
  el('autosave-discard-btn').dispatchEvent('click');
  assert.equal(storage.loadAutosave(), null);
  assert.equal(st.dungeonStreak, 1);
  assert.equal(discardCalls, 1);

  assert.deepEqual(htmlSpy, [], 'EigoQuizSession は innerHTML/outerHTML/insertAdjacentHTML を一切呼ばない');
});

// ---------------------------------------------------------------------------
// 14. EigoEffectsUI 単体・回帰テスト（Task #43）
// ---------------------------------------------------------------------------
console.log('\n[14] EigoEffectsUI（共通部品・敵ステージ・演出・ピンチ・モーダル／Task #43）');

test('EigoEffectsUI: 共通描画部品（escapeHtml / renderHpInto hp===1限定 / renderFlagGroupHtml XSS防御）', () => {
  const { sb } = loadAppModulesSandbox(['js/effects-ui.js']);
  const fx = sb.EigoEffectsUI;
  const storage = sb.EigoStorage;

  assert.equal(fx.escapeHtml('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
  assert.equal(fx.getStatusLabel('weak'), '苦手');
  assert.equal(fx.getStatusLabel('mastered'), 'マスター');
  assert.equal(fx.getStatusLabel('learning'), '学習中');
  assert.equal(fx.getStatusLabel('unknown'), '未挑戦');

  // renderHpInto: .is-low は hp === 1 のみ（#40 統一）、overrideHp: 0 は全空・.is-low なし（#38）
  const heartsEl = createRichMockElement('h');
  const textEl = createRichMockElement('t');
  damageToHp(storage, 3);
  fx.renderHpInto(heartsEl, textEl);
  assert.equal(textEl.textContent, '3 / 10');
  assert.equal(heartsEl.classList.contains('is-low'), false, 'HP 3 では .is-low なし');
  damageToHp(storage, 1);
  fx.renderHpInto(heartsEl, textEl);
  assert.equal(textEl.textContent, '1 / 10');
  assert.equal(heartsEl.classList.contains('is-low'), true, 'HP 1 のみ .is-low あり');
  fx.renderHpInto(heartsEl, textEl, { overrideHp: 0 });
  assert.equal(textEl.textContent, '0 / 10');
  assert.equal(heartsEl.classList.contains('is-low'), false, 'overrideHp: 0 では .is-low なし');
  assert.equal((heartsEl.innerHTML.match(/is-empty/g) || []).length, 10);

  // renderFlagGroupHtml XSS 防御
  const xssKey = 'k" onclick="alert(1)';
  const flagHtml = fx.renderFlagGroupHtml(xssKey);
  assert.ok(!flagHtml.includes('onclick="alert(1)"'), '属性インジェクションがエスケープされる');
  assert.ok(flagHtml.includes('&quot;'));
  assert.ok(fx.renderHistoryStripHtml([true, false]).includes('is-ok'));
});

test('EigoEffectsUI: 敵・ボスステージ（雑魚/ボス/retry非表示/遅延img.onerror世代遮断/演出・ピンチ4段階・KO Escape保護・二重init）', () => {
  const elementIds = [
    'quiz-enemy-stage',
    'quiz-enemy-badge',
    'quiz-enemy-name',
    'quiz-boss-hp-wrap',
    'quiz-boss-hp-bars',
    'quiz-boss-hp-text',
    'quiz-enemy-art',
    'quiz-card',
    'judge-overlay',
    'judge-mark',
    'judge-exp-badge',
    'rare-flash-overlay',
    'low-hp-vignette',
    'quiz-low-hp-badge',
    'hint-flash-popup',
    'hint-flash-sec',
    'hint-flash-body',
    'hint-flash-bar-fill',
    'drop-toast',
    'drop-toast-kicker',
    'drop-toast-icon',
    'drop-toast-name',
    'drop-toast-sub',
    'effect-toast',
    'levelup-toast',
    'levelup-toast-text',
    'levelup-toast-title',
    'boss-appear-overlay',
    'boss-appear-name',
    'revive-overlay',
    'revive-penalty-text',
    'revive-continue-btn',
    'help-open-btn',
    'help-modal',
    'help-close-btn',
  ];
  const hiddenIds = [
    'quiz-enemy-stage',
    'quiz-enemy-badge',
    'quiz-boss-hp-wrap',
    'low-hp-vignette',
    'quiz-low-hp-badge',
    'hint-flash-popup',
    'drop-toast',
    'effect-toast',
    'levelup-toast',
    'boss-appear-overlay',
    'revive-overlay',
    'help-modal',
  ];
  const audioLog = [];
  const { sb, timers, el } = loadAppModulesSandbox(['js/quiz-session.js', 'js/effects-ui.js'], {
    elementIds,
    hiddenIds,
  });
  const fx = sb.EigoEffectsUI;
  const storage = sb.EigoStorage;
  const st = createDefaultAppState(sb);

  // ボス HP セグメント 3 本をセット
  const hpSegs = [createRichMockElement('s0'), createRichMockElement('s1'), createRichMockElement('s2')];
  el('quiz-boss-hp-bars').setQueryResult('.quiz-boss-hp-seg', hpSegs);

  let cancelSpeechCalls = 0;
  let reviveClosedCalls = 0;
  const hooksOpt = {
    getState: () => st,
    onCancelAutoSpeech: () => (cancelSpeechCalls += 1),
    onCallAudio: (name, ...args) => audioLog.push([name, ...args]),
    onReviveClosed: () => {
      reviveClosedCalls += 1;
      st.pendingTownReturn = false;
      st.session = null;
    },
  };
  fx.init(hooksOpt);
  fx.init(hooksOpt);
  assert.equal(el('help-open-btn').listenerCount('click'), 1, '二重 init でリスナー重複なし');
  assert.equal(el('revive-continue-btn').listenerCount('click'), 1);

  // 1. ボス描画 → 遅延 img.onerror 世代遮断検証
  const dungeon = sb.EIGO_QUEST_DUNGEONS.DUNGEONS[0];
  const sess = {
    studyMode: 'normal',
    recordHistory: true,
    currentIndex: 9,
    bossHp: 2,
    bossMaxHp: 3,
    dungeonState: { dungeon, floorLabel: 'B1F' },
    dungeonStreak: 1,
    questionMonsters: {},
  };
  const bossMonster = fx.renderEnemyStage(sess, true);
  assert.ok(bossMonster && bossMonster.isBoss);
  assert.equal(el('quiz-card').classList.contains('is-boss-battle'), true);
  assert.equal(el('quiz-boss-hp-text').textContent, 'BOSS HP 2/3');
  assert.equal(hpSegs[2].classList.contains('is-lost'), true);
  const bossImg = el('quiz-enemy-art').children[0];
  assert.ok(bossImg && typeof bossImg.onerror === 'function');

  // 現在世代の img.onerror は固有 SVG へフォールバック
  bossImg.onerror();
  assert.ok(el('quiz-enemy-art').innerHTML.includes('<svg'), '現在世代の img.onerror で SVG フォールバック');

  // 改めてボス描画 → 雑魚へ切り替え後、古いボス img.onerror が発火しても上書きされない
  fx.renderEnemyStage(sess, true);
  const staleBossImg = el('quiz-enemy-art').children[0];
  sess.currentIndex = 0;
  const mobMonster = fx.renderEnemyStage(sess, false);
  assert.equal(mobMonster.isBoss, false);
  assert.equal(el('quiz-card').classList.contains('is-boss-battle'), false);
  const mobHtmlBefore = el('quiz-enemy-art').innerHTML;
  staleBossImg.onerror();
  assert.equal(el('quiz-enemy-art').innerHTML, mobHtmlBefore, '古い世代の img.onerror は上書きしない');

  // retry / recordHistory === false は敵ステージ非表示（#31）
  fx.renderEnemyStage({ ...sess, studyMode: 'retry', recordHistory: false }, false);
  assert.equal(el('quiz-enemy-stage').hidden, true);
  assert.equal(el('quiz-card').classList.contains('is-boss-battle'), false);

  // playEnemyReaction
  fx.renderEnemyStage(sess, false);
  fx.playEnemyReaction(true, true);
  assert.equal(el('quiz-enemy-stage').classList.contains('is-hit'), true);
  fx.playEnemyReaction(true, false);
  assert.equal(el('quiz-enemy-stage').classList.contains('is-defeated'), true);
  fx.playEnemyReaction(false, false);
  assert.equal(el('quiz-enemy-stage').classList.contains('is-attacking'), true);

  // 2. 判定・ドロップ・レアフラッシュ・レベルアップ・ヒント・デリートハーフ・clearTransientQuizEffects
  fx.triggerJudgeEffect(true, { isBossHit: true, bossHp: 2, bossMaxHp: 3 });
  assert.match(el('judge-exp-badge').textContent, /BOSSにダメージ/);
  assert.equal(el('judge-overlay').classList.contains('is-visible'), true);
  fx.showEffectToast('継続トースト');
  fx.showDropToast({
    dropped: true,
    item: { rarity: 'rare', icon: '🌀', fullName: 'ダーク・ワープ', shortDesc: '回避' },
    count: 1,
    maxStock: 3,
  });
  assert.equal(el('rare-flash-overlay').classList.contains('is-flashing'), true);
  fx.showLevelUpToast(1, 2, '見習い', false);
  assert.match(el('levelup-toast-title').textContent, /現在の称号/);
  fx.showLevelUpToast(4, 5, '初級冒険者', true);
  assert.match(el('levelup-toast-title').textContent, /新称号/);
  fx.showBossAppearOverlay('テストボス');
  fx.showGrimoireFlashPopup('ヒント文');
  const fakeBtn = createRichMockElement('choice-1', { classes: ['is-flash-eliminated'] });
  fx.scheduleDeleteHalfReset([fakeBtn], 1000);

  // clearTransientQuizEffects はボス出現・判定・ヒントのみ消し、トーストは維持
  fx.clearTransientQuizEffects();
  assert.equal(el('boss-appear-overlay').hidden, true);
  assert.equal(el('judge-overlay').classList.contains('is-visible'), false);
  assert.equal(el('hint-flash-popup').hidden, true);
  assert.equal(el('effect-toast').hidden, false, 'effectToast は画面遷移後も維持');
  assert.equal(el('drop-toast').hidden, false, 'dropToast は画面遷移後も維持');
  assert.equal(el('levelup-toast').hidden, false, 'levelupToast は画面遷移後も維持');
  timers.advance(3500);
  assert.equal(el('rare-flash-overlay').classList.contains('is-flashing'), false);
  assert.equal(el('drop-toast').hidden, true);
  assert.equal(el('levelup-toast').hidden, true);
  assert.equal(el('effect-toast').hidden, true);

  // 3. ピンチ演出 4 段階（#40）
  st.view = 'setup';
  st.session = sess;
  damageToHp(storage, 1);
  fx.syncLowHpEffect();
  assert.equal(el('low-hp-vignette').hidden, true, '街画面では非表示');

  st.view = 'quiz';
  fx.syncLowHpEffect();
  assert.equal(el('low-hp-vignette').hidden, false);
  assert.equal(el('low-hp-vignette').classList.contains('is-critical'), true);
  assert.equal(el('quiz-low-hp-badge').textContent, '⚠️ ピンチ！');

  storage.healHp(2); // HP 3
  fx.syncLowHpEffect();
  assert.equal(el('low-hp-vignette').classList.contains('is-warn'), true);
  assert.equal(el('low-hp-vignette').classList.contains('is-critical'), false);

  storage.healHp(1); // HP 4
  fx.syncLowHpEffect();
  assert.equal(el('low-hp-vignette').hidden, true);

  st.pendingTownReturn = true;
  fx.syncLowHpEffect();
  assert.equal(el('low-hp-vignette').hidden, false);
  assert.equal(el('low-hp-vignette').classList.contains('is-ko'), true);
  assert.equal(el('quiz-low-hp-badge').textContent, '⚠️ 力尽き…');

  // 4. KO 解説閲覧中（reviveOverlay hidden）は Escape で誤発火しない（#38）
  assert.equal(fx.hasOpenOverlay(), false);
  assert.equal(fx.handleEscapeKey(), false);
  assert.equal(reviveClosedCalls, 0, 'KO解説中の Escape で closeReviveOverlay されない');

  // showReviveOverlay 後にのみ Escape で閉じる
  fx.showReviveOverlay({ lost: 300, leveledDown: false }, 2, { focusContinue: true });
  assert.equal(cancelSpeechCalls, 1);
  assert.equal(el('revive-continue-btn').focusCount, 1);
  assert.equal(fx.hasOpenOverlay(), true);
  assert.equal(fx.handleEscapeKey(), true);
  assert.equal(el('revive-overlay').hidden, true);
  assert.equal(reviveClosedCalls, 1);
  assert.equal(el('effect-toast').hidden, false);

  // ヘルプモーダル開閉
  el('help-open-btn').dispatchEvent('click');
  assert.equal(fx.hasOpenOverlay(), true);
  assert.equal(fx.handleEscapeKey(), true);
  assert.equal(fx.hasOpenOverlay(), false);
});

// ---------------------------------------------------------------------------
// 15. EigoScreensUI 単体・回帰テスト（Task #43）
// ---------------------------------------------------------------------------
console.log('\n[15] EigoScreensUI（街画面・結果画面・戦績タブ④／Task #43）');

test('EigoScreensUI: 街画面フラグ4カード・テーマ切替・結果画面BGM/clearRecorded二重防止・街帰還HP回復・戦績フィルタ6択・攻略中防御・リセット分離・二重init', () => {
  const elementIds = [
    'nav-weak-badge',
    'theme-toggle-btn',
    'records-open-btn',
    'sample-data-notice',
    'mode-normal-btn',
    'mode-weak-btn',
    'setup-weak-count',
    'input-choice-btn',
    'input-typing-btn',
    'chapter-list',
    'chapters-select-all',
    'chapters-clear-all',
    'pattern-list',
    'patterns-select-all',
    'flag-filter-list',
    'flag-filter-select-all',
    'setup-flag-level-0-btn',
    'setup-flag-level-1-btn',
    'setup-flag-level-2-btn',
    'setup-flag-level-3-btn',
    'setup-flag-level-0-count',
    'setup-flag-level-1-count',
    'setup-flag-level-2-count',
    'setup-flag-level-3-count',
    'setup-match-summary',
    'setup-match-hint',
    'start-quiz-btn',
    'setup-player-name',
    'setup-level-badge',
    'setup-level-title',
    'setup-total-exp',
    'setup-level-next',
    'setup-exp-fill',
    'setup-hp-hearts',
    'setup-hp-text',
    'setup-item-strip',
    'result-ring',
    'result-percent',
    'result-heading',
    'result-subtitle',
    'result-exp-summary',
    'result-streak-preview',
    'result-retry-wrong-btn',
    'result-retry-same-btn',
    'result-back-setup-btn',
    'result-item-list',
    'records-reset-level-btn',
    'records-reset-btn',
    'stat-attempted',
    'stat-accuracy',
    'stat-weak',
    'stat-mastered',
    'filter-chapter',
    'filter-pattern',
    'filter-flag',
    'filter-status-group',
    'records-practice-weak-btn',
    'records-list',
    'effect-toast',
    'autosave-banner',
  ];
  const { sb, el, confirmMessages, pushConfirm } = loadAppModulesSandbox(
    ['js/quiz-session.js', 'js/effects-ui.js', 'js/screens-ui.js'],
    { elementIds, hiddenIds: ['effect-toast', 'autosave-banner'] }
  );
  const screens = sb.EigoScreensUI;
  const qs = sb.EigoQuizSession;
  const storage = sb.EigoStorage;
  const st = createDefaultAppState(sb);

  const audioLog = [];
  const viewLog = [];
  const startQuizCalls = [];
  let persistCalls = 0;
  let publishCalls = 0;
  let deleteRankingCalls = 0;
  let resetCleanupCalls = 0;

  qs.init({ getState: () => st });
  sb.EigoEffectsUI.init({ getState: () => st });
  const screenHooks = {
    getState: () => st,
    onPersistSettings: () => (persistCalls += 1),
    onSwitchView: (v) => {
      st.view = v;
      viewLog.push(v);
    },
    onStartQuiz: (...args) => startQuizCalls.push(args),
    onOpenRecordsFromSetup: () => viewLog.push('openRecords'),
    onUpdatePlayerNameForm: () => {},
    onPublishRanking: () => (publishCalls += 1),
    onDeleteRanking: () => (deleteRankingCalls += 1),
    onAfterBattleRecordReset: () => (resetCleanupCalls += 1),
    onCallAudio: (name, ...args) => audioLog.push([name, ...args]),
  };
  screens.init(screenHooks);
  screens.init(screenHooks);
  assert.equal(el('theme-toggle-btn').listenerCount('click'), 1, '二重 init でリスナー重複なし');
  assert.equal(el('result-back-setup-btn').listenerCount('click'), 1);

  // 1. 街画面: フラグ 4 カード件数 & 全 OFF で出発無効化 & すべて ON 復帰
  screens.renderSetupView();
  assert.equal(el('start-quiz-btn').disabled, false);
  assert.match(el('setup-flag-level-3-count').textContent, /該当：\d+問/);
  st.includedFlagLevels.clear();
  screens.renderSetupView();
  assert.equal(el('start-quiz-btn').disabled, true, 'フラグ全OFFで出発無効');
  assert.match(el('setup-match-hint').textContent, /フラグなし/);
  el('flag-filter-select-all').dispatchEvent('click');
  assert.equal(el('start-quiz-btn').disabled, false);
  assert.ok(persistCalls >= 1);

  // テーマ 3 択トグル循環
  el('theme-toggle-btn').dispatchEvent('click');
  assert.equal(st.theme, 'dark');
  el('theme-toggle-btn').dispatchEvent('click');
  assert.equal(st.theme, 'light');
  el('theme-toggle-btn').dispatchEvent('click');
  assert.equal(st.theme, 'system');

  // 2. 結果画面: playBgm: true → BGM/recordFloorClear 1回、引数なし再描画 → 二重再生＆二重計上なし
  const all = qs.getAllQuestions();
  const sess = {
    questions: [all[0], all[1]],
    results: [
      { question: all[0], isCorrect: true, userAnswer: all[0].answer, gainedExp: 10, damageTaken: 0 },
      { question: all[1], isCorrect: true, userAnswer: all[1].answer, gainedExp: 10, damageTaken: 0 },
    ],
    recordHistory: true,
    totalGainedExp: 20,
    dungeonState: { dungeon: sb.EIGO_QUEST_DUNGEONS.DUNGEONS[0], floorLabel: 'B1F' },
    dungeonStreak: 2,
    clearRecorded: false,
  };
  st.session = sess;
  st.dungeonStreak = 2;
  sb.EigoBattleStats.startNewRun(sess.dungeonState);
  screens.renderResultView({ playBgm: true });
  assert.equal(sess.clearRecorded, true);
  assert.equal(sb.EigoBattleStats.getState().totals.clearedFloors, 1);
  assert.deepEqual(
    audioLog.filter((a) => a[0] === 'scheduleClearBgm'),
    [['scheduleClearBgm', true]]
  );
  // フラグ切替再描画相当（引数なし）
  screens.renderResultView();
  assert.equal(sb.EigoBattleStats.getState().totals.clearedFloors, 1, 'clearRecorded で二重計上しない');
  assert.equal(
    audioLog.filter((a) => a[0] === 'scheduleClearBgm').length,
    1,
    '引数なし再描画で BGM 二重再生しない'
  );

  // XSS 防御: 悪意ある主人公名でも結果画面 HTML でエスケープされる
  storage.setPlayerName('<img onerror=1>');
  screens.renderResultView();
  assert.ok(!el('result-exp-summary').innerHTML.includes('<img onerror=1>'), '結果画面の主人公名はエスケープ');

  // 街帰還 HP 回復分岐（HP 未満時のみ回復＋SE＋トースト）
  damageToHp(storage, 6);
  el('result-back-setup-btn').dispatchEvent('click');
  assert.equal(storage.getHp(), storage.MAX_HP);
  assert.equal(st.dungeonStreak, 1);
  assert.ok(audioLog.some((a) => a[0] === 'playHealSound'));
  assert.ok(publishCalls >= 1);
  assert.equal(el('effect-toast').hidden, false);

  const healCountBefore = audioLog.filter((a) => a[0] === 'playHealSound').length;
  el('result-back-setup-btn').dispatchEvent('click');
  assert.equal(
    audioLog.filter((a) => a[0] === 'playHealSound').length,
    healCountBefore,
    'HP 満タン時は回復 SE を鳴らさない'
  );

  // 3. 戦績タブ④: matchesRecordsFilter 6 択統一 ＆ 攻略中ロック ＆ リセット分離
  storage.setFlagLevel(all[0].key, 0);
  storage.setFlagLevel(all[1].key, 1);
  storage.setFlagLevel(all[2].key, 3);
  storage.recordResult(all[1].key, false); // weak
  const s1 = storage.getStats(all[1].key);
  for (const [flagVal, lv, expected] of [
    ['all', 0, true],
    ['0', 0, true],
    ['0', 1, false],
    ['1', 1, true],
    ['1', 2, false],
    ['2', 2, true],
    ['3', 3, true],
    ['any', 0, false],
    ['any', 3, true],
  ]) {
    st.recordsFilter = { chapterId: 'all', patternId: 'all', flag: flagVal, status: 'all' };
    assert.equal(screens.matchesRecordsFilter(all[1], s1, lv), expected, `flag=${flagVal} lv=${lv}`);
  }
  st.recordsFilter = { chapterId: 'all', patternId: 'all', flag: 'all', status: 'all' };

  // 攻略中は苦手復習ボタン非表示＆リセットブロック
  st.recordsReturnView = 'quiz';
  screens.renderRecordsView();
  assert.equal(el('records-practice-weak-btn').hidden, true);
  el('records-practice-weak-btn').dispatchEvent('click');
  el('records-reset-level-btn').dispatchEvent('click');
  el('records-reset-btn').dispatchEvent('click');
  assert.equal(startQuizCalls.length, 0);
  assert.equal(confirmMessages.length, 0, '攻略中は確認ダイアログすら出さない');

  // 通常時: 成績リセット（ランキング削除なし） vs 戦績リセット（onDeleteRanking 呼出）
  st.recordsReturnView = 'setup';
  storage.addExp(50);
  pushConfirm(true);
  el('records-reset-btn').dispatchEvent('click');
  assert.equal(deleteRankingCalls, 0, '成績リセットではランキング削除しない');
  assert.equal(storage.getTotalExp(), 50, '成績リセットでは EXP 保持');

  pushConfirm(true);
  el('records-reset-level-btn').dispatchEvent('click');
  assert.equal(deleteRankingCalls, 1, '戦績リセットでは onDeleteRanking 呼出');
  assert.equal(resetCleanupCalls, 1);
  assert.equal(storage.getTotalExp(), 0);
});

// ---------------------------------------------------------------------------
// 16. EigoQuizUI 単体・回帰テスト（Task #43）
// ---------------------------------------------------------------------------
console.log('\n[16] EigoQuizUI（文章差分下線・8種アイテム・ボスHP3・KO保護・キーボード／Task #43）');

function createQuizUiSandbox() {
  const elementIds = [
    'quiz-timer-wrap',
    'quiz-timer-text',
    'quiz-timer-fill',
    'quiz-enemy-stage',
    'quiz-enemy-badge',
    'quiz-enemy-name',
    'quiz-boss-hp-wrap',
    'quiz-boss-hp-bars',
    'quiz-boss-hp-text',
    'quiz-enemy-art',
    'quiz-card',
    'judge-overlay',
    'judge-mark',
    'judge-exp-badge',
    'rare-flash-overlay',
    'low-hp-vignette',
    'quiz-low-hp-badge',
    'hint-flash-popup',
    'hint-flash-sec',
    'hint-flash-body',
    'hint-flash-bar-fill',
    'drop-toast',
    'drop-toast-kicker',
    'drop-toast-icon',
    'drop-toast-name',
    'drop-toast-sub',
    'effect-toast',
    'levelup-toast',
    'levelup-toast-text',
    'levelup-toast-title',
    'boss-appear-overlay',
    'boss-appear-name',
    'revive-overlay',
    'revive-penalty-text',
    'revive-continue-btn',
    'help-open-btn',
    'help-modal',
    'help-close-btn',
    'quiz-quit-btn',
    'quiz-dungeon-pill',
    'quiz-records-btn',
    'quiz-counter',
    'quiz-mode-pill',
    'quiz-progress-fill',
    'quiz-level-badge',
    'quiz-player-name',
    'quiz-level-title',
    'quiz-active-buffs',
    'quiz-hp-hearts',
    'quiz-hp-text',
    'quiz-item-toggle-btn',
    'quiz-item-total-badge',
    'quiz-item-dropdown',
    'quiz-item-groups',
    'quiz-chapter-tag',
    'quiz-pattern-tag',
    'quiz-pos-tag',
    'quiz-flag-group',
    'quiz-flag-btn-1',
    'quiz-flag-btn-2',
    'quiz-flag-btn-3',
    'quiz-history-strip',
    'quiz-instruction',
    'quiz-prompt',
    'quiz-speak-prompt-btn',
    'quiz-choices-area',
    'quiz-typing-form',
    'quiz-typing-input',
    'quiz-typing-submit',
    'quiz-skip-btn',
    'quiz-feedback-panel',
    'feedback-badge',
    'feedback-speak-btn',
    'feedback-your-answer-row',
    'feedback-your-answer',
    'feedback-correct-answer',
    'feedback-alt-row',
    'feedback-alt-answers',
    'feedback-note',
    'feedback-override-btn',
    'quiz-next-btn',
  ];
  const hiddenIds = [
    'quiz-item-dropdown',
    'quiz-feedback-panel',
    'boss-appear-overlay',
    'revive-overlay',
    'help-modal',
    'hint-flash-popup',
    'drop-toast',
    'effect-toast',
    'levelup-toast',
    'low-hp-vignette',
    'quiz-low-hp-badge',
  ];
  const env = loadAppModulesSandbox(['js/quiz-session.js', 'js/effects-ui.js', 'js/quiz-ui.js'], {
    elementIds,
    hiddenIds,
  });
  const st = createDefaultAppState(env.sb);
  const logs = { audio: [], result: [], speech: [], publish: 0, blockingModal: false };

  env.sb.EigoQuizSession.init({ getState: () => st, now: env.timers.now });
  env.sb.EigoEffectsUI.init({
    getState: () => st,
    onCallAudio: (m, ...a) => logs.audio.push([m, ...a]),
  });
  env.sb.EigoQuizUI.init({
    getState: () => st,
    onSwitchView: (v) => {
      st.view = v;
    },
    onShowResult: (o) => logs.result.push(o),
    onOpenRecordsFromQuiz: () => {},
    onCancelAutoSpeech: () => {},
    onScheduleAutoSpeech: (txt) => logs.speech.push(txt),
    onCallAudio: (m, ...a) => logs.audio.push([m, ...a]),
    onPublishRanking: () => {
      logs.publish += 1;
    },
    hasBlockingModal: () => logs.blockingModal,
  });

  return { ...env, st, logs, qui: env.sb.EigoQuizUI, qs: env.sb.EigoQuizSession, fx: env.sb.EigoEffectsUI };
}

test('EigoQuizUI: 文章4択差分下線（#36）・全8種アイテム使用可否＆効果・バフ進行', () => {
  const { sb, timers, el, st, qui, qs } = createQuizUiSandbox();
  const storage = sb.EigoStorage;

  // renderChoiceLabelHtml XSS エスケープ＋差分 span
  const html = qui.renderChoiceLabelHtml('a < b', [
    { text: 'a ', isDiff: false },
    { text: '<script>', isDiff: true },
  ]);
  assert.equal(html, 'a <span class="choice-diff">&lt;script&gt;</span>');

  // 文章問題 vs 単語問題の差分下線＆sess.currentChoices プレーン文字列維持
  const all = qs.getAllQuestions();
  const sentQ = all.find((q) => q.kind === 'sentence' && q.patternId === 'ja_to_en_sentence');
  const wordQ = all.find((q) => q.kind === 'word' && q.patternId === 'ja_to_en_word');
  const sess = {
    questions: [sentQ, wordQ],
    currentIndex: 0,
    answered: false,
    rewriteUsed: false,
    currentChoices: [],
    results: [],
    questionInputModes: ['typing', 'choice'],
    isMixedInputMode: false,
    inputMode: 'typing',
    studyMode: 'normal',
    recordHistory: true,
    totalGainedExp: 0,
    dungeonState: { dungeon: sb.EIGO_QUEST_DUNGEONS.DUNGEONS[0], floorLabel: 'B1F' },
    dungeonStreak: 1,
    bossHp: 0,
    bossMaxHp: 0,
    bossAccumulatedExp: 0,
    bossIntroShown: false,
    bossEngaged: false,
    clearRecorded: false,
    questionMonsters: {},
  };
  st.view = 'quiz';
  st.session = sess;

  // 単語問題で choice 描画 → choice-diff なし
  qui.renderChoiceButtons(wordQ, sess);
  assert.ok(sess.currentChoices.every((c) => typeof c === 'string' && !c.includes('<span')));
  assert.ok(!el('quiz-choices-area').innerHTML.includes('choice-diff'), '単語問題は下線なし');

  // 全 8 種アイテム所持をセット
  for (const def of storage.ITEM_DEFS) {
    storage.addItem(def.id, 2);
  }
  sess.inputMode = 'typing';
  qui.renderCurrentQuestion();
  assert.equal(qui.canUseItemNow(storage.ITEM_MAP.delete_half, sess), false, 'typing中はdelete_half不可');
  assert.equal(qui.canUseItemNow(storage.ITEM_MAP.spell_rewrite, sess), true);
  assert.equal(qui.canUseItemNow(storage.ITEM_MAP.heal_drop, sess), false, 'HP満タン時は回復不可');

  // spell_rewrite: typing(180s) → choice(60s) へクランプ＆rewriteUsed=true
  assert.equal(qs.getTimerState().totalSec, 180);
  qui.useBattleItem('spell_rewrite');
  assert.equal(sess.inputMode, 'choice');
  assert.equal(sess.rewriteUsed, true);
  assert.equal(qs.getTimerState().totalSec, 60, 'spell_rewrite で選択式上限へクランプ');
  assert.equal(qui.canUseItemNow(storage.ITEM_MAP.delete_half, sess), false, '1問1回書き換え制限');

  // grimoire_flash（書き換え系のため rewriteUsed=true 中は不可→解除後発動）/ heal_drop / genesis_elixir / overdrive / dark_aegis
  assert.equal(qui.canUseItemNow(storage.ITEM_MAP.grimoire_flash, sess), false, 'rewriteUsed中はgrimoire_flash不可');
  damageToHp(storage, 5);
  assert.equal(qui.canUseItemNow(storage.ITEM_MAP.heal_drop, sess), true);
  qui.useBattleItem('heal_drop');
  assert.equal(storage.getHp(), 8);
  qui.useBattleItem('genesis_elixir');
  assert.equal(storage.getHp(), 10);
  sess.rewriteUsed = false;
  qui.useBattleItem('grimoire_flash');
  assert.equal(el('hint-flash-popup').hidden, false);
  qui.useBattleItem('overdrive');
  qui.useBattleItem('dark_aegis');
  assert.equal(qui.canUseItemNow(storage.ITEM_MAP.overdrive, sess), false, '発動中は重複使用不可');
  assert.equal(qui.canUseItemNow(storage.ITEM_MAP.dark_aegis, sess), false);

  // バフ最低2問継続 → 3問目以降 70% 抽選
  const origRandom = sb.Math.random;
  try {
    sb.Math.random = () => 0.99; // 抽選なら失効する値
    qui.advanceBuffsAfterQuestion(); // guaranteedLeft 2 → 1（必ず維持）
    assert.equal(st.buffs.overdrive.active, true);
    assert.equal(st.buffs.overdrive.guaranteedLeft, 1);
    qui.advanceBuffsAfterQuestion(); // guaranteedLeft 1 → 0 & 0.99 >= 0.7 で失効
    assert.equal(st.buffs.overdrive.active, false);
    assert.equal(st.buffs.darkAegis.active, false);
  } finally {
    sb.Math.random = origRandom;
  }

  // delete_half（1000ms で is-flash-eliminated 解除）
  sess.rewriteUsed = false;
  const mockBtns = sess.currentChoices.map((_, i) => createRichMockElement(`c-${i}`));
  el('quiz-choices-area').setQueryResult('.choice-btn', mockBtns);
  qui.useBattleItem('delete_half');
  assert.equal(mockBtns.filter((b) => b.classList.contains('is-flash-eliminated')).length, 2);
  timers.advance(1050);
  assert.equal(mockBtns.filter((b) => b.classList.contains('is-flash-eliminated')).length, 0);

  // dark_warp: ノーダメージ・学習記録なし・ボス戦時は次問継続
  const bossCreated = qs.createSession();
  const bossSess = bossCreated.session;
  bossSess.currentIndex = 9;
  st.session = bossSess;
  const bossQ = bossSess.questions[9];
  const histBefore = storage.getHistory(bossQ.key).length;
  qui.useBattleItem('dark_warp');
  assert.equal(bossSess.answered, true);
  assert.equal(storage.getHistory(bossQ.key).length, histBefore, 'dark_warp は学習記録に残さない');
  assert.equal(bossSess.bossHp, 3, 'dark_warp でボス体力は減らない');
  assert.equal(bossSess.questions.length, 11, 'dark_warp でもボス戦継続のため次問追加');
});

test('EigoQuizUI: ボスHP3報酬保留＆撃破×2一括加算・遅延ドロップタイマー世代遮断・KO解説保護・自己採点・Enter抑止・二重init', () => {
  const { sb, timers, el, st, logs, qui, qs, fx } = createQuizUiSandbox();
  const storage = sb.EigoStorage;

  // 二重 init ガード
  qui.init({ getState: () => st });
  assert.equal(sb.document.listenerCount('keydown'), 1, '二重 init でも document keydown は 1 回');
  assert.equal(el('quiz-next-btn').listenerCount('click'), 1);

  // 1. ボス HP 3 報酬保留 → 3 撃目撃破×2 一括加算 ＆ 遅延ドロップタイマーのセッション一致ガード
  const created = qs.createSession();
  const bossSess = created.session;
  bossSess.currentIndex = 9;
  st.view = 'quiz';
  st.session = bossSess;
  st.dungeonState = bossSess.dungeonState;
  sb.EigoBattleStats.startNewRun(bossSess.dungeonState);

  let dropRollCalls = 0;
  const origRoll = storage.rollItemDrop;
  storage.rollItemDrop = () => {
    dropRollCalls += 1;
    return {
      dropped: true,
      item: storage.ITEM_MAP.heal_drop,
      count: 1,
      maxStock: 3,
    };
  };

  try {
    // 1撃目・2撃目: EXP 未加算・ドロップ未抽選・bossAccumulatedExp 保留
    const expStart = storage.getTotalExp();
    qui.renderCurrentQuestion();
    qui.submitAnswer(true, bossSess.questions[9].answer, 0);
    assert.equal(bossSess.bossHp, 2);
    assert.equal(storage.getTotalExp(), expStart, '1撃目は EXP 保留');
    assert.equal(dropRollCalls, 0, '1撃目はドロップ未抽選');
    assert.ok(bossSess.bossAccumulatedExp > 0);
    assert.equal(bossSess.questions.length, 11);

    qui.advanceQuiz();
    qui.submitAnswer(true, bossSess.questions[10].answer, 0);
    assert.equal(bossSess.bossHp, 1);
    assert.equal(storage.getTotalExp(), expStart, '2撃目も EXP 保留');
    assert.equal(dropRollCalls, 0, '2撃目もドロップ未抽選');
    assert.equal(bossSess.questions.length, 12);

    // 3撃目（トドメ）: 保留合計×2 一括加算＆ドロップ 1 回予約
    qui.advanceQuiz();
    qui.submitAnswer(true, bossSess.questions[11].answer, 0);
    assert.equal(bossSess.bossHp, 0);
    assert.equal(storage.getTotalExp(), expStart + bossSess.bossAccumulatedExp * 2, '撃破時に合計×2一括加算');
    assert.equal(dropRollCalls, 1, '撃破時のみドロップ抽選 1 回');
    assert.equal(sb.EigoBattleStats.getState().totals.bossDefeats, 1);

    // 320ms 前に別セッションへ差し替え → 古いドロップ演出が遮断される
    const dropSoundsBefore = logs.audio.filter((a) => a[0] === 'playDropSound').length;
    st.session = { ...bossSess, questions: bossSess.questions.slice() };
    timers.advance(500);
    assert.equal(
      logs.audio.filter((a) => a[0] === 'playDropSound').length,
      dropSoundsBefore,
      '別セッションへ切替後は古い遅延ドロップが発火しない'
    );

    // 同一セッションのまま 320ms 経過するとドロップ演出が正常発火
    const mobSess = qs.createSession().session;
    st.session = mobSess;
    qui.renderCurrentQuestion();
    qui.submitAnswer(true, mobSess.questions[0].answer, 0);
    timers.advance(350);
    assert.equal(
      logs.audio.filter((a) => a[0] === 'playDropSound').length,
      dropSoundsBefore + 1,
      '同一セッションなら 320ms 後に遅延ドロップ演出が発火'
    );

    // clearPendingDropTimers() で予約中ドロップがキャンセルされる
    mobSess.currentIndex = 1;
    qui.renderCurrentQuestion();
    qui.submitAnswer(true, mobSess.questions[1].answer, 0);
    qui.clearPendingDropTimers();
    timers.advance(500);
    assert.equal(
      logs.audio.filter((a) => a[0] === 'playDropSound').length,
      dropSoundsBefore + 1,
      'clearPendingDropTimers 後は遅延ドロップ演出が発火しない'
    );
  } finally {
    storage.rollItemDrop = origRoll;
  }

  // 2. KO 解説保護（#38）・自己採点・Enter モーダル／フォーカス抑止
  const all = qs.getAllQuestions();
  const jaTypingQ = all.find((q) => q.patternId === 'en_to_ja_sentence') || all[0];
  const koSess = {
    questions: [jaTypingQ],
    currentIndex: 0,
    answered: false,
    rewriteUsed: false,
    currentChoices: [],
    results: [],
    questionInputModes: ['typing'],
    isMixedInputMode: false,
    inputMode: 'typing',
    studyMode: 'normal',
    recordHistory: true,
    totalGainedExp: 0,
    dungeonState: { dungeon: sb.EIGO_QUEST_DUNGEONS.DUNGEONS[0], floorLabel: 'B1F' },
    dungeonStreak: 3,
    bossHp: 0,
    bossMaxHp: 0,
    bossAccumulatedExp: 0,
    bossIntroShown: false,
    bossEngaged: false,
    clearRecorded: false,
    questionMonsters: {},
  };
  st.session = koSess;
  st.dungeonStreak = 3;
  storage.addItem('heal_drop', 1);
  // まず通常不正解で自己採点（handleOverrideCorrect）が通ることを確認
  storage.healHp(10);
  qui.renderCurrentQuestion();
  qui.submitAnswer(false, 'テスト回答', -1);
  assert.equal(el('feedback-override-btn').hidden, false);
  qui.handleOverrideCorrect();
  assert.equal(koSess.results[0].isCorrect, true);
  assert.equal(el('feedback-override-btn').hidden, true);

  // 次に HP 1 で不正解 → KO 解説保護状態へ
  koSess.answered = false;
  koSess.results = [];
  damageToHp(storage, 1);
  const expBeforeKo = storage.getTotalExp();
  qui.submitAnswer(false, 'まちがい', -1);
  assert.equal(st.pendingTownReturn, true);
  assert.equal(st.dungeonStreak, 1);
  assert.equal(storage.getTotalExp(), Math.max(0, expBeforeKo - 300));
  assert.equal(storage.loadAutosave(), null, 'KO 時はオートセーブ再保存しない');
  assert.equal(el('quiz-hp-text').textContent, '0 / 10', '解説中は視覚 HP 0/10');
  assert.equal(el('quiz-records-btn').disabled, true, 'KO 解説中は戦績ボタン無効');
  assert.equal(el('quiz-item-toggle-btn').disabled, true, 'KO 解説中はアイテムボタン無効');
  assert.equal(qui.canUseItemNow(storage.ITEM_MAP.heal_drop, koSess), false);
  assert.equal(el('feedback-override-btn').hidden, true, 'KO 解説中は自己採点非表示');
  assert.equal(el('quiz-next-btn').textContent, '復活して街へ戻る →');
  assert.equal(el('revive-overlay').hidden, true, '自動では復活オーバーレイを出さない');

  // KO 解説中も 3 段階フラグ操作は有効
  el('quiz-flag-group').dispatchEvent({
    type: 'click',
    target: createRichMockElement('f1', { dataset: { quizFlagLevel: '2' } }),
  });
  assert.equal(storage.getFlagLevel(jaTypingQ.key), 2, 'KO 解説中もフラグ操作可能');

  // Enter 抑止: ブロッキングモーダル中／ボタンフォーカス中は advanceQuiz されない
  logs.blockingModal = true;
  sb.document.dispatchEvent({ type: 'keydown', key: 'Enter' });
  assert.equal(el('revive-overlay').hidden, true, 'モーダル表示中は Enter 抑止');
  logs.blockingModal = false;

  sb.document.activeElement = createRichMockElement('btn', {
    closestMap: { 'button, a, input, select, textarea': {} },
  });
  sb.document.dispatchEvent({ type: 'keydown', key: 'Enter' });
  assert.equal(el('revive-overlay').hidden, true, 'インタラクティブ要素フォーカス中は Enter 抑止');

  // フォーカス解除後の Enter で初めて復活オーバーレイ表示
  sb.document.activeElement = null;
  sb.document.dispatchEvent({ type: 'keydown', key: 'Enter' });
  assert.equal(el('revive-overlay').hidden, false, 'Enter で復活オーバーレイ表示');
  assert.equal(fx.isReviveOverlayOpen(), true);
});

// ---------------------------------------------------------------------------
// 17. Task #45: js/storage-schema.js / js/storage.js 責務分離・75 API 契約・異常データ回帰テスト
// ---------------------------------------------------------------------------
console.log('\n[17] Task #45: EigoStorageSchema 純粋層 ＆ EigoStorage 75 API 契約・異常データ回帰テスト');

test('Task #45: EigoStorage 全 75 プロパティ契約・freeze 契約・EigoStorageSchema 未ロード Fail Fast', () => {
  const sb = createSandbox();
  const st = sb.EigoStorage;
  const schema = sb.EigoStorageSchema;

  const EXPECTED_CONSTANTS = [
    'MAX_HISTORY_LENGTH',
    'WEAK_ACCURACY_THRESHOLD',
    'LEVEL_THRESHOLDS',
    'LEVEL_TITLES',
    'MAX_HP',
    'MAX_ITEM_STOCK',
    'ITEM_DEFS',
    'ITEM_MAP',
    'DEFAULT_PLAYER_NAME',
    'PLAYER_NAME_MAX_LENGTH',
    'FLAG_LEVELS',
    'DEFAULT_FLAG_LEVEL',
    'FLAG_LABELS',
    'DIFFICULTY_LEVELS',
    'DEFAULT_DIFFICULTY',
    'DIFFICULTY_LABELS',
  ];
  const EXPECTED_FUNCTIONS = [
    'makeQuestionKey',
    'getHistory',
    'recordResult',
    'overrideLastResult',
    'getStats',
    'clearAllHistory',
    'normalizeFlagLevel',
    'sanitizeFlagsMap',
    'getFlagLevel',
    'setFlagLevel',
    'toggleFlagLevel',
    'normalizeIncludedFlagLevels',
    'matchesFlagFilter',
    'isFlagged',
    'setFlag',
    'toggleFlag',
    'normalizeDifficulty',
    'normalizeIncludedDifficulties',
    'matchesDifficultyFilter',
    'getTotalExp',
    'getLevelInfo',
    'addExp',
    'deductExp',
    'resetExp',
    'resetBattleRecord',
    'getHp',
    'healHp',
    'applyDamage',
    'resetHp',
    'getItems',
    'getItemCount',
    'addItem',
    'consumeItem',
    'resetItems',
    'rollItemDrop',
    'loadSettings',
    'saveSettings',
    'saveAutosave',
    'loadAutosave',
    'clearAutosave',
    'sanitizePlayerName',
    'validatePlayerName',
    'getPlayerName',
    'hasPlayerName',
    'getDisplayPlayerName',
    'setPlayerName',
    'renamePlayerNameForDuplicate',
    'isValidRankingKey',
    'generateRankingKey',
    'getRankingKey',
    'setRankingKey',
    'ensureRankingKey',
    'clearRankingKey',
    'onChange',
    'notifyExternalChange',
    'exportCloudSnapshot',
    'importCloudSnapshot',
    'hasLocalProgress',
    'summarizeSnapshot',
  ];

  const expectedAll = [...EXPECTED_CONSTANTS, ...EXPECTED_FUNCTIONS].sort();
  const actualAll = Object.keys(st).sort();
  assert.equal(actualAll.length, 75, 'EigoStorage は全 75 プロパティを公開すること');
  assert.deepEqual(actualAll, expectedAll, 'EigoStorage の公開キー一覧が完全一致すること');

  for (const key of EXPECTED_CONSTANTS) {
    assert.notEqual(typeof st[key], 'function', `定数 ${key} は関数でないこと`);
    assert.notEqual(st[key], undefined, `定数 ${key} が定義されていること`);
  }
  for (const key of EXPECTED_FUNCTIONS) {
    assert.equal(typeof st[key], 'function', `関数 ${key} が function であること`);
  }

  // freeze 契約：FLAG_* / DIFFICULTY_* / STORAGE_KEYS のみ freeze、本体は非 freeze（スパイ差し替え互換）
  assert.equal(Object.isFrozen(st.FLAG_LEVELS), true);
  assert.equal(Object.isFrozen(st.FLAG_LABELS), true);
  assert.equal(Object.isFrozen(st.DIFFICULTY_LEVELS), true);
  assert.equal(Object.isFrozen(st.DIFFICULTY_LABELS), true);
  assert.equal(Object.isFrozen(schema.STORAGE_KEYS), true);
  assert.equal(Object.isFrozen(st), false, 'EigoStorage 本体は非 freeze（テスト差し替え互換）');
  assert.equal(Object.isFrozen(schema), false, 'EigoStorageSchema 本体は非 freeze');

  // storage-schema.js 未ロード時は js/storage.js が Fail Fast で明示エラーを送出
  const brokenSandbox = {
    console,
    Math,
    Date,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    RegExp,
    Error,
    localStorage: createMockLocalStorage(),
  };
  brokenSandbox.window = brokenSandbox;
  vm.createContext(brokenSandbox);
  const storageCode = fs.readFileSync(path.join(ROOT, 'js/storage.js'), 'utf8');
  assert.throws(
    () => vm.runInContext(storageCode, brokenSandbox, { filename: 'js/storage.js' }),
    /EigoStorageSchema/,
    'EigoStorageSchema 未ロード時は明示エラーを送出すること'
  );
});

test('Task #45: EigoStorageSchema 完全純粋サンドボックス単体検証（localStorage / document 不在）', () => {
  const pureSandbox = {
    Math,
    Date,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    RegExp,
    Error,
    localStorage: undefined,
    document: undefined,
  };
  pureSandbox.window = pureSandbox;
  vm.createContext(pureSandbox);
  const schemaCode = fs.readFileSync(path.join(ROOT, 'js/storage-schema.js'), 'utf8');
  vm.runInContext(schemaCode, pureSandbox, { filename: 'js/storage-schema.js' });
  const S = pureSandbox.EigoStorageSchema;
  assert.ok(S, 'localStorage / document 不在でもロードできること');

  // 基本判定
  assert.equal(S.isPlainObject({ a: 1 }), true);
  assert.equal(S.isPlainObject([]), false);
  assert.equal(S.isPlainObject(null), false);
  assert.equal(S.isSafeStorageKey('u1_s1::en_to_ja_sentence'), true);
  assert.equal(S.isSafeStorageKey(''), false);
  assert.equal(S.isSafeStorageKey('__proto__'), false);
  assert.equal(S.isSafeStorageKey('constructor'), false);
  assert.equal(S.isSafeStorageKey('prototype'), false);

  // sanitizeAutosave：配列拒否・危険キー再帰除去・循環参照でもスタックオーバーフローしない
  assert.equal(S.sanitizeAutosave([1, 2, 3]), null);
  assert.equal(S.sanitizeAutosave('str'), null);
  const pollutedAuto = JSON.parse(
    '{"dungeonId":"d001","__proto__":{"p":1},"nested":{"constructor":{"x":2},"ok":true}}'
  );
  const cleanAuto = S.sanitizeAutosave(pollutedAuto);
  assert.equal(cleanAuto.dungeonId, 'd001');
  assert.equal(cleanAuto.nested.ok, true);
  assert.equal(Object.prototype.hasOwnProperty.call(cleanAuto, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(cleanAuto.nested, 'constructor'), false);
  const cyclic = { name: 'loop' };
  cyclic.self = cyclic;
  assert.doesNotThrow(() => S.sanitizeAutosave(cyclic), '循環オブジェクトでも安全に終了すること');

  // 履歴・統計
  assert.equal(S.makeQuestionKey('u1_s1', 'word'), 'u1_s1::word');
  const histMap = S.sanitizeHistoryMap(
    JSON.parse('{"__proto__":[true],"":[true],"k1":[1,0,true],"k2":"bad"}')
  );
  assert.deepEqual(Object.keys(histMap), ['k1']);
  assert.deepEqual(Array.from(histMap.k1), [true, false, true]);
  assert.deepEqual(S.sanitizeHistoryMap([true]), {});
  assert.equal(S.computeQuestionStats([]).status, 'unattempted');
  assert.equal(S.computeQuestionStats([true, true, true]).status, 'mastered');
  assert.equal(S.computeQuestionStats([true, true, false]).status, 'weak');

  // RPG 数値境界（boolean / '' / NaN / Infinity / 負数）
  assert.equal(S.sanitizeExp(null), 0);
  assert.equal(S.sanitizeExp(''), 0);
  assert.equal(S.sanitizeExp(true), 0);
  assert.equal(S.sanitizeExp(-50), 0);
  assert.equal(S.sanitizeExp(NaN), 0);
  assert.equal(S.sanitizeExp(Infinity), 0);
  assert.equal(S.sanitizeExp('120.9'), 120);
  assert.equal(S.getLevelInfo(Infinity).level, 1);
  assert.equal(S.getLevelInfo(42000).isMax, true);

  assert.equal(S.sanitizeHp(null, 10), 10);
  assert.equal(S.sanitizeHp('', 10), 10);
  assert.equal(S.sanitizeHp(true, 10), 10);
  assert.equal(S.sanitizeHp(Infinity, 10), 10);
  assert.equal(S.sanitizeHp(0, 10), 0);
  assert.equal(S.sanitizeHp(99, 10), 10);
  assert.equal(S.sanitizeHp(-5, 10), 0);
  assert.equal(S.sanitizeHp(Infinity, 0), 0);

  assert.equal(S.clampDamage(0), 1);
  assert.equal(S.clampDamage(-4), 1);
  assert.equal(S.clampDamage(NaN), 1);
  assert.equal(S.clampDamage(Infinity), 1);
  assert.equal(S.clampDamage(2), 2);
  assert.equal(S.clampDamage(9), 3);

  assert.equal(S.sanitizeItemDelta(2), 2);
  assert.equal(S.sanitizeItemDelta(-1), -1);
  assert.equal(S.sanitizeItemDelta(Infinity), 0);
  assert.equal(S.sanitizeItemDelta(NaN), 0);
  assert.equal(S.sanitizeItemDelta(true), 0);
  assert.equal(S.sanitizeItemDelta(''), 0);

  const items = S.sanitizeItemsMap({
    delete_half: 9,
    heal_drop: -2,
    overdrive: true,
    dark_warp: Infinity,
    unknown: 3,
  });
  assert.equal(items.delete_half, 3);
  assert.equal(items.heal_drop, 0);
  assert.equal(items.overdrive, 0);
  assert.equal(items.dark_warp, 0);
  assert.equal(Object.prototype.hasOwnProperty.call(items, 'unknown'), false);

  assert.equal(S.pickItemDropDef(0.001).id, 'delete_half');
  assert.equal(S.pickItemDropDef(0.2), null);
  assert.equal(S.pickItemDropDef(-0.1), null);
  assert.equal(S.pickItemDropDef(NaN), null);
  assert.equal(S.pickItemDropDef(Infinity), null);

  // 主人公名・ランキングキー（crypto 非対応フォールバック＆crypto 対応経路）
  assert.equal(S.normalizeStoredPlayerName('  123456789012345  '), '123456789012');
  assert.equal(S.normalizeStoredPlayerName(12345), '');
  assert.equal(S.validatePlayerName('1234567890123').reason, 'too_long');
  assert.equal(S.validatePlayerName('名もなき見習い').reason, 'reserved');
  const fallbackKey = S.generateRankingKey();
  assert.equal(S.isValidRankingKey(fallbackKey), true);
  assert.equal(fallbackKey.length, 32);

  pureSandbox.crypto = {
    getRandomValues(arr) {
      for (let i = 0; i < arr.length; i += 1) arr[i] = (i * 17) & 0xff;
      return arr;
    },
  };
  const cryptoKey = S.generateRankingKey();
  assert.equal(S.isValidRankingKey(cryptoKey), true);
  assert.equal(cryptoKey.length, 32);

  // summarizeSnapshot：updatedAt: null を 0 にせず null、配列 autosave は false、危険キー除外
  const summary = S.summarizeSnapshot({
    playerName: '  ゆうしゃ1234567890  ',
    exp: '500',
    history: JSON.parse('{"__proto__":[true],"k1":[true],"k2":[]}'),
    autosave: [1, 2],
    updatedAt: null,
  });
  assert.equal(summary.playerName, 'ゆうしゃ12345678');
  assert.equal(summary.exp, 500);
  assert.equal(summary.level, 9);
  assert.equal(summary.historyCount, 1);
  assert.equal(summary.hasAutosave, false);
  assert.equal(summary.updatedAt, null);
  assert.equal(S.summarizeSnapshot({ autosave: { dungeonId: 'd001' }, updatedAt: 1700000000000 }).hasAutosave, true);
  assert.equal(S.summarizeSnapshot({ updatedAt: 1700000000000 }).updatedAt, 1700000000000);
});

test('Task #45: プロトタイプ汚染全域防御・getItemCount("toString")・localStorage 全例外環境耐性', () => {
  const pollutedStorage = {
    eigo_quest_history_v1: '{"__proto__":[true],"constructor":[true],"prototype":[true],"ok":[1,0]}',
    eigo_quest_flags_v1: '{"__proto__":0,"constructor":1,"prototype":2,"ok":1}',
    eigo_quest_settings_v1: '{"__proto__":{"p":1},"constructor":{"c":1},"prototype":{"pr":1},"studyMode":"normal"}',
    eigo_quest_autosave_v1: '{"__proto__":{"p":1},"constructor":{"c":1},"dungeonId":"d001"}',
  };
  const { EigoStorage: st } = createSandbox(pollutedStorage);
  const events = [];
  st.onChange((r) => events.push(r));

  // history / flags / settings / autosave すべて危険キーを排除
  assert.deepEqual(Array.from(st.getHistory('__proto__')), []);
  assert.deepEqual(Array.from(st.getHistory('constructor')), []);
  assert.deepEqual(Array.from(st.getHistory('toString')), []);
  assert.deepEqual(Array.from(st.getHistory('ok')), [true, false]);
  assert.deepEqual(Array.from(st.recordResult('__proto__', true)), []);
  assert.deepEqual(Array.from(st.overrideLastResult('constructor', true)), []);
  assert.equal(events.length, 0, '危険キーへの履歴書込では onChange 発火しない');

  assert.equal(st.getFlagLevel('__proto__'), 3);
  assert.equal(st.getFlagLevel('ok'), 1);

  const loadedSettings = st.loadSettings();
  assert.equal(loadedSettings.studyMode, 'normal');
  assert.equal(Object.prototype.hasOwnProperty.call(loadedSettings, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(loadedSettings, 'constructor'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(loadedSettings, 'prototype'), false);

  const loadedAutosave = st.loadAutosave();
  assert.equal(loadedAutosave.dungeonId, 'd001');
  assert.equal(Object.prototype.hasOwnProperty.call(loadedAutosave, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(loadedAutosave, 'constructor'), false);

  // 配列 JSON の settings / autosave / history は安全にフォールバック
  const sbArr = createSandbox({
    eigo_quest_history_v1: '[true, false]',
    eigo_quest_settings_v1: '["bad"]',
    eigo_quest_autosave_v1: '[1, 2, 3]',
  });
  assert.deepEqual(Array.from(sbArr.EigoStorage.getHistory('0')), []);
  assert.equal(sbArr.EigoStorage.loadSettings(), null);
  assert.equal(sbArr.EigoStorage.loadAutosave(), null);

  // getItemCount / addItem / consumeItem の prototype プロパティ防御
  assert.equal(st.getItemCount('toString'), 0);
  assert.equal(st.getItemCount('__proto__'), 0);
  assert.equal(st.getItemCount('constructor'), 0);
  assert.equal(st.addItem('toString', 1), 0);
  assert.equal(st.addItem('constructor', 1), 0);
  assert.equal(st.consumeItem('toString'), false);
  assert.equal(st.addItem('delete_half', Infinity), 0, 'Infinity デルタで上限ジャンプしない');
  assert.equal(({}).p, undefined);

  // localStorage 全メソッド例外環境でも全 API が例外を投げず動作継続
  const throwingStorage = {
    getItem() {
      throw new Error('SecurityError');
    },
    setItem() {
      throw new Error('QuotaExceededError');
    },
    removeItem() {
      throw new Error('SecurityError');
    },
  };
  const sbErr = {
    console,
    Math,
    Date,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    RegExp,
    Error,
    localStorage: throwingStorage,
  };
  sbErr.window = sbErr;
  sbErr.self = sbErr;
  sbErr.globalThis = sbErr;
  vm.createContext(sbErr);
  for (const rel of DATA_AND_CORE_FILES) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sbErr, { filename: rel });
  }
  const errSt = sbErr.EigoStorage;
  assert.equal(errSt.getTotalExp(), 0);
  assert.equal(errSt.addExp(50).after.totalExp, 50);
  assert.equal(errSt.getLevelInfo().totalExp, 50);
  assert.equal(errSt.getHp(), 10);
  assert.equal(errSt.applyDamage(2).after, 8);
  assert.equal(errSt.addItem('heal_drop', 2), 2);
  assert.equal(errSt.setFlagLevel('q1', 2), 2);
  assert.deepEqual(Array.from(errSt.recordResult('q1', true)), [true]);
  assert.equal(errSt.setPlayerName('テスト勇者').ok, true);
  assert.equal(errSt.isValidRankingKey(errSt.ensureRankingKey()), true);
  assert.doesNotThrow(() => errSt.saveSettings({ studyMode: 'normal', theme: 'dark' }));
  assert.doesNotThrow(() => errSt.saveAutosave({ dungeonId: 'd001' }));
  assert.equal(errSt.importCloudSnapshot({ exp: 100, hp: 9, items: {}, history: {} }), true);
  assert.equal(errSt.resetBattleRecord().totalExp, 0);
});

test('Task #45: 通知抑止・resetBattleRecord 1回通知・rankingKey 維持・主人公名仕様差・getLevelInfo ラッパー', () => {
  const existingKey = 'abcdef1234567890abcdef1234567890';
  const { EigoStorage: st } = createSandbox({
    eigo_quest_settings_v1: JSON.stringify({
      studyMode: 'normal',
      soundEnabled: false,
      theme: 'dark',
    }),
  });

  const reasons = [];
  st.onChange((reason) => reasons.push(reason));

  // setRankingKey / clearRankingKey は onChange 非発火
  assert.equal(st.setRankingKey(existingKey), existingKey);
  st.clearRankingKey();
  assert.equal(st.getRankingKey(), '');
  assert.equal(st.setRankingKey(existingKey), existingKey);
  assert.equal(reasons.length, 0, 'rankingKey 操作で onChange 発火しない');

  // getLevelInfo() 引数省略時は現在の EXP を参照
  st.addExp(500);
  assert.equal(st.getLevelInfo().level, 9);
  assert.equal(st.getLevelInfo(0).level, 1);
  reasons.length = 0;

  // importCloudSnapshot: 配列拒否・完全無通知・既存有効 rankingKey 維持・ローカル設定隔離
  assert.equal(st.importCloudSnapshot([1, 2, 3]), false, '配列スナップショットは false で拒否');
  assert.equal(
    st.importCloudSnapshot({
      playerName: 'クラウド勇者',
      rankingKey: 'invalid-short',
      exp: 650,
      hp: 7,
      items: { heal_drop: 2 },
      history: { 'q1::word': [true, true] },
      flags: { 'q1::word': 0, oldTrue: true, oldFalse: false },
      settings: { studyMode: 'weak', soundEnabled: true, theme: 'light' },
      autosave: { dungeonId: 'd001', currentIndex: 2 },
    }),
    true
  );
  assert.equal(reasons.length, 0, 'importCloudSnapshot は一切 onChange を発火しない');
  assert.equal(st.getRankingKey(), existingKey, '不正/欠損クラウド rankingKey 時はローカル有効値を維持');
  assert.equal(st.getFlagLevel('q1::word'), 0);
  assert.equal(st.getFlagLevel('oldTrue'), 3);
  assert.equal(st.getFlagLevel('oldFalse'), 3);
  assert.equal(st.loadSettings().soundEnabled, false);
  assert.equal(st.loadSettings().theme, 'dark');
  assert.equal(st.loadSettings().studyMode, 'weak');

  // resetBattleRecord / resetExp は 1 回だけ 'resetBattleRecord' 通知（フラグ・主人公名・設定・rankingKey 保持）
  const lvAfterReset = st.resetBattleRecord();
  assert.equal(lvAfterReset.level, 1);
  assert.deepEqual(reasons, ['resetBattleRecord'], 'resetBattleRecord は 1 回だけ通知');
  assert.equal(st.getPlayerName(), 'クラウド勇者');
  assert.equal(st.getRankingKey(), existingKey);
  assert.equal(st.getFlagLevel('q1::word'), 0);
  assert.equal(st.loadSettings().theme, 'dark');

  reasons.length = 0;
  st.resetExp();
  assert.deepEqual(reasons, ['resetBattleRecord'], 'resetExp も 1 回だけ通知');

  // ネスト抑止安全性（suppressChangeDepth）：importCloudSnapshot 内で再度 importCloudSnapshot＋外部更新が走っても外側の抑止が解除されない
  const sbNest = createSandbox();
  const nestReasons = [];
  sbNest.EigoStorage.onChange((r) => nestReasons.push(r));
  const origImport = sbNest.EigoBattleStats.importSnapshot;
  let innerRan = false;
  sbNest.EigoBattleStats.importSnapshot = () => {
    if (!innerRan) {
      innerRan = true;
      sbNest.EigoStorage.importCloudSnapshot({ exp: 20, hp: 10, items: {}, history: {} });
      sbNest.EigoStorage.notifyExternalChange('nested_after_inner_import');
    }
  };
  try {
    sbNest.EigoStorage.importCloudSnapshot({ exp: 50, hp: 10, items: {}, history: {} });
  } finally {
    sbNest.EigoBattleStats.importSnapshot = origImport;
  }
  assert.equal(innerRan, true);
  assert.equal(nestReasons.length, 0, 'ネスト内側終了後も外側抑止中は onChange 非発火');
  sbNest.EigoStorage.notifyExternalChange('after_outer_import');
  assert.deepEqual(nestReasons, ['after_outer_import'], '外側終了後は通常通り onChange 復帰');

  // 主人公名の仕様差：setPlayerName は 12 文字切り詰め、renamePlayerNameForDuplicate は too_long 拒否＋suppressNotify 維持
  const { EigoStorage: stName } = createSandbox();
  const nameReasons = [];
  stName.onChange((r) => nameReasons.push(r));
  const setRes = stName.setPlayerName('あいうえおかきくけこさしすせそ');
  assert.equal(setRes.ok, true);
  assert.equal(setRes.name, 'あいうえおかきくけこさし');
  assert.deepEqual(nameReasons, ['playerName']);

  const tooLongRename = stName.renamePlayerNameForDuplicate('あいうえおかきくけこさしす');
  assert.equal(tooLongRename.ok, false);
  assert.equal(tooLongRename.reason, 'too_long');

  nameReasons.length = 0;
  const suppressedRename = stName.renamePlayerNameForDuplicate('新しい勇者', { suppressNotify: true });
  assert.equal(suppressedRename.ok, true);
  assert.equal(stName.getPlayerName(), '新しい勇者');
  assert.equal(nameReasons.length, 0, 'suppressNotify: true で onChange 非発火');
});

// ---------------------------------------------------------------------------
// 18. Task #14: JSON問題管理CLI・EigoQuestionBank・熟語6パターン・固定4択・enabled除外
// ---------------------------------------------------------------------------
console.log('\n[18] Task #14: JSON問題管理CLI・EigoQuestionBank・熟語6パターン・固定4択・enabled除外');

function createTask14Sandbox(initialStorage = {}) {
  const sb = createSandbox(initialStorage);
  for (const rel of ['data/questions-bundle.js', 'js/question-bank.js', 'js/quiz-session.js']) {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(code, sb, { filename: rel });
  }
  return sb;
}

test('Task #14: questions-cli.mjs の validate / init-enabled / disable(--delete) / enable / build ＆ IPA 1.3 防御', () => {
  const cliPath = path.join(ROOT, 'scripts/questions-cli.mjs');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eigo-quest-t14-'));
  try {
    const j1Dir = path.join(tmpDir, 'j1');
    fs.mkdirSync(j1Dir, { recursive: true });
    const sampleRecords = [
      {
        id: 'j1-P01-01-001',
        unit: 'P01',
        type: 'word_en_to_ja_choice',
        question: 'shy',
        answer: 'はずかしがり屋の',
        choices: ['はずかしがり屋の', '元気な', 'やさしい', '静かな'],
        alts: [],
        note: '形容詞',
        difficulty: 1,
      },
      {
        id: 'j1-P01-02-001',
        unit: 'P01',
        type: 'word_ja_to_en_choice',
        question: 'はずかしがり屋の',
        answer: 'shy',
        choices: ['shy', 'active', 'kind', 'quiet'],
        alts: [],
        note: '形容詞',
        difficulty: 1,
      },
      {
        id: 'j1-P01-03-001',
        unit: 'P01',
        type: 'word_ja_to_en_input',
        question: 'はずかしがり屋の',
        answer: 'shy',
        choices: [],
        alts: [],
        note: '形容詞',
        difficulty: 1,
      },
    ];
    const p01Path = path.join(j1Dir, 'P01.json');
    fs.writeFileSync(p01Path, `${JSON.stringify(sampleRecords, null, 2)}\n`, 'utf8');

    // enabled 未付与の状態では validate は失敗する
    assert.throws(() => {
      execFileSync(process.execPath, [cliPath, 'validate', '--grade', 'j1', '--base-dir', tmpDir], {
        stdio: 'pipe',
      });
    }, 'enabled 欠落時は validate が非ゼロ終了すること');

    // init-enabled 初回実行 → 3件更新、2回目は冪等（0件更新）
    const init1 = execFileSync(
      process.execPath,
      [cliPath, 'init-enabled', '--grade', 'j1', '--base-dir', tmpDir],
      { encoding: 'utf8' }
    );
    assert.match(init1, /updatedRecords=3/);
    const init2 = execFileSync(
      process.execPath,
      [cliPath, 'init-enabled', '--grade', 'j1', '--base-dir', tmpDir],
      { encoding: 'utf8' }
    );
    assert.match(init2, /updatedRecords=0/);

    // validate 正常 PASS
    const valOut = execFileSync(
      process.execPath,
      [cliPath, 'validate', '--grade', 'j1', '--base-dir', tmpDir],
      { encoding: 'utf8' }
    );
    assert.match(valOut, /エラー 0 件/);

    // --delete エイリアスで論理削除（enabled: false・レコード保持）
    execFileSync(
      process.execPath,
      [cliPath, '--delete', 'j1-P01-01-001', '--base-dir', tmpDir],
      { stdio: 'pipe' }
    );
    const afterDisable = JSON.parse(fs.readFileSync(p01Path, 'utf8'));
    assert.equal(afterDisable.length, 3, '物理削除されず3件残ること');
    assert.equal(afterDisable[0].enabled, false, '対象IDのみ enabled: false になること');
    assert.equal(afterDisable[1].enabled, true);

    // enable で再有効化
    execFileSync(
      process.execPath,
      [cliPath, 'enable', '--id', 'j1-P01-01-001', '--base-dir', tmpDir],
      { stdio: 'pipe' }
    );
    const afterEnable = JSON.parse(fs.readFileSync(p01Path, 'utf8'));
    assert.equal(afterEnable[0].enabled, true);

    // build の決定論性（2回出力が完全一致）
    const out1 = path.join(tmpDir, 'bundle1.js');
    const out2 = path.join(tmpDir, 'bundle2.js');
    execFileSync(
      process.execPath,
      [cliPath, 'build', '--grade', 'j1', '--base-dir', tmpDir, '--out', out1],
      { stdio: 'pipe' }
    );
    execFileSync(
      process.execPath,
      [cliPath, 'build', '--grade', 'j1', '--base-dir', tmpDir, '--out', out2],
      { stdio: 'pipe' }
    );
    assert.equal(fs.readFileSync(out1, 'utf8'), fs.readFileSync(out2, 'utf8'), 'build 出力が決定論的であること');

    // IPA 1.3 防御：不正 ID / パストラバーサル / 不正 grade 拒否
    for (const badArgs of [
      ['disable', '--id', '../P01-01-001', '--base-dir', tmpDir],
      ['disable', '--id', 'j1-P01-01-99', '--base-dir', tmpDir],
      ['validate', '--grade', '../j1', '--base-dir', tmpDir],
      ['validate', '--grade', 'j9', '--base-dir', tmpDir],
    ]) {
      assert.throws(() => {
        execFileSync(process.execPath, [cliPath, ...badArgs], { stdio: 'pipe' });
      }, `不正引数が拒否されること: ${badArgs.join(' ')}`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Task #14: EigoQuestionBank ＆ 実バンドル（12単元・1,884問・WM英文0問・enabled除外・IDキー互換）', () => {
  const sb = createTask14Sandbox();
  const bundle = sb.EIGO_QUEST_QUESTIONS_BUNDLE;
  const bank = sb.EigoQuestionBank;
  const g = sb.EigoGrading;
  const st = sb.EigoStorage;

  assert.equal(bundle.version, 1);
  assert.equal(bundle.grade, 'j1');
  assert.equal(bundle.units.length, 12);
  assert.equal(bundle.questions.length, 1884);

  const bundleChapters = bank.getBundleChapters();
  assert.equal(bundleChapters.length, 12);
  const wm = bundleChapters.find((c) => c.code === 'WM');
  assert.ok(wm, 'WM 単元が存在すること');
  assert.equal(wm.sentences.length, 0, 'WM は英文 0 問でも安全に処理されること');
  assert.ok(wm.words.length > 0 && wm.idioms.length > 0);

  // 全有効プール（1,884問）が生成でき、すべて新形式 ID がそのまま key になる
  const fullPool = g.buildQuestionPool(
    bundleChapters,
    bundleChapters.map((c) => c.id),
    g.PATTERN_ORDER
  );
  assert.equal(fullPool.length, 1884);
  assert.ok(fullPool.every((q) => bank.isJsonQuestionId(q.key) && q.key === q.itemId));

  // 非 JSON 形式のレガシー項目でも makeQuestionKey 形式の互換性を維持
  const legacyPool = g.buildQuestionPool(
    [{ id: 'unit1', code: 'Unit 1', title: 'Legacy', sentences: [{ id: 'u1_s1', en: 'I am Ken.', ja: '私はケンです。' }], words: [] }],
    ['unit1'],
    ['en_to_ja_sentence']
  );
  assert.equal(legacyPool[0].key, st.makeQuestionKey(legacyPool[0].itemId, 'en_to_ja_sentence'));

  // enabled: false の問題はプールから除外され、履歴・フラグは保持される
  const disabledId = bundle.questions[0].id;
  st.recordResult(disabledId, true);
  st.setFlagLevel(disabledId, 2);
  const modifiedBundle = {
    ...bundle,
    questions: bundle.questions.map((q) => (q.id === disabledId ? { ...q, enabled: false } : q)),
  };
  const modChapters = bank.normalizeBundleToChapters(modifiedBundle);
  const modPool = g.buildQuestionPool(
    modChapters,
    modChapters.map((c) => c.id),
    g.PATTERN_ORDER
  );
  assert.equal(modPool.length, 1883, 'enabled: false の 1 問が除外されること');
  assert.equal(modPool.some((q) => q.key === disabledId), false);
  assert.deepEqual(Array.from(st.getHistory(disabledId)), [true], '無効化後も履歴は保持されること');
  assert.equal(st.getFlagLevel(disabledId), 2, '無効化後もフラグは保持されること');
});

test('Task #14: 熟語 6 パターン・制限時間（45/90秒）・EXP（1/2/3）・差分下線（英文のみ）・~ / ～ 採点', () => {
  const sb = createTask14Sandbox();
  const g = sb.EigoGrading;
  const qs = sb.EigoQuizSession;
  const bank = sb.EigoQuestionBank;

  // 6 パターン定義
  assert.equal(g.PATTERN_ORDER.length, 6);
  assert.ok(g.PATTERN_ORDER.includes('en_to_ja_idiom'));
  assert.ok(g.PATTERN_ORDER.includes('ja_to_en_idiom'));
  assert.equal(g.PATTERNS.en_to_ja_idiom.kind, 'idiom');
  assert.equal(g.PATTERNS.ja_to_en_idiom.kind, 'idiom');

  // 制限時間：単語 30/60・熟語 45/90・英文 60/180
  assert.equal(qs.getTimeLimitSeconds({ kind: 'word', patternId: 'ja_to_en_word' }, 'choice'), 30);
  assert.equal(qs.getTimeLimitSeconds({ kind: 'word', patternId: 'ja_to_en_word' }, 'typing'), 60);
  assert.equal(qs.getTimeLimitSeconds({ kind: 'idiom', patternId: 'en_to_ja_idiom' }, 'choice'), 45);
  assert.equal(qs.getTimeLimitSeconds({ kind: 'idiom', patternId: 'ja_to_en_idiom' }, 'choice'), 45);
  assert.equal(qs.getTimeLimitSeconds({ kind: 'idiom', patternId: 'ja_to_en_idiom' }, 'typing'), 90);
  assert.equal(qs.getTimeLimitSeconds({ kind: 'sentence', patternId: 'ja_to_en_sentence' }, 'choice'), 60);
  assert.equal(qs.getTimeLimitSeconds({ kind: 'sentence', patternId: 'ja_to_en_sentence' }, 'typing'), 180);

  // EXP：熟語は単語と同じ（1 / 2 / 3）
  assert.equal(g.calculateQuestionExp({ patternId: 'en_to_ja_idiom' }, 'choice', false).base, 1);
  assert.equal(g.calculateQuestionExp({ patternId: 'ja_to_en_idiom' }, 'choice', false).base, 2);
  assert.equal(g.calculateQuestionExp({ patternId: 'ja_to_en_idiom' }, 'typing', false).base, 3);
  assert.equal(g.calculateQuestionExp({ patternId: 'ja_to_en_idiom' }, 'typing', true).total, 5);

  // ~ / ～ を含む全熟語入力問題（実データ23件）で ~ あり・～ あり・~ なしすべて正解判定
  const bundleChapters = bank.getBundleChapters();
  const idiomInputs = g.buildQuestionPool(
    bundleChapters,
    bundleChapters.map((c) => c.id),
    ['ja_to_en_idiom'],
    { inputModes: ['typing'] }
  );
  const tildeQuestions = idiomInputs.filter((q) => /[~～〜]/.test(q.answer));
  assert.ok(tildeQuestions.length >= 20, `~ を含む熟語入力問題が検出されること (${tildeQuestions.length})`);
  for (const q of tildeQuestions) {
    const withoutTilde = q.answer.replace(/[~～〜]/g, ' ').replace(/\s+/g, ' ').trim();
    const fullWidthTilde = q.answer.replace(/~/g, '～');
    assert.equal(g.checkTypedAnswer(q, q.answer), true, `元正解で一致: ${q.key}`);
    assert.equal(g.checkTypedAnswer(q, withoutTilde), true, `~ なしで一致: ${q.key} (${withoutTilde})`);
    assert.equal(g.checkTypedAnswer(q, fullWidthTilde), true, `全角～で一致: ${q.key}`);
  }
});

test('Task #14: 固定4択優先・spell_rewrite ペア参照・ペア無効時フォールバック・オートセーブ安全破棄', () => {
  const sb = createTask14Sandbox();
  const g = sb.EigoGrading;
  const qs = sb.EigoQuizSession;
  const bank = sb.EigoQuestionBank;
  const bundle = sb.EIGO_QUEST_QUESTIONS_BUNDLE;

  const bundleChapters = bank.getBundleChapters();
  const p01 = bundleChapters.find((c) => c.code === 'P01');

  // 固定 4 択の優先使用
  const wordChoicePool = g.buildQuestionPool([p01], [p01.id], ['en_to_ja_word'], {
    inputModes: ['choice'],
  });
  const q01 = wordChoicePool.find((q) => q.key === 'j1-P01-01-001');
  assert.ok(q01 && Array.isArray(q01.fixedChoices) && q01.fixedChoices.length === 4);
  const generated = g.generateChoices(q01, bundleChapters, [p01.id]);
  assert.deepEqual(generated.slice().sort(), q01.fixedChoices.slice().sort());

  // 入力式レコード（03）がペア選択式レコード（02）の固定 4 択を pairChoices として参照（spell_rewrite用）
  const wordInputPool = g.buildQuestionPool([p01], [p01.id], ['ja_to_en_word'], {
    inputModes: ['typing'],
  });
  const q03 = wordInputPool.find((q) => q.key === 'j1-P01-03-001');
  const pairRec = bundle.questions.find((r) => r.id === 'j1-P01-02-001');
  assert.ok(q03 && Array.isArray(q03.pairChoices), '入力式がペア選択式の固定4択を保持すること');
  assert.deepEqual(q03.pairChoices.slice().sort(), pairRec.choices.slice().sort());
  const rewriteChoices = g.generateChoices(q03, bundleChapters, [p01.id]);
  assert.deepEqual(rewriteChoices.slice().sort(), pairRec.choices.slice().sort());

  // ペア選択式（02）が無効化されている場合は pairChoices === null で動的生成へフォールバック
  const pairDisabledBundle = {
    ...bundle,
    questions: bundle.questions.map((r) => (r.id === 'j1-P01-02-001' ? { ...r, enabled: false } : r)),
  };
  const pdChapters = bank.normalizeBundleToChapters(pairDisabledBundle);
  const pdP01 = pdChapters.find((c) => c.code === 'P01');
  const pdQ03 = g
    .buildQuestionPool([pdP01], [pdP01.id], ['ja_to_en_word'], { inputModes: ['typing'] })
    .find((q) => q.key === 'j1-P01-03-001');
  assert.equal(pdQ03.pairChoices, null, 'ペア無効時は pairChoices が null になること');
  const fallbackChoices = g.generateChoices(pdQ03, pdChapters, [pdP01.id]);
  assert.equal(fallbackChoices.length, 4, 'フォールバックでも4択が生成されること');
  assert.ok(fallbackChoices.includes(pdQ03.answer));

  // オートセーブ復元時に無効化済み・存在しない ID が含まれると mismatch で安全に破棄される
  const restored = qs.restoreAutosaveSession({
    v: 1,
    questionKeys: ['j1-P01-01-999'],
    currentIndex: 0,
    answered: false,
    questionInputModes: ['choice'],
    studyMode: 'normal',
  });
  assert.equal(restored.ok, false);
  assert.equal(restored.reason, 'mismatch');
});

// ---------------------------------------------------------------------------
// 19. Task #10 本番データセット差し替え・旧データ互換・段階描画テスト
// ---------------------------------------------------------------------------
console.log('\n[19] Task #10 本番データセット差し替え・旧データ互換・段階描画');

test('Task #10: EigoQuestionBank.getChapters() キャッシュ整合・WM英文0問プール', () => {
  const sb = createSandbox();
  const bank = sb.EigoQuestionBank;
  const g = sb.EigoGrading;

  const ch1 = bank.getChapters();
  const ch2 = bank.getChapters();
  assert.equal(ch1, ch2, '同一バンドル参照時はキャッシュされた配列を返すこと');
  assert.equal(ch1.length, 12);

  // WM のみ＋英文パターンのみ選択時は 0 問
  const wmSentencePool = g.buildQuestionPool(ch1, ['j1-WM'], ['en_to_ja_sentence', 'ja_to_en_sentence']);
  assert.equal(wmSentencePool.length, 0, 'WM 単元の英文プールは 0 問であること');
  const wmWordIdiomPool = g.buildQuestionPool(ch1, ['j1-WM'], ['en_to_ja_word', 'ja_to_en_idiom']);
  assert.ok(wmWordIdiomPool.length > 0, 'WM 単元の単語・熟語プールは 1 問以上あること');
});

test('Task #10: 旧 autosave（u1_s1::...）を renderAutosaveBanner() が安全破棄しバナー非表示にする', () => {
  const legacyAutosave = {
    v: 1,
    savedAt: Date.now(),
    questionKeys: ['u1_s1::en_to_ja_sentence', 'u1_w1::en_to_ja_word'],
    currentIndex: 0,
    answered: false,
    questionInputModes: ['choice', 'choice'],
    studyMode: 'normal',
  };
  const env = loadAppModulesSandbox(['js/quiz-session.js'], {
    initialStorage: {
      eigo_quest_autosave_v1: JSON.stringify(legacyAutosave),
    },
    elementIds: [
      'autosave-banner',
      'autosave-banner-detail',
      'autosave-resume-btn',
      'autosave-discard-btn',
    ],
  });
  const { sb, el } = env;
  const qs = sb.EigoQuizSession;
  const st = createDefaultAppState(sb);
  qs.init({ getState: () => st });

  assert.ok(sb.EigoStorage.loadAutosave() !== null, '初期状態で旧オートセーブが存在すること');
  qs.renderAutosaveBanner();
  assert.equal(el('autosave-banner').hidden, true, '旧キーを含むオートセーブではバナーが非表示になること');
  assert.equal(sb.EigoStorage.loadAutosave(), null, '旧オートセーブが自動クリーンアップされること');
});

test('Task #10: 旧 history/flags 共存時の無エラー・Lv/EXP/HP/戦績/主人公名の完全保持', () => {
  const sb = createSandbox({
    eigo_quest_history_v1: JSON.stringify({
      'u1_s1::en_to_ja_sentence': [true, false, true],
      'j1-P01-01-001': [true, true, true],
    }),
    eigo_quest_flags_v1: JSON.stringify({
      'u1_s1::en_to_ja_sentence': 2,
      'j1-P01-01-001': 1,
    }),
    eigo_quest_xp_v1: '250',
    eigo_quest_hp_v1: '8',
    eigo_quest_player_name_v1: 'アキラ',
    eigo_quest_settings_v1: JSON.stringify({
      selectedChapterIds: ['unit1', 'unit2'],
      selectedPatternIds: ['en_to_ja_sentence', 'ja_to_en_word'],
      studyMode: 'normal',
      selectedInputModes: ['choice', 'typing'],
    }),
  });

  const st = sb.EigoStorage;
  const bank = sb.EigoQuestionBank;
  const g = sb.EigoGrading;

  // Lv/EXP/HP/主人公名が保持されていること
  assert.equal(st.getTotalExp(), 250);
  assert.equal(st.getHp(), 8);
  assert.equal(st.getDisplayPlayerName(), 'アキラ');
  assert.equal(st.hasPlayerName(), true);

  // 旧キーが残っていても新1,884問の集計がエラーなく動作すること
  const chapters = bank.getChapters();
  const all = g.buildQuestionPool(chapters, chapters.map((c) => c.id), g.PATTERN_ORDER);
  assert.equal(all.length, 1884);
  let attempted = 0;
  for (const q of all) {
    if (st.getStats(q.key).attempts > 0) attempted += 1;
  }
  assert.equal(attempted, 1, '新IDの履歴のみ集計対象となること');
  assert.equal(st.getFlagLevel('j1-P01-01-001'), 1);
  assert.deepEqual(Array.from(st.getHistory('u1_s1::en_to_ja_sentence')), [true, false, true], '旧履歴自体は破損せず保持されること');

  // 旧 selectedChapterIds (unit1, unit2) は有効章集合に一致しないため全12単元へフォールバック可能
  const saved = st.loadSettings();
  const validIds = new Set(chapters.map((c) => c.id));
  const filteredChapters = (saved.selectedChapterIds || []).filter((id) => validIds.has(id));
  assert.equal(filteredChapters.length, 0);
  const resolvedChapters = filteredChapters.length > 0 ? filteredChapters : chapters.map((c) => c.id);
  assert.equal(resolvedChapters.length, 12, '旧章IDのみの場合は全12単元へフォールバックすること');
});

test('Task #10: 戦績タブ④「問題一覧」の50件段階描画・絞り込みリセット・全件統計維持', () => {
  const env = loadAppModulesSandbox(['js/quiz-session.js', 'js/effects-ui.js', 'js/screens-ui.js'], {
    initialStorage: {
      eigo_quest_history_v1: JSON.stringify({
        'j1-P01-01-001': [false, false],
        'j1-WM-01-001': [false, false],
      }),
    },
    elementIds: [
      'stat-attempted',
      'stat-accuracy',
      'stat-weak',
      'stat-mastered',
      'filter-chapter',
      'filter-pattern',
      'filter-flag',
      'filter-status-group',
      'records-practice-weak-btn',
      'records-list',
    ],
  });
  const { sb, el } = env;
  const st = createDefaultAppState(sb);
  sb.EigoQuizSession.init({ getState: () => st });
  sb.EigoScreensUI.init({ getState: () => st });

  sb.EigoScreensUI.renderRecordsView();
  const initialHtml = el('records-list').innerHTML;
  const initialRowCount = (initialHtml.match(/class="record-row"/g) || []).length;
  assert.equal(initialRowCount, 50, '初期描画は 50 件のみであること');
  assert.ok(initialHtml.includes('表示中：50 / 1884問（全1884問）'), '件数サマリーが表示されること');
  assert.ok(initialHtml.includes('さらに 50 件を表示（残り 1834 問）'), '残り件数付きボタンが表示されること');

  // 統計サマリー・苦手復習ボタンは全1,884問対象（WMの問題も含む2件）
  assert.equal(el('stat-attempted').textContent, '2 / 1884');
  assert.equal(el('stat-weak').textContent, '2問');
  assert.equal(el('records-practice-weak-btn').dataset.weakCount, '2');

  // 絞り込み変更時は50件へリセットされ、対象単元の件数になる
  st.recordsFilter.chapterId = 'j1-WM';
  sb.EigoScreensUI.renderRecordsView();
  const wmHtml = el('records-list').innerHTML;
  const wmRowCount = (wmHtml.match(/class="record-row"/g) || []).length;
  assert.equal(wmRowCount, 50, '絞り込み変更後も先頭 50 件表示であること');
  assert.ok(wmHtml.includes('表示中：50 / 180問（全1884問中）'), '絞り込み件数と全体件数が表示されること');
  assert.ok(wmHtml.includes('さらに 50 件を表示（残り 130 問）'));
});

// ---------------------------------------------------------------------------
// 20. Task #47: 3段階難易度（CLI算出/検証・データ層・ストレージ同期・プール/ボス・UI/タブ④）
// ---------------------------------------------------------------------------
console.log('\n[20] Task #47: 3段階難易度（CLI・QuestionBank・Storage・QuizSession・ScreensUI）');

const questionsCliModule = await import('../scripts/questions-cli.mjs');

test('Task #47: questions-cli.mjs computeDifficulty 境界値・init-difficulty 冪等性 & --force・validate 不正拒否・実データ1,884問分布と単調増加', () => {
  const { computeDifficulty, computeStats } = questionsCliModule;
  const cliPath = path.join(ROOT, 'scripts/questions-cli.mjs');

  // 1. computeDifficulty 境界値テスト
  // 単語: alphaLen 4/5/6/7/8 + apostrophe + isVeryLate(P08~) + format(0/1/2)
  assert.equal(computeDifficulty({ unit: 'P01', type: 'word_en_to_ja_choice', question: 'bear', answer: 'くま' }), 1); // 0+0=0
  assert.equal(computeDifficulty({ unit: 'P01', type: 'word_ja_to_en_input', question: 'くま', answer: 'bear' }), 1); // 0+2=2
  assert.equal(computeDifficulty({ unit: 'P01', type: 'word_ja_to_en_input', question: 'りんご', answer: 'apple' }), 2); // 1+2=3
  assert.equal(computeDifficulty({ unit: 'P01', type: 'word_en_to_ja_choice', question: 'friend', answer: '友達' }), 1); // 2+0=2
  assert.equal(computeDifficulty({ unit: 'P08', type: 'word_en_to_ja_choice', question: 'friend', answer: '友達' }), 2); // (2+1)+0=3
  assert.equal(computeDifficulty({ unit: 'P01', type: 'word_en_to_ja_choice', question: "o'clock", answer: '〜時' }), 2); // (2+1)+0=3
  assert.equal(computeDifficulty({ unit: 'P01', type: 'word_ja_to_en_input', question: '生徒', answer: 'student' }), 3); // 3+2=5
  assert.equal(computeDifficulty({ unit: 'P01', type: 'word_ja_to_en_choice', question: 'バスケットボール', answer: 'basketball' }), 3); // 4+1=5

  // 熟語: 語数/文字数/tilde/apostrophe
  assert.equal(computeDifficulty({ unit: 'P01', type: 'idiom_en_to_ja_choice', question: 'get up', answer: '起きる' }), 1); // 0+0=0
  assert.equal(computeDifficulty({ unit: 'P01', type: 'idiom_ja_to_en_input', question: '起きる', answer: 'get up' }), 1); // 0+2=2
  assert.equal(computeDifficulty({ unit: 'P01', type: 'idiom_en_to_ja_choice', question: 'look after', answer: '世話をする' }), 1); // 2+0=2
  assert.equal(computeDifficulty({ unit: 'P01', type: 'idiom_ja_to_en_choice', question: '世話をする', answer: 'look after' }), 2); // 2+1=3
  assert.equal(computeDifficulty({ unit: 'P01', type: 'idiom_en_to_ja_choice', question: 'listen to ~', answer: '〜を聴く' }), 2); // (2+1)+0=3
  assert.equal(computeDifficulty({ unit: 'P01', type: 'idiom_ja_to_en_input', question: '〜を聴く', answer: 'listen to ~' }), 3); // (2+1)+2=5
  assert.equal(computeDifficulty({ unit: 'P01', type: 'idiom_en_to_ja_choice', question: 'in front of ~', answer: '〜の前に' }), 2); // (3+1)+0=4
  assert.equal(computeDifficulty({ unit: 'P01', type: 'idiom_ja_to_en_choice', question: '〜の前に', answer: 'in front of ~' }), 3); // (3+1)+1=5
  assert.equal(computeDifficulty({ unit: 'P01', type: 'idiom_en_to_ja_choice', question: 'take a picture of ~', answer: '〜の写真を撮る' }), 3); // (4+1)+0=5

  // 英文: 語数 4/5/6/7/8 + isLate(P05~)
  assert.equal(computeDifficulty({ unit: 'P01', type: 'sentence_en_to_ja_choice', question: 'I am a student.', answer: '私は生徒です。' }), 1); // 1+0=1
  assert.equal(computeDifficulty({ unit: 'P05', type: 'sentence_en_to_ja_choice', question: 'I am a student.', answer: '私は生徒です。' }), 1); // (1+1)+0=2
  assert.equal(computeDifficulty({ unit: 'P05', type: 'sentence_ja_to_en_choice', question: '私は生徒です。', answer: 'I am a student.' }), 2); // (1+1)+1=3
  assert.equal(computeDifficulty({ unit: 'P01', type: 'sentence_ja_to_en_input', question: 'これは私のペンです。', answer: 'This is my new pen.' }), 2); // 2+2=4
  assert.equal(computeDifficulty({ unit: 'P05', type: 'sentence_ja_to_en_input', question: 'これは私のペンです。', answer: 'This is my new pen.' }), 3); // (2+1)+2=5
  assert.equal(computeDifficulty({ unit: 'P01', type: 'sentence_en_to_ja_choice', question: 'One two three four five six seven eight.', answer: '文' }), 3); // (4+1)+0=5
  assert.equal(computeDifficulty({ unit: 'P01', type: 'unknown_type', question: 'a', answer: 'b' }), 2, '未知タイプは2へフォールバック');

  // 2. 実データ 1,884 問の分布・単元最低件数・同一語句3パターン単調増加検証
  const realStats = computeStats({ grade: 'j1' });
  assert.equal(realStats.total, 1884);
  assert.deepEqual(realStats.byDifficulty, { 1: 700, 2: 724, 3: 460 }, '実データ難易度分布が 700/724/460 であること');
  for (const [unit, info] of Object.entries(realStats.byUnit)) {
    for (const lv of [1, 2, 3]) {
      assert.ok(info.byDifficulty[lv] >= 18, `${unit} の難易度 ${lv} が 18 問以上であること (${info.byDifficulty[lv]})`);
    }
  }

  const sb = createTask14Sandbox();
  const bundleQs = sb.EIGO_QUEST_QUESTIONS_BUNDLE.questions;
  const byId = new Map(bundleQs.map((q) => [q.id, q]));
  const tripletGroups = [
    ['01', '02', '03'],
    ['04', '05', '06'],
    ['07', '08', '09'],
  ];
  let checkedTriplets = 0;
  for (const q of bundleQs) {
    const parts = q.id.split('-');
    for (const [c1, c2, c3] of tripletGroups) {
      if (parts[2] !== c1) continue;
      const q2 = byId.get(`${parts[0]}-${parts[1]}-${c2}-${parts[3]}`);
      const q3 = byId.get(`${parts[0]}-${parts[1]}-${c3}-${parts[3]}`);
      assert.ok(q2 && q3, `3パターン対が存在すること: ${q.id}`);
      assert.ok(
        q.difficulty <= q2.difficulty && q2.difficulty <= q3.difficulty,
        `単調増加違反 (${q.id}): ${q.difficulty} <= ${q2.difficulty} <= ${q3.difficulty}`
      );
      checkedTriplets += 1;
    }
  }
  assert.equal(checkedTriplets, 628, '全628語句・文の3パターン対で単調増加を検証');

  // 3. CLI init-difficulty 冪等性・手動変更保護・--force・不正値 validate 拒否・build 決定論性
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eigo-quest-t47-'));
  try {
    const j1Dir = path.join(tmpDir, 'j1');
    fs.mkdirSync(j1Dir, { recursive: true });
    const baseRecs = [
      {
        id: 'j1-P01-01-001',
        unit: 'P01',
        type: 'word_en_to_ja_choice',
        question: 'student',
        answer: '生徒',
        choices: ['生徒', '先生', '友達', '学校'],
        alts: [],
        note: '名詞',
        enabled: true,
      },
      {
        id: 'j1-P01-02-001',
        unit: 'P01',
        type: 'word_ja_to_en_choice',
        question: '生徒',
        answer: 'student',
        choices: ['student', 'teacher', 'friend', 'school'],
        alts: [],
        note: '名詞',
        enabled: true,
      },
      {
        id: 'j1-P01-03-001',
        unit: 'P01',
        type: 'word_ja_to_en_input',
        question: '生徒',
        answer: 'student',
        choices: [],
        alts: [],
        note: '名詞',
        enabled: true,
      },
    ];
    const p01Path = path.join(j1Dir, 'P01.json');
    fs.writeFileSync(p01Path, `${JSON.stringify(baseRecs, null, 2)}\n`, 'utf8');

    // difficulty 欠落時は validate 失敗
    assert.throws(() => {
      execFileSync(process.execPath, [cliPath, 'validate', '--grade', 'j1', '--base-dir', tmpDir], { stdio: 'pipe' });
    }, 'difficulty 欠落時は validate 失敗');

    // 不正値（0, 4, 1.5, '1', null, true）はいずれも validate 失敗
    for (const badDiff of [0, 4, 1.5, '1', null, true]) {
      const broken = baseRecs.map((r, i) => ({ ...r, difficulty: i === 0 ? badDiff : 1 }));
      fs.writeFileSync(p01Path, `${JSON.stringify(broken, null, 2)}\n`, 'utf8');
      assert.throws(() => {
        execFileSync(process.execPath, [cliPath, 'validate', '--grade', 'j1', '--base-dir', tmpDir], { stdio: 'pipe' });
      }, `不正 difficulty (${String(badDiff)}) は validate 失敗`);
    }

    // 欠落状態へ戻して init-difficulty 実行
    fs.writeFileSync(p01Path, `${JSON.stringify(baseRecs, null, 2)}\n`, 'utf8');
    const init1 = execFileSync(
      process.execPath,
      [cliPath, 'init-difficulty', '--grade', 'j1', '--base-dir', tmpDir],
      { encoding: 'utf8' }
    );
    assert.match(init1, /updatedRecords=3/);
    const afterInit = JSON.parse(fs.readFileSync(p01Path, 'utf8'));
    assert.deepEqual(afterInit.map((r) => r.difficulty), [2, 2, 3]);

    // 手動調整を保護する冪等性
    afterInit[0].difficulty = 1;
    fs.writeFileSync(p01Path, `${JSON.stringify(afterInit, null, 2)}\n`, 'utf8');
    const init2 = execFileSync(
      process.execPath,
      [cliPath, 'init-difficulty', '--grade', 'j1', '--base-dir', tmpDir],
      { encoding: 'utf8' }
    );
    assert.match(init2, /updatedRecords=0/);
    assert.equal(JSON.parse(fs.readFileSync(p01Path, 'utf8'))[0].difficulty, 1, '通常実行では手動値を上書きしない');

    // --force で再計算上書き
    const initForce = execFileSync(
      process.execPath,
      [cliPath, 'init-difficulty', '--grade', 'j1', '--base-dir', tmpDir, '--force'],
      { encoding: 'utf8' }
    );
    assert.match(initForce, /updatedRecords=1/);
    assert.equal(JSON.parse(fs.readFileSync(p01Path, 'utf8'))[0].difficulty, 2, '--force で算出値へ再計算');

    // build に difficulty が含まれ、stats に難易度内訳が出力される
    const outBundle = path.join(tmpDir, 'bundle.js');
    execFileSync(
      process.execPath,
      [cliPath, 'build', '--grade', 'j1', '--base-dir', tmpDir, '--out', outBundle],
      { stdio: 'pipe' }
    );
    const bundleContent = fs.readFileSync(outBundle, 'utf8');
    assert.ok(bundleContent.includes('"difficulty":2') && bundleContent.includes('"difficulty":3'));

    const statsOut = execFileSync(
      process.execPath,
      [cliPath, 'stats', '--grade', 'j1', '--base-dir', tmpDir],
      { encoding: 'utf8' }
    );
    assert.match(statsOut, /難易度別:.*★かんたん=0.*★★ふつう=2.*★★★むずかしい=1/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Task #47: EigoQuestionBank & EigoGrading の difficulty 正規化・フォールバック・spell_rewrite 難易度一貫性', () => {
  const sb = createTask14Sandbox();
  const bank = sb.EigoQuestionBank;
  const g = sb.EigoGrading;
  const bundle = sb.EIGO_QUEST_QUESTIONS_BUNDLE;

  assert.equal(bank.normalizeDifficulty(1), 1);
  assert.equal(bank.normalizeDifficulty(2), 2);
  assert.equal(bank.normalizeDifficulty(3), 3);
  for (const invalid of [undefined, null, 0, 4, -1, 1.5, '1', NaN, true, {}]) {
    assert.equal(bank.normalizeDifficulty(invalid), 2, `不正値 ${String(invalid)} は 2 へフォールバック`);
  }

  // 全1,884問に difficulty ∈ {1,2,3} が設定されている
  const chapters = bank.getChapters();
  const allQs = g.buildQuestionPool(chapters, chapters.map((c) => c.id), g.PATTERN_ORDER);
  assert.equal(allQs.length, 1884);
  assert.ok(allQs.every((q) => q.difficulty === 1 || q.difficulty === 2 || q.difficulty === 3));

  // レガシー項目・欠損データでも buildQuestion が difficulty: 2 を保証
  const legacyQs = g.buildQuestionPool(
    [{ id: 'u1', code: 'U1', title: 'Legacy', words: [{ id: 'w1', en: 'cat', ja: 'ねこ' }], sentences: [] }],
    ['u1'],
    ['en_to_ja_word']
  );
  assert.equal(legacyQs[0].difficulty, 2);

  // spell_rewrite ペア参照時も入力式問題自身の difficulty を維持（ペア選択式と難易度が異なる実問題で検証）
  const byId = new Map(bundle.questions.map((r) => [r.id, r]));
  const diffPairInput = allQs.find((q) => {
    if (q.lockedInputMode !== 'typing' || !Array.isArray(q.pairChoices)) return false;
    const pairId = bank.getPairChoiceId(q.key);
    const pairRec = byId.get(pairId);
    return pairRec && pairRec.difficulty !== q.difficulty;
  });
  assert.ok(diffPairInput, 'ペア選択式と難易度が異なる入力式問題が存在すること');
  assert.equal(diffPairInput.difficulty, byId.get(diffPairInput.key).difficulty, '入力式問題自身の difficulty を維持');
  assert.equal(diffPairInput.pairChoices.length, 4, 'pairChoices も同時に保持');
});

test('Task #47: EigoStorageSchema / EigoStorage の includedDifficulties 正規化・クラウド同期・リセット保持・危険キー防御', () => {
  const toPlain = (v) => JSON.parse(JSON.stringify(v));
  const sb = createSandbox();
  const st = sb.EigoStorage;
  const schema = sb.EigoStorageSchema;

  assert.deepEqual(Array.from(st.DIFFICULTY_LEVELS), [1, 2, 3]);
  assert.equal(st.DEFAULT_DIFFICULTY, 2);
  assert.equal(st.DIFFICULTY_LABELS[1], '★ かんたん');
  assert.equal(st.DIFFICULTY_LABELS[2], '★★ ふつう');
  assert.equal(st.DIFFICULTY_LABELS[3], '★★★ むずかしい');

  // normalizeDifficulty
  assert.equal(st.normalizeDifficulty(1), 1);
  assert.equal(st.normalizeDifficulty(3), 3);
  assert.equal(st.normalizeDifficulty(0), 2);
  assert.equal(st.normalizeDifficulty(4), 2);
  assert.equal(st.normalizeDifficulty('2'), 2);
  assert.equal(st.normalizeDifficulty(null), 2);

  // normalizeIncludedDifficulties
  assert.deepEqual(toPlain(st.normalizeIncludedDifficulties(null)), [1, 2, 3]);
  assert.deepEqual(toPlain(st.normalizeIncludedDifficulties({})), [1, 2, 3], 'キー未存在は全ON補完');
  assert.deepEqual(toPlain(st.normalizeIncludedDifficulties({ includedDifficulties: [] })), [], '意図的な全OFF [] を保持');
  assert.deepEqual(toPlain(st.normalizeIncludedDifficulties({ includedDifficulties: 'bad' })), [1, 2, 3]);
  assert.deepEqual(toPlain(st.normalizeIncludedDifficulties({ includedDifficulties: [0, 4, '1', null] })), [1, 2, 3]);
  assert.deepEqual(toPlain(st.normalizeIncludedDifficulties({ includedDifficulties: [3, 1, 3, 99, '__proto__'] })), [1, 3]);

  // matchesDifficultyFilter
  assert.equal(st.matchesDifficultyFilter(1, 'all'), true);
  assert.equal(st.matchesDifficultyFilter(1, undefined), true);
  assert.equal(st.matchesDifficultyFilter(1, null), true);
  assert.equal(st.matchesDifficultyFilter(1, '1'), true);
  assert.equal(st.matchesDifficultyFilter(1, '2'), false);
  assert.equal(st.matchesDifficultyFilter(undefined, '2'), true, '欠損は2扱いで2に一致');
  assert.equal(st.matchesDifficultyFilter(3, 'unknown'), true);

  // クラウド同期: includedDifficulties は同期対象（theme / soundEnabled はローカル隔離維持）
  const reasons = [];
  st.onChange((r) => reasons.push(r));
  st.saveSettings({
    includedDifficulties: [1, 3],
    soundEnabled: false,
    theme: 'dark',
  });
  const snap = st.exportCloudSnapshot();
  assert.deepEqual(toPlain(snap.settings.includedDifficulties), [1, 3]);
  assert.equal('soundEnabled' in snap.settings, false);
  assert.equal('theme' in snap.settings, false);

  // テーマのみ変更しても settings onChange は発火しないが includedDifficulties 変更は発火する
  reasons.length = 0;
  st.saveSettings({ includedDifficulties: [1, 3], soundEnabled: true, theme: 'light' });
  assert.equal(reasons.length, 0, 'ローカル専用設定変更のみでは onChange 非発火');
  st.saveSettings({ includedDifficulties: [2], soundEnabled: true, theme: 'light' });
  assert.deepEqual(reasons, ['settings'], 'includedDifficulties 変更でクラウド同期通知が発火');

  // クラウドインポート: [] 保持・逆順/重複正規化・破損フォールバック・旧クラウド互換・危険キー防御
  const sb2 = createSandbox();
  const st2 = sb2.EigoStorage;
  st2.saveSettings({ soundEnabled: false, theme: 'dark' });

  st2.importCloudSnapshot({ settings: { includedDifficulties: [3, 1, 1, 99] } });
  assert.deepEqual(toPlain(st2.loadSettings().includedDifficulties), [1, 3]);
  assert.equal(st2.loadSettings().theme, 'dark', 'ローカル theme 保持');
  assert.equal(st2.loadSettings().soundEnabled, false, 'ローカル soundEnabled 保持');

  st2.importCloudSnapshot({ settings: { includedDifficulties: [] } });
  assert.deepEqual(toPlain(st2.loadSettings().includedDifficulties), [], 'クラウドの [] 全OFF を保持');

  st2.importCloudSnapshot({ settings: { includedDifficulties: 'corrupt' } });
  assert.deepEqual(toPlain(st2.loadSettings().includedDifficulties), [1, 2, 3], '破損クラウド値は [1,2,3] へフォールバック');

  // 旧クラウドスナップショット（includedDifficulties キー未存在）取込時に勝手にキーを足さない
  const mergedLegacy = schema.mergeImportedSettings({ studyMode: 'normal' }, { theme: 'dark' });
  assert.equal(Object.prototype.hasOwnProperty.call(mergedLegacy, 'includedDifficulties'), false);

  // プロトタイプ汚染防御
  const malicious = JSON.parse('{"settings":{"__proto__":{"polluted47":true},"includedDifficulties":[1,"__proto__"]}}');
  st2.importCloudSnapshot(malicious);
  assert.equal(({}).polluted47, undefined, 'プロトタイプ汚染が発生しないこと');
  assert.deepEqual(toPlain(st2.loadSettings().includedDifficulties), [1]);

  // 成績リセット・戦績リセット時に includedDifficulties が保持されること
  st2.saveSettings({ includedDifficulties: [1, 2], soundEnabled: true, theme: 'light' });
  st2.clearAllHistory();
  assert.deepEqual(toPlain(st2.loadSettings().includedDifficulties), [1, 2], '成績リセット後も難易度設定を保持');
  st2.resetBattleRecord();
  assert.deepEqual(toPlain(st2.loadSettings().includedDifficulties), [1, 2], '戦績リセット後も難易度設定を保持');
});

test('Task #47: EigoQuizSession 難易度×フラグ AND 絞り込み・全OFF 0問・ボス追問の空プール安全フォールバック', () => {
  const { sb } = loadAppModulesSandbox(['js/quiz-session.js'], { forbidAllHtml: true });
  const qs = sb.EigoQuizSession;
  const storage = sb.EigoStorage;
  const st = createDefaultAppState(sb);
  qs.init({ getState: () => st });

  assert.equal(qs.getSelectedPool(st).length, 1884);

  // 難易度単体絞り込み
  st.includedDifficulties = new Set([1]);
  const d1Pool = qs.getSelectedPool(st);
  assert.equal(d1Pool.length, 700);
  assert.ok(d1Pool.every((q) => q.difficulty === 1));

  // フラグ × 難易度 AND 絞り込み
  storage.setFlagLevel(d1Pool[0].key, 1);
  st.includedFlagLevels = new Set([1]);
  st.includedDifficulties = new Set([1]);
  const andPool = qs.getSelectedPool(st);
  assert.equal(andPool.length, 1);
  assert.equal(andPool[0].key, d1Pool[0].key);

  // 難易度全 OFF -> 0 問
  st.includedFlagLevels = new Set(storage.FLAG_LEVELS);
  st.includedDifficulties = new Set();
  assert.equal(qs.getSelectedPool(st).length, 0);

  // ボス戦追問のプール空時安全フォールバック:
  // 1) includedDifficulties = [] で getSelectedPool() 空 -> getRawSelectedPool() から安全に追問
  st.includedDifficulties = new Set([1, 2, 3]);
  const created = qs.createSession(null, 'normal');
  assert.ok(created && created.session.questions.length === 10);
  const sess = created.session;
  sess.currentIndex = 9; // 10問目（ボス戦）
  sess.bossHp = 2;

  st.includedDifficulties = new Set();
  assert.equal(qs.getSelectedPool(st).length, 0);
  assert.equal(qs.appendNextBossQuestion(sess), true, '難易度全OFFでプール空でも getRawSelectedPool へフォールバック');
  assert.equal(sess.questions.length, 11);

  // 2) 章も全解除で getRawSelectedPool() すら空 -> sess.questions へフォールバック
  sess.currentIndex = 10;
  st.selectedChapterIds = new Set();
  assert.equal(qs.getRawSelectedPool(st).length, 0);
  assert.equal(qs.appendNextBossQuestion(sess), true, 'rawPool すら空でも sess.questions へフォールバック');
  assert.equal(sess.questions.length, 12);
});

test('Task #47: EigoScreensUI 街画面クロスフィルタ・全OFFガード・ヒント同期・結果/タブ④バッジ＆50件リセット', () => {
  const env = loadAppModulesSandbox(['js/quiz-session.js', 'js/effects-ui.js', 'js/screens-ui.js'], {
    elementIds: [
      'mode-normal-btn',
      'mode-weak-btn',
      'setup-weak-count',
      'input-choice-btn',
      'input-typing-btn',
      'chapter-list',
      'pattern-list',
      'flag-filter-list',
      'flag-filter-select-all',
      'setup-flag-level-0-btn',
      'setup-flag-level-1-btn',
      'setup-flag-level-2-btn',
      'setup-flag-level-3-btn',
      'setup-flag-level-0-count',
      'setup-flag-level-1-count',
      'setup-flag-level-2-count',
      'setup-flag-level-3-count',
      'difficulty-filter-list',
      'difficulty-filter-select-all',
      'setup-difficulty-1-btn',
      'setup-difficulty-2-btn',
      'setup-difficulty-3-btn',
      'setup-difficulty-1-count',
      'setup-difficulty-2-count',
      'setup-difficulty-3-count',
      'setup-match-summary',
      'setup-match-hint',
      'start-quiz-btn',
      'result-ring',
      'result-percent',
      'result-heading',
      'result-subtitle',
      'result-exp-summary',
      'result-streak-preview',
      'result-retry-wrong-btn',
      'result-item-list',
      'stat-attempted',
      'stat-accuracy',
      'stat-weak',
      'stat-mastered',
      'filter-chapter',
      'filter-pattern',
      'filter-flag',
      'filter-difficulty',
      'filter-status-group',
      'records-practice-weak-btn',
      'records-list',
    ],
  });
  const { sb, el } = env;
  const st = createDefaultAppState(sb);
  const storage = sb.EigoStorage;
  let persistedCount = 0;
  sb.EigoQuizSession.init({ getState: () => st });
  sb.EigoScreensUI.init({
    getState: () => st,
    onPersistSettings: () => {
      persistedCount += 1;
    },
    onSwitchView: () => {},
  });

  // 初期状態: 700 / 724 / 460 & ヒントに「難易度すべて」
  sb.EigoScreensUI.renderSetupView();
  assert.equal(el('setup-difficulty-1-count').textContent, '該当：700問');
  assert.equal(el('setup-difficulty-2-count').textContent, '該当：724問');
  assert.equal(el('setup-difficulty-3-count').textContent, '該当：460問');
  assert.equal(el('setup-flag-level-3-count').textContent, '該当：1884問');
  assert.equal(el('start-quiz-btn').disabled, false);
  assert.ok(el('setup-match-hint').textContent.includes('難易度すべて'));

  // 部分ON（★1・★★★3 のみ）: クロスフィルタによりフラグ3件数は 700+460=1160問、非選択の★★2カード件数は 724問を維持
  el('difficulty-filter-list').dispatchEvent({
    type: 'click',
    target: createRichMockElement('d2', { dataset: { difficulty: '2' } }),
  });
  assert.equal(persistedCount, 1);
  assert.equal(el('setup-difficulty-2-btn').getAttribute('aria-pressed'), 'false');
  assert.equal(el('setup-difficulty-2-count').textContent, '該当：724問', '非選択カードもONにしたら増える件数を維持');
  assert.equal(el('setup-flag-level-3-count').textContent, '該当：1160問', 'フラグ件数が選択中難易度に連動');
  assert.ok(el('setup-match-hint').textContent.includes('★ かんたん・★★★ むずかしいのみ'));

  // 難易度全OFF: 出発無効・専用案内文・フラグ件数 0問
  st.includedDifficulties.clear();
  sb.EigoScreensUI.renderSetupView();
  assert.equal(el('start-quiz-btn').disabled, true);
  assert.equal(
    el('setup-match-hint').textContent,
    '「★ かんたん」「★★ ふつう」「★★★ むずかしい」から1つ以上選択してください'
  );
  assert.equal(el('setup-flag-level-3-count').textContent, '該当：0問', '難易度全OFF時はフラグ件数も0問');

  // すべてON ボタンで全復帰
  el('difficulty-filter-select-all').dispatchEvent({ type: 'click' });
  assert.deepEqual(Array.from(st.includedDifficulties).sort(), [1, 2, 3]);
  assert.equal(el('start-quiz-btn').disabled, false);

  // 組み合わせ0問ガード（文字入力式のみ＋英文英訳のみ＋★かんたんのみ）
  st.selectedInputModes = new Set(['typing']);
  st.selectedPatternIds = new Set(['ja_to_en_sentence']);
  st.includedDifficulties = new Set([1]);
  sb.EigoScreensUI.renderSetupView();
  assert.equal(el('start-quiz-btn').disabled, true);
  assert.equal(el('setup-match-summary').textContent, '出題候補：0問');
  assert.ok(el('setup-match-hint').textContent.includes('フラグや難易度の条件を確認してください'));

  // 結果画面の難易度バッジ描画
  const allQs = sb.EigoQuizSession.getAllQuestions();
  const sampleD1 = allQs.find((q) => q.difficulty === 1);
  const sampleD3 = allQs.find((q) => q.difficulty === 3);
  st.session = {
    results: [
      { question: sampleD1, isCorrect: true, userAnswer: sampleD1.answer, gainedExp: 2, damageTaken: 0 },
      { question: sampleD3, isCorrect: false, userAnswer: 'wrong', gainedExp: 0, damageTaken: 1 },
    ],
    recordHistory: true,
    totalGainedExp: 2,
    dungeonStreak: 1,
  };
  sb.EigoScreensUI.renderResultView();
  const resultHtml = el('result-item-list').innerHTML;
  assert.ok(resultHtml.includes('tag-difficulty is-difficulty-1'), '結果画面に難易度1バッジが描画されること');
  assert.ok(resultHtml.includes('★ かんたん'));
  assert.ok(resultHtml.includes('tag-difficulty is-difficulty-3'), '結果画面に難易度3バッジが描画されること');
  assert.ok(resultHtml.includes('★★★ むずかしい'));

  // 戦績タブ④: #filter-difficulty と matchesRecordsFilter 統一・50件リセット
  storage.recordResult(sampleD1.key, false);
  storage.recordResult(sampleD3.key, false);
  st.recordsFilter.difficulty = 'all';
  sb.EigoScreensUI.renderRecordsView();
  assert.equal(el('records-practice-weak-btn').dataset.weakCount, '2');

  el('filter-difficulty').value = '1';
  el('filter-difficulty').dispatchEvent({ type: 'change' });
  assert.equal(st.recordsFilter.difficulty, '1');
  assert.equal(el('records-practice-weak-btn').dataset.weakCount, '1', '苦手復習件数が難易度1に一致');
  const d1RecordsHtml = el('records-list').innerHTML;
  assert.ok(d1RecordsHtml.includes('表示中：50 / 700問（全1884問中）'), '難易度1絞り込み件数が700問であること');
  assert.ok(d1RecordsHtml.includes('tag-difficulty is-difficulty-1'));
  assert.equal(d1RecordsHtml.includes('tag-difficulty is-difficulty-3'), false, '難易度3が混入しないこと');
});

// ---------------------------------------------------------------------------
// Task #50: 3段階フラグの累積型ハイライト表示 回帰テスト
// ---------------------------------------------------------------------------
console.log('\n[Task #50] 3段階フラグ累積型ハイライト（renderFlagGroupHtml / updateQuizFlagButtons）');

test('Task #50: renderFlagGroupHtml / updateQuizFlagButtons の 0/1/2/3・3→2→1→0遷移・異常値フォールバック', () => {
  const { sb, el, qui, fx } = createQuizUiSandbox();
  const storage = sb.EigoStorage;
  const origGetFlagLevel = storage.getFlagLevel;

  function parseButtons(html) {
    const matches = [...html.matchAll(/<button[\s\S]*?<\/button>/g)].map((m) => m[0]);
    assert.equal(matches.length, 3, 'フラグボタンは3個');
    return matches.map((tag, idx) => {
      const classMatch = tag.match(/class="([^"]+)"/);
      const classes = classMatch ? classMatch[1].split(/\s+/) : [];
      const litMatch = tag.match(/data-lit-level="([^"]+)"/);
      const pressedMatch = tag.match(/aria-pressed="([^"]+)"/);
      return {
        lv: idx + 1,
        isLit: classes.includes('is-lit'),
        isActive: classes.includes('is-active'),
        litLevel: litMatch ? litMatch[1] : null,
        ariaPressed: pressedMatch ? pressedMatch[1] : null,
      };
    });
  }

  function assertState(actual, expectedLevel, label) {
    for (const lv of [1, 2, 3]) {
      const btn = actual[lv - 1];
      const expLit = expectedLevel > 0 && lv <= expectedLevel;
      const expActive = expectedLevel === lv;
      assert.equal(btn.isLit, expLit, `${label} lv=${lv} is-lit`);
      assert.equal(btn.isActive, expActive, `${label} lv=${lv} is-active`);
      assert.equal(btn.litLevel, expLit ? String(expectedLevel) : null, `${label} lv=${lv} data-lit-level`);
      assert.equal(btn.ariaPressed, String(expActive), `${label} lv=${lv} aria-pressed`);
    }
  }

  function readQuizButtons() {
    return [1, 2, 3].map((lv) => {
      const btn = el(`quiz-flag-btn-${lv}`);
      return {
        lv,
        isLit: btn.classList.contains('is-lit'),
        isActive: btn.classList.contains('is-active'),
        litLevel: btn.getAttribute('data-lit-level'),
        ariaPressed: btn.getAttribute('aria-pressed'),
      };
    });
  }

  try {
    // 0 / 1 / 2 / 3 および 3 -> 2 -> 1 -> 0 遷移
    const key = 'task50-test-key';
    for (const lv of [0, 1, 2, 3, 2, 1, 0]) {
      storage.setFlagLevel(key, lv);
      assertState(parseButtons(fx.renderFlagGroupHtml(key)), lv, `renderFlagGroupHtml(${lv})`);
      qui.updateQuizFlagButtons(key);
      assertState(readQuizButtons(), lv, `updateQuizFlagButtons(${lv})`);
    }

    // 3 -> 1 直接降格時の残像ゼロ確認
    storage.setFlagLevel(key, 3);
    qui.updateQuizFlagButtons(key);
    assertState(readQuizButtons(), 3, 'pre-downgrade 3');
    storage.setFlagLevel(key, 1);
    qui.updateQuizFlagButtons(key);
    assertState(readQuizButtons(), 1, 'direct downgrade 3->1');

    // 異常値フォールバック（0 扱い・全消灯）
    for (const invalidVal of [99, -1, 4, NaN, null, undefined, '2']) {
      storage.getFlagLevel = () => invalidVal;
      const html = fx.renderFlagGroupHtml(key);
      assertState(parseButtons(html), 0, `renderFlagGroupHtml invalid(${String(invalidVal)})`);
      qui.updateQuizFlagButtons(key);
      assertState(readQuizButtons(), 0, `updateQuizFlagButtons invalid(${String(invalidVal)})`);
    }

    // XSS エスケープ維持
    storage.getFlagLevel = () => 2;
    const xssHtml = fx.renderFlagGroupHtml('k" onclick="alert(1)');
    assert.ok(!xssHtml.includes('onclick="alert(1)"'));
    assert.ok(xssHtml.includes('&quot;'));
    assertState(parseButtons(xssHtml), 2, 'xss key level 2');
  } finally {
    storage.getFlagLevel = origGetFlagLevel;
  }
});

test('Task #51: EigoBattleRecordUI デフォルトタブ「学習記録」・攻略中ロック維持・不正値フォールバック・解除後復帰', () => {
  function makeClassList() {
    const set = new Set();
    return {
      add: (c) => set.add(c),
      remove: (c) => set.delete(c),
      toggle: (c, force) => {
        if (force === undefined) {
          if (set.has(c)) {
            set.delete(c);
            return false;
          }
          set.add(c);
          return true;
        }
        if (force) set.add(c);
        else set.delete(c);
        return Boolean(force);
      },
      contains: (c) => set.has(c),
    };
  }

  function makeEl(id, extra = {}) {
    const attrs = new Map();
    const listeners = new Map();
    return {
      id,
      hidden: false,
      disabled: false,
      textContent: '',
      title: '',
      innerHTML: '',
      style: {},
      dataset: extra.dataset || {},
      classList: makeClassList(),
      children: extra.children || [],
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      addEventListener: (ev, fn) => listeners.set(ev, fn),
      querySelectorAll: (sel) => {
        if (sel === '[data-br-tab]') return extra.tabButtons || [];
        return [];
      },
      closest: () => null,
    };
  }

  const tabQuestions = makeEl('br-tab-questions', { dataset: { brTab: 'questions' } });
  const tabStatus = makeEl('br-tab-status', { dataset: { brTab: 'status' } });
  const tabDaily = makeEl('br-tab-daily', { dataset: { brTab: 'daily' } });
  const tabDex = makeEl('br-tab-dex', { dataset: { brTab: 'dex' } });
  const tabsEl = makeEl('br-tabs', { tabButtons: [tabQuestions, tabStatus, tabDaily, tabDex] });

  const elMap = new Map([
    ['br-tabs', tabsEl],
    ['br-tab-questions', tabQuestions],
    ['br-tab-status', tabStatus],
    ['br-tab-daily', tabDaily],
    ['br-tab-dex', tabDex],
    ['br-dungeon-lock-banner', makeEl('br-dungeon-lock-banner')],
    ['br-questions-locked-notice', makeEl('br-questions-locked-notice')],
    ['br-questions-content', makeEl('br-questions-content')],
    ['records-reset-level-btn', makeEl('records-reset-level-btn')],
    ['records-reset-btn', makeEl('records-reset-btn')],
    ['records-practice-weak-btn', makeEl('records-practice-weak-btn')],
    ['br-panel-status', makeEl('br-panel-status')],
    ['br-panel-daily', makeEl('br-panel-daily')],
    ['br-panel-dex', makeEl('br-panel-dex')],
    ['br-panel-questions', makeEl('br-panel-questions')],
  ]);

  const sandbox = {
    document: {
      getElementById: (id) => elMap.get(id) || null,
    },
    Date,
    Math,
    Object,
    Array,
    Boolean,
    String,
    Number,
    console,
    EigoStorage: {
      getLevelInfo: () => ({ level: 1, title: '見習い', totalExp: 0, nextExp: 35, pct: 0 }),
      getPlayerName: () => 'テスト',
      getHp: () => 10,
      getMaxHp: () => 10,
      getItemCount: () => 0,
      getHistory: () => ({}),
    },
    EigoBattleStats: {
      getState: () => ({
        totals: {},
        daily: {},
        ranking: [],
        clearedDungeons: {},
        defeatedBosses: {},
      }),
      getTotals: () => ({}),
      getDailyRecord: () => null,
      getClearedDungeons: () => ({}),
      getDefeatedBosses: () => ({}),
      getStreakRanking: () => [],
    },
    EigoGrading: {
      getTodayJstKey: () => '2026-12-30',
      escapeHtml: (s) => String(s),
    },
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  const code = fs.readFileSync(path.join(ROOT, 'js/battle-record-ui.js'), 'utf8');
  vm.runInContext(code, sandbox, { filename: 'js/battle-record-ui.js' });

  const br = sandbox.EigoBattleRecordUI;
  let renderQuestionsCalls = 0;
  br.init({
    onRenderQuestionsTab: () => {
      renderQuestionsCalls += 1;
    },
  });

  // 1. 初期状態デフォルトタブは 'questions'
  assert.strictEqual(br.getActiveTab(), 'questions');

  // 2. 街画面から開く（dungeonLocked: false）
  br.openDefaultTab({ dungeonLocked: false });
  assert.strictEqual(br.getActiveTab(), 'questions');
  assert.strictEqual(renderQuestionsCalls, 1);
  assert.strictEqual(tabQuestions.textContent, '学習記録');
  assert.strictEqual(tabQuestions.disabled, false);
  assert.strictEqual(tabQuestions.getAttribute('aria-disabled'), 'false');
  assert.strictEqual(tabQuestions.classList.contains('is-locked'), false);
  assert.strictEqual(tabQuestions.classList.contains('is-active'), true);
  assert.strictEqual(tabQuestions.getAttribute('aria-selected'), 'true');
  assert.strictEqual(tabStatus.classList.contains('is-active'), false);
  assert.strictEqual(tabStatus.getAttribute('aria-selected'), 'false');
  assert.strictEqual(elMap.get('br-panel-questions').hidden, false);
  assert.strictEqual(elMap.get('br-panel-status').hidden, true);
  assert.strictEqual(elMap.get('br-questions-content').hidden, false);
  assert.strictEqual(elMap.get('br-questions-locked-notice').hidden, true);
  assert.strictEqual(elMap.get('br-dungeon-lock-banner').hidden, true);

  // 3. 攻略中に開く（dungeonLocked: true）→ ロック案内付きで 'questions' を維持し、フックは呼ばない
  renderQuestionsCalls = 0;
  br.openDefaultTab({ dungeonLocked: true });
  assert.strictEqual(br.getActiveTab(), 'questions');
  assert.strictEqual(renderQuestionsCalls, 0);
  assert.strictEqual(tabQuestions.textContent, '🔒 学習記録');
  assert.strictEqual(tabQuestions.disabled, true);
  assert.strictEqual(tabQuestions.getAttribute('aria-disabled'), 'true');
  assert.strictEqual(tabQuestions.classList.contains('is-locked'), true);
  assert.strictEqual(tabQuestions.classList.contains('is-active'), true);
  assert.strictEqual(elMap.get('br-panel-questions').hidden, false);
  assert.strictEqual(elMap.get('br-panel-status').hidden, true);
  assert.strictEqual(elMap.get('br-dungeon-lock-banner').hidden, false);
  assert.strictEqual(elMap.get('br-questions-locked-notice').hidden, false);
  assert.strictEqual(elMap.get('br-questions-content').hidden, true);
  assert.strictEqual(elMap.get('records-reset-level-btn').hidden, true);
  assert.strictEqual(elMap.get('records-reset-level-btn').disabled, true);
  assert.strictEqual(elMap.get('records-reset-btn').hidden, true);
  assert.strictEqual(elMap.get('records-reset-btn').disabled, true);
  assert.strictEqual(elMap.get('records-practice-weak-btn').hidden, true);
  assert.strictEqual(elMap.get('records-practice-weak-btn').disabled, true);

  // 4. 攻略中の setActiveTab('questions') 迂回時もロック案内維持・フック非呼び出し
  br.setActiveTab('status');
  assert.strictEqual(br.getActiveTab(), 'status');
  br.setActiveTab('questions');
  assert.strictEqual(br.getActiveTab(), 'questions');
  assert.strictEqual(renderQuestionsCalls, 0);
  assert.strictEqual(elMap.get('br-questions-content').hidden, true);
  assert.strictEqual(elMap.get('br-questions-locked-notice').hidden, false);

  // 5. 不正値フォールバック（攻略中も安全に 'questions' ロック案内へフォールバック）
  for (const invalid of ['invalid', '', null, undefined, 123]) {
    br.setActiveTab(invalid);
    assert.strictEqual(br.getActiveTab(), 'questions');
    assert.strictEqual(renderQuestionsCalls, 0);
    assert.strictEqual(elMap.get('br-questions-content').hidden, true);
    assert.strictEqual(elMap.get('br-questions-locked-notice').hidden, false);
  }

  // 6. ロック解除後は通常表示へ復帰しフックが呼ばれる
  br.setDungeonLock(false);
  br.renderActiveTab();
  assert.strictEqual(br.getActiveTab(), 'questions');
  assert.strictEqual(renderQuestionsCalls, 1);
  assert.strictEqual(tabQuestions.textContent, '学習記録');
  assert.strictEqual(tabQuestions.disabled, false);
  assert.strictEqual(elMap.get('br-questions-content').hidden, false);
  assert.strictEqual(elMap.get('br-questions-locked-notice').hidden, true);
  assert.strictEqual(elMap.get('br-dungeon-lock-banner').hidden, true);
});

// ---------------------------------------------------------------------------
// サマリー
// ---------------------------------------------------------------------------
console.log(`\n結果: ${passCount} PASS / ${failCount} FAIL`);
if (failCount > 0) {
  process.exit(1);
}
