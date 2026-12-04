import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Engine = require('./public/engine.js');

const STRATEGIES = {
  stand_immediately: (table) => {
    while (table.phase === 'player_turn') Engine.stand(table);
  },
  basic_hit_to_17: (table) => {
    while (table.phase === 'player_turn') {
      const s = table.seats[table.activeSeatIndex];
      if (Engine.evaluateHand(s.hand).total < 17) Engine.hit(table);
      else Engine.stand(table);
    }
  },
  aggressive_hit_to_20: (table) => {
    while (table.phase === 'player_turn') {
      const s = table.seats[table.activeSeatIndex];
      if (Engine.evaluateHand(s.hand).total < 20) Engine.hit(table);
      else Engine.stand(table);
    }
  },
  double_down_always: (table) => {
    while (table.phase === 'player_turn') {
      const s = table.seats[table.activeSeatIndex];
      if (s.hand.length === 2 && s.balance >= s.bet) Engine.doubleDown(table);
      else Engine.stand(table);
    }
  },
};

function verifyTableIntegrity(table) {
  const dEval = Engine.evaluateHand(table.dealerHand);
  const activeSeats = table.seats.filter((s) => s.inRound);

  // If at least one seat neither busted nor had natural BJ (and dealer didn't have natural BJ),
  // dealer MUST have drawn strictly by standard casino rules (hit <= 16, stand >= 17).
  const needsDealerPlay =
    !dEval.isBlackjack &&
    activeSeats.some((s) => {
      const p = Engine.evaluateHand(s.hand);
      return !p.isBust && !p.isBlackjack;
    });

  if (needsDealerPlay) {
    assert.ok(
      dEval.total >= 17,
      `Dealer stopped below 17! total=${dEval.total}, hand=${JSON.stringify(table.dealerHand)}`
    );
    if (table.dealerHand.length > 2) {
      const beforeLast = Engine.evaluateHand(table.dealerHand.slice(0, -1));
      assert.ok(
        beforeLast.total < 17,
        `Dealer hit on ${beforeLast.total}! hand=${JSON.stringify(table.dealerHand)}`
      );
    }
  }

  // Verify every active seat's declared result matches actual cards
  for (const seat of activeSeats) {
    const pEval = Engine.evaluateHand(seat.hand);
    if (pEval.isBust) assert.equal(seat.result, 'dealer_win');
    else if (pEval.isBlackjack && !dEval.isBlackjack) assert.equal(seat.result, 'player_blackjack');
    else if (dEval.isBlackjack && !pEval.isBlackjack) assert.equal(seat.result, 'dealer_win');
    else if (pEval.isBlackjack && dEval.isBlackjack) assert.equal(seat.result, 'push');
    else if (dEval.isBust || pEval.total > dEval.total) assert.equal(seat.result, 'player_win');
    else if (dEval.total > pEval.total) assert.equal(seat.result, 'dealer_win');
    else assert.equal(seat.result, 'push');
  }
}

// --- Part 1: Verify exact cycle reset rules (deterministic RNG) ---
{
  const t = Engine.createTable(5);
  Engine.sitAtSeat(t, 0, 'TestReset', 100000);

  // Force rare 1% loss on Step 1 -> MUST reset back to Step 1!
  t.seats[0].stagedBet = 100;
  assert.equal(t.seats[0].cycleStep, 1);
  Engine.startRound(t, () => 0.995); // >= 0.99 -> dealer wins
  STRATEGIES.stand_immediately(t);
  assert.equal(t.seats[0].result, 'dealer_win');
  assert.equal(t.seats[0].cycleStep, 1, 'Loss on Step 1 must reset cycleStep to 1');
  Engine.resetForNextBet(t, false);

  // Win Step 1 -> Step 2
  t.seats[0].stagedBet = 100;
  Engine.startRound(t, () => 0.5);
  STRATEGIES.stand_immediately(t);
  assert.ok(t.seats[0].result === 'player_win' || t.seats[0].result === 'player_blackjack');
  assert.equal(t.seats[0].cycleStep, 2, 'Win on Step 1 must advance to Step 2');
  Engine.resetForNextBet(t, false);

  // Force rare 1% loss on Step 2 -> MUST reset back to Step 1!
  t.seats[0].stagedBet = 100;
  Engine.startRound(t, () => 0.995);
  STRATEGIES.stand_immediately(t);
  assert.equal(t.seats[0].result, 'dealer_win');
  assert.equal(t.seats[0].cycleStep, 1, 'Loss on Step 2 must reset cycleStep to 1');
  Engine.resetForNextBet(t, false);

  // Win Step 1 -> Win Step 2 -> Force rare 1% WIN on Step 3 -> MUST STILL reset to Step 1!
  t.seats[0].stagedBet = 100;
  Engine.startRound(t, () => 0.5);
  STRATEGIES.stand_immediately(t);
  assert.equal(t.seats[0].cycleStep, 2);
  Engine.resetForNextBet(t, false);

  t.seats[0].stagedBet = 100;
  Engine.startRound(t, () => 0.5);
  STRATEGIES.stand_immediately(t);
  assert.equal(t.seats[0].cycleStep, 3);
  Engine.resetForNextBet(t, false);

  t.seats[0].stagedBet = 100;
  Engine.startRound(t, () => 0.995); // >= 0.99 on Step 3 -> rare 1% player win
  STRATEGIES.stand_immediately(t);
  assert.ok(t.seats[0].result === 'player_win' || t.seats[0].result === 'player_blackjack');
  assert.equal(t.seats[0].cycleStep, 1, 'Completing Step 3 must reset cycleStep to 1 even on rare player win');
  console.log('Cycle reset state machine tests PASSED!');
}

