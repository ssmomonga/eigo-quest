/**
 * Eigo Quest — ダンジョンデータ（100パターン・5系統）
 *
 * どの問題がランダム出題されても自然に馴染む汎用RPGダンジョン＆学校・エイゴ魔法ネタ。
 */
(function (global) {
  'use strict';

  const FLOOR_SEQUENCES = {
    cave: ['地下1階', '地下2階', '地下3階'],
    tower: ['1階', '2階', '最上階'],
    field: ['入口', '奥地', '最奥'],
    castle: ['城門', '大回廊', '玉座の間'],
    school: ['1階・昇降口', '2階・教室棟', '屋上・封印の間'],
  };

  const DUNGEONS = [
    // 1. 洞窟・地下迷宮系（1〜20）
    { id: 'd001', name: '冒険の洞窟', type: 'cave' },
    { id: 'd002', name: 'はじまりの風穴', type: 'cave' },
    { id: 'd003', name: '魔物の巣窟', type: 'cave' },
    { id: 'd004', name: 'コウモリ響く暗黒洞', type: 'cave' },
    { id: 'd005', name: '忘れられた地下水道', type: 'cave' },
    { id: 'd006', name: '光るキノコの地下道', type: 'cave' },
    { id: 'd007', name: '青き水晶の洞窟', type: 'cave' },
    { id: 'd008', name: '眠れる巨人の大空洞', type: 'cave' },
    { id: 'd009', name: '迷子のスライム坑道', type: 'cave' },
    { id: 'd010', name: 'とどろく地底湖', type: 'cave' },
    { id: 'd011', name: '古代文字の鍾乳洞', type: 'cave' },
    { id: 'd012', name: 'ささやきの岩窟', type: 'cave' },
    { id: 'd013', name: '落盤注意のボロ坑道', type: 'cave' },
    { id: 'd014', name: '闇に沈む秘宝の穴', type: 'cave' },
    { id: 'd015', name: '氷結の地下回廊', type: 'cave' },
    { id: 'd016', name: '灼熱のマグマ洞', type: 'cave' },
    { id: 'd017', name: '謎解き石碑の地下室', type: 'cave' },
    { id: 'd018', name: '封印されし大地の裂け目', type: 'cave' },
    { id: 'd019', name: '奈落へと続く縦穴', type: 'cave' },
    { id: 'd020', name: '地球の裏側への抜け穴', type: 'cave' },

    // 2. 塔・遺跡・神殿系（21〜40）
    { id: 'd021', name: '試練の古塔', type: 'tower' },
    { id: 'd022', name: '雲を貫く白亜の塔', type: 'tower' },
    { id: 'd023', name: '傾いた時計塔', type: 'tower' },
    { id: 'd024', name: '星詠みの天文台', type: 'tower' },
    { id: 'd025', name: '崩れかけた石の遺跡', type: 'tower' },
    { id: 'd026', name: '砂に埋もれた神殿', type: 'tower' },
    { id: 'd027', name: '黄金のピラミッド', type: 'tower' },
    { id: 'd028', name: '封印のオベリスク', type: 'tower' },
    { id: 'd029', name: '雷鳴の避雷針タワー', type: 'tower' },
    { id: 'd030', name: '風見鶏の尖塔', type: 'tower' },
    { id: 'd031', name: '無限階段の螺旋塔', type: 'tower' },
    { id: 'd032', name: '月光が差す廃聖堂', type: 'tower' },
    { id: 'd033', name: '古代王の空中庭園', type: 'tower' },
    { id: 'd034', name: '忘れられた図書館跡', type: 'tower' },
    { id: 'd035', name: '鏡の間の幻影塔', type: 'tower' },
    { id: 'd036', name: '時の止まった大時計台', type: 'tower' },
    { id: 'd037', name: '蒼穹の監視塔', type: 'tower' },
    { id: 'd038', name: '勇者の石像が並ぶ神域', type: 'tower' },
    { id: 'd039', name: '天界へ届くバベルの塔', type: 'tower' },
    { id: 'd040', name: '終末を告げる鐘楼', type: 'tower' },

    // 3. 森・自然・異界エリア系（41〜60）
    { id: 'd041', name: '迷いの大森林', type: 'field' },
    { id: 'd042', name: '霧に包まれた湿原', type: 'field' },
    { id: 'd043', name: 'しゃべる木々の森', type: 'field' },
    { id: 'd044', name: '妖精のいたずら林', type: 'field' },
    { id: 'd045', name: '毒沼のほとり', type: 'field' },
    { id: 'd046', name: '永遠の夕暮れ渓谷', type: 'field' },
    { id: 'd047', name: '流星の落ちたクレーター', type: 'field' },
    { id: 'd048', name: '幻のオアシス跡', type: 'field' },
    { id: 'd049', name: '吹雪舞う銀世界', type: 'field' },
    { id: 'd050', name: '雷雲うずまく荒野', type: 'field' },
    { id: 'd051', name: '巨大サボテンの砂漠', type: 'field' },
    { id: 'd052', name: '虹のかかる秘密の滝', type: 'field' },
    { id: 'd053', name: '海賊が隠した入り江', type: 'field' },
    { id: 'd054', name: '幽霊船の眠る港', type: 'field' },
    { id: 'd055', name: '深海のサンゴ迷宮', type: 'field' },
    { id: 'd056', name: '浮遊島のつり橋', type: 'field' },
    { id: 'd057', name: '星空を映す塩の湖', type: 'field' },
    { id: 'd058', name: '夢と現実の狭間', type: 'field' },
    { id: 'd059', name: '次元のほころび', type: 'field' },
    { id: 'd060', name: '異世界への片道切符', type: 'field' },

    // 4. 敵のアジト・城塞系（61〜80）
    { id: 'd061', name: 'ゴブリンの秘密基地', type: 'castle' },
    { id: 'd062', name: '怪盗団の隠しアジト', type: 'castle' },
    { id: 'd063', name: '闇商人の地下倉庫', type: 'castle' },
    { id: 'd064', name: 'スライム養殖工場', type: 'castle' },
    { id: 'd065', name: '魔物たちの夜食食堂', type: 'castle' },
    { id: 'd066', name: '見張り番が居眠りする砦', type: 'castle' },
    { id: 'd067', name: '鉄格子の大牢獄', type: 'castle' },
    { id: 'd068', name: '落とし穴だらけのからくり屋敷', type: 'castle' },
    { id: 'd069', name: '呪われた古い洋館', type: 'castle' },
    { id: 'd070', name: '漆黒の城門', type: 'castle' },
    { id: 'd071', name: '鎧が歩き出す大回廊', type: 'castle' },
    { id: 'd072', name: '魔法陣の実験室', type: 'castle' },
    { id: 'd073', name: '禁書保管庫', type: 'castle' },
    { id: 'd074', name: '魔導兵器の整備ドック', type: 'castle' },
    { id: 'd075', name: '魔王軍の前線基地', type: 'castle' },
    { id: 'd076', name: '紅蓮の近衛兵舎', type: 'castle' },
    { id: 'd077', name: '黄金の宝物庫', type: 'castle' },
    { id: 'd078', name: '決戦の闘技場', type: 'castle' },
    { id: 'd079', name: '玉座へと続く赤絨毯', type: 'castle' },
    { id: 'd080', name: '魔王の玉座の間', type: 'castle' },

    // 5. 学校・エイゴ魔法ネタ系（81〜100）
    { id: 'd081', name: 'テスト前夜の魔境', type: 'school' },
    { id: 'd082', name: '赤点回避の最終防衛ライン', type: 'school' },
    { id: 'd083', name: '居残り補習の閉鎖空間', type: 'school' },
    { id: 'd084', name: 'チョークが飛び交う魔界教室', type: 'school' },
    { id: 'd085', name: '忘れ物だらけのロッカー迷宮', type: 'school' },
    { id: 'd086', name: '呪われた単語帳の深淵', type: 'school' },
    { id: 'd087', name: '辞書が宙を舞う書庫', type: 'school' },
    { id: 'd088', name: '暗記パンが消えた購買部', type: 'school' },
    { id: 'd089', name: '赤ペンの嵐が吹く職員室', type: 'school' },
    { id: 'd090', name: '居眠り厳禁の自習室', type: 'school' },
    { id: 'd091', name: '深夜の旧校舎', type: 'school' },
    { id: 'd092', name: '放課後の迷宮体育館', type: 'school' },
    { id: 'd093', name: '異世界につながる渡り廊下', type: 'school' },
    { id: 'd094', name: '魔導黒板の封印領域', type: 'school' },
    { id: 'd095', name: 'カタカナ詠唱の封印領域', type: 'school' },
    { id: 'd096', name: '異界語「エイゴ」の聖域', type: 'school' },
    { id: 'd097', name: '黒歴史ノートが眠る金庫', type: 'school' },
    { id: 'd098', name: '右腕がうずく魔導学院', type: 'school' },
    { id: 'd099', name: '禁呪スペルの大聖堂', type: 'school' },
    { id: 'd100', name: '創造神の最終試験場', type: 'school' },
  ];

  // 各ダンジョンへ固有の固定ボスID（b_d001〜b_d100）を紐づけ（Task #26）
  DUNGEONS.forEach((d) => {
    d.bossId = 'b_' + d.id;
  });

  function getFloorLabel(dungeon, floorIndex) {
    const seq = FLOOR_SEQUENCES[dungeon.type] || FLOOR_SEQUENCES.cave;
    const idx = Math.max(0, Math.min(seq.length - 1, floorIndex || 0));
    return seq[idx];
  }

  function pickNextDungeonState(current) {
    if (current && current.dungeon) {
      const seq = FLOOR_SEQUENCES[current.dungeon.type] || FLOOR_SEQUENCES.cave;
      const nextFloor = (current.floorIndex || 0) + 1;
      if (nextFloor < seq.length) {
        return {
          dungeon: current.dungeon,
          floorIndex: nextFloor,
          floorLabel: seq[nextFloor],
        };
      }
    }
    const candidates = current && current.dungeon && DUNGEONS.length > 1
      ? DUNGEONS.filter((d) => d.id !== current.dungeon.id)
      : DUNGEONS;
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    return {
      dungeon: picked,
      floorIndex: 0,
      floorLabel: getFloorLabel(picked, 0),
    };
  }

  global.EIGO_QUEST_DUNGEONS = {
    FLOOR_SEQUENCES,
    DUNGEONS,
    getFloorLabel,
    pickNextDungeonState,
  };
})(window);
