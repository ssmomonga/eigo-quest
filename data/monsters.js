/**
 * Eigo Quest — 敵モンスター定義・SD全身SVG生成・ダンジョン雰囲気マッチ＆固定ボスモジュール
 *
 * - ゼロビルド構成（IIFE + window.EIGO_QUEST_MONSTERS）
 * - 統一属性: { id, name, category, isBoss, level (1..10) }
 * - 7系統: slime / beast / mage / teacher / golem / nature / doll
 * - 雑魚（isBoss: false）: 全100種（7系統: 15/15/14/14/14/14/14）× 5色パレット = 500通り
 * - ボス（isBoss: true）: 全100ダンジョン（d001〜d100）専用固定ボス（b_d001〜b_d100）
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

  // ダンジョン系統（cave / tower / field / castle / school）と敵7系統の雰囲気相性
  const DUNGEON_CATEGORY_AFFINITY = {
    cave: { primary: ['slime', 'beast'], secondary: ['golem', 'nature'] },
    tower: { primary: ['mage', 'golem'], secondary: ['doll', 'beast'] },
    field: { primary: ['nature', 'beast'], secondary: ['slime'] },
    castle: { primary: ['golem', 'beast'], secondary: ['mage', 'doll'] },
    school: { primary: ['teacher', 'doll'], secondary: ['mage', 'slime'] },
  };

  // =========================================================================
  // SDデフォルメ全身SVGビルダー（7系統・2〜2.5頭身・太め輪郭）
  // =========================================================================
  function wrapSvg(inner, isBossAura, p) {
    const aura = isBossAura
      ? `<circle cx="60" cy="58" r="54" fill="none" stroke="${p.gold}" stroke-width="2.5" stroke-dasharray="6 4" opacity="0.65"/>
         <circle cx="60" cy="58" r="46" fill="${p.dark}" opacity="0.22"/>`
      : '';
    return `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${aura}${inner}</svg>`;
  }

  function renderEyes(style, cx1, cx2, cy, p) {
    if (style === 'sharp') {
      return `<polygon points="${cx1 - 10},${cy - 6} ${cx1 + 8},${cy} ${cx1 - 8},${cy + 8}" fill="${p.eye}" stroke="#0f172a" stroke-width="2.8"/>
              <polygon points="${cx2 + 10},${cy - 6} ${cx2 - 8},${cy} ${cx2 + 8},${cy + 8}" fill="${p.eye}" stroke="#0f172a" stroke-width="2.8"/>`;
    }
    if (style === 'visor') {
      return `<rect x="34" y="${cy - 8}" width="52" height="16" rx="6" fill="#0f172a"/>
              <circle cx="${cx1}" cy="${cy}" r="5" fill="${p.eye}"/><circle cx="${cx2}" cy="${cy}" r="5" fill="${p.eye}"/>`;
    }
    if (style === 'button') {
      return `<circle cx="${cx1}" cy="${cy}" r="6" fill="${p.accent}" stroke="#0f172a" stroke-width="2.5"/>
              <circle cx="${cx1 - 1.8}" cy="${cy - 1.5}" r="1.3" fill="#fff"/><circle cx="${cx1 + 1.8}" cy="${cy + 1.5}" r="1.3" fill="#fff"/>
              <path d="M${cx2 - 5} ${cy - 5} L${cx2 + 5} ${cy + 5} M${cx2 + 5} ${cy - 5} L${cx2 - 5} ${cy + 5}" stroke="#0f172a" stroke-width="3.2" stroke-linecap="round"/>`;
    }
    if (style === 'glasses') {
      return `<circle cx="${cx1}" cy="${cy}" r="10" fill="#fff" stroke="#0f172a" stroke-width="3.2"/>
              <circle cx="${cx2}" cy="${cy}" r="10" fill="#fff" stroke="#0f172a" stroke-width="3.2"/>
              <line x1="${cx1 + 10}" y1="${cy}" x2="${cx2 - 10}" y2="${cy}" stroke="#0f172a" stroke-width="3.2"/>
              <circle cx="${cx1}" cy="${cy}" r="3.2" fill="#0f172a"/><circle cx="${cx2}" cy="${cy}" r="3.2" fill="#0f172a"/>`;
    }
    if (style === 'glow') {
      return `<ellipse cx="${cx1}" cy="${cy}" rx="4.5" ry="6.5" fill="${p.eye}"/>
              <ellipse cx="${cx2}" cy="${cy}" rx="4.5" ry="6.5" fill="${p.eye}"/>`;
    }
    return `<ellipse cx="${cx1}" cy="${cy}" rx="7.5" ry="9.5" fill="#fff" stroke="#0f172a" stroke-width="2.8"/>
            <ellipse cx="${cx2}" cy="${cy}" rx="7.5" ry="9.5" fill="#fff" stroke="#0f172a" stroke-width="2.8"/>
            <circle cx="${cx1 + 1.5}" cy="${cy + 1}" r="4.2" fill="#0f172a"/><circle cx="${cx2 - 1.5}" cy="${cy + 1}" r="4.2" fill="#0f172a"/>
            <circle cx="${cx1 + 3}" cy="${cy - 1.5}" r="1.8" fill="#fff"/><circle cx="${cx2}" cy="${cy - 1.5}" r="1.8" fill="#fff"/>`;
  }

  function renderHeadgear(gear, topY, p) {
    if (gear === 'crown') return `<polygon points="40,${topY + 6} 46,${topY - 10} 55,${topY + 2} 60,${topY - 12} 65,${topY + 2} 74,${topY - 10} 80,${topY + 6}" fill="${p.gold}" stroke="#0f172a" stroke-width="3" stroke-linejoin="round"/>`;
    if (gear === 'horns') return `<path d="M36 ${topY + 8} L22 ${topY - 12} L46 ${topY + 2} Z" fill="${p.gold}" stroke="#0f172a" stroke-width="3.2" stroke-linejoin="round"/><path d="M84 ${topY + 8} L98 ${topY - 12} L74 ${topY + 2} Z" fill="${p.gold}" stroke="#0f172a" stroke-width="3.2" stroke-linejoin="round"/>`;
    if (gear === 'wizard') return `<path d="M18 ${topY + 14} L102 ${topY + 14} L64 ${topY - 16} L54 ${topY - 16} Z" fill="${p.main}" stroke="#0f172a" stroke-width="3.8" stroke-linejoin="round"/><rect x="38" y="${topY + 7}" width="44" height="6" rx="3" fill="${p.gold}" stroke="#0f172a" stroke-width="2.2"/>`;
    if (gear === 'ribbon') return `<path d="M34 ${topY + 4} L48 ${topY + 12} L36 ${topY + 18} Z" fill="${p.accent}" stroke="#0f172a" stroke-width="2.8"/><path d="M86 ${topY + 4} L72 ${topY + 12} L84 ${topY + 18} Z" fill="${p.accent}" stroke="#0f172a" stroke-width="2.8"/>`;
    if (gear === 'sprout') return `<path d="M60 ${topY + 12} C44 ${topY - 12} 24 ${topY - 8} 34 ${topY + 12} Z" fill="#22c55e" stroke="#0f172a" stroke-width="3"/><path d="M60 ${topY + 12} C76 ${topY - 12} 96 ${topY - 8} 86 ${topY + 12} Z" fill="#4ade80" stroke="#0f172a" stroke-width="3"/>`;
    if (gear === 'cap') return `<path d="M18 ${topY + 22} C18 ${topY - 12} 102 ${topY - 12} 102 ${topY + 22} Z" fill="${p.main}" stroke="#0f172a" stroke-width="3.8" stroke-linejoin="round"/><circle cx="42" cy="${topY + 6}" r="6" fill="#fff"/><circle cx="66" cy="${topY}" r="7" fill="#fff"/><circle cx="84" cy="${topY + 10}" r="5" fill="#fff"/>`;
    if (gear === 'crest') return `<polygon points="60,${topY - 14} 50,${topY + 4} 70,${topY + 4}" fill="${p.gold}" stroke="#0f172a" stroke-width="3"/><path d="M24 ${topY} L42 ${topY + 8} L38 ${topY + 15} L20 ${topY + 6} Z" fill="${p.gold}" stroke="#0f172a" stroke-width="2.8"/><path d="M96 ${topY} L78 ${topY + 8} L82 ${topY + 15} L100 ${topY + 6} Z" fill="${p.gold}" stroke="#0f172a" stroke-width="2.8"/>`;
    if (gear === 'halo') return `<ellipse cx="60" cy="${topY - 6}" rx="22" ry="6" fill="none" stroke="${p.gold}" stroke-width="3.5"/>`;
    if (gear === 'ears') return `<polygon points="28,${topY + 10} 24,${topY - 12} 46,${topY + 2}" fill="${p.main}" stroke="#0f172a" stroke-width="3.2"/><polygon points="92,${topY + 10} 96,${topY - 12} 74,${topY + 2}" fill="${p.main}" stroke="#0f172a" stroke-width="3.2"/>`;
    if (gear === 'devil') return `<path d="M38 ${topY + 6} Q28 ${topY - 12} 42 ${topY - 8} Q46 ${topY} 48 ${topY + 4} Z" fill="${p.accent}" stroke="#0f172a" stroke-width="3"/><path d="M82 ${topY + 6} Q92 ${topY - 12} 78 ${topY - 8} Q74 ${topY} 72 ${topY + 4} Z" fill="${p.accent}" stroke="#0f172a" stroke-width="3"/>`;
    return '';
  }

  function renderProp(prop, p) {
    if (prop === 'wings') return `<path d="M36 68 L10 44 L22 76 Z" fill="${p.accent}" stroke="#0f172a" stroke-width="3.2" stroke-linejoin="round"/><path d="M84 68 L110 44 L98 76 Z" fill="${p.accent}" stroke="#0f172a" stroke-width="3.2" stroke-linejoin="round"/>`;
    if (prop === 'staff') return `<line x1="98" y1="28" x2="98" y2="104" stroke="#92400e" stroke-width="5" stroke-linecap="round"/><circle cx="98" cy="22" r="9.5" fill="${p.accent}" stroke="#0f172a" stroke-width="3.2"/><circle cx="95" cy="19" r="2.8" fill="#fff"/>`;
    if (prop === 'book') return `<rect x="8" y="62" width="22" height="28" rx="4" fill="${p.gold}" stroke="#0f172a" stroke-width="3"/><line x1="19" y1="62" x2="19" y2="90" stroke="#0f172a" stroke-width="2.5"/>`;
    if (prop === 'chalk') return `<rect x="88" y="42" width="11" height="42" rx="3" fill="#fff" stroke="#0f172a" stroke-width="3.2" transform="rotate(14 93 63)"/>`;
    if (prop === 'paper') return `<rect x="8" y="54" width="24" height="30" rx="3" fill="#fff" stroke="#0f172a" stroke-width="2.8"/><line x1="13" y1="63" x2="27" y2="63" stroke="#ef4444" stroke-width="2.5"/><line x1="13" y1="71" x2="27" y2="71" stroke="#0f172a" stroke-width="2"/>`;
    if (prop === 'sword') return `<polygon points="100,24 106,68 94,68" fill="#e2e8f0" stroke="#0f172a" stroke-width="3"/><rect x="90" y="66" width="20" height="6" rx="2" fill="${p.gold}" stroke="#0f172a" stroke-width="2.5"/><rect x="97" y="72" width="6" height="14" rx="2" fill="#7c2d12" stroke="#0f172a" stroke-width="2"/>`;
    if (prop === 'shield') return `<path d="M8 58 L28 58 L28 76 Q18 90 8 76 Z" fill="${p.gold}" stroke="#0f172a" stroke-width="3"/><circle cx="18" cy="70" r="4" fill="${p.accent}"/>`;
    if (prop === 'strings') return `<line x1="28" y1="4" x2="28" y2="72" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="3 2"/><line x1="92" y1="4" x2="92" y2="72" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="3 2"/><line x1="60" y1="4" x2="60" y2="24" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="3 2"/>`;
    if (prop === 'cape') return `<path d="M30 66 L16 102 L104 102 L90 66 Z" fill="${p.accent}" stroke="#0f172a" stroke-width="3.2" stroke-linejoin="round"/>`;
    if (prop === 'orb') return `<circle cx="16" cy="52" r="10" fill="${p.eye}" stroke="#0f172a" stroke-width="3"/><circle cx="104" cy="52" r="10" fill="${p.eye}" stroke="#0f172a" stroke-width="3"/>`;
    return '';
  }

  function buildMonsterSvg(spec, p, isBossAura) {
    const cat = spec.category;
    const gear = spec.gear || '';
    const prop = spec.prop || '';
    const eye = spec.eye || 'cute';
    const body = spec.body || 0;
    let s = `<ellipse cx="60" cy="108" rx="34" ry="6" fill="rgba(0,0,0,0.38)"/>`;
    s += renderProp(prop, p);

    if (cat === 'slime') {
      const shape = body % 2 === 0
        ? `<path d="M20 86 C20 48 42 26 60 22 C78 26 100 48 100 86 C100 100 84 106 60 106 C36 106 20 100 20 86 Z" fill="${p.main}" stroke="#0f172a" stroke-width="4" stroke-linejoin="round"/>`
        : `<path d="M18 88 C18 46 38 30 60 30 C82 30 102 46 102 88 C102 102 86 106 60 106 C34 106 18 102 18 88 Z" fill="${p.main}" stroke="#0f172a" stroke-width="4"/><path d="M24 88 Q60 98 96 88 L96 98 Q60 106 24 98 Z" fill="${p.dark}" opacity="0.4"/>`;
      s += shape;
      s += `<ellipse cx="43" cy="46" rx="9" ry="5.5" fill="rgba(255,255,255,0.48)" transform="rotate(-22 43 46)"/>`;
      s += renderHeadgear(gear, 20, p);
      s += renderEyes(eye, 46, 74, 64, p);
      s += `<path d="M46 80 Q60 91 74 80 Z" fill="${p.accent}" stroke="#0f172a" stroke-width="2.8" stroke-linejoin="round"/>`;
    } else if (cat === 'beast') {
      s += `<rect x="40" y="90" width="14" height="16" rx="5" fill="${p.dark}" stroke="#0f172a" stroke-width="3.5"/>`;
      s += `<rect x="66" y="90" width="14" height="16" rx="5" fill="${p.dark}" stroke="#0f172a" stroke-width="3.5"/>`;
      s += `<rect x="36" y="66" width="48" height="28" rx="10" fill="${p.dark}" stroke="#0f172a" stroke-width="3.5"/>`;
      s += `<polygon points="60,70 70,80 60,90 50,80" fill="${p.gold}" stroke="#0f172a" stroke-width="2.4"/>`;
      s += `<circle cx="30" cy="78" r="8" fill="${p.main}" stroke="#0f172a" stroke-width="3.2"/><circle cx="90" cy="78" r="8" fill="${p.main}" stroke="#0f172a" stroke-width="3.2"/>`;
      s += renderHeadgear(gear, 20, p);
      s += body % 2 === 0
        ? `<rect x="28" y="22" width="64" height="48" rx="18" fill="${p.main}" stroke="#0f172a" stroke-width="4"/>`
        : `<circle cx="60" cy="44" r="26" fill="${p.main}" stroke="#0f172a" stroke-width="4"/>`;
      s += renderEyes(eye, 46, 74, 44, p);
      s += `<path d="M44 58 L50 64 L56 58 L64 58 L70 64 L76 58" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>`;
    } else if (cat === 'mage') {
      s += `<ellipse cx="46" cy="102" rx="10" ry="6" fill="#0f172a"/><ellipse cx="74" cy="102" rx="10" ry="6" fill="#0f172a"/>`;
      s += `<path d="M32 98 L42 64 L78 64 L88 98 Z" fill="${p.dark}" stroke="#0f172a" stroke-width="4" stroke-linejoin="round"/>`;
      s += `<rect x="40" y="77" width="40" height="7" fill="${p.gold}" stroke="#0f172a" stroke-width="2.4"/>`;
      s += `<circle cx="30" cy="78" r="7.5" fill="#fde68a" stroke="#0f172a" stroke-width="3"/><circle cx="90" cy="78" r="7.5" fill="#fde68a" stroke="#0f172a" stroke-width="3"/>`;
      s += `<circle cx="60" cy="47" r="22" fill="#0f172a" stroke="#0f172a" stroke-width="3"/>`;
      s += renderEyes(eye === 'cute' ? 'glow' : eye, 50, 70, 49, p);
      s += renderHeadgear(gear || 'wizard', 24, p);
    } else if (cat === 'teacher') {
      s += `<ellipse cx="48" cy="102" rx="10" ry="6" fill="#7f1d1d" stroke="#0f172a" stroke-width="3"/><ellipse cx="72" cy="102" rx="10" ry="6" fill="#7f1d1d" stroke="#0f172a" stroke-width="3"/>`;
      s += `<path d="M34 98 L42 64 L78 64 L86 98 Z" fill="${body % 2 === 0 ? p.dark : p.main}" stroke="#0f172a" stroke-width="4" stroke-linejoin="round"/>`;
      s += `<polygon points="60,66 65,86 60,92 55,86" fill="${p.accent}" stroke="#0f172a" stroke-width="2"/>`;
      s += `<circle cx="30" cy="80" r="7.5" fill="#fed7aa" stroke="#0f172a" stroke-width="3"/><circle cx="90" cy="78" r="7.5" fill="#fed7aa" stroke="#0f172a" stroke-width="3"/>`;
      s += renderHeadgear(gear || 'devil', 18, p);
      s += `<circle cx="60" cy="44" r="24" fill="${body % 2 === 0 ? '#fed7aa' : '#fca5a5'}" stroke="#0f172a" stroke-width="4"/>`;
      s += `<path d="M36 36 Q48 16 60 22 Q72 16 84 36 Q72 26 60 28 Q48 26 36 36 Z" fill="#0f172a"/>`;
      s += renderEyes(eye === 'cute' ? 'glasses' : eye, 48, 72, 44, p);
      s += `<path d="M49 57 Q60 63 71 57" fill="none" stroke="#0f172a" stroke-width="3" stroke-linecap="round"/>`;
    } else if (cat === 'golem') {
      s += `<rect x="34" y="88" width="20" height="18" rx="5" fill="${p.dark}" stroke="#0f172a" stroke-width="3.8"/>`;
      s += `<rect x="66" y="88" width="20" height="18" rx="5" fill="${p.dark}" stroke="#0f172a" stroke-width="3.8"/>`;
      s += `<rect x="10" y="54" width="20" height="34" rx="7" fill="${p.dark}" stroke="#0f172a" stroke-width="3.8"/>`;
      s += `<rect x="90" y="54" width="20" height="34" rx="7" fill="${p.dark}" stroke="#0f172a" stroke-width="3.8"/>`;
      s += body % 2 === 0
        ? `<rect x="28" y="22" width="64" height="70" rx="14" fill="${p.main}" stroke="#0f172a" stroke-width="4"/>`
        : `<rect x="32" y="60" width="56" height="32" rx="8" fill="${p.main}" stroke="#0f172a" stroke-width="4"/><rect x="32" y="24" width="56" height="40" rx="12" fill="#e2e8f0" stroke="#0f172a" stroke-width="4"/>`;
      s += renderHeadgear(gear, 20, p);
      s += renderEyes(eye === 'cute' ? 'visor' : eye, 48, 72, 42, p);
      s += `<polygon points="60,58 72,72 60,86 48,72" fill="${p.gold}" stroke="#0f172a" stroke-width="3"/>`;
    } else if (cat === 'nature') {
      s += `<path d="M46 92 L40 106 L52 102 Z" fill="${p.dark}" stroke="#0f172a" stroke-width="3.2" stroke-linejoin="round"/>`;
      s += `<path d="M74 92 L80 106 L68 102 Z" fill="${p.dark}" stroke="#0f172a" stroke-width="3.2" stroke-linejoin="round"/>`;
      s += `<ellipse cx="60" cy="82" rx="22" ry="17" fill="${body % 2 === 0 ? p.dark : '#fef3c7'}" stroke="#0f172a" stroke-width="3.5"/>`;
      s += `<circle cx="34" cy="78" r="7" fill="${p.main}" stroke="#0f172a" stroke-width="3"/><circle cx="86" cy="78" r="7" fill="${p.main}" stroke="#0f172a" stroke-width="3"/>`;
      s += `<circle cx="60" cy="54" r="24" fill="${body % 2 === 0 ? p.main : '#fef3c7'}" stroke="#0f172a" stroke-width="4"/>`;
      s += renderHeadgear(gear || 'sprout', 26, p);
      s += renderEyes(eye, 50, 70, 52, p);
      s += `<ellipse cx="60" cy="65" rx="8" ry="6" fill="${p.accent}" stroke="#0f172a" stroke-width="2.6"/>`;
    } else {
      // doll
      s += `<ellipse cx="48" cy="102" rx="9" ry="6" fill="#0f172a"/><ellipse cx="72" cy="102" rx="9" ry="6" fill="#0f172a"/>`;
      s += `<path d="M36 96 L44 64 L76 64 L84 96 Z" fill="${p.main}" stroke="#0f172a" stroke-width="4" stroke-linejoin="round"/>`;
      s += `<polygon points="60,64 70,74 60,78 50,74" fill="${p.gold}" stroke="#0f172a" stroke-width="2.4"/>`;
      s += `<circle cx="30" cy="74" r="7.5" fill="#f8fafc" stroke="#0f172a" stroke-width="3.2"/><circle cx="90" cy="74" r="7.5" fill="#f8fafc" stroke="#0f172a" stroke-width="3.2"/>`;
      s += renderHeadgear(gear || 'ribbon', 18, p);
      s += `<circle cx="60" cy="44" r="22" fill="${body % 2 === 0 ? '#f8fafc' : p.main}" stroke="#0f172a" stroke-width="4"/>`;
      s += renderEyes(eye === 'cute' ? 'button' : eye, 50, 70, 44, p);
      s += `<path d="M51 56 L55 53 L60 56 L65 53 L69 56" fill="none" stroke="#0f172a" stroke-width="2.5"/>`;
    }

    return wrapSvg(s, isBossAura, p);
  }

  // =========================================================================
  // 雑魚モンスター 全100種（7系統: 15/15/14/14/14/14/14、Lv.1〜10 均等配分）
  // =========================================================================
  const MOB_DEFS = [
    // --- slime (15) ---
    { id: 'm_slime_01', name: 'ちびインクスライム', category: 'slime', level: 1, gear: 'crown', eye: 'cute', body: 0 },
    { id: 'm_slime_02', name: 'キングスペルゼリー', category: 'slime', level: 8, gear: 'crown', eye: 'sharp', body: 1 },
    { id: 'm_slime_03', name: 'ぷるぷるノートスライム', category: 'slime', level: 1, gear: '', prop: 'book', eye: 'cute', body: 0 },
    { id: 'm_slime_04', name: 'チョーク粉スライム', category: 'slime', level: 2, gear: '', prop: 'chalk', eye: 'cute', body: 1 },
    { id: 'm_slime_05', name: 'みずたまりスライム', category: 'slime', level: 2, gear: 'halo', eye: 'cute', body: 0 },
    { id: 'm_slime_06', name: 'ばね跳ねスライム', category: 'slime', level: 3, gear: 'ears', eye: 'cute', body: 1 },
    { id: 'm_slime_07', name: 'けしごむカススライム', category: 'slime', level: 3, gear: '', prop: 'paper', eye: 'cute', body: 0 },
    { id: 'm_slime_08', name: 'あわあわソーダゼリー', category: 'slime', level: 4, gear: 'halo', prop: 'orb', eye: 'cute', body: 1 },
    { id: 'm_slime_09', name: '武装バケツスライム', category: 'slime', level: 5, gear: 'crest', prop: 'shield', eye: 'sharp', body: 0 },
    { id: 'm_slime_10', name: 'マグマどろどろスライム', category: 'slime', level: 6, gear: 'horns', eye: 'sharp', body: 1 },
    { id: 'm_slime_11', name: '蛍光ネオンスライム', category: 'slime', level: 6, gear: 'halo', prop: 'orb', eye: 'glow', body: 0 },
    { id: 'm_slime_12', name: 'クリスタルプリズムスライム', category: 'slime', level: 7, gear: 'crest', eye: 'visor', body: 1 },
    { id: 'm_slime_13', name: '暗黒インクの塊', category: 'slime', level: 8, gear: 'devil', prop: 'wings', eye: 'sharp', body: 0 },
    { id: 'm_slime_14', name: '星くず銀河スライム', category: 'slime', level: 9, gear: 'halo', prop: 'wings', eye: 'glow', body: 1 },
    { id: 'm_slime_15', name: '黄金プラチナゼリー', category: 'slime', level: 10, gear: 'crown', prop: 'cape', eye: 'sharp', body: 1 },

    // --- beast (15) ---
    { id: 'm_beast_01', name: 'ちび魔竜《SDドレイク》', category: 'beast', level: 3, gear: 'horns', prop: 'wings', eye: 'sharp', body: 0 },
    { id: 'm_beast_02', name: '牙狼騎士《フェンリル》', category: 'beast', level: 9, gear: 'ears', prop: 'cape', eye: 'sharp', body: 1 },
    { id: 'm_beast_03', name: 'こぐまファイター', category: 'beast', level: 1, gear: 'ears', eye: 'cute', body: 1 },
    { id: 'm_beast_04', name: 'ちびコウモリ見習い', category: 'beast', level: 1, gear: 'ears', prop: 'wings', eye: 'cute', body: 1 },
    { id: 'm_beast_05', name: 'とげとげハリネズ獣', category: 'beast', level: 2, gear: 'horns', eye: 'cute', body: 0 },
    { id: 'm_beast_06', name: '疾風のチビグリフォン', category: 'beast', level: 3, gear: 'crest', prop: 'wings', eye: 'sharp', body: 1 },
    { id: 'm_beast_07', name: '噛みつきワンコ魔獣', category: 'beast', level: 4, gear: 'ears', prop: 'shield', eye: 'sharp', body: 1 },
    { id: 'm_beast_08', name: '炎尾のサラマンダー', category: 'beast', level: 5, gear: 'horns', eye: 'sharp', body: 0 },
    { id: 'm_beast_09', name: '氷牙のシロクマ戦士', category: 'beast', level: 5, gear: 'ears', prop: 'sword', eye: 'sharp', body: 1 },
    { id: 'm_beast_10', name: '雷鳴のヒョウ魔獣', category: 'beast', level: 6, gear: 'ears', prop: 'orb', eye: 'sharp', body: 1 },
    { id: 'm_beast_11', name: '翼竜ワイバーンJr.', category: 'beast', level: 7, gear: 'horns', prop: 'wings', eye: 'sharp', body: 0 },
    { id: 'm_beast_12', name: '深海サメナイト', category: 'beast', level: 7, gear: 'crest', prop: 'sword', eye: 'sharp', body: 0 },
    { id: 'm_beast_13', name: '地獄の番犬ちびケルベロス', category: 'beast', level: 8, gear: 'devil', prop: 'cape', eye: 'sharp', body: 1 },
    { id: 'm_beast_14', name: '聖角ユニコーン騎士', category: 'beast', level: 9, gear: 'crown', prop: 'wings', eye: 'cute', body: 1 },
    { id: 'm_beast_15', name: '紅蓮の覇竜《フレアロード》', category: 'beast', level: 10, gear: 'crown', prop: 'wings', eye: 'sharp', body: 0 },

    // --- mage (14) ---
    { id: 'm_mage_01', name: 'ちび黒魔導士《スペルキッド》', category: 'mage', level: 4, gear: 'wizard', prop: 'staff', eye: 'glow', body: 0 },
    { id: 'm_mage_02', name: '禁書召喚士《グリモワ・ロード》', category: 'mage', level: 10, gear: 'wizard', prop: 'book', eye: 'sharp', body: 1 },
    { id: 'm_mage_03', name: '見習いスペル小僧', category: 'mage', level: 1, gear: 'wizard', eye: 'glow', body: 0 },
    { id: 'm_mage_04', name: 'アルファベット占い師', category: 'mage', level: 2, gear: 'wizard', prop: 'orb', eye: 'glow', body: 0 },
    { id: 'm_mage_05', name: 'キャンドル使いの術師', category: 'mage', level: 2, gear: 'halo', prop: 'staff', eye: 'glow', body: 0 },
    { id: 'm_mage_06', name: '単語カードマジシャン', category: 'mage', level: 3, gear: 'wizard', prop: 'paper', eye: 'glow', body: 0 },
    { id: 'm_mage_07', name: '星詠みのちび賢者', category: 'mage', level: 4, gear: 'halo', prop: 'book', eye: 'glow', body: 1 },
    { id: 'm_mage_08', name: '雷撃のスペルキャスター', category: 'mage', level: 5, gear: 'wizard', prop: 'orb', eye: 'sharp', body: 0 },
    { id: 'm_mage_09', name: '氷結の青魔導士', category: 'mage', level: 6, gear: 'crown', prop: 'staff', eye: 'glow', body: 1 },
    { id: 'm_mage_10', name: '紅蓮の爆裂魔導士', category: 'mage', level: 7, gear: 'devil', prop: 'staff', eye: 'sharp', body: 0 },
    { id: 'm_mage_11', name: '影縫いの闇術師', category: 'mage', level: 7, gear: 'wizard', prop: 'cape', eye: 'sharp', body: 1 },
    { id: 'm_mage_12', name: '時空の砂時計魔導卿', category: 'mage', level: 8, gear: 'halo', prop: 'orb', eye: 'visor', body: 1 },
    { id: 'm_mage_13', name: '冥界のネクロスペラー', category: 'mage', level: 9, gear: 'horns', prop: 'book', eye: 'sharp', body: 1 },
    { id: 'm_mage_14', name: '大賢者アルカナ・ミニ', category: 'mage', level: 9, gear: 'crown', prop: 'wings', eye: 'glow', body: 1 },

    // --- teacher (14) ---
    { id: 'm_teacher_01', name: 'ちびチョーク悪魔', category: 'teacher', level: 5, gear: 'devil', prop: 'chalk', eye: 'glasses', body: 0 },
    { id: 'm_teacher_02', name: '抜き打ちテスト鬼教官', category: 'teacher', level: 8, gear: 'horns', prop: 'paper', eye: 'glasses', body: 1 },
    { id: 'm_teacher_03', name: '忘れ物チェック小悪魔', category: 'teacher', level: 1, gear: 'devil', prop: 'paper', eye: 'glasses', body: 0 },
    { id: 'm_teacher_04', name: '音読チェック見習い教師', category: 'teacher', level: 2, gear: '', prop: 'book', eye: 'glasses', body: 0 },
    { id: 'm_teacher_05', name: '赤ペン採点インプ', category: 'teacher', level: 2, gear: 'devil', prop: 'chalk', eye: 'glasses', body: 1 },
    { id: 'm_teacher_06', name: '宿題山積みティーチャー', category: 'teacher', level: 3, gear: 'glasses', prop: 'paper', eye: 'glasses', body: 0 },
    { id: 'm_teacher_07', name: '黒板消し魔人', category: 'teacher', level: 4, gear: 'devil', prop: 'shield', eye: 'sharp', body: 1 },
    { id: 'm_teacher_08', name: '発音警察ポリス教師', category: 'teacher', level: 5, gear: 'crest', prop: 'chalk', eye: 'glasses', body: 0 },
    { id: 'm_teacher_09', name: '居残り補習の監視員', category: 'teacher', level: 6, gear: 'horns', prop: 'book', eye: 'glasses', body: 1 },
    { id: 'm_teacher_10', name: '三単現のS・厳格講師', category: 'teacher', level: 6, gear: 'devil', prop: 'sword', eye: 'glasses', body: 0 },
    { id: 'm_teacher_11', name: '中間テストの死神教師', category: 'teacher', level: 7, gear: 'devil', prop: 'cape', eye: 'sharp', body: 1 },
    { id: 'm_teacher_12', name: 'リスニング倍速魔導教諭', category: 'teacher', level: 8, gear: 'halo', prop: 'orb', eye: 'glasses', body: 0 },
    { id: 'm_teacher_13', name: '期末考査の鬼教頭', category: 'teacher', level: 9, gear: 'crown', prop: 'paper', eye: 'sharp', body: 1 },
    { id: 'm_teacher_14', name: '伝説の赤点回避マスター', category: 'teacher', level: 10, gear: 'crown', prop: 'cape', eye: 'glasses', body: 1 },

    // --- golem (14) ---
    { id: 'm_golem_01', name: 'SD石板ゴーレム', category: 'golem', level: 6, gear: '', eye: 'visor', body: 0 },
    { id: 'm_golem_02', name: '魔導装甲SDナイト', category: 'golem', level: 9, gear: 'crest', prop: 'sword', eye: 'visor', body: 1 },
    { id: 'm_golem_03', name: 'レンガ積み木ゴーレム', category: 'golem', level: 1, gear: '', eye: 'visor', body: 0 },
    { id: 'm_golem_04', name: 'ブリキの歩哨ロボ', category: 'golem', level: 2, gear: 'crest', prop: 'shield', eye: 'visor', body: 1 },
    { id: 'm_golem_05', name: '歯車からくり兵', category: 'golem', level: 3, gear: 'halo', eye: 'visor', body: 0 },
    { id: 'm_golem_06', name: '青銅の盾ゴーレム', category: 'golem', level: 4, gear: 'crest', prop: 'shield', eye: 'visor', body: 1 },
    { id: 'm_golem_07', name: '古代文字の石像兵', category: 'golem', level: 4, gear: 'crown', prop: 'book', eye: 'visor', body: 0 },
    { id: 'm_golem_08', name: '鉄鋼のSDガンナー', category: 'golem', level: 5, gear: 'crest', prop: 'orb', eye: 'visor', body: 1 },
    { id: 'm_golem_09', name: '水晶コアの守護機兵', category: 'golem', level: 6, gear: 'halo', prop: 'shield', eye: 'visor', body: 0 },
    { id: 'm_golem_10', name: '黒曜石の重装巨人', category: 'golem', level: 7, gear: 'horns', prop: 'sword', eye: 'sharp', body: 0 },
    { id: 'm_golem_11', name: '雷導テスラゴーレム', category: 'golem', level: 7, gear: 'crest', prop: 'orb', eye: 'visor', body: 1 },
    { id: 'm_golem_12', name: 'ミスリル近衛機兵', category: 'golem', level: 8, gear: 'crown', prop: 'sword', eye: 'visor', body: 1 },
    { id: 'm_golem_13', name: '天空の翼装SDアーマー', category: 'golem', level: 9, gear: 'crest', prop: 'wings', eye: 'visor', body: 1 },
    { id: 'm_golem_14', name: '最終決戦SDデストロイヤー', category: 'golem', level: 10, gear: 'crown', prop: 'wings', eye: 'sharp', body: 1 },

    // --- nature (14) ---
    { id: 'm_nature_01', name: 'ちびマンドラゴラ', category: 'nature', level: 2, gear: 'sprout', eye: 'cute', body: 0 },
    { id: 'm_nature_02', name: '猛毒キノコ小僧', category: 'nature', level: 5, gear: 'cap', eye: 'cute', body: 1 },
    { id: 'm_nature_03', name: 'どんぐりコロコロ兵', category: 'nature', level: 1, gear: 'cap', prop: 'shield', eye: 'cute', body: 0 },
    { id: 'm_nature_04', name: 'よつば妖精リーフ', category: 'nature', level: 1, gear: 'sprout', prop: 'wings', eye: 'cute', body: 0 },
    { id: 'm_nature_05', name: 'とげサボテン坊や', category: 'nature', level: 2, gear: 'sprout', eye: 'cute', body: 0 },
    { id: 'm_nature_06', name: 'ひかり胞子キノコ', category: 'nature', level: 3, gear: 'cap', prop: 'orb', eye: 'glow', body: 1 },
    { id: 'm_nature_07', name: 'しゃべる切り株じい', category: 'nature', level: 4, gear: 'sprout', prop: 'staff', eye: 'cute', body: 0 },
    { id: 'm_nature_08', name: 'パックン人食い花Jr.', category: 'nature', level: 4, gear: 'crown', eye: 'sharp', body: 0 },
    { id: 'm_nature_09', name: 'もみじ嵐の木の精', category: 'nature', level: 5, gear: 'sprout', prop: 'cape', eye: 'cute', body: 0 },
    { id: 'm_nature_10', name: '氷結ツララ妖精', category: 'nature', level: 6, gear: 'halo', prop: 'wings', eye: 'cute', body: 1 },
    { id: 'm_nature_11', name: 'サンゴ礁の海草精霊', category: 'nature', level: 7, gear: 'crown', prop: 'orb', eye: 'cute', body: 0 },
    { id: 'm_nature_12', name: '桜吹雪の精霊騎士', category: 'nature', level: 8, gear: 'sprout', prop: 'sword', eye: 'sharp', body: 1 },
    { id: 'm_nature_13', name: '世界樹の守護トレント', category: 'nature', level: 9, gear: 'crown', prop: 'staff', eye: 'glow', body: 0 },
    { id: 'm_nature_14', name: '災厄の幻花エンプレス', category: 'nature', level: 10, gear: 'crown', prop: 'wings', eye: 'sharp', body: 1 },

    // --- doll (14) ---
    { id: 'm_doll_01', name: 'ちびマリオネット', category: 'doll', level: 7, gear: 'ribbon', prop: 'strings', eye: 'button', body: 0 },
    { id: 'm_doll_02', name: 'ボタン目の呪いクマ', category: 'doll', level: 3, gear: 'ears', eye: 'button', body: 1 },
    { id: 'm_doll_03', name: 'つぎはぎウサギ人形', category: 'doll', level: 1, gear: 'ears', eye: 'button', body: 1 },
    { id: 'm_doll_04', name: 'てるてる幽霊ドール', category: 'doll', level: 2, gear: 'ribbon', eye: 'button', body: 0 },
    { id: 'm_doll_05', name: 'びっくり箱ピエロ', category: 'doll', level: 3, gear: 'crown', prop: 'orb', eye: 'button', body: 0 },
    { id: 'm_doll_06', name: 'くるみ割り人形兵', category: 'doll', level: 4, gear: 'crest', prop: 'sword', eye: 'button', body: 1 },
    { id: 'm_doll_07', name: '白磁のミニドール', category: 'doll', level: 5, gear: 'ribbon', prop: 'strings', eye: 'button', body: 0 },
    { id: 'm_doll_08', name: 'オルゴール踊り子人形', category: 'doll', level: 5, gear: 'halo', prop: 'strings', eye: 'cute', body: 0 },
    { id: 'm_doll_09', name: 'わら人形カース君', category: 'doll', level: 6, gear: 'devil', prop: 'chalk', eye: 'button', body: 1 },
    { id: 'm_doll_10', name: '鏡の国の双子ドール', category: 'doll', level: 6, gear: 'ribbon', prop: 'orb', eye: 'button', body: 0 },
    { id: 'm_doll_11', name: '黒猫パペット魔導師', category: 'doll', level: 7, gear: 'ears', prop: 'staff', eye: 'button', body: 1 },
    { id: 'm_doll_12', name: '真夜中の姫マリオネット', category: 'doll', level: 8, gear: 'crown', prop: 'strings', eye: 'button', body: 0 },
    { id: 'm_doll_13', name: '時計仕掛けの自動人形', category: 'doll', level: 9, gear: 'crest', prop: 'wings', eye: 'visor', body: 0 },
    { id: 'm_doll_14', name: '終末の糸操り人形王', category: 'doll', level: 10, gear: 'crown', prop: 'strings', eye: 'sharp', body: 0 },
  ];

  const MOBS = MOB_DEFS.map((def) => ({
    id: def.id,
    name: def.name,
    category: def.category,
    isBoss: false,
    level: def.level,
    draw: (p) => buildMonsterSvg(def, p, false),
  }));

  // =========================================================================
  // 全100ダンジョン専用固定ボス（b_d001〜b_d100・Task #26）
  // =========================================================================
  const BOSS_DEFS = [
    // --- 1. cave (d001〜d020) ---
    { id: 'b_d001', dungeonId: 'd001', name: '岩窟の若竜王《ケイブ・ドレイク》', category: 'beast', level: 1, pal: 0, gear: 'crown', prop: 'wings', eye: 'sharp', body: 0 },
    { id: 'b_d002', dungeonId: 'd002', name: '疾風の風穴王《ゲイル・グリフォン》', category: 'beast', level: 1, pal: 2, gear: 'crest', prop: 'wings', eye: 'sharp', body: 1 },
    { id: 'b_d003', dungeonId: 'd003', name: '百鬼の魔獣番長《ビースト・ロード》', category: 'beast', level: 2, pal: 1, gear: 'horns', prop: 'cape', eye: 'sharp', body: 1 },
    { id: 'b_d004', dungeonId: 'd004', name: '真紅の暗黒蝙蝠伯爵《バット・カウント》', category: 'beast', level: 2, pal: 3, gear: 'devil', prop: 'wings', eye: 'sharp', body: 1 },
    { id: 'b_d005', dungeonId: 'd005', name: '地下水道の大王スライム《セワー・キング》', category: 'slime', level: 3, pal: 2, gear: 'crown', prop: 'staff', eye: 'sharp', body: 1 },
    { id: 'b_d006', dungeonId: 'd006', name: '蛍光胞子の菌王《ルミナス・マッシュ》', category: 'nature', level: 3, pal: 3, gear: 'cap', prop: 'orb', eye: 'glow', body: 1 },
    { id: 'b_d007', dungeonId: 'd007', name: '蒼玉の水晶巨兵《サファイア・ゴーレム》', category: 'golem', level: 4, pal: 0, gear: 'crown', prop: 'shield', eye: 'visor', body: 0 },
    { id: 'b_d008', dungeonId: 'd008', name: '寝起きの古代巨人王《スリープ・タイタン》', category: 'golem', level: 4, pal: 4, gear: 'horns', prop: 'sword', eye: 'visor', body: 0 },
    { id: 'b_d009', dungeonId: 'd009', name: '黄金坑道のスライム親方《ゴールド・マイナー》', category: 'slime', level: 4, pal: 4, gear: 'crest', prop: 'sword', eye: 'cute', body: 0 },
    { id: 'b_d010', dungeonId: 'd010', name: '地底湖の轟海竜《ディープ・リヴァイアサン》', category: 'beast', level: 5, pal: 0, gear: 'horns', prop: 'wings', eye: 'sharp', body: 0 },
    { id: 'b_d011', dungeonId: 'd011', name: '古代文字の石碑賢者《ルーン・セージ》', category: 'mage', level: 5, pal: 0, gear: 'wizard', prop: 'book', eye: 'glow', body: 1 },
    { id: 'b_d012', dungeonId: 'd012', name: 'ささやき岩窟の幻影人形《エコー・ドール》', category: 'doll', level: 6, pal: 3, gear: 'ribbon', prop: 'strings', eye: 'button', body: 0 },
    { id: 'b_d013', dungeonId: 'd013', name: '落盤作業長《クラッシュ・ゴーレム》', category: 'golem', level: 6, pal: 1, gear: 'crest', prop: 'shield', eye: 'visor', body: 1 },
    { id: 'b_d014', dungeonId: 'd014', name: '秘宝を抱く欲張り竜《トレジャー・ワイバーン》', category: 'beast', level: 7, pal: 4, gear: 'crown', prop: 'wings', eye: 'sharp', body: 0 },
    { id: 'b_d015', dungeonId: 'd015', name: '絶対零度の氷結魔竜《フロスト・ドラゴン》', category: 'beast', level: 7, pal: 0, gear: 'horns', prop: 'wings', eye: 'glow', body: 0 },
    { id: 'b_d016', dungeonId: 'd016', name: '灼熱溶岩の炎帝《マグマ・タイタン》', category: 'golem', level: 8, pal: 1, gear: 'horns', prop: 'orb', eye: 'sharp', body: 0 },
    { id: 'b_d017', dungeonId: 'd017', name: '謎解き石碑の守護スフィンクス《リドル・スフィンクス》', category: 'beast', level: 8, pal: 4, gear: 'crown', prop: 'book', eye: 'sharp', body: 1 },
    { id: 'b_d018', dungeonId: 'd018', name: '大地を裂く封印魔神《アース・ブレイカー》', category: 'golem', level: 9, pal: 3, gear: 'devil', prop: 'sword', eye: 'sharp', body: 1 },
    { id: 'b_d019', dungeonId: 'd019', name: '深淵の魔竜《アビス・ドラゴン》', category: 'beast', level: 9, pal: 3, gear: 'horns', prop: 'wings', eye: 'sharp', body: 0 },
    { id: 'b_d020', dungeonId: 'd020', name: '地球の裏側の重力魔王《グラビティ・コア》', category: 'mage', level: 10, pal: 3, gear: 'crown', prop: 'orb', eye: 'glow', body: 1 },

    // --- 2. tower (d021〜d040) ---
    { id: 'b_d021', dungeonId: 'd021', name: '古塔の試練騎士《トライアル・ナイト》', category: 'golem', level: 1, pal: 0, gear: 'crest', prop: 'sword', eye: 'visor', body: 1 },
    { id: 'b_d022', dungeonId: 'd022', name: '白亜の天空鳥王《スカイ・フェニックス》', category: 'beast', level: 2, pal: 4, gear: 'halo', prop: 'wings', eye: 'sharp', body: 1 },
    { id: 'b_d023', dungeonId: 'd023', name: '傾く時計塔の歯車王《クロック・ギア》', category: 'golem', level: 2, pal: 4, gear: 'crown', prop: 'orb', eye: 'visor', body: 0 },
    { id: 'b_d024', dungeonId: 'd024', name: '星詠みの大占星術師《アストラル・メイジ》', category: 'mage', level: 3, pal: 0, gear: 'wizard', prop: 'staff', eye: 'glow', body: 1 },
    { id: 'b_d025', dungeonId: 'd025', name: '崩れ遺跡の古代石兵《ルイン・ガーディアン》', category: 'golem', level: 3, pal: 2, gear: 'crest', prop: 'shield', eye: 'visor', body: 0 },
    { id: 'b_d026', dungeonId: 'd026', name: '砂神殿の秘術司祭《サンド・プリースト》', category: 'mage', level: 4, pal: 4, gear: 'crown', prop: 'staff', eye: 'glow', body: 0 },
    { id: 'b_d027', dungeonId: 'd027', name: '黄金ピラミッドのファラオ王《ファラオ・ロード》', category: 'mage', level: 4, pal: 4, gear: 'crown', prop: 'cape', eye: 'sharp', body: 1 },
    { id: 'b_d028', dungeonId: 'd028', name: 'オベリスクの封印巨神《モノリス・キング》', category: 'golem', level: 5, pal: 3, gear: 'halo', prop: 'orb', eye: 'visor', body: 0 },
    { id: 'b_d029', dungeonId: 'd029', name: '避雷針タワーの雷帝《サンダー・ボルト》', category: 'golem', level: 5, pal: 4, gear: 'crest', prop: 'orb', eye: 'sharp', body: 1 },
    { id: 'b_d030', dungeonId: 'd030', name: '風見鶏の嵐魔鳥《テンペスト・コック》', category: 'beast', level: 6, pal: 1, gear: 'crest', prop: 'wings', eye: 'sharp', body: 1 },
    { id: 'b_d031', dungeonId: 'd031', name: '無限螺旋の迷宮魔導士《スパイラル・ウィザード》', category: 'mage', level: 6, pal: 3, gear: 'wizard', prop: 'orb', eye: 'glow', body: 0 },
    { id: 'b_d032', dungeonId: 'd032', name: '月光廃聖堂の蒼き人形姫《ムーン・ドール》', category: 'doll', level: 7, pal: 0, gear: 'halo', prop: 'strings', eye: 'button', body: 0 },
    { id: 'b_d033', dungeonId: 'd033', name: '空中庭園の花園王《エデン・ガーディアン》', category: 'nature', level: 7, pal: 2, gear: 'crown', prop: 'wings', eye: 'cute', body: 0 },
    { id: 'b_d034', dungeonId: 'd034', name: '忘れられた大書庫の司書長《アーカイブ・リッチ》', category: 'mage', level: 7, pal: 3, gear: 'wizard', prop: 'book', eye: 'glasses', body: 1 },
    { id: 'b_d035', dungeonId: 'd035', name: '鏡の間の幻影マリオネット《ミラー・ファントム》', category: 'doll', level: 8, pal: 0, gear: 'crown', prop: 'strings', eye: 'button', body: 0 },
    { id: 'b_d036', dungeonId: 'd036', name: '時を止める大時計魔王《クロノス・ロード》', category: 'golem', level: 8, pal: 4, gear: 'halo', prop: 'sword', eye: 'visor', body: 1 },
    { id: 'b_d037', dungeonId: 'd037', name: '蒼穹監視塔の星翼騎士《スカイ・センチネル》', category: 'golem', level: 9, pal: 0, gear: 'crest', prop: 'wings', eye: 'visor', body: 1 },
    { id: 'b_d038', dungeonId: 'd038', name: '勇者石像の覚醒神《ヘリテージ・ヒーロー》', category: 'golem', level: 9, pal: 4, gear: 'crown', prop: 'sword', eye: 'sharp', body: 1 },
    { id: 'b_d039', dungeonId: 'd039', name: 'バベル頂上の天界竜《セレスティアル・ドラゴン》', category: 'beast', level: 10, pal: 4, gear: 'halo', prop: 'wings', eye: 'sharp', body: 0 },
    { id: 'b_d040', dungeonId: 'd040', name: '終末の鐘を鳴らす大魔導《ドゥーム・ベル》', category: 'mage', level: 10, pal: 1, gear: 'devil', prop: 'staff', eye: 'sharp', body: 1 },

    // --- 3. field (d041〜d060) ---
    { id: 'b_d041', dungeonId: 'd041', name: '迷いの森の古樹王《フォレスト・トレント》', category: 'nature', level: 1, pal: 2, gear: 'sprout', prop: 'staff', eye: 'cute', body: 0 },
    { id: 'b_d042', dungeonId: 'd042', name: '霧湿原の幻影スライム《ミスト・ウーズ》', category: 'slime', level: 2, pal: 0, gear: 'halo', prop: 'orb', eye: 'glow', body: 0 },
    { id: 'b_d043', dungeonId: 'd043', name: 'しゃべる大樹の長老《トーキング・オーク》', category: 'nature', level: 2, pal: 2, gear: 'crown', prop: 'book', eye: 'cute', body: 0 },
    { id: 'b_d044', dungeonId: 'd044', name: 'いたずら妖精女王《フェアリー・クイーン》', category: 'nature', level: 3, pal: 1, gear: 'crown', prop: 'wings', eye: 'cute', body: 1 },
    { id: 'b_d045', dungeonId: 'd045', name: '毒沼の猛毒ヒドラ《ベノム・ハイドラ》', category: 'beast', level: 3, pal: 3, gear: 'horns', prop: 'orb', eye: 'sharp', body: 0 },
    { id: 'b_d046', dungeonId: 'd046', name: '永遠夕暮れの紅鷹王《トワイライト・ホーク》', category: 'beast', level: 4, pal: 1, gear: 'crest', prop: 'wings', eye: 'sharp', body: 1 },
    { id: 'b_d047', dungeonId: 'd047', name: '流星クレーターの星獣《メテオ・ゴーレム》', category: 'golem', level: 4, pal: 3, gear: 'halo', prop: 'orb', eye: 'visor', body: 0 },
    { id: 'b_d048', dungeonId: 'd048', name: '幻オアシスの水精霊《ミラージュ・ウンディーネ》', category: 'slime', level: 5, pal: 0, gear: 'crown', prop: 'orb', eye: 'cute', body: 0 },
    { id: 'b_d049', dungeonId: 'd049', name: '銀世界の吹雪雪女帝《ブリザード・クイーン》', category: 'mage', level: 5, pal: 0, gear: 'crown', prop: 'cape', eye: 'glow', body: 1 },
    { id: 'b_d050', dungeonId: 'd050', name: '雷雲荒野の嵐獅子《ストーム・ライオン》', category: 'beast', level: 6, pal: 4, gear: 'horns', prop: 'cape', eye: 'sharp', body: 1 },
    { id: 'b_d051', dungeonId: 'd051', name: '砂漠の巨大サボテン大王《カクタス・キング》', category: 'nature', level: 6, pal: 2, gear: 'crown', prop: 'sword', eye: 'sharp', body: 0 },
    { id: 'b_d052', dungeonId: 'd052', name: '虹の滝の七色竜《レインボー・サーペント》', category: 'beast', level: 7, pal: 0, gear: 'halo', prop: 'wings', eye: 'cute', body: 0 },
    { id: 'b_d053', dungeonId: 'd053', name: '秘密入り江の海賊船長《パイレーツ・キャプテン》', category: 'beast', level: 7, pal: 1, gear: 'crest', prop: 'sword', eye: 'sharp', body: 1 },
    { id: 'b_d054', dungeonId: 'd054', name: '幽霊船の亡霊提督《ゴースト・アドミラル》', category: 'mage', level: 7, pal: 3, gear: 'crown', prop: 'cape', eye: 'glow', body: 1 },
    { id: 'b_d055', dungeonId: 'd055', name: '深海サンゴのクラーケン王《コーラル・クラーケン》', category: 'slime', level: 8, pal: 1, gear: 'crown', prop: 'orb', eye: 'sharp', body: 1 },
    { id: 'b_d056', dungeonId: 'd056', name: '浮遊島の天空巨鳥《クラウド・ロック》', category: 'beast', level: 8, pal: 0, gear: 'crest', prop: 'wings', eye: 'sharp', body: 1 },
    { id: 'b_d057', dungeonId: 'd057', name: '星空塩湖のミラー精霊王《スターレイク・スピリット》', category: 'nature', level: 9, pal: 0, gear: 'halo', prop: 'orb', eye: 'glow', body: 1 },
    { id: 'b_d058', dungeonId: 'd058', name: '夢と現実の境界人形《ドリーム・ウィーバー》', category: 'doll', level: 9, pal: 3, gear: 'halo', prop: 'strings', eye: 'button', body: 0 },
    { id: 'b_d059', dungeonId: 'd059', name: '次元のほころび魔神《ディメンション・ウォーカー》', category: 'mage', level: 10, pal: 3, gear: 'devil', prop: 'orb', eye: 'sharp', body: 1 },
    { id: 'b_d060', dungeonId: 'd060', name: '異世界ゲートの門番竜《アナザー・ワールド・ロード》', category: 'beast', level: 10, pal: 4, gear: 'crown', prop: 'wings', eye: 'sharp', body: 0 },

    // --- 4. castle (d061〜d080) ---
    { id: 'b_d061', dungeonId: 'd061', name: '秘密基地のゴブリン大将《ゴブリン・ボス》', category: 'beast', level: 1, pal: 2, gear: 'crest', prop: 'sword', eye: 'sharp', body: 1 },
    { id: 'b_d062', dungeonId: 'd062', name: '怪盗団の仮面団長《ファントム・シーフ》', category: 'mage', level: 2, pal: 3, gear: 'wizard', prop: 'cape', eye: 'sharp', body: 0 },
    { id: 'b_d063', dungeonId: 'd063', name: '闇倉庫の宝箱ミミック王《ミミック・キング》', category: 'golem', level: 2, pal: 4, gear: 'crown', prop: 'orb', eye: 'sharp', body: 0 },
    { id: 'b_d064', dungeonId: 'd064', name: '工場長メガ・スライム《ファクトリー・ゼリー》', category: 'slime', level: 3, pal: 0, gear: 'crest', prop: 'shield', eye: 'visor', body: 1 },
    { id: 'b_d065', dungeonId: 'd065', name: '夜食食堂の鉄人シェフ魔人《グルメ・デーモン》', category: 'teacher', level: 3, pal: 1, gear: 'crown', prop: 'sword', eye: 'cute', body: 0 },
    { id: 'b_d066', dungeonId: 'd066', name: '居眠り砦の重装門番《スリーピー・ナイト》', category: 'golem', level: 4, pal: 0, gear: 'crest', prop: 'shield', eye: 'visor', body: 1 },
    { id: 'b_d067', dungeonId: 'd067', name: '大牢獄の鉄鎖看守長《ジェイル・ウォーデン》', category: 'golem', level: 4, pal: 3, gear: 'horns', prop: 'sword', eye: 'visor', body: 0 },
    { id: 'b_d068', dungeonId: 'd068', name: 'からくり屋敷の忍者人形《カラクリ・シノビ》', category: 'doll', level: 5, pal: 1, gear: 'ribbon', prop: 'sword', eye: 'button', body: 1 },
    { id: 'b_d069', dungeonId: 'd069', name: '呪い洋館の紅き花嫁人形《ホーンテッド・ブライド》', category: 'doll', level: 5, pal: 1, gear: 'crown', prop: 'strings', eye: 'button', body: 0 },
    { id: 'b_d070', dungeonId: 'd070', name: '漆黒城門の暗黒騎士《ダーク・ゲートキーパー》', category: 'golem', level: 6, pal: 3, gear: 'horns', prop: 'shield', eye: 'visor', body: 1 },
    { id: 'b_d071', dungeonId: 'd071', name: '大回廊の呪われし黄金鎧《リビング・アーマー》', category: 'golem', level: 6, pal: 4, gear: 'crest', prop: 'sword', eye: 'glow', body: 1 },
    { id: 'b_d072', dungeonId: 'd072', name: '魔法陣ラボの狂気錬金術師《マッド・アルケミスト》', category: 'mage', level: 7, pal: 2, gear: 'wizard', prop: 'orb', eye: 'glasses', body: 0 },
    { id: 'b_d073', dungeonId: 'd073', name: '禁書保管庫の魔導書竜《グリモワ・ワイバーン》', category: 'beast', level: 7, pal: 3, gear: 'crown', prop: 'book', eye: 'glow', body: 0 },
    { id: 'b_d074', dungeonId: 'd074', name: '整備ドックの試作魔導巨兵《プロト・デストロイヤー》', category: 'golem', level: 8, pal: 0, gear: 'crest', prop: 'wings', eye: 'visor', body: 1 },
    { id: 'b_d075', dungeonId: 'd075', name: '魔王軍前線の鬼将軍《ヴァンガード・ジェネラル》', category: 'beast', level: 8, pal: 1, gear: 'horns', prop: 'sword', eye: 'sharp', body: 1 },
    { id: 'b_d076', dungeonId: 'd076', name: '紅蓮近衛の炎槍隊長《クリムゾン・ランサー》', category: 'golem', level: 8, pal: 1, gear: 'crest', prop: 'cape', eye: 'sharp', body: 1 },
    { id: 'b_d077', dungeonId: 'd077', name: '黄金宝物庫の白金竜《プラチナ・ガーディアン》', category: 'beast', level: 9, pal: 4, gear: 'crown', prop: 'wings', eye: 'sharp', body: 0 },
    { id: 'b_d078', dungeonId: 'd078', name: '決戦闘技場の無敗王者《アリーナ・チャンピオン》', category: 'beast', level: 9, pal: 1, gear: 'crown', prop: 'sword', eye: 'sharp', body: 1 },
    { id: 'b_d079', dungeonId: 'd079', name: '赤絨毯の魔王側近四天王《ロイヤル・アークメイジ》', category: 'mage', level: 10, pal: 3, gear: 'devil', prop: 'cape', eye: 'sharp', body: 1 },
    { id: 'b_d080', dungeonId: 'd080', name: '玉座の暗黒大魔王《ダーク・エンペラー》', category: 'beast', level: 10, pal: 3, gear: 'crown', prop: 'wings', eye: 'sharp', body: 0 },

    // --- 5. school (d081〜d100) ---
    { id: 'b_d081', dungeonId: 'd081', name: '一夜漬けの夜更かし悪魔《ミッドナイト・クラマー》', category: 'teacher', level: 1, pal: 3, gear: 'devil', prop: 'book', eye: 'glasses', body: 0 },
    { id: 'b_d082', dungeonId: 'd082', name: '赤点防衛ラインの関所鬼《ボーダー・キーパー》', category: 'teacher', level: 2, pal: 1, gear: 'horns', prop: 'shield', eye: 'glasses', body: 1 },
    { id: 'b_d083', dungeonId: 'd083', name: '居残り補習の鎖教師《アフタースクール・ロード》', category: 'teacher', level: 2, pal: 3, gear: 'devil', prop: 'paper', eye: 'glasses', body: 0 },
    { id: 'b_d084', dungeonId: 'd084', name: 'チョーク嵐の魔界教諭《チョーク・ストーム》', category: 'teacher', level: 3, pal: 0, gear: 'devil', prop: 'chalk', eye: 'glasses', body: 0 },
    { id: 'b_d085', dungeonId: 'd085', name: 'ロッカー迷宮の忘れ物魔人《ロスト・ロッカー》', category: 'golem', level: 3, pal: 0, gear: 'crest', prop: 'book', eye: 'visor', body: 0 },
    { id: 'b_d086', dungeonId: 'd086', name: '呪われ単語帳の深淵精霊《ワードブック・ゴースト》', category: 'doll', level: 4, pal: 3, gear: 'ribbon', prop: 'book', eye: 'button', body: 0 },
    { id: 'b_d087', dungeonId: 'd087', name: '浮遊辞書を操る書庫魔導《ディクショナリー・メイジ》', category: 'mage', level: 4, pal: 0, gear: 'wizard', prop: 'book', eye: 'glasses', body: 1 },
    { id: 'b_d088', dungeonId: 'd088', name: '購買部の焼きそばパン魔人《メモリー・ブレッド》', category: 'slime', level: 5, pal: 4, gear: 'crown', prop: 'paper', eye: 'cute', body: 0 },
    { id: 'b_d089', dungeonId: 'd089', name: '赤ペン大魔王《レッドインク・ロード》', category: 'teacher', level: 5, pal: 1, gear: 'devil', prop: 'chalk', eye: 'glasses', body: 1 },
    { id: 'b_d090', dungeonId: 'd090', name: '自習室の静寂番人《サイレント・プロクター》', category: 'doll', level: 6, pal: 0, gear: 'halo', prop: 'strings', eye: 'button', body: 0 },
    { id: 'b_d091', dungeonId: 'd091', name: '深夜旧校舎の七不思議人形《スクール・ファントム》', category: 'doll', level: 6, pal: 3, gear: 'ribbon', prop: 'strings', eye: 'button', body: 0 },
    { id: 'b_d092', dungeonId: 'd092', name: '迷宮体育館の体育会魔人《ジム・タイタン》', category: 'golem', level: 7, pal: 1, gear: 'crest', prop: 'shield', eye: 'sharp', body: 1 },
    { id: 'b_d093', dungeonId: 'd093', name: '渡り廊下の異界番犬《コリドー・ケルベロス》', category: 'beast', level: 7, pal: 3, gear: 'horns', prop: 'cape', eye: 'sharp', body: 1 },
    { id: 'b_d094', dungeonId: 'd094', name: '魔導黒板の白亜守護神《ブラックボード・ロード》', category: 'golem', level: 8, pal: 2, gear: 'crown', prop: 'chalk', eye: 'visor', body: 0 },
    { id: 'b_d095', dungeonId: 'd095', name: 'カタカナ詠唱の封印騎士《フォニックス・ナイト》', category: 'golem', level: 8, pal: 0, gear: 'crest', prop: 'sword', eye: 'visor', body: 1 },
    { id: 'b_d096', dungeonId: 'd096', name: 'エイゴ聖域の大司祭《スペル・ハイプリースト》', category: 'mage', level: 9, pal: 4, gear: 'halo', prop: 'staff', eye: 'glow', body: 1 },
    { id: 'b_d097', dungeonId: 'd097', name: '黒歴史金庫の封印魔導士《ダーク・クロニクル》', category: 'mage', level: 9, pal: 3, gear: 'devil', prop: 'book', eye: 'sharp', body: 1 },
    { id: 'b_d098', dungeonId: 'd098', name: '右腕がうずく魔導学院長《アビス・ディーン》', category: 'teacher', level: 9, pal: 3, gear: 'crown', prop: 'cape', eye: 'sharp', body: 1 },
    { id: 'b_d099', dungeonId: 'd099', name: '禁呪大聖堂の終焉大賢者《アルティメット・セージ》', category: 'mage', level: 10, pal: 4, gear: 'crown', prop: 'wings', eye: 'glow', body: 1 },
    { id: 'b_d100', dungeonId: 'd100', name: '創造神エイゴ・オメガ《ファイナル・エグザミナー》', category: 'mage', level: 10, pal: 4, gear: 'halo', prop: 'wings', eye: 'sharp', body: 1 },
  ];

  // WebP実画像が存在するボスID一覧（全100ダンジョン専用ボス b_d001〜b_d100 対応完了）
  const WEBP_READY_BOSS_IDS = new Set(BOSS_DEFS.map((def) => def.id));

  const BOSSES = BOSS_DEFS.map((def) => {
    const pal = PALETTES[def.pal % PALETTES.length];
    return {
      id: def.id,
      dungeonId: def.dungeonId,
      name: def.name,
      category: def.category,
      isBoss: true,
      level: def.level,
      image: WEBP_READY_BOSS_IDS.has(def.id) ? `./images/bosses/${def.id}.webp` : null,
      fallbackSvg: buildMonsterSvg(def, pal, true),
    };
  });

  // =========================================================================
  // 連戦（dungeonStreak）＆ ダンジョン雰囲気（dungeonType）重み付け抽選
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

  function computeCategoryWeight(category, dungeonType) {
    if (!dungeonType || !DUNGEON_CATEGORY_AFFINITY[dungeonType]) return 1;
    const aff = DUNGEON_CATEGORY_AFFINITY[dungeonType];
    if (aff.primary.includes(category)) return 3.0;
    if (aff.secondary.includes(category)) return 1.8;
    return 0.35;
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
    if (def.isBoss) {
      return {
        id: def.id,
        dungeonId: def.dungeonId || null,
        name: def.name,
        category: def.category,
        isBoss: true,
        level: def.level,
        paletteId: null,
        image: def.image || null,
        svg: def.fallbackSvg || null,
      };
    }
    const pal =
      PALETTES.find((p) => p.id === paletteId) ||
      PALETTES[Math.floor(Math.random() * PALETTES.length)];
    return {
      id: def.id,
      name: def.name,
      category: def.category,
      isBoss: false,
      level: def.level,
      paletteId: pal.id,
      image: null,
      svg: def.draw(pal),
    };
  }

  function getBossForDungeon(dungeonId) {
    if (!dungeonId) return null;
    const def = BOSSES.find((b) => b.dungeonId === dungeonId || b.id === 'b_' + dungeonId);
    return buildMonsterInstance(def, null);
  }

  function pickMonster(options) {
    const opts = options || {};
    const isBoss = Boolean(opts.isBoss);
    if (isBoss && opts.dungeonId) {
      const fixedBoss = getBossForDungeon(opts.dungeonId);
      if (fixedBoss) return fixedBoss;
    }
    const streak = Math.max(1, Number(opts.dungeonStreak) || 1);
    const dungeonType = opts.dungeonType || null;
    const pool = isBoss ? BOSSES : MOBS;
    const picked = weightedPick(
      pool,
      (m) => computeLevelWeight(m.level, streak) * computeCategoryWeight(m.category, dungeonType)
    );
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
    DUNGEON_CATEGORY_AFFINITY,
    MOBS,
    BOSSES,
    WEBP_READY_BOSS_IDS,
    getTargetLevelRange,
    computeLevelWeight,
    computeCategoryWeight,
    getBossForDungeon,
    pickMonster,
    getMonsterById,
  };
})(window);
