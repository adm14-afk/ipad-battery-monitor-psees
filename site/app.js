(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const DONE_KEY = 'ipadBatt.done.v1';
  const PREF_KEY = 'ipadBatt.pref.v1';
  const REFRESH_MS = 5 * 60 * 1000;
  const STALE_DATA_MIN = 70;
  const APP_VERSION = '1.4.10'; // 改版時同步改 sw.js、version.json、index.html 的 ?v=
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

  // 注入分車頁籤與單車「上排 1-16 / 下排 17-32 強制一字排開」樣式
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

    /* 單車模式：放寬外層容器，讓 16 格完整一字排開 */
    body.single-cart-mode main,
    body.single-cart-mode .wrap,
    body.single-cart-mode .container {
      max-width: 1480px !important;
      width: 96vw !important;
    }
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

    /* 上下二排雙層結構 */
    .sc-two-rows {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .sc-row-box {
      background: #f8fafc;
      padding: 12px;
      border-radius: 14px;
      border: 1px solid #e2e8f0;
    }
    .sc-row-title {
      font-size: 0.9rem; font-weight: 700; color: #475569;
      padding-bottom: 8px; margin-bottom: 10px; border-bottom: 1px dashed #cbd5e1;
      display: flex; justify-content: space-between; align-items: center;
    }
    .sc-scroll-wrap {
      overflow-x: auto;
      padding-bottom: 4px;
    }

    /* 強制一字排開 16 欄 */
    .sc-row-grid {
      display: grid;
      grid-template-columns: repeat(16, minmax(64px, 1fr));
      gap: 6px;
      min-width: 1080px;
    }

    /* 單格卡片 */
    .sc-cell {
      appearance: none; background: #fff; border: 2px solid #e2e8f0;
      border-radius: 10px; padding: 7px 2px 6px; cursor: pointer;
      display: flex; flex-direction: column; align-items: center; gap: 4px;
      transition: transform 0.12s ease, box-shadow 0.12s ease;
      text-align: center; min-width: 0;
    }
    .sc-cell:hover { transform: translateY(-2px); box-shadow: 0 5px 12px rgba(15,23,42,0.08); }
    .sc-cell.flag { border-color: var(--o, var(--low)); background: #fffbeb; }
    .sc-cell.crit { border-color: var(--crit); background: #fef2f2; }
    .sc-cell.stale { opacity: 0.65; border-style: dashed; background: #f1f5f9; }

    .sc-slot-no {
      font-size: 0.8rem; font-weight: 800; color: #334155;
      background: #e2e8f0; padding: 1px 6px; border-radius: 999px;
      line-height: 1.25;
    }
    .sc-cell.crit .sc-slot-no { background: #fecaca; color: #991
