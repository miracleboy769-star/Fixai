// index.html ke random functions ko backend ke asli data se replace karta hai
(() => {
  let token = '', pending = null, data = null, run = 0;

  window.verifyAndUnlock = async function () {
    const uid = uidInputs.map(i => i.value.trim()).join('');
    const key = keyInputs.map(i => i.value.trim()).join('');
    if (!/^\d{6,8}$/.test(uid)) return triggerGateError('Please enter a valid 6–8 digit Quotex UID.', uidInputs);
    if (key.length < 14) return triggerGateError('Please fill all Bot Activation Key boxes.', keyInputs);
    try {
      const r = await fetch('/api/unlock', { method: 'POST', body: JSON.stringify({ key }) });
      const j = await r.json();
      if (!r.ok) return triggerGateError(j.error, keyInputs);
      token = j.token;
    } catch { return triggerGateError('Server se connection nahi hua.', keyInputs); }
    verifiedUidText.textContent = uid;
    verifiedUidBar.classList.add('visible');
    activationGateOverlay.classList.add('unlocked');
    document.body.classList.remove('gate-locked');
  };
  unlockBotBtn.addEventListener('click', e => { e.stopImmediatePropagation(); window.verifyAndUnlock(); }, true);

  window.initCandles = function () {
    candles = []; data = null;
    liveFeedPrice.textContent = rsiValue.textContent = macdValue.textContent = '...';
    pending = fetch(`/api/signal?pair=${encodeURIComponent(selectedAsset)}&tf=${selectedTimeframe}`, { headers: { 'x-token': token } })
      .then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; })
      .then(j => {
        data = j;
        const hi = Math.max(...j.candles.map(c => c.h)), lo = Math.min(...j.candles.map(c => c.l));
        const n = v => 0.08 + 0.84 * ((v - lo) / (hi - lo || 1));
        candles = j.candles.map(c => ({ open: n(c.o), close: n(c.c), high: n(c.h), low: n(c.l), vol: (c.h - c.l) / (hi - lo || 1) }));
        return j;
      }).catch(e => ({ error: e.message }));
  };

  window.pushNextCandle = function () {
    scanAccuracy.textContent = scanOdds.textContent = '—';
    if (!data) return;
    liveFeedPrice.textContent = data.price.toFixed(5);
    rsiValue.textContent = data.indicators.rsi;
    macdValue.textContent = data.indicators.macd.toFixed(5);
  };

  window.showFinalSignalScreen = async function () {
    const mine = ++run, d = await pending;
    if (mine !== run) return;
    const dir = d.error ? 'WAIT' : d.direction;
    const cls = dir === 'BUY' ? 'buy' : 'sell';
    resultAssetHeading.textContent = `${selectedAsset} (${currentMarket})`;
    resultTfSub.textContent = `TIMEFRAME: ${selectedTimeframe.toUpperCase()}`;
    directionOrb.className = `direction-orb ${cls}`;
    signalActionLabel.className = `signal-action-label ${cls}`;
    signalActionLabel.textContent = dir === 'WAIT' ? 'NO TRADE (WAIT)' : dir + (currentMarket === 'OTC' ? ' (REF ONLY)' : dir === 'BUY' ? ' (LONG)' : ' (SHORT)');
    const strength = dir === 'WAIT' ? 0 : Math.max(1, Math.round(d.confidence / 2));
    strengthDots.innerHTML = [0, 1, 2, 3, 4].map(i => `<span class="s-dot ${i < strength ? 'on' : ''}"></span>`).join('');
    strengthText.textContent = `${strength}/5`;
    winRateValue.textContent = d.backtest?.winRate != null ? `${d.backtest.winRate}%` : '—';
    confidenceValue.innerHTML = `${d.error ? 0 : d.confidence}<span>/10</span>`;
    const s = d.sentiment?.label || 'NEUTRAL';
    sentimentWord.className = `sentiment-word ${s === 'BEARISH' ? 'bearish' : 'bullish'}`;
    sentimentWord.textContent = s;
    showScreen(resultScreen);

    let box = document.getElementById('analysisBox');
    if (!box) {
      box = document.createElement('div');
      box.id = 'analysisBox';
      box.style.cssText = 'font-size:12px;line-height:1.7;padding:14px;border:1px solid var(--card-border);border-radius:18px;white-space:pre-line';
      generateNewSignalBtn.before(box);
    }
    const f = v => (v == null ? '—' : v.toFixed(5));
    box.textContent = d.error ? `Error: ${d.error}` : [
      ...d.warnings.map(w => '⚠ ' + w),
      `Buyers ${d.sentiment.buyers}% | Sellers ${100 - d.sentiment.buyers}%`,
      `Support ${f(d.support)} | Resistance ${f(d.resistance)}`,
      `RSI ${d.indicators.rsi} | ADX ${d.indicators.adx} | Stoch ${d.indicators.stochastic}`,
      `Patterns: ${d.patterns.join(', ') || 'koi nahi'}`,
      `Backtest (next candle): ${d.backtest.trades} trades`,
      ...d.votes.map(v => `${v.value > 0 ? '▲' : '▼'} ${v.name}`)
    ].join('\n');

    const total = timeframeToSeconds(selectedTimeframe), C = 2 * Math.PI * 48;
    let left = total;
    clearInterval(tradeTimerInterval);
    timerCircleFg.style.strokeDasharray = C; timerCircleFg.style.strokeDashoffset = 0;
    tradeTimerText.textContent = formatTimer(left);
    tradeTimerInterval = setInterval(() => {
      left = Math.max(0, left - 1);
      tradeTimerText.textContent = formatTimer(left);
      timerCircleFg.style.strokeDashoffset = C * (1 - left / total);
      if (!left) clearInterval(tradeTimerInterval);
    }, 1000);
  };
})();
