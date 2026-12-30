const I = require('./indicators');
const { detect } = require('./patterns');

function aggregate(k, n) {
  const out = [];
  for (let end = k.length; end >= n; end -= n) {
    const g = k.slice(end - n, end);
    out.unshift({ o: g[0].o, c: g[n - 1].c, h: Math.max(...g.map(x => x.h)), l: Math.min(...g.map(x => x.l)), t: g[n - 1].t });
  }
  return out;
}

function analyze(k) {
  const closes = k.map(x => x.c), c = I.last(k), prev = k[k.length - 2];
  const votes = [];
  const vote = (name, value) => { if (value) votes.push({ name, value: +value.toFixed(2) }); };

  const atr = I.atr(k) || 1e-9, adx = I.adx(k), rsi = I.rsi(closes), macd = I.macd(closes);
  const stoch = I.stochastic(k), bb = I.bollinger(closes), lv = I.levels(k.slice(-120));
  const e9 = I.last(I.ema(closes, 9)), e21 = I.last(I.ema(closes, 21)), e50 = I.last(I.ema(closes, 50));
  const trending = adx.adx >= 25;

  // 1. Trend following
  vote('EMA 9/21/50 trend', e9 > e21 && e21 > e50 ? 2 : e9 < e21 && e21 < e50 ? -2 : 0);
  if (trending) vote('ADX trend strength', adx.pdi > adx.mdi ? 1 : -1);
  // 2. Momentum
  vote('MACD histogram', macd.hist > 0 && macd.hist > macd.prev ? 1.5 : macd.hist < 0 && macd.hist < macd.prev ? -1.5 : 0);
  if (trending) vote('RSI momentum', rsi > 55 && rsi < 72 ? 1 : rsi < 45 && rsi > 28 ? -1 : 0);
  // 3. Mean reversion (sirf range market me)
  if (!trending) {
    vote('RSI overbought/oversold', rsi < 30 ? 1.5 : rsi > 70 ? -1.5 : 0);
    vote('Stochastic', stoch < 20 ? 1 : stoch > 80 ? -1 : 0);
    vote('Bollinger reversal', c.c <= bb.low ? 1.5 : c.c >= bb.up ? -1.5 : 0);
  }
  // 4. Support / Resistance + liquidity sweep
  if (lv.support !== null && c.c - lv.support < atr * 0.5 && c.c > c.o) vote('Support bounce', 1.5);
  if (lv.resistance !== null && lv.resistance - c.c < atr * 0.5 && c.c < c.o) vote('Resistance rejection', -1.5);
  const before = k.slice(-21, -1);
  const hi = Math.max(...before.map(x => x.h)), lo = Math.min(...before.map(x => x.l));
  if (c.l < lo && c.c > lo) vote('Liquidity sweep (low)', 1.5);
  if (c.h > hi && c.c < hi) vote('Liquidity sweep (high)', -1.5);
  // 5. Breakout
  if (c.c > hi && c.c - c.o > atr * 0.6) vote('Breakout up', 1.5);
  if (c.c < lo && c.o - c.c > atr * 0.6) vote('Breakdown', -1.5);
  // 6. Price action structure
  const [h1, h2] = lv.swingHighs, [l1, l2] = lv.swingLows;
  if (h2 !== undefined && l2 !== undefined) vote('Market structure', h2 > h1 && l2 > l1 ? 1 : h2 < h1 && l2 < l1 ? -1 : 0);
  // 7. Candlestick patterns
  const patterns = detect(k);
  patterns.forEach(([n, d, s]) => vote(n, d * s));
  // 8. Higher timeframe (5x)
  const htf = aggregate(k, 5).map(x => x.c);
  if (htf.length >= 21) vote('Higher timeframe trend', I.last(I.ema(htf, 9)) > I.last(I.ema(htf, 21)) ? 1.5 : -1.5);
  // 9. Psychology: lagataar same color candles = exhaustion, bahut badi candle = FOMO
  const tail = k.slice(-6);
  if (tail.every(x => x.c > x.o)) vote('Buyer exhaustion', -1);
  if (tail.every(x => x.c < x.o)) vote('Seller exhaustion', 1);
  const spike = Math.abs(c.c - prev.c) > atr * 2.5;

  const score = votes.reduce((s, v) => s + v.value, 0);
  const total = votes.reduce((s, v) => s + Math.abs(v.value), 0);
  const agreement = total ? Math.abs(score) / total : 0;
  const direction = !spike && Math.abs(score) >= 3 && agreement >= 0.4 ? (score > 0 ? 'BUY' : 'SELL') : 'WAIT';

  // Technical sentiment: last 20 candles me buyers vs sellers
  const w = k.slice(-20);
  const up = w.reduce((s, x) => s + Math.max(x.c - x.o, 0), 0), dn = w.reduce((s, x) => s + Math.max(x.o - x.c, 0), 0);
  const buyers = Math.round(up + dn ? (100 * up) / (up + dn) : 50);

  return {
    direction, score: +score.toFixed(2),
    confidence: +(agreement * Math.min(1, total / 8) * 10).toFixed(1),
    sentiment: { buyers, label: buyers >= 58 ? 'BULLISH' : buyers <= 42 ? 'BEARISH' : 'NEUTRAL' },
    indicators: { rsi: +rsi.toFixed(1), macd: macd.line, adx: +adx.adx.toFixed(1), stochastic: +stoch.toFixed(1) },
    support: lv.support, resistance: lv.resistance,
    patterns: patterns.map(p => p[0]), votes, spike
  };
}

// Pichhle candles par same engine chala ke asli hit-rate
function backtest(k, horizon) {
  let wins = 0, n = 0;
  for (let i = Math.max(299, k.length - 500); i + horizon < k.length; i += horizon) {
    const a = analyze(k.slice(i - 299, i + 1));
    if (a.direction === 'WAIT') continue;
    n++;
    const move = k[i + horizon].c - k[i].c;
    if (a.direction === 'BUY' ? move > 0 : move < 0) wins++;
  }
  return { trades: n, winRate: n >= 20 ? Math.round((100 * wins) / n) : null };
}
module.exports = { analyze, backtest, aggregate };
