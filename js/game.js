/* Match controller: enforces turns, scoring, fleet placement, and win conditions. */
(function (global) {
  'use strict';

  const { SHIPS, GRID_SIZE, Board, AIPlayer } = global.Battleship;

  class GameEngine {
    constructor({ difficulty = 'medium', playerName = 'Commander' } = {}) {
      this.difficulty = difficulty;
      this.playerName = playerName;
      this.playerBoard = new Board();
      this.enemyBoard = new Board();
      this.ai = new AIPlayer(difficulty);
      this.aiKnowledge = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill('unknown'));
      this.playerHits = 0;
      this.playerMisses = 0;
      this.aiHits = 0;
      this.aiMisses = 0;
      this.currentTurn = 'player';
      this.started = false;
      this.finished = false;
      this.outcome = null;
    }

    placePlayerShip(shipId, row, col, orientation) {
      if (this.started) return { ok: false, reason: 'Ship placement is closed.' };
      const shipDef = SHIPS.find((ship) => ship.id === shipId);
      if (!shipDef) return { ok: false, reason: 'Unknown ship.' };
      return this.playerBoard.placeShip(shipDef, row, col, orientation);
    }

    randomPlacePlayerFleet() {
      if (this.started) return false;
      this.playerBoard.randomPlaceFleet(SHIPS);
      return true;
    }

    clearPlayerFleet() {
      if (this.started) return false;
      this.playerBoard.reset();
      return true;
    }

    canStart() {
      return this.playerBoard.allShipsPlaced(SHIPS);
    }

    start() {
      if (this.started || !this.canStart()) return false;
      this.enemyBoard.randomPlaceFleet(SHIPS);
      this.started = true;
      this.currentTurn = 'player';
      return true;
    }

    playerFire(row, col) {
      if (!this.started || this.finished || this.currentTurn !== 'player') {
        return { ok: false, reason: 'It is not your turn.' };
      }
      const result = this.enemyBoard.shoot(row, col);
      if (!result.ok) return result;
      if (result.hit) this.playerHits += 1;
      else this.playerMisses += 1;
      if (result.allSunk) {
        this.finished = true;
        this.outcome = 'win';
      } else {
        this.currentTurn = 'ai';
      }
      return result;
    }

    aiFire() {
      if (!this.started || this.finished || this.currentTurn !== 'ai') {
        return { ok: false, reason: 'It is not the AI turn.' };
      }
      const coordinate = this.ai.chooseShot(this.aiKnowledge, this.playerBoard.remainingShipLengths());
      if (!coordinate) return { ok: false, reason: 'No untargeted cells remain.' };

      const result = this.playerBoard.shoot(coordinate.row, coordinate.col);
      if (!result.ok) return result;
      this.aiKnowledge[coordinate.row][coordinate.col] = result.hit ? 'hit' : 'miss';
      if (result.hit) this.aiHits += 1;
      else this.aiMisses += 1;
      if (result.sunk) {
        result.sunkCells.forEach(({ row, col }) => {
          this.aiKnowledge[row][col] = 'sunk';
        });
      }
      if (result.allSunk) {
        this.finished = true;
        this.outcome = 'loss';
      } else {
        this.currentTurn = 'player';
      }
      return result;
    }

    getPlayerAccuracy() {
      const attempts = this.playerHits + this.playerMisses;
      return attempts ? Math.round((this.playerHits / attempts) * 100) : 0;
    }
  }

  global.Battleship = global.Battleship || {};
  global.Battleship.GameEngine = GameEngine;
})(window);
