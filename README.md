# Free Period

antibrand's arcade: a daily mini crossword, sudoku, minesweeper and word game, plus bigger cabinet games.
No ads, no login, no build step. Scores and streaks live in the visitor's browser.

## Layout

- `index.html` is the lobby.
- `assets/arcade.css` is the notebook look shared by every page. `assets/cabinet.css` adds the cream frame and chunky buttons used by the cabinet games. `assets/arcade.js` holds the shared bits: the daily date (India time), seeded random, saving, streaks, the result slip and sharing.
- `mini/`, `sudoku/`, `minesweeper/` and `seventiles/` are the daily games. Each is one HTML page and one script.
- `seventiles/words.js` is the word list for Seven Tiles, generated from word frequency data and two open dictionaries. It's generous on purpose.
- `mini/puzzles.js` holds the crosswords. Add a new one to the end of the list; they run one per day, in order, then loop.
- `stepwell/` is the platformer. Levels are plain text in `stepwell/levels.js`, with a key at the top of the file.
- `elbowroom/` is the bike racer. Bikes, roads, rivals and their lines sit at the top of `elbowroom/elbowroom.js`.
- `snake/`, `paddle/` and `solitaire/` are the smaller cabinet games. The jokes (the calls, Coach, the kid at PC 7) live in each game's script as plain lists of lines.

Every link is relative, so the site works at a subdomain or under a folder like `antibrand.in/freeperiod/`.
If the address changes, update `FP.URL` in `assets/arcade.js` so share text points to the right place.

## Run it locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Deploy

It's a static site. On Cloudflare Pages, connect this repo with no build command and `/` as the output directory.
