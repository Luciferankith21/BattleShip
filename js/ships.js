/* Ship definitions shared by setup, board logic, and the AI. */
(function (global) {
  'use strict';

  const SHIPS = Object.freeze([
    Object.freeze({ id: 'carrier', name: 'Carrier', length: 5, short: 'CAR' }),
    Object.freeze({ id: 'battleship', name: 'Battleship', length: 4, short: 'BAT' }),
    Object.freeze({ id: 'cruiser', name: 'Cruiser', length: 3, short: 'CRU' }),
    Object.freeze({ id: 'submarine', name: 'Submarine', length: 3, short: 'SUB' }),
    Object.freeze({ id: 'destroyer', name: 'Destroyer', length: 2, short: 'DES' })
  ]);

  global.Battleship = global.Battleship || {};
  global.Battleship.SHIPS = SHIPS;
  global.Battleship.GRID_SIZE = 10;
})(window);
