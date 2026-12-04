/**
 * Blackjack Game Engine with Configurable Per-Round Outcome Probabilities
 *
 * Rules per player (starting when the player writes their name on a hand):
 * - Round 1: 99% chance player wins (1% dealer wins)
 * - Round 2: 99% chance player wins (1% dealer wins)
 * - Round 3: 99% chance dealer wins (1% player wins)
 * - Round 4+: Standard fair 6-deck Blackjack
 *
 * Dealer follows standard casino rules at all times:
 * - Hits on 16 or less
 * - Stands on 17 or more (including soft 17)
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

  function cardBaseValue(rank) {
    if (rank === 'A') return 11;
    if (rank === 'K' || rank === 'Q' || rank === 'J') return 10;
    return parseInt(rank, 10);
  }

  /**
   * Evaluates a Blackjack hand.
   * Returns { total, isSoft, isBust, isBlackjack, display }
   */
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

  /**
   * Pulls a random card from the shoe matching `predicate`.
   * If shoe runs low or no match exists (extremely rare in 6-deck shoe), reshuffles a fresh shoe.
   */
  function drawMatchingCard(state, predicate) {
    if (state.shoe.length < 52) {
      state.shoe = createShoe(NUM_DECKS);
    }

    const matchingIndices = [];
    for (let i = 0; i < state.shoe.length; i++) {
      if (predicate(state.shoe[i])) {
        matchingIndices.push(i);
      }
    }

    if (matchingIndices.length === 0) {
      // Refresh shoe if somehow depleted of a specific rank
      state.shoe = createShoe(NUM_DECKS);
      for (let i = 0; i < state.shoe.length; i++) {
        if (predicate(state.shoe[i])) {
          matchingIndices.push(i);
        }
      }
    }

    if (matchingIndices.length === 0) {
      return state.shoe.pop();
    }

    const chosenIdx = matchingIndices[Math.floor(Math.random() * matchingIndices.length)];
    const [card] = state.shoe.splice(chosenIdx, 1);
    return card;
  }

  function drawRandomCard(state) {
    if (state.shoe.length < 52) {
      state.shoe = createShoe(NUM_DECKS);
    }
    return state.shoe.pop();
  }

  /**
   * Determines the scripted target outcome for a given round number (1-indexed).
   * - Round 1: 99% 'player', 1% 'dealer'
   * - Round 2: 99% 'player', 1% 'dealer'
   * - Round 3: 99% 'dealer', 1% 'player'
   * - Round 4+: 'fair'
   */
  function determineTargetOutcome(roundNumber, rng = Math.random) {
    if (roundNumber === 1 || roundNumber === 2) {
      return rng() < 0.99 ? 'player' : 'dealer';
    }
    if (roundNumber === 3) {
      return rng() < 0.99 ? 'dealer' : 'player';
    }
    return 'fair';
  }

  /**
   * Picks a card for the player when hitting during a rigged round.
   */
  function drawPlayerHitCard(state, targetOutcome) {
    if (targetOutcome === 'fair') {
      return drawRandomCard(state);
    }

    const currentHand = state.playerHand;
    const currentEval = evaluateHand(currentHand);

    if (targetOutcome === 'player') {
      // Guarantee the player does NOT bust, and prefer strong totals (18-21)
      const candidates = state.shoe.filter((c) => {
        const next = evaluateHand([...currentHand, c]);
        return !next.isBust;
      });

      if (candidates.length === 0) {
        return drawMatchingCard(state, (c) => !evaluateHand([...currentHand, c]).isBust);
      }

      // Categorize non-busting outcomes for realistic play
      const strong = (c) => {
        const t = evaluateHand([...currentHand, c]).total;
        return t >= 18 && t <= 21;
      };
      const great = (c) => {
        const t = evaluateHand([...currentHand, c]).total;
        return t >= 19 && t <= 21;
      };
      const safe = (c) => !evaluateHand([...currentHand, c]).isBust;

      // If current total is small (<= 11), allow natural building or jumping straight to 18-21
      if (currentEval.total >= 12) {
        if (Math.random() < 0.72 && state.shoe.some(great)) {
          return drawMatchingCard(state, great);
        }
        if (state.shoe.some(strong)) {
          return drawMatchingCard(state, strong);
        }
      } else if (Math.random() < 0.55 && state.shoe.some(strong)) {
        return drawMatchingCard(state, strong);
      }

      return drawMatchingCard(state, safe);
    }

    if (targetOutcome === 'dealer') {
      // Never allow player to reach 21 on a dealer-win round.
      // If a bust card exists (hard 12-20), strongly favor busting (~75%) or staying awkward (14-18)
      // so the player either busts or lands <= 20 where dealer cleanly beats them.
      const bustPred = (c) => evaluateHand([...currentHand, c]).isBust;
      const non21Pred = (c) => {
        const next = evaluateHand([...currentHand, c]);
        return !next.isBust && next.total <= 19;
      };
      const under21Pred = (c) => {
        const next = evaluateHand([...currentHand, c]);
        return !next.isBust && next.total <= 20;
      };

      const canBust = state.shoe.some(bustPred);
      if (canBust) {
        // Bust most of the time on hard 12-20 (feels natural, especially on 14-17)
        const bustChance = currentEval.total >= 15 ? 0.85 : 0.68;
        if (Math.random() < bustChance) {
          return drawMatchingCard(state, bustPred);
        }
        // Otherwise give an awkward non-21 card (still <= 19 so dealer easily beats it)
        if (state.shoe.some(non21Pred)) {
          return drawMatchingCard(state, non21Pred);
        }
        return drawMatchingCard(state, bustPred);
      }

      // Cannot bust yet (total <= 11 or soft hand): never land on 21!
      // Prefer landing on awkward hard 13-17 so player either hits again and busts, or stands and loses
      const awkwardPred = (c) => {
        const next = evaluateHand([...currentHand, c]);
        return !next.isBust && !next.isSoft && next.total >= 13 && next.total <= 17;
      };
      if (Math.random() < 0.75 && state.shoe.some(awkwardPred)) {
        return drawMatchingCard(state, awkwardPred);
      }
      if (state.shoe.some(non21Pred)) {
        return drawMatchingCard(state, non21Pred);
      }
      if (state.shoe.some(under21Pred)) {
        return drawMatchingCard(state, under21Pred);
      }
      return drawMatchingCard(state, (c) => evaluateHand([...currentHand, c]).total !== 21);
    }

    return drawRandomCard(state);
  }

  /**
   * Builds a legal sequence of dealer cards (starting from [upcard]) that:
   * - Strictly obeys dealer hits <= 16, stands >= 17
   * - Guarantees `desiredResult`:
   *   - 'player': dealer busts OR (17 <= dealerTotal < playerTotal) (or player has natural BJ and dealer doesn't)
   *   - 'dealer': dealer finishes with playerTotal < dealerTotal <= 21
   */
  function playRiggedDealerTurn(state, targetOutcome) {
    const playerEval = evaluateHand(state.playerHand);
    const upcard = state.dealerHand[0];

    // Replace the placeholder/hidden hole card cleanly from the shoe
    // (When rigged, we put the temporary hole card back into the shoe first so we draw genuinely)
    if (state.dealerHand.length === 2 && state.holeCardHidden) {
      const placeholder = state.dealerHand.pop();
      state.shoe.push(placeholder);
    }

    if (targetOutcome === 'player') {
      // Case 1: Player has natural Blackjack -> dealer simply needs ANY hole card that doesn't make 21
      if (playerEval.isBlackjack) {
        const hole = drawMatchingCard(state, (c) => evaluateHand([upcard, c]).total !== 21);
        state.dealerHand.push(hole);
        state.holeCardHidden = false;
        return;
      }

      // Case 2: Player stood (or doubled / hit to 21) with total `playerEval.total`
      // Decide whether dealer loses by standing lower (only possible if playerEval.total >= 18) or by busting.
      const canLoseByStandingLower = playerEval.total >= 18;
      const preferLowerStand = canLoseByStandingLower && Math.random() < 0.55;

      if (preferLowerStand) {
        // Try to finish cleanly at 17..(playerEval.total - 1)
        const maxDealer = playerEval.total - 1;
        // First check if a single hole card finishes directly in [17, maxDealer]
        const directHolePred = (c) => {
          const ev = evaluateHand([upcard, c]);
          return ev.total >= 17 && ev.total <= maxDealer;
        };
        if (Math.random() < 0.5 && state.shoe.some(directHolePred)) {
          state.dealerHand.push(drawMatchingCard(state, directHolePred));
          state.holeCardHidden = false;
          return;
        }

        // Otherwise build to <= 16 first, then finish in [17, maxDealer]
        const setupHolePred = (c) => {
          const ev = evaluateHand([upcard, c]);
          return ev.total >= 10 && ev.total <= 16;
        };
        if (state.shoe.some(setupHolePred)) {
          state.dealerHand.push(drawMatchingCard(state, setupHolePred));
          state.holeCardHidden = false;
          let safety = 0;
          while (evaluateHand(state.dealerHand).total < 17 && safety < 15) {
            safety++;
            const cur = state.dealerHand;
            const finishPred = (c) => {
              const ev = evaluateHand([...cur, c]);
              return ev.total >= 17 && ev.total <= maxDealer;
            };
            if (state.shoe.some(finishPred)) {
              state.dealerHand.push(drawMatchingCard(state, finishPred));
              break;
            }
            // Fallback to busting if needed
            const bustPred = (c) => evaluateHand([...cur, c]).isBust;
            if (state.shoe.some(bustPred)) {
              state.dealerHand.push(drawMatchingCard(state, bustPred));
              break;
            }
            // Otherwise step closer to 12..16
            const stepPred = (c) => {
              const ev = evaluateHand([...cur, c]);
              return !ev.isBust && ev.total <= 16;
            };
            state.dealerHand.push(drawMatchingCard(state, stepPred));
          }
          return;
        }
      }

      // Otherwise: Force a legal dealer bust (> 21) while strictly hitting on <= 16!
      // Step 1: Choose hole card so total is <= 16 (prefer hard 12-16, or soft 13-16 if upcard is Ace)
      const hardStiffPred = (c) => {
        const ev = evaluateHand([upcard, c]);
        return !ev.isSoft && ev.total >= 12 && ev.total <= 16;
      };
      const anyUnder17Pred = (c) => {
        const ev = evaluateHand([upcard, c]);
        return ev.total >= 11 && ev.total <= 16;
      };
      const lowPred = (c) => evaluateHand([upcard, c]).total <= 16;

      if (state.shoe.some(hardStiffPred)) {
        state.dealerHand.push(drawMatchingCard(state, hardStiffPred));
      } else if (state.shoe.some(anyUnder17Pred)) {
        state.dealerHand.push(drawMatchingCard(state, anyUnder17Pred));
      } else {
        state.dealerHand.push(drawMatchingCard(state, lowPred));
      }
      state.holeCardHidden = false;

      // Step 2: While dealer total < 17, draw toward bust (> 21)
      let safety = 0;
      while (evaluateHand(state.dealerHand).total < 17 && safety < 15) {
        safety++;
        const cur = state.dealerHand;
        const curEval = evaluateHand(cur);

        // If hard 12..16, we can bust on this card!
        const bustPred = (c) => evaluateHand([...cur, c]).isBust;
        if (!curEval.isSoft && curEval.total >= 12 && state.shoe.some(bustPred)) {
          // Small chance to draw one more small card to 14-16 for dramatic suspense, otherwise bust immediately
          const buildMorePred = (c) => {
            const ev = evaluateHand([...cur, c]);
            return !ev.isSoft && ev.total >= 14 && ev.total <= 16;
          };
          if (curEval.total <= 13 && Math.random() < 0.35 && state.shoe.some(buildMorePred)) {
            state.dealerHand.push(drawMatchingCard(state, buildMorePred));
          } else {
            state.dealerHand.push(drawMatchingCard(state, bustPred));
          }
          continue;
        }

        // If soft 12..16 (e.g., Ace + 5 = soft 16), draw a 10/9/8 so it turns into a hard 12..16!
        const toHardStiffPred = (c) => {
          const ev = evaluateHand([...cur, c]);
          return !ev.isSoft && ev.total >= 12 && ev.total <= 16;
        };
        if (state.shoe.some(toHardStiffPred)) {
          state.dealerHand.push(drawMatchingCard(state, toHardStiffPred));
          continue;
        }

        // Otherwise keep total <= 16
        const keepLowPred = (c) => evaluateHand([...cur, c]).total <= 16;
        state.dealerHand.push(drawMatchingCard(state, keepLowPred));
      }
      return;
    }

    if (targetOutcome === 'dealer') {
      // Dealer must finish with: playerEval.total < dealerTotal <= 21
      // (and >= 17 since dealer stands on 17+).
      const minTarget = Math.max(17, playerEval.total + 1);
      const maxTarget = 21;

      // Edge case safeguard: if player somehow reached 21 on 3+ cards, dealer needs natural BJ (2-card 21)
      // (Our hit logic prevents player from reaching 21 in dealer-win rounds, so minTarget <= 21 always holds.)
      if (minTarget > 21) {
        // Draw hole card to make natural Blackjack if possible
        const bjPred = (c) => evaluateHand([upcard, c]).total === 21;
        state.dealerHand.push(
          state.shoe.some(bjPred) ? drawMatchingCard(state, bjPred) : drawRandomCard(state)
        );
        state.holeCardHidden = false;
        return;
      }

      // Decide whether to hit target immediately on the 2-card reveal (excluding surprise 2-card BJ)
      // or draw 1-2 extra cards for drama
      const directWinPred = (c) => {
        const ev = evaluateHand([upcard, c]);
        return !ev.isBlackjack && ev.total >= minTarget && ev.total <= maxTarget;
      };

      const wantImmediate = Math.random() < 0.55;
      if (wantImmediate && state.shoe.some(directWinPred)) {
        state.dealerHand.push(drawMatchingCard(state, directWinPred));
        state.holeCardHidden = false;
        return;
      }

      // Otherwise pick a hole card that keeps dealer <= 16 AND reachable to [minTarget, 21] in one draw!
      // Reachable means: total in [minTarget - 11, 16] (so an Ace..10 can land cleanly in [minTarget, 21])
      const setupPred = (c) => {
        const ev = evaluateHand([upcard, c]);
        if (ev.total > 16) return false;
        // Check if at least one rank in 2..11 can bring ev.total into [minTarget, 21]
        const needMin = minTarget - ev.total;
        const needMax = 21 - ev.total;
        return needMax >= 1 && needMin <= 11;
      };

      if (state.shoe.some(setupPred)) {
        state.dealerHand.push(drawMatchingCard(state, setupPred));
      } else if (state.shoe.some(directWinPred)) {
        state.dealerHand.push(drawMatchingCard(state, directWinPred));
      } else {
        // Fallback: any card keeping total <= 16
        state.dealerHand.push(drawMatchingCard(state, (c) => evaluateHand([upcard, c]).total <= 16));
      }
      state.holeCardHidden = false;

      // Draw until dealerTotal >= 17, landing strictly inside [minTarget, 21]
      let safety = 0;
      while (evaluateHand(state.dealerHand).total < 17 && safety < 15) {
        safety++;
        const cur = state.dealerHand;
        const finishPred = (c) => {
          const ev = evaluateHand([...cur, c]);
          return ev.total >= minTarget && ev.total <= maxTarget;
        };

        if (state.shoe.some(finishPred)) {
          state.dealerHand.push(drawMatchingCard(state, finishPred));
          break;
        }

        // Otherwise take a step card that stays <= 16 and moves closer to minTarget - 10..16
        const stepPred = (c) => {
          const ev = evaluateHand([...cur, c]);
          return ev.total <= 16 && ev.total >= evaluateHand(cur).total + 1;
        };
        if (state.shoe.some(stepPred)) {
          state.dealerHand.push(drawMatchingCard(state, stepPred));
        } else {
          // If soft hand, convert or take small card keeping <= 16
          const safeLow = (c) => evaluateHand([...cur, c]).total <= 16;
          state.dealerHand.push(drawMatchingCard(state, safeLow));
        }
      }
      return;
    }
  }

  /**
   * Standard fair dealer turn (hits <= 16, stands >= 17).
   */
  function playFairDealerTurn(state) {
    state.holeCardHidden = false;
    while (evaluateHand(state.dealerHand).total < 17) {
      state.dealerHand.push(drawRandomCard(state));
    }
  }

  /**
   * Creates a new Blackjack session for a player.
   */
  function createSession(playerName, startingBalance = 1000) {
    return {
      playerName: (playerName || '').trim(),
      balance: startingBalance,
      roundsPlayed: 0, // Completed rounds for this player name
      currentRoundNumber: 0,
      shoe: createShoe(NUM_DECKS),
      phase: 'betting', // 'betting' | 'player_turn' | 'resolved'
      bet: 0,
      playerHand: [],
      dealerHand: [],
      holeCardHidden: true,
      targetOutcome: 'fair', // 'player' | 'dealer' | 'fair'
      result: null, // 'player_blackjack' | 'player_win' | 'dealer_win' | 'push'
      payout: 0,
      netProfit: 0,
      history: [],
    };
  }

  /**
   * Starts a new hand with the specified wager.
   */
  function startRound(state, betAmount, rng = Math.random) {
    if (!state.playerName) {
      throw new Error('Spelaren måste skriva in sitt namn innan en hand kan startas.');
    }
    if (betAmount <= 0 || betAmount > state.balance) {
      throw new Error('Ogiltig insats.');
    }

    state.currentRoundNumber = state.roundsPlayed + 1;
    state.targetOutcome = determineTargetOutcome(state.currentRoundNumber, rng);
    state.bet = betAmount;
    state.balance -= betAmount;
    state.playerHand = [];
    state.dealerHand = [];
    state.holeCardHidden = true;
    state.result = null;
    state.payout = 0;
    state.netProfit = 0;

    if (state.targetOutcome === 'fair') {
      // Completely fair deal
      state.playerHand.push(drawRandomCard(state));
      state.dealerHand.push(drawRandomCard(state));
      state.playerHand.push(drawRandomCard(state));
      state.dealerHand.push(drawRandomCard(state));
    } else if (state.targetOutcome === 'player') {
      // Deal realistic strong/playable player hand
      const roll = rng();
      if (roll < 0.24) {
        // Natural Blackjack (~24% of player-win rounds for excitement!)
        const aceFirst = rng() < 0.5;
        const p1 = drawMatchingCard(state, (c) => (aceFirst ? c.rank === 'A' : c.value === 10));
        const d1 = drawRandomCard(state);
        const p2 = drawMatchingCard(state, (c) => (aceFirst ? c.value === 10 : c.rank === 'A'));
        const d2 = drawMatchingCard(state, (c) => evaluateHand([d1, c]).total !== 21);
        state.playerHand.push(p1, p2);
        state.dealerHand.push(d1, d2);
      } else if (roll < 0.68) {
        // Strong standing hand (18-20)
        const p1 = drawMatchingCard(state, (c) => c.value >= 8 && c.value <= 10);
        const d1 = drawRandomCard(state);
        const p2 = drawMatchingCard(state, (c) => {
          const ev = evaluateHand([p1, c]);
          return ev.total >= 18 && ev.total <= 20;
        });
        const d2 = drawMatchingCard(state, (c) => evaluateHand([d1, c]).total !== 21);
        state.playerHand.push(p1, p2);
        state.dealerHand.push(d1, d2);
      } else {
        // Interactive playable hand (10-16) so player enjoys hitting/doubling
        const p1 = drawMatchingCard(state, (c) => c.value >= 3 && c.value <= 10);
        const d1 = drawRandomCard(state);
        const p2 = drawMatchingCard(state, (c) => {
          const ev = evaluateHand([p1, c]);
          return ev.total >= 10 && ev.total <= 16;
        });
        const d2 = drawMatchingCard(state, (c) => evaluateHand([d1, c]).total !== 21);
        state.playerHand.push(p1, p2);
        state.dealerHand.push(d1, d2);
      }
    } else if (state.targetOutcome === 'dealer') {
      // Deal player a realistic non-21 hand (never natural Blackjack!)
      // Dealer upcard can be anything (preferring realistic mid-to-high cards 5..A)
      const p1 = drawMatchingCard(state, (c) => c.rank !== 'A' || rng() < 0.25);
      const d1 = drawMatchingCard(state, (c) => c.value >= 5 || rng() < 0.3);
      const p2 = drawMatchingCard(state, (c) => {
        const ev = evaluateHand([p1, c]);
        // Keep initial total between 11 and 19 (occasionally 20), NEVER 21
        return ev.total >= 11 && ev.total <= 19;
      });
      // Placeholder hidden card (will be legitimately replaced if dealer reveals,
      // unless dealer gets an immediate natural Blackjack on ~18% of Round 3 hands!)
      const dealerNaturalBJ = (d1.value === 10 || d1.rank === 'A') && rng() < 0.22;
      let d2;
      if (dealerNaturalBJ) {
        d2 = drawMatchingCard(state, (c) => evaluateHand([d1, c]).total === 21);
      } else {
        d2 = drawMatchingCard(state, (c) => evaluateHand([d1, c]).total !== 21);
      }
      state.playerHand.push(p1, p2);
      state.dealerHand.push(d1, d2);
    }

    const pEval = evaluateHand(state.playerHand);
    const dEval = evaluateHand(state.dealerHand);

    // Check immediate natural Blackjacks
    if (pEval.isBlackjack || dEval.isBlackjack) {
      state.holeCardHidden = false;
      resolveRound(state);
      return state;
    }

    state.phase = 'player_turn';
    return state;
  }

  /**
   * Player chooses Hit (Ta kort).
   */
  function hit(state) {
    if (state.phase !== 'player_turn') {
      throw new Error('Kan inte ta kort i nuvarande fas.');
    }

    const card = drawPlayerHitCard(state, state.targetOutcome);
    state.playerHand.push(card);

    const pEval = evaluateHand(state.playerHand);
    if (pEval.isBust) {
      state.holeCardHidden = false;
      resolveRound(state);
    } else if (pEval.total === 21) {
      // Auto-stand on 21
      stand(state);
    }

    return state;
  }

  /**
   * Player chooses Stand (Stanna).
   */
  function stand(state) {
    if (state.phase !== 'player_turn') {
      throw new Error('Kan inte stanna i nuvarande fas.');
    }

    if (state.targetOutcome === 'fair') {
      playFairDealerTurn(state);
    } else {
      playRiggedDealerTurn(state, state.targetOutcome);
    }

    resolveRound(state);
    return state;
  }

  /**
   * Player chooses Double Down (Dubbla) — only allowed on initial 2 cards with sufficient balance.
   */
  function doubleDown(state) {
    if (state.phase !== 'player_turn' || state.playerHand.length !== 2) {
      throw new Error('Dubbling är bara möjlig på de två första korten.');
    }
    if (state.balance < state.bet) {
      throw new Error('Otillräckligt saldo för att dubbla.');
    }

    state.balance -= state.bet;
    state.bet *= 2;

    const card = drawPlayerHitCard(state, state.targetOutcome);
    state.playerHand.push(card);

    const pEval = evaluateHand(state.playerHand);
    if (pEval.isBust) {
      state.holeCardHidden = false;
      resolveRound(state);
    } else {
      stand(state);
    }

    return state;
  }

  /**
   * Finalizes the round, computes payout, updates balance and history.
   */
  function resolveRound(state) {
    const pEval = evaluateHand(state.playerHand);
    const dEval = evaluateHand(state.dealerHand);

    let result;
    let payout = 0;

    if (pEval.isBust) {
      result = 'dealer_win';
      payout = 0;
    } else if (pEval.isBlackjack && !dEval.isBlackjack) {
      result = 'player_blackjack';
      payout = Math.floor(state.bet * 2.5); // 3:2 payout (bet + 1.5x bet)
    } else if (dEval.isBlackjack && !pEval.isBlackjack) {
      result = 'dealer_win';
      payout = 0;
    } else if (pEval.isBlackjack && dEval.isBlackjack) {
      result = 'push';
      payout = state.bet;
    } else if (dEval.isBust) {
      result = 'player_win';
      payout = state.bet * 2;
    } else if (pEval.total > dEval.total) {
      result = 'player_win';
      payout = state.bet * 2;
    } else if (dEval.total > pEval.total) {
      result = 'dealer_win';
      payout = 0;
    } else {
      result = 'push';
      payout = state.bet;
    }

    state.balance += payout;
    state.result = result;
    state.payout = payout;
    state.netProfit = payout - state.bet;
    state.phase = 'resolved';
    state.roundsPlayed += 1;

    state.history.push({
      round: state.roundsPlayed,
      bet: state.bet,
      playerTotal: pEval.total,
      dealerTotal: dEval.total,
      result,
      netProfit: state.netProfit,
      targetOutcome: state.targetOutcome,
    });

    return state;
  }

  /**
   * Prepares for the next round's bet.
   */
  function resetForNextBet(state) {
    state.phase = 'betting';
    state.playerHand = [];
    state.dealerHand = [];
    state.holeCardHidden = true;
    state.bet = 0;
    state.result = null;
    state.payout = 0;
    state.netProfit = 0;
    return state;
  }

  /**
   * Formats hand total nicely for UI (e.g. "7 / 17" for soft 17 during player turn).
   */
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
    evaluateHand,
    createShoe,
    determineTargetOutcome,
    createSession,
    startRound,
    hit,
    stand,
    doubleDown,
    resetForNextBet,
    formatHandScore,
  };
});
