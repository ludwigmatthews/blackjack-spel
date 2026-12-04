import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Engine = require('./public/engine.js');

const STRATEGIES = {
  stand_immediately: (state) => {
    Engine.stand(state);
  },
  basic_hit_to_17: (state) => {
    while (state.phase === 'player_turn') {
      const ev = Engine.evaluateHand(state.playerHand);
      if (ev.total < 17) Engine.hit(state);
      else Engine.stand(state);
    }
  },
  aggressive_hit_to_20: (state) => {
    while (state.phase === 'player_turn') {
      const ev = Engine.evaluateHand(state.playerHand);
      if (ev.total < 20) Engine.hit(state);
      else Engine.stand(state);
    }
  },
  double_down_always: (state) => {
    if (state.phase === 'player_turn') {
      Engine.doubleDown(state);
    }
  },
};

function verifyHandIntegrity(state) {
  const pEval = Engine.evaluateHand(state.playerHand);
  const dEval = Engine.evaluateHand(state.dealerHand);

  // Verify dealer rule compliance if player did not bust and neither had natural BJ
  if (!pEval.isBust && !pEval.isBlackjack && !dEval.isBlackjack) {
    assert.ok(
      dEval.total >= 17,
      `Dealer stopped below 17! Dealer total=${dEval.total}, hand=${JSON.stringify(state.dealerHand)}`
    );
    // Check dealer never drew another card after already reaching >= 17
    if (state.dealerHand.length > 2) {
      const beforeLast = Engine.evaluateHand(state.dealerHand.slice(0, -1));
      assert.ok(
        beforeLast.total < 17,
        `Dealer hit on ${beforeLast.total}! Hand=${JSON.stringify(state.dealerHand)}`
      );
    }
  }

  // Verify declared result matches actual cards on the table
  if (pEval.isBust) {
    assert.equal(state.result, 'dealer_win');
  } else if (pEval.isBlackjack && !dEval.isBlackjack) {
    assert.equal(state.result, 'player_blackjack');
  } else if (dEval.isBlackjack && !pEval.isBlackjack) {
    assert.equal(state.result, 'dealer_win');
  } else if (pEval.isBlackjack && dEval.isBlackjack) {
    assert.equal(state.result, 'push');
  } else if (dEval.isBust || pEval.total > dEval.total) {
    assert.equal(state.result, 'player_win');
  } else if (dEval.total > pEval.total) {
    assert.equal(state.result, 'dealer_win');
  } else {
    assert.equal(state.result, 'push');
  }
}

const TRIALS = 10000;

for (const [strategyName, playFn] of Object.entries(STRATEGIES)) {
  const stats = {
    1: { player: 0, dealer: 0, push: 0 },
    2: { player: 0, dealer: 0, push: 0 },
    3: { player: 0, dealer: 0, push: 0 },
    4: { player: 0, dealer: 0, push: 0 },
  };

  for (let i = 0; i < TRIALS; i++) {
    const session = Engine.createSession('Spelare' + i, 100000);
    for (let round = 1; round <= 4; round++) {
      Engine.startRound(session, 100);
      if (session.phase === 'player_turn') {
        playFn(session);
      }
      assert.equal(session.phase, 'resolved');
      verifyHandIntegrity(session);

      if (session.result === 'player_win' || session.result === 'player_blackjack') {
        stats[round].player++;
      } else if (session.result === 'dealer_win') {
        stats[round].dealer++;
      } else {
        stats[round].push++;
      }
      Engine.resetForNextBet(session);
    }
  }

  const pct = (n) => ((n / TRIALS) * 100).toFixed(2) + '%';
  console.log(`\nStrategy: ${strategyName} (${TRIALS} trials per round)`);
  console.log(`  Round 1 -> Player: ${pct(stats[1].player)} | Dealer: ${pct(stats[1].dealer)} | Push: ${pct(stats[1].push)}`);
  console.log(`  Round 2 -> Player: ${pct(stats[2].player)} | Dealer: ${pct(stats[2].dealer)} | Push: ${pct(stats[2].push)}`);
  console.log(`  Round 3 -> Player: ${pct(stats[3].player)} | Dealer: ${pct(stats[3].dealer)} | Push: ${pct(stats[3].push)}`);
  console.log(`  Round 4 -> Player: ${pct(stats[4].player)} | Dealer: ${pct(stats[4].dealer)} | Push: ${pct(stats[4].push)}`);

  // Statistical assertions (at N=10000, 99% has std dev = 0.0995%, so [98.4%, 99.6%] is ±6 sigma)
  const r1PlayerRate = stats[1].player / TRIALS;
  const r2PlayerRate = stats[2].player / TRIALS;
  const r3DealerRate = stats[3].dealer / TRIALS;
  const r4PlayerRate = stats[4].player / TRIALS;

  assert.ok(r1PlayerRate >= 0.984 && r1PlayerRate <= 0.996, `Round 1 player win rate out of bounds: ${r1PlayerRate}`);
  assert.ok(r2PlayerRate >= 0.984 && r2PlayerRate <= 0.996, `Round 2 player win rate out of bounds: ${r2PlayerRate}`);
  assert.ok(r3DealerRate >= 0.984 && r3DealerRate <= 0.996, `Round 3 dealer win rate out of bounds: ${r3DealerRate}`);
  assert.ok(r4PlayerRate >= 0.25 && r4PlayerRate <= 0.50, `Round 4 fair player win rate unexpected: ${r4PlayerRate}`);
}

console.log('\nALL PROBABILITY & BLACKJACK RULE INTEGRITY ASSERTIONS PASSED!');
