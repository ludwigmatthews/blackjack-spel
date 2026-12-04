(function () {
  'use strict';

  const Engine = window.BlackjackEngine;

  const SUIT_SYMBOLS = {
    spades: '♠',
    hearts: '♥',
    diamonds: '♦',
    clubs: '♣',
  };

  // --- Lightweight Web Audio Synthesizer ---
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
      gain.gain.setValueAtTime(0.1, now);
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
      const bufferSize = Math.floor(ctx.sampleRate * 0.055);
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
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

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
        const now = ctx.currentTime + idx * 0.08;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.13, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.32);
      });
    }

    playLose() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const notes = [305, 230];
      notes.forEach((freq, idx) => {
        const now = ctx.currentTime + idx * 0.12;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.26);
      });
    }
  }

  const sfx = new SoundFX();

  // --- DOM References ---
  const els = {
    brandLogo: document.getElementById('brandLogo'),
    hudSeatedCount: document.getElementById('hudSeatedCount'),
    hudRound: document.getElementById('hudRound'),
    hudSelectedLabel: document.getElementById('hudSelectedLabel'),
    hudSelectedInfo: document.getElementById('hudSelectedInfo'),
    btnSound: document.getElementById('btnSound'),
    btnHistory: document.getElementById('btnHistory'),

    dealerCards: document.getElementById('dealerCards'),
    dealerScore: document.getElementById('dealerScore'),
    tableStatusPill: document.getElementById('tableStatusPill'),
    seatsGrid: document.getElementById('seatsGrid'),

    bettingPanel: document.getElementById('bettingPanel'),
    bettingTargetInfo: document.getElementById('bettingTargetInfo'),
    playingPanel: document.getElementById('playingPanel'),
    turnIndicator: document.getElementById('turnIndicator'),
    resolvedPanel: document.getElementById('resolvedPanel'),

    chips: Array.from(document.querySelectorAll('.chip[data-value]')),
    btnAllIn: document.getElementById('btnAllIn'),
    btnClearBet: document.getElementById('btnClearBet'),
    btnRefill: document.getElementById('btnRefill'),
    btnDeal: document.getElementById('btnDeal'),

    btnHit: document.getElementById('btnHit'),
    btnStand: document.getElementById('btnStand'),
    btnDouble: document.getElementById('btnDouble'),

    btnNewBet: document.getElementById('btnNewBet'),
    btnRefillAll: document.getElementById('btnRefillAll'),
    btnQuickReplay: document.getElementById('btnQuickReplay'),

    nameModal: document.getElementById('nameModal'),
    nameModalTitle: document.getElementById('nameModalTitle'),
    nameModalDesc: document.getElementById('nameModalDesc'),
    nameForm: document.getElementById('nameForm'),
    playerNameInput: document.getElementById('playerNameInput'),
    btnCancelNameModal: document.getElementById('btnCancelNameModal'),

    historyDrawer: document.getElementById('historyDrawer'),
    btnCloseHistory: document.getElementById('btnCloseHistory'),
    historySummary: document.getElementById('historySummary'),
    historyList: document.getElementById('historyList'),

    inspectorModal: document.getElementById('inspectorModal'),
    btnCloseInspector: document.getElementById('btnCloseInspector'),
    inspectorStatus: document.getElementById('inspectorStatus'),
    btnRunSim: document.getElementById('btnRunSim'),
    simOutput: document.getElementById('simOutput'),
  };

  // --- App State ---
  const table = Engine.createTable(5);
  let selectedSeatIndex = -1;
  let pendingNameSeatIndex = -1;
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

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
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
    if (!badgeEl) return;
    if (!cards || cards.length === 0) {
      badgeEl.textContent = '';
      badgeEl.className = 'score-badge';
      return;
    }

    const visible = hideSecond && cards.length > 1 ? [cards[0]] : cards;
    const ev = Engine.evaluateHand(visible);
    badgeEl.textContent = Engine.formatHandScore(cards, hideSecond, showSoftDual);

    badgeEl.className = 'score-badge visible';
    if (ev.isBust) {
      badgeEl.classList.add('bust');
    } else if (!hideSecond && ev.isBlackjack) {
      badgeEl.classList.add('blackjack');
      badgeEl.textContent = 'BJ 21';
    }
  }

  function getSelectedSeat() {
    if (selectedSeatIndex >= 0 && table.seats[selectedSeatIndex] && table.seats[selectedSeatIndex].occupied) {
      return table.seats[selectedSeatIndex];
    }
    const first = table.seats.find((s) => s.occupied);
    selectedSeatIndex = first ? first.index : -1;
    return first || null;
  }

  // --- Render Seats Grid ---
  function renderSeats(preserveCards = false) {
    // Save existing card rows if preserving DOM during animation
    const savedCards = {};
    if (preserveCards) {
      table.seats.forEach((s) => {
        const row = els.seatsGrid.querySelector(`[data-cards-seat="${s.index}"]`);
        if (row) savedCards[s.index] = row;
      });
    }

    els.seatsGrid.innerHTML = '';

    for (const seat of table.seats) {
      const box = document.createElement('div');
      box.dataset.seatIndex = String(seat.index);

      if (!seat.occupied) {
        box.className = 'seat-box seat-box--empty';
        box.innerHTML = `
          <div class="seat-empty-plus">+</div>
          <div class="seat-empty-title">HAND ${seat.index + 1}</div>
          <div class="seat-empty-sub">Klicka för att skriva namn</div>
        `;
        box.addEventListener('click', () => {
          if (isAnimating || table.phase === 'player_turn') return;
          openNameModal(seat.index);
        });
        els.seatsGrid.appendChild(box);
        continue;
      }

      // Occupied seat
      let stateClass = '';
      if (table.phase === 'player_turn' && table.activeSeatIndex === seat.index) {
        stateClass = ' seat-box--active-turn';
      } else if (table.phase === 'betting' && selectedSeatIndex === seat.index) {
        stateClass = ' seat-box--selected';
      } else if (table.phase === 'resolved' && seat.inRound) {
        if (seat.result === 'player_win' || seat.result === 'player_blackjack') {
          stateClass = ' seat-box--win';
        } else if (seat.result === 'dealer_win') {
          stateClass = ' seat-box--lose';
        } else if (seat.result === 'push') {
          stateClass = ' seat-box--push';
        }
      }

      box.className = 'seat-box' + stateClass;

      // Top row: status/result pill + score badge
      const topRow = document.createElement('div');
      topRow.className = 'seat-top-row';

      const pill = document.createElement('span');
      if (table.phase === 'resolved' && seat.inRound && seat.result) {
        if (seat.result === 'player_blackjack') {
          pill.className = 'seat-result-pill seat-result-pill--bj';
          pill.textContent = `BJ +${formatKr(seat.netProfit)}`;
        } else if (seat.result === 'player_win') {
          pill.className = 'seat-result-pill seat-result-pill--win';
          pill.textContent = `VINST +${formatKr(seat.netProfit)}`;
        } else if (seat.result === 'dealer_win') {
          pill.className = 'seat-result-pill seat-result-pill--lose';
          pill.textContent = `DEALER -${formatKr(seat.bet)}`;
        } else {
          pill.className = 'seat-result-pill seat-result-pill--push';
          pill.textContent = 'OAVGJORT';
        }
      } else if (table.phase === 'player_turn' && table.activeSeatIndex === seat.index) {
        pill.className = 'seat-result-pill seat-result-pill--turn';
        pill.textContent = 'DIN TUR';
      } else {
        pill.className = 'seat-result-pill';
        pill.style.opacity = '0.55';
        pill.style.fontSize = '0.64rem';
        pill.textContent = `HAND ${seat.index + 1}`;
      }

      const scoreBadge = document.createElement('span');
      scoreBadge.className = 'score-badge';
      scoreBadge.dataset.scoreSeat = String(seat.index);

      topRow.appendChild(pill);
      topRow.appendChild(scoreBadge);
      box.appendChild(topRow);

      // Cards Row
      let cardsRow;
      if (preserveCards && savedCards[seat.index]) {
        cardsRow = savedCards[seat.index];
      } else {
        cardsRow = document.createElement('div');
        cardsRow.className = 'cards-row cards-row--seat';
        cardsRow.dataset.cardsSeat = String(seat.index);
        for (const c of seat.hand) {
          cardsRow.appendChild(createCardElement(c, false));
        }
      }
      box.appendChild(cardsRow);

      const showSoft = table.phase === 'player_turn' && table.activeSeatIndex === seat.index;
      if (!preserveCards) {
        updateScoreBadge(scoreBadge, seat.hand, false, showSoft);
      } else {
        const renderedCount = cardsRow.children.length;
        updateScoreBadge(scoreBadge, seat.hand.slice(0, renderedCount), false, showSoft);
      }

      // Footer: golden nameplate + balance & bet
      const footer = document.createElement('div');
      footer.className = 'seat-footer';

      const activeBet = table.phase === 'betting' ? seat.stagedBet : seat.bet;
      const displayBal = table.phase === 'betting' ? seat.balance - seat.stagedBet : seat.balance;
      const canEdit = !isAnimating && table.phase !== 'player_turn';

      footer.innerHTML = `
        <div class="name-plaque">
          <button type="button" class="seat-mini-btn" data-edit-seat="${seat.index}" title="Byt namn på handen" ${canEdit ? '' : 'disabled'}>✎</button>
          <span class="plaque-name" title="${escapeHtml(seat.playerName)}">${escapeHtml(seat.playerName)}</span>
          <button type="button" class="seat-mini-btn" data-leave-seat="${seat.index}" title="Lämna handen" ${canEdit ? '' : 'disabled'}>✕</button>
        </div>
        <div class="seat-stats-row">
          <span class="seat-balance mono">${formatKr(displayBal)}</span>
          <span class="seat-bet-tag mono ${activeBet > 0 ? '' : 'seat-bet-tag--zero'}">${activeBet > 0 ? formatKr(activeBet) : '0 kr'}</span>
        </div>
      `;
      box.appendChild(footer);

      // Seat click: select for betting (or switch to betting if resolved)
      box.addEventListener('click', (e) => {
        if (e.target.closest('[data-edit-seat]') || e.target.closest('[data-leave-seat]')) return;
        if (isAnimating) return;
        if (table.phase === 'betting') {
          selectedSeatIndex = seat.index;
          updateUI(true);
        } else if (table.phase === 'resolved') {
          selectedSeatIndex = seat.index;
          enterBettingPhase(true);
        }
      });

      const editBtn = footer.querySelector('[data-edit-seat]');
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isAnimating || table.phase === 'player_turn') return;
        openNameModal(seat.index);
      });

      const leaveBtn = footer.querySelector('[data-leave-seat]');
      leaveBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isAnimating || table.phase === 'player_turn') return;
        Engine.leaveSeat(table, seat.index);
        if (selectedSeatIndex === seat.index) selectedSeatIndex = -1;
        if (table.phase === 'resolved' && !table.seats.some((s) => s.occupied)) {
          Engine.resetForNextBet(table, false);
          els.dealerCards.innerHTML = '';
          updateScoreBadge(els.dealerScore, []);
        }
        updateUI(false);
      });

      els.seatsGrid.appendChild(box);
    }
  }

  function updateHUD() {
    const occupiedSeats = table.seats.filter((s) => s.occupied);
    els.hudSeatedCount.textContent = `${occupiedSeats.length} / ${table.seats.length}`;
    els.hudRound.textContent = String(table.tableRoundCount);

    if (table.phase === 'player_turn' && table.activeSeatIndex >= 0) {
      const active = table.seats[table.activeSeatIndex];
      els.hudSelectedLabel.textContent = 'Spelar nu';
      els.hudSelectedInfo.textContent = `${active.playerName} (Hand ${active.index + 1})`;
    } else {
      const sel = getSelectedSeat();
      els.hudSelectedLabel.textContent = 'Vald hand';
      els.hudSelectedInfo.textContent = sel
        ? `${sel.playerName} • ${formatKr(sel.balance - sel.stagedBet)}`
        : 'Klicka på en hand';
    }
  }

  function updateControls() {
    els.bettingPanel.classList.toggle('hidden', table.phase !== 'betting');
    els.playingPanel.classList.toggle('hidden', table.phase !== 'player_turn');
    els.resolvedPanel.classList.toggle('hidden', table.phase !== 'resolved');

    if (table.phase === 'betting') {
      const sel = getSelectedSeat();
      const readySeats = table.seats.filter(
        (s) => s.occupied && s.stagedBet > 0 && s.stagedBet <= s.balance
      );

      if (!sel) {
        els.bettingTargetInfo.textContent = 'Klicka på valfri hand på bordet för att skriva in ditt namn';
      } else {
        els.bettingTargetInfo.textContent = `Satsar på: ${sel.playerName} (Hand ${sel.index + 1}) • ${formatKr(sel.stagedBet)}`;
      }

      const available = sel ? sel.balance - sel.stagedBet : 0;
      els.chips.forEach((btn) => {
        const val = parseInt(btn.dataset.value, 10);
        btn.disabled = isAnimating || !sel || val > available;
      });
      els.btnAllIn.disabled = isAnimating || !sel || available <= 0;
      els.btnClearBet.disabled = isAnimating || !sel || sel.stagedBet === 0;
      els.btnDeal.disabled = isAnimating || readySeats.length === 0;
      els.btnDeal.textContent =
        readySeats.length > 1 ? `Dela ut (${readySeats.length} händer)` : 'Dela ut';

      const needRefill = sel && sel.balance === 0 && sel.stagedBet === 0;
      els.btnRefill.classList.toggle('hidden', !needRefill);
    } else if (table.phase === 'player_turn') {
      const active = table.seats[table.activeSeatIndex];
      els.turnIndicator.textContent = active
        ? `Tur: ${active.playerName} (Hand ${active.index + 1})`
        : 'Dealern spelar...';

      els.btnHit.disabled = isAnimating || !active;
      els.btnStand.disabled = isAnimating || !active;
      const canDouble =
        !isAnimating && active && active.hand.length === 2 && active.balance >= active.bet;
      els.btnDouble.disabled = !canDouble;
    } else if (table.phase === 'resolved') {
      const occupied = table.seats.filter((s) => s.occupied);
      const brokeSeats = occupied.filter((s) => s.balance === 0);
      const canReplay = occupied.some((s) => s.balance > 0);

      els.btnNewBet.disabled = isAnimating || occupied.length === 0;
      els.btnQuickReplay.disabled = isAnimating || !canReplay;
      els.btnRefillAll.classList.toggle('hidden', brokeSeats.length === 0);
    }
  }

  function updateUI(preserveCards = false) {
    renderSeats(preserveCards);
    updateHUD();
    updateControls();
  }

  function setStatusPill(text) {
    if (!text) {
      els.tableStatusPill.classList.add('hidden');
      els.tableStatusPill.textContent = '';
    } else {
      els.tableStatusPill.textContent = text;
      els.tableStatusPill.classList.remove('hidden');
    }
  }

  // --- Name Modal ---
  function openNameModal(seatIndex) {
    pendingNameSeatIndex = seatIndex;
    const seat = table.seats[seatIndex];
    els.nameModalTitle.textContent = seat.occupied
      ? `Byt namn på Hand ${seatIndex + 1}`
      : `Skriv in namn på Hand ${seatIndex + 1}`;
    els.nameModalDesc.innerHTML = seat.occupied
      ? `Skriv in ett nytt namn för <strong>Hand ${seatIndex + 1}</strong>. Startar en ny session med <strong>1 000 kr</strong>.`
      : `Skriv in ditt namn på <strong>Hand ${seatIndex + 1}</strong> för att spela med <strong>1 000 kr</strong> i marker.`;
    els.playerNameInput.value = '';
    els.nameModal.classList.remove('hidden');
    setTimeout(() => els.playerNameInput.focus(), 30);
  }

  function closeNameModal() {
    els.nameModal.classList.add('hidden');
    pendingNameSeatIndex = -1;
  }

  // --- Gameplay Flows ---
  async function dealRound() {
    const ready = table.seats.filter(
      (s) => s.occupied && s.stagedBet > 0 && s.stagedBet <= s.balance
    );
    if (isAnimating || ready.length === 0) return;

    isAnimating = true;
    setStatusPill('');
    els.dealerCards.innerHTML = '';
    updateScoreBadge(els.dealerScore, []);

    Engine.startRound(table);

    // Clear visual card rows for all seats before animated dealing
    renderSeats(false);
    table.seats.forEach((s) => {
      const row = els.seatsGrid.querySelector(`[data-cards-seat="${s.index}"]`);
      if (row) row.innerHTML = '';
      const badge = els.seatsGrid.querySelector(`[data-score-seat="${s.index}"]`);
      if (badge) updateScoreBadge(badge, []);
    });

    // Show disabled play controls during deal
    els.bettingPanel.classList.add('hidden');
    els.resolvedPanel.classList.add('hidden');
    els.playingPanel.classList.remove('hidden');
    els.turnIndicator.textContent = 'Delar ut kort...';
    updateHUD();
    updateControls();

    const activeSeats = table.seats.filter((s) => s.inRound);
    const dCards = table.dealerHand;

    // Pass 1: First card to each active seat, then dealer upcard
    for (const seat of activeSeats) {
      const row = els.seatsGrid.querySelector(`[data-cards-seat="${seat.index}"]`);
      const badge = els.seatsGrid.querySelector(`[data-score-seat="${seat.index}"]`);
      sfx.playCard();
      if (row) row.appendChild(createCardElement(seat.hand[0], false));
      updateScoreBadge(badge, [seat.hand[0]], false, true);
      await delay(110);
    }

    sfx.playCard();
    els.dealerCards.appendChild(createCardElement(dCards[0], false));
    updateScoreBadge(els.dealerScore, [dCards[0]], false, false);
    await delay(120);

    // Pass 2: Second card to each active seat, then dealer hole card (face down)
    for (const seat of activeSeats) {
      const row = els.seatsGrid.querySelector(`[data-cards-seat="${seat.index}"]`);
      const badge = els.seatsGrid.querySelector(`[data-score-seat="${seat.index}"]`);
      sfx.playCard();
      if (row) row.appendChild(createCardElement(seat.hand[1], false));
      updateScoreBadge(badge, seat.hand, false, true);
      await delay(110);
    }

    sfx.playCard();
    const holeEl = createCardElement(dCards[1], true);
    els.dealerCards.appendChild(holeEl);
    await delay(200);

    // If round resolved immediately (all seats natural BJ or dealer natural BJ)
    if (table.phase === 'resolved') {
      await revealDealerAndFinish();
    }

    isAnimating = false;
    updateUI(true);
  }

  async function revealDealerAndFinish() {
    setStatusPill('Dealern visar kort...');
    const holeSlot = els.dealerCards.children[1];
    if (holeSlot) {
      updateCardFront(holeSlot, table.dealerHand[1]);
      await delay(100);
      sfx.playCard();
      holeSlot.classList.remove('is-flipped');
      await delay(420);
      updateScoreBadge(els.dealerScore, table.dealerHand.slice(0, 2), false, false);
    }

    for (let i = 2; i < table.dealerHand.length; i++) {
      await delay(380);
      sfx.playCard();
      els.dealerCards.appendChild(createCardElement(table.dealerHand[i], false));
      updateScoreBadge(els.dealerScore, table.dealerHand.slice(0, i + 1), false, false);
    }

    await delay(240);
    setStatusPill('');

    // Play celebratory or loss sound based on net round results
    const activeSeats = table.seats.filter((s) => s.inRound);
    const anyBJ = activeSeats.some((s) => s.result === 'player_blackjack');
    const anyWin = activeSeats.some((s) => s.result === 'player_win' || s.result === 'player_blackjack');
    if (anyWin) sfx.playWin(anyBJ);
    else if (activeSeats.some((s) => s.result === 'dealer_win')) sfx.playLose();

    renderHistory();
  }

  async function onHit() {
    if (table.phase !== 'player_turn' || isAnimating) return;
    const seatIdx = table.activeSeatIndex;
    const seat = table.seats[seatIdx];
    if (!seat) return;

    isAnimating = true;
    updateControls();

    const prevLen = seat.hand.length;
    Engine.hit(table, seatIdx);

    const row = els.seatsGrid.querySelector(`[data-cards-seat="${seatIdx}"]`);
    const badge = els.seatsGrid.querySelector(`[data-score-seat="${seatIdx}"]`);
    sfx.playCard();
    if (row) row.appendChild(createCardElement(seat.hand[prevLen], false));
    updateScoreBadge(badge, seat.hand, false, !seat.done);
    await delay(260);

    if (table.phase === 'resolved') {
      await revealDealerAndFinish();
    }

    isAnimating = false;
    updateUI(true);
  }

  async function onStand() {
    if (table.phase !== 'player_turn' || isAnimating) return;
    const seatIdx = table.activeSeatIndex;

    isAnimating = true;
    updateControls();

    Engine.stand(table, seatIdx);
    await delay(140);

    if (table.phase === 'resolved') {
      await revealDealerAndFinish();
    }

    isAnimating = false;
    updateUI(true);
  }

  async function onDouble() {
    if (table.phase !== 'player_turn' || isAnimating) return;
    const seatIdx = table.activeSeatIndex;
    const seat = table.seats[seatIdx];
    if (!seat || seat.hand.length !== 2 || seat.balance < seat.bet) return;

    isAnimating = true;
    sfx.playChip();
    updateControls();

    Engine.doubleDown(table, seatIdx);
    updateUI(true);

    const row = els.seatsGrid.querySelector(`[data-cards-seat="${seatIdx}"]`);
    const badge = els.seatsGrid.querySelector(`[data-score-seat="${seatIdx}"]`);
    sfx.playCard();
    if (row) row.appendChild(createCardElement(seat.hand[2], false));
    updateScoreBadge(badge, seat.hand, false, false);
    await delay(300);

    if (table.phase === 'resolved') {
      await revealDealerAndFinish();
    }

    isAnimating = false;
    updateUI(true);
  }

  function enterBettingPhase(restoreLastBets = true) {
    if (isAnimating) return;
    Engine.resetForNextBet(table, restoreLastBets);
    els.dealerCards.innerHTML = '';
    updateScoreBadge(els.dealerScore, []);
    setStatusPill('');
    updateUI(false);
  }

  function quickReplay() {
    if (isAnimating || table.phase !== 'resolved') return;
    Engine.resetForNextBet(table, true);
    // For any occupied seat that has balance > 0 but lastBet was 0, stage default min(50, balance)
    for (const s of table.seats) {
      if (s.occupied && s.stagedBet === 0 && s.balance > 0) {
        s.stagedBet = Math.min(50, s.balance);
      }
    }
    const ready = table.seats.some((s) => s.occupied && s.stagedBet > 0);
    if (!ready) {
      updateUI(false);
      return;
    }
    dealRound();
  }

  // --- History Drawer ---
  function renderHistory() {
    const allEntries = [];
    for (const seat of table.seats) {
      for (const h of seat.history) {
        allEntries.push({ ...h, playerName: seat.playerName, seatIndex: seat.index });
      }
    }

    const wins = allEntries.filter((h) => h.result === 'player_win' || h.result === 'player_blackjack').length;
    const losses = allEntries.filter((h) => h.result === 'dealer_win').length;
    const pushes = allEntries.filter((h) => h.result === 'push').length;

    els.historySummary.innerHTML = `
      <div class="summary-box"><span>Vinster</span><strong>${wins}</strong></div>
      <div class="summary-box"><span>Förluster</span><strong>${losses}</strong></div>
      <div class="summary-box"><span>Oavgjort</span><strong>${pushes}</strong></div>
    `;

    if (allEntries.length === 0) {
      els.historyList.innerHTML =
        '<li style="color: var(--text-muted); font-size: 0.82rem; text-align:center; padding: 16px 0;">Inga spelade händer ännu.</li>';
      return;
    }

    els.historyList.innerHTML = allEntries
      .slice()
      .reverse()
      .slice(0, 60)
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
              <strong>${escapeHtml(item.playerName)} • ${label}</strong>
              <div style="font-size:0.74rem; color: var(--text-muted); margin-top:2px;">
                Hand ${item.seatIndex + 1} (#${item.round}) • ${item.playerTotal} vs ${item.dealerTotal}
              </div>
            </div>
            <span class="mono ${profitClass}">${profitText}</span>
          </li>
        `;
      })
      .join('');
  }

  // --- Discreet Inspector & Live Simulator ---
  function openInspector() {
    const seated = table.seats.filter((s) => s.occupied);
    if (seated.length === 0) {
      els.inspectorStatus.textContent = 'Inga aktiva händer på bordet just nu.';
    } else {
      els.inspectorStatus.textContent = seated
        .map((s) => {
          const odds =
            s.cycleStep === 3 ? '99% dealer vinner' : `99% ${s.playerName} vinner`;
          return `Hand ${s.index + 1} (${s.playerName}): Cykelsteg ${s.cycleStep}/3 → Nästa hand: ${odds}`;
        })
        .join('\n');
    }
    els.inspectorModal.classList.remove('hidden');
  }

  function runMonteCarloInBrowser() {
    const TRIALS = 10000;
    const stepStats = {
      1: { player: 0, dealer: 0, push: 0, total: 0 },
      2: { player: 0, dealer: 0, push: 0, total: 0 },
      3: { player: 0, dealer: 0, push: 0, total: 0 },
    };

    const sim = Engine.createTable(5);
    Engine.sitAtSeat(sim, 0, 'Spelare1', 10000000);
    Engine.sitAtSeat(sim, 2, 'Spelare2', 10000000);
    // Offset Seat 2 to cycleStep 3 to test mixed-cycle multi-hand rounds too!
    sim.seats[2].cycleStep = 3;

    for (let t = 0; t < TRIALS; t++) {
      sim.seats[0].stagedBet = 100;
      sim.seats[2].stagedBet = 100;
      const preStep0 = sim.seats[0].cycleStep;
      const preStep2 = sim.seats[2].cycleStep;

      Engine.startRound(sim);
      while (sim.phase === 'player_turn') {
        const s = sim.seats[sim.activeSeatIndex];
        if (Engine.evaluateHand(s.hand).total < 17) Engine.hit(sim);
        else Engine.stand(sim);
      }

      for (const [seat, step] of [
        [sim.seats[0], preStep0],
        [sim.seats[2], preStep2],
      ]) {
        const st = stepStats[step];
        st.total++;
        if (seat.result === 'player_win' || seat.result === 'player_blackjack') st.player++;
        else if (seat.result === 'dealer_win') st.dealer++;
        else st.push++;
      }

      Engine.resetForNextBet(sim, false);
    }

    const fmt = (n, tot) => ((n / tot) * 100).toFixed(2) + '%';
    els.simOutput.textContent = [
      `Monte Carlo-test (${TRIALS.toLocaleString('sv-SE')} bordomgångar × 2 samtidiga händer):`,
      '------------------------------------------------------------',
      `Cykelsteg 1 (mål 99% spelare) -> Spelare: ${fmt(stepStats[1].player, stepStats[1].total)} | Dealer: ${fmt(stepStats[1].dealer, stepStats[1].total)} (n=${stepStats[1].total})`,
      `Cykelsteg 2 (mål 99% spelare) -> Spelare: ${fmt(stepStats[2].player, stepStats[2].total)} | Dealer: ${fmt(stepStats[2].dealer, stepStats[2].total)} (n=${stepStats[2].total})`,
      `Cykelsteg 3 (mål 99% dealer)  -> Spelare: ${fmt(stepStats[3].player, stepStats[3].total)} | Dealer: ${fmt(stepStats[3].dealer, stepStats[3].total)} (n=${stepStats[3].total})`,
    ].join('\n');
  }

  // --- Event Listeners ---
  els.nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = els.playerNameInput.value.trim();
    if (!raw || pendingNameSeatIndex < 0) return;

    const targetIdx = pendingNameSeatIndex;
    if (table.phase === 'resolved') {
      Engine.resetForNextBet(table, true);
      els.dealerCards.innerHTML = '';
      updateScoreBadge(els.dealerScore, []);
    }

    Engine.sitAtSeat(table, targetIdx, raw, 1000);
    selectedSeatIndex = targetIdx;
    sfx.playChip();
    closeNameModal();
    updateUI(false);
  });

  els.btnCancelNameModal.addEventListener('click', closeNameModal);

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

  // Chips add to currently selected seat
  els.chips.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (table.phase !== 'betting' || isAnimating) return;
      const sel = getSelectedSeat();
      if (!sel) return;
      const val = parseInt(btn.dataset.value, 10);
      if (sel.stagedBet + val <= sel.balance) {
        sel.stagedBet += val;
        sfx.playChip();
        updateUI(false);
      }
    });
  });

  els.btnAllIn.addEventListener('click', () => {
    if (table.phase !== 'betting' || isAnimating) return;
    const sel = getSelectedSeat();
    if (!sel || sel.balance <= sel.stagedBet) return;
    sel.stagedBet = sel.balance;
    sfx.playChip();
    updateUI(false);
  });

  els.btnClearBet.addEventListener('click', () => {
    if (table.phase !== 'betting' || isAnimating) return;
    const sel = getSelectedSeat();
    if (!sel) return;
    sel.stagedBet = 0;
    updateUI(false);
  });

  els.btnRefill.addEventListener('click', () => {
    if (isAnimating) return;
    const sel = getSelectedSeat();
    if (!sel) return;
    sel.balance = 1000;
    sel.stagedBet = 50;
    sfx.playChip();
    updateUI(false);
  });

  els.btnRefillAll.addEventListener('click', () => {
    if (isAnimating) return;
    for (const s of table.seats) {
      if (s.occupied && s.balance === 0) {
        s.balance = 1000;
      }
    }
    sfx.playChip();
    updateUI(true);
  });

  els.btnDeal.addEventListener('click', dealRound);
  els.btnHit.addEventListener('click', onHit);
  els.btnStand.addEventListener('click', onStand);
  els.btnDouble.addEventListener('click', onDouble);

  els.btnNewBet.addEventListener('click', () => enterBettingPhase(true));
  els.btnQuickReplay.addEventListener('click', quickReplay);

  // Discreet inspector triggers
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
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      if (els.inspectorModal.classList.contains('hidden')) openInspector();
      else els.inspectorModal.classList.add('hidden');
      return;
    }

    if (!els.nameModal.classList.contains('hidden')) {
      if (e.key === 'Escape') closeNameModal();
      return;
    }

    if (!els.inspectorModal.classList.contains('hidden')) {
      if (e.key === 'Escape') els.inspectorModal.classList.add('hidden');
      return;
    }

    if (isAnimating) return;

    const key = e.key.toLowerCase();
    if (table.phase === 'player_turn') {
      if (key === 'h') onHit();
      else if (key === 's') onStand();
      else if (key === 'd') onDouble();
    } else if (table.phase === 'betting' && (key === 'enter' || key === ' ')) {
      if (!els.btnDeal.disabled) {
        e.preventDefault();
        dealRound();
      }
    } else if (table.phase === 'resolved' && (key === 'enter' || key === ' ')) {
      e.preventDefault();
      if (!els.btnQuickReplay.disabled) quickReplay();
      else enterBettingPhase(true);
    }
  });

  // Initial Render
  updateUI(false);
})();
