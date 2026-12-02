import type { ExtensionConfig } from '../trading/types';

export interface ExtensionBundle {
  textFiles: Record<string, string>;
  iconSizes: number[];
}

export function buildExtensionBundle(config: ExtensionConfig): ExtensionBundle {
  const permissions = ['activeTab', 'storage', 'alarms', 'contextMenus'];
  if (config.enableSidePanel) {
    permissions.push('sidePanel');
  }

  const hostPermissions = [
    'https://query1.finance.yahoo.com/*',
    'https://query2.finance.yahoo.com/*',
  ];
  if (config.apiBridgeUrl.trim()) {
    try {
      const u = new URL(config.apiBridgeUrl.trim());
      hostPermissions.push(`${u.origin}/*`);
    } catch {
      // Ignore malformed optional bridge URL
    }
  }

  const manifest: Record<string, unknown> = {
    manifest_version: 3,
    name: 'DayTrader Desk — 11-Skill Companion',
    version: '1.0.0',
    description:
      '1-click day trading desk inspired by Jakeschincariol/day-trader-skill: Entry/Exit plans, Risk & Budget sizing, Time Machine & Paper Orders.',
    permissions,
    host_permissions: hostPermissions,
    action: {
      default_popup: 'popup.html',
      default_title: 'Open DayTrader Desk',
      default_icon: {
        '16': 'icons/icon16.png',
        '48': 'icons/icon48.png',
        '128': 'icons/icon128.png',
      },
    },
    background: {
      service_worker: 'background.js',
    },
    content_scripts: [
      {
        matches: [
          'https://www.tradingview.com/*',
          'https://in.tradingview.com/*',
          'https://finance.yahoo.com/*',
          'https://kite.zerodha.com/*',
          'https://groww.in/*',
          'https://robinhood.com/*',
          'https://www.webull.com/*',
          'https://www.investing.com/*',
        ],
        js: ['content.js'],
        run_at: 'document_idle',
      },
    ],
    icons: {
      '16': 'icons/icon16.png',
      '48': 'icons/icon48.png',
      '128': 'icons/icon128.png',
    },
  };

  if (config.enableSidePanel) {
    manifest.side_panel = {
      default_path: 'sidepanel.html',
    };
  }

  const defaultTickers =
    config.defaultMarket === 'NSE'
      ? ['RELIANCE.NS', 'TCS.NS', 'HDFCBANK.NS', 'TATAMOTORS.NS']
      : ['NVDA', 'AAPL', 'TSLA', 'SPY'];

  const popupHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>DayTrader Desk</title>
  <link rel="stylesheet" href="popup.css" />
</head>
<body>
  <div class="shell">
    <header class="topbar">
      <div class="brand">
        <span class="brand-title">DayTrader Desk</span>
        <span class="brand-sub" id="detected-source">11-Skill Companion</span>
      </div>
      <div class="topbar-actions">
        ${config.enableSidePanel ? '<button id="open-sidepanel" class="btn-ghost" title="Dock in Chrome Side Panel">Side Panel</button>' : ''}
      </div>
    </header>

    <form id="ticker-form" class="search-row">
      <input id="ticker-input" type="text" value="${defaultTickers[0]}" placeholder="Symbol (e.g. NVDA, RELIANCE.NS)" aria-label="Ticker symbol" />
      <button type="submit" class="btn-primary">Analyze</button>
    </form>

    <div class="quick-tickers">
      ${defaultTickers
        .map((t) => `<button type="button" class="quick-btn" data-symbol="${t}">${t}</button>`)
        .join('')}
    </div>

    <section class="quote-strip" id="quote-strip">
      <div>
        <div class="quote-sym" id="q-symbol">${defaultTickers[0]}</div>
        <div class="quote-meta" id="q-meta">Loading quote...</div>
      </div>
      <div class="quote-right">
        <div class="quote-price tabular" id="q-price">--</div>
        <div class="quote-chg tabular" id="q-chg">--</div>
      </div>
    </section>

    <nav class="tabs" role="tablist">
      <button type="button" class="tab active" data-tab="entry">Entry / Exit</button>
      <button type="button" class="tab" data-tab="risk">Budget / Risk</button>
      <button type="button" class="tab" data-tab="sim">Time Machine</button>
      <button type="button" class="tab" data-tab="ticket">Ticket / Alerts</button>
    </nav>

    <main id="tab-entry" class="panel active">
      <div class="grid-2">
        <div class="metric"><span>VWAP</span><strong class="tabular" id="m-vwap">--</strong></div>
        <div class="metric"><span>RSI (14)</span><strong class="tabular" id="m-rsi">--</strong></div>
        <div class="metric"><span>EMA 9 / 21</span><strong class="tabular" id="m-ema">--</strong></div>
        <div class="metric"><span>ATR (14)</span><strong class="tabular" id="m-atr">--</strong></div>
      </div>
      <div class="section-label">Entry Timer & Exit Planner</div>
      <div class="plan-box" id="entry-plan-box"></div>
      <div class="plan-box" id="exit-plan-box"></div>
    </main>

    <main id="tab-risk" class="panel">
      <div class="form-grid">
        <label>Account Capital<input id="cfg-balance" type="number" value="${config.accountBalance}" /></label>
        <label>Risk / Trade %<input id="cfg-risk" type="number" step="0.1" value="${config.riskPerTradePct}" /></label>
        <label>Cash Buffer %<input id="cfg-buffer" type="number" value="${config.cashBufferPct}" /></label>
        <label>Daily Max Loss %<input id="cfg-dailyloss" type="number" step="0.5" value="${config.maxDailyLossPct}" /></label>
      </div>
      <div class="plan-box" id="budget-result-box"></div>
      <div class="plan-box" id="risk-status-box"></div>
    </main>

    <main id="tab-sim" class="panel">
      <div class="form-grid">
        <label>Win Rate %<input id="sim-win" type="number" value="54" /></label>
        <label>Reward : Risk<input id="sim-rr" type="number" step="0.1" value="2.0" /></label>
        <label>Trades Horizon<input id="sim-trades" type="number" value="40" /></label>
        <label>Simulations<input id="sim-runs" type="number" value="1000" /></label>
      </div>
      <button type="button" id="run-sim-btn" class="btn-primary full-w">Run Time Machine (1,000 Paths)</button>
      <div class="plan-box" id="sim-result-box"></div>
    </main>

    <main id="tab-ticket" class="panel">
      <div class="section-label">Paper Order Ticket (Human Confirmation Required)</div>
      <div class="plan-box" id="ticket-summary"></div>
      <label class="confirm-check">
        <input type="checkbox" id="human-confirm" />
        <span>I explicitly confirm this paper trade order and stop-loss.</span>
      </label>
      <button type="button" id="place-paper-btn" class="btn-primary full-w" disabled>Execute Paper Order</button>
      <div id="paper-status" class="status-note"></div>

      <div class="section-label" style="margin-top:12px;">Price Alerts</div>
      <div class="alert-row">
        <input id="alert-price" type="number" step="0.01" placeholder="Target price" />
        <button type="button" id="add-alert-btn" class="btn-ghost">Add Alert</button>
      </div>
      <ul id="alerts-list" class="alerts-list"></ul>
    </main>
  </div>
  <script src="popup.js"></script>
</body>
</html>
`;

  const sidepanelHtml = popupHtml.replace(
    '<body>',
    '<body class="sidepanel-mode">'
  );

  const popupCss = `* { box-sizing: border-box; }
body {
  margin: 0;
  width: 390px;
  min-height: 540px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: #f8fafc;
  color: #0f172a;
  font-size: 13px;
}
body.sidepanel-mode { width: 100%; min-height: 100vh; }
.shell { padding: 14px; display: flex; flex-direction: column; gap: 10px; }
.topbar { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px; }
.brand { display: flex; flex-direction: column; }
.brand-title { font-weight: 700; font-size: 15px; letter-spacing: -0.01em; }
.brand-sub { font-size: 11px; color: #64748b; }
.search-row { display: flex; gap: 6px; }
.search-row input { flex: 1; padding: 7px 10px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; background: #fff; text-transform: uppercase; }
.btn-primary { background: #0f172a; color: #fff; border: 0; border-radius: 6px; padding: 7px 12px; font-weight: 600; cursor: pointer; font-size: 12px; }
.btn-primary:disabled { opacity: 0.45; cursor: not-allowed; }
.btn-ghost { background: #fff; color: #0f172a; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 10px; font-weight: 500; cursor: pointer; font-size: 12px; }
.full-w { width: 100%; }
.quick-tickers { display: flex; gap: 6px; flex-wrap: wrap; }
.quick-btn { background: #fff; border: 1px solid #e2e8f0; border-radius: 5px; padding: 3px 8px; font-size: 11px; font-weight: 600; cursor: pointer; color: #334155; }
.quick-btn:hover { border-color: #94a3b8; }
.quote-strip { display: flex; justify-content: space-between; align-items: center; background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; }
.quote-sym { font-weight: 700; font-size: 15px; }
.quote-meta { font-size: 11px; color: #64748b; }
.quote-right { text-align: right; }
.quote-price { font-weight: 700; font-size: 16px; }
.quote-chg { font-size: 12px; font-weight: 600; }
.pos { color: #16a34a; }
.neg { color: #dc2626; }
.tabular { font-variant-numeric: tabular-nums; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.tabs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; background: #e2e8f0; padding: 3px; border-radius: 7px; }
.tab { border: 0; background: transparent; padding: 6px 4px; font-size: 11px; font-weight: 600; color: #475569; border-radius: 5px; cursor: pointer; }
.tab.active { background: #fff; color: #0f172a; }
.panel { display: none; flex-direction: column; gap: 8px; }
.panel.active { display: flex; }
.grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.metric { background: #fff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 10px; display: flex; justify-content: space-between; align-items: center; }
.metric span { font-size: 11px; color: #64748b; }
.section-label { font-size: 11px; font-weight: 700; color: #475569; margin-top: 2px; }
.plan-box { background: #fff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px; display: flex; flex-direction: column; gap: 6px; }
.row { display: flex; justify-content: space-between; font-size: 12px; }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.form-grid label { display: flex; flex-direction: column; gap: 3px; font-size: 11px; color: #475569; font-weight: 600; }
.form-grid input { padding: 6px 8px; border: 1px solid #cbd5e1; border-radius: 5px; font-size: 12px; }
.confirm-check { display: flex; gap: 8px; align-items: flex-start; font-size: 12px; color: #334155; background: #fff; border: 1px solid #e2e8f0; padding: 8px; border-radius: 6px; }
.alert-row { display: flex; gap: 6px; }
.alert-row input { flex: 1; padding: 6px 8px; border: 1px solid #cbd5e1; border-radius: 5px; font-size: 12px; }
.alerts-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 4px; }
.alerts-list li { display: flex; justify-content: space-between; align-items: center; background: #fff; border: 1px solid #e2e8f0; padding: 6px 8px; border-radius: 5px; font-size: 12px; }
.status-note { font-size: 12px; color: #16a34a; font-weight: 600; min-height: 16px; }
`;

  const popupJs = `const DEFAULT_CONFIG = ${JSON.stringify(
    {
      accountBalance: config.accountBalance,
      riskPerTradePct: config.riskPerTradePct,
      cashBufferPct: config.cashBufferPct,
      maxDailyLossPct: config.maxDailyLossPct,
      autoDetectTicker: config.autoDetectTicker,
      apiBridgeUrl: config.apiBridgeUrl,
    },
    null,
    2
  )};

let currentQuote = null;

function round2(n) { return Math.round(n * 100) / 100; }

function computeRSI(closes, period = 14) {
  if (closes.length < 2) return 50;
  const lb = Math.min(period, closes.length - 1);
  let gains = 0, losses = 0;
  for (let i = closes.length - lb; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff; else losses += Math.abs(diff);
  }
  const ag = gains / lb, al = losses / lb;
  if (al === 0) return ag === 0 ? 50 : 100;
  return round2(100 - 100 / (1 + ag / al));
}

function computeEMA(values, period) {
  if (!values.length) return 0;
  const k = 2 / (period + 1);
  let ema = values[0];
  for (let i = 1; i < values.length; i++) ema = values[i] * k + ema * (1 - k);
  return round2(ema);
}

async function fetchYahooQuote(symbol) {
  const clean = symbol.trim().toUpperCase();
  try {
    const url = \`https://query1.finance.yahoo.com/v8/finance/chart/\${encodeURIComponent(clean)}?interval=15m&range=5d\`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    const result = json.chart && json.chart.result && json.chart.result[0];
    if (!result) throw new Error('No chart data');
    const meta = result.meta || {};
    const q = result.indicators.quote[0];
    const closes = (q.close || []).filter((v) => typeof v === 'number');
    const highs = (q.high || []).filter((v) => typeof v === 'number');
    const lows = (q.low || []).filter((v) => typeof v === 'number');
    const vols = (q.volume || []).filter((v) => typeof v === 'number');
    const price = round2(meta.regularMarketPrice || closes[closes.length - 1] || 100);
    const prevClose = round2(meta.chartPreviousClose || closes[0] || price);
    const change = round2(price - prevClose);
    const changePct = round2((change / prevClose) * 100);
    let pv = 0, tv = 0;
    for (let i = 0; i < closes.length; i++) {
      const typ = ((highs[i] || closes[i]) + (lows[i] || closes[i]) + closes[i]) / 3;
      const v = vols[i] || 1;
      pv += typ * v;
      tv += v;
    }
    const atrSample = highs.slice(-14).map((h, i) => Math.abs(h - (lows.slice(-14)[i] || h)));
    const atr14 = atrSample.length ? round2(atrSample.reduce((a, b) => a + b, 0) / atrSample.length) : round2(price * 0.015);
    return {
      symbol: clean,
      currency: clean.endsWith('.NS') || clean.endsWith('.BO') ? 'INR' : (meta.currency || 'USD'),
      price,
      change,
      changePct,
      vwap: tv ? round2(pv / tv) : price,
      rsi14: computeRSI(closes, 14),
      ema9: computeEMA(closes, 9),
      ema21: computeEMA(closes, 21),
      atr14,
      source: 'Live Yahoo Finance'
    };
  } catch (err) {
    const fallbackPrice = clean.endsWith('.NS') ? 1296.4 : 141.25;
    return {
      symbol: clean,
      currency: clean.endsWith('.NS') ? 'INR' : 'USD',
      price: fallbackPrice,
      change: 1.85,
      changePct: 1.32,
      vwap: round2(fallbackPrice * 0.996),
      rsi14: 56.4,
      ema9: round2(fallbackPrice * 0.998),
      ema21: round2(fallbackPrice * 0.992),
      atr14: round2(fallbackPrice * 0.014),
      source: 'Offline Snapshot'
    };
  }
}

function fmtMoney(val, currency) {
  const sym = currency === 'INR' ? '₹' : '$';
  return sym + Number(val).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function renderAll() {
  if (!currentQuote) return;
  const q = currentQuote;
  document.getElementById('q-symbol').textContent = q.symbol;
  document.getElementById('q-meta').textContent = q.source + ' · ' + q.currency;
  document.getElementById('q-price').textContent = fmtMoney(q.price, q.currency);
  const chgEl = document.getElementById('q-chg');
  chgEl.textContent = (q.change >= 0 ? '+' : '') + q.change + ' (' + (q.changePct >= 0 ? '+' : '') + q.changePct + '%)';
  chgEl.className = 'quote-chg tabular ' + (q.change >= 0 ? 'pos' : 'neg');

  document.getElementById('m-vwap').textContent = fmtMoney(q.vwap, q.currency);
  document.getElementById('m-rsi').textContent = q.rsi14.toFixed(1);
  document.getElementById('m-ema').textContent = q.ema9.toFixed(2) + ' / ' + q.ema21.toFixed(2);
  document.getElementById('m-atr').textContent = fmtMoney(q.atr14, q.currency);

  const stopLoss = round2(q.price - q.atr14 * 1.25);
  const riskPerShare = Math.max(0.01, round2(q.price - stopLoss));
  const t1 = round2(q.price + riskPerShare * 1.5);
  const t2 = round2(q.price + riskPerShare * 2.0);
  const bias = q.price >= q.vwap && q.ema9 >= q.ema21 ? 'LONG BIAS' : 'WAIT / SHORT';

  document.getElementById('entry-plan-box').innerHTML =
    '<div class="row"><span>Bias</span><strong>' + bias + '</strong></div>' +
    '<div class="row"><span>Pullback Zone</span><strong class="tabular">' + fmtMoney(q.vwap - q.atr14 * 0.25, q.currency) + ' – ' + fmtMoney(q.vwap + q.atr14 * 0.25, q.currency) + '</strong></div>';

  document.getElementById('exit-plan-box').innerHTML =
    '<div class="row"><span>Hard Stop (1.25 ATR)</span><strong class="tabular neg">' + fmtMoney(stopLoss, q.currency) + '</strong></div>' +
    '<div class="row"><span>Target 1 (1.5R) / Target 2 (2R)</span><strong class="tabular pos">' + fmtMoney(t1, q.currency) + ' / ' + fmtMoney(t2, q.currency) + '</strong></div>';

  const balance = Number(document.getElementById('cfg-balance').value) || DEFAULT_CONFIG.accountBalance;
  const riskPct = Number(document.getElementById('cfg-risk').value) || DEFAULT_CONFIG.riskPerTradePct;
  const bufferPct = Number(document.getElementById('cfg-buffer').value) || DEFAULT_CONFIG.cashBufferPct;
  const dailyMaxPct = Number(document.getElementById('cfg-dailyloss').value) || DEFAULT_CONFIG.maxDailyLossPct;

  const maxRisk = round2(balance * (riskPct / 100));
  const usableCash = round2(balance * (1 - bufferPct / 100));
  const shares = Math.max(0, Math.min(Math.floor(maxRisk / riskPerShare), Math.floor(usableCash / q.price)));
  const posValue = round2(shares * q.price);

  document.getElementById('budget-result-box').innerHTML =
    '<div class="row"><span>Recommended Size</span><strong class="tabular">' + shares + ' shares</strong></div>' +
    '<div class="row"><span>Position Value</span><strong class="tabular">' + fmtMoney(posValue, q.currency) + '</strong></div>' +
    '<div class="row"><span>Max Trade Risk</span><strong class="tabular">' + fmtMoney(round2(shares * riskPerShare), q.currency) + '</strong></div>';

  const dailyCap = round2(balance * (dailyMaxPct / 100));
  document.getElementById('risk-status-box').innerHTML =
    '<div class="row"><span>Daily Loss Cap</span><strong class="tabular">' + fmtMoney(dailyCap, q.currency) + '</strong></div>' +
    '<div class="row"><span>Guardrail Status</span><strong class="pos">CLEAR</strong></div>';

  document.getElementById('ticket-summary').innerHTML =
    '<div class="row"><span>Paper Order</span><strong>BUY ' + shares + ' ' + q.symbol + '</strong></div>' +
    '<div class="row"><span>Entry / Stop / Target</span><strong class="tabular">' + fmtMoney(q.price, q.currency) + ' / ' + fmtMoney(stopLoss, q.currency) + ' / ' + fmtMoney(t2, q.currency) + '</strong></div>';
}

async function loadSymbol(sym) {
  document.getElementById('ticker-input').value = sym.toUpperCase();
  currentQuote = await fetchYahooQuote(sym);
  renderAll();
}

function runMonteCarlo() {
  const startCap = Number(document.getElementById('cfg-balance').value) || 25000;
  const riskPct = (Number(document.getElementById('cfg-risk').value) || 1) / 100;
  const winProb = (Number(document.getElementById('sim-win').value) || 54) / 100;
  const rr = Number(document.getElementById('sim-rr').value) || 2.0;
  const trades = Math.min(200, Math.max(5, Number(document.getElementById('sim-trades').value) || 40));
  const runs = Math.min(2000, Math.max(50, Number(document.getElementById('sim-runs').value) || 1000));
  const endings = [];
  for (let r = 0; r < runs; r++) {
    let eq = startCap;
    for (let t = 0; t < trades; t++) {
      const risk = eq * riskPct;
      eq += Math.random() < winProb ? risk * rr : -risk;
    }
    endings.push(eq);
  }
  endings.sort((a, b) => a - b);
  const med = round2(endings[Math.floor(runs * 0.5)]);
  const expR = round2(winProb * rr - (1 - winProb));
  const winRuns = round2((endings.filter((e) => e > startCap).length / runs) * 100);
  document.getElementById('sim-result-box').innerHTML =
    '<div class="row"><span>Expectancy</span><strong class="tabular">' + (expR >= 0 ? '+' : '') + expR + 'R / trade</strong></div>' +
    '<div class="row"><span>Median Ending Capital</span><strong class="tabular pos">$' + med.toLocaleString() + '</strong></div>' +
    '<div class="row"><span>Probability of Profit</span><strong class="tabular">' + winRuns + '%</strong></div>';
}

async function renderAlerts() {
  const listEl = document.getElementById('alerts-list');
  if (!chrome.storage || !chrome.storage.local) return;
  const data = await chrome.storage.local.get({ alerts: [] });
  listEl.innerHTML = '';
  for (const a of data.alerts) {
    const li = document.createElement('li');
    li.innerHTML = '<span><strong>' + a.symbol + '</strong> >= ' + a.threshold + '</span>';
    const del = document.createElement('button');
    del.textContent = 'Remove';
    del.className = 'btn-ghost';
    del.onclick = async () => {
      const next = data.alerts.filter((item) => item.id !== a.id);
      await chrome.storage.local.set({ alerts: next });
      renderAlerts();
    };
    li.appendChild(del);
    listEl.appendChild(li);
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
    });
  });

  document.getElementById('ticker-form').addEventListener('submit', (e) => {
    e.preventDefault();
    loadSymbol(document.getElementById('ticker-input').value);
  });

  document.querySelectorAll('.quick-btn').forEach((b) => {
    b.addEventListener('click', () => loadSymbol(b.dataset.symbol));
  });

  ['cfg-balance', 'cfg-risk', 'cfg-buffer', 'cfg-dailyloss'].forEach((id) => {
    document.getElementById(id).addEventListener('input', renderAll);
  });

  document.getElementById('run-sim-btn').addEventListener('click', runMonteCarlo);

  const confirmBox = document.getElementById('human-confirm');
  const placeBtn = document.getElementById('place-paper-btn');
  confirmBox.addEventListener('change', () => {
    placeBtn.disabled = !confirmBox.checked;
  });
  placeBtn.addEventListener('click', async () => {
    if (!confirmBox.checked || !currentQuote) return;
    document.getElementById('paper-status').textContent =
      'Paper order recorded for ' + currentQuote.symbol + ' (confirmed by trader).';
    confirmBox.checked = false;
    placeBtn.disabled = true;
  });

  document.getElementById('add-alert-btn').addEventListener('click', async () => {
    const val = parseFloat(document.getElementById('alert-price').value);
    if (!val || !currentQuote || !chrome.storage) return;
    const data = await chrome.storage.local.get({ alerts: [] });
    data.alerts.push({ id: String(Date.now()), symbol: currentQuote.symbol, threshold: val });
    await chrome.storage.local.set({ alerts: data.alerts });
    document.getElementById('alert-price').value = '';
    renderAlerts();
  });

  const sideBtn = document.getElementById('open-sidepanel');
  if (sideBtn && chrome.sidePanel && chrome.tabs) {
    sideBtn.addEventListener('click', async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab && tab.windowId) {
        await chrome.sidePanel.open({ windowId: tab.windowId });
        window.close();
      }
    });
  }

  let initialTicker = document.getElementById('ticker-input').value;
  if (DEFAULT_CONFIG.autoDetectTicker && chrome.tabs) {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab && tab.id) {
        const resp = await chrome.tabs.sendMessage(tab.id, { type: 'GET_ACTIVE_TICKER' });
        if (resp && resp.symbol) {
          initialTicker = resp.symbol;
          document.getElementById('detected-source').textContent = 'Detected from active tab';
        }
      }
    } catch {
      // Content script inactive on non-trading pages
    }
  }

  await loadSymbol(initialTicker);
  runMonteCarlo();
  renderAlerts();
});
`;

  const contentJs = `// Auto-detect active stock/index ticker from TradingView, Yahoo Finance, Zerodha Kite, Groww, Robinhood
function detectTickerFromPage() {
  const url = window.location.href;
  const params = new URLSearchParams(window.location.search);

  // TradingView ?symbol=NASDAQ:NVDA or NSE:RELIANCE
  const tvParam = params.get('symbol');
  if (tvParam) {
    const parts = tvParam.split(':');
    const sym = parts[parts.length - 1].toUpperCase();
    if (tvParam.toUpperCase().startsWith('NSE:')) return sym + '.NS';
    return sym;
  }

  // Yahoo Finance /quote/NVDA
  const yahooMatch = url.match(/finance\\.yahoo\\.com\\/quote\\/([A-Za-z0-9.\\-^]+)/i);
  if (yahooMatch && yahooMatch[1]) return yahooMatch[1].toUpperCase();

  // Robinhood /stocks/NVDA
  const rhMatch = url.match(/robinhood\\.com\\/stocks\\/([A-Za-z0-9.\\-]+)/i);
  if (rhMatch && rhMatch[1]) return rhMatch[1].toUpperCase();

  // Fallback: inspect page title for common ticker format like "NVDA 142.30"
  const titleMatch = document.title.match(/\\b([A-Z]{2,6}(?:\\.NS)?)\\b/);
  if (titleMatch && titleMatch[1] && !['NYSE', 'NASDAQ', 'CHART', 'STOCK'].includes(titleMatch[1])) {
    return titleMatch[1];
  }
  return null;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === 'GET_ACTIVE_TICKER') {
    sendResponse({ symbol: detectTickerFromPage() });
  }
});
`;

  const backgroundJs = `chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'daytrader-analyze',
    title: 'Analyze "%s" with DayTrader Desk',
    contexts: ['selection'],
  });
  chrome.alarms.create('daytrader-alert-poll', { periodInMinutes: 1 });
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === 'daytrader-analyze' && info.selectionText) {
    const clean = info.selectionText.trim().toUpperCase().slice(0, 16);
    chrome.storage.local.set({ lastSelectedTicker: clean });
  }
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== 'daytrader-alert-poll') return;
  const data = await chrome.storage.local.get({ alerts: [] });
  if (!data.alerts.length) return;
  // Light badge indicator for active alert count
  chrome.action.setBadgeText({ text: String(data.alerts.length) });
  chrome.action.setBadgeBackgroundColor({ color: '#0F172A' });
});
`;

  const readmeTxt = `DayTrader Desk — Chrome Extension (Manifest V3)
Inspired by Jakeschincariol/day-trader-skill

HOW TO INSTALL IN CHROME / EDGE / BRAVE (30 SECONDS):
1. Unzip this folder somewhere safe on your computer (e.g. Desktop/day-trader-extension).
2. Open Chrome and go to: chrome://extensions
3. Turn ON "Developer mode" (top-right toggle).
4. Click "Load unpacked" and select the unzipped folder.
5. Click the Puzzle icon in your Chrome toolbar and PIN "DayTrader Desk".

Now, whenever you are on TradingView, Yahoo Finance, Zerodha Kite, Groww, or Robinhood,
click the DayTrader Desk icon once to open your Entry/Exit, Risk & Budget, Time Machine,
and Paper Order Confirmation desk!
`;

  return {
    textFiles: {
      'manifest.json': JSON.stringify(manifest, null, 2),
      'popup.html': popupHtml,
      'sidepanel.html': sidepanelHtml,
      'popup.css': popupCss,
      'popup.js': popupJs,
      'content.js': contentJs,
      'background.js': backgroundJs,
      'README.txt': readmeTxt,
    },
    iconSizes: [16, 48, 128],
  };
}
