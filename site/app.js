(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const DONE_KEY = 'ipadBatt.done.v1';
  const PREF_KEY = 'ipadBatt.pref.v1';
  const REFRESH_MS = 5 * 60 * 1000;
  const STALE_DATA_MIN = 70;
  const APP_VERSION = '1.4.18';
  const FLAG = {
    critical: { t: '電量危險', s: '危', c: 'var(--crit)' },
    low: { t: '電量偏低', s: '偏低', c: 'var(--low)' },
    night: { t: '半夜沒充飽', s: '未充飽', c: 'var(--night)' },
    persist: { t: '連續低電量', s: '未充電', c: 'var(--crit)' },
    moeMissing: { t: '缺教育部描述檔', s: '缺教網', c: '#7c3aed' },
    offline: { t: '超過24時未上網', s: '未上網', c: '#0284c7' },
    stale: { t: '很久沒回報', s: '未回報', c: 'var(--stale)' },
  };
  const PROBLEM = ['critical', 'low', 'night', 'persist', 'moeMissing'];
  let data = null;
  let done = load(DONE_KEY, {});
  const pref = Object.assign({ showTeacher: false, hideDone: false }, load(PREF_KEY, {}));

  const initCartParam = new URLSearchParams(location.search).get('cart');
  let selectedCart = initCartParam ? initCartParam.trim() : 'ALL';

  const customStyle = document.createElement('style');
  customStyle.textContent = `
    .cart-tabs-wrap { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0 18px; align-items: center; }
    .cart-tab {
      appearance: none; border: 1.5px solid #d5dde0; background: #fff; color: #334155;
      border-radius: 999px; padding: 7px 14px; font-size: 0.95rem; font-weight: 600;
      cursor: pointer; display: inline-flex; align-items: center; gap: 6px;
      transition: all 0.15s ease; box-shadow: 0 1px 2px rgba(0,0,0,0.04);
    }
    .cart-tab:hover { border-color: var(--brand, #1f6f5c); color: var(--brand, #1f6f5c); }
    .cart-tab.active {
      background: var(--brand, #1f6f5c); border-color: var(--brand, #1f6f5c); color: #fff;
      box-shadow: 0 2px 6px rgba(31,111,92,0.25);
    }
    .cart-tab .badge {
      background: #ef4444; color: #fff; font-size: 0.75rem; font-weight: 700;
      padding: 1px 6px; border-radius: 999px; line-height: 1.3;
    }
    .cart-tab.active .badge { background: #fff; color: var(--brand, #1f6f5c); }

    body.single-cart-mode .sc-full-width {
      display: block !important;
      width: 100% !important;
      max-width: 1440px !important;
      margin-left: auto !important;
      margin-right: auto !important;
      grid-column: 1 / -1 !important;
    }
    body.single-cart-mode #carts {
      display: block !important;
      width: 100% !important;
      max-width: 100% !important;
    }
    body.single-cart-mode #tiles,
    body.single-cart-mode .legend,
    body.single-cart-mode .sc-hide-sec {
      display: none !important;
    }
    body.single-cart-mode.show-admin-detail .sc-hide-sec {
      display: block !important;
    }

    .single-cart-board {
      background: #fff; border-radius: 16px; padding: 18px;
      box-shadow: 0 4px 20px rgba(15, 23, 42, 0.06); border: 1px solid #e2e8f0;
      width: 100%; box-sizing: border-box;
    }
    .sc-header {
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center;
      gap: 10px; padding-bottom: 14px; margin-bottom: 14px; border-bottom: 1px solid #e2e8f0;
    }
    .sc-title-group h2 { margin: 0; font-size: 1.4rem; color: #0f172a; display: flex; align-items: center; gap: 8px; }
    .sc-pills { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .sc-pill {
      font-size: 0.82rem; font-weight: 600; padding: 3px 10px; border-radius: 999px;
      background: #f1f5f9; color: #334155;
    }
    .sc-pill.ok { background: #dcfce7; color: #166534; }
    .sc-pill.warn { background: #fef3c7; color: #92400e; }
    .sc-pill.crit { background: #fee2e2; color: #991b1b; }
    .sc-pill.offline { background: #e0f2fe; color: #075985; }
    .sc-pill.moe { background: #f3e8ff; color: #6b21a8; }
    .sc-pill.stale { background: #e2e8f0; color: #475569; }
    .sc-toggle-admin {
      appearance: none; border: 1px solid #cbd5e1; background: #f8fafc; color: #475569;
      border-radius: 10px; padding: 6px 12px; font-size: 0.85rem; cursor: pointer;
    }
    .sc-toggle-admin:hover { background: #f1f5f9; color: #0f172a; }

    .sc-two-rows { display: flex; flex-direction: column; gap: 14px; }
    .sc-row-box {
      background: #f8fafc; padding: 12px; border-radius: 12px; border: 1px solid #e2e8f0;
    }
    .sc-row-title {
      font-size: 0.9rem; font-weight: 700; color: #475569;
      padding-bottom: 8px; margin-bottom: 10px; border-bottom: 1px dashed #cbd5e1;
      display: flex; justify-content: space-between; align-items: center;
    }

    /* 電腦與平板：16 格全寬均分一字排開 */
    .sc-row-grid {
      display: grid;
      grid-template-columns: repeat(16, minmax(0, 1fr));
      gap: 6px;
      width: 100%;
    }

    .sc-cell {
      appearance: none; background: #fff; border: 1.5px solid #e2e8f0;
      border-radius: 10px; padding: 8px 2px 6px; cursor: pointer;
      display: flex; flex-direction: column; align-items: center; justify-content: space-between;
      gap: 4px; transition: transform 0.12s ease, box-shadow 0.12s ease;
      text-align: center; min-width: 0;
    }
    .sc-cell:hover { transform: translateY(-2px); box-shadow: 0 5px 12px rgba(15,23,42,0.1); z-index: 2; }
    .sc-cell.flag { border-color: var(--o, var(--low)); background: #fffbeb; }
    .sc-cell.crit { border-color: var(--crit); background: #fef2f2; }
    .sc-cell.moe { border-color: #7c3aed; background: #faf5ff; }
    .sc-cell.offline { border-color: #0284c7; background: #f0f9ff; }
    .sc-cell.stale { opacity: 0.62; border-style: dashed; background: #f1f5f9; }

    .sc-slot-no {
      font-size: 0.8rem; font-weight: 800; color: #334155;
      background: #e2e8f0; padding: 1px 6px; border-radius: 999px;
      line-height: 1.25; white-space: nowrap; max-width: 94%;
      overflow: hidden; text-overflow: ellipsis;
    }
    .sc-cell.crit .sc-slot-no { background: #fecaca; color: #991b1b; }
    .sc-cell.flag .sc-slot-no { background: #fde68a; color: #92400e; }
    .sc-cell.moe .sc-slot-no { background: #e9d5ff; color: #6b21a8; }
    .sc-cell.offline .sc-slot-no { background: #bae6fd; color: #075985; }

    .sc-batt-icon {
      width: 68%; max-width: 42px; min-width: 24px; height: 16px;
      border: 1.5px solid #475569; border-radius: 4px;
      padding: 1.5px; position: relative; background: #fff; display: flex; align-items: center;
    }
    .sc-batt-icon::after {
      content: ''; position: absolute; right: -4px; top: 50%; transform: translateY(-50%);
      width: 2.5px; height: 7px; background: #475569; border-radius: 0 1.5px 1.5px 0;
    }
    .sc-batt-fill {
      height: 100%; width: calc(var(--p, 0) * 1%); background: var(--c, var(--ok));
      border-radius: 2px; transition: width 0.3s ease;
    }

    .sc-pct {
      font-size: 0.98rem; font-weight: 800; color: #0f172a; line-height: 1.1;
      font-variant-numeric: tabular-nums; white-space: nowrap;
    }
    .sc-cell.crit .sc-pct { color: #dc2626; }
    .sc-ago {
      font-size: 0.68rem; color: #64748b; white-space: nowrap; line-height: 1.1;
    }
    .sc-badge-tag {
      font-size: 0.66rem; font-weight: 700; color: #fff; background: var(--o, var(--low));
      padding: 1px 4px; border-radius: 4px; white-space: nowrap; line-height: 1.15;
    }

    /* 手機版（<= 768px）：取消橫向捲軸，自動改為每列 4 格（4x4=16格）一次看完免拉橫條 */
    @media (max-width: 768px) {
      .single-cart-board { padding: 12px; }
      .sc-title-group h2 { font-size: 1.2rem; }
      .sc-row-box { padding: 9px; }
      .sc-row-grid {
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 7px;
        min-width: 0;
      }
      .sc-cell { padding: 8px 4px 7px; gap: 4px; }
      .sc-slot-no { font-size: 0.85rem; padding: 1px 8px; }
      .sc-batt-icon { width: 42px; height: 18px; }
      .sc-pct { font-size: 1.05rem; }
      .sc-ago { font-size: 0.72rem; }
      .sc-badge-tag { font-size: 0.7rem; padding: 1px 5px; }
    }
    @media print {
      .cart-tabs-wrap, .sc-toggle-admin { display: none !important; }
      .sc-row-grid { min-width: 0 !important; }
    }
  `;
  document.head.appendChild(customStyle);

  function load(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } }
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function setupLayoutClasses() {
    let el = $('#carts')?.parentElement;
    while (el && el !== document.body && el !== document.documentElement) {
      el.classList.add('sc-full-width');
      el = el.parentElement;
    }
    ['#todoList', '#staleList'].forEach((sel) => {
      const sec = $(sel)?.closest('section');
      if (sec) sec.classList.add('sc-hide-sec');
    });
    document.querySelectorAll('details').forEach((d) => d.classList.add('sc-hide-sec'));
  }

  function resolveSelectedCart() {
    if (!data || !selectedCart || selectedCart === 'ALL') return 'ALL';
    const order = data.carts || [];
    if (order.includes(selectedCart)) return selectedCart;
    const m = /^C(\d+)$/i.exec(selectedCart);
    if (m) {
      const idx = Number(m[1]) - 1;
      if (order[idx]) return order[idx];
    }
    return data.devices.some((d) => d.cartLabel === selectedCart) ? selectedCart : 'ALL';
  }

  function setCartFilter(cartLabel) {
    selectedCart = cartLabel;
    const url = new URL(location.href);
    if (cartLabel === 'ALL') url.searchParams.delete('cart');
    else url.searchParams.set('cart', cartLabel);
    history.replaceState(null, '', url);
    render();
  }

  function activeDevices() {
    if (!data) return [];
    if (selectedCart === 'ALL') return data.devices;
    return data.devices.filter((d) => d.cartLabel === selectedCart);
  }

  function color(d) {
    if (d.flags.includes('stale') || d.battery == null) return 'var(--stale)';
    if (d.battery < data.thresholds.critical) return 'var(--crit)';
    if (d.battery < data.thresholds.low) return 'var(--low)';
    return 'var(--ok)';
  }
  function ago(iso) {
    if (!iso) return '從未回報';
    const m = Math.max(0, (Date.now() - Date.parse(iso)) / 60000);
    if (m < 1) return '剛剛';
    if (m < 60) return `${Math.round(m)} 分鐘前`;
    if (m < 60 * 24) return `${Math.round(m / 60)} 小時前`;
    const d = Math.round(m / 1440);
    return d < 60 ? `${d} 天前` : `${Math.round(d / 30)} 個月前`;
  }
  function shortAgo(iso) {
    if (!iso) return '未回報';
    const m = Math.max(0, (Date.now() - Date.parse(iso)) / 60000);
    if (m < 1) return '剛剛';
    if (m < 60) return `${Math.round(m)}分`;
    if (m < 60 * 24) return `${Math.round(m / 60)}時`;
    const d = Math.round(m / 1440);
    return d < 60 ? `${d}天` : `${Math.round(d / 30)}月`;
  }
  function when(iso) {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  }

  function realSlot(d) {
    const str = `${d.user || ''} ${d.name || ''}`;
    const tri = /(?:^|[-_\s])C\d+[-_](\d{1,2})[-_]\d+/i.exec(str);
    if (tri) return Number(tri[1]);
    return d.slot;
  }
  const slotNo = (d) => {
    const s = realSlot(d);
    if (s == null) return '—';
    return String(s).padStart(2, '0');
  };
  const where = (d) => d.kind === 'other' ? d.name : `${d.cartLabel}${realSlot(d) != null ? ` ${slotNo(d)} 號` : ''}`;
  const doneKey = (d) => `${d.id}@${d.reportedAt}`;
  const isDone = (d) => !!done[doneKey(d)];
  const todoColor = (d) => {
    if (color(d) === 'var(--ok)') {
      if (d.flags.includes('night')) return 'var(--night)';
      if (d.flags.includes('moeMissing')) return '#7c3aed';
      if (d.flags.includes('offline')) return '#0284c7';
    }
    return color(d);
  };
  const batt = (d, c = color(d)) => `<span class="batt" style="--c:${c};--p:${d.battery ?? 0}"><span>${d.battery ?? '?'}%</span></span>`;
  const tags = (d) => d.flags.filter((f) => FLAG[f]).map((f) => `<span class="tag" style="--t:${FLAG[f].c}">${FLAG[f].t}</span>`).join('');

  function toast(msg) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2200);
  }

  async function fetchData() {
    const st = $('#status');
    try {
      const res = await fetch(`data.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(res.status);
      data = await res.json();
      selectedCart = resolveSelectedCart();
      if (selectedCart !== 'ALL') {
        const welcome = $('#welcome');
        if (welcome && welcome.open) welcome.close();
      }
      const valid = new Set(data.devices.map(doneKey));
      done = Object.fromEntries(Object.entries(done).filter(([k]) => valid.has(k)));
      save(DONE_KEY, done);
      setupLayoutClasses();
      render();
    } catch (e) {
      if (st) st.className = 'status error';
      if ($('#statusText')) $('#statusText').textContent = '讀取資料失敗，稍後會自動再試';
    }
  }

  function applyConfig() {
    const sc = data.school || {}, th = data.thresholds;
    document.querySelectorAll('[data-school]').forEach((el) => { if (sc[el.dataset.school]) el.textContent = sc[el.dataset.school]; });
    if (sc.shortName) document.title = `${selectedCart === 'ALL' ? 'iPad 電量監控站' : `${selectedCart} iPad 電量`}｜${sc.shortName}${sc.team || ''}`;
    const hm = (s) => (s ? s.replace(/^0(\d):/, '$1:') : s);
    const v = { low: th.low, critical: th.critical, lowMinus1: th.low - 1, nightFull: th.nightFull,
      staleDays: Math.round(th.staleHours / 24), nightStart: hm(th.nightStart), nightEnd: hm(th.nightEnd) };
    document.querySelectorAll('[data-t]').forEach((el) => { if (v[el.dataset.t] != null) el.textContent = v[el.dataset.t]; });
    document.body.classList.toggle('single-cart-mode', selectedCart !== 'ALL');
  }

  function renderCartTabs() {
    let nav = $('#cartTabsNav');
    if (!nav) {
      nav = document.createElement('nav');
      nav.id = 'cartTabsNav';
      nav.className = 'cart-tabs-wrap';
      nav.setAttribute('aria-label', '充電車切換');
      const tilesEl = $('#tiles');
      if (tilesEl && tilesEl.parentNode) tilesEl.parentNode.insertBefore(nav, tilesEl);
    }
    const order = data.carts || [];
    const present = new Set(data.devices.map((d) => d.cartLabel));
    const labels = [...order.filter((c) => present.has(c)), ...[...present].filter((c) => !order.includes(c))];
    const countProblem = (list) => list.filter((d) => d.kind === 'student' && !d.flags.includes('stale') && d.flags.some((f) => PROBLEM.includes(f))).length;
    const allBad = countProblem(data.devices);

    nav.innerHTML = [
      `<button type="button" class="cart-tab ${selectedCart === 'ALL' ? 'active' : ''}" data-cart="ALL">全部車輛${allBad ? `<span class="badge">${allBad}</span>` : ''}</button>`,
      ...labels.map((label) => {
        const list = data.devices.filter((d) => d.cartLabel === label);
        const bad = countProblem(list);
        return `<button type="button" class="cart-tab ${selectedCart === label ? 'active' : ''}" data-cart="${esc(label)}">${esc(label)}${bad ? `<span class="badge">${bad}</span>` : ''}</button>`;
      })
    ].join('');
    nav.querySelectorAll('.cart-tab').forEach((btn) => btn.addEventListener('click', () => setCartFilter(btn.dataset.cart)));
  }

  function renderStatus() {
    const st = $('#status'), stText = $('#statusText');
    if (!st || !stText) return;
    const age = (Date.now() - Date.parse(data.generatedAt)) / 60000;
    st.className = 'status ' + (age < STALE_DATA_MIN ? 'fresh' : 'old');
    stText.textContent = `資料更新於 ${when(data.generatedAt)}（${ago(data.generatedAt)}）${data.inventoryCommandAt ? `・${ago(data.inventoryCommandAt)}已請平板回報` : ''}${age >= STALE_DATA_MIN ? '・自動更新可能延遲' : ''}`;
  }

  function todoItems() {
    return activeDevices()
      .filter((d) => (d.kind === 'student' || (pref.showTeacher && d.kind === 'teacher')))
      .filter((d) => !d.flags.includes('stale') && d.flags.some((f) => PROBLEM.includes(f)))
      .sort((a, b) => (isDone(a) - isDone(b)) || ((b.flags.includes('critical') || b.flags.includes('persist')) - (a.flags.includes('critical') || a.flags.includes('persist'))) || (a.battery - b.battery));
  }

  function renderTiles() {
    const tilesEl = $('#tiles');
    if (!tilesEl) return;
    const s = data.summary, th = data.thresholds;
    const offlineHrs = th.offlineHours || 24;
    const lowAll = data.devices.filter((d) => d.battery != null && d.battery < th.low && !d.flags.includes('stale')).length;
    const netIssue = data.devices.filter((d) => d.flags.includes('offline') || d.flags.includes('moeMissing')).length;
    const tiles = [
      { n: s.needCheck, l: '學生機要檢查', sub: '電量或教育部MDM異常', c: 'var(--brand)', go: '#todo' },
      { n: data.devices.filter((d) => d.kind === 'student' && d.flags.includes('critical') && !d.flags.includes('stale')).length, l: `學生機低於 ${th.critical}%`, sub: '最優先處理', c: 'var(--crit)', go: '#todo' },
      { n: data.devices.filter((d) => d.flags.includes('night')).length, l: '半夜沒充飽', sub: `${nightRange()} 回報不到 ${th.nightFull}%`, c: 'var(--night)', go: '#todo' },
      { n: netIssue, l: '未上網 / 教網異常', sub: `逾 ${offlineHrs} 時未連網或缺描述檔`, c: '#0284c7', go: '#staleList' },
      { n: lowAll, l: `全校低於 ${th.low}%`, sub: `含老師機・共 ${s.total} 台`, c: 'var(--low)', go: '#carts' },
      { n: s.stale, l: `${staleDays()} 天以上沒回報`, sub: '電量資料已過期', c: 'var(--stale)', go: '#staleList' },
    ];
    tilesEl.innerHTML = tiles.map((t) => `<button class="tile" data-go="${t.go}" style="--c:${t.c}"><div class="num">${t.n}</div><div class="lbl">${t.l}</div><small>${t.sub}</small></button>`).join('');
    tilesEl.querySelectorAll('.tile').forEach((b) => b.addEventListener('click', () => document.querySelector(b.dataset.go)?.scrollIntoView({ behavior: 'smooth', block: 'start' })));
  }

  const staleDays = () => Math.round(data.thresholds.staleHours / 24);
  const nightRange = () => `${(data.thresholds.nightStart || '00:00').replace(/^0(\d):/, '$1:')}–${(data.thresholds.nightEnd || '07:30').replace(/^0(\d):/, '$1:')}`;

  function renderTodo() {
    const todoEl = $('#todoList');
    if (!todoEl) return;
    let items = todoItems();
    if (pref.hideDone) items = items.filter((d) => !isDone(d));
    const scopeHint = selectedCart === 'ALL' ? '' : `${selectedCart} `;
    todoEl.innerHTML = items.length ? items.map((d) => `
      <div class="todo ${isDone(d) ? 'done' : ''}" style="--c:${todoColor(d)}">
        ${batt(d, todoColor(d))}
        <button class="open" data-id="${d.id}" type="button">
          <div class="where">${esc(where(d))}</div>
          <div class="meta">${esc(d.name)}・${ago(d.reportedAt)}回報${d.trend != null && d.trend !== 0 ? `・比上次${d.trend > 0 ? '多' : '少'} ${Math.abs(d.trend)}%` : ''}</div>
          <div class="tags">${tags(d)}</div>
        </button>
        <label class="done-box"><input type="checkbox" data-done="${d.id}" ${isDone(d) ? 'checked' : ''}>已檢查</label>
      </div>`).join('') : `<div class="empty">🎉 ${scopeHint}目前沒有需要檢查的平板，充電車都很正常！</div>`;
  }

  function renderSingleCartView(label, rawList) {
    const cartsEl = $('#carts');
    if (!cartsEl) return;
    const list = [...rawList].sort((a, b) => (realSlot(a) ?? 999) - (realSlot(b) ?? 999) || a.name.localeCompare(b.name));
    const th = data.thresholds;
    const okCount = list.filter((d) => !d.flags.includes('stale') && (d.battery ?? 0) >= th.low).length;
    const lowCount = list.filter((d) => !d.flags.includes('stale') && (d.battery ?? 0) >= th.critical && (d.battery ?? 0) < th.low).length;
    const critCount = list.filter((d) => !d.flags.includes('stale') && (d.battery ?? 0) < th.critical).length;
    const offlineCount = list.filter((d) => d.flags.includes('offline')).length;
    const moeCount = list.filter((d) => d.flags.includes('moeMissing')).length;
    const staleCount = list.filter((d) => d.flags.includes('stale')).length;
    const isAdminShown = document.body.classList.contains('show-admin-detail');

    const renderCell = (d) => {
      const isStale = d.flags.includes('stale');
      const isCrit = !isStale && (d.battery ?? 0) < th.critical;
      const isMoe = !isStale && d.flags.includes('moeMissing');
      const isOffline = !isStale && d.flags.includes('offline');
      const isFlag = !isStale && d.flags.some((f) => PROBLEM.includes(f));
      const c = color(d);
      const o = d.flags.includes('night') || d.flags.includes('persist')
        ? 'var(--night)'
        : (isMoe ? '#7c3aed' : (isOffline ? '#0284c7' : c));
      const firstFlag = d.flags.find((f) => FLAG[f] && f !== 'stale');
      const cls = isStale ? 'stale' : (isCrit ? 'crit' : (isMoe ? 'moe' : (isOffline ? 'offline' : (isFlag ? 'flag' : ''))));

      return `<button class="sc-cell ${cls}" style="--c:${c};--p:${d.battery ?? 0};--o:${o}" data-id="${d.id}" type="button" title="${esc(d.name)}：${d.battery ?? '?'}%（最後連線：${ago(d.contactAt)}）">
        <span class="sc-slot-no">${slotNo(d)}</span>
        <div class="sc-batt-icon"><div class="sc-batt-fill"></div></div>
        <div class="sc-pct">${d.battery ?? '?'}%</div>
        ${firstFlag && !isStale ? `<span class="sc-badge-tag">${FLAG[firstFlag].s}</span>` : `<span class="sc-ago">${shortAgo(d.contactAt || d.reportedAt)}</span>`}
      </button>`;
    };

    const hasSlot = list.some((d) => realSlot(d) != null);
    const topList = hasSlot ? list.filter((d) => realSlot(d) != null && realSlot(d) <= 16) : list.slice(0, 16);
    const bottomList = hasSlot ? list.filter((d) => realSlot(d) == null || realSlot(d) >= 17) : list.slice(16);

    cartsEl.innerHTML = `
      <div class="single-cart-board">
        <div class="sc-header">
          <div class="sc-title-group">
            <h2>🛒 ${esc(label)} iPad 電量與連網（共 ${list.length} 台）</h2>
            <div class="sc-pills">
              <span class="sc-pill ok">🟢 ${th.low}% 以上：${okCount} 台</span>
              ${lowCount ? `<span class="sc-pill warn">🟠 ${th.critical}–${th.low - 1}%：${lowCount} 台</span>` : ''}
              ${critCount ? `<span class="sc-pill crit">🔴 低於 ${th.critical}%：${critCount} 台</span>` : ''}
              ${offlineCount ? `<span class="sc-pill offline">🌐 逾 ${th.offlineHours || 24} 時未上網：${offlineCount} 台</span>` : ''}
              ${moeCount ? `<span class="sc-pill moe">🟣 缺教育部描述檔：${moeCount} 台</span>` : ''}
              ${staleCount ? `<span class="sc-pill stale">⚪ 超過 ${staleDays()} 天未回報：${staleCount} 台</span>` : ''}
            </div>
          </div>
          <button type="button" class="sc-toggle-admin" id="toggleAdminDetailBtn">${isAdminShown ? '隱藏巡車勾選清單' : '顯示巡車勾選清單'}</button>
        </div>
        <div class="sc-two-rows">
          <div class="sc-row-box">
            <div class="sc-row-title"><span>⬆️ 上排（01–16 號）</span><span>共 ${topList.length} 台</span></div>
            <div class="sc-scroll-wrap">
              <div class="sc-row-grid">${topList.map(renderCell).join('')}</div>
            </div>
          </div>
          ${bottomList.length ? `
          <div class="sc-row-box">
            <div class="sc-row-title"><span>⬇️ 下排（17–32 號）</span><span>共 ${bottomList.length} 台</span></div>
            <div class="sc-scroll-wrap">
              <div class="sc-row-grid">${bottomList.map(renderCell).join('')}</div>
            </div>
          </div>` : ''}
        </div>
      </div>`;

    const toggleBtn = $('#toggleAdminDetailBtn');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        document.body.classList.toggle('show-admin-detail');
        toggleBtn.textContent = document.body.classList.contains('show-admin-detail') ? '隱藏巡車勾選清單' : '顯示巡車勾選清單';
      });
    }
  }

  function renderCarts() {
    const cartsEl = $('#carts');
    if (!cartsEl) return;
    if (selectedCart !== 'ALL') {
      renderSingleCartView(selectedCart, activeDevices());
      return;
    }
    const groups = new Map();
    for (const d of data.devices) {
      const k = d.cartLabel; if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(d);
    }
    const order = data.carts || [];
    const keys = [...groups.keys()].sort((a, b) => (order.indexOf(a) + 99) % 99 - (order.indexOf(b) + 99) % 99);
    cartsEl.innerHTML = keys.map((k) => {
      const list = groups.get(k).sort((a, b) => (realSlot(a) ?? 999) - (realSlot(b) ?? 999) || a.name.localeCompare(b.name));
      const bad = list.filter((d) => !d.flags.includes('stale') && d.flags.some((f) => PROBLEM.includes(f))).length;
      const offline = list.filter((d) => d.flags.includes('offline')).length;
      const stale = list.filter((d) => d.flags.includes('stale')).length;
      return `<div class="cart"><div class="cart-head"><h3>${esc(k)}</h3>
        <span class="sum">${list.length} 台${bad ? `・<b>${bad} 台要注意</b>` : '・正常'}${offline ? `・${offline} 台未上網` : ''}${stale ? `・${stale} 台沒回報` : ''}</span></div>
        <div class="slots">${list.map((d) => {
          const ring = d.flags.includes('night') || d.flags.includes('persist')
            ? 'var(--night)'
            : (d.flags.includes('moeMissing') ? '#7c3aed' : (d.flags.includes('offline') ? '#0284c7' : color(d)));
          const hasOutline = !d.flags.includes('stale') && (d.flags.some((f) => PROBLEM.includes(f)) || d.flags.includes('offline'));
          return `<button class="slot ${d.flags.includes('stale') ? 'stale' : ''} ${hasOutline ? 'flag' : ''}"
            style="--c:${color(d)};--p:${d.battery ?? 0};--o:${ring}" data-id="${d.id}" type="button" title="${esc(d.name)}：${d.battery ?? '?'}%（最後連線：${ago(d.contactAt)}）">
            <span class="n">${slotNo(d)}</span><span class="v">${d.battery ?? '?'}</span></button>`;
        }).join('')}</div></div>`;
    }).join('');
  }

  function renderStale() {
    const staleEl = $('#staleList');
    if (!staleEl) return;
    const devs = activeDevices();
    const isNetOrStale = (d) => d.flags.includes('stale') || d.flags.includes('offline') || d.flags.includes('moeMissing');
    const all = devs.filter(isNetOrStale);
    const scopeHint = selectedCart === 'ALL' ? '全部' : `${selectedCart} `;
    if (!all.length) { staleEl.innerHTML = `<div class="empty">${scopeHint}平板都有正常連網與教育部 MDM 回報 👍</div>`; return; }
    staleEl.innerHTML = cartGroups(devs).map(([label, list]) => {
      const st = list.filter(isNetOrStale);
      if (!st.length) return '';
      const items = st.map((d) => {
        const subTag = d.flags.includes('moeMissing')
          ? '缺教育部描述檔'
          : (d.flags.includes('offline') ? `未上網・${ago(d.contactAt)}` : `未回報・${ago(d.reportedAt)}`);
        return `<button class="stale-item" data-id="${d.id}" type="button" title="${esc(d.name)}">${d.kind === 'other' ? esc(d.name) : `${slotNo(d)} 號`}<small>${d.battery ?? '?'}%・${subTag}</small></button>`;
      }).join('');
      return `<div class="cart stale-cart"><div class="cart-head"><h3>${esc(label)}</h3>
        <span class="sum">${st.length} 台未上網/異常・共 ${list.length} 台</span></div>
        <div class="stale-items">${items}</div></div>`;
    }).join('');
  }

  function chart(hist) {
    if (!hist || hist.length < 2) return '<p class="chart-cap">電量紀錄還不夠多，監控站會從今天開始累積（保留 14 天）。</p>';
    const W = 560, H = 180, P = 28;
    const t0 = Date.parse(hist[0][0]), t1 = Date.parse(hist[hist.length - 1][0]);
    const x = (t) => P + ((Date.parse(t) - t0) / Math.max(1, t1 - t0)) * (W - P * 2);
    const y = (v) => H - P - (v / 100) * (H - P * 2);
    const pts = hist.map(([t, v]) => `${x(t).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="電量變化圖">
      <line x1="${P}" x2="${W - P}" y1="${y(data.thresholds.low)}" y2="${y(data.thresholds.low)}" stroke="#e8890c" stroke-dasharray="4 4"/>
      <text x="${P}" y="${y(data.thresholds.low) - 4}" font-size="11" fill="#e8890c">${data.thresholds.low}%</text>
      <line x1="${P}" x2="${W - P}" y1="${y(0)}" y2="${y(0)}" stroke="#ddd"/>
      <line x1="${P}" x2="${W - P}" y1="${y(100)}" y2="${y(100)}" stroke="#eee"/>
      <polyline points="${pts}" fill="none" stroke="#1f6f5c" stroke-width="2.5" stroke-linejoin="round"/>
      ${hist.map(([t, v]) => `<circle cx="${x(t)}" cy="${y(v)}" r="3.5" fill="#1f6f5c"><title>${when(t)}：${v}%</title></circle>`).join('')}
      <text x="${P}" y="${H - 6}" font-size="11" fill="#777">${when(hist[0][0])}</text>
      <text x="${W - P}" y="${H - 6}" font-size="11" fill="#777" text-anchor="end">${when(hist[hist.length - 1][0])}</text>
    </svg><p class="chart-cap">每個點是平板回報給 Jamf 的電量（最近 14 天）。</p>`;
  }

  function advice(d) {
    if (d.flags.includes('moeMissing')) return '這台有連上校內 Wi-Fi 與 Jamf，但未偵測到教育部 MDM 描述檔，教育部載具管理系統會顯示「未上線」。請檢查描述檔或點開教育部管理 App 同步。';
    if (d.flags.includes('offline')) return `這台已超過 ${data.thresholds.offlineHours || 24} 小時未連上網路（教育部系統也會顯示未上網）。請喚醒平板並確認 Wi-Fi 連線正常。`;
    if (d.flags.includes('stale')) return `這台超過 ${staleDays()} 天沒回報，電量是舊資料。請找到平板，接上充電線開機並連上 Wi-Fi，回報後就會更新。`;
    if (d.flags.includes('night')) return '這台半夜在充電車上卻沒充飽，最可能是：充電線沒插緊、充電線或接頭壞了、或那一格的插座沒電。可以換一條線試試看。';
    if (d.flags.includes('persist')) return `連續兩次回報都低於 ${data.thresholds.low}% 而且沒有回升，表示它沒有在充電。請檢查充電線是否插好、線材是否損壞。`;
    if (d.flags.includes('critical')) return '電量非常低，下一堂課可能撐不住。如果它現在在充電車上，請確認充電線有插好（螢幕應該會出現充電閃電符號）。';
    if (d.flags.includes('low')) return '電量偏低。如果剛下課才放回車上是正常的；若放回車上好幾個小時還是偏低，就要檢查充電線。';
    return '電量與連網狀態皆正常 👍';
  }

  function openDetail(id) {
    const d = data.devices.find((x) => x.id === id);
    const body = $('#detailBody'), dlg = $('#detail');
    if (!d || !body || !dlg) return;
    const moeStatus = d.moeProfile === true ? '✅ 已安裝' : (d.moeProfile === false ? '⚠️ 未偵測到' : '—');
    body.innerHTML = `
      <h3>${esc(where(d))}</h3>
      <div class="tags" style="margin-top:6px">${tags(d) || '<span class="tag" style="--t:var(--ok)">正常</span>'}</div>
      <dl>
        <dt>目前電量</dt><dd>${batt(d)}</dd>
        <dt>裝置名稱</dt><dd>${esc(d.name)}</dd>
        <dt>Jamf 使用者</dt><dd>${esc(d.user || '—')}</dd>
        <dt>機型</dt><dd>${esc(d.model)}</dd>
        <dt>教育部 MDM 描述檔</dt><dd>${moeStatus}</dd>
        <dt>電量回報時間</dt><dd>${when(d.reportedAt)}（${ago(d.reportedAt)}）</dd>
        <dt>最後連線時間</dt><dd>${when(d.contactAt)}（${ago(d.contactAt)}）</dd>
      </dl>
      <div class="advice">💡 ${advice(d)}</div>
      ${chart(d.history)}`;
    dlg.showModal();
  }

  function render() {
    applyConfig(); renderCartTabs(); renderStatus(); renderTiles(); renderTodo(); renderCarts(); renderStale();
  }

  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-id]');
    if (t && !e.target.closest('[data-done]')) openDetail(t.dataset.id);
  });
  document.addEventListener('change', (e) => {
    const id = e.target.dataset?.done; if (!id || !data) return;
    const d = data.devices.find((x) => x.id === id);
    if (!d) return;
    if (e.target.checked) done[doneKey(d)] = Date.now(); else delete done[doneKey(d)];
    save(DONE_KEY, done); renderTodo();
  });
  $('#detail')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
  if ($('#showTeacher')) {
    $('#showTeacher').checked = pref.showTeacher;
    $('#showTeacher').addEventListener('change', (e) => { pref.showTeacher = e.target.checked; save(PREF_KEY, pref); renderTodo(); });
  }
  if ($('#hideDone')) {
    $('#hideDone').checked = pref.hideDone;
    $('#hideDone').addEventListener('change', (e) => { pref.hideDone = e.target.checked; save(PREF_KEY, pref); renderTodo(); });
  }
  $('#reload')?.addEventListener('click', () => { fetchData().then(() => data && toast('已重新讀取最新資料')); });
  $('#copyList')?.addEventListener('click', async () => {
    if (!data) return;
    const items = todoItems().filter((d) => !isDone(d));
    const scopeText = selectedCart === 'ALL' ? '' : `【${selectedCart}】`;
    const text = items.length ? [`${scopeText}iPad 電量與連網待檢查（${when(data.generatedAt)}）`, ...items.map((d) => `・${where(d)}：${d.battery}%（${d.flags.filter((f) => FLAG[f]).map((f) => FLAG[f].t).join('、')}）`)].join('\n') : `${scopeText}目前沒有需要檢查的平板`;
    try { await navigator.clipboard.writeText(text); toast(`已複製 ${items.length} 台的清單，可以貼到 LINE`); } catch { toast('複製失敗，請手動選取'); }
  });

  const MARK = { critical: '危', low: '低', night: '夜', persist: '續', moeMissing: '教', offline: '網', stale: '久' };
  const isProblem = (d) => !d.flags.includes('stale') && d.flags.some((f) => PROBLEM.includes(f));
  const marks = (d) => (d.flags.includes('stale') ? ['stale'] : d.flags.filter((f) => MARK[f])).map((f) => MARK[f]).join('');
  const cartIndex = (label) => { const i = (data.carts || []).indexOf(label); return i < 0 ? 999 : i; };

  function cartGroups(sourceDevices = activeDevices()) {
    const groups = new Map();
    for (const d of sourceDevices) {
      if (!groups.has(d.cartLabel)) groups.set(d.cartLabel, []);
      groups.get(d.cartLabel).push(d);
    }
    return [...groups.keys()]
      .sort((a, b) => cartIndex(a) - cartIndex(b))
      .map((k) => [k, groups.get(k).sort((a, b) => (realSlot(a) ?? 999) - (realSlot(b) ?? 999) || a.name.localeCompare(b.name))]);
  }

  function buildPrintSheet() {
    if (!data || !$('#printSheet')) return;
    const th = data.thresholds;
    const devs = activeDevices();
    const school = (data.school && data.school.shortName) || '';
    const scopeLabel = selectedCart === 'ALL' ? '' : `（${selectedCart}）`;
    const now = new Date().toLocaleString('zh-TW', { hour12: false, month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    const todo = devs.filter((d) => d.kind === 'student' && isProblem(d))
      .sort((a, b) => cartIndex(a.cartLabel) - cartIndex(b.cartLabel) || (realSlot(a) ?? 999) - (realSlot(b) ?? 999));
    const legend = `<div class="ps-legend">
      <span><i class="ps-ok"></i>${th.low}% 以上</span><span><i class="ps-low"></i>${th.critical}–${th.low - 1}%</span>
      <span><i class="ps-crit"></i>低於 ${th.critical}%</span><span><i class="ps-stale"></i>${staleDays()} 天以上沒回報</span>
      <span class="ps-key">粗框＋□＝要檢查 危＝低於 ${th.critical}% 低＝低於 ${th.low}% 夜＝半夜沒充飽 續＝連續低電量 教＝缺教育部描述檔 網＝逾24時未上網 久＝很久沒回報</span></div>`;
    const rows = todo.map((d) => `<tr>
      <td class="ps-where">${esc(d.cartLabel)}<b>${slotNo(d)} 號</b></td>
      <td class="ps-num">${d.battery ?? '?'}%</td>
      <td>${d.flags.filter((f) => FLAG[f] && f !== 'stale').map((f) => FLAG[f].t).join('、')}</td>
      <td class="ps-small">${esc(d.name)}<br>${when(d.reportedAt)} 回報</td>
      <td class="ps-checks">□ 換線後會充 □ 換一格會充<br>□ 重連Wi-Fi/同步教網 □ 其他：＿＿＿＿</td></tr>`).join('');
    const carts = cartGroups(devs).map(([label, list]) => {
      const bad = list.filter(isProblem).length;
      const stale = list.filter((d) => d.flags.includes('stale')).length;
      const cells = list.map((d) => {
        let cls;
        if (d.flags.includes('stale')) cls = 'stale';
        else if (d.flags.includes('critical')) cls = 'crit';
        else if ((d.battery ?? 0) < th.low) cls = 'low';
        else cls = 'ok';
        if (isProblem(d)) cls += ' flag';
        return `<div class="ps-slot ${cls}"><span class="n">${slotNo(d)}</span><span class="v">${d.battery ?? '?'}%</span><span class="m">${marks(d) || '&nbsp;'}</span>${isProblem(d) ? '<span class="box">□</span>' : ''}</div>`;
      }).join('');
      return `<section class="ps-cart"><h3>${esc(label)}<small>${list.length} 台${bad ? `・要檢查 ${bad} 台` : '・正常'}${stale ? `・沒回報 ${stale} 台` : ''}</small></h3><div class="ps-grid">${cells}</div></section>`;
    }).join('');
    const staleCount = devs.filter((d) => d.kind === 'student' && d.flags.includes('stale')).length;
    $('#printSheet').innerHTML = `
      <header class="ps-head"><h1>🔌 iPad 充電車巡車單${esc(scopeLabel)}</h1>
        <p>${esc(school)}・資料時間 ${when(data.generatedAt)}・列印時間 ${now}・學生機要檢查 ${todo.length} 台</p></header>
      ${legend}
      <h2>一、今天要去檢查的平板（${todo.length} 台）</h2>
      ${todo.length ? `<table class="ps-table"><thead><tr><th>車／號碼</th><th>電量</th><th>問題</th><th>裝置名稱／回報時間</th><th>現場檢查結果</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="ps-empty">目前沒有需要檢查的平板 🎉</p>'}
      ${staleCount ? `<p class="ps-note">另有 ${staleCount} 台學生機 ${staleDays()} 天以上沒回報（可能沒開機、沒連上 Wi-Fi 或不在車上），格子圖中以「久」與虛線框標示，可以順便確認。</p>` : ''}
      <h2 class="ps-break">二、各充電車格子圖（號碼＝平板編號）</h2>
      ${legend}
      <div class="ps-carts">${carts}</div>
      <p class="ps-foot">印出後電量仍會變動，以現場平板右上角的電量為準；修好的平板當晚充飽後，網頁上的標記會自動消失。</p>`;
  }

  $('#printSheetBtn')?.addEventListener('click', () => {
    if (!data) { toast('資料還在讀取，請稍候再試'); return; }
    buildPrintSheet();
    window.print();
  });
  window.addEventListener('beforeprint', buildPrintSheet);

  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const RELOAD_KEY = 'ipadBatt.reloadedFor';
  let swReg = null;
  let newVersion = null;
  let wantReload = false;

  function showUpdate(ver) {
    newVersion = ver;
    if ($('#updateVer')) $('#updateVer').textContent = `v${ver}`;
    if ($('#updateBar')) $('#updateBar').hidden = false;
  }

  async function checkVersion() {
    try {
      const res = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const { version } = await res.json();
      if (!version || version === APP_VERSION) {
        sessionStorage.removeItem(RELOAD_KEY);
        return;
      }
      if (swReg) swReg.update().catch(() => {});
      showUpdate(version);
    } catch { }
  }

  function applyUpdate() {
    if ($('#updateBar')) $('#updateBar').hidden = true;
    const waiting = swReg && swReg.waiting;
    const already = sessionStorage.getItem(RELOAD_KEY) === newVersion;
    sessionStorage.setItem(RELOAD_KEY, newVersion || '');
    if (waiting && !already) {
      wantReload = true;
      waiting.postMessage({ type: 'SKIP_WAITING' });
      setTimeout(() => location.reload(), 3000);
    } else if (already) {
      location.replace(`${location.pathname}?v=${encodeURIComponent(newVersion)}`);
    } else {
      location.reload();
    }
  }

  $('#updateNow')?.addEventListener('click', applyUpdate);
  $('#updateLater')?.addEventListener('click', () => { if ($('#updateBar')) $('#updateBar').hidden = true; });

  if ('serviceWorker' in navigator) {
    if (isLocal) {
      navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister()));
    } else {
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (wantReload) location.reload(); });
      navigator.serviceWorker.register('sw.js').then((reg) => {
        swReg = reg;
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) checkVersion();
          });
        });
      }).catch(() => {});
    }
  }

  fetchData();
  checkVersion();
  setInterval(fetchData, REFRESH_MS);
  setInterval(checkVersion, REFRESH_MS);
  setInterval(() => data && renderStatus(), 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { fetchData(); checkVersion(); } });
})();
