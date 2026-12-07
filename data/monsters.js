/**
 * Eigo Quest — 敵モンスター定義・SVG生成・連戦重み付け抽選モジュール
 *
 * - ゼロビルド構成（IIFE + window.EIGO_QUEST_MONSTERS）
 * - 統一属性: { id, name, category, isBoss, level (1..10) }
 * - 7系統: slime / beast / mage / teacher / golem / nature / doll
 * - 雑魚（isBoss: false）: 2〜2.5頭身SDデフォルメ全身SVG ＋ 5色パレット
 * - ボス（isBoss: true）: SDデフォルメ全身 WebP 生成画像（Phase 3で全20体へ拡張予定）
 */
(function (global) {
  'use strict';

  const CATEGORIES = {
    slime: 'スライム・不定形系',
    beast: '魔獣・ドラゴン系',
    mage: '闇の魔導士系',
    teacher: '悪魔の英語教師系',
    golem: '古代ゴーレム・兵器系',
    nature: '異界の動植物系',
    doll: '呪いの人形・マリオネット系',
  };

  const PALETTES = [
    { id: 'azure', name: '蒼', main: '#38bdf8', dark: '#0369a1', accent: '#f43f5e', eye: '#fef08a', gold: '#facc15' },
    { id: 'crimson', name: '紅', main: '#f43f5e', dark: '#9f1239', accent: '#fb923c', eye: '#fef08a', gold: '#fde047' },
    { id: 'emerald', name: '翠', main: '#34d399', dark: '#065f46', accent: '#c084fc', eye: '#fef08a', gold: '#fbbf24' },
    { id: 'abyss', name: '闇', main: '#a855f7', dark: '#4c1d95', accent: '#ec4899', eye: '#38bdf8', gold: '#f59e0b' },
    { id: 'gold', name: '金', main: '#facc15', dark: '#a16207', accent: '#ef4444', eye: '#ffffff', gold: '#fef08a' },
  ];

  // =========================================================================
  // 雑魚モンスター（SDデフォルメ全身SVG・7系統 × 各2種 = 14種、Lv.1〜10網羅）
  // =========================================================================
  const MOBS = [
    // --- slime ---
    {
      id: 'm_slime_01',
      name: 'ちびインクスライム',
      category: 'slime',
      isBoss: false,
      level: 1,
      draw: (p) => `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <ellipse cx="60" cy="108" rx="34" ry="6" fill="rgba(0,0,0,0.38)"/>
        <path d="M22 86 C22 50 42 28 60 22 C78 28 98 50 98 86 C98 100 84 106 60 106 C36 106 22 100 22 86 Z" fill="${p.main}" stroke="#0f172a" stroke-width="4" stroke-linejoin="round"/>
        <ellipse cx="44" cy="46" rx="10" ry="6" fill="rgba(255,255,255,0.5)" transform="rotate(-24 44 46)"/>
        <polygon points="44,24 50,10 60,20 70,10 76,24" fill="${p.gold}" stroke="#0f172a" stroke-width="3" stroke-linejoin="round"/>
        <ellipse cx="46" cy="64" rx="8" ry="10" fill="#fff" stroke="#0f172a" stroke-width="3"/>
        <ellipse cx="74" cy="64" rx="8" ry="10" fill="#fff" stroke="#0f172a" stroke-width="3"/>
        <circle cx="48" cy="65" r="4.5" fill="#0f172a"/><circle cx="72" cy="65" r="4.5" fill="#0f172a"/>
        <circle cx="49.5" cy="62.5" r="2" fill="#fff"/><circle cx="73.5" cy="62.5" r="2" fill="#fff"/>
        <path d="M48 80 Q60 90 72 80 Z" fill="${p.accent}" stroke="#0f172a" stroke-width="3" stroke-linejoin="round"/>
      </svg>`,
    },
    {
      id: 'm_slime_02',
      name: 'キングスペルゼリー',
      category: 'slime',
      isBoss: false,
      level: 8,
      draw: (p) => `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <ellipse cx="60" cy="108" rx="40" ry="6" fill="rgba(0,0,0,0.4)"/>
        <path d="M18 88 C18 46 38 28 60 28 C82 28 102 46 102 88 C102 102 86 106 60 106 C34 106 18 102 18 88 Z" fill="${p.main}" stroke="#0f172a" stroke-width="4"/>
        <path d="M24 88 Q60 98 96 88 L96 98 Q60 108 24 98 Z" fill="${p.dark}" opacity="0.45"/>
        <polygon points="34,30 40,8 52,22 60,6 68,22 80,8 86,30" fill="${p.gold}" stroke="#0f172a" stroke-width="3.5" stroke-linejoin="round"/>
        <circle cx="60" cy="21" r="4" fill="${p.accent}" stroke="#0f172a" stroke-width="2"/>
        <polygon points="36,54 54,60 38,68" fill="${p.eye}" stroke="#0f172a" stroke-width="3"/>
        <polygon points="84,54 66,60 82,68" fill="${p.eye}" stroke="#0f172a" stroke-width="3"/>
        <path d="M42 78 Q60 92 78 78 L72 74 Q60 82 48 74 Z" fill="#fff" stroke="#0f172a" stroke-width="3" stroke-linejoin="round"/>
      </svg>`,
    },

    // --- beast ---
    {
      id: 'm_beast_01',
      name: 'ちび魔竜《SDドレイク》',
      category: 'beast',
      isBoss: false,
      level: 3,
      draw: (p) => `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <ellipse cx="60" cy="108" rx="34" ry="6" fill="rgba(0,0,0,0.4)"/>
        <path d="M36 68 L10 44 L22 76 Z" fill="${p.accent}" stroke="#0f172a" stroke-width="3.5" stroke-linejoin="round"/>
        <path d="M84 68 L110 44 L98 76 Z" fill="${p.accent}" stroke="#0f172a" stroke-width="3.5" stroke-linejoin="round"/>
        <path d="M82 90 Q106 88 104 72" fill="none" stroke="${p.main}" stroke-width="8" stroke-linecap="round"/>
        <rect x="40" y="90" width="14" height="16" rx="5" fill="${p.dark}" stroke="#0f172a" stroke-width="3.5"/>
        <rect x="66" y="90" width="14" height="16" rx="5" fill="${p.dark}" stroke="#0f172a" stroke-width="3.5"/>
        <rect x="38" y="66" width="44" height="28" rx="10" fill="${p.dark}" stroke="#0f172a" stroke-width="3.5"/>
        <polygon points="60,70 70,80 60,90 50,80" fill="${p.gold}" stroke="#0f172a" stroke-width="2.5"/>
        <circle cx="32" cy="78" r="8" fill="${p.main}" stroke="#0f172a" stroke-width="3.5"/>
        <circle cx="88" cy="78" r="8" fill="${p.main}" stroke="#0f172a" stroke-width="3.5"/>
        <path d="M36 30 L24 10 L46 22 Z" fill="${p.gold}" stroke="#0f172a" stroke-width="3.5" stroke-linejoin="round"/>
        <path d="M84 30 L96 10 L74 22 Z" fill="${p.gold}" stroke="#0f172a" stroke-width="3.5" stroke-linejoin="round"/>
        <rect x="28" y="22" width="64" height="48" rx="18" fill="${p.main}" stroke="#0f172a" stroke-width="4"/>
        <polygon points="36,38 54,44 38,52" fill="${p.eye}" stroke="#0f172a" stroke-width="3"/>
        <polygon points="84,38 66,44 82,52" fill="${p.eye}" stroke="#0f172a" stroke-width="3"/>
        <path d="M44 58 L50 64 L56 58 L64 58 L70 64 L76 58" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>
      </svg>`,
    },
    {
      id: 'm_beast_02',
      name: '牙狼騎士《フェンリル》',
      category: 'beast',
      isBoss: false,
      level: 9,
      draw: (p) => `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <ellipse cx="60" cy="108" rx="34" ry="6" fill="rgba(0,0,0,0.4)"/>
        <path d="M32 70 L20 102 L100 102 L88 70 Z" fill="${p.accent}" stroke="#0f172a" stroke-width="3.5" stroke-linejoin="round"/>
        <rect x="40" y="88" width="14" height="18" rx="5" fill="#1e293b" stroke="#0f172a" stroke-width="3.5"/>
        <rect x="66" y="88" width="14" height="18" rx="5" fill="#1e293b" stroke="#0f172a" stroke-width="3.5"/>
        <rect x="36" y="64" width="48" height="28" rx="9" fill="${p.dark}" stroke="#0f172a" stroke-width="3.5"/>
        <polygon points="28,28 24,6 46,20" fill="${p.main}" stroke="#0f172a" stroke-width="3.5" stroke-linejoin="round"/>
        <polygon points="92,28 96,6 74,20" fill="${p.main}" stroke="#0f172a" stroke-width="3.5" stroke-linejoin="round"/>
        <circle cx="60" cy="44" r="26" fill="${p.main}" stroke="#0f172a" stroke-width="4"/>
        <polygon points="36,38 54,44 40,50" fill="${p.eye}" stroke="#0f172a" stroke-width="3"/>
        <polygon points="84,38 66,44 80,50" fill="${p.eye}" stroke="#0f172a" stroke-width="3"/>
        <polygon points="56,52 64,52 60,57" fill="#0f172a"/>
        <path d="M46 60 L52 66 L58 60 L62 60 L68 66 L74 60" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>
      </svg>`,
    },

    // --- mage ---
    {
      id: 'm_mage_01',
      name: 'ちび黒魔導士《スペルキッド》',
      category: 'mage',
      isBoss: false,
      level: 4,
      draw: (p) => `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <ellipse cx="60" cy="108" rx="30" ry="6" fill="rgba(0,0,0,0.4)"/>
        <ellipse cx="46" cy="102" rx="10" ry="6" fill="#0f172a"/>
        <ellipse cx="74" cy="102" rx="10" ry="6" fill="#0f172a"/>
        <path d="M34 98 L42 66 L78 66 L86 98 Z" fill="${p.dark}" stroke="#0f172a" stroke-width="4" stroke-linejoin="round"/>
        <rect x="40" y="78" width="40" height="7" fill="${p.gold}" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="98" y1="30" x2="98" y2="104" stroke="#92400e" stroke-width="5.5" stroke-linecap="round"/>
        <circle cx="98" cy="24" r="10" fill="${p.accent}" stroke="#0f172a" stroke-width="3.5"/>
        <circle cx="95" cy="21" r="3" fill="#fff"/>
        <circle cx="32" cy="78" r="8" fill="#fde68a" stroke="#0f172a" stroke-width="3.5"/>
        <circle cx="94" cy="76" r="8" fill="#fde68a" stroke="#0f172a" stroke-width="3.5"/>
        <circle cx="60" cy="48" r="22" fill="#0f172a" stroke="#0f172a" stroke-width="3"/>
        <ellipse cx="51" cy="50" rx="4.5" ry="6" fill="${p.eye}"/>
        <ellipse cx="69" cy="50" rx="4.5" ry="6" fill="${p.eye}"/>
        <path d="M18 38 L102 38 L70 8 L50 8 Z" fill="${p.main}" stroke="#0f172a" stroke-width="4" stroke-linejoin="round"/>
        <rect x="38" y="30" width="44" height="7" rx="3" fill="${p.gold}" stroke="#0f172a" stroke-width="2.5"/>
      </svg>`,
    },
    {
      id: 'm_mage_02',
      name: '禁書召喚士《グリモワ・ロード》',
      category: 'mage',
      isBoss: false,
      level: 10,
      draw: (p) => `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <ellipse cx="60" cy="108" rx="34" ry="6" fill="rgba(0,0,0,0.4)"/>
        <circle cx="60" cy="56" r="46" fill="none" stroke="${p.gold}" stroke-width="2.5" stroke-dasharray="6 4" opacity="0.7"/>
        <path d="M28 100 L40 62 L80 62 L92 100 Z" fill="${p.dark}" stroke="#0f172a" stroke-width="4" stroke-linejoin="round"/>
        <polygon points="60,64 72,82 60,96 48,82" fill="${p.accent}" stroke="#0f172a" stroke-width="2.5"/>
        <rect x="10" y="64" width="22" height="28" rx="4" fill="${p.gold}" stroke="#0f172a" stroke-width="3"/>
        <line x1="21" y1="64" x2="21" y2="92" stroke="#0f172a" stroke-width="2.5"/>
        <circle cx="60" cy="44" r="23" fill="#0f172a" stroke="#0f172a" stroke-width="3"/>
        <polygon points="46,42 56,46 48,52" fill="${p.eye}"/>
        <polygon points="74,42 64,46 72,52" fill="${p.eye}"/>
        <path d="M16 34 L104 34 L60 4 Z" fill="${p.main}" stroke="#0f172a" stroke-width="4" stroke-linejoin="round"/>
        <circle cx="60" cy="24" r="6" fill="${p.gold}" stroke="#0f172a" stroke-width="2.5"/>
      </svg>`,
    },

    // --- teacher ---
    {
      id: 'm_teacher_01',
      name: 'ちびチョーク悪魔',
      category: 'teacher',
      isBoss: false,
      level: 5,
      draw: (p) => `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <ellipse cx="60" cy="108" rx="30" ry="6" fill="rgba(0,0,0,0.4)"/>
        <ellipse cx="48" cy="102" rx="10" ry="6" fill="#7f1d1d" stroke="#0f172a" stroke-width="3"/>
        <ellipse cx="72" cy="102" rx="10" ry="6" fill="#7f1d1d" stroke="#0f172a" stroke-width="3"/>
        <path d="M36 98 L42 66 L78 66 L84 98 Z" fill="${p.dark}" stroke="#0f172a" stroke-width="4" stroke-linejoin="round"/>
        <polygon points="60,68 65,86 60,92 55,86" fill="${p.accent}" stroke="#0f172a" stroke-width="2"/>
        <rect x="86" y="42" width="12" height="44" rx="3" fill="#fff" stroke="#0f172a" stroke-width="3.5" transform="rotate(14 92 64)"/>
        <circle cx="32" cy="80" r="8" fill="#fed7aa" stroke="#0f172a" stroke-width="3.5"/>
        <circle cx="88" cy="76" r="8" fill="#fed7aa" stroke="#0f172a" stroke-width="3.5"/>
        <path d="M38 24 Q28 6 42 10 Q46 18 48 22 Z" fill="${p.accent}" stroke="#0f172a" stroke-width="3.5"/>
        <path d="M82 24 Q92 6 78 10 Q74 18 72 22 Z" fill="${p.accent}" stroke="#0f172a" stroke-width="3.5"/>
        <circle cx="60" cy="44" r="24" fill="#fed7aa" stroke="#0f172a" stroke-width="4"/>
        <path d="M36 36 Q48 16 60 22 Q72 16 84 36 Q72 26 60 28 Q48 26 36 36 Z" fill="#0f172a"/>
        <circle cx="48" cy="44" r="10" fill="#fff" stroke="#0f172a" stroke-width="3.5"/>
        <circle cx="72" cy="44" r="10" fill="#fff" stroke="#0f172a" stroke-width="3.5"/>
        <line x1="58" y1="44" x2="62" y2="44" stroke="#0f172a" stroke-width="3.5"/>
        <circle cx="48" cy="44" r="3" fill="#0f172a"/><circle cx="72" cy="44" r="3" fill="#0f172a"/>
        <path d="M50 57 Q60 64 70 57" fill="none" stroke="#0f172a" stroke-width="3" stroke-linecap="round"/>
      </svg>`,
    },
    {
      id: 'm_teacher_02',
      name: '抜き打ちテスト鬼教官',
      category: 'teacher',
      isBoss: false,
      level: 8,
      draw: (p) => `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <ellipse cx="60" cy="108" rx="32" ry="6" fill="rgba(0,0,0,0.4)"/>
        <rect x="40" y="92" width="14" height="14" rx="4" fill="#0f172a"/>
        <rect x="66" y="92" width="14" height="14" rx="4" fill="#0f172a"/>
        <path d="M34 96 L40 64 L80 64 L86 96 Z" fill="${p.main}" stroke="#0f172a" stroke-width="4" stroke-linejoin="round"/>
        <rect x="10" y="54" width="24" height="30" rx="3" fill="#fff" stroke="#0f172a" stroke-width="3"/>
        <line x1="15" y1="63" x2="29" y2="63" stroke="#ef4444" stroke-width="2.5"/>
        <line x1="15" y1="71" x2="29" y2="71" stroke="#0f172a" stroke-width="2"/>
        <line x1="15" y1="78" x2="25" y2="78" stroke="#0f172a" stroke-width="2"/>
        <circle cx="60" cy="42" r="25" fill="#fca5a5" stroke="#0f172a" stroke-width="4"/>
        <polygon points="34,24 24,6 44,18" fill="${p.gold}" stroke="#0f172a" stroke-width="3.5" stroke-linejoin="round"/>
        <polygon points="86,24 96,6 76,18" fill="${p.gold}" stroke="#0f172a" stroke-width="3.5" stroke-linejoin="round"/>
        <rect x="38" y="34" width="18" height="12" rx="3" fill="#fff" stroke="#0f172a" stroke-width="3"/>
        <rect x="64" y="34" width="18" height="12" rx="3" fill="#fff" stroke="#0f172a" stroke-width="3"/>
        <line x1="56" y1="40" x2="64" y2="40" stroke="#0f172a" stroke-width="3"/>
        <circle cx="47" cy="40" r="3" fill="#ef4444"/><circle cx="73" cy="40" r="3" fill="#ef4444"/>
        <path d="M46 56 L54 52 L60 56 L66 52 L74 56" fill="none" stroke="#0f172a" stroke-width="3" stroke-linecap="round"/>
      </svg>`,
    },

    // --- golem ---
    {
      id: 'm_golem_01',
      name: 'SD石板ゴーレム',
      category: 'golem',
      isBoss: false,
      level: 6,
      draw: (p) => `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <ellipse cx="60" cy="108" rx="38" ry="6" fill="rgba(0,0,0,0.4)"/>
        <rect x="34" y="88" width="20" height="18" rx="5" fill="${p.dark}" stroke="#0f172a" stroke-width="4"/>
        <rect x="66" y="88" width="20" height="18" rx="5" fill="${p.dark}" stroke="#0f172a" stroke-width="4"/>
        <rect x="10" y="54" width="20" height="34" rx="7" fill="${p.dark}" stroke="#0f172a" stroke-width="4"/>
        <rect x="90" y="54" width="20" height="34" rx="7" fill="${p.dark}" stroke="#0f172a" stroke-width="4"/>
        <rect x="28" y="20" width="64" height="72" rx="14" fill="${p.main}" stroke="#0f172a" stroke-width="4"/>
        <rect x="36" y="34" width="48" height="16" rx="6" fill="#0f172a"/>
        <circle cx="48" cy="42" r="5" fill="${p.eye}"/><circle cx="72" cy="42" r="5" fill="${p.eye}"/>
        <polygon points="60,56 72,70 60,84 48,70" fill="${p.gold}" stroke="#0f172a" stroke-width="3"/>
      </svg>`,
    },
    {
      id: 'm_golem_02',
      name: '魔導装甲SDナイト',
      category: 'golem',
      isBoss: false,
      level: 9,
      draw: (p) => `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <ellipse cx="60" cy="108" rx="36" ry="6" fill="rgba(0,0,0,0.4)"/>
        <rect x="36" y="88" width="18" height="18" rx="4" fill="${p.dark}" stroke="#0f172a" stroke-width="3.5"/>
        <rect x="66" y="88" width="18" height="18" rx="4" fill="${p.dark}" stroke="#0f172a" stroke-width="3.5"/>
        <rect x="32" y="62" width="56" height="30" rx="8" fill="${p.main}" stroke="#0f172a" stroke-width="4"/>
        <polygon points="60,10 50,28 70,28" fill="${p.gold}" stroke="#0f172a" stroke-width="3" stroke-linejoin="round"/>
        <path d="M26 24 L42 32 L38 40 L20 30 Z" fill="${p.gold}" stroke="#0f172a" stroke-width="3"/>
        <path d="M94 24 L78 32 L82 40 L100 30 Z" fill="${p.gold}" stroke="#0f172a" stroke-width="3"/>
        <rect x="32" y="24" width="56" height="42" rx="12" fill="#e2e8f0" stroke="#0f172a" stroke-width="4"/>
        <rect x="38" y="38" width="44" height="14" rx="4" fill="#0f172a"/>
        <polygon points="44,42 54,45 46,49" fill="${p.eye}"/>
        <polygon points="76,42 66,45 74,49" fill="${p.eye}"/>
        <circle cx="60" cy="76" r="8" fill="${p.accent}" stroke="#0f172a" stroke-width="3"/>
      </svg>`,
    },

    // --- nature ---
    {
      id: 'm_nature_01',
      name: 'ちびマンドラゴラ',
      category: 'nature',
      isBoss: false,
      level: 2,
      draw: (p) => `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <ellipse cx="60" cy="108" rx="28" ry="6" fill="rgba(0,0,0,0.4)"/>
        <path d="M60 34 C44 10 24 14 34 34 C44 32 54 36 60 34 Z" fill="#22c55e" stroke="#0f172a" stroke-width="3.5"/>
        <path d="M60 34 C76 10 96 14 86 34 C76 32 66 36 60 34 Z" fill="#4ade80" stroke="#0f172a" stroke-width="3.5"/>
        <path d="M46 92 L40 106 L52 102 Z" fill="${p.dark}" stroke="#0f172a" stroke-width="3.5" stroke-linejoin="round"/>
        <path d="M74 92 L80 106 L68 102 Z" fill="${p.dark}" stroke="#0f172a" stroke-width="3.5" stroke-linejoin="round"/>
        <ellipse cx="60" cy="82" rx="20" ry="16" fill="${p.dark}" stroke="#0f172a" stroke-width="3.5"/>
        <circle cx="34" cy="78" r="7" fill="${p.main}" stroke="#0f172a" stroke-width="3.5"/>
        <circle cx="86" cy="78" r="7" fill="${p.main}" stroke="#0f172a" stroke-width="3.5"/>
        <circle cx="60" cy="54" r="24" fill="${p.main}" stroke="#0f172a" stroke-width="4"/>
        <circle cx="50" cy="50" r="4.5" fill="#0f172a"/><circle cx="70" cy="50" r="4.5" fill="#0f172a"/>
        <circle cx="51.5" cy="48.5" r="1.8" fill="#fff"/><circle cx="71.5" cy="48.5" r="1.8" fill="#fff"/>
        <ellipse cx="60" cy="64" rx="9" ry="7" fill="${p.accent}" stroke="#0f172a" stroke-width="3"/>
      </svg>`,
    },
    {
      id: 'm_nature_02',
      name: '猛毒キノコ小僧',
      category: 'nature',
      isBoss: false,
      level: 5,
      draw: (p) => `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <ellipse cx="60" cy="108" rx="28" ry="6" fill="rgba(0,0,0,0.4)"/>
        <ellipse cx="48" cy="101" rx="9" ry="6" fill="${p.dark}" stroke="#0f172a" stroke-width="3"/>
        <ellipse cx="72" cy="101" rx="9" ry="6" fill="${p.dark}" stroke="#0f172a" stroke-width="3"/>
        <rect x="42" y="54" width="36" height="44" rx="14" fill="#fef3c7" stroke="#0f172a" stroke-width="4"/>
        <path d="M16 58 C16 20 104 20 104 58 Z" fill="${p.main}" stroke="#0f172a" stroke-width="4" stroke-linejoin="round"/>
        <circle cx="40" cy="38" r="7" fill="#fff"/><circle cx="66" cy="30" r="8" fill="#fff"/><circle cx="84" cy="44" r="6" fill="#fff"/>
        <circle cx="51" cy="70" r="4.5" fill="#0f172a"/><circle cx="69" cy="70" r="4.5" fill="#0f172a"/>
        <path d="M52 82 Q60 88 68 82" fill="none" stroke="#0f172a" stroke-width="3" stroke-linecap="round"/>
      </svg>`,
    },

    // --- doll ---
    {
      id: 'm_doll_01',
      name: 'ちびマリオネット',
      category: 'doll',
      isBoss: false,
      level: 7,
      draw: (p) => `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <ellipse cx="60" cy="108" rx="28" ry="6" fill="rgba(0,0,0,0.4)"/>
        <line x1="30" y1="6" x2="30" y2="70" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="3 2"/>
        <line x1="90" y1="6" x2="90" y2="70" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="3 2"/>
        <line x1="60" y1="6" x2="60" y2="24" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="3 2"/>
        <ellipse cx="48" cy="102" rx="9" ry="6" fill="#0f172a"/>
        <ellipse cx="72" cy="102" rx="9" ry="6" fill="#0f172a"/>
        <path d="M36 96 L44 64 L76 64 L84 96 Z" fill="${p.main}" stroke="#0f172a" stroke-width="4" stroke-linejoin="round"/>
        <polygon points="60,64 70,74 60,78 50,74" fill="${p.gold}" stroke="#0f172a" stroke-width="2.5"/>
        <circle cx="30" cy="74" r="8" fill="#f8fafc" stroke="#0f172a" stroke-width="3.5"/>
        <circle cx="90" cy="74" r="8" fill="#f8fafc" stroke="#0f172a" stroke-width="3.5"/>
        <path d="M36 22 L48 30 L38 36 Z" fill="${p.accent}" stroke="#0f172a" stroke-width="3"/>
        <path d="M84 22 L72 30 L82 36 Z" fill="${p.accent}" stroke="#0f172a" stroke-width="3"/>
        <circle cx="60" cy="44" r="22" fill="#f8fafc" stroke="#0f172a" stroke-width="4"/>
        <circle cx="51" cy="44" r="5" fill="${p.accent}" stroke="#0f172a" stroke-width="2.5"/>
        <path d="M65 39 L74 48 M74 39 L65 48" stroke="#0f172a" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M51 56 L55 53 L60 56 L65 53 L69 56" fill="none" stroke="#0f172a" stroke-width="2.5"/>
      </svg>`,
    },
    {
      id: 'm_doll_02',
      name: 'ボタン目の呪いクマ',
      category: 'doll',
      isBoss: false,
      level: 3,
      draw: (p) => `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <ellipse cx="60" cy="108" rx="30" ry="6" fill="rgba(0,0,0,0.4)"/>
        <circle cx="38" cy="24" r="11" fill="${p.dark}" stroke="#0f172a" stroke-width="3.5"/>
        <circle cx="82" cy="24" r="11" fill="${p.dark}" stroke="#0f172a" stroke-width="3.5"/>
        <ellipse cx="46" cy="98" rx="11" ry="8" fill="${p.dark}" stroke="#0f172a" stroke-width="3.5"/>
        <ellipse cx="74" cy="98" rx="11" ry="8" fill="${p.dark}" stroke="#0f172a" stroke-width="3.5"/>
        <ellipse cx="60" cy="80" rx="24" ry="20" fill="${p.main}" stroke="#0f172a" stroke-width="4"/>
        <ellipse cx="60" cy="82" rx="12" ry="10" fill="#fde68a"/>
        <circle cx="32" cy="76" r="9" fill="${p.dark}" stroke="#0f172a" stroke-width="3.5"/>
        <circle cx="88" cy="76" r="9" fill="${p.dark}" stroke="#0f172a" stroke-width="3.5"/>
        <circle cx="60" cy="46" r="24" fill="${p.main}" stroke="#0f172a" stroke-width="4"/>
        <circle cx="50" cy="44" r="6" fill="#0f172a"/><circle cx="48" cy="42" r="1.5" fill="#fff"/><circle cx="52" cy="46" r="1.5" fill="#fff"/>
        <path d="M65 39 L75 49 M75 39 L65 49" stroke="${p.accent}" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M52 57 Q60 63 68 57" fill="none" stroke="#0f172a" stroke-width="3" stroke-linecap="round"/>
      </svg>`,
    },
  ];

  // =========================================================================
  // ボスモンスター（SDデフォルメ全身 WebP 生成画像・Phase 2 試作2体 → Phase 3で20体へ拡張）
  // =========================================================================
  const BOSSES = [
    {
      id: 'b_teacher_01',
      name: '赤ペン大魔王《レッドインク・ロード》',
      category: 'teacher',
      isBoss: true,
      level: 3,
      image: './images/bosses/boss_teacher_01.webp',
    },
    {
      id: 'b_beast_01',
      name: '深淵の魔竜《アビス・ドラゴン》',
      category: 'beast',
      isBoss: true,
      level: 7,
      image: './images/bosses/boss_beast_01.webp',
    },
  ];

  // =========================================================================
  // 連戦（dungeonStreak）に応じた Lv.1〜10 重み付け抽選ロジック
  // =========================================================================
  function getTargetLevelRange(dungeonStreak) {
    const s = Math.max(1, Number(dungeonStreak) || 1);
    if (s <= 1) return { min: 1, max: 3, center: 2 };
    if (s <= 3) return { min: 2, max: 5, center: 3.5 };
    if (s <= 6) return { min: 4, max: 8, center: 6 };
    return { min: 6, max: 10, center: 8.5 };
  }

  function computeLevelWeight(level, dungeonStreak) {
    const range = getTargetLevelRange(dungeonStreak);
    if (level >= range.min && level <= range.max) {
      const dist = Math.abs(level - range.center);
      return Math.max(2, 10 - dist * 1.8);
    }
    const edgeDist = level < range.min ? range.min - level : level - range.max;
    return Math.max(0.4, 2.2 - edgeDist * 0.5);
  }

  function weightedPick(list, weightFn) {
    if (!Array.isArray(list) || list.length === 0) return null;
    const weights = list.map((item) => Math.max(0.1, weightFn(item)));
    const total = weights.reduce((sum, w) => sum + w, 0);
    let r = Math.random() * total;
    for (let i = 0; i < list.length; i += 1) {
      r -= weights[i];
      if (r <= 0) return list[i];
    }
    return list[list.length - 1];
  }

  function buildMonsterInstance(def, paletteId) {
    if (!def) return null;
    const pal =
      PALETTES.find((p) => p.id === paletteId) ||
      PALETTES[Math.floor(Math.random() * PALETTES.length)];
    return {
      id: def.id,
      name: def.name,
      category: def.category,
      isBoss: Boolean(def.isBoss),
      level: def.level,
      paletteId: def.isBoss ? null : pal.id,
      image: def.isBoss ? def.image : null,
      svg: def.isBoss ? null : def.draw(pal),
    };
  }

  function pickMonster(options) {
    const opts = options || {};
    const isBoss = Boolean(opts.isBoss);
    const streak = Math.max(1, Number(opts.dungeonStreak) || 1);
    const pool = isBoss ? BOSSES : MOBS;
    const picked = weightedPick(pool, (m) => computeLevelWeight(m.level, streak));
    return buildMonsterInstance(picked, opts.paletteId);
  }

  function getMonsterById(id, paletteId) {
    if (!id) return null;
    const def = MOBS.find((m) => m.id === id) || BOSSES.find((b) => b.id === id);
    return buildMonsterInstance(def, paletteId);
  }

  global.EIGO_QUEST_MONSTERS = {
    CATEGORIES,
    PALETTES,
    MOBS,
    BOSSES,
    getTargetLevelRange,
    computeLevelWeight,
    pickMonster,
    getMonsterById,
  };
})(window);