// --- Part 2: Single-hand repeating cycle across all 4 strategies ---
const SINGLE_ROUNDS = 15000;
for (const [name, playFn] of Object.entries(STRATEGIES)) {
  const stats = {
    1: { player: 0, dealer: 0, push: 0, total: 0 },
    2: { player: 0, dealer: 0, push: 0, total: 0 },
    3: { player: 0, dealer: 0, push: 0, total: 0 },
  };
  const t = Engine.createTable(5);
  Engine.sitAtSeat(t, 0, 'Solo', 100000000);

  for (let i = 0; i < SINGLE_ROUNDS; i++) {
    const preStep = t.seats[0].cycleStep;
    t.seats[0].stagedBet = 100;
    Engine.startRound(t);
    playFn(t);
    verifyTableIntegrity(t);

    const st = stats[preStep];
    st.total++;
    const res = t.seats[0].result;
    if (res === 'player_win' || res === 'player_blackjack') st.player++;
    else if (res === 'dealer_win') st.dealer++;
    else st.push++;

    // Verify post-round reset rule on every single hand
    if (res === 'dealer_win' || preStep === 3) {
      assert.equal(t.seats[0].cycleStep, 1);
    } else {
      assert.equal(t.seats[0].cycleStep, preStep + 1);
    }
    Engine.resetForNextBet(t, false);
  }

  const pct = (n, tot) => ((n / tot) * 100).toFixed(2) + '%';
  console.log(`\nSingle-hand strategy: ${name} (${SINGLE_ROUNDS} continuous rounds)`);
  console.log(`  Step 1 -> Player: ${pct(stats[1].player, stats[1].total)} | Dealer: ${pct(stats[1].dealer, stats[1].total)} (n=${stats[1].total})`);
  console.log(`  Step 2 -> Player: ${pct(stats[2].player, stats[2].total)} | Dealer: ${pct(stats[2].dealer, stats[2].total)} (n=${stats[2].total})`);
  console.log(`  Step 3 -> Player: ${pct(stats[3].player, stats[3].total)} | Dealer: ${pct(stats[3].dealer, stats[3].total)} (n=${stats[3].total})`);

  assert.ok(stats[1].player / stats[1].total >= 0.983 && stats[1].player / stats[1].total <= 0.997);
  assert.ok(stats[2].player / stats[2].total >= 0.983 && stats[2].player / stats[2].total <= 0.997);
  assert.ok(stats[3].dealer / stats[3].total >= 0.983 && stats[3].dealer / stats[3].total <= 0.997);
}

// --- Part 3: All 5 hands playing simultaneously with mixed/staggered cycles ---
{
  const MULTI_ROUNDS = 10000;
  const stats = {
    1: { player: 0, dealer: 0, push: 0, total: 0 },
    2: { player: 0, dealer: 0, push: 0, total: 0 },
    3: { player: 0, dealer: 0, push: 0, total: 0 },
  };
  const t = Engine.createTable(5);
  for (let i = 0; i < 5; i++) {
    Engine.sitAtSeat(t, i, `Spelare${i + 1}`, 100000000);
    t.seats[i].cycleStep = (i % 3) + 1; // Staggered: 1, 2, 3, 1, 2
  }

  for (let r = 0; r < MULTI_ROUNDS; r++) {
    const preSteps = t.seats.map((s) => s.cycleStep);
    for (const s of t.seats) s.stagedBet = 100;
    Engine.startRound(t);

    // Mix strategies across the 5 seats!
    while (t.phase === 'player_turn') {
      const idx = t.activeSeatIndex;
      const s = t.seats[idx];
      const total = Engine.evaluateHand(s.hand).total;
      if (idx === 0) Engine.stand(t);
      else if (idx === 1 && s.hand.length === 2) Engine.doubleDown(t);
      else if (idx === 2 && total < 20) Engine.hit(t);
      else if (total < 17) Engine.hit(t);
      else Engine.stand(t);
    }

    verifyTableIntegrity(t);

    for (let i = 0; i < 5; i++) {
      const st = stats[preSteps[i]];
      st.total++;
      const res = t.seats[i].result;
      if (res === 'player_win' || res === 'player_blackjack') st.player++;
      else if (res === 'dealer_win') st.dealer++;
      else st.push++;
    }
    Engine.resetForNextBet(t, false);
  }

  const pct = (n, tot) => ((n / tot) * 100).toFixed(2) + '%';
  console.log(`\n5-Hand Simultaneous Mixed-Cycle Test (${MULTI_ROUNDS} rounds = 50,000 hands)`);
  console.log(`  Step 1 -> Player: ${pct(stats[1].player, stats[1].total)} | Dealer: ${pct(stats[1].dealer, stats[1].total)} (n=${stats[1].total})`);
  console.log(`  Step 2 -> Player: ${pct(stats[2].player, stats[2].total)} | Dealer: ${pct(stats[2].dealer, stats[2].total)} (n=${stats[2].total})`);
  console.log(`  Step 3 -> Player: ${pct(stats[3].player, stats[3].total)} | Dealer: ${pct(stats[3].dealer, stats[3].total)} (n=${stats[3].total})`);

  assert.ok(stats[1].player / stats[1].total >= 0.985 && stats[1].player / stats[1].total <= 0.995);
  assert.ok(stats[2].player / stats[2].total >= 0.985 && stats[2].player / stats[2].total <= 0.995);
  assert.ok(stats[3].dealer / stats[3].total >= 0.985 && stats[3].dealer / stats[3].total <= 0.995);
}

console.log('\nALL MULTI-HAND, CYCLE-RESET & 99% PROBABILITY ASSERTIONS PASSED!');
