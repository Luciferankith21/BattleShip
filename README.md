# Battleship — Naval Command

A complete, offline-ready Battleship game for a modern desktop or mobile browser. The player deploys the traditional five-ship fleet and battles a computer opponent with Easy, Medium, or Hard targeting logic.

## Features

- 10×10 player and enemy ocean grids with A–J / 1–10 coordinates.
- Manual ship placement, horizontal/vertical orientation, placement preview, random deployment, and repositioning.
- Placement validation prevents ships from overlapping or extending beyond the grid. Ships may touch, as in the classic rules.
- Alternating one-shot turns, hit/miss markers, sunk-ship detection, fleet counts, accuracy, and a match timer.
- Three AI difficulties: random hunt, adjacent-hit targeting, and probability-weighted legal-placement search.
- Pause/resume, restart with the existing fleet layout, victory/defeat screens, synthesized sound effects, and animated radar/interface details.
- Player name, difficulty, sound preference, aggregate statistics, and recent match history saved in browser `localStorage`.
- No framework, build step, packages, remote APIs, image downloads, or audio files required. Sound effects are generated in-browser with the Web Audio API.

## Project structure

```text
battleship/
├── index.html
├── css/
│   └── style.css
├── js/
│   ├── main.js
│   ├── game.js
│   ├── ai.js
│   ├── board.js
│   ├── ships.js
│   └── storage.js
├── assets/
│   ├── sounds/
│   ├── images/
│   └── README.txt
├── tests/
│   └── test-game.js
└── README.md
```

## Run locally in VS Code

### Option A — Python's built-in web server (recommended)

1. Install Python 3 if it is not already installed.
2. Extract the ZIP file and open the `battleship` folder in Visual Studio Code.
3. Open **Terminal → New Terminal** in VS Code.
4. Confirm the terminal is in the project folder. For example:

   ```powershell
   cd D:\Projects\battleship
   ```

5. Start a local web server:

   ```powershell
   python -m http.server 8000
   ```

   On some Windows installations, use `py -m http.server 8000` instead.

6. Open `http://localhost:8000` in Chrome, Edge, or Firefox.
7. Keep the terminal running while you play. Press `Ctrl+C` to stop the server.

### Option B — Open directly

You can also open `index.html` directly in a browser because the project uses classic JavaScript files rather than JavaScript modules. A local server is recommended for more consistent browser storage behavior.

## How to play

1. Choose **Start New Game**.
2. In deployment, select a ship from the fleet list.
3. Choose horizontal or vertical orientation.
4. Click a starting cell on your ocean grid. A preview indicates whether the position is valid.
5. Repeat until all five ships are placed. **Random Deployment** can place the entire fleet for you; **Clear All Positions** resets deployment.
6. Select **Confirm & Begin Battle**, then confirm the deployment.
7. Click an unmarked cell on the enemy grid to fire. The AI takes its turn after your shot.
8. Sink all five enemy ships to win. Use **Pause** to suspend the match or **Restart** to start a fresh engagement with your current fleet positions.

## AI algorithm

### Easy — random hunt
The AI builds a list of cells marked `unknown` in its private knowledge grid and selects one uniformly at random. It cannot choose a cell it has already fired at.

### Medium — target follow-up
After a hit, the AI examines the four orthogonal neighbors (up, down, left, right) of every unresolved hit. It chooses among valid untried neighbors. If there are no target candidates, it returns to random hunting.

### Hard — probability-weighted hunt
For every remaining ship length, the AI enumerates all horizontal and vertical placements that do not cross a known miss or a sunk-ship cell. Each legal placement contributes a score to its untried cells. Placements that cover unresolved hits receive a larger weight, so the AI tends to continue along plausible ship locations. During a fresh hunt, a small checkerboard preference reduces the search emphasis while preserving coverage for ships of length two or more. The AI selects randomly among the highest-scoring cells to avoid a completely predictable sequence.

The AI only uses information it could reasonably have learned from its own shots; it does not read the hidden enemy board when selecting a target.

## Data and privacy

Settings and game records are stored locally in the browser under the key `battleship-naval-command-v1`. They are not uploaded to a server. Clearing the browser's site data may erase this information. The statistics screen includes a reset option.

## Run the logic tests

The project has no runtime dependency on Node.js, but Node.js is useful for running the included logic tests.

From the project folder:

```powershell
node tests/test-game.js
```

The tests cover fleet definitions, invalid and overlapping placement, repositioning, hit/miss behavior, ship sinking, AI target selection, and turn alternation.

## Manual test checklist

- [ ] Place all ships manually in both orientations.
- [ ] Try an out-of-bounds position and an overlapping position; both should be rejected.
- [ ] Re-select a placed ship and move it to a new valid position.
- [ ] Use Random Deployment, then Clear All Positions.
- [ ] Start a game and fire at a cell; verify a second shot at that cell is blocked.
- [ ] Verify the AI takes one turn after every player shot.
- [ ] Play one match at each difficulty level.
- [ ] Sink a ship and verify the fleet counter decreases.
- [ ] Pause during the AI delay, resume, and confirm the AI still takes its pending turn.
- [ ] Restart a match and verify the existing player fleet remains placed while shots and timer reset.
- [ ] Finish a victory and a defeat, then check Statistics and recent match history.
- [ ] Toggle sound and verify the preference remains after reloading the page.
- [ ] Resize the browser to a narrow/mobile width and verify both grids remain usable.

## Troubleshooting

**The page is blank or controls do not respond**

- Start the server from the folder that contains `index.html`.
- Confirm the `css` and `js` folders are beside `index.html` and have not been renamed.
- Open browser Developer Tools (F12) → Console and check for a missing script or file path.
- Refresh with `Ctrl+F5` to bypass a stale cached copy.

**The `python` command is not found**

- Try `py -m http.server 8000` on Windows.
- Alternatively, open `index.html` directly in a browser.

**Sound does not play**

- Some browsers only enable audio after the first click or key press. Click in the game once and try again.
- Check the in-game sound toggle and browser tab/site sound settings.
- Sound playback is optional; the game remains playable without it.

**Settings or statistics are not retained**

- Use the same browser and local address each time (for example, always `http://localhost:8000`).
- Avoid private/incognito browsing, which may discard local storage.
- Do not clear the browser's site data for the local address if you want to keep the record.

**The test command is not found**

- The game itself does not need Node.js. Install Node.js only if you want to run `node tests/test-game.js`.

## Implementation notes

- `ships.js` contains immutable fleet definitions.
- `board.js` owns grid state, placement validation, shots, and sinking.
- `ai.js` contains the opponent's three targeting strategies.
- `game.js` controls turn order, match state, scoring, and win conditions.
- `storage.js` wraps browser local storage with defensive error handling.
- `main.js` connects the game model to the interface, overlays, timer, sound, and user input.
- `style.css` contains all responsive styling and visual effects.
