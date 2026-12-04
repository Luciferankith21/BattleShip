/* Board model. Coordinates are zero-based: row 0..9, column 0..9. */
(function (global) {
  'use strict';

  const { SHIPS, GRID_SIZE } = global.Battleship;

  class Board {
    constructor() {
      this.reset();
    }

    reset() {
      this.cells = Array.from({ length: GRID_SIZE }, () =>
        Array.from({ length: GRID_SIZE }, () => ({ shipId: null, shot: false }))
      );
      this.ships = new Map();
    }

    inBounds(row, col) {
      return Number.isInteger(row) && Number.isInteger(col) &&
        row >= 0 && row < GRID_SIZE && col >= 0 && col < GRID_SIZE;
    }

    getCell(row, col) {
      if (!this.inBounds(row, col)) return null;
      return this.cells[row][col];
    }

    getShip(shipId) {
      return this.ships.get(shipId) || null;
    }

    getShipCells(shipId) {
      const ship = this.ships.get(shipId);
      return ship ? ship.cells.map(({ row, col }) => ({ row, col })) : [];
    }

    canPlace(shipDef, row, col, orientation, ignoreShipId = null) {
      if (!shipDef || !['horizontal', 'vertical'].includes(orientation)) return false;
      if (!this.inBounds(row, col)) return false;

      for (let offset = 0; offset < shipDef.length; offset += 1) {
        const targetRow = row + (orientation === 'vertical' ? offset : 0);
        const targetCol = col + (orientation === 'horizontal' ? offset : 0);
        if (!this.inBounds(targetRow, targetCol)) return false;
        const existingShipId = this.cells[targetRow][targetCol].shipId;
        if (existingShipId && existingShipId !== ignoreShipId) return false;
      }
      return true;
    }

    placeShip(shipDef, row, col, orientation) {
      if (!shipDef || !this.canPlace(shipDef, row, col, orientation, shipDef.id)) {
        return { ok: false, reason: 'That ship does not fit there.' };
      }

      // A ship can be repositioned during setup without leaving its old cells behind.
      const previous = this.ships.get(shipDef.id);
      if (previous) {
        previous.cells.forEach(({ row: oldRow, col: oldCol }) => {
          this.cells[oldRow][oldCol].shipId = null;
        });
      }

      const shipCells = [];
      for (let offset = 0; offset < shipDef.length; offset += 1) {
        const targetRow = row + (orientation === 'vertical' ? offset : 0);
        const targetCol = col + (orientation === 'horizontal' ? offset : 0);
        this.cells[targetRow][targetCol].shipId = shipDef.id;
        shipCells.push({ row: targetRow, col: targetCol });
      }

      this.ships.set(shipDef.id, {
        id: shipDef.id,
        name: shipDef.name,
        length: shipDef.length,
        cells: shipCells,
        hits: 0,
        sunk: false
      });
      return { ok: true, ship: this.ships.get(shipDef.id) };
    }

    removeShip(shipId) {
      const ship = this.ships.get(shipId);
      if (!ship) return false;
      ship.cells.forEach(({ row, col }) => {
        this.cells[row][col].shipId = null;
      });
      this.ships.delete(shipId);
      return true;
    }

    randomPlaceFleet(shipDefinitions = SHIPS) {
      this.reset();
      for (const shipDef of shipDefinitions) {
        let placed = false;
        let attempts = 0;
        while (!placed && attempts < 2000) {
          attempts += 1;
          const orientation = Math.random() < 0.5 ? 'horizontal' : 'vertical';
          const row = Math.floor(Math.random() * GRID_SIZE);
          const col = Math.floor(Math.random() * GRID_SIZE);
          if (this.canPlace(shipDef, row, col, orientation)) {
            placed = this.placeShip(shipDef, row, col, orientation).ok;
          }
        }
        if (!placed) throw new Error(`Could not place ${shipDef.name}; please try again.`);
      }
      return true;
    }

    shoot(row, col) {
      if (!this.inBounds(row, col)) {
        return { ok: false, reason: 'Shot is outside the board.' };
      }
      const cell = this.cells[row][col];
      if (cell.shot) return { ok: false, reason: 'That coordinate has already been targeted.' };

      cell.shot = true;
      if (!cell.shipId) {
        return { ok: true, hit: false, sunk: false, allSunk: false, row, col };
      }

      const ship = this.ships.get(cell.shipId);
      ship.hits += 1;
      if (ship.hits >= ship.length) ship.sunk = true;
      const allSunk = this.ships.size > 0 && [...this.ships.values()].every((item) => item.sunk);

      return {
        ok: true,
        hit: true,
        sunk: ship.sunk,
        shipName: ship.name,
        shipId: ship.id,
        sunkCells: ship.sunk ? this.getShipCells(ship.id) : [],
        allSunk,
        row,
        col
      };
    }

    allShipsPlaced(shipDefinitions = SHIPS) {
      return shipDefinitions.every((shipDef) => this.ships.has(shipDef.id));
    }

    shipsRemaining() {
      return [...this.ships.values()].filter((ship) => !ship.sunk).length;
    }

    remainingShipLengths() {
      return [...this.ships.values()].filter((ship) => !ship.sunk).map((ship) => ship.length);
    }

    shotsReceived() {
      return this.cells.reduce((total, row) => total + row.filter((cell) => cell.shot).length, 0);
    }
  }

  global.Battleship.Board = Board;
})(window);
