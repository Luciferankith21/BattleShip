/* Run with: node tests/test-game.js */
'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
global.window = global;
require(path.join(__dirname, '../js/ships.js'));
require(path.join(__dirname, '../js/board.js'));
require(path.join(__dirname, '../js/ai.js'));
require(path.join(__dirname, '../js/game.js'));

const { SHIPS, Board, AIPlayer, GameEngine } = global.Battleship;
let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

function makeKnowledge(defaultValue = 'miss') {
  return Array.from({ length: 10 }, () => Array(10).fill(defaultValue));
}

test('ship definitions contain the traditional five-vessel fleet', () => {
  assert.deepEqual(SHIPS.map((ship) => ship.length), [5, 4, 3, 3, 2]);
});

test('board rejects placements outside the grid and overlapping placements', () => {
  const board = new Board();
  assert.equal(board.placeShip(SHIPS[0], 8, 8, 'horizontal').ok, false);
  assert.equal(board.placeShip(SHIPS[4], 0, 0, 'horizontal').ok, true);
  assert.equal(board.placeShip(SHIPS[3], 0, 1, 'vertical').ok, false);
});

test('a ship can be repositioned without leaving its previous cells occupied', () => {
  const board = new Board();
  assert.equal(board.placeShip(SHIPS[4], 0, 0, 'horizontal').ok, true);
  assert.equal(board.placeShip(SHIPS[4], 4, 4, 'vertical').ok, true);
  assert.equal(board.cells[0][0].shipId, null);
  assert.equal(board.cells[4][4].shipId, 'destroyer');
  assert.equal(board.cells[5][4].shipId, 'destroyer');
});

test('shooting an empty cell records a miss and blocks duplicate shots', () => {
  const board = new Board();
  const miss = board.shoot(0, 0);
  assert.equal(miss.ok, true);
  assert.equal(miss.hit, false);
  assert.equal(board.shoot(0, 0).ok, false);
});

test('a ship sinks only after every occupied cell is hit', () => {
  const board = new Board();
  board.placeShip(SHIPS[4], 2, 2, 'horizontal');
  assert.equal(board.shoot(2, 2).sunk, false);
  const finalShot = board.shoot(2, 3);
  assert.equal(finalShot.hit, true);
  assert.equal(finalShot.sunk, true);
  assert.equal(finalShot.allSunk, true);
  assert.equal(board.shipsRemaining(), 0);
});

test('easy AI selects an untried coordinate', () => {
  const knowledge = makeKnowledge('miss');
  knowledge[6][7] = 'unknown';
  const choice = new AIPlayer('easy').chooseShot(knowledge, [5, 4, 3, 3, 2]);
  assert.deepEqual(choice, { row: 6, col: 7 });
});

test('medium AI targets an unknown orthogonal neighbor of a previous hit', () => {
  const knowledge = makeKnowledge('miss');
  knowledge[4][4] = 'hit';
  knowledge[4][5] = 'unknown';
  const choice = new AIPlayer('medium').chooseShot(knowledge, [5, 4, 3, 3, 2]);
  assert.deepEqual(choice, { row: 4, col: 5 });
});

test('hard AI never chooses a cell already marked as fired upon', () => {
  const knowledge = makeKnowledge('miss');
  knowledge[3][3] = 'unknown';
  knowledge[4][4] = 'sunk';
  const choice = new AIPlayer('hard').chooseShot(knowledge, [5, 4, 3, 2]);
  assert.deepEqual(choice, { row: 3, col: 3 });
});

test('hard AI gives priority to cells that can continue an unresolved hit', () => {
  const knowledge = makeKnowledge('unknown');
  knowledge[5][5] = 'hit';
  const choice = new AIPlayer('hard').chooseShot(knowledge, [4, 3, 3, 2]);
  const distance = Math.abs(choice.row - 5) + Math.abs(choice.col - 5);
  assert.equal(distance, 1);
});

test('game engine alternates turns and tracks player accuracy', () => {
  const game = new GameEngine({ difficulty: 'easy', playerName: 'Test' });
  game.randomPlacePlayerFleet();
  assert.equal(game.canStart(), true);
  assert.equal(game.start(), true);
  const initialEnemyShots = game.enemyBoard.shotsReceived();
  const first = game.playerFire(0, 0);
  assert.equal(first.ok, true);
  assert.equal(game.currentTurn, 'ai');
  assert.equal(game.playerFire(0, 1).ok, false);
  const aiResult = game.aiFire();
  assert.equal(aiResult.ok, true);
  assert.equal(game.currentTurn, 'player');
  assert.equal(game.enemyBoard.shotsReceived(), initialEnemyShots + 1);
  assert.equal(game.getPlayerAccuracy(), game.playerHits + game.playerMisses > 0
    ? Math.round(game.playerHits / (game.playerHits + game.playerMisses) * 100)
    : 0);
});

test('complete matches reach a valid winner on all three AI levels', () => {
  for (const difficulty of ['easy', 'medium', 'hard']) {
    const game = new GameEngine({ difficulty, playerName: 'Integration Test' });
    game.randomPlacePlayerFleet();
    assert.equal(game.start(), true);
    let safetyCounter = 0;
    while (!game.finished && safetyCounter < 100) {
      const available = [];
      for (let row = 0; row < 10; row += 1) {
        for (let col = 0; col < 10; col += 1) {
          if (!game.enemyBoard.cells[row][col].shot) available.push({ row, col });
        }
      }
      if (!available.length) break;
      const target = available[Math.floor(Math.random() * available.length)];
      const playerResult = game.playerFire(target.row, target.col);
      assert.equal(playerResult.ok, true);
      if (!game.finished) assert.equal(game.aiFire().ok, true);
      safetyCounter += 1;
    }
    assert.equal(game.finished, true, `${difficulty} match should finish`);
    assert.ok(['win', 'loss'].includes(game.outcome));
  }
});

console.log(`\n${passed} tests passed.`);
