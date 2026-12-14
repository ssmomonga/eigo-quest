#!/usr/bin/env node
/**
 * Eigo Quest — コアロジック・データ整合性・異常データ耐性 単体テスト
 * （ゼロ依存 / Node.js 標準ライブラリ assert / vm / fs / path のみ）
 *
 * 実行方法: node test/test-unit.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const DATA_AND_CORE_FILES = [
  'data/chapters.js',
  'data/dungeons.js',
  'data/monsters.js',
  'js/storage.js',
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
console.log('\n[1] データ整合性（chapters / dungeons / monsters）');

test('chapters.js: 章構造・全問題 ID 一意性・必須項目', () => {
  const { EIGO_QUEST_CHAPTERS: chapters } = createSandbox();
  assert.ok(Array.isArray(chapters) && chapters.length >= 1, '章データが空です');

  const chapterIds = new Set();
  const itemIds = new Set();
  let sentenceCount = 0;
  let wordCount = 0;

  for (const ch of chapters) {
    assert.ok(typeof ch.id === 'string' && ch.id.trim().length > 0, '章 ID が不正');
    assert.ok(!chapterIds.has(ch.id), `章 ID が重複: ${ch.id}`);
    chapterIds.add(ch.id);

    assert.ok(typeof ch.code === 'string' && ch.code.length > 0, `章 code が空: ${ch.id}`);
    assert.ok(typeof ch.title === 'string' && ch.title.length > 0, `章 title が空: ${ch.id}`);
    assert.ok(Array.isArray(ch.sentences) && ch.sentences.length > 0, `sentences が空: ${ch.id}`);
    assert.ok(Array.isArray(ch.words) && ch.words.length > 0, `words が空: ${ch.id}`);

    for (const s of ch.sentences) {
      assert.ok(typeof s.id === 'string' && s.id.length > 0, 'sentence id が空');
      assert.ok(!itemIds.has(s.id), `問題 ID 重複: ${s.id}`);
      itemIds.add(s.id);
      assert.ok(typeof s.en === 'string' && s.en.trim().length > 0, `en が空: ${s.id}`);
      assert.ok(typeof s.ja === 'string' && s.ja.trim().length > 0, `ja が空: ${s.id}`);
      sentenceCount += 1;
    }

    for (const w of ch.words) {
      assert.ok(typeof w.id === 'string' && w.id.length > 0, 'word id が空');
      assert.ok(!itemIds.has(w.id), `問題 ID 重複: ${w.id}`);
      itemIds.add(w.id);
      assert.ok(typeof w.en === 'string' && w.en.trim().length > 0, `en が空: ${w.id}`);
      assert.ok(typeof w.ja === 'string' && w.ja.trim().length > 0, `ja が空: ${w.id}`);
      assert.ok(typeof w.pos === 'string' && w.pos.trim().length > 0, `pos が空: ${w.id}`);
      wordCount += 1;
    }
  }

  assert.ok(sentenceCount >= 10, '文章問題が少なすぎます');
  assert.ok(wordCount >= 10, '単語問題が少なすぎます');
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
  const { EIGO_QUEST_CHAPTERS: chapters, EigoGrading: g } = createSandbox();
  const unit1 = chapters[0];
  const s1 = unit1.sentences[0]; // I am Ken.
  const qEn = g.buildQuestion(unit1, s1, 'ja_to_en_sentence');

  assert.equal(g.checkTypedAnswer(qEn, 'I am Ken.'), true);
  assert.equal(g.checkTypedAnswer(qEn, 'i am ken'), true);
  assert.equal(g.checkTypedAnswer(qEn, '  I   am   Ken!  '), true);
  assert.equal(g.checkTypedAnswer(qEn, "I'm Ken."), true);
  assert.equal(g.checkTypedAnswer(qEn, "i’m ken"), true);
  assert.equal(g.checkTypedAnswer(qEn, 'You are Ken.'), false);
  assert.equal(g.checkTypedAnswer(qEn, ''), false);
  assert.equal(g.checkTypedAnswer(qEn, '   '), false);

  // 否定文の短縮形表記ゆれ（She is not from Canada.）
  const s6 = unit1.sentences.find((s) => s.id === 'u1_s6');
  const qNeg = g.buildQuestion(unit1, s6, 'ja_to_en_sentence');
  assert.equal(g.checkTypedAnswer(qNeg, "She isn't from Canada."), true);
  assert.equal(g.checkTypedAnswer(qNeg, "She's not from Canada"), true);
  assert.equal(g.checkTypedAnswer(qNeg, 'She is from Canada.'), false);
});

test('EigoGrading: 日本語採点（表記ゆれ・句読点・誤答判定）', () => {
  const { EIGO_QUEST_CHAPTERS: chapters, EigoGrading: g } = createSandbox();
  const unit1 = chapters[0];
  const s1 = unit1.sentences[0]; // 私はケンです。
  const qJa = g.buildQuestion(unit1, s1, 'en_to_ja_sentence');

  assert.equal(g.checkTypedAnswer(qJa, '私はケンです。'), true);
  assert.equal(g.checkTypedAnswer(qJa, 'わたしはケンです'), true);
  assert.equal(g.checkTypedAnswer(qJa, '僕はケンです'), true);
  assert.equal(g.checkTypedAnswer(qJa, '彼はケンです。'), false);
  assert.equal(g.checkTypedAnswer(qJa, '私はケンではありません。'), false);
  assert.equal(g.checkTypedAnswer(qJa, ''), false);

  const w1 = unit1.words[0]; // friend -> 友達
  const qWordJa = g.buildQuestion(unit1, w1, 'en_to_ja_word');
  assert.equal(g.checkTypedAnswer(qWordJa, '友達'), true);
  assert.equal(g.checkTypedAnswer(qWordJa, 'ともだち'), true);
  assert.equal(g.checkTypedAnswer(qWordJa, '先生'), false);
});

test('EigoGrading: 4択生成と EXP 計算（苦手ボーナス含む）', () => {
  const { EIGO_QUEST_CHAPTERS: chapters, EigoGrading: g } = createSandbox();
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
// サマリー
// ---------------------------------------------------------------------------
console.log(`\n結果: ${passCount} PASS / ${failCount} FAIL`);
if (failCount > 0) {
  process.exit(1);
}
