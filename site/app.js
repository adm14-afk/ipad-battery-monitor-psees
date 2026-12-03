(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const DONE_KEY = 'ipadBatt.done.v1';
  const PREF_KEY = 'ipadBatt.pref.v1';
  const REFRESH_MS = 5 * 60 * 1000;
  const STALE_DATA_MIN = 70;
  const APP_VERSION = '1.4.8'; // 改版時同步改 sw.js、version.json、index.html 的 ?v=
  const FLAG = {
    critical: { t: '電量危險', c: 'var(--crit)' },
    low: { t: '電量偏低', c: 'var(--low)' },
    night: { t: '半夜沒充飽', c: 'var(--night)' },
    persist: { t: '連續低電量', c: 'var(--crit)' },
    stale: { t: '很久沒回報', c: 'var(--stale)' },
  };
  const PROBLEM = ['critical', 'low', 'night', 'persist'];
  let data = null;
  let done = load(DONE_KEY, {});
  const pref = Object.assign({ showTeacher: false, hideDone: false }, load(PREF_KEY, {}));

  // 分車檢視狀態（支援 ?cart=402車 或 ?cart=C1）
  const initCartParam = new URLSearchParams(location.search).get('cart');
  let selectedCart = initCartParam ? initCartParam.trim() : 'ALL';

  // 注入分車頁籤與單車「左右二排」視覺排列樣式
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

    /* 單車模式：極簡雙排對照排版 */
    body.single-cart-mode #tiles,
    body.single-cart-mode .legend,
    body.single-cart-mode section:has(#todoList),
    body.single-cart-mode section:has(#staleList),
    body.single-cart-mode details {
      display: none !important;
    }
    body.single-cart-mode.show-admin-detail section:has(#todoList),
    body.single-cart-mode.show-admin-detail section:has(#staleList) {
      display: block !important;
    }

    .single-cart-board {
      background: #fff; border-radius: 18px; padding: 18px;
      box-shadow: 0 4px 20px rgba(15, 23, 42, 0.06); border: 1px solid #e2e8f0;
    }
    .sc-header {
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center;
      gap: 12px; padding-bottom: 14px; margin-bottom: 16px; border-bottom: 1px solid #e2e8f0;
    }
    .sc-title-group h2 { margin: 0; font-size: 1.45rem; color: #0f172a; display: flex; align-items: center; gap: 8px; }
    .sc-pills { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .sc-pill {
      font-size: 0.82rem; font-weight: 600; padding: 3px 10px; border-radius: 999px;
      background: #f1f5f9; color: #334155;
    }
    .sc-pill.ok { background: #dcfce7; color: #166534; }
    .sc-pill.warn { background: #fef3c7; color: #92400e; }
    .sc-pill.crit { background: #fee2e2; color: #991b1b; }
    .sc-pill.stale { background: #e2e8f0; color: #475569; }
    .sc-toggle-admin {
      appearance: none; border: 1px solid #cbd5e1; background: #f8fafc; color: #475569;
      border-radius: 10px; padding: 6px 12px; font-size: 0.85rem; cursor: pointer;
    }
    .sc-toggle-admin:hover { background: #f1f5f9; color: #0f172a; }

    /* 固定左右「二排」雙欄結構 */
    .sc-two-cols {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
    }
    .sc-col {
      display: flex;
      flex-direction: column;
      gap: 8px;
      background: #f8fafc;
      padding: 10px;
      border-radius: 14px;
      border: 1px solid #e2e8f0;
    }
    .sc-col-title {
      font-size: 0.82rem; font-weight: 700; color: #64748b;
      text-align: center; padding-bottom: 4px; border-bottom: 1px dashed #cbd5e1;
      margin-bottom: 2px;
    }

    /* 單格橫向卡片（適合二排並排顯示） */
    .sc-cell {
      appearance: none; background: #fff; border: 2px solid #e2e8f0;
      border-radius: 12px; padding: 9px 12px; cursor: pointer;
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      transition: transform 0.12s ease, box-shadow 0.12s ease;
      text-align: left; width: 100%;
    }
    .sc-cell:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(15,23,42,0.08); }
    .sc-cell.flag { border-color: var(--o, var(--low)); background: #fffbeb; }
    .sc-cell.crit { border-color: var(--crit); background: #fef2f2; }
    .sc-cell.stale { opacity: 0.65; border-style: dashed; background: #f1f5f9; }

    .sc-left { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .sc-slot-no {
      font-size: 0.92rem; font-weight: 800; color: #334155;
      background: #e2e8f0; padding: 2px 8px; border-radius: 8px;
      min-width: 44px; text-align: center; flex-shrink: 0;
    }
    .sc-cell.crit .sc-slot-no { background: #fecaca; color: #991b1b; }
    .sc-cell.flag .sc-slot-no { background: #fde68a; color: #92400e; }

    /* 電池圖示 */
    .sc-batt-icon {
      width: 44px; height: 20px; border: 2px solid #475569; border-radius: 5px;
      padding: 1.5px; position: relative; background: #fff; display: flex; align-items: center;
      flex-shrink: 0;
    }
    .sc-batt-icon::after {
      content: ''; position: absolute; right: -5px; top: 50%; transform: translateY(-50%);
      width: 3px; height: 8px; background: #475569; border-radius: 0 2px 2px 0;
    }
    .sc-batt-fill {
      height: 100%; width: calc(var(--p, 0) * 1%); background: var(--c, var(--ok));
      border-radius: 2px; transition: width 0.3s ease;
    }

    .sc-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
    .sc-pct {
      font-size: 1.18rem; font-weight: 800; color: #0f172a;
      font-variant-numeric: tabular-nums; min-width: 48px; text-align: right;
    }
    .sc-cell.crit .sc-pct { color: #dc2626; }
    .sc-ago { font-size: 0.74rem; color: #64748b; white-space: nowrap; }
    .sc-badge-tag {
      font-size: 0.72rem; font-weight: 700; color: #fff; background: var(--o, var(--low));
      padding: 2px 6px; border-radius: 5px; white-space: nowrap;
    }

    @media (max-width: 560px) {
      .single-cart-board { padding: 12px; }
      .sc-two-cols { gap: 8px; }
      .sc-col { padding: 6px; gap: 6px; }
      .sc-cell { padding: 7px 8px; gap: 4px; }
      .sc-slot-no { font-size: 0.82rem; padding: 2px 5px; min-width: 34px; }
      .sc-batt-icon { width: 28px; height: 15px; }
      .sc-pct { font-size: 1.02rem; min-width: 40px; }
      .sc-ago { display: none; }
    }
    @media print { .cart-tabs-wrap, .sc-toggle-admin { display: none !important; } }
  `;
  document.head.appendChild(customStyle);

  function load(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 無痕模式 */ } }
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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
    if (cartLabel === 'ALL') {
      url.searchParams.delete('cart');
    } else {
      url.searchParams.set('cart', cartLabel);
    }
    history.replaceState(null, '', url);
    render();
  }

  function activeDevices() {
    if (!data) return [];
    if (selectedCart === 'ALL') return data.devices;
    return data.devices.filter((d) => d.cartLabel === selectedCart);
  }

  function color(d) {
    if (d.flags.includes('stale')) return 'var(--stale)';
    if (d.battery == null) return 'var(--stale)';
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
  function when(iso) {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  }
  const slotNo = (d) => {
    if (d.slot == null) return '—';
    const m = /(?:^|[-_])(\d+)[-_](\d+)$/.exec(d.name || '');
    return m && Number(m[2]) === d.slot ? `${Number(m[1])}-${String(d.slot).padStart(2, '0')}` : String(d.slot).padStart(2, '0');
  };
  const where = (d) => d.kind === 'other' ? d.name : `${d.cartLabel}${d.slot != null ? ` ${slotNo(d)} 號` : ''}`;
  const doneKey = (d) => `${d.id}@${d.reportedAt}`;
  const isDone = (d) => !!done[doneKey(d)];
  const todoColor = (d) => (color(d) === 'var(--ok)' && d.flags.includes('night') ? 'var(--night)' : color(d));
  const batt = (d, c = color(d)) => `<span class="batt" style="--c:${c};--p:${d.battery ?? 0}"><span>${d.battery ?? '?'}%</span></span>`;
  const tags = (d) => d.flags.filter((f) => FLAG[f]).map((f) => `<span class="tag" style="--t:${FLAG[f].c}">${FLAG[f].t}</span>`).join('');

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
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
      render();
    } catch (e) {
      st.className = 'status error';
      $('#statusText').textContent = '讀取資料失敗，稍後會自動再試';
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
      if (tilesEl && tilesEl.parentNode) {
        tilesEl.parentNode.insertBefore(nav, tilesEl);
      }
    }
    const order = data.carts || [];
    const present = new Set(data.devices.map((d) => d.cartLabel));
    const labels = [...order.filter((c) => present.has(c)), ...[...present].filter((c) => !order.includes(c))];

    const countProblem = (list) => list.filter((d) => d.kind === 'student' && !d.flags.includes('stale') && d.flags.some((f) => PROBLEM.includes(f))).length;
    const allBad = countProblem(data.devices);

    const btns = [
      `<button type="button" class="cart-tab ${selectedCart === 'ALL' ? 'active' : ''}" data-cart="ALL">全部車輛${allBad ? `<span class="badge">${allBad}</span>` : ''}</button>`,
      ...labels.map((label) => {
        const list = data.devices.filter((d) => d.cartLabel === label);
        const bad = countProblem(list);
        return `<button type="button" class="cart-tab ${selectedCart === label ? 'active' : ''}" data-cart="${esc(label)}">${esc(label)}${bad ? `<span class="badge">${bad}</span>` : ''}</button>`;
      })
    ];
    nav.innerHTML = btns.join('');
    nav.querySelectorAll('.cart-tab').forEach((btn) => {
      btn.addEventListener('click', () => setCartFilter(btn.dataset.cart));
    });
  }

  function renderStatus() {
    const age = (Date.now() - Date.parse(data.generatedAt)) / 60000;
    $('#status').className = 'status ' + (age < STALE_DATA_MIN ? 'fresh' : 'old');
    $('#statusText').textContent = `資料更新於 ${when(data.generatedAt)}（${ago(data.generatedAt)}）${data.inventoryCommandAt ? `・${ago(data.inventoryCommandAt)}已請平板回報` : ''}${age >= STALE_DATA_MIN ? '・自動更新可能延遲' : ''}`;
  }

  function todoItems() {
    return activeDevices()
      .filter((d) => (d.kind === 'student' || (pref.showTeacher && d.kind === 'teacher')))
      .filter((d) => !d.flags.includes('stale') && d.flags.some((f) => PROBLEM.includes(f)))
      .sort((a, b) => (isDone(a) - isDone(b)) || ((b.flags.includes('critical') || b.flags.includes('persist')) - (a.flags.includes('critical') || a.flags.includes('persist'))) || (a.battery - b.battery));
  }

  function renderTiles() {
    const s = data.summary, th = data.thresholds;
    const lowAll = data.devices.filter((d) => d.battery != null && d.battery < th.low && !d.flags.includes('stale')).length;
    const tiles = [
      { n: s.needCheck, l: '學生機要檢查', sub: '充電車上電量有狀況', c: 'var(--brand)', go: '#todo' },
      { n: data.devices.filter((d) => d.kind === 'student' && d.flags.includes('critical') && !d.flags.includes('stale')).length, l: `學生機低於 ${th.critical}%`, sub: '最優先處理', c: 'var(--crit)', go: '#todo' },
      { n: data.devices.filter((d) => d.flags.includes('night')).length, l: '半夜沒充飽', sub: `${nightRange()} 回報不到 ${th.nightFull}%`, c: 'var(--night)', go: '#todo' },
      { n: lowAll, l: `全校低於 ${th.low}%`, sub: `含老師機・共 ${s.total} 台`, c: 'var(--low)', go: '#carts' },
      { n: s.stale, l: `${staleDays()} 天以上沒回報`, sub: '電量資料已過期', c: 'var(--stale)', go: '#staleList' },
    ];
    $('#tiles').innerHTML = tiles.map((t) => `<button class="tile" data-go="${t.go}" style="--c:${t.c}"><div class="num">${t.n}</div><div class="lbl">${t.l}</div><small>${t.sub}</small></button>`).join('');
    $('#tiles').querySelectorAll('.tile').forEach((b) => b.addEventListener('click', () => document.querySelector(b.dataset.go).scrollIntoView({ behavior: 'smooth', block: 'start' })));
  }

  const staleDays = () => Math.round(data.thresholds.staleHours / 24);
  const nightRange = () => `${(data.thresholds.nightStart || '00:00').replace(/^0(\d):/, '$1:')}–${(data.thresholds.nightEnd || '07:30').replace(/^0(\d):/, '$1:')}`;

  function renderTodo() {
    let items = todoItems();
    if (pref.hideDone) items = items.filter((d) => !isDone(d));
    const scopeHint = selectedCart === 'ALL' ? '' : `${selectedCart} `;
    $('#todoList').innerHTML = items.length ? items.map((d) => `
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

  // 單車「左右二排」雙欄對照排列（左排前半、右排後半，對應實體充電車左右隔層）
  function renderSingleCartView(label, rawList) {
    const list = [...rawList].sort((a, b) => (a.slot ?? 999) - (b.slot ?? 999) || a.name.localeCompare(b.name));
    const th = data.thresholds;
    const okCount = list.filter((d) => !d.flags.includes('stale') && (d.battery ?? 0) >= th.low).length;
    const lowCount = list.filter((d) => !d.flags.includes('stale') && (d.battery ?? 0) >= th.critical && (d.battery ?? 0) < th.low).length;
    const critCount = list.filter((d) => !d.flags.includes('stale') && (d.battery ?? 0) < th.critical).length;
    const staleCount = list.filter((d) => d.flags.includes('stale')).length;
    const isAdminShown = document.body.classList.contains('show-admin-detail');

    const renderCell = (d) => {
      const isStale = d.flags.includes('stale');
      const isCrit = !isStale && (d.battery ?? 0) < th.critical;
      const isFlag = !isStale && d.flags.some((f) => PROBLEM.includes(f));
      const c = color(d);
      const o = d.flags.includes('night') || d.flags.includes('persist') ? 'var(--night)' : c;
      const firstFlag = d.flags.find((f) => FLAG[f] && f !== 'stale');
      const cls = isStale ? 'stale' : (isCrit ? 'crit' : (isFlag ? 'flag' : ''));

      return `<button class="sc-cell ${cls}" style="--c:${c};--p:${d.battery ?? 0};--o:${o}" data-id="${d.id}" type="button" title="${esc(d.name)}：${d.battery ?? '?'}%（${ago(d.reportedAt)}回報）">
        <div class="sc-left">
          <span class="sc-slot-no">${slotNo(d)}</span>
          <div class="sc-batt-icon"><div class="sc-batt-fill"></div></div>
        </div>
        <div class="sc-right">
          ${firstFlag && !isStale ? `<span class="sc-badge-tag">${FLAG[firstFlag].t}</span>` : `<span class="sc-ago">${ago(d.reportedAt)}</span>`}
          <span class="sc-pct">${d.battery ?? '?'}%</span>
        </div>
      </button>`;
    };

    const half = Math.ceil(list.length / 2);
    const leftList = list.slice(0, half);
    const rightList = list.slice(half);
    const leftRange = leftList.length ? `左排（${slotNo(leftList[0])}–${slotNo(leftList[leftList.length - 1])} 號）` : '左排';
    const rightRange = rightList.length ? `右排（${slotNo(rightList[0])}–${slotNo(rightList[rightList.length - 1])} 號）` : '右排';

    $('#carts').innerHTML = `
      <div class="single-cart-board">
        <div class="sc-header">
          <div class="sc-title-group">
            <h2>🛒 ${esc(label)} iPad 電量（共 ${list.length} 台）</h2>
            <div class="sc-pills">
              <span class="sc-pill ok">🟢 ${th.low}% 以上：${okCount} 台</span>
              ${lowCount ? `<span class="sc-pill warn">🟠 ${th.critical}–${th.low - 1}%：${lowCount} 台</span>` : ''}
              ${critCount ? `<span class="sc-pill crit">🔴 低於 ${th.critical}%：${critCount} 台</span>` : ''}
              ${staleCount ? `<span class="sc-pill stale">⚪ 超過 ${staleDays()} 天未回報：${staleCount} 台</span>` : ''}
            </div>
          </div>
          <button type="button" class="sc-toggle-admin" id="toggleAdminDetailBtn">${isAdminShown ? '隱藏巡車勾選清單' : '顯示巡車勾選清單'}</button>
        </div>
        <div class="sc-two-cols">
          <div class="sc-col">
            <div class="sc-col-title">${leftRange}</div>
            ${leftList.map(renderCell).join('')}
          </div>
          <div class="sc-col">
            <div class="sc-col-title">${rightRange}</div>
            ${rightList.map(renderCell).join('')}
          </div>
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
    $('#carts').innerHTML = keys.map((k) => {
      const list = groups.get(k).sort((a, b) => (a.slot ?? 999) - (b.slot ?? 999) || a.name.localeCompare(b.name));
      const bad = list.filter((d) => !d.flags.includes('stale') && d.flags.some((f) => PROBLEM.includes(f))).length;
      const stale = list.filter((d) => d.flags.includes('stale')).length;
      return `<div class="cart"><div class="cart-head"><h3>${esc(k)}</h3>
        <span class="sum">${list.length} 台${bad ? `・<b>${bad} 台要注意</b>` : '・正常'}${stale ? `・${stale} 台沒回報` : ''}</span></div>
        <div class="slots">${list.map((d) => `<button class="slot ${d.flags.includes('stale') ? 'stale' : ''} ${!d.flags.includes('stale') && d.flags.some((f) => PROBLEM.includes(f)) ? 'flag' : ''}"
          style="--c:${color(d)};--p:${d.battery ?? 0};--o:${d.flags.includes('night') || d.flags.includes('persist') ? 'var(--night)' : color(d)}" data-id="${d.id}" type="button" title="${esc(d.name)}：${d.battery ?? '?'}%（${ago(d.reportedAt)}回報）">
          <span class="n">${slotNo(d)}</span><span class="v">${d.battery ?? '?'}</span></button>`).join('')}</div></div>`;
    }).join('');
  }

  function renderStale() {
    const devs = activeDevices();
    const all = devs.filter((d) => d.flags.includes('stale'));
    const scopeHint = selectedCart === 'ALL' ? '全部' : `${selectedCart} `;
    if (!all.length) { $('#staleList').innerHTML = `<div class="empty">${scopeHint}平板 ${staleDays()} 天內都有回報 👍</div>`; return; }
    $('#staleList').innerHTML = cartGroups(devs).map(([label, list]) => {
      const st = list.filter((d) => d.flags.includes('stale'));
      if (!st.length) return '';
      const items = st.map((d) => `<button class="stale-item" data-id="${d.id}" type="button" title="${esc(d.name)}">${d.kind === 'other' ? esc(d.name) : `${slotNo(d)} 號`}<small>${d.battery ?? '?'}%・${ago(d.reportedAt)}</small></button>`).join('');
      return `<div class="cart stale-cart"><div class="cart-head"><h3>${esc(label)}</h3>
        <span class="sum">${st.length} 台沒回報・共 ${list.length} 台</span></div>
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
    if (d.flags.includes('stale')) return `這台超過 ${staleDays()} 天沒回報，電量是舊資料。請找到平板，接上充電線開機並連上 Wi-Fi，回報後就會更新。`;
    if (d.flags.includes('night')) return '這台半夜在充電車上卻沒充飽，最可能是：充電線沒插緊、充電線或接頭壞了、或那一格的插座沒電。可以換一條線試試看。';
    if (d.flags.includes('persist')) return `連續兩次回報都低於 ${data.thresholds.low}% 而且沒有回升，表示它沒有在充電。請檢查充電線是否插好、線材是否損壞。`;
    if (d.flags.includes('critical')) return '電量非常低，下一堂課可能撐不住。如果它現在在充電車上，請確認充電線有插好（螢幕應該會出現充電閃電符號）。';
    if (d.flags.includes('low')) return '電量偏低。如果剛下課才放回車上是正常的；若放回車上好幾個小時還是偏低，就要檢查充電線。';
    return '電量正常 👍';
  }

  function openDetail(id) {
    const d = data.devices.find((x) => x.id === id); if (!d) return;
    $('#detailBody').innerHTML = `
      <h3>${esc(where(d))}</h3>
      <div class="tags" style="margin-top:6px">${tags(d) || '<span class="tag" style="--t:var(--ok)">正常</span>'}</div>
      <dl>
        <dt>目前電量</dt><dd>${batt(d)}</dd>
        <dt>裝置名稱</dt><dd>${esc(d.name)}</dd>
        <dt>Jamf 使用者</dt><dd>${esc(d.user || '—')}</dd>
        <dt>機型</dt><dd>${esc(d.model)}</dd>
        <dt>電量回報時間</dt><dd>${when(d.reportedAt)}（${ago(d.reportedAt)}）</dd>
        <dt>最後連線時間</dt><dd>${when(d.contactAt)}（${ago(d.contactAt)}）</dd>
      </dl>
      <div class="advice">💡 ${advice(d)}</div>
      ${chart(d.history)}`;
    $('#detail').showModal();
  }

  function render() {
    applyConfig(); renderCartTabs(); renderStatus(); renderTiles(); renderTodo(); renderCarts(); renderStale();
  }

  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-id]');
    if (t && !e.target.closest('[data-done]')) openDetail(t.dataset.id);
  });
  document.addEventListener('change', (e) => {
    const id = e.target.dataset?.done; if (!id) return;
    const d = data.devices.find((x) => x.id === id);
    if (e.target.checked) done[doneKey(d)] = Date.now(); else delete done[doneKey(d)];
    save(DONE_KEY, done); renderTodo();
  });
  $('#detail').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
  $('#showTeacher').checked = pref.showTeacher;
  $('#hideDone').checked = pref.hideDone;
  $('#showTeacher').addEventListener('change', (e) => { pref.showTeacher = e.target.checked; save(PREF_KEY, pref); renderTodo(); });
  $('#hideDone').addEventListener('change', (e) => { pref.hideDone = e.target.checked; save(PREF_KEY, pref); renderTodo(); });
  $('#reload').addEventListener('click', () => { fetchData().then(() => data && toast('已重新讀取最新資料')); });
  $('#copyList').addEventListener('click', async () => {
    const items = todoItems().filter((d) => !isDone(d));
    const scopeText = selectedCart === 'ALL' ? '' : `【${selectedCart}】`;
    const text = items.length ? [`${scopeText}iPad 電量待檢查（${when(data.generatedAt)}）`, ...items.map((d) => `・${where(d)}：${d.battery}%（${d.flags.filter((f) => FLAG[f]).map((f) => FLAG[f].t).join('、')}）`)].join('\n') : `${scopeText}目前沒有需要檢查的平板`;
    try { await navigator.clipboard.writeText(text); toast(`已複製 ${items.length} 台的清單，可以貼到 LINE`); } catch { toast('複製失敗，請手動選取'); }
  });

  // ── 列印巡車單 ──────────────────────────────────────────
  const MARK = { critical: '危', low: '低', night: '夜', persist: '續', stale: '久' };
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
      .map((k) => [k, groups.get(k).sort((a, b) => (a.slot ?? 999) - (b.slot ?? 999) || a.name.localeCompare(b.name))]);
  }

  function buildPrintSheet() {
    if (!data) return;
    const th = data.thresholds;
    const devs = activeDevices();
    const school = (data.school && data.school.shortName) || '';
    const scopeLabel = selectedCart === 'ALL' ? '' : `（${selectedCart}）`;
    const now = new Date().toLocaleString('zh-TW', { hour12: false, month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    const todo = devs.filter((d) => d.kind === 'student' && isProblem(d))
      .sort((a, b) => cartIndex(a.cartLabel) - cartIndex(b.cartLabel) || (a.slot ?? 999) - (b.slot ?? 999));
    const legend = `<div class="ps-legend">
      <span><i class="ps-ok"></i>${th.low}% 以上</span><span><i class="ps-low"></i>${th.critical}–${th.low - 1}%</span>
      <span><i class="ps-crit"></i>低於 ${th.critical}%</span><span><i class="ps-stale"></i>${staleDays()} 天以上沒回報</span>
      <span class="ps-key">粗框＋□＝要檢查 危＝低於 ${th.critical}% 低＝低於 ${th.low}% 夜＝半夜沒充飽 續＝連續低電量 久＝很久沒回報</span></div>`;
    const rows = todo.map((d) => `<tr>
      <td class="ps-where">${esc(d.cartLabel)}<b>${slotNo(d)} 號</b></td>
      <td class="ps-num">${d.battery ?? '?'}%</td>
      <td>${d.flags.filter((f) => FLAG[f] && f !== 'stale').map((f) => FLAG[f].t).join('、')}</td>
      <td class="ps-small">${esc(d.name)}<br>${when(d.reportedAt)} 回報</td>
      <td class="ps-checks">□ 換線後會充 □ 換一格會充<br>□ 平板充電孔 □ 其他：＿＿＿＿</td></tr>`).join('');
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

  $('#printSheetBtn').addEventListener('click', () => {
    if (!data) { toast('資料還在讀取，請稍候再試'); return; }
    buildPrintSheet();
    window.print();
  });
  window.addEventListener('beforeprint', buildPrintSheet);

  // ── 新版本通知 ──────────────────────────────────────────
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const RELOAD_KEY = 'ipadBatt.reloadedFor';
  let swReg = null;
  let newVersion = null;
  let wantReload = false;

  function showUpdate(ver) {
    newVersion = ver;
    $('#updateVer').textContent = `v${ver}`;
    $('#updateBar').hidden = false;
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
    } catch { /* 斷線時略過 */ }
  }

  function applyUpdate() {
    $('#updateBar').hidden = true;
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

  $('#updateNow').addEventListener('click', applyUpdate);
  $('#updateLater').addEventListener('click', () => { $('#updateBar').hidden = true; });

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
