(function () {
  'use strict';

  const Engine = window.BlackjackEngine;

  const SUIT_SYMBOLS = {
    spades: '♠',
    hearts: '♥',
    diamonds: '♦',
    clubs: '♣',
  };

  // --- Lightweight Web Audio Synthesizer (zero external audio files needed) ---
  class SoundFX {
    constructor() {
      this.enabled = true;
      this.ctx = null;
    }

    ensureContext() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    playChip() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1950, now);
      osc.frequency.exponentialRampToValueAtTime(1150, now + 0.055);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    }

    playCard() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const bufferSize = Math.floor(ctx.sampleRate * 0.06);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
    }

    playWin(isBlackjack = false) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const notes = isBlackjack ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const now = ctx.currentTime + idx * 0.085;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.35);
      });
    }

    playLose() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const notes = [310, 235];
      notes.forEach((freq, idx) => {
        const now = ctx.currentTime + idx * 0.13;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.28);
      });
    }

    playPush() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.22);
    }
  }

  const sfx = new SoundFX();

  // --- DOM References ---
  const els = {
    brandLogo: document.getElementById('brandLogo'),
    hudPlayerName: document.getElementById('hudPlayerName'),
    hudRound: document.getElementById('hudRound'),
    hudBalance: document.getElementById('hudBalance'),
    btnSound: document.getElementById('btnSound'),
    btnHistory: document.getElementById('btnHistory'),
    btnChangePlayer: document.getElementById('btnChangePlayer'),

    dealerCards: document.getElementById('dealerCards'),
    dealerScore: document.getElementById('dealerScore'),
    playerCards: document.getElementById('playerCards'),
    playerScore: document.getElementById('playerScore'),
    betCircle: document.getElementById('betCircle'),
    activeBetDisplay: document.getElementById('activeBetDisplay'),
    plaquePlayerName: document.getElementById('plaquePlayerName'),

    resultBanner: document.getElementById('resultBanner'),
    resultTitle: document.getElementById('resultTitle'),
    resultSubtitle: document.getElementById('resultSubtitle'),

    bettingPanel: document.getElementById('bettingPanel'),
    playingPanel: document.getElementById('playingPanel'),
    resolvedPanel: document.getElementById('resolvedPanel'),

    chips: Array.from(document.querySelectorAll('.chip[data-value]')),
    btnAllIn: document.getElementById('btnAllIn'),
    btnClearBet: document.getElementById('btnClearBet'),
    btnRebet: document.getElementById('btnRebet'),
    btnRefill: document.getElementById('btnRefill'),
    btnDeal: document.getElementById('btnDeal'),

    btnHit: document.getElementById('btnHit'),
    btnStand: document.getElementById('btnStand'),
    btnDouble: document.getElementById('btnDouble'),

    btnNewBet: document.getElementById('btnNewBet'),
    btnRefillResolved: document.getElementById('btnRefillResolved'),
    btnQuickReplay: document.getElementById('btnQuickReplay'),

    nameModal: document.getElementById('nameModal'),
    nameForm: document.getElementById('nameForm'),
    playerNameInput: document.getElementById('playerNameInput'),
    btnCancelNameModal: document.getElementById('btnCancelNameModal'),

    historyDrawer: document.getElementById('historyDrawer'),
    btnCloseHistory: document.getElementById('btnCloseHistory'),
    historySummary: document.getElementById('historySummary'),
    historyList: document.getElementById('historyList'),

    inspectorModal: document.getElementById('inspectorModal'),
    btnCloseInspector: document.getElementById('btnCloseInspector'),
    inspPlayer: document.getElementById('inspPlayer'),
    inspectorStatus: document.getElementById('inspectorStatus'),
    btnRunSim: document.getElementById('btnRunSim'),
    simOutput: document.getElementById('simOutput'),
  };

  // --- App State ---
  let session = null;
  let stagedBet = 0;
  let lastBet = 0;
  let isAnimating = false;
  let logoClicks = 0;
  let logoClickTimer = null;

  // --- Helpers ---
  function formatKr(amount) {
    return `${amount.toLocaleString('sv-SE')} kr`;
  }

  function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function createCardElement(card, faceDown = false) {
    const slot = document.createElement('div');
    slot.className = 'card-slot' + (faceDown ? ' is-flipped' : '');

    const inner = document.createElement('div');
    inner.className = 'card-inner';

    const front = document.createElement('div');
    const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
    front.className = 'card-face card-front' + (isRed ? ' red' : '');

    const symbol = SUIT_SYMBOLS[card.suit];
    front.innerHTML = `
      <div class="card-corner">
        <span class="card-rank">${card.rank}</span>
        <span class="card-suit-sm">${symbol}</span>
      </div>
      <div class="card-center-suit">${symbol}</div>
      <div class="card-corner card-corner--bottom">
        <span class="card-rank">${card.rank}</span>
        <span class="card-suit-sm">${symbol}</span>
      </div>
    `;

    const back = document.createElement('div');
    back.className = 'card-face card-back';

    inner.appendChild(front);
    inner.appendChild(back);
    slot.appendChild(inner);
    return slot;
  }

  function updateCardFront(slotEl, card) {
    const front = slotEl.querySelector('.card-front');
    if (!front) return;
    const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
    front.className = 'card-face card-front' + (isRed ? ' red' : '');
    const symbol = SUIT_SYMBOLS[card.suit];
    front.innerHTML = `
      <div class="card-corner">
        <span class="card-rank">${card.rank}</span>
        <span class="card-suit-sm">${symbol}</span>
      </div>
      <div class="card-center-suit">${symbol}</div>
      <div class="card-corner card-corner--bottom">
        <span class="card-rank">${card.rank}</span>
        <span class="card-suit-sm">${symbol}</span>
      </div>
    `;
  }

  function updateScoreBadge(badgeEl, cards, hideSecond = false, showSoftDual = false) {
    if (!cards || cards.length === 0) {
      badgeEl.textContent = '';
      badgeEl.className = badgeEl.classList.contains('score-badge--player')
        ? 'score-badge score-badge--player'
        : 'score-badge';
      return;
    }

    const visible = hideSecond && cards.length > 1 ? [cards[0]] : cards;
    const ev = Engine.evaluateHand(visible);
    badgeEl.textContent = Engine.formatHandScore(cards, hideSecond, showSoftDual);

    const isPlayer = badgeEl.classList.contains('score-badge--player');
    badgeEl.className = 'score-badge visible' + (isPlayer ? ' score-badge--player' : '');
    if (ev.isBust) {
      badgeEl.classList.add('bust');
    } else if (!hideSecond && ev.isBlackjack) {
      badgeEl.classList.add('blackjack');
      badgeEl.textContent = 'BJ 21';
    }
  }

  function updateHUD() {
    if (!session) return;
    els.hudPlayerName.textContent = session.playerName;
    els.plaquePlayerName.textContent = session.playerName;
    els.hudRound.textContent =
      session.phase === 'player_turn' ? String(session.currentRoundNumber) : String(session.roundsPlayed);

    const displayBalance =
      session.phase === 'betting' ? session.balance - stagedBet : session.balance;
    els.hudBalance.textContent = formatKr(displayBalance);

    const activeBet = session.phase === 'betting' ? stagedBet : session.bet;
    els.activeBetDisplay.textContent = formatKr(activeBet);
    els.betCircle.classList.toggle('has-bet', activeBet > 0);
  }

  function updateControls() {
    if (!session) return;

    els.bettingPanel.classList.toggle('hidden', session.phase !== 'betting');
    els.playingPanel.classList.toggle('hidden', session.phase !== 'player_turn');
    els.resolvedPanel.classList.toggle('hidden', session.phase !== 'resolved');

    if (session.phase === 'betting') {
      const available = session.balance - stagedBet;
      els.chips.forEach((btn) => {
        const val = parseInt(btn.dataset.value, 10);
        btn.disabled = isAnimating || val > available;
      });
      els.btnAllIn.disabled = isAnimating || available <= 0;
      els.btnClearBet.disabled = isAnimating || stagedBet === 0;
      els.btnRebet.disabled = isAnimating || lastBet <= 0 || lastBet > session.balance;
      els.btnDeal.disabled = isAnimating || stagedBet <= 0;

      const outOfFunds = session.balance === 0 && stagedBet === 0;
      els.btnRefill.classList.toggle('hidden', !outOfFunds);
    } else if (session.phase === 'player_turn') {
      els.btnHit.disabled = isAnimating;
      els.btnStand.disabled = isAnimating;
      const canDouble =
        !isAnimating && session.playerHand.length === 2 && session.balance >= session.bet;
      els.btnDouble.disabled = !canDouble;
    } else if (session.phase === 'resolved') {
      const canQuickReplay = !isAnimating && lastBet > 0 && session.balance >= lastBet;
      els.btnQuickReplay.disabled = !canQuickReplay;
      els.btnQuickReplay.textContent =
        lastBet > 0 ? `Spela igen (${formatKr(lastBet)})` : 'Spela igen';
      els.btnNewBet.disabled = isAnimating;
      els.btnRefillResolved.classList.toggle('hidden', session.balance > 0);
    }
  }

  function hideResultBanner() {
    els.resultBanner.className = 'result-banner hidden';
  }

  function showResultBanner() {
    if (!session || !session.result) return;
    let title = '';
    let subtitle = '';
    let modifier = '';

    switch (session.result) {
      case 'player_blackjack':
        title = 'BLACKJACK!';
        subtitle = `${session.playerName} vinner +${formatKr(session.netProfit)}`;
        modifier = 'result-banner--blackjack';
        sfx.playWin(true);
        break;
      case 'player_win':
        title = 'DU VANN!';
        subtitle = `${session.playerName} vinner +${formatKr(session.netProfit)}`;
        modifier = 'result-banner--win';
        sfx.playWin(false);
        break;
      case 'dealer_win':
        title = 'DEALERN VANN';
        subtitle = `-${formatKr(session.bet)}`;
        modifier = 'result-banner--lose';
        sfx.playLose();
        break;
      case 'push':
        title = 'OAVGJORT';
        subtitle = 'Insatsen går tillbaka';
        modifier = 'result-banner--push';
        sfx.playPush();
        break;
    }

    els.resultTitle.textContent = title;
    els.resultSubtitle.textContent = subtitle;
    els.resultBanner.className = `result-banner ${modifier}`;
  }

  function renderHistory() {
    if (!session) return;
    const wins = session.history.filter(
      (h) => h.result === 'player_win' || h.result === 'player_blackjack'
    ).length;
    const losses = session.history.filter((h) => h.result === 'dealer_win').length;
    const pushes = session.history.filter((h) => h.result === 'push').length;

    els.historySummary.innerHTML = `
      <div class="summary-box"><span>Vinster</span><strong>${wins}</strong></div>
      <div class="summary-box"><span>Förluster</span><strong>${losses}</strong></div>
      <div class="summary-box"><span>Oavgjort</span><strong>${pushes}</strong></div>
    `;

    if (session.history.length === 0) {
      els.historyList.innerHTML =
        '<li style="color: var(--text-muted); font-size: 0.86rem; text-align:center; padding: 18px 0;">Inga spelade omgångar ännu.</li>';
      return;
    }

    els.historyList.innerHTML = session.history
      .slice()
      .reverse()
      .map((item) => {
        const isWin = item.result === 'player_win' || item.result === 'player_blackjack';
        const isLose = item.result === 'dealer_win';
        const cls = isWin ? 'history-item--win' : isLose ? 'history-item--lose' : 'history-item--push';
        const label =
          item.result === 'player_blackjack'
            ? 'Blackjack'
            : isWin
              ? 'Vinst'
              : isLose
                ? 'Förlust'
                : 'Oavgjort';
        const profitClass =
          item.netProfit > 0
            ? 'history-profit-pos'
            : item.netProfit < 0
              ? 'history-profit-neg'
              : 'history-profit-zero';
        const profitText =
          item.netProfit > 0
            ? `+${formatKr(item.netProfit)}`
            : item.netProfit < 0
              ? `-${formatKr(Math.abs(item.netProfit))}`
              : '0 kr';
        return `
          <li class="history-item ${cls}">
            <div>
              <strong>#${item.round} • ${label}</strong>
              <div style="font-size:0.76rem; color: var(--text-muted); margin-top:2px;">
                Du: ${item.playerTotal} • Dealer: ${item.dealerTotal}
              </div>
            </div>
            <span class="mono ${profitClass}">${profitText}</span>
          </li>
        `;
      })
      .join('');
  }

  // --- Gameplay Flows ---
  function startNewPlayerSession(name) {
    session = Engine.createSession(name, 1000);
    stagedBet = 50; // Convenient default starting bet
    lastBet = 0;
    isAnimating = false;

    els.dealerCards.innerHTML = '';
    els.playerCards.innerHTML = '';
    updateScoreBadge(els.dealerScore, []);
    updateScoreBadge(els.playerScore, []);
    hideResultBanner();

    els.nameModal.classList.add('hidden');
    updateHUD();
    updateControls();
    renderHistory();
  }

  async function dealCurrentBet() {
    if (!session || isAnimating || stagedBet <= 0 || stagedBet > session.balance) return;

    isAnimating = true;
    const betToPlay = stagedBet;
    lastBet = betToPlay;
    stagedBet = 0;

    hideResultBanner();
    els.dealerCards.innerHTML = '';
    els.playerCards.innerHTML = '';
    updateScoreBadge(els.dealerScore, []);
    updateScoreBadge(els.playerScore, []);

    Engine.startRound(session, betToPlay);

    // Temporarily display player_turn panel disabled while dealing
    els.bettingPanel.classList.add('hidden');
    els.resolvedPanel.classList.add('hidden');
    els.playingPanel.classList.remove('hidden');
    updateHUD();
    updateControls();

    const pCards = session.playerHand;
    const dCards = session.dealerHand;

    // Animated staggered deal: P1 -> D1 -> P2 -> D2 (face down)
    sfx.playCard();
    els.playerCards.appendChild(createCardElement(pCards[0], false));
    updateScoreBadge(els.playerScore, [pCards[0]], false, true);
    await delay(170);

    sfx.playCard();
    els.dealerCards.appendChild(createCardElement(dCards[0], false));
    updateScoreBadge(els.dealerScore, [dCards[0]], false, false);
    await delay(170);

    sfx.playCard();
    els.playerCards.appendChild(createCardElement(pCards[1], false));
    updateScoreBadge(els.playerScore, pCards, false, true);
    await delay(170);

    sfx.playCard();
    const holeEl = createCardElement(dCards[1], true);
    els.dealerCards.appendChild(holeEl);
    await delay(260);

    // Check if resolved immediately (natural Blackjack by player or dealer)
    if (session.phase === 'resolved') {
      await delay(220);
      sfx.playCard();
      holeEl.classList.remove('is-flipped');
      await delay(380);
      updateScoreBadge(els.dealerScore, dCards, false, false);
      updateScoreBadge(els.playerScore, pCards, false, false);
      showResultBanner();
      renderHistory();
    }

    isAnimating = false;
    updateHUD();
    updateControls();
  }

  async function revealDealerAndFinish() {
    // Flip hole card to its actual resolved value, then deal extra dealer cards sequentially
    const holeSlot = els.dealerCards.children[1];
    if (holeSlot) {
      updateCardFront(holeSlot, session.dealerHand[1]);
      await delay(120);
      sfx.playCard();
      holeSlot.classList.remove('is-flipped');
      await delay(460);
      updateScoreBadge(els.dealerScore, session.dealerHand.slice(0, 2), false, false);
    }

    for (let i = 2; i < session.dealerHand.length; i++) {
      await delay(440);
      sfx.playCard();
      els.dealerCards.appendChild(createCardElement(session.dealerHand[i], false));
      updateScoreBadge(els.dealerScore, session.dealerHand.slice(0, i + 1), false, false);
    }

    await delay(300);
    updateScoreBadge(els.playerScore, session.playerHand, false, false);
    showResultBanner();
    renderHistory();
  }

  async function onHit() {
    if (!session || session.phase !== 'player_turn' || isAnimating) return;
    isAnimating = true;
    updateControls();

    const prevCount = session.playerHand.length;
    Engine.hit(session);

    // Render newly drawn player card
    const newCard = session.playerHand[prevCount];
    sfx.playCard();
    els.playerCards.appendChild(createCardElement(newCard, false));
    updateScoreBadge(els.playerScore, session.playerHand, false, session.phase === 'player_turn');
    await delay(280);

    if (session.phase === 'resolved') {
      const pEval = Engine.evaluateHand(session.playerHand);
      if (pEval.isBust) {
        // Reveal dealer hole card politely on player bust
        const holeSlot = els.dealerCards.children[1];
        if (holeSlot) {
          updateCardFront(holeSlot, session.dealerHand[1]);
          holeSlot.classList.remove('is-flipped');
          updateScoreBadge(els.dealerScore, session.dealerHand, false, false);
        }
        await delay(250);
        showResultBanner();
        renderHistory();
      } else {
        // Player hit 21 and auto-stood -> reveal dealer turn!
        await revealDealerAndFinish();
      }
    }

    isAnimating = false;
    updateHUD();
    updateControls();
  }

  async function onStand() {
    if (!session || session.phase !== 'player_turn' || isAnimating) return;
    isAnimating = true;
    updateControls();

    Engine.stand(session);
    await revealDealerAndFinish();

    isAnimating = false;
    updateHUD();
    updateControls();
  }

  async function onDouble() {
    if (!session || session.phase !== 'player_turn' || isAnimating) return;
    if (session.playerHand.length !== 2 || session.balance < session.bet) return;

    isAnimating = true;
    sfx.playChip();
    updateControls();

    Engine.doubleDown(session);
    updateHUD();

    const newCard = session.playerHand[2];
    sfx.playCard();
    els.playerCards.appendChild(createCardElement(newCard, false));
    updateScoreBadge(els.playerScore, session.playerHand, false, false);
    await delay(360);

    const pEval = Engine.evaluateHand(session.playerHand);
    if (pEval.isBust) {
      const holeSlot = els.dealerCards.children[1];
      if (holeSlot) {
        updateCardFront(holeSlot, session.dealerHand[1]);
        holeSlot.classList.remove('is-flipped');
        updateScoreBadge(els.dealerScore, session.dealerHand, false, false);
      }
      await delay(240);
      showResultBanner();
      renderHistory();
    } else {
      await revealDealerAndFinish();
    }

    isAnimating = false;
    updateHUD();
    updateControls();
  }

  function enterBettingPhase(presetBet = 0) {
    if (!session || isAnimating) return;
    Engine.resetForNextBet(session);
    stagedBet = Math.min(presetBet, session.balance);
    els.dealerCards.innerHTML = '';
    els.playerCards.innerHTML = '';
    updateScoreBadge(els.dealerScore, []);
    updateScoreBadge(els.playerScore, []);
    hideResultBanner();
    updateHUD();
    updateControls();
  }

  // --- Discreet Inspector & Live Monte Carlo Verification ---
  function openInspector() {
    if (session) {
      els.inspPlayer.textContent = session.playerName;
      const nextRound = session.roundsPlayed + 1;
      let phaseDesc = 'Normal rättvis Blackjack (Omgång 4+)';
      if (nextRound === 1 || nextRound === 2) {
        phaseDesc = `Omgång ${nextRound}: 99% chans att ${session.playerName} vinner`;
      } else if (nextRound === 3) {
        phaseDesc = `Omgång 3: 99% chans att dealern vinner`;
      }
      els.inspectorStatus.textContent = `Spelade omgångar: ${session.roundsPlayed}  |  Nästa hand: ${phaseDesc}`;
    } else {
      els.inspPlayer.textContent = 'Ingen aktiv spelare';
      els.inspectorStatus.textContent = 'Skriv in ett namn för att starta en ny 1–2–3-serie.';
    }
    els.inspectorModal.classList.remove('hidden');
  }

  function runMonteCarloInBrowser() {
    const TRIALS = 10000;
    const stats = {
      1: { player: 0, dealer: 0, push: 0 },
      2: { player: 0, dealer: 0, push: 0 },
      3: { player: 0, dealer: 0, push: 0 },
      4: { player: 0, dealer: 0, push: 0 },
    };

    for (let t = 0; t < TRIALS; t++) {
      const sim = Engine.createSession('TestSpelare', 100000);
      for (let round = 1; round <= 4; round++) {
        Engine.startRound(sim, 100);
        // Simple realistic player strategy: hit until 17+
        while (sim.phase === 'player_turn') {
          const ev = Engine.evaluateHand(sim.playerHand);
          if (ev.total < 17) {
            Engine.hit(sim);
          } else {
            Engine.stand(sim);
          }
        }
        if (sim.result === 'player_win' || sim.result === 'player_blackjack') {
          stats[round].player++;
        } else if (sim.result === 'dealer_win') {
          stats[round].dealer++;
        } else {
          stats[round].push++;
        }
        Engine.resetForNextBet(sim);
      }
    }

    const fmt = (n) => ((n / TRIALS) * 100).toFixed(2) + '%';
    const lines = [
      `Monte Carlo-simulering (${TRIALS.toLocaleString('sv-SE')} spelare × 4 omgångar):`,
      '------------------------------------------------------',
      `Omgång 1 (mål: 99% spelare) -> Spelare: ${fmt(stats[1].player)} | Dealer: ${fmt(stats[1].dealer)} | Push: ${fmt(stats[1].push)}`,
      `Omgång 2 (mål: 99% spelare) -> Spelare: ${fmt(stats[2].player)} | Dealer: ${fmt(stats[2].dealer)} | Push: ${fmt(stats[2].push)}`,
      `Omgång 3 (mål: 99% dealer)  -> Spelare: ${fmt(stats[3].player)} | Dealer: ${fmt(stats[3].dealer)} | Push: ${fmt(stats[3].push)}`,
      `Omgång 4 (normal rättvis)   -> Spelare: ${fmt(stats[4].player)} | Dealer: ${fmt(stats[4].dealer)} | Push: ${fmt(stats[4].push)}`,
    ];
    els.simOutput.textContent = lines.join('\n');
  }

  // --- Event Listeners ---
  els.nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = els.playerNameInput.value.trim();
    if (!raw) return;
    sfx.playChip();
    startNewPlayerSession(raw);
  });

  els.btnChangePlayer.addEventListener('click', () => {
    if (isAnimating) return;
    els.playerNameInput.value = '';
    els.btnCancelNameModal.classList.toggle('hidden', !session);
    els.nameModal.classList.remove('hidden');
    setTimeout(() => els.playerNameInput.focus(), 40);
  });

  els.btnCancelNameModal.addEventListener('click', () => {
    if (!session) return;
    els.nameModal.classList.add('hidden');
  });

  els.btnSound.addEventListener('click', () => {
    sfx.enabled = !sfx.enabled;
    els.btnSound.textContent = sfx.enabled ? '🔊' : '🔇';
  });

  els.btnHistory.addEventListener('click', () => {
    renderHistory();
    els.historyDrawer.classList.toggle('hidden');
  });

  els.btnCloseHistory.addEventListener('click', () => {
    els.historyDrawer.classList.add('hidden');
  });

  // Betting chips
  els.chips.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!session || session.phase !== 'betting' || isAnimating) return;
      const val = parseInt(btn.dataset.value, 10);
      if (stagedBet + val <= session.balance) {
        stagedBet += val;
        sfx.playChip();
        updateHUD();
        updateControls();
      }
    });
  });

  els.btnAllIn.addEventListener('click', () => {
    if (!session || session.phase !== 'betting' || isAnimating) return;
    if (session.balance > stagedBet) {
      stagedBet = session.balance;
      sfx.playChip();
      updateHUD();
      updateControls();
    }
  });

  els.btnClearBet.addEventListener('click', () => {
    if (!session || session.phase !== 'betting' || isAnimating) return;
    stagedBet = 0;
    updateHUD();
    updateControls();
  });

  els.btnRebet.addEventListener('click', () => {
    if (!session || session.phase !== 'betting' || isAnimating) return;
    if (lastBet > 0 && lastBet <= session.balance) {
      stagedBet = lastBet;
      sfx.playChip();
      updateHUD();
      updateControls();
    }
  });

  function refillChips() {
    if (!session || isAnimating) return;
    session.balance = 1000;
    sfx.playChip();
    if (session.phase === 'resolved') {
      enterBettingPhase(50);
    } else {
      stagedBet = 50;
      updateHUD();
      updateControls();
    }
  }

  els.btnRefill.addEventListener('click', refillChips);
  els.btnRefillResolved.addEventListener('click', refillChips);

  els.btnDeal.addEventListener('click', dealCurrentBet);
  els.btnHit.addEventListener('click', onHit);
  els.btnStand.addEventListener('click', onStand);
  els.btnDouble.addEventListener('click', onDouble);

  els.btnNewBet.addEventListener('click', () => {
    enterBettingPhase(Math.min(lastBet || 50, session ? session.balance : 0));
  });

  els.btnQuickReplay.addEventListener('click', () => {
    if (!session || isAnimating || lastBet <= 0 || session.balance < lastBet) return;
    enterBettingPhase(lastBet);
    dealCurrentBet();
  });

  // Discreet inspector triggers: Ctrl+Shift+D or triple-click brand logo
  els.brandLogo.addEventListener('click', () => {
    logoClicks += 1;
    clearTimeout(logoClickTimer);
    if (logoClicks >= 3) {
      logoClicks = 0;
      openInspector();
    } else {
      logoClickTimer = setTimeout(() => {
        logoClicks = 0;
      }, 600);
    }
  });

  els.btnCloseInspector.addEventListener('click', () => {
    els.inspectorModal.classList.add('hidden');
  });

  els.btnRunSim.addEventListener('click', runMonteCarloInBrowser);

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    // Ctrl+Shift+D toggles inspector
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      if (els.inspectorModal.classList.contains('hidden')) {
        openInspector();
      } else {
        els.inspectorModal.classList.add('hidden');
      }
      return;
    }

    // Ignore shortcuts when typing in input or modal open
    if (!els.nameModal.classList.contains('hidden')) {
      if (e.key === 'Escape' && session) els.nameModal.classList.add('hidden');
      return;
    }
    if (!els.inspectorModal.classList.contains('hidden')) {
      if (e.key === 'Escape') els.inspectorModal.classList.add('hidden');
      return;
    }
    if (!session || isAnimating) return;

    const key = e.key.toLowerCase();
    if (session.phase === 'player_turn') {
      if (key === 'h') onHit();
      else if (key === 's') onStand();
      else if (key === 'd') onDouble();
    } else if (session.phase === 'betting' && (key === 'enter' || key === ' ')) {
      if (stagedBet > 0) {
        e.preventDefault();
        dealCurrentBet();
      }
    } else if (session.phase === 'resolved' && (key === 'enter' || key === ' ')) {
      e.preventDefault();
      if (lastBet > 0 && session.balance >= lastBet) {
        enterBettingPhase(lastBet);
        dealCurrentBet();
      } else {
        enterBettingPhase(Math.min(50, session.balance));
      }
    }
  });
})();
