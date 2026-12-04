/* Defensive localStorage wrapper for settings, aggregate statistics, and history. */
(function (global) {
  'use strict';

  const KEY = 'battleship-naval-command-v1';
  const DEFAULTS = {
    settings: { playerName: 'Commander', difficulty: 'medium', sound: true },
    stats: { gamesPlayed: 0, wins: 0, losses: 0, totalHits: 0, totalMisses: 0 },
    history: []
  };

  function cloneDefaults() {
    return JSON.parse(JSON.stringify(DEFAULTS));
  }

  function read() {
    try {
      const raw = global.localStorage.getItem(KEY);
      if (!raw) return cloneDefaults();
      const parsed = JSON.parse(raw);
      return {
        settings: { ...DEFAULTS.settings, ...(parsed.settings || {}) },
        stats: { ...DEFAULTS.stats, ...(parsed.stats || {}) },
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, 30) : []
      };
    } catch (error) {
      console.warn('Battleship could not read saved data. Defaults will be used.', error);
      return cloneDefaults();
    }
  }

  function write(data) {
    try {
      global.localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch (error) {
      console.warn('Battleship could not save data. Storage may be disabled or full.', error);
      return false;
    }
  }

  function saveSettings(settings) {
    const data = read();
    data.settings = { ...data.settings, ...settings };
    return write(data);
  }

  function recordGame(result) {
    const data = read();
    data.stats.gamesPlayed += 1;
    if (result.outcome === 'win') data.stats.wins += 1;
    else data.stats.losses += 1;
    data.stats.totalHits += Number(result.hits) || 0;
    data.stats.totalMisses += Number(result.misses) || 0;
    data.history.unshift({
      id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
      outcome: result.outcome,
      difficulty: result.difficulty,
      duration: Number(result.duration) || 0,
      hits: Number(result.hits) || 0,
      misses: Number(result.misses) || 0,
      date: new Date().toISOString()
    });
    data.history = data.history.slice(0, 30);
    return write(data);
  }

  function resetStats() {
    const data = read();
    data.stats = { ...DEFAULTS.stats };
    data.history = [];
    return write(data);
  }

  global.Battleship = global.Battleship || {};
  global.Battleship.Storage = { read, saveSettings, recordGame, resetStats };
})(window);
