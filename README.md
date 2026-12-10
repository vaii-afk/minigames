# Free Period

antibrand's arcade: a daily mini crossword, sudoku, minesweeper and word game, plus bigger cabinet games.
No ads, no login. Scores and streaks live in the visitor's browser. It's served at antibrand.in/freeperiod/.

## Layout

- `index.html` is the lobby. `assets/lobby.css` styles it and the guide pages.
- `assets/arcade.css` is the look shared by every page: cream paper, plum ink, coral buttons. `assets/cabinet.css` adds the cream frame and chunky buttons used by the cabinet games. `assets/arcade.js` holds the shared bits: the daily date (India time), seeded random, saving, streaks, the result slip and sharing.
- `mini/`, `sudoku/`, `minesweeper/` and `seventiles/` are the daily games. Each is one HTML page and one script.
- `seventiles/words.js` is the word list for Seven Tiles, generated from word frequency data and two open dictionaries. It's generous on purpose.
- `mini/puzzles.js` holds the crosswords (32 so far). Add a new one to the end of the list. They run one per day, in order, then loop. The back of the notebook only shows puzzles that have already been a daily.
- `stepwell/` is the platformer. Levels are plain text in `stepwell/levels.js`, with a key at the top of the file.
- `elbowroom/` is the bike racer. Bikes, roads, rivals and their lines sit at the top of `elbowroom/elbowroom.js`. Add `?attract` to the URL for a hands-free demo with no sound and no saving. The antibrand.in home page embeds it.
- `snake/`, `paddle/` and `solitaire/` are the smaller cabinet games. The jokes (the calls, Coach, the kid at PC 7) live in each game's script as plain lists of lines.

Every link is relative, so the site works at a subdomain or under a folder like `antibrand.in/freeperiod/`.
If the address changes, update `FP.URL` in `assets/arcade.js` so share text points to the right place.

- `guides/` holds the guides and notes. Don't edit them by hand: they come from `tools/guides_content.py`.
- `assets/og/` holds the social card images, one per page.

## The build step

The pages work without it. It keeps the repeated parts in one place:

```bash
python3 tools/build.py
```

It writes `guides/` from `tools/guides_content.py`, rewrites the search block in every page's head (canonical, social card, structured data, between `<!-- seo -->` markers), rewrites the strip at the foot of every game (between `<!-- about -->` markers) and writes `manifest.webmanifest`.

## Run it locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Deploy

The antibrand repo's build copies this repo into its `site/freeperiod/` when the two checkouts sit side by side, and adds every page to the antibrand sitemap. See `docs/projects/freeperiod.md` there.
