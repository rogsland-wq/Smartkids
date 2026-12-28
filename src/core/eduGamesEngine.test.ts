import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEduGameRewards,
  EDU_GAME_CATALOG,
  generateMathGameRounds,
  generateMemoryGameDeck,
  generateQuickFactRounds,
} from './eduGamesEngine';

test('EDU_GAME_CATALOG provides 3 distinct educational games', () => {
  assert.equal(EDU_GAME_CATALOG.length, 3);
  const ids = new Set(EDU_GAME_CATALOG.map((g) => g.id));
  assert.equal(ids.size, 3);
});

test('generateMathGameRounds generates valid grade-calibrated rounds for all grades 1-6', () => {
  for (let grade = 1; grade <= 6; grade += 1) {
    const rounds = generateMathGameRounds(grade, 8, 100 + grade);
    assert.equal(rounds.length, 8);
    for (const r of rounds) {
      assert.equal(r.options.length, 4);
      assert.equal(new Set(r.options).size, 4, 'All 4 options must be unique');
      assert.ok(
        r.options.includes(r.correctAnswer),
        `Correct answer ${r.correctAnswer} must be in options for grade ${grade}`
      );
      assert.ok(r.prompt.length >= 5);
      assert.ok(r.hint.length >= 5);
    }
  }
});

test('generateMemoryGameDeck creates 12 cards forming 6 matched pairs per grade tier', () => {
  for (const grade of [1, 4, 6]) {
    const deck = generateMemoryGameDeck(grade, 777);
    assert.equal(deck.length, 12);
    const pairCounts = new Map<string, number>();
    for (const tile of deck) {
      pairCounts.set(tile.pairId, (pairCounts.get(tile.pairId) ?? 0) + 1);
    }
    assert.equal(pairCounts.size, 6);
    for (const count of pairCounts.values()) {
      assert.equal(count, 2);
    }
  }
});

test('generateQuickFactRounds returns clean true/false rounds with explanations', () => {
  for (const grade of [2, 3, 5]) {
    const rounds = generateQuickFactRounds(grade, 8, 999);
    assert.equal(rounds.length, 8);
    for (const r of rounds) {
      assert.equal(typeof r.isTrue, 'boolean');
      assert.ok(r.statement.length > 10);
      assert.ok(r.explanation.length > 10);
    }
  }
});

test('calculateEduGameRewards computes stars, accuracy, and XP accurately', () => {
  const perfect = calculateEduGameRewards({
    correctCount: 8,
    totalRounds: 8,
    bestCombo: 8,
  });
  assert.equal(perfect.score, 100);
  assert.equal(perfect.starsEarned, 3);
  assert.equal(perfect.predicate, 'Luar Biasa!');
  assert.ok(perfect.xpEarned >= 100);

  const mid = calculateEduGameRewards({
    correctCount: 6,
    totalRounds: 8,
    bestCombo: 3,
  });
  assert.equal(mid.score, 75);
  assert.equal(mid.starsEarned, 2);
  assert.equal(mid.predicate, 'Hebat!');

  const low = calculateEduGameRewards({
    correctCount: 2,
    totalRounds: 8,
  });
  assert.equal(low.starsEarned, 0);
  assert.equal(low.predicate, 'Terus Berlatih!');
});
