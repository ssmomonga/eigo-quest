/**
 * Eigo Quest — 戦績画面 UI モジュール（4タブ制御・ステータス・日別/順位・図鑑）
 *
 * - ゼロビルド（IIFE + window.EigoBattleRecordUI）
 * - 単方向依存: data/* → EigoStorage / EigoBattleStats / EigoGrading → EigoBattleRecordUI ← app.js
 * - XSS 完全防止（textContent / escapeHtml・インラインイベントハンドラ禁止）
 * - 制約厳守: アイテムレア度非表示 / 次称号必要Lv非表示 / ボス側レベル数値非表示 / 未撃破ボスはWebP通信なし
 */
(function (global) {
  'use strict';

  const DUNGEON_TYPE_LABELS = {
    cave: '洞窟',
    tower: '塔・遺跡',
    field: '森・異界',
    castle: '城塞',
    school: '学校',
  };

  const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'];

  const uiState = {
    activeTab: 'status',
    calYear: 2026,
    calMonth: 1, // 1..12
    selectedDateKey: null,
    rankingMode: 'personal',
    rankingSort: 'floors',
    globalRankingRequestSeq: 0,
    dexMode: 'dungeons',
    dexTypeFilter: 'all',
    dungeonLocked: false,
    initialized: false,
  };

  const RANKING_SORT_LABELS = {
    personal: {
      floors: 'クリア階層数順',
      battles: '連続戦闘数順',
      bosses: 'ボス撃破数順',
      perfects: 'パーフェクト回数順',
      exp: '獲得EXP順',
    },
    global: {
      floors: '累計クリア階層順',
      battles: '累計戦闘数順',
      bosses: 'ボス撃破累計順',
      perfects: 'パーフェクト回数順',
      exp: '累計EXP順',
    },
  };

  let hooks = {
    onRenderQuestionsTab: null,
    renderHeartsHtml: null,
  };

  let els = {};

  function escapeHtml(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad2(n) {
    return n < 10 ? `0${n}` : String(n);
  }

  function defaultRenderHeartsHtml(hp, maxHp) {
    const filledSvg =
      '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>';
    const emptySvg =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>';
    let html = '';
    for (let i = 0; i < maxHp; i += 1) {
      const filled = i < hp;
      html += `<span class="hp-heart ${filled ? 'is-filled' : 'is-empty'}">${filled ? filledSvg : emptySvg}</span>`;
    }
    return html;
  }

  function collectElements() {
    els = {
      tabs: document.getElementById('br-tabs'),
      tabQuestions: document.getElementById('br-tab-questions'),
      dungeonLockBanner: document.getElementById('br-dungeon-lock-banner'),
      questionsLockedNotice: document.getElementById('br-questions-locked-notice'),
      questionsContent: document.getElementById('br-questions-content'),
      resetLevelBtn: document.getElementById('records-reset-level-btn'),
      resetBtn: document.getElementById('records-reset-btn'),
      practiceWeakBtn: document.getElementById('records-practice-weak-btn'),
      panelStatus: document.getElementById('br-panel-status'),
      panelDaily: document.getElementById('br-panel-daily'),
      panelDex: document.getElementById('br-panel-dex'),
      panelQuestions: document.getElementById('br-panel-questions'),

      statusName: document.getElementById('br-status-name'),
      statusLevel: document.getElementById('br-status-level'),
      statusTitle: document.getElementById('br-status-title'),
      statusTotalExp: document.getElementById('br-status-total-exp'),
      statusNextExp: document.getElementById('br-status-next-exp'),
      statusExpFill: document.getElementById('br-status-exp-fill'),
      statusHpHearts: document.getElementById('br-status-hp-hearts'),
      statusHpText: document.getElementById('br-status-hp-text'),
      itemsGrid: document.getElementById('br-items-grid'),
      totalsGrid: document.getElementById('br-totals-grid'),
      summaryAnswered: document.getElementById('br-summary-answered'),
      summaryTotalAccuracy: document.getElementById('br-summary-total-accuracy'),
      summaryAttempted: document.getElementById('br-summary-attempted'),
      summaryRecentAccuracy: document.getElementById('br-summary-recent-accuracy'),
      summaryMastered: document.getElementById('br-summary-mastered'),
      summaryWeak: document.getElementById('br-summary-weak'),
      titlesCount: document.getElementById('br-titles-count'),
      titlesList: document.getElementById('br-titles-list'),

      calPrevBtn: document.getElementById('br-cal-prev-btn'),
      calNextBtn: document.getElementById('br-cal-next-btn'),
      calMonthLabel: document.getElementById('br-cal-month-label'),
      calGrid: document.getElementById('br-cal-grid'),
      calDetailDate: document.getElementById('br-cal-detail-date'),
      calDetailAnswered: document.getElementById('br-cal-detail-answered'),
      calDetailAccuracy: document.getElementById('br-cal-detail-accuracy'),
      calDetailFloors: document.getElementById('br-cal-detail-floors'),
      rankingHeading: document.getElementById('br-ranking-heading'),
      rankingModeGroup: document.getElementById('br-ranking-mode-group'),
      rankingGlobalBar: document.getElementById('br-ranking-global-bar'),
      rankingGlobalStatus: document.getElementById('br-ranking-global-status'),
      rankingRefreshBtn: document.getElementById('br-ranking-refresh-btn'),
      rankingSortGroup: document.getElementById('br-ranking-sort-group'),
      rankingList: document.getElementById('br-ranking-list'),
      rankingOwnCard: document.getElementById('br-ranking-own-card'),

      dexModeGroup: document.getElementById('br-dex-mode-group'),
      dexProgressText: document.getElementById('br-dex-progress-text'),
      dexProgressFill: document.getElementById('br-dex-progress-fill'),
      dexFilterGroup: document.getElementById('br-dex-filter-group'),
      dexGrid: document.getElementById('br-dex-grid'),
    };
  }

  function getTodayJstInfo() {
    const BattleStats = global.EigoBattleStats;
    const key =
      BattleStats && typeof BattleStats.getJstDateKey === 'function'
        ? BattleStats.getJstDateKey(Date.now())
        : new Date().toISOString().slice(0, 10);
    const parts = key.split('-').map(Number);
    return { key, year: parts[0], month: parts[1], day: parts[2] };
  }

  function resetCalendarToToday() {
    const today = getTodayJstInfo();
    uiState.calYear = today.year;
    uiState.calMonth = today.month;
    uiState.selectedDateKey = today.key;
  }

  // =========================================================================
  // Tab 1: Status, Owned Items, Cumulative Totals, Learning Summary, Titles
  // =========================================================================

  function computeLearningSummaryFromHistory() {
    const Storage = global.EigoStorage;
    const Grading = global.EigoGrading;
    const QuestionBank = global.EigoQuestionBank;
    const chapters =
      QuestionBank && typeof QuestionBank.getChapters === 'function'
        ? QuestionBank.getChapters()
        : [];
    if (!Storage || !Grading || chapters.length === 0) {
      return { totalQuestions: 0, attempted: 0, recentAttempts: 0, recentCorrect: 0, mastered: 0, weak: 0 };
    }
    const allQuestions = Grading.buildQuestionPool(
      chapters,
      chapters.map((c) => c.id),
      Grading.PATTERN_ORDER
    );
    let attempted = 0;
    let recentAttempts = 0;
    let recentCorrect = 0;
    let mastered = 0;
    let weak = 0;
    for (let i = 0; i < allQuestions.length; i += 1) {
      const st = Storage.getStats(allQuestions[i].key);
      if (st.attempts > 0) {
        attempted += 1;
        recentAttempts += st.attempts;
        recentCorrect += st.correctCount;
      }
      if (st.status === 'mastered') mastered += 1;
      if (st.isWeak) weak += 1;
    }
    return {
      totalQuestions: allQuestions.length,
      attempted,
      recentAttempts,
      recentCorrect,
      mastered,
      weak,
    };
  }

  function syncToggleGroup(container, dataAttr, dataProp, activeValue, activeClass, ariaAttr) {
    if (!container) return;
    container.querySelectorAll(`[${dataAttr}]`).forEach((btn) => {
      const active = btn.dataset[dataProp] === activeValue;
      btn.classList.toggle(activeClass, active);
      btn.setAttribute(ariaAttr, String(active));
    });
  }

  function renderBasicStatus(Storage, lvInfo) {
    const hp = Storage.getHp();
    const maxHp = Storage.MAX_HP;

    if (els.statusName) els.statusName.textContent = Storage.getDisplayPlayerName();
    if (els.statusLevel) {
      els.statusLevel.textContent = lvInfo.isMax ? `Lv.${lvInfo.level} MAX` : `Lv.${lvInfo.level}`;
    }
    if (els.statusTitle) els.statusTitle.textContent = lvInfo.title;
    if (els.statusTotalExp) els.statusTotalExp.textContent = `累計 ${lvInfo.totalExp} EXP`;
    if (els.statusNextExp) {
      els.statusNextExp.textContent = lvInfo.isMax
        ? '最大レベル到達！'
        : `次のLvまであと ${lvInfo.expToNext} EXP`;
    }
    if (els.statusExpFill) els.statusExpFill.style.width = `${lvInfo.progressPct}%`;
    if (els.statusHpHearts) {
      const renderHearts = hooks.renderHeartsHtml || defaultRenderHeartsHtml;
      els.statusHpHearts.innerHTML = renderHearts(hp, maxHp);
      els.statusHpHearts.classList.toggle('is-low', hp === 1);
    }
    if (els.statusHpText) els.statusHpText.textContent = `${hp} / ${maxHp}`;
  }

  function renderOwnedItems(Storage) {
    if (!els.itemsGrid) return;
    const items = Storage.getItems();
    els.itemsGrid.innerHTML = Storage.ITEM_DEFS.map((def) => {
      const count = items[def.id] || 0;
      const stateCls = count > 0 ? 'is-owned' : 'is-zero';
      return `
        <div class="br-item-card ${stateCls}">
          <span class="br-item-icon" aria-hidden="true">${escapeHtml(def.icon)}</span>
          <div class="br-item-body">
            <div class="br-item-head">
              <span class="br-item-name">${escapeHtml(def.fullName)}</span>
              <span class="br-item-stock">${count} / ${Storage.MAX_ITEM_STOCK}</span>
            </div>
            <div class="br-item-desc">${escapeHtml(def.shortDesc)}</div>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderTotalsAndSummary(totals) {
    if (els.totalsGrid) {
      const cards = [
        { label: 'クリア階層数', value: `${totals.clearedFloors}階層` },
        { label: '戦闘数', value: `${totals.totalBattles}体` },
        { label: '最高連続戦闘数', value: `${totals.bestStreakBattles}体` },
        { label: 'ボス撃破累計数', value: `${totals.bossDefeats}体` },
        { label: 'パーフェクトクリア回数', value: `${totals.perfectClears}回` },
        { label: '力尽きた回数', value: `${totals.defeats}回` },
      ];
      els.totalsGrid.innerHTML = cards
        .map(
          (c) => `
          <div class="br-metric-card">
            <span class="br-metric-label">${escapeHtml(c.label)}</span>
            <strong class="br-metric-value">${escapeHtml(c.value)}</strong>
          </div>
        `
        )
        .join('');
    }

    const summary = computeLearningSummaryFromHistory();
    if (els.summaryAnswered) els.summaryAnswered.textContent = `${totals.totalAnswered}問`;
    if (els.summaryTotalAccuracy) {
      els.summaryTotalAccuracy.textContent =
        totals.totalAnswered > 0 ? `${Math.round((totals.totalCorrect / totals.totalAnswered) * 100)}%` : '—';
    }
    if (els.summaryAttempted) {
      els.summaryAttempted.textContent = `${summary.attempted} / ${summary.totalQuestions}`;
    }
    if (els.summaryRecentAccuracy) {
      els.summaryRecentAccuracy.textContent =
        summary.recentAttempts > 0
          ? `${Math.round((summary.recentCorrect / summary.recentAttempts) * 100)}%`
          : '—';
    }
    if (els.summaryMastered) els.summaryMastered.textContent = `${summary.mastered}問`;
    if (els.summaryWeak) els.summaryWeak.textContent = `${summary.weak}問`;
  }

  function renderUnlockedTitles(Storage, lvInfo, stats) {
    const titles = Array.isArray(Storage.LEVEL_TITLES) ? Storage.LEVEL_TITLES : [];
    const curTitleIdx = Math.min(titles.length - 1, Math.floor(lvInfo.level / 5));
    const maxUnlockedIdx = Math.min(
      titles.length - 1,
      Math.max(stats.unlockedTitleMaxIndex || 0, curTitleIdx)
    );
    if (els.titlesCount) {
      els.titlesCount.textContent = `${maxUnlockedIdx + 1} / ${titles.length}`;
    }
    if (!els.titlesList) return;
    els.titlesList.innerHTML = titles
      .map((titleText, idx) => {
        const unlocked = idx <= maxUnlockedIdx;
        const isCurrent = idx === curTitleIdx;
        const cls = isCurrent ? 'is-current' : unlocked ? 'is-unlocked' : 'is-locked';
        return `
          <li class="br-title-item ${cls}">
            <span class="br-title-main">
              <span aria-hidden="true">${unlocked ? '🏅' : '🔒'}</span>
              <span>${escapeHtml(unlocked ? titleText : '？？？')}</span>
            </span>
            ${isCurrent ? '<span class="br-title-badge">現在</span>' : ''}
          </li>
        `;
      })
      .join('');
  }

  function renderStatusTab() {
    const Storage = global.EigoStorage;
    const BattleStats = global.EigoBattleStats;
    if (!Storage || !BattleStats) return;

    const lvInfo = Storage.getLevelInfo();
    const stats = BattleStats.getState();

    renderBasicStatus(Storage, lvInfo);
    renderOwnedItems(Storage);
    renderTotalsAndSummary(stats.totals);
    renderUnlockedTitles(Storage, lvInfo, stats);
  }

  // =========================================================================
  // Tab 2: JST Daily Calendar & Streak Ranking
  // =========================================================================

  function getActivityLevel(answeredCount) {
    if (answeredCount >= 60) return 4;
    if (answeredCount >= 30) return 3;
    if (answeredCount >= 10) return 2;
    if (answeredCount >= 1) return 1;
    return 0;
  }

  function formatCalendarDetailHeading(dateKey) {
    const m = String(dateKey || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return '—';
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const wd = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
    return `${y}年${mo}月${d}日（${WEEKDAY_LABELS[wd]}）`;
  }

  function renderCalendarDetail(dailyMap) {
    const key = uiState.selectedDateKey || getTodayJstInfo().key;
    const entry = dailyMap && dailyMap[key] ? dailyMap[key] : { a: 0, c: 0, f: 0 };
    if (els.calDetailDate) {
      els.calDetailDate.textContent = formatCalendarDetailHeading(key);
    }
    if (els.calDetailAnswered) {
      els.calDetailAnswered.textContent = `${entry.a}問`;
    }
    if (els.calDetailAccuracy) {
      els.calDetailAccuracy.textContent =
        entry.a > 0 ? `${Math.round((entry.c / entry.a) * 100)}%` : '—';
    }
    if (els.calDetailFloors) {
      els.calDetailFloors.textContent = `${entry.f}階層`;
    }
  }

  function renderCalendar(stats) {
    const today = getTodayJstInfo();
    if (!uiState.selectedDateKey) {
      resetCalendarToToday();
    }
    const year = uiState.calYear;
    const month = uiState.calMonth;

    if (els.calMonthLabel) {
      els.calMonthLabel.textContent = `${year}年${month}月`;
    }
    if (els.calPrevBtn) {
      const isAtMinMonth = year < 2000 || (year === 2000 && month <= 1);
      els.calPrevBtn.disabled = isAtMinMonth;
    }
    if (els.calNextBtn) {
      const isCurrentOrFuture = year > today.year || (year === today.year && month >= today.month);
      els.calNextBtn.disabled = isCurrentOrFuture;
    }

    if (els.calGrid) {
      const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
      const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const cells = [];

      for (let i = 0; i < firstWeekday; i += 1) {
        cells.push('<div class="br-cal-spacer" aria-hidden="true"></div>');
      }

      for (let day = 1; day <= daysInMonth; day += 1) {
        const key = `${year}-${pad2(month)}-${pad2(day)}`;
        const entry = stats.daily[key] || { a: 0, c: 0, f: 0 };
        const lv = getActivityLevel(entry.a);
        const isToday = key === today.key;
        const isSelected = key === uiState.selectedDateKey;
        const cls = [
          'br-cal-cell',
          `is-lv${lv}`,
          isToday ? 'is-today' : '',
          isSelected ? 'is-selected' : '',
        ]
          .filter(Boolean)
          .join(' ');
        const ariaLabel = `${year}年${month}月${day}日 解答${entry.a}問 クリア${entry.f}階層`;
        cells.push(`
          <button
            type="button"
            class="${cls}"
            data-cal-date="${escapeHtml(key)}"
            aria-label="${escapeHtml(ariaLabel)}"
            aria-pressed="${isSelected}"
          >
            <span class="br-cal-day-num">${day}</span>
            <span class="br-cal-day-count">${entry.a > 0 ? `${entry.a}問` : ''}</span>
          </button>
        `);
      }

      els.calGrid.innerHTML = cells.join('');
    }

    renderCalendarDetail(stats.daily);
  }

  function updateRankingHeaderAndSortLabels() {
    const isGlobal = uiState.rankingMode === 'global';
    if (els.rankingHeading) {
      els.rankingHeading.textContent = isGlobal
        ? '🌍 みんなの順位（全プレイヤー・累計戦績 Top 20）'
        : '🔥 連続ダンジョンランキング（歴代ベスト10）';
    }
    syncToggleGroup(
      els.rankingModeGroup,
      'data-rank-mode',
      'rankMode',
      uiState.rankingMode,
      'is-active',
      'aria-selected'
    );
    if (els.rankingSortGroup) {
      const labels = RANKING_SORT_LABELS[isGlobal ? 'global' : 'personal'];
      els.rankingSortGroup.querySelectorAll('[data-rank-sort]').forEach((btn) => {
        const key = btn.dataset.rankSort;
        if (labels[key]) {
          btn.textContent = labels[key];
        }
      });
    }
    syncToggleGroup(
      els.rankingSortGroup,
      'data-rank-sort',
      'rankSort',
      uiState.rankingSort,
      'is-selected',
      'aria-pressed'
    );
    if (els.rankingGlobalBar) {
      els.rankingGlobalBar.hidden = !isGlobal;
    }
    if (!isGlobal && els.rankingOwnCard) {
      els.rankingOwnCard.hidden = true;
      els.rankingOwnCard.innerHTML = '';
    }
  }

  function formatTimeHms(ms) {
    if (!ms || !Number.isFinite(ms)) return '';
    const d = new Date(ms);
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }

  function getGlobalParticipationText() {
    const Storage = global.EigoStorage;
    const CloudSync = global.EigoCloudSync;
    const syncState = CloudSync && typeof CloudSync.getState === 'function' ? CloudSync.getState() : null;
    const signedIn = Boolean(syncState && syncState.signedIn);
    const named = Boolean(Storage && typeof Storage.hasPlayerName === 'function' && Storage.hasPlayerName());
    if (signedIn && named) return '参加中（自動登録）';
    if (signedIn) return '主人公名を設定すると参加できます';
    return 'ゲスト閲覧中（ログイン＆名前設定で参加）';
  }

  function renderGlobalRankingCard(entry, rankNum, isSelf) {
    const medals = ['🥇', '🥈', '🥉'];
    const isOutOfTop = !rankNum || rankNum <= 0;
    const posLabel = isOutOfTop
      ? '圏外（21位以下）'
      : rankNum <= 3
        ? `${medals[rankNum - 1]} ${rankNum}位`
        : `${rankNum}位`;
    const topCls = !isOutOfTop && rankNum <= 3 ? `is-top${rankNum}` : '';
    const selfCls = isSelf ? 'is-self' : '';

    const pills = [
      { key: 'floors', text: `累計クリア ${entry.clearedFloors}階層` },
      { key: 'battles', text: `累計戦闘 ${entry.battles}体` },
      { key: 'bosses', text: `ボス撃破 ${entry.bossDefeats}体` },
      { key: 'perfects', text: `パーフェクト ${entry.perfectClears}回` },
      { key: 'exp', text: `累計 ${entry.exp} EXP` },
    ];

    return `
      <article class="br-rank-card ${topCls} ${selfCls}">
        <div class="br-rank-top">
          <div class="br-rank-pos-group">
            <span class="br-rank-pos">${escapeHtml(posLabel)}</span>
            <span class="br-rank-player-name">${escapeHtml(entry.playerName)}</span>
            ${isSelf ? '<span class="br-rank-self-badge">あなた</span>' : ''}
          </div>
          <div class="br-rank-meta">
            <span class="br-rank-level">Lv.${entry.level}</span>
          </div>
        </div>
        <div class="br-rank-title-text">🏅 ${escapeHtml(entry.title)}</div>
        <div class="br-rank-stats">
          ${pills
            .map(
              (p) =>
                `<span class="br-rank-pill ${uiState.rankingSort === p.key ? 'is-highlight' : ''}">${escapeHtml(p.text)}</span>`
            )
            .join('')}
        </div>
      </article>
    `;
  }

  function renderPersonalRanking() {
    const BattleStats = global.EigoBattleStats;
    if (!BattleStats || !els.rankingList) return;

    const list = BattleStats.getSortedRanking(uiState.rankingSort);
    if (list.length === 0) {
      els.rankingList.innerHTML =
        '<div class="br-empty-state">まだ連続ダンジョン記録がありません。ダンジョンを冒険して街へ帰還すると記録されます。</div>';
      return;
    }

    const medals = ['🥇', '🥈', '🥉'];
    els.rankingList.innerHTML = list
      .map((entry, idx) => {
        const rankNum = idx + 1;
        const posLabel = idx < 3 ? `${medals[idx]} ${rankNum}位` : `${rankNum}位`;
        const topCls = idx < 3 ? `is-top${rankNum}` : '';
        const isKo = entry.endReason === 'ko';
        const reasonCls = isKo ? 'is-ko' : 'is-return';
        const reasonText = isKo ? '💀 力尽き' : '🏠 帰還';
        const dateText = BattleStats.formatJstDate(entry.endedAt);
        const dungeonLabel = entry.lastDungeonName
          ? `${entry.lastDungeonName}${entry.lastFloorLabel ? `（${entry.lastFloorLabel}）` : ''}`
          : 'ダンジョン探索';

        const pills = [
          { key: 'floors', text: `クリア ${entry.clearedFloors}階層` },
          { key: 'battles', text: `連続戦闘 ${entry.battles}体` },
          { key: 'bosses', text: `ボス撃破 ${entry.bossDefeats}体` },
          { key: 'perfects', text: `パーフェクト ${entry.perfectClears}回` },
          { key: 'exp', text: `獲得 +${entry.gainedExp} EXP` },
        ];

        return `
          <article class="br-rank-card ${topCls}">
            <div class="br-rank-top">
              <span class="br-rank-pos">${escapeHtml(posLabel)}</span>
              <div class="br-rank-meta">
                <span>${escapeHtml(dateText)}</span>
                <span class="br-rank-reason ${reasonCls}">${reasonText}</span>
              </div>
            </div>
            <div class="br-rank-dungeon">🗺️ ${escapeHtml(dungeonLabel)}</div>
            <div class="br-rank-stats">
              ${pills
                .map(
                  (p) =>
                    `<span class="br-rank-pill ${uiState.rankingSort === p.key ? 'is-highlight' : ''}">${escapeHtml(p.text)}</span>`
                )
                .join('')}
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderOwnRankingCard(Ranking, hideCard) {
    if (!els.rankingOwnCard) return;
    const ownSummary =
      !hideCard && Ranking && typeof Ranking.getOwnDisplaySummary === 'function'
        ? Ranking.getOwnDisplaySummary()
        : null;
    if (ownSummary) {
      els.rankingOwnCard.innerHTML = `
        <div class="br-ranking-own-label">あなたの現在の記録</div>
        ${renderGlobalRankingCard(ownSummary, null, true)}
      `;
      els.rankingOwnCard.hidden = false;
    } else {
      els.rankingOwnCard.hidden = true;
      els.rankingOwnCard.innerHTML = '';
    }
  }

  function renderGlobalRanking(options) {
    const Ranking = global.EigoRanking;
    const Storage = global.EigoStorage;
    if (!els.rankingList) return;

    const partText = getGlobalParticipationText();
    if (els.rankingGlobalStatus) {
      els.rankingGlobalStatus.textContent = `${partText} ／ 読み込み中…`;
    }

    if (!Ranking || typeof Ranking.fetchRanking !== 'function') {
      els.rankingList.innerHTML =
        '<div class="br-empty-state">みんなの順位は現在利用できません。</div>';
      renderOwnRankingCard(null, true);
      return;
    }

    const reqSeq = uiState.globalRankingRequestSeq + 1;
    uiState.globalRankingRequestSeq = reqSeq;
    const forceRefresh = Boolean(options && options.forceRefresh);
    if (els.rankingRefreshBtn) {
      els.rankingRefreshBtn.disabled = true;
    }
    els.rankingList.innerHTML =
      '<div class="br-empty-state">🌍 みんなの順位を読み込み中…</div>';

    Ranking.fetchRanking(uiState.rankingSort, { forceRefresh }).then((res) => {
      if (reqSeq !== uiState.globalRankingRequestSeq || uiState.rankingMode !== 'global') {
        return;
      }
      if (els.rankingRefreshBtn) {
        els.rankingRefreshBtn.disabled = false;
      }

      const entries = res && Array.isArray(res.entries) ? res.entries : [];
      const timeLabel = res && res.fetchedAt ? `（${formatTimeHms(res.fetchedAt)} 取得）` : '';

      if (!res || !res.ok) {
        const errMsg =
          res && res.reason === 'offline'
            ? 'オフラインのためみんなの順位を取得できません。通信できる場所で「更新」を押してください。'
            : res && res.reason === 'disabled'
              ? 'クラウド機能が未設定のため、みんなの順位を表示できません。'
              : 'みんなの順位の取得に失敗しました。しばらくしてから「更新」を押してください。';

        if (els.rankingGlobalStatus) {
          els.rankingGlobalStatus.textContent = `${partText}${timeLabel} ／ 取得失敗`;
        }
        if (entries.length === 0) {
          els.rankingList.innerHTML = `<div class="br-empty-state br-ranking-error">${escapeHtml(errMsg)}</div>`;
          renderOwnRankingCard(null, true);
          return;
        }
      } else if (els.rankingGlobalStatus) {
        els.rankingGlobalStatus.textContent = `${partText}${timeLabel}`;
      }

      if (entries.length === 0) {
        els.rankingList.innerHTML =
          '<div class="br-empty-state">まだみんなの順位データがありません。Googleログインして冒険しよう！</div>';
        renderOwnRankingCard(Ranking, false);
        return;
      }

      const ownKey = Storage && typeof Storage.getRankingKey === 'function' ? Storage.getRankingKey() : '';
      let foundSelfInTop = false;
      els.rankingList.innerHTML = entries
        .map((entry, idx) => {
          const isSelf = Boolean(ownKey && entry.rankingKey && entry.rankingKey === ownKey);
          if (isSelf) foundSelfInTop = true;
          return renderGlobalRankingCard(entry, idx + 1, isSelf);
        })
        .join('');

      renderOwnRankingCard(Ranking, foundSelfInTop);
    });
  }

  function renderRanking(options) {
    updateRankingHeaderAndSortLabels();
    if (uiState.rankingMode === 'global') {
      renderGlobalRanking(options);
    } else {
      renderPersonalRanking();
    }
  }

  function renderDailyTab() {
    const BattleStats = global.EigoBattleStats;
    if (!BattleStats) return;
    const stats = BattleStats.getState();
    renderCalendar(stats);
    renderRanking();
  }

  // =========================================================================
  // Tab 3: Dungeon & Boss Encyclopedia
  // =========================================================================

  function renderDungeonDex(stats) {
    const dungeonsApi = global.EIGO_QUEST_DUNGEONS;
    const allDungeons = dungeonsApi && Array.isArray(dungeonsApi.DUNGEONS) ? dungeonsApi.DUNGEONS : [];
    const discoveredTotal = allDungeons.filter((d) => Boolean(stats.dungeons[d.id])).length;
    const completeTotal = allDungeons.filter(
      (d) => stats.dungeons[d.id] && stats.dungeons[d.id].maxFloor >= 3
    ).length;

    if (els.dexProgressText) {
      els.dexProgressText.textContent = `踏破 ${discoveredTotal} / ${allDungeons.length}（完全踏破 ${completeTotal}）`;
    }
    if (els.dexProgressFill) {
      const pct = allDungeons.length > 0 ? Math.round((discoveredTotal / allDungeons.length) * 100) : 0;
      els.dexProgressFill.style.width = `${pct}%`;
    }

    const filtered = allDungeons.filter(
      (d) => uiState.dexTypeFilter === 'all' || d.type === uiState.dexTypeFilter
    );
    const BattleStats = global.EigoBattleStats;

    if (!els.dexGrid) return;
    if (filtered.length === 0) {
      els.dexGrid.innerHTML = '<div class="br-empty-state">該当するダンジョンがありません。</div>';
      return;
    }

    els.dexGrid.innerHTML = filtered
      .map((d) => {
        const entry = stats.dungeons[d.id] || null;
        const numText = `#${d.id.replace(/^d/, '')}`;
        const typeLabel = DUNGEON_TYPE_LABELS[d.type] || d.type;

        if (!entry) {
          return `
            <article class="br-dex-card is-locked">
              <div class="br-dex-card-head">
                <span>${escapeHtml(numText)}</span>
                <span class="br-dex-type-tag">${escapeHtml(typeLabel)}</span>
              </div>
              <div class="br-dex-title">？？？</div>
              <div class="br-dex-meta">
                <span>未踏破（1階層クリアで解放）</span>
              </div>
            </article>
          `;
        }

        const isComplete = entry.maxFloor >= 3;
        const floorSeq =
          dungeonsApi && dungeonsApi.FLOOR_SEQUENCES && dungeonsApi.FLOOR_SEQUENCES[d.type]
            ? dungeonsApi.FLOOR_SEQUENCES[d.type]
            : ['1F', '2F', '3F'];
        const reachedLabel = floorSeq[Math.min(floorSeq.length - 1, Math.max(0, entry.maxFloor - 1))];
        const firstDate = BattleStats ? BattleStats.formatJstDateTime(entry.firstAt) : '—';

        return `
          <article class="br-dex-card ${isComplete ? 'is-complete' : ''}">
            <div class="br-dex-card-head">
              <span>${escapeHtml(numText)} ${isComplete ? '👑 完全踏破' : ''}</span>
              <span class="br-dex-type-tag">${escapeHtml(typeLabel)}</span>
            </div>
            <div class="br-dex-title">${escapeHtml(d.name)}</div>
            <div class="br-dex-meta">
              <span>到達：${entry.maxFloor} / 3階層（${escapeHtml(reachedLabel)}） ／ クリア ${entry.clears}回</span>
              <span>初回踏破：${escapeHtml(firstDate)}（Lv.${entry.firstLv}）</span>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderBossDex(stats) {
    const dungeonsApi = global.EIGO_QUEST_DUNGEONS;
    const monstersApi = global.EIGO_QUEST_MONSTERS;
    const allDungeons = dungeonsApi && Array.isArray(dungeonsApi.DUNGEONS) ? dungeonsApi.DUNGEONS : [];
    const allBosses = monstersApi && Array.isArray(monstersApi.BOSSES) ? monstersApi.BOSSES : [];
    const dungeonById = new Map(allDungeons.map((d) => [d.id, d]));

    const discoveredTotal = allBosses.filter((b) => Boolean(stats.bosses[b.id])).length;

    if (els.dexProgressText) {
      els.dexProgressText.textContent = `発見 ${discoveredTotal} / ${allBosses.length}体（ボス撃破累計 ${stats.totals.bossDefeats}体）`;
    }
    if (els.dexProgressFill) {
      const pct = allBosses.length > 0 ? Math.round((discoveredTotal / allBosses.length) * 100) : 0;
      els.dexProgressFill.style.width = `${pct}%`;
    }

    const filtered = allBosses.filter((b) => {
      if (uiState.dexTypeFilter === 'all') return true;
      const dg = dungeonById.get(b.dungeonId);
      return dg && dg.type === uiState.dexTypeFilter;
    });
    const BattleStats = global.EigoBattleStats;

    if (!els.dexGrid) return;
    if (filtered.length === 0) {
      els.dexGrid.innerHTML = '<div class="br-empty-state">該当するボスがいません。</div>';
      return;
    }

    // 注意: モンスター側のレベル数値（boss.level）は仕様により非表示。未撃破ボスは WebP 通信を行わず SVG シルエット表示。
    els.dexGrid.innerHTML = filtered
      .map((boss) => {
        const dg = dungeonById.get(boss.dungeonId);
        const entry = stats.bosses[boss.id] || null;
        const numText = `#${String(boss.dungeonId || boss.id).replace(/^b_/, '').replace(/^d/, '')}`;
        const typeLabel = dg ? DUNGEON_TYPE_LABELS[dg.type] || dg.type : '—';

        if (!entry) {
          return `
            <article class="br-dex-card br-boss-card is-locked">
              <div class="br-dex-card-head">
                <span>${escapeHtml(numText)}</span>
                <span class="br-dex-type-tag">${escapeHtml(typeLabel)}</span>
              </div>
              <div class="br-boss-art is-silhouette" aria-hidden="true">${boss.fallbackSvg || ''}</div>
              <div class="br-dex-title">？？？</div>
              <div class="br-dex-meta">
                <span>未撃破（ボス撃破で解放）</span>
              </div>
            </article>
          `;
        }

        const artHtml = boss.image
          ? `<img src="${escapeHtml(boss.image)}" alt="${escapeHtml(boss.name)}" loading="lazy" decoding="async" data-boss-id="${escapeHtml(boss.id)}" />`
          : boss.fallbackSvg || '';
        const firstDate = BattleStats ? BattleStats.formatJstDateTime(entry.firstAt) : '—';
        const dungeonName = dg ? dg.name : '不明なダンジョン';

        return `
          <article class="br-dex-card br-boss-card">
            <div class="br-dex-card-head">
              <span>${escapeHtml(numText)}</span>
              <span class="br-dex-type-tag">${escapeHtml(typeLabel)}</span>
            </div>
            <div class="br-boss-art">${artHtml}</div>
            <div class="br-dex-title">${escapeHtml(boss.name)}</div>
            <div class="br-dex-meta">
              <span>出現：${escapeHtml(dungeonName)}</span>
              <span>撃破回数：${entry.defeats}回</span>
              <span>初回撃破：${escapeHtml(firstDate)}（Lv.${entry.firstLv}）</span>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderDexTab() {
    const BattleStats = global.EigoBattleStats;
    if (!BattleStats) return;
    const stats = BattleStats.getState();

    syncToggleGroup(els.dexModeGroup, 'data-dex-mode', 'dexMode', uiState.dexMode, 'is-active', 'aria-selected');
    syncToggleGroup(els.dexFilterGroup, 'data-dex-type', 'dexType', uiState.dexTypeFilter, 'is-selected', 'aria-pressed');

    if (uiState.dexMode === 'bosses') {
      renderBossDex(stats);
    } else {
      renderDungeonDex(stats);
    }
  }

  // =========================================================================
  // Tab Switching & Events
  // =========================================================================

  function applyTabVisibility() {
    const panels = {
      status: els.panelStatus,
      daily: els.panelDaily,
      dex: els.panelDex,
      questions: els.panelQuestions,
    };
    Object.keys(panels).forEach((key) => {
      if (panels[key]) {
        panels[key].hidden = uiState.activeTab !== key;
      }
    });
    syncToggleGroup(els.tabs, 'data-br-tab', 'brTab', uiState.activeTab, 'is-active', 'aria-selected');
  }

  function applyDungeonLockUi() {
    const locked = Boolean(uiState.dungeonLocked);
    if (els.tabQuestions) {
      els.tabQuestions.disabled = locked;
      els.tabQuestions.setAttribute('aria-disabled', String(locked));
      els.tabQuestions.classList.toggle('is-locked', locked);
      els.tabQuestions.textContent = locked ? '🔒 問題一覧' : '問題一覧';
      els.tabQuestions.title = locked ? 'ダンジョン攻略中は閲覧できません' : '';
    }
    if (els.dungeonLockBanner) {
      els.dungeonLockBanner.hidden = !locked;
    }
    if (els.questionsLockedNotice) {
      els.questionsLockedNotice.hidden = !locked;
    }
    if (els.questionsContent) {
      els.questionsContent.hidden = locked;
    }
    if (els.resetLevelBtn) {
      els.resetLevelBtn.disabled = locked;
      els.resetLevelBtn.hidden = locked;
    }
    if (els.resetBtn) {
      els.resetBtn.disabled = locked;
      els.resetBtn.hidden = locked;
    }
    if (els.practiceWeakBtn) {
      if (locked) {
        els.practiceWeakBtn.disabled = true;
        els.practiceWeakBtn.hidden = true;
      } else {
        els.practiceWeakBtn.disabled = false;
      }
    }
  }

  function setDungeonLock(locked) {
    uiState.dungeonLocked = Boolean(locked);
    if (uiState.dungeonLocked && uiState.activeTab === 'questions') {
      uiState.activeTab = 'status';
    }
    applyDungeonLockUi();
  }

  function renderActiveTab() {
    if (uiState.dungeonLocked && uiState.activeTab === 'questions') {
      uiState.activeTab = 'status';
    }
    applyDungeonLockUi();
    applyTabVisibility();
    if (uiState.activeTab === 'status') {
      renderStatusTab();
    } else if (uiState.activeTab === 'daily') {
      renderDailyTab();
    } else if (uiState.activeTab === 'dex') {
      renderDexTab();
    } else if (uiState.activeTab === 'questions' && !uiState.dungeonLocked) {
      if (typeof hooks.onRenderQuestionsTab === 'function') {
        hooks.onRenderQuestionsTab();
      }
    }
  }

  function setActiveTab(tabId) {
    const valid = ['status', 'daily', 'dex', 'questions'];
    let next = valid.includes(tabId) ? tabId : 'status';
    if (uiState.dungeonLocked && next === 'questions') {
      next = 'status';
    }
    uiState.activeTab = next;
    renderActiveTab();
  }

  function openDefaultTab(options) {
    if (
      options &&
      typeof options === 'object' &&
      Object.prototype.hasOwnProperty.call(options, 'dungeonLocked')
    ) {
      setDungeonLock(Boolean(options.dungeonLocked));
    } else {
      applyDungeonLockUi();
    }
    resetCalendarToToday();
    uiState.activeTab = 'status';
    renderActiveTab();
  }

  function bindEvents() {
    if (els.tabs) {
      els.tabs.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-br-tab]');
        if (!btn || btn.disabled) return;
        setActiveTab(btn.dataset.brTab);
      });
    }

    if (els.calPrevBtn) {
      els.calPrevBtn.addEventListener('click', () => {
        if (uiState.calYear < 2000 || (uiState.calYear === 2000 && uiState.calMonth <= 1)) {
          return;
        }
        if (uiState.calMonth === 1) {
          uiState.calYear -= 1;
          uiState.calMonth = 12;
        } else {
          uiState.calMonth -= 1;
        }
        renderDailyTab();
      });
    }

    if (els.calNextBtn) {
      els.calNextBtn.addEventListener('click', () => {
        const today = getTodayJstInfo();
        if (
          uiState.calYear > today.year ||
          (uiState.calYear === today.year && uiState.calMonth >= today.month)
        ) {
          return;
        }
        if (uiState.calMonth === 12) {
          uiState.calYear += 1;
          uiState.calMonth = 1;
        } else {
          uiState.calMonth += 1;
        }
        renderDailyTab();
      });
    }

    if (els.calGrid) {
      els.calGrid.addEventListener('click', (e) => {
        const cell = e.target.closest('[data-cal-date]');
        if (!cell) return;
        uiState.selectedDateKey = cell.dataset.calDate;
        renderDailyTab();
      });
    }

    if (els.rankingModeGroup) {
      els.rankingModeGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-rank-mode]');
        if (!btn) return;
        uiState.rankingMode = btn.dataset.rankMode === 'global' ? 'global' : 'personal';
        renderRanking();
      });
    }

    if (els.rankingRefreshBtn) {
      els.rankingRefreshBtn.addEventListener('click', () => {
        if (uiState.rankingMode !== 'global') return;
        renderRanking({ forceRefresh: true });
      });
    }

    if (els.rankingSortGroup) {
      els.rankingSortGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-rank-sort]');
        if (!btn) return;
        uiState.rankingSort = btn.dataset.rankSort;
        renderRanking();
      });
    }

    if (els.dexModeGroup) {
      els.dexModeGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-dex-mode]');
        if (!btn) return;
        uiState.dexMode = btn.dataset.dexMode === 'bosses' ? 'bosses' : 'dungeons';
        renderDexTab();
      });
    }

    if (els.dexFilterGroup) {
      els.dexFilterGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-dex-type]');
        if (!btn) return;
        uiState.dexTypeFilter = btn.dataset.dexType || 'all';
        renderDexTab();
      });
    }

    // キャプチャフェーズ委譲で WebP 読み込み失敗時の SVG フォールバック（インライン onerror 禁止対策）
    if (els.dexGrid) {
      els.dexGrid.addEventListener(
        'error',
        (e) => {
          const target = e.target;
          if (!target || target.tagName !== 'IMG') return;
          const bossId = target.dataset ? target.dataset.bossId : null;
          const artWrap = target.closest('.br-boss-art');
          const monstersApi = global.EIGO_QUEST_MONSTERS;
          if (!artWrap || !bossId || !monstersApi || !Array.isArray(monstersApi.BOSSES)) return;
          const boss = monstersApi.BOSSES.find((b) => b.id === bossId);
          if (boss && boss.fallbackSvg) {
            artWrap.innerHTML = boss.fallbackSvg;
          }
        },
        true
      );
    }
  }

  function setRankingMode(mode) {
    uiState.rankingMode = mode === 'global' ? 'global' : 'personal';
    if (uiState.activeTab === 'daily') {
      renderRanking();
    }
  }

  function init(options) {
    if (options && typeof options === 'object') {
      if (typeof options.onRenderQuestionsTab === 'function') {
        hooks.onRenderQuestionsTab = options.onRenderQuestionsTab;
      }
      if (typeof options.renderHeartsHtml === 'function') {
        hooks.renderHeartsHtml = options.renderHeartsHtml;
      }
    }
    if (uiState.initialized) return;
    collectElements();
    resetCalendarToToday();
    bindEvents();
    uiState.initialized = true;
  }

  global.EigoBattleRecordUI = {
    init,
    openDefaultTab,
    setActiveTab,
    setDungeonLock,
    isDungeonLocked: () => uiState.dungeonLocked,
    renderActiveTab,
    getActiveTab: () => uiState.activeTab,
    setRankingMode,
    getRankingMode: () => uiState.rankingMode,
  };
})(window);
