/* Three-level opponent. Hard mode scores every legal ship placement. */
(function (global) {
  'use strict';

  const SIZE = global.Battleship.GRID_SIZE;
  const DIRECTIONS = [
    [-1, 0], [1, 0], [0, -1], [0, 1]
  ];

  class AIPlayer {
    constructor(difficulty = 'medium') {
      this.setDifficulty(difficulty);
    }

    setDifficulty(difficulty) {
      this.difficulty = ['easy', 'medium', 'hard'].includes(difficulty) ? difficulty : 'medium';
    }

    chooseShot(knowledge, remainingShipLengths = []) {
      const unknown = [];
      for (let row = 0; row < SIZE; row += 1) {
        for (let col = 0; col < SIZE; col += 1) {
          if (knowledge[row][col] === 'unknown') unknown.push({ row, col });
        }
      }
      if (!unknown.length) return null;

      if (this.difficulty === 'easy') return this.randomChoice(unknown);
      if (this.difficulty === 'medium') {
        const targets = this.getAdjacentTargets(knowledge);
        return this.randomChoice(targets.length ? targets : unknown);
      }
      return this.probabilityShot(knowledge, remainingShipLengths, unknown);
    }

    randomChoice(items) {
      return items[Math.floor(Math.random() * items.length)];
    }

    getAdjacentTargets(knowledge) {
      const targets = new Map();
      for (let row = 0; row < SIZE; row += 1) {
        for (let col = 0; col < SIZE; col += 1) {
          if (knowledge[row][col] !== 'hit') continue;
          for (const [dr, dc] of DIRECTIONS) {
            const nextRow = row + dr;
            const nextCol = col + dc;
            if (nextRow >= 0 && nextRow < SIZE && nextCol >= 0 && nextCol < SIZE &&
                knowledge[nextRow][nextCol] === 'unknown') {
              targets.set(`${nextRow},${nextCol}`, { row: nextRow, col: nextCol });
            }
          }
        }
      }
      return [...targets.values()];
    }

    probabilityShot(knowledge, remainingShipLengths, unknown) {
      const scores = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
      const hasUnresolvedHits = knowledge.some((row) => row.includes('hit'));
      const lengths = remainingShipLengths.filter((length) => length > 0);

      for (const length of lengths) {
        for (const orientation of ['horizontal', 'vertical']) {
          const rowLimit = orientation === 'vertical' ? SIZE - length + 1 : SIZE;
          const colLimit = orientation === 'horizontal' ? SIZE - length + 1 : SIZE;
          for (let row = 0; row < rowLimit; row += 1) {
            for (let col = 0; col < colLimit; col += 1) {
              const cells = [];
              let blocked = false;
              let hitCount = 0;
              for (let offset = 0; offset < length; offset += 1) {
                const targetRow = row + (orientation === 'vertical' ? offset : 0);
                const targetCol = col + (orientation === 'horizontal' ? offset : 0);
                const state = knowledge[targetRow][targetCol];
                if (state === 'miss' || state === 'sunk') {
                  blocked = true;
                  break;
                }
                if (state === 'hit') hitCount += 1;
                cells.push({ row: targetRow, col: targetCol, state });
              }
              if (blocked) continue;

              // When a ship is already damaged, placements covering hits receive more weight.
              const weight = hasUnresolvedHits
                ? (hitCount > 0 ? 3 + hitCount * 6 : 0.22)
                : 1;
              for (const cell of cells) {
                if (cell.state === 'unknown') scores[cell.row][cell.col] += weight;
              }
            }
          }
        }
      }

      // Prefer checkerboard cells while hunting; every straight ship of length >= 2
      // must cross at least one parity class, so this reduces the search area.
      if (!hasUnresolvedHits) {
        for (const cell of unknown) {
          if ((cell.row + cell.col) % 2 === 0) scores[cell.row][cell.col] *= 1.16;
        }
      }

      let bestScore = -1;
      let bestCells = [];
      for (const cell of unknown) {
        const score = scores[cell.row][cell.col];
        if (score > bestScore) {
          bestScore = score;
          bestCells = [cell];
        } else if (score === bestScore) {
          bestCells.push(cell);
        }
      }
      return this.randomChoice(bestCells.length ? bestCells : unknown);
    }
  }

  global.Battleship.AIPlayer = AIPlayer;
})(window);
