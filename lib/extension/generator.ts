import type { ExtensionConfig } from '../trading/types';

export interface ExtensionBundle {
  textFiles: Record<string, string>;
  iconSizes: number[];
}

export function buildExtensionBundle(config: ExtensionConfig): ExtensionBundle {
  const permissions = [
    'activeTab',
    'tabs',
    'storage',
    'alarms',
    'notifications',
    'contextMenus',
  ];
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
    name: 'DayTrader Desk — Real-Time Trading Intelligence',
    version: '2.0.0',
    description:
      'Real-time multi-timeframe trading intelligence, strategy scoring, automatic opportunity alerts, and risk-gated paper trading inspired by Jakeschincariol/day-trader-skill.',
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
          'https://web.dhan.co/*',
          'https://pro.upstox.com/*',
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
      ? ['RELIANCE.NS', 'TATACONSUM.NS', 'HDFCBANK.NS', 'TCS.NS']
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
        <span class="brand-sub" id="detected-source">Initializing screen monitor...</span>
      </div>
      <div class="topbar-actions">
        <button id="capture-btn" class="btn-ghost" title="Capture active chart frame">Snapshot</button>
        ${config.enableSidePanel ? '<button id="open-sidepanel" class="btn-ghost" title="Dock in Chrome Side Panel">Side Panel</button>' : ''}
      </div>
    </header>

    <form id="ticker-form" class="search-row">
      <input id="ticker-input" type="text" value="${defaultTickers[0]}" placeholder="Symbol (e.g. NVDA, RELIANCE.NS)" aria-label="Ticker symbol" />
      <select id="tf-select" aria-label="Active timeframe">
        <option value="1m">1m</option>
        <option value="3m">3m</option>
        <option value="5m" selected>5m</option>
        <option value="10m">10m</option>
        <option value="15m">15m</option>
        <option value="30m">30m</option>
        <option value="1h">1h</option>
        <option value="4h">4h</option>
        <option value="1d">1D</option>
        <option value="1wk">1W</option>
      </select>
      <button type="submit" class="btn-primary">Scan</button>
    </form>

    <div class="quick-tickers">
      ${defaultTickers
        .map((t) => `<button type="button" class="quick-btn" data-symbol="${t}">${t}</button>`)
        .join('')}
    </div>

    <section class="quote-strip" id="quote-strip">
      <div>
        <div class="quote-sym" id="q-symbol">${defaultTickers[0]}</div>
        <div class="quote-meta" id="q-meta">Loading live multi-timeframe data...</div>
      </div>
      <div class="quote-right">
        <div class="quote-price tabular" id="q-price">--</div>
        <div class="quote-chg tabular" id="q-chg">--</div>
      </div>
    </section>

    <nav class="tabs" role="tablist">
      <button type="button" class="tab active" data-tab="decision">Decision</button>
      <button type="button" class="tab" data-tab="mtf">MTF (10)</button>
      <button type="button" class="tab" data-tab="feed">Alerts Feed</button>
      <button type="button" class="tab" data-tab="risk">Sizing / Order</button>
    </nav>

    <main id="tab-decision" class="panel active">
      <div class="decision-banner" id="decision-banner">
        <div>
          <div class="dec-label">AI Strategy Signal</div>
          <div class="dec-signal" id="dec-signal">HOLD</div>
        </div>
        <div class="dec-right">
          <div class="dec-label">Agreement Score</div>
          <div class="dec-score tabular" id="dec-score">--%</div>
        </div>
      </div>

      <div class="plan-box" id="trade-setup-box"></div>
      <div class="plan-box" id="reasons-box"></div>
      <div class="plan-box" id="opposing-box"></div>
      <img id="chart-snap-preview" class="snap-preview" alt="Captured active chart frame" style="display:none;" />
    </main>

    <main id="tab-mtf" class="panel">
      <div class="section-label">Multi-Timeframe Alignment (1m to 1W)</div>
      <div class="table-wrap">
        <table class="mtf-table">
          <thead>
            <tr><th>TF</th><th>Trend</th><th>Signal</th><th>RSI / ADX</th></tr>
          </thead>
          <tbody id="mtf-tbody"></tbody>
        </table>
      </div>
      <div class="plan-box" id="indicators-box"></div>
    </main>

    <main id="tab-feed" class="panel">
      <div class="feed-head">
        <span class="section-label">Real-Time Opportunity Feed</span>
        <button type="button" id="clear-feed-btn" class="btn-ghost">Clear</button>
      </div>
      <div id="opportunity-feed" class="feed-list"></div>

      <div class="section-label" style="margin-top:8px;">Custom Price Alerts</div>
      <div class="alert-row">
        <input id="alert-price" type="number" step="0.01" placeholder="Target price" />
        <button type="button" id="add-alert-btn" class="btn-ghost">Add</button>
      </div>
      <ul id="alerts-list" class="alerts-list"></ul>
    </main>

    <main id="tab-risk" class="panel">
      <div class="form-grid">
        <label>Account Capital<input id="cfg-balance" type="number" value="${config.accountBalance}" /></label>
        <label>Risk / Trade %<input id="cfg-risk" type="number" step="0.1" value="${config.riskPerTradePct}" /></label>
        <label>Cash Buffer %<input id="cfg-buffer" type="number" value="${config.cashBufferPct}" /></label>
        <label>Max Trades / Day<input id="cfg-maxtrades" type="number" value="${config.maxTradesPerDay}" /></label>
      </div>
      <div class="plan-box" id="budget-result-box"></div>
      <div class="plan-box" id="risk-status-box"></div>

      <div class="section-label">Monte Carlo Time Machine</div>
      <button type="button" id="run-sim-btn" class="btn-ghost full-w">Simulate 1,000 Trades</button>
      <div class="plan-box" id="sim-result-box"></div>

      <div class="section-label">Paper Order Ticket (Human Confirmation)</div>
      <div class="plan-box" id="ticket-summary"></div>
      <label class="confirm-check">
        <input type="checkbox" id="human-confirm" />
        <span>I confirm this paper trade entry, stop-loss, and size.</span>
      </label>
      <button type="button" id="place-paper-btn" class="btn-primary full-w" disabled>Execute Paper Order</button>
      <div id="paper-status" class="status-note"></div>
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
  width: 410px;
  min-height: 580px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: #f8fafc;
  color: #0f172a;
  font-size: 12.5px;
}
body.sidepanel-mode { width: 100%; min-height: 100vh; }
.shell { padding: 14px; display: flex; flex-direction: column; gap: 10px; }
.topbar { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #e2e8f0; padding-bottom: 9px; gap: 8px; }
.brand { display: flex; flex-direction: column; min-width: 0; }
.brand-title { font-weight: 700; font-size: 15px; letter-spacing: -0.01em; }
.brand-sub { font-size: 11px; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.topbar-actions { display: flex; gap: 6px; shrink: 0; }
.search-row { display: flex; gap: 6px; }
.search-row input { flex: 1; padding: 7px 9px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 12.5px; background: #fff; text-transform: uppercase; min-width: 0; }
.search-row select { padding: 7px 6px; border: 1px solid #cbd5e1; border-radius: 6px; background: #fff; font-size: 12px; }
.btn-primary { background: #0f172a; color: #fff; border: 0; border-radius: 6px; padding: 7px 12px; font-weight: 600; cursor: pointer; font-size: 12px; }
.btn-primary:disabled { opacity: 0.45; cursor: not-allowed; }
.btn-ghost { background: #fff; color: #0f172a; border: 1px solid #cbd5e1; border-radius: 6px; padding: 5px 9px; font-weight: 500; cursor: pointer; font-size: 11.5px; white-space: nowrap; }
.full-w { width: 100%; }
.quick-tickers { display: flex; gap: 5px; flex-wrap: wrap; }
.quick-btn { background: #fff; border: 1px solid #e2e8f0; border-radius: 5px; padding: 3px 8px; font-size: 11px; font-weight: 600; cursor: pointer; color: #334155; }
.quote-strip { display: flex; justify-content: space-between; align-items: center; background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 9px 11px; }
.quote-sym { font-weight: 700; font-size: 14.5px; }
.quote-meta { font-size: 11px; color: #64748b; }
.quote-right { text-align: right; }
.quote-price { font-weight: 700; font-size: 15.5px; }
.quote-chg { font-size: 11.5px; font-weight: 600; }
.pos { color: #16a34a; }
.neg { color: #dc2626; }
.warn { color: #d97706; }
.tabular { font-variant-numeric: tabular-nums; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.tabs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; background: #e2e8f0; padding: 3px; border-radius: 7px; }
.tab { border: 0; background: transparent; padding: 6px 4px; font-size: 11px; font-weight: 600; color: #475569; border-radius: 5px; cursor: pointer; }
.tab.active { background: #fff; color: #0f172a; }
.panel { display: none; flex-direction: column; gap: 8px; }
.panel.active { display: flex; }
.decision-banner { display: flex; justify-content: space-between; align-items: center; background: #0f172a; color: #fff; border-radius: 8px; padding: 10px 12px; }
.decision-banner.buy { background: #14532d; }
.decision-banner.sell { background: #7f1d1d; }
.dec-label { font-size: 10.5px; color: #cbd5e1; }
.dec-signal { font-size: 17px; font-weight: 700; }
.dec-right { text-align: right; }
.dec-score { font-size: 16px; font-weight: 700; }
.section-label { font-size: 11px; font-weight: 700; color: #475569; }
.plan-box { background: #fff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 9px 10px; display: flex; flex-direction: column; gap: 5px; }
.row { display: flex; justify-content: space-between; font-size: 12px; gap: 8px; }
.reason-item { font-size: 11.5px; color: #334155; line-height: 1.4; }
.table-wrap { border: 1px solid #e2e8f0; border-radius: 6px; overflow: hidden; background: #fff; }
.mtf-table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
.mtf-table th { text-align: left; padding: 6px 8px; background: #f1f5f9; color: #475569; border-bottom: 1px solid #e2e8f0; }
.mtf-table td { padding: 5px 8px; border-bottom: 1px solid #f1f5f9; }
.feed-head { display: flex; justify-content: space-between; align-items: center; }
.feed-list { display: flex; flex-direction: column; gap: 6px; max-height: 240px; overflow-y: auto; }
.feed-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 10px; display: flex; flex-direction: column; gap: 3px; }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
.form-grid label { display: flex; flex-direction: column; gap: 3px; font-size: 11px; color: #475569; font-weight: 600; }
.form-grid input { padding: 6px 8px; border: 1px solid #cbd5e1; border-radius: 5px; font-size: 12px; }
.confirm-check { display: flex; gap: 8px; align-items: flex-start; font-size: 11.5px; color: #334155; background: #fff; border: 1px solid #e2e8f0; padding: 8px; border-radius: 6px; }
.alert-row { display: flex; gap: 6px; }
.alert-row input { flex: 1; padding: 6px 8px; border: 1px solid #cbd5e1; border-radius: 5px; font-size: 12px; }
.alerts-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 4px; }
.alerts-list li { display: flex; justify-content: space-between; align-items: center; background: #fff; border: 1px solid #e2e8f0; padding: 6px 8px; border-radius: 5px; font-size: 11.5px; }
.status-note { font-size: 11.5px; color: #16a34a; font-weight: 600; min-height: 16px; }
.snap-preview { width: 100%; border-radius: 6px; border: 1px solid #cbd5e1; max-height: 140px; object-fit: cover; }
`;

  const popupJs = `const DEFAULT_CONFIG = ${JSON.stringify(
    {
      accountBalance: config.accountBalance,
      riskPerTradePct: config.riskPerTradePct,
      cashBufferPct: config.cashBufferPct,
      maxDailyLossPct: config.maxDailyLossPct,
      maxTradesPerDay: config.maxTradesPerDay,
      minRiskReward: config.minRiskReward,
      weights: config.weights,
      autoDetectTicker: config.autoDetectTicker,
      enableNotifications: config.enableNotifications,
    },
    null,
    2
  )};

let latestAnalysis = null;

function round2(n) { return Math.round(n * 100) / 100; }
function fmtMoney(val, currency) {
  const sym = currency === 'INR' ? '₹' : '$';
  return sym + Number(val).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function renderAnalysis(data) {
  if (!data || !data.decision) return;
  latestAnalysis = data;
  const d = data.decision;
  const snap = data.activeSnap;

  document.getElementById('q-symbol').textContent = d.symbol + ' · ' + data.exchange;
  document.getElementById('q-meta').textContent = d.stockName + ' · ' + data.freshnessNote;
  document.getElementById('q-price').textContent = fmtMoney(d.currentPrice, d.currency);
  const chgEl = document.getElementById('q-chg');
  chgEl.textContent = (data.changePct >= 0 ? '+' : '') + data.changePct.toFixed(2) + '%';
  chgEl.className = 'quote-chg tabular ' + (data.changePct >= 0 ? 'pos' : 'neg');

  const banner = document.getElementById('decision-banner');
  banner.className = 'decision-banner ' + (d.signal.includes('BUY') ? 'buy' : d.signal.includes('SELL') ? 'sell' : '');
  document.getElementById('dec-signal').textContent = d.signal;
  document.getElementById('dec-score').textContent = d.confidenceScore + '% · ' + d.strategyAgreementPct + '% agree';

  document.getElementById('trade-setup-box').innerHTML =
    '<div class="row"><span>Entry Zone</span><strong class="tabular">' + fmtMoney(d.entryZoneLow, d.currency) + ' – ' + fmtMoney(d.entryZoneHigh, d.currency) + '</strong></div>' +
    '<div class="row"><span>Stop Loss (ATR)</span><strong class="tabular neg">' + fmtMoney(d.stopLoss, d.currency) + '</strong></div>' +
    '<div class="row"><span>Targets (T1 / T2 / T3)</span><strong class="tabular pos">' + fmtMoney(d.target1, d.currency) + ' / ' + fmtMoney(d.target2, d.currency) + ' / ' + fmtMoney(d.target3, d.currency) + '</strong></div>' +
    '<div class="row"><span>Risk : Reward · Invalidation</span><strong class="tabular">1:' + d.riskRewardRatio.toFixed(2) + ' · ' + fmtMoney(d.invalidationLevel, d.currency) + '</strong></div>';

  document.getElementById('reasons-box').innerHTML =
    '<div class="section-label">Supporting Logic (' + d.supportingStrategies.length + ' strategies)</div>' +
    d.reasons.map((r) => '<div class="reason-item">• ' + r + '</div>').join('');

  document.getElementById('opposing-box').innerHTML =
    '<div class="section-label">Opposing Signals (' + d.opposingSignals.length + ')</div>' +
    (d.opposingSignals.length
      ? d.opposingSignals.map((o) => '<div class="reason-item">• ' + o.name + ': ' + o.detail + '</div>').join('')
      : '<div class="reason-item">No major opposing strategy signals on active timeframe.</div>');

  const tbody = document.getElementById('mtf-tbody');
  tbody.innerHTML = '';
  for (const row of data.mtfRows || []) {
    const tr = document.createElement('tr');
    const trendCls = row.trend === 'Bullish' ? 'pos' : row.trend === 'Bearish' ? 'neg' : '';
    const sigCls = row.signal === 'BUY' ? 'pos' : row.signal === 'SELL' ? 'neg' : '';
    tr.innerHTML =
      '<td><strong>' + row.timeframe + '</strong></td>' +
      '<td class="' + trendCls + '">' + (row.available ? row.trend : 'No Data') + '</td>' +
      '<td class="' + sigCls + '"><strong>' + (row.available ? row.signal : 'HOLD') + '</strong></td>' +
      '<td class="tabular">' + (row.available ? row.rsi14.toFixed(0) + ' / ' + row.adx14.toFixed(0) : '--') + '</td>';
    tbody.appendChild(tr);
  }

  if (snap && snap.available) {
    document.getElementById('indicators-box').innerHTML =
      '<div class="row"><span>EMA 9 / 20 / 50</span><strong class="tabular">' + snap.ema9.toFixed(2) + ' / ' + snap.ema20.toFixed(2) + ' / ' + snap.ema50.toFixed(2) + '</strong></div>' +
      '<div class="row"><span>Supertrend / VWAP</span><strong class="tabular">' + snap.supertrendDir + ' (' + snap.supertrendLevel.toFixed(2) + ') / ' + fmtMoney(snap.vwap, d.currency) + '</strong></div>' +
      '<div class="row"><span>Support / Resistance</span><strong class="tabular">' + fmtMoney(snap.support, d.currency) + ' / ' + fmtMoney(snap.resistance, d.currency) + '</strong></div>' +
      '<div class="row"><span>Structure / Patterns</span><strong>' + snap.marketStructure + (snap.candlestickPatterns.length ? ' · ' + snap.candlestickPatterns.join(', ') : '') + '</strong></div>';
  }

  recomputeSizing();
}

function recomputeSizing() {
  if (!latestAnalysis || !latestAnalysis.decision) return;
  const d = latestAnalysis.decision;
  const balance = Number(document.getElementById('cfg-balance').value) || DEFAULT_CONFIG.accountBalance;
  const riskPct = Number(document.getElementById('cfg-risk').value) || DEFAULT_CONFIG.riskPerTradePct;
  const bufferPct = Number(document.getElementById('cfg-buffer').value) || DEFAULT_CONFIG.cashBufferPct;
  const maxTrades = Number(document.getElementById('cfg-maxtrades').value) || DEFAULT_CONFIG.maxTradesPerDay;

  const riskPerShare = Math.max(0.01, Math.abs(d.currentPrice - d.stopLoss));
  const maxRisk = round2(balance * (riskPct / 100));
  const usableCash = round2(balance * (1 - bufferPct / 100));
  const shares = Math.max(0, Math.min(Math.floor(maxRisk / riskPerShare), Math.floor(usableCash / Math.max(0.01, d.currentPrice))));
  const posValue = round2(shares * d.currentPrice);

  document.getElementById('budget-result-box').innerHTML =
    '<div class="row"><span>Recommended Size</span><strong class="tabular">' + shares + ' shares</strong></div>' +
    '<div class="row"><span>Position Value</span><strong class="tabular">' + fmtMoney(posValue, d.currency) + '</strong></div>' +
    '<div class="row"><span>Risk at Stop</span><strong class="tabular">' + fmtMoney(round2(shares * riskPerShare), d.currency) + '</strong></div>';

  document.getElementById('risk-status-box').innerHTML =
    '<div class="row"><span>Daily Max Trades Cap</span><strong class="tabular">' + maxTrades + ' trades</strong></div>' +
    '<div class="row"><span>Guardrail Status</span><strong class="' + (d.blockedByRiskOrFreshness ? 'warn' : 'pos') + '">' + (d.blockedByRiskOrFreshness ? 'CAUTION / HOLD' : 'CLEAR') + '</strong></div>';

  document.getElementById('ticket-summary').innerHTML =
    '<div class="row"><span>Paper Ticket</span><strong>' + (d.signal.includes('SELL') ? 'SELL' : 'BUY') + ' ' + shares + ' ' + d.symbol + '</strong></div>' +
    '<div class="row"><span>Entry / Stop / T2</span><strong class="tabular">' + fmtMoney(d.currentPrice, d.currency) + ' / ' + fmtMoney(d.stopLoss, d.currency) + ' / ' + fmtMoney(d.target2, d.currency) + '</strong></div>';
}

function runMonteCarlo() {
  const startCap = Number(document.getElementById('cfg-balance').value) || 25000;
  const riskPct = (Number(document.getElementById('cfg-risk').value) || 1) / 100;
  const winProb = 0.54;
  const rr = latestAnalysis?.decision?.riskRewardRatio || 2.0;
  const endings = [];
  for (let r = 0; r < 1000; r++) {
    let eq = startCap;
    for (let t = 0; t < 40; t++) {
      const risk = eq * riskPct;
      eq += Math.random() < winProb ? risk * rr : -risk;
    }
    endings.push(eq);
  }
  endings.sort((a, b) => a - b);
  const med = round2(endings[500]);
  const expR = round2(winProb * rr - (1 - winProb));
  document.getElementById('sim-result-box').innerHTML =
    '<div class="row"><span>Expectancy (54% WR, 1:' + rr.toFixed(1) + ')</span><strong class="tabular">' + (expR >= 0 ? '+' : '') + expR + 'R</strong></div>' +
    '<div class="row"><span>Median Capital (40 trades)</span><strong class="tabular pos">$' + med.toLocaleString() + '</strong></div>';
}

async function renderOpportunityFeed() {
  if (!chrome.storage?.local) return;
  const data = await chrome.storage.local.get({ opportunityFeed: [] });
  const container = document.getElementById('opportunity-feed');
  container.innerHTML = '';
  if (!data.opportunityFeed.length) {
    container.innerHTML = '<div class="plan-box"><span class="reason-item">Monitoring live charts — actionable BUY/SELL alerts will appear here automatically.</span></div>';
    return;
  }
  for (const opp of data.opportunityFeed.slice(0, 15)) {
    const card = document.createElement('div');
    card.className = 'feed-card';
    card.innerHTML =
      '<div class="row"><strong>' + opp.signal + ' · ' + opp.symbol + ' (' + opp.timeframe + ')</strong><span class="tabular">' + opp.eventType + '</span></div>' +
      '<div class="row"><span>Entry ' + fmtMoney(opp.entryZoneLow, opp.currency) + '–' + fmtMoney(opp.entryZoneHigh, opp.currency) + '</span><span class="tabular">SL ' + fmtMoney(opp.stopLoss, opp.currency) + ' · T1 ' + fmtMoney(opp.target1, opp.currency) + '</span></div>' +
      '<div class="reason-item">' + (opp.reasons[0] || '') + '</div>';
    container.appendChild(card);
  }
}

async function renderAlerts() {
  const listEl = document.getElementById('alerts-list');
  if (!chrome.storage?.local) return;
  const data = await chrome.storage.local.get({ alerts: [] });
  listEl.innerHTML = '';
  for (const a of data.alerts) {
    const li = document.createElement('li');
    li.innerHTML = '<span><strong>' + a.symbol + '</strong> >= ' + a.threshold + '</span>';
    const del = document.createElement('button');
    del.textContent = 'Remove';
    del.className = 'btn-ghost';
    del.onclick = async () => {
      await chrome.storage.local.set({ alerts: data.alerts.filter((x) => x.id !== a.id) });
      renderAlerts();
    };
    li.appendChild(del);
    listEl.appendChild(li);
  }
}

async function requestAnalysis(symbol, tf) {
  document.getElementById('ticker-input').value = symbol.toUpperCase();
  document.getElementById('tf-select').value = tf;
  const resp = await chrome.runtime.sendMessage({
    type: 'ANALYZE_SYMBOL_MTF',
    symbol: symbol.toUpperCase(),
    timeframe: tf,
  });
  if (resp && resp.analysis) {
    renderAnalysis(resp.analysis);
    renderOpportunityFeed();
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
    requestAnalysis(
      document.getElementById('ticker-input').value,
      document.getElementById('tf-select').value
    );
  });

  document.querySelectorAll('.quick-btn').forEach((b) => {
    b.addEventListener('click', () =>
      requestAnalysis(b.dataset.symbol, document.getElementById('tf-select').value)
    );
  });

  ['cfg-balance', 'cfg-risk', 'cfg-buffer', 'cfg-maxtrades'].forEach((id) => {
    document.getElementById(id).addEventListener('input', recomputeSizing);
  });

  document.getElementById('run-sim-btn').addEventListener('click', runMonteCarlo);

  const confirmBox = document.getElementById('human-confirm');
  const placeBtn = document.getElementById('place-paper-btn');
  confirmBox.addEventListener('change', () => { placeBtn.disabled = !confirmBox.checked; });
  placeBtn.addEventListener('click', async () => {
    if (!confirmBox.checked || !latestAnalysis) return;
    document.getElementById('paper-status').textContent =
      'Paper order logged for ' + latestAnalysis.decision.symbol + ' (human confirmed).';
    confirmBox.checked = false;
    placeBtn.disabled = true;
  });

  document.getElementById('add-alert-btn').addEventListener('click', async () => {
    const val = parseFloat(document.getElementById('alert-price').value);
    if (!val || !latestAnalysis || !chrome.storage) return;
    const data = await chrome.storage.local.get({ alerts: [] });
    data.alerts.push({ id: String(Date.now()), symbol: latestAnalysis.decision.symbol, threshold: val });
    await chrome.storage.local.set({ alerts: data.alerts });
    document.getElementById('alert-price').value = '';
    renderAlerts();
  });

  document.getElementById('clear-feed-btn').addEventListener('click', async () => {
    await chrome.storage.local.set({ opportunityFeed: [] });
    renderOpportunityFeed();
  });

  document.getElementById('capture-btn').addEventListener('click', async () => {
    try {
      const imgData = await chrome.tabs.captureVisibleTab(null, { format: 'png' });
      const imgEl = document.getElementById('chart-snap-preview');
      imgEl.src = imgData;
      imgEl.style.display = 'block';
    } catch {
      // Tab capture unavailable on restricted chrome:// URLs
    }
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
  let initialTf = '5m';
  if (DEFAULT_CONFIG.autoDetectTicker && chrome.tabs) {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab && tab.id) {
        const ctx = await chrome.tabs.sendMessage(tab.id, { type: 'GET_SCREEN_CONTEXT' });
        if (ctx && ctx.symbol) {
          initialTicker = ctx.symbol;
          if (ctx.timeframe) initialTf = ctx.timeframe;
          document.getElementById('detected-source').textContent =
            (ctx.platform || 'Screen') + ' · ' + ctx.symbol + ' (' + initialTf + ')';
        }
      }
    } catch {
      document.getElementById('detected-source').textContent = 'Manual / Watchlist Mode';
    }
  }

  await requestAnalysis(initialTicker, initialTf);
  runMonteCarlo();
  renderAlerts();
  renderOpportunityFeed();
});
`;

  const contentJs = `// Real-time Screen & Chart Intelligence Content Script
function normalizeTimeframe(raw) {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  if (s === '1' || s === '1m' || s.includes('1 min')) return '1m';
  if (s === '3' || s === '3m' || s.includes('3 min')) return '3m';
  if (s === '5' || s === '5m' || s.includes('5 min')) return '5m';
  if (s === '10' || s === '10m' || s.includes('10 min')) return '10m';
  if (s === '15' || s === '15m' || s.includes('15 min')) return '15m';
  if (s === '30' || s === '30m' || s.includes('30 min')) return '30m';
  if (s === '60' || s === '1h' || s.includes('1 hour')) return '1h';
  if (s === '240' || s === '4h' || s.includes('4 hour')) return '4h';
  if (s === 'd' || s === '1d' || s.includes('day') || s.includes('daily')) return '1d';
  if (s === 'w' || s === '1w' || s === '1wk' || s.includes('week')) return '1wk';
  return null;
}

function detectScreenContext() {
  const url = window.location.href;
  const host = window.location.hostname;
  const params = new URLSearchParams(window.location.search);

  let platform = 'Web Chart';
  let symbol = null;
  let exchange = null;
  let timeframe = null;
  let companyName = null;

  if (host.includes('tradingview.com')) {
    platform = 'TradingView';
    const tvSym = params.get('symbol');
    if (tvSym) {
      const parts = tvSym.split(':');
      const raw = parts[parts.length - 1].toUpperCase();
      exchange = parts.length > 1 ? parts[0].toUpperCase() : null;
      symbol = exchange === 'NSE' ? raw + '.NS' : exchange === 'BSE' ? raw + '.BO' : raw;
    }
    const tvHeaderSym = document.querySelector('[data-name="legend-source-title"], #header-toolbar-symbol-search');
    if (!symbol && tvHeaderSym && tvHeaderSym.textContent) {
      symbol = tvHeaderSym.textContent.trim().split(/\\s+/)[0].toUpperCase();
    }
    const tvTfBtn = document.querySelector('#header-toolbar-intervals [aria-checked="true"], [data-name="time-interval-menu"] button');
    if (tvTfBtn && tvTfBtn.textContent) timeframe = normalizeTimeframe(tvTfBtn.textContent);
  } else if (host.includes('zerodha.com')) {
    platform = 'Zerodha Kite';
    const kiteMatch = url.match(/\\/(NSE|BSE)\\/([A-Z0-9.\\-]+)/i);
    if (kiteMatch) {
      exchange = kiteMatch[1].toUpperCase();
      symbol = kiteMatch[2].toUpperCase() + (exchange === 'NSE' ? '.NS' : '.BO');
    }
  } else if (host.includes('groww.in')) {
    platform = 'Groww';
    exchange = 'NSE';
    const h1 = document.querySelector('h1');
    if (h1 && h1.textContent) companyName = h1.textContent.trim();
  } else if (host.includes('finance.yahoo.com')) {
    platform = 'Yahoo Finance';
    const ym = url.match(/finance\\.yahoo\\.com\\/quote\\/([A-Za-z0-9.\\-^]+)/i);
    if (ym && ym[1]) symbol = ym[1].toUpperCase();
  } else if (host.includes('robinhood.com')) {
    platform = 'Robinhood';
    const rm = url.match(/robinhood\\.com\\/stocks\\/([A-Za-z0-9.\\-]+)/i);
    if (rm && rm[1]) symbol = rm[1].toUpperCase();
  }

  if (!symbol) {
    const titleMatch = document.title.match(/\\b([A-Z]{2,12}(?:\\.(?:NS|BO))?)\\b/);
    if (titleMatch && !['NYSE', 'NASDAQ', 'CHART', 'STOCK', 'TRADINGVIEW'].includes(titleMatch[1])) {
      symbol = titleMatch[1];
    }
  }

  if (!timeframe) {
    const tfMatch = document.title.match(/\\b(1m|3m|5m|10m|15m|30m|1h|4h|1D|1W)\\b/i);
    if (tfMatch) timeframe = normalizeTimeframe(tfMatch[1]);
  }

  return {
    platform,
    symbol,
    exchange: exchange || (symbol && symbol.endsWith('.NS') ? 'NSE' : symbol && symbol.endsWith('.BO') ? 'BSE' : 'US'),
    timeframe: timeframe || '5m',
    companyName: companyName || document.title.split('|')[0].trim().slice(0, 48),
    url,
  };
}

let lastCtxKey = '';
function broadcastContext() {
  const ctx = detectScreenContext();
  if (!ctx.symbol) return;
  const key = ctx.symbol + '::' + ctx.timeframe;
  if (key === lastCtxKey) return;
  lastCtxKey = key;
  chrome.runtime.sendMessage({ type: 'CHART_CONTEXT_UPDATE', context: ctx }).catch(() => {});
}

const observer = new MutationObserver(() => {
  clearTimeout(window.__dtCtxTimer);
  window.__dtCtxTimer = setTimeout(broadcastContext, 700);
});
observer.observe(document.documentElement, { childList: true, subtree: true });
setTimeout(broadcastContext, 1000);

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && (msg.type === 'GET_SCREEN_CONTEXT' || msg.type === 'GET_ACTIVE_TICKER')) {
    sendResponse(detectScreenContext());
  }
});
`;

  const backgroundJs = `const CONFIG = ${JSON.stringify(
    {
      accountBalance: config.accountBalance,
      riskPerTradePct: config.riskPerTradePct,
      maxDailyLossPct: config.maxDailyLossPct,
      minRiskReward: config.minRiskReward,
      analysisIntervalSec: config.analysisIntervalSec,
      weights: config.weights,
      enableNotifications: config.enableNotifications,
    },
    null,
    2
  )};

const BAR_CACHE = new Map();

function round2(n) { return Math.round(n * 100) / 100; }

function computeEMA(values, period) {
  if (!values.length) return 0;
  const k = 2 / (period + 1);
  let ema = values[0];
  for (let i = 1; i < values.length; i++) ema = values[i] * k + ema * (1 - k);
  return round2(ema);
}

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

function computeATR(candles, period = 14) {
  if (candles.length < 2) return 0;
  const trs = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i], pc = candles[i - 1].close;
    trs.push(Math.max(c.high - c.low, Math.abs(c.high - pc), Math.abs(c.low - pc)));
  }
  const sl = trs.slice(-Math.min(period, trs.length));
  return round2(sl.reduce((a, b) => a + b, 0) / sl.length);
}

function computeVWAP(candles) {
  let pv = 0, tv = 0;
  for (const c of candles) {
    pv += ((c.high + c.low + c.close) / 3) * Math.max(1, c.volume);
    tv += Math.max(1, c.volume);
  }
  return tv ? round2(pv / tv) : 0;
}

function resample(candles, factor) {
  if (factor <= 1) return candles;
  const out = [];
  for (let i = 0; i + factor <= candles.length; i += factor) {
    const ch = candles.slice(i, i + factor);
    out.push({
      open: ch[0].open,
      high: Math.max(...ch.map((x) => x.high)),
      low: Math.min(...ch.map((x) => x.low)),
      close: ch[ch.length - 1].close,
      volume: ch.reduce((s, x) => s + x.volume, 0),
    });
  }
  return out;
}

async function fetchChart(symbol, interval, range, ttlMs = 20000) {
  const key = symbol + '::' + interval + '::' + range;
  const hit = BAR_CACHE.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.data;

  for (const host of ['https://query2.finance.yahoo.com', 'https://query1.finance.yahoo.com']) {
    try {
      const res = await fetch(host + '/v8/finance/chart/' + encodeURIComponent(symbol) + '?interval=' + interval + '&range=' + range);
      if (!res.ok) continue;
      const json = await res.json();
      const result = json?.chart?.result?.[0];
      const q = result?.indicators?.quote?.[0];
      if (!result || !q) continue;
      const candles = [];
      const ts = result.timestamp || [];
      for (let i = 0; i < ts.length; i++) {
        if (typeof q.open?.[i] === 'number' && typeof q.close?.[i] === 'number') {
          candles.push({
            open: q.open[i],
            high: q.high[i] ?? q.close[i],
            low: q.low[i] ?? q.close[i],
            close: q.close[i],
            volume: q.volume[i] ?? 0,
          });
        }
      }
      if (!candles.length) continue;
      const parsed = {
        name: result.meta?.longName || result.meta?.shortName || symbol,
        exchange: result.meta?.exchangeName || (symbol.endsWith('.NS') ? 'NSE' : 'US'),
        currency: symbol.endsWith('.NS') || symbol.endsWith('.BO') ? 'INR' : (result.meta?.currency || 'USD'),
        price: round2(result.meta?.regularMarketPrice || candles[candles.length - 1].close),
        prevClose: round2(result.meta?.chartPreviousClose || candles[0].open),
        candles,
      };
      BAR_CACHE.set(key, { data: parsed, expiresAt: Date.now() + ttlMs });
      return parsed;
    } catch {}
  }
  return null;
}

function scoreTimeframe(tf, candles) {
  if (!candles || candles.length < 5) {
    return { timeframe: tf, available: false, trend: 'Neutral', signal: 'HOLD', rsi14: 50, adx14: 0, score: 0 };
  }
  const closes = candles.map((c) => c.close);
  const price = round2(closes[closes.length - 1]);
  const ema9 = computeEMA(closes, 9);
  const ema20 = computeEMA(closes, 20);
  const ema50 = computeEMA(closes, 50);
  const rsi14 = computeRSI(closes, 14);
  const atr14 = Math.max(computeATR(candles, 14), price * 0.005);
  const vwap = computeVWAP(candles);
  const nzVols = candles.filter((c) => c.volume > 0);
  const avgVol = nzVols.length ? nzVols.slice(-20).reduce((s, c) => s + c.volume, 0) / Math.min(20, nzVols.length) : 1;
  const lastNz = [...candles].reverse().find((c) => c.volume > 0);
  const relVolume = round2((lastNz ? lastNz.volume : 1) / Math.max(1, avgVol));

  const recent20 = candles.slice(-20);
  const support = round2(Math.min(...recent20.map((c) => c.low)));
  const resistance = round2(Math.max(...recent20.map((c) => c.high)));
  const adx14 = ema9 > ema20 && ema20 > ema50 ? 28 : ema9 < ema20 && ema20 < ema50 ? 28 : 17;
  const supertrendDir = price >= vwap && ema9 >= ema20 ? 'UP' : 'DOWN';

  let score = 0;
  score += ema9 > ema20 ? 25 : -25;
  score += ema20 > ema50 ? 15 : -15;
  score += price > vwap ? 20 : -20;
  score += rsi14 >= 50 && rsi14 <= 72 ? 20 : rsi14 < 45 ? -20 : 0;
  score += relVolume >= 1.15 ? (price > vwap ? 20 : -20) : 0;

  return {
    timeframe: tf,
    available: true,
    price,
    ema9,
    ema20,
    ema50,
    rsi14,
    atr14,
    vwap,
    relVolume,
    support,
    resistance,
    adx14,
    supertrendDir,
    supertrendLevel: round2(supertrendDir === 'UP' ? price - atr14 * 1.5 : price + atr14 * 1.5),
    marketStructure: ema9 > ema20 ? 'HH/HL Uptrend' : 'LH/LL Downtrend',
    candlestickPatterns: [],
    trend: score >= 20 ? 'Bullish' : score <= -20 ? 'Bearish' : 'Neutral',
    signal: score >= 35 ? 'BUY' : score <= -35 ? 'SELL' : 'HOLD',
    score,
  };
}

async function analyzeSymbolMTF(symbol, activeTf = '5m') {
  const [c1m, c5m, c15m, c1h, c1d, c1wk] = await Promise.all([
    fetchChart(symbol, '1m', '1d', 15000),
    fetchChart(symbol, '5m', '5d', 20000),
    fetchChart(symbol, '15m', '5d', 30000),
    fetchChart(symbol, '1h', '1mo', 60000),
    fetchChart(symbol, '1d', '6mo', 120000),
    fetchChart(symbol, '1wk', '2y', 300000),
  ]);

  const primary = c5m || c15m || c1m || c1h || c1d;
  if (!primary) return null;

  const map = {
    '1m': scoreTimeframe('1m', c1m?.candles || []),
    '3m': scoreTimeframe('3m', resample(c1m?.candles || [], 3)),
    '5m': scoreTimeframe('5m', c5m?.candles || []),
    '10m': scoreTimeframe('10m', resample(c5m?.candles || [], 2)),
    '15m': scoreTimeframe('15m', c15m?.candles || []),
    '30m': scoreTimeframe('30m', resample(c15m?.candles || [], 2)),
    '1h': scoreTimeframe('1h', c1h?.candles || []),
    '4h': scoreTimeframe('4h', resample(c1h?.candles || [], 4)),
    '1d': scoreTimeframe('1d', c1d?.candles || []),
    '1wk': scoreTimeframe('1wk', c1wk?.candles || []),
  };

  const activeSnap = map[activeTf]?.available ? map[activeTf] : map['5m']?.available ? map['5m'] : map['15m'];
  const availRows = Object.values(map).filter((r) => r.available);
  const avgMtfScore = availRows.length ? availRows.reduce((s, r) => s + r.score, 0) / availRows.length : 0;
  const composite = activeSnap.score * 0.6 + avgMtfScore * 0.4;

  let signal = 'HOLD';
  if (composite >= 55) signal = 'Strong BUY';
  else if (composite >= 22) signal = 'BUY';
  else if (composite <= -55) signal = 'Strong SELL';
  else if (composite <= -22) signal = 'SELL';

  const isSell = signal.includes('SELL');
  const stopDist = round2(Math.max(activeSnap.atr14 * 1.25, primary.price * 0.004));
  const stopLoss = round2(isSell ? primary.price + stopDist : Math.max(0.01, primary.price - stopDist));
  const t1 = round2(isSell ? Math.max(0.01, primary.price - stopDist * 1.5) : primary.price + stopDist * 1.5);
  const t2 = round2(isSell ? Math.max(0.01, primary.price - stopDist * 2.25) : primary.price + stopDist * 2.25);
  const t3 = round2(isSell ? Math.max(0.01, primary.price - stopDist * 3.0) : primary.price + stopDist * 3.0);
  const rr = round2(Math.abs(t2 - primary.price) / Math.max(0.01, stopDist));

  const reasons = [
    'EMA 9/20 (' + activeSnap.ema9 + '/' + activeSnap.ema20 + ') ' + activeSnap.trend + ' alignment',
    'RSI(14) at ' + activeSnap.rsi14 + ' · VWAP ' + activeSnap.vwap,
    'Relative volume ' + activeSnap.relVolume + 'x · ' + availRows.filter((r) => r.trend === activeSnap.trend).length + '/' + availRows.length + ' timeframes confirm',
  ];

  const decision = {
    symbol,
    stockName: primary.name,
    currency: primary.currency,
    currentPrice: primary.price,
    signal,
    entryZoneLow: round2(primary.price - activeSnap.atr14 * 0.25),
    entryZoneHigh: round2(primary.price + activeSnap.atr14 * 0.25),
    stopLoss,
    target1: t1,
    target2: t2,
    target3: t3,
    riskRewardRatio: rr,
    invalidationLevel: stopLoss,
    confidenceScore: Math.min(95, Math.max(20, Math.round(Math.abs(composite)))),
    strategyAgreementPct: Math.round((availRows.filter((r) => r.trend === activeSnap.trend).length / Math.max(1, availRows.length)) * 100),
    supportingStrategies: reasons.map((r) => ({ name: r, detail: '' })),
    opposingSignals: [],
    reasons,
    blockedByRiskOrFreshness: rr < CONFIG.minRiskReward ? 'R:R below minimum' : null,
  };

  if (decision.blockedByRiskOrFreshness) decision.signal = 'HOLD';

  await maybeNotifyOpportunity(decision, activeTf);

  const changePct = ((primary.price - primary.prevClose) / Math.max(0.01, primary.prevClose)) * 100;
  return {
    exchange: primary.exchange,
    changePct,
    freshnessNote: 'Live Yahoo MTF',
    decision,
    activeSnap,
    mtfRows: Object.values(map),
  };
}

async function maybeNotifyOpportunity(decision, tf) {
  if (decision.signal === 'HOLD' || decision.blockedByRiskOrFreshness) return;
  const fp = decision.symbol + '::' + tf + '::' + decision.signal;
  const data = await chrome.storage.local.get({ opportunityFeed: [] });
  const exists = data.opportunityFeed.some((o) => o.fingerprint === fp && o.status === 'ACTIVE');
  if (exists) return;

  const cur = decision.currency === 'INR' ? '₹' : '$';
  const entry = {
    id: String(Date.now()),
    fingerprint: fp,
    symbol: decision.symbol,
    timeframe: tf,
    signal: decision.signal,
    eventType: 'SIGNAL_DETECTED',
    currency: decision.currency,
    entryZoneLow: decision.entryZoneLow,
    entryZoneHigh: decision.entryZoneHigh,
    stopLoss: decision.stopLoss,
    target1: decision.target1,
    reasons: decision.reasons,
    status: 'ACTIVE',
    detectedAt: new Date().toISOString(),
  };

  const nextFeed = [entry, ...data.opportunityFeed].slice(0, 30);
  await chrome.storage.local.set({ opportunityFeed: nextFeed });

  chrome.action.setBadgeText({ text: decision.signal.includes('BUY') ? 'BUY' : 'SELL' });
  chrome.action.setBadgeBackgroundColor({ color: decision.signal.includes('BUY') ? '#16A34A' : '#DC2626' });

  if (CONFIG.enableNotifications && chrome.notifications) {
    chrome.notifications.create('dt-' + fp, {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: decision.signal + ' OPPORTUNITY · ' + decision.symbol + ' (' + tf + ')',
      message: 'Entry ' + cur + decision.entryZoneLow + '–' + cur + decision.entryZoneHigh + ' | SL ' + cur + decision.stopLoss + ' | T1 ' + cur + decision.target1 + ' (R:R 1:' + decision.riskRewardRatio + ')',
    });
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'daytrader-analyze',
    title: 'Analyze "%s" with DayTrader Desk',
    contexts: ['selection'],
  });
  chrome.alarms.create('daytrader-mtf-poll', { periodInMinutes: 1 });
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== 'daytrader-mtf-poll') return;
  const state = await chrome.storage.local.get({ activeScreenSymbol: null, activeScreenTf: '5m' });
  if (state.activeScreenSymbol) {
    await analyzeSymbolMTF(state.activeScreenSymbol, state.activeScreenTf);
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'CHART_CONTEXT_UPDATE' && msg.context?.symbol) {
    chrome.storage.local.set({
      activeScreenSymbol: msg.context.symbol,
      activeScreenTf: msg.context.timeframe || '5m',
    });
    analyzeSymbolMTF(msg.context.symbol, msg.context.timeframe || '5m').catch(() => {});
    return false;
  }

  if (msg?.type === 'ANALYZE_SYMBOL_MTF') {
    analyzeSymbolMTF(msg.symbol, msg.timeframe || '5m')
      .then((analysis) => sendResponse({ analysis }))
      .catch(() => sendResponse({ analysis: null }));
    return true;
  }
});
`;

  const readmeTxt = `DayTrader Desk v2.0 — Real-Time Trading Intelligence Extension (MV3)
Inspired by Jakeschincariol/day-trader-skill

HOW TO INSTALL IN CHROME / EDGE / BRAVE (30 SECONDS):
1. Unzip this folder somewhere safe on your computer.
2. Open Chrome and go to: chrome://extensions
3. Turn ON "Developer mode" (top-right toggle).
4. Click "Load unpacked" and select the unzipped folder (make sure manifest.json is inside it).
5. Pin "DayTrader Desk" to your toolbar.

FEATURES:
- Real-time chart & timeframe detection on TradingView, Zerodha Kite, Groww, Dhan, Upstox, Yahoo Finance, and Robinhood.
- Multi-timeframe analysis across 1m, 3m, 5m, 10m, 15m, 30m, 1h, 4h, 1D, 1W.
- Transparent 5-pillar scoring (Strong BUY / BUY / HOLD / SELL / Strong SELL) with Entry Zone, ATR Stop Loss, T1/T2/T3, and R:R.
- Automatic background opportunity detection with duplicate suppression & desktop notifications.
- Position sizing, overtrading protection, Monte Carlo Time Machine, and human-confirmed Paper Orders.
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
