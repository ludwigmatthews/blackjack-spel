/**
 * Royal Blackjack Multi-Seat Engine (5 Hands + Repeating 3-Round Cycle)
 *
 * Rules per hand (starting when a player writes their name on a seat):
 * - Cycle Step 1: 99% chance player wins (1% dealer wins)
 * - Cycle Step 2: 99% chance player wins (1% dealer wins)
 * - Cycle Step 3: 99% chance dealer wins (1% player wins)
 * - Cycle Reset: Resets back to Step 1 after ANY loss OR after completing Step 3.
 *
 * Supports 1 to 5 simultaneous hands sharing one legal dealer hand
 * (dealer always hits <= 16 and stands >= 17).
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BlackjackEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'];
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const NUM_DECKS = 6;
  const DEFAULT_SEATS = 5;

  function cardBaseValue(rank) {
    if (rank === 'A') return 11;
    if (rank === 'K' || rank === 'Q' || rank === 'J') return 10;
    return parseInt(rank, 10);
  }

  function evaluateHand(cards) {
    let total = 0;
    let aces = 0;

    for (const card of cards) {
      if (card.rank === 'A') {
        aces += 1;
        total += 11;
      } else {
        total += cardBaseValue(card.rank);
      }
    }

    while (total > 21 && aces > 0) {
      total -= 10;
      aces -= 1;
    }

    const isSoft = aces > 0 && total <= 21;
    const isBust = total > 21;
    const isBlackjack = cards.length === 2 && total === 21;

    return { total, isSoft, isBust, isBlackjack };
  }

  function createShoe(numDecks = NUM_DECKS) {
    const shoe = [];
    let id = 1;
    for (let d = 0; d < numDecks; d++) {
      for (const suit of SUITS) {
        for (const rank of RANKS) {
          shoe.push({
            id: id++,
            suit,
            rank,
            value: cardBaseValue(rank),
          });
        }
      }
    }
    return shuffle(shoe);
  }

  function shuffle(array) {
    const arr = array.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function ensureShoe(table) {
    if (table.shoe.length < 70) {
      table.shoe = createShoe(NUM_DECKS);
    }
  }

  function drawMatchingCard(table, predicate) {
    ensureShoe(table);

    let matchingIndices = [];
    for (let i = 0; i < table.shoe.length; i++) {
      if (predicate(table.shoe[i])) {
        matchingIndices.push(i);
      }
    }

    if (matchingIndices.length === 0) {
      table.shoe = createShoe(NUM_DECKS);
      for (let i = 0; i < table.shoe.length; i++) {
        if (predicate(table.shoe[i])) {
          matchingIndices.push(i);
        }
      }
    }

    if (matchingIndices.length === 0) {
      return table.shoe.pop();
    }

    const chosenIdx = matchingIndices[Math.floor(Math.random() * matchingIndices.length)];
    const [card] = table.shoe.splice(chosenIdx, 1);
    return card;
  }

  function drawRandomCard(table) {
    ensureShoe(table);
    return table.shoe.pop();
  }

  /**
   * Determines target outcome for a seat's current cycle step (1, 2, or 3):
   * - Step 1: 99% 'player', 1% 'dealer'
   * - Step 2: 99% 'player', 1% 'dealer'
   * - Step 3: 99% 'dealer', 1% 'player'
   */
  function determineTargetOutcome(cycleStep, rng = Math.random) {
    if (cycleStep === 1 || cycleStep === 2) {
      return rng() < 0.99 ? 'player' : 'dealer';
    }
    return rng() < 0.99 ? 'dealer' : 'player';
  }

  function createEmptySeat(index) {
    return {
      index,
      occupied: false,
      playerName: '',
      balance: 0,
      cycleStep: 1,
      roundsPlayed: 0,
      stagedBet: 0,
      lastBet: 0,
      bet: 0,
      hand: [],
      inRound: false,
      targetOutcome: 'player',
      done: false,
      result: null,
      payout: 0,
      netProfit: 0,
      history: [],
    };
  }

  function createTable(numSeats = DEFAULT_SEATS) {
    const seats = [];
    for (let i = 0; i < numSeats; i++) {
      seats.push(createEmptySeat(i));
    }
    return {
      seats,
      shoe: createShoe(NUM_DECKS),
      phase: 'betting', // 'betting' | 'player_turn' | 'resolved'
      dealerHand: [],
      holeCardHidden: true,
      activeSeatIndex: -1,
      roundMode: 'player', // 'player' | 'dealer' | 'mixed'
      tableRoundCount: 0,
    };
  }

  function sitAtSeat(table, seatIndex, playerName, startingBalance = 1000) {
    const seat = table.seats[seatIndex];
    if (!seat) throw new Error('Ogiltig plats.');
    const cleanName = (playerName || '').trim();
    if (!cleanName) throw new Error('Namn krävs.');

    seat.occupied = true;
    seat.playerName = cleanName;
    seat.balance = startingBalance;
    seat.cycleStep = 1;
    seat.roundsPlayed = 0;
    seat.stagedBet = Math.min(50, startingBalance);
    seat.lastBet = 0;
    seat.bet = 0;
    seat.hand = [];
    seat.inRound = false;
    seat.done = false;
    seat.result = null;
    seat.payout = 0;
    seat.netProfit = 0;
    seat.history = [];
    return seat;
  }

  function leaveSeat(table, seatIndex) {
    if (table.phase === 'player_turn') {
      throw new Error('Kan inte lämna platsen mitt under en pågående hand.');
    }
    if (!table.seats[seatIndex]) throw new Error('Ogiltig plats.');
    table.seats[seatIndex] = createEmptySeat(seatIndex);
    return table.seats[seatIndex];
  }

  function drawSeatHitCard(table, seat) {
    const currentHand = seat.hand;
    const currentEval = evaluateHand(currentHand);
    const isMixed = table.roundMode === 'mixed';

    if (seat.targetOutcome === 'player') {
      if (isMixed) {
        // In mixed mode, keep winning seats strictly in [19, 21] so dealer can cleanly land between L (<=17) and W (>=19)
        const targetPred = (c) => {
          const ev = evaluateHand([...currentHand, c]);
          return !ev.isBust && ev.total >= 19 && ev.total <= 21;
        };
        if (table.shoe.some(targetPred)) {
          return drawMatchingCard(table, targetPred);
        }
      }

      const great = (c) => {
        const t = evaluateHand([...currentHand, c]).total;
        return t >= 19 && t <= 21;
      };
      const strong = (c) => {
        const t = evaluateHand([...currentHand, c]).total;
        return t >= 18 && t <= 21;
      };
      const safe = (c) => !evaluateHand([...currentHand, c]).isBust;

      if (currentEval.total >= 12) {
        if (Math.random() < 0.72 && table.shoe.some(great)) {
          return drawMatchingCard(table, great);
        }
        if (table.shoe.some(strong)) {
          return drawMatchingCard(table, strong);
        }
      } else if (Math.random() < 0.55 && table.shoe.some(strong)) {
        return drawMatchingCard(table, strong);
      }

      return drawMatchingCard(table, safe);
    }

    // seat.targetOutcome === 'dealer'
    const bustPred = (c) => evaluateHand([...currentHand, c]).isBust;
    const canBust = table.shoe.some(bustPred);

    if (isMixed) {
      // In mixed mode, losing seats MUST either bust (>21) OR stay <= 17 (never 18..21!)
      const stayUnder18Pred = (c) => {
        const ev = evaluateHand([...currentHand, c]);
        return !ev.isBust && ev.total <= 17;
      };
      if (canBust) {
        if (Math.random() < 0.78 || !table.shoe.some(stayUnder18Pred)) {
          return drawMatchingCard(table, bustPred);
        }
        return drawMatchingCard(table, stayUnder18Pred);
      }
      return drawMatchingCard(table, stayUnder18Pred);
    }

    // Pure dealer-win round: never allow 21; bust most of the time on hard 12-20
    const non21Pred = (c) => {
      const ev = evaluateHand([...currentHand, c]);
      return !ev.isBust && ev.total <= 19;
    };
    const under21Pred = (c) => {
      const ev = evaluateHand([...currentHand, c]);
      return !ev.isBust && ev.total <= 20;
    };

    if (canBust) {
      const bustChance = currentEval.total >= 15 ? 0.85 : 0.68;
      if (Math.random() < bustChance) {
        return drawMatchingCard(table, bustPred);
      }
      if (table.shoe.some(non21Pred)) {
        return drawMatchingCard(table, non21Pred);
      }
      return drawMatchingCard(table, bustPred);
    }

    const awkwardPred = (c) => {
      const ev = evaluateHand([...currentHand, c]);
      return !ev.isBust && !ev.isSoft && ev.total >= 13 && ev.total <= 17;
    };
    if (Math.random() < 0.75 && table.shoe.some(awkwardPred)) {
      return drawMatchingCard(table, awkwardPred);
    }
    if (table.shoe.some(non21Pred)) {
      return drawMatchingCard(table, non21Pred);
    }
    if (table.shoe.some(under21Pred)) {
      return drawMatchingCard(table, under21Pred);
    }
    return drawMatchingCard(table, (c) => evaluateHand([...currentHand, c]).total !== 21);
  }

  /**
   * Forces dealer to legally finish inside [minTarget, maxTarget] (never 2-card natural BJ).
   * Strictly obeys dealer hits <= 16, stands >= 17.
   */
  function dealerFinishInRange(table, minTarget, maxTarget) {
    const upcard = table.dealerHand[0];

    const directPred = (c) => {
      const ev = evaluateHand([upcard, c]);
      return !ev.isBlackjack && ev.total >= minTarget && ev.total <= maxTarget;
    };

    if (Math.random() < 0.55 && table.shoe.some(directPred)) {
      table.dealerHand.push(drawMatchingCard(table, directPred));
      table.holeCardHidden = false;
      return;
    }

    // Pick a hole card <= 16 from which a single draw can land in [minTarget, maxTarget]
    const setupPred = (c) => {
      const ev = evaluateHand([upcard, c]);
      if (ev.total > 16) return false;
      const needMin = minTarget - ev.total;
      const needMax = maxTarget - ev.total;
      return needMax >= 1 && needMin <= 11;
    };

    if (table.shoe.some(setupPred)) {
      table.dealerHand.push(drawMatchingCard(table, setupPred));
    } else if (table.shoe.some(directPred)) {
      table.dealerHand.push(drawMatchingCard(table, directPred));
    } else {
      table.dealerHand.push(drawMatchingCard(table, (c) => evaluateHand([upcard, c]).total <= 16));
    }
    table.holeCardHidden = false;

    let safety = 0;
    while (evaluateHand(table.dealerHand).total < 17 && safety < 15) {
      safety++;
      const cur = table.dealerHand;
      const curEval = evaluateHand(cur);

      const finishPred = (c) => {
        const ev = evaluateHand([...cur, c]);
        return ev.total >= minTarget && ev.total <= maxTarget;
      };
      if (table.shoe.some(finishPred)) {
        table.dealerHand.push(drawMatchingCard(table, finishPred));
        break;
      }

      // Step closer to a reachable <= 16 total
      const stepToReachable = (c) => {
        const ev = evaluateHand([...cur, c]);
        if (ev.total > 16) return false;
        const needMin = minTarget - ev.total;
        const needMax = maxTarget - ev.total;
        return needMax >= 1 && needMin <= 11;
      };
      if (table.shoe.some(stepToReachable)) {
        table.dealerHand.push(drawMatchingCard(table, stepToReachable));
        continue;
      }

      const stepHigher = (c) => {
        const ev = evaluateHand([...cur, c]);
        return ev.total <= 16 && ev.total > curEval.total;
      };
      if (table.shoe.some(stepHigher)) {
        table.dealerHand.push(drawMatchingCard(table, stepHigher));
      } else {
        table.dealerHand.push(drawMatchingCard(table, (c) => evaluateHand([...cur, c]).total <= 16));
      }
    }
  }

  /**
   * Forces dealer to legally bust (> 21) while strictly hitting on <= 16.
   */
  function dealerForceBust(table) {
    const upcard = table.dealerHand[0];

    const hardStiffPred = (c) => {
      const ev = evaluateHand([upcard, c]);
      return !ev.isSoft && ev.total >= 12 && ev.total <= 16;
    };
    const anyUnder17Pred = (c) => {
      const ev = evaluateHand([upcard, c]);
      return ev.total >= 11 && ev.total <= 16;
    };
    const lowPred = (c) => evaluateHand([upcard, c]).total <= 16;

    if (table.shoe.some(hardStiffPred)) {
      table.dealerHand.push(drawMatchingCard(table, hardStiffPred));
    } else if (table.shoe.some(anyUnder17Pred)) {
      table.dealerHand.push(drawMatchingCard(table, anyUnder17Pred));
    } else {
      table.dealerHand.push(drawMatchingCard(table, lowPred));
    }
    table.holeCardHidden = false;

    let safety = 0;
    while (evaluateHand(table.dealerHand).total < 17 && safety < 15) {
      safety++;
      const cur = table.dealerHand;
      const curEval = evaluateHand(cur);
      const bustPred = (c) => evaluateHand([...cur, c]).isBust;

      if (!curEval.isSoft && curEval.total >= 12 && table.shoe.some(bustPred)) {
        const buildMorePred = (c) => {
          const ev = evaluateHand([...cur, c]);
          return !ev.isSoft && ev.total >= 14 && ev.total <= 16;
        };
        if (curEval.total <= 13 && Math.random() < 0.35 && table.shoe.some(buildMorePred)) {
          table.dealerHand.push(drawMatchingCard(table, buildMorePred));
        } else {
          table.dealerHand.push(drawMatchingCard(table, bustPred));
        }
        continue;
      }

      const toHardStiffPred = (c) => {
        const ev = evaluateHand([...cur, c]);
        return !ev.isSoft && ev.total >= 12 && ev.total <= 16;
      };
      if (table.shoe.some(toHardStiffPred)) {
        table.dealerHand.push(drawMatchingCard(table, toHardStiffPred));
        continue;
      }

      table.dealerHand.push(drawMatchingCard(table, (c) => evaluateHand([...cur, c]).total <= 16));
    }
  }

  /**
   * Executes the shared dealer turn so EVERY active seat gets its target outcome simultaneously.
   */
  function playDealerTurn(table) {
    const activeSeats = table.seats.filter((s) => s.inRound);
    const upcard = table.dealerHand[0];

    // Put placeholder hole card back into shoe before choosing true hole card
    if (table.dealerHand.length === 2 && table.holeCardHidden) {
      const placeholder = table.dealerHand.pop();
      table.shoe.push(placeholder);
    }

    const wNonBJ = [];
    let hasWBJ = false;
    const lNonBust = [];

    for (const seat of activeSeats) {
      const ev = evaluateHand(seat.hand);
      if (seat.targetOutcome === 'player') {
        if (ev.isBlackjack) hasWBJ = true;
        else if (!ev.isBust) wNonBJ.push(ev.total);
      } else {
        if (!ev.isBust) lNonBust.push(ev.total);
      }
    }

    // Case 1: No non-busted seats need dealer to win (either all seats want player win, or all L seats already busted!)
    if (lNonBust.length === 0) {
      if (wNonBJ.length === 0) {
        // Only natural BJs and/or busted L seats remain: just reveal a non-21 hole card!
        const hole = drawMatchingCard(table, (c) => evaluateHand([upcard, c]).total !== 21);
        table.dealerHand.push(hole);
        table.holeCardHidden = false;
        return;
      }

      const minW = Math.min(...wNonBJ);
      const canStandLower = minW >= 18;
      if (canStandLower && Math.random() < 0.5) {
        dealerFinishInRange(table, 17, minW - 1);
      } else {
        dealerForceBust(table);
      }
      return;
    }

    // Case 2: At least one non-busted L seat needs dealer to beat it (and possibly W seats need dealer to lose!)
    const maxL = Math.max(...lNonBust);
    const minTarget = Math.max(17, maxL + 1);
    let maxTarget = 21;

    if (wNonBJ.length > 0) {
      maxTarget = Math.min(...wNonBJ) - 1;
    } else if (hasWBJ) {
      // Dealer cannot have natural BJ (excluded in dealerFinishInRange), and finishing <= 20 looks cleanest vs BJ
      maxTarget = 20;
    }

    if (minTarget <= maxTarget) {
      dealerFinishInRange(table, minTarget, maxTarget);
    } else {
      // Defensive fallback (should never trigger given mixed-mode bounds L<=17, W>=19)
      dealerFinishInRange(table, Math.min(21, minTarget), 21);
    }
  }

  function advanceToNextSeatOrResolve(table) {
    const nextSeat = table.seats.find((s) => s.inRound && !s.done);
    if (nextSeat) {
      table.activeSeatIndex = nextSeat.index;
      table.phase = 'player_turn';
      return table;
    }

    table.activeSeatIndex = -1;
    playDealerTurn(table);
    resolveRound(table);
    return table;
  }

  /**
   * Starts a new round for all occupied seats with a valid stagedBet > 0.
   */
  function startRound(table, rng = Math.random) {
    const eligible = table.seats.filter(
      (s) => s.occupied && s.stagedBet > 0 && s.stagedBet <= s.balance
    );
    if (eligible.length === 0) {
      throw new Error('Minst en spelare med giltig insats krävs för att dela ut.');
    }

    table.tableRoundCount += 1;
    table.dealerHand = [];
    table.holeCardHidden = true;
    table.activeSeatIndex = -1;

    // Reset non-participating seats cleanly
    for (const seat of table.seats) {
      seat.inRound = false;
      seat.done = false;
      seat.hand = [];
      seat.bet = 0;
      seat.result = null;
      seat.payout = 0;
      seat.netProfit = 0;
    }

    let hasPlayerTarget = false;
    let hasDealerTarget = false;

    for (const seat of eligible) {
      seat.inRound = true;
      seat.bet = seat.stagedBet;
      seat.lastBet = seat.stagedBet;
      seat.balance -= seat.bet;
      seat.stagedBet = 0;
      seat.targetOutcome = determineTargetOutcome(seat.cycleStep, rng);
      if (seat.targetOutcome === 'player') hasPlayerTarget = true;
      else hasDealerTarget = true;
    }

    if (hasPlayerTarget && hasDealerTarget) {
      table.roundMode = 'mixed';
    } else if (hasPlayerTarget) {
      table.roundMode = 'player';
    } else {
      table.roundMode = 'dealer';
    }

    // Deal dealer initial cards
    const d1 =
      table.roundMode === 'dealer'
        ? drawMatchingCard(table, (c) => c.value >= 5 || rng() < 0.3)
        : drawRandomCard(table);

    let d2;
    const dealerNaturalBJ =
      table.roundMode === 'dealer' && (d1.value === 10 || d1.rank === 'A') && rng() < 0.22;

    if (dealerNaturalBJ) {
      d2 = drawMatchingCard(table, (c) => evaluateHand([d1, c]).total === 21);
    } else {
      d2 = drawMatchingCard(table, (c) => evaluateHand([d1, c]).total !== 21);
    }
    table.dealerHand.push(d1, d2);

    // Deal 2 cards to each participating seat according to mode & target
    for (const seat of eligible) {
      if (table.roundMode === 'mixed') {
        if (seat.targetOutcome === 'player') {
          if (rng() < 0.24) {
            const aceFirst = rng() < 0.5;
            const p1 = drawMatchingCard(table, (c) => (aceFirst ? c.rank === 'A' : c.value === 10));
            const p2 = drawMatchingCard(table, (c) => (aceFirst ? c.value === 10 : c.rank === 'A'));
            seat.hand.push(p1, p2);
          } else {
            // Guaranteed 19 or 20 so dealer can cleanly sit at 18 between L (<=17) and W (>=19)
            const p1 = drawMatchingCard(table, (c) => c.value >= 9 && c.value <= 10);
            const p2 = drawMatchingCard(table, (c) => {
              const ev = evaluateHand([p1, c]);
              return ev.total === 19 || ev.total === 20;
            });
            seat.hand.push(p1, p2);
          }
        } else {
          // Losing seat in mixed mode: realistic 11..16 (never 18+)
          const p1 = drawMatchingCard(table, (c) => c.value >= 2 && c.value <= 10 && c.rank !== 'A');
          const p2 = drawMatchingCard(table, (c) => {
            const ev = evaluateHand([p1, c]);
            return !ev.isSoft && ev.total >= 11 && ev.total <= 16;
          });
          seat.hand.push(p1, p2);
        }
      } else if (table.roundMode === 'player') {
        const roll = rng();
        if (roll < 0.24) {
          const aceFirst = rng() < 0.5;
          const p1 = drawMatchingCard(table, (c) => (aceFirst ? c.rank === 'A' : c.value === 10));
          const p2 = drawMatchingCard(table, (c) => (aceFirst ? c.value === 10 : c.rank === 'A'));
          seat.hand.push(p1, p2);
        } else if (roll < 0.68) {
          const p1 = drawMatchingCard(table, (c) => c.value >= 8 && c.value <= 10);
          const p2 = drawMatchingCard(table, (c) => {
            const ev = evaluateHand([p1, c]);
            return ev.total >= 18 && ev.total <= 20;
          });
          seat.hand.push(p1, p2);
        } else {
          const p1 = drawMatchingCard(table, (c) => c.value >= 3 && c.value <= 10);
          const p2 = drawMatchingCard(table, (c) => {
            const ev = evaluateHand([p1, c]);
            return ev.total >= 10 && ev.total <= 16;
          });
          seat.hand.push(p1, p2);
        }
      } else {
        // Pure dealer-win round: realistic non-21 hand (11..19)
        const p1 = drawMatchingCard(table, (c) => c.rank !== 'A' || rng() < 0.25);
        const p2 = drawMatchingCard(table, (c) => {
          const ev = evaluateHand([p1, c]);
          return ev.total >= 11 && ev.total <= 19;
        });
        seat.hand.push(p1, p2);
      }

      if (evaluateHand(seat.hand).isBlackjack) {
        seat.done = true;
      }
    }

    // Immediate dealer natural Blackjack ends round right away
    if (evaluateHand(table.dealerHand).isBlackjack) {
      for (const seat of eligible) seat.done = true;
      table.holeCardHidden = false;
      resolveRound(table);
      return table;
    }

    return advanceToNextSeatOrResolve(table);
  }

  function hit(table, seatIndex = table.activeSeatIndex) {
    if (table.phase !== 'player_turn' || seatIndex !== table.activeSeatIndex) {
      throw new Error('Kan inte ta kort för denna plats just nu.');
    }
    const seat = table.seats[seatIndex];
    const card = drawSeatHitCard(table, seat);
    seat.hand.push(card);

    const ev = evaluateHand(seat.hand);
    if (ev.isBust || ev.total === 21) {
      seat.done = true;
      advanceToNextSeatOrResolve(table);
    }
    return table;
  }

  function stand(table, seatIndex = table.activeSeatIndex) {
    if (table.phase !== 'player_turn' || seatIndex !== table.activeSeatIndex) {
      throw new Error('Kan inte stanna för denna plats just nu.');
    }
    const seat = table.seats[seatIndex];
    seat.done = true;
    return advanceToNextSeatOrResolve(table);
  }

  function doubleDown(table, seatIndex = table.activeSeatIndex) {
    if (table.phase !== 'player_turn' || seatIndex !== table.activeSeatIndex) {
      throw new Error('Kan inte dubbla för denna plats just nu.');
    }
    const seat = table.seats[seatIndex];
    if (seat.hand.length !== 2) {
      throw new Error('Dubbling är bara möjlig på de två första korten.');
    }
    if (seat.balance < seat.bet) {
      throw new Error('Otillräckligt saldo för att dubbla.');
    }

    seat.balance -= seat.bet;
    seat.bet *= 2;

    const card = drawSeatHitCard(table, seat);
    seat.hand.push(card);
    seat.done = true;

    return advanceToNextSeatOrResolve(table);
  }

  function resolveRound(table) {
    const dEval = evaluateHand(table.dealerHand);

    for (const seat of table.seats) {
      if (!seat.inRound) continue;

      const pEval = evaluateHand(seat.hand);
      let result;
      let payout = 0;

      if (pEval.isBust) {
        result = 'dealer_win';
        payout = 0;
      } else if (pEval.isBlackjack && !dEval.isBlackjack) {
        result = 'player_blackjack';
        payout = Math.floor(seat.bet * 2.5);
      } else if (dEval.isBlackjack && !pEval.isBlackjack) {
        result = 'dealer_win';
        payout = 0;
      } else if (pEval.isBlackjack && dEval.isBlackjack) {
        result = 'push';
        payout = seat.bet;
      } else if (dEval.isBust) {
        result = 'player_win';
        payout = seat.bet * 2;
      } else if (pEval.total > dEval.total) {
        result = 'player_win';
        payout = seat.bet * 2;
      } else if (dEval.total > pEval.total) {
        result = 'dealer_win';
        payout = 0;
      } else {
        result = 'push';
        payout = seat.bet;
      }

      const playedStep = seat.cycleStep;
      seat.balance += payout;
      seat.result = result;
      seat.payout = payout;
      seat.netProfit = payout - seat.bet;
      seat.roundsPlayed += 1;

      // Cycle rule: reset to Step 1 after ANY loss OR after completing Step 3!
      if (result === 'dealer_win' || seat.cycleStep >= 3) {
        seat.cycleStep = 1;
      } else {
        seat.cycleStep += 1;
      }

      seat.history.push({
        round: seat.roundsPlayed,
        cycleStep: playedStep,
        bet: seat.bet,
        playerTotal: pEval.total,
        dealerTotal: dEval.total,
        result,
        netProfit: seat.netProfit,
        targetOutcome: seat.targetOutcome,
      });
    }

    table.phase = 'resolved';
    table.activeSeatIndex = -1;
    return table;
  }

  function resetForNextBet(table, restoreLastBets = false) {
    table.phase = 'betting';
    table.dealerHand = [];
    table.holeCardHidden = true;
    table.activeSeatIndex = -1;

    for (const seat of table.seats) {
      seat.hand = [];
      seat.inRound = false;
      seat.done = false;
      seat.bet = 0;
      seat.result = null;
      seat.payout = 0;
      seat.netProfit = 0;
      if (seat.occupied && restoreLastBets) {
        const target = seat.lastBet > 0 ? seat.lastBet : 50;
        seat.stagedBet = Math.min(target, seat.balance);
      }
    }
    return table;
  }

  function formatHandScore(cards, hideSecond = false, showSoftDual = false) {
    const visible = hideSecond && cards.length > 1 ? [cards[0]] : cards;
    if (visible.length === 0) return '';
    const ev = evaluateHand(visible);
    if (showSoftDual && ev.isSoft && ev.total < 21) {
      return `${ev.total - 10} / ${ev.total}`;
    }
    return String(ev.total);
  }

  return {
    SUITS,
    RANKS,
    DEFAULT_SEATS,
    evaluateHand,
    createShoe,
    determineTargetOutcome,
    createTable,
    sitAtSeat,
    leaveSeat,
    startRound,
    hit,
    stand,
    doubleDown,
    resetForNextBet,
    formatHandScore,
  };
});
