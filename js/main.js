/* UI controller: screens, input, feedback, local settings, and match lifecycle. */
(function (global) {
  'use strict';

  const B = global.Battleship;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const letters = 'ABCDEFGHIJ';

  let saved = B.Storage.read();
  let settings = { ...saved.settings };
  let match = null;
  let selectedShipId = B.SHIPS[0].id;
  let orientation = 'horizontal';
  let elapsedSeconds = 0;
  let clockInterval = null;
  let aiTimeout = null;
  let aiPending = false;
  let paused = false;
  let gameRecorded = false;
  let toastTimeout = null;
  let audioContext = null;

  const screens = {
    menu: $('#menu-screen'),
    setup: $('#setup-screen'),
    battle: $('#battle-screen')
  };

  function switchScreen(name) {
    Object.entries(screens).forEach(([key, element]) => {
      element.classList.toggle('active', key === name);
      element.setAttribute('aria-hidden', key === name ? 'false' : 'true');
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function showToast(message, type = 'info') {
    const toast = $('#toast');
    toast.textContent = message;
    toast.className = `toast show${type === 'error' ? ' error' : ''}`;
    window.clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(() => toast.classList.remove('show'), 2300);
  }

  function playSound(kind) {
    if (!settings.sound) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioContext) audioContext = new AudioCtx();
      if (audioContext.state === 'suspended') audioContext.resume();
      const now = audioContext.currentTime;
      const patterns = {
        hit: [{ f: 260, t: 0, d: .09, wave: 'triangle' }, { f: 170, t: .08, d: .15, wave: 'sawtooth' }],
        miss: [{ f: 520, t: 0, d: .1, wave: 'sine' }],
        sunk: [{ f: 330, t: 0, d: .11, wave: 'triangle' }, { f: 245, t: .12, d: .12, wave: 'triangle' }, { f: 150, t: .25, d: .2, wave: 'sawtooth' }],
        win: [{ f: 440, t: 0, d: .14, wave: 'triangle' }, { f: 554, t: .14, d: .14, wave: 'triangle' }, { f: 660, t: .28, d: .27, wave: 'triangle' }],
        loss: [{ f: 240, t: 0, d: .2, wave: 'sine' }, { f: 180, t: .2, d: .26, wave: 'sine' }]
      };
      (patterns[kind] || patterns.miss).forEach((tone) => {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.type = tone.wave;
        oscillator.frequency.setValueAtTime(tone.f, now + tone.t);
        gain.gain.setValueAtTime(.0001, now + tone.t);
        gain.gain.exponentialRampToValueAtTime(.08, now + tone.t + .015);
        gain.gain.exponentialRampToValueAtTime(.0001, now + tone.t + tone.d);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start(now + tone.t);
        oscillator.stop(now + tone.t + tone.d + .02);
      });
    } catch (error) {
      // Audio is an enhancement. A browser that blocks it must not interrupt a match.
      console.warn('Sound playback is unavailable in this browser.', error);
    }
  }

  function updateSoundButton() {
    $('#sound-icon').textContent = settings.sound ? '♫' : '♪̸';
    $('#sound-toggle').setAttribute('aria-label', settings.sound ? 'Turn sound off' : 'Turn sound on');
    $('#sound-toggle').title = settings.sound ? 'Sound on' : 'Sound off';
  }

  function openModal(content, { closeable = true, width = null } = {}) {
    const backdrop = $('#modal-backdrop');
    const card = $('#modal-card');
    $('#modal-content').innerHTML = content;
    $('#modal-close').hidden = !closeable;
    card.style.maxWidth = width || '';
    backdrop.hidden = false;
    document.body.style.overflow = 'hidden';
    const firstInput = $('#modal-content input, #modal-content select, #modal-content button');
    if (firstInput) window.setTimeout(() => firstInput.focus(), 40);
  }

  function closeModal() {
    $('#modal-backdrop').hidden = true;
    document.body.style.overflow = '';
  }

  function openHowTo() {
    openModal(`
      <div class="modal-eyebrow">FIELD MANUAL / QUICK BRIEFING</div>
      <h2 class="modal-title">How to play</h2>
      <p class="modal-copy">Command a five-ship fleet and locate every enemy vessel before the AI finds yours.</p>
      <div class="rule-list">
        <div class="rule-item"><span class="rule-number">01</span><div><strong>Deploy your fleet</strong><small>Place the Carrier (5), Battleship (4), Cruiser (3), Submarine (3), and Destroyer (2) on your 10×10 ocean. Ships may not overlap or extend beyond the grid.</small></div></div>
        <div class="rule-item"><span class="rule-number">02</span><div><strong>Take your shot</strong><small>Select any untargeted enemy coordinate. A red marker means a hit; a blue marker means a miss. Each commander fires one shot per turn.</small></div></div>
        <div class="rule-item"><span class="rule-number">03</span><div><strong>Sink the fleet</strong><small>Hit every cell occupied by a ship to sink it. The first side to sink all five enemy vessels wins.</small></div></div>
        <div class="rule-item"><span class="rule-number">04</span><div><strong>Choose your challenge</strong><small>Easy fires randomly. Medium follows up around hits. Hard evaluates legal ship placements to estimate the most likely target cells.</small></div></div>
      </div>
      <div class="modal-actions"><button class="btn btn-primary" id="howto-got-it" type="button">UNDERSTOOD</button></div>
    `);
    $('#howto-got-it').addEventListener('click', closeModal);
  }

  function openSettings() {
    openModal(`
      <div class="modal-eyebrow">SYSTEM CONFIGURATION</div>
      <h2 class="modal-title">Game settings</h2>
      <p class="modal-copy">Configure your command profile and opponent before the next deployment.</p>
      <div class="form-field"><label for="setting-player-name">COMMANDER NAME</label><input id="setting-player-name" maxlength="18" autocomplete="nickname" placeholder="Commander"></div>
      <div class="form-field"><label for="setting-difficulty">AI DIFFICULTY</label><select id="setting-difficulty"><option value="easy">Easy — random targeting</option><option value="medium">Medium — target follow-up</option><option value="hard">Hard — probability hunt</option></select></div>
      <div class="toggle-row"><div><strong>Sound effects</strong><small>Short synthesized hit, miss, and result cues</small></div><input class="switch" id="setting-sound" type="checkbox" aria-label="Sound effects"></div>
      <div class="modal-actions"><button class="btn btn-secondary" id="settings-cancel" type="button">CANCEL</button><button class="btn btn-primary" id="settings-save" type="button">SAVE SETTINGS</button></div>
    `);
    $('#setting-player-name').value = settings.playerName || 'Commander';
    $('#setting-difficulty').value = settings.difficulty || 'medium';
    $('#setting-sound').checked = Boolean(settings.sound);
    $('#settings-cancel').addEventListener('click', closeModal);
    $('#settings-save').addEventListener('click', () => {
      const inputName = $('#setting-player-name').value.trim().replace(/[<>]/g, '').slice(0, 18);
      settings = {
        playerName: inputName || 'Commander',
        difficulty: $('#setting-difficulty').value,
        sound: $('#setting-sound').checked
      };
      B.Storage.saveSettings(settings);
      updateSoundButton();
      updateMenuStats();
      closeModal();
      showToast('Command settings saved.');
    });
  }

  function formatDuration(seconds) {
    const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
    const secs = (seconds % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  }

  function openStatistics() {
    const data = B.Storage.read();
    const stats = data.stats;
    const winRate = stats.gamesPlayed ? Math.round((stats.wins / stats.gamesPlayed) * 100) : 0;
    const historyMarkup = data.history.length
      ? data.history.slice(0, 10).map((game) => {
        const date = new Date(game.date);
        const dateText = Number.isNaN(date.getTime()) ? 'Previous match' : date.toLocaleDateString(undefined, { day: '2-digit', month: 'short' });
        const outcome = game.outcome === 'win' ? 'VICTORY' : 'DEFEAT';
        return `<div class="history-row"><strong class="${game.outcome === 'win' ? '' : 'loss'}">${outcome}</strong><span>${String(game.difficulty).toUpperCase()} · ${game.hits} hits</span><span>${formatDuration(game.duration)}</span><span>${dateText}</span></div>`;
      }).join('')
      : '<div class="empty-history">No completed operations yet. Your first battle will appear here.</div>';
    openModal(`
      <div class="modal-eyebrow">COMMAND RECORD / LOCAL ARCHIVE</div>
      <h2 class="modal-title">Statistics</h2>
      <div class="stats-grid">
        <div class="stat-tile"><strong>${stats.gamesPlayed}</strong><span>GAMES PLAYED</span></div>
        <div class="stat-tile"><strong>${winRate}%</strong><span>WIN RATE</span></div>
        <div class="stat-tile"><strong>${stats.wins}</strong><span>VICTORIES</span></div>
        <div class="stat-tile"><strong>${stats.totalHits}</strong><span>TOTAL HITS</span></div>
      </div>
      <div class="modal-eyebrow">RECENT OPERATIONS</div>
      <div class="history-list">${historyMarkup}</div>
      <div class="modal-actions"><button class="btn btn-quiet" id="reset-statistics" type="button">RESET RECORD</button><button class="btn btn-primary" id="stats-close" type="button">CLOSE</button></div>
    `);
    $('#stats-close').addEventListener('click', closeModal);
    $('#reset-statistics').addEventListener('click', () => {
      B.Storage.resetStats();
      closeModal();
      updateMenuStats();
      showToast('Local operation record cleared.');
    });
  }

  function updateMenuStats() {
    const stats = B.Storage.read().stats;
    $('#menu-record').textContent = `${stats.gamesPlayed} game${stats.gamesPlayed === 1 ? '' : 's'} played`;
  }

  function beginSetup() {
    stopClock();
    clearAiTimeout();
    paused = false;
    aiPending = false;
    gameRecorded = false;
    elapsedSeconds = 0;
    match = new B.GameEngine({ difficulty: settings.difficulty, playerName: settings.playerName });
    selectedShipId = B.SHIPS[0].id;
    orientation = 'horizontal';
    updateOrientationUI();
    renderSetup();
    switchScreen('setup');
  }

  function updateOrientationUI() {
    $('#horizontal-btn').classList.toggle('active', orientation === 'horizontal');
    $('#vertical-btn').classList.toggle('active', orientation === 'vertical');
  }

  function selectedShipDefinition() {
    return B.SHIPS.find((ship) => ship.id === selectedShipId) || null;
  }

  function renderShipList() {
    const holder = $('#ship-list');
    holder.innerHTML = B.SHIPS.map((ship) => {
      const placed = match.playerBoard.ships.has(ship.id);
      const selected = selectedShipId === ship.id;
      const blocks = Array.from({ length: ship.length }, () => '<i></i>').join('');
      return `<button class="ship-entry${selected ? ' selected' : ''}${placed ? ' placed' : ''}" data-ship-id="${ship.id}" type="button" aria-pressed="${selected}">
        <span class="ship-icon" aria-hidden="true">${blocks}</span>
        <span class="ship-entry-copy"><strong>${ship.name}</strong><small>${ship.length} CELLS</small></span>
        <span class="ship-status">${placed ? '✓ READY' : 'WAITING'}</span>
      </button>`;
    }).join('');
    $('#fleet-count').textContent = `${match.playerBoard.ships.size} / 5`;
  }

  function buildGridMarkup(board, { revealShips = false, targets = false } = {}) {
    let html = '<div class="axis-label" aria-hidden="true"></div>';
    for (let col = 0; col < B.GRID_SIZE; col += 1) html += `<div class="axis-label" aria-hidden="true">${letters[col]}</div>`;
    for (let row = 0; row < B.GRID_SIZE; row += 1) {
      html += `<div class="axis-label" aria-hidden="true">${row + 1}</div>`;
      for (let col = 0; col < B.GRID_SIZE; col += 1) {
        const cell = board.cells[row][col];
        const classes = ['board-cell'];
        if (revealShips && cell.shipId) classes.push('own-ship');
        if (cell.shot) {
          classes.push(cell.shipId ? 'hit' : 'miss');
          const ship = cell.shipId ? board.ships.get(cell.shipId) : null;
          if (ship && ship.sunk) classes.push('sunk');
        } else if (targets) {
          classes.push('targetable');
        }
        const disabled = targets && (cell.shot || match.currentTurn !== 'player' || paused || match.finished);
        const label = `${letters[col]}${row + 1}${cell.shot ? (cell.shipId ? ', hit' : ', miss') : ''}`;
        html += `<button type="button" class="${classes.join(' ')}" data-row="${row}" data-col="${col}" aria-label="${label}" ${disabled ? 'disabled' : ''}></button>`;
      }
    }
    return html;
  }

  function renderSetup() {
    $('#setup-board').innerHTML = buildGridMarkup(match.playerBoard, { revealShips: true });
    renderShipList();
    const selected = selectedShipDefinition();
    $('#placement-hint').textContent = selected
      ? `Placing ${selected.name} (${selected.length} cells). Choose its starting coordinate.`
      : 'All five ships are positioned. Confirm when ready.';
    $('#begin-battle').disabled = !match.canStart();
  }

  function onSetupBoardClick(event) {
    const cell = event.target.closest('.board-cell');
    if (!cell || !selectedShipId) return;
    const row = Number(cell.dataset.row);
    const col = Number(cell.dataset.col);
    const result = match.placePlayerShip(selectedShipId, row, col, orientation);
    if (!result.ok) {
      playSound('miss');
      showToast(result.reason || 'Invalid ship placement.', 'error');
      return;
    }
    playSound('hit');
    const next = B.SHIPS.find((ship) => !match.playerBoard.ships.has(ship.id));
    selectedShipId = next ? next.id : null;
    renderSetup();
    if (!next) showToast('All vessels deployed. Confirm to begin the battle.');
  }

  function onSetupPreview(event) {
    const cell = event.target.closest('.board-cell');
    if (!cell) return;
    const ship = selectedShipDefinition();
    if (!ship) return;
    clearSetupPreview();
    const row = Number(cell.dataset.row);
    const col = Number(cell.dataset.col);
    const valid = match.playerBoard.canPlace(ship, row, col, orientation, ship.id);
    for (let offset = 0; offset < ship.length; offset += 1) {
      const targetRow = row + (orientation === 'vertical' ? offset : 0);
      const targetCol = col + (orientation === 'horizontal' ? offset : 0);
      const target = $(`#setup-board [data-row="${targetRow}"][data-col="${targetCol}"]`);
      if (target) target.classList.add(valid ? 'preview-valid' : 'preview-invalid');
    }
  }

  function clearSetupPreview() {
    $$('#setup-board .preview-valid, #setup-board .preview-invalid').forEach((cell) => {
      cell.classList.remove('preview-valid', 'preview-invalid');
    });
  }

  function confirmStart() {
    if (!match || !match.canStart()) {
      showToast('Place every vessel before beginning.', 'error');
      return;
    }
    openModal(`
      <div class="modal-eyebrow">DEPLOYMENT CONFIRMATION</div>
      <h2 class="modal-title">Fleet ready?</h2>
      <p class="modal-copy">All five vessels are positioned. Once the operation begins, your fleet deployment will be locked and the enemy fleet will be generated.</p>
      <div class="modal-actions"><button class="btn btn-secondary" id="deployment-back" type="button">REVIEW FLEET</button><button class="btn btn-primary" id="deployment-confirm" type="button">BEGIN BATTLE ↗</button></div>
    `);
    $('#deployment-back').addEventListener('click', closeModal);
    $('#deployment-confirm').addEventListener('click', () => {
      closeModal();
      startBattle();
    });
  }

  function startBattle() {
    if (!match || !match.start()) {
      showToast('The fleet could not be launched. Check your deployment.', 'error');
      return;
    }
    paused = false;
    aiPending = false;
    gameRecorded = false;
    elapsedSeconds = 0;
    $('#commander-name').textContent = settings.playerName.toUpperCase();
    $('#difficulty-label').textContent = `OPPONENT: NAVAL AI / ${settings.difficulty.toUpperCase()}`;
    $('#battle-message').textContent = 'Fleet deployed. Awaiting your command.';
    switchScreen('battle');
    renderBattle();
    startClock();
    playSound('win');
  }

  function renderBattle() {
    if (!match) return;
    $('#enemy-board').innerHTML = buildGridMarkup(match.enemyBoard, { targets: true });
    $('#player-board').innerHTML = buildGridMarkup(match.playerBoard, { revealShips: true });
    $('#enemy-fleet-count').textContent = `${match.enemyBoard.shipsRemaining()} VESSELS`;
    $('#player-fleet-count').textContent = `${match.playerBoard.shipsRemaining()} VESSELS`;
    $('#player-hits').textContent = match.playerHits;
    $('#player-misses').textContent = match.playerMisses;
    $('#accuracy-value').textContent = `${match.getPlayerAccuracy()}%`;
    $('#enemy-remaining').textContent = `${match.enemyBoard.shipsRemaining()} / 5`;
    const isAiTurn = match.currentTurn === 'ai';
    $('#turn-banner').classList.toggle('ai-turn', isAiTurn);
    $('#turn-label').textContent = isAiTurn ? 'AI TURN' : 'YOUR TURN';
    $('#turn-detail').textContent = isAiTurn ? 'Enemy targeting your waters…' : 'Choose a target in enemy waters.';
    $('#battle-subtitle').textContent = isAiTurn ? 'The opponent is calculating its next shot.' : 'Select an untargeted coordinate in enemy waters to fire.';
    $('#pause-game').disabled = match.finished;
  }

  function onEnemyBoardClick(event) {
    if (!match || paused || match.finished || match.currentTurn !== 'player') return;
    const cell = event.target.closest('.board-cell');
    if (!cell || cell.disabled) return;
    const row = Number(cell.dataset.row);
    const col = Number(cell.dataset.col);
    const result = match.playerFire(row, col);
    if (!result.ok) {
      showToast(result.reason || 'That coordinate is not available.', 'error');
      return;
    }
    playSound(result.sunk ? 'sunk' : (result.hit ? 'hit' : 'miss'));
    let message;
    if (result.sunk) message = `DIRECT HIT — enemy ${result.shipName} destroyed.`;
    else message = result.hit ? `HIT confirmed at ${letters[col]}${row + 1}.` : `MISS — ${letters[col]}${row + 1} is open water.`;
    $('#battle-message').textContent = message;
    renderBattle();
    if (result.allSunk) {
      finishGame('win');
      return;
    }
    aiPending = true;
    renderBattle();
    scheduleAiShot();
  }

  function scheduleAiShot() {
    clearAiTimeout();
    if (!aiPending || paused || !match || match.finished) return;
    aiTimeout = window.setTimeout(runAiShot, 820);
  }

  function clearAiTimeout() {
    if (aiTimeout !== null) window.clearTimeout(aiTimeout);
    aiTimeout = null;
  }

  function runAiShot() {
    aiTimeout = null;
    if (!match || paused || match.finished || match.currentTurn !== 'ai') return;
    aiPending = false;
    const result = match.aiFire();
    if (!result.ok) {
      showToast(result.reason || 'Opponent could not complete its turn.', 'error');
      return;
    }
    playSound(result.sunk ? 'sunk' : (result.hit ? 'hit' : 'miss'));
    const coordinate = `${letters[result.col]}${result.row + 1}`;
    let message;
    if (result.sunk) message = `ENEMY HIT — your ${result.shipName} has been destroyed at ${coordinate}.`;
    else message = result.hit ? `ENEMY HIT at ${coordinate}.` : `Enemy missed at ${coordinate}.`;
    $('#battle-message').textContent = message;
    renderBattle();
    if (result.allSunk) {
      finishGame('loss');
      return;
    }
    $('#battle-message').textContent += ' Your turn.';
    renderBattle();
  }

  function startClock() {
    stopClock();
    clockInterval = window.setInterval(() => {
      if (!paused && match && !match.finished) {
        elapsedSeconds += 1;
        $('#game-clock').textContent = formatDuration(elapsedSeconds);
      }
    }, 1000);
    $('#game-clock').textContent = formatDuration(elapsedSeconds);
  }

  function stopClock() {
    if (clockInterval !== null) window.clearInterval(clockInterval);
    clockInterval = null;
  }

  function openPause() {
    if (!match || match.finished) return;
    paused = true;
    clearAiTimeout();
    renderBattle();
    openModal(`
      <div class="modal-eyebrow">OPERATION SUSPENDED</div>
      <h2 class="modal-title">Battle paused</h2>
      <p class="modal-copy">Your current fleet positions and targeting record are preserved. Resume when you are ready to continue.</p>
      <div class="modal-actions"><button class="btn btn-primary" id="resume-battle" type="button">RESUME OPERATION</button></div>
      <div class="modal-actions"><button class="btn btn-secondary" id="pause-restart" type="button">RESTART MATCH</button><button class="btn btn-quiet" id="pause-menu" type="button">EXIT TO MENU</button></div>
    `, { closeable: false });
    $('#resume-battle').addEventListener('click', resumeBattle);
    $('#pause-restart').addEventListener('click', () => {
      closeModal();
      restartCurrentMatch();
    });
    $('#pause-menu').addEventListener('click', () => {
      closeModal();
      stopClock();
      clearAiTimeout();
      paused = false;
      match = null;
      switchScreen('menu');
      updateMenuStats();
    });
  }

  function resumeBattle() {
    closeModal();
    paused = false;
    renderBattle();
    if (aiPending && match && match.currentTurn === 'ai') scheduleAiShot();
  }

  function getCurrentFleetLayout() {
    if (!match) return [];
    return B.SHIPS.filter((definition) => match.playerBoard.ships.has(definition.id)).map((definition) => {
      const ship = match.playerBoard.ships.get(definition.id);
      const row = Math.min(...ship.cells.map((cell) => cell.row));
      const col = Math.min(...ship.cells.map((cell) => cell.col));
      const shipOrientation = ship.cells.every((cell) => cell.row === ship.cells[0].row) ? 'horizontal' : 'vertical';
      return { id: definition.id, row, col, orientation: shipOrientation };
    });
  }

  function restartCurrentMatch() {
    const layout = getCurrentFleetLayout();
    stopClock();
    clearAiTimeout();
    match = new B.GameEngine({ difficulty: settings.difficulty, playerName: settings.playerName });
    layout.forEach((item) => match.placePlayerShip(item.id, item.row, item.col, item.orientation));
    aiPending = false;
    paused = false;
    gameRecorded = false;
    elapsedSeconds = 0;
    if (!match.start()) {
      showToast('Unable to restart this match. Returning to deployment.', 'error');
      beginSetup();
      return;
    }
    $('#battle-message').textContent = 'New engagement initialized. Your fleet is ready.';
    renderBattle();
    startClock();
  }

  function finishGame(outcome) {
    if (gameRecorded || !match) return;
    gameRecorded = true;
    aiPending = false;
    paused = false;
    clearAiTimeout();
    stopClock();
    const hits = match.playerHits;
    const misses = match.playerMisses;
    B.Storage.recordGame({
      outcome,
      difficulty: settings.difficulty,
      duration: elapsedSeconds,
      hits,
      misses
    });
    updateMenuStats();
    playSound(outcome);
    const won = outcome === 'win';
    openModal(`
      <div class="result-emblem${won ? '' : ' loss'}">${won ? '✦' : '×'}</div>
      <div class="modal-eyebrow">OPERATION COMPLETE / ${won ? 'VICTORY' : 'DEFEAT'}</div>
      <h2 class="modal-title">${won ? 'Fleet destroyed.' : 'Your fleet has fallen.'}</h2>
      <p class="modal-copy">${won ? 'Excellent command. Every hostile vessel has been eliminated and the ocean is secure.' : 'The opponent eliminated your final vessel. Review the engagement and return with a new strategy.'}</p>
      <div class="result-stats">
        <div><strong>${hits}</strong><span>YOUR HITS</span></div>
        <div><strong>${match.getPlayerAccuracy()}%</strong><span>ACCURACY</span></div>
        <div><strong>${formatDuration(elapsedSeconds)}</strong><span>DURATION</span></div>
      </div>
      <div class="modal-actions"><button class="btn btn-secondary" id="result-menu" type="button">MAIN MENU</button><button class="btn btn-primary" id="result-again" type="button">PLAY AGAIN ↗</button></div>
    `, { closeable: false });
    $('#result-menu').addEventListener('click', () => {
      closeModal();
      match = null;
      switchScreen('menu');
    });
    $('#result-again').addEventListener('click', () => {
      closeModal();
      beginSetup();
    });
  }

  function confirmRestart() {
    if (!match) return;
    const wasPaused = paused;
    paused = true;
    clearAiTimeout();
    openModal(`
      <div class="modal-eyebrow">COMMAND CONFIRMATION</div>
      <h2 class="modal-title">Restart this match?</h2>
      <p class="modal-copy">The current shots and battle timer will be cleared. Your fleet positions will be kept and a new enemy fleet will be generated.</p>
      <div class="modal-actions"><button class="btn btn-secondary" id="restart-cancel" type="button">CANCEL</button><button class="btn btn-primary" id="restart-confirm" type="button">RESTART MATCH</button></div>
    `);
    $('#restart-cancel').addEventListener('click', () => {
      closeModal();
      paused = wasPaused;
      if (!paused && aiPending) scheduleAiShot();
    });
    $('#restart-confirm').addEventListener('click', () => {
      closeModal();
      restartCurrentMatch();
    });
  }

  function initializeEvents() {
    $('#start-game').addEventListener('click', beginSetup);
    $('#open-howto').addEventListener('click', openHowTo);
    $('#open-settings').addEventListener('click', openSettings);
    $('#open-statistics').addEventListener('click', openStatistics);
    $('#sound-toggle').addEventListener('click', () => {
      settings.sound = !settings.sound;
      B.Storage.saveSettings(settings);
      updateSoundButton();
      if (settings.sound) playSound('miss');
      showToast(settings.sound ? 'Sound effects enabled.' : 'Sound effects muted.');
    });
    $('#brand-home').addEventListener('click', (event) => {
      event.preventDefault();
      if (match && !match.finished && screens.battle.classList.contains('active')) {
        openPause();
      } else {
        switchScreen('menu');
      }
    });
    $('#back-to-menu').addEventListener('click', () => switchScreen('menu'));

    $('#ship-list').addEventListener('click', (event) => {
      const button = event.target.closest('[data-ship-id]');
      if (!button) return;
      selectedShipId = button.dataset.shipId;
      renderSetup();
    });
    $('#setup-board').addEventListener('click', onSetupBoardClick);
    $('#setup-board').addEventListener('pointerover', onSetupPreview);
    $('#setup-board').addEventListener('pointerleave', clearSetupPreview);
    $('#horizontal-btn').addEventListener('click', () => { orientation = 'horizontal'; updateOrientationUI(); });
    $('#vertical-btn').addEventListener('click', () => { orientation = 'vertical'; updateOrientationUI(); });
    $('#random-place').addEventListener('click', () => {
      try {
        match.randomPlacePlayerFleet();
        selectedShipId = null;
        renderSetup();
        playSound('hit');
        showToast('Fleet deployed in a random formation.');
      } catch (error) {
        showToast(error.message, 'error');
      }
    });
    $('#clear-fleet').addEventListener('click', () => {
      match.clearPlayerFleet();
      selectedShipId = B.SHIPS[0].id;
      renderSetup();
      showToast('All ship positions cleared.');
    });
    $('#begin-battle').addEventListener('click', confirmStart);

    $('#enemy-board').addEventListener('click', onEnemyBoardClick);
    $('#pause-game').addEventListener('click', openPause);
    $('#restart-game').addEventListener('click', confirmRestart);

    $('#modal-close').addEventListener('click', closeModal);
    $('#modal-backdrop').addEventListener('click', (event) => {
      if (event.target === $('#modal-backdrop') && !$('#modal-close').hidden) closeModal();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !$('#modal-backdrop').hidden && !$('#modal-close').hidden) closeModal();
    });
  }

  function init() {
    updateSoundButton();
    updateMenuStats();
    initializeEvents();
    switchScreen('menu');
    $('#game-clock').textContent = '00:00';
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
