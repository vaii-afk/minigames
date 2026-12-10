# The guides and notes for Free Period. Edit here, then run: python3 tools/build_guides.py
# kind: "Guide" teaches one of our games. "Note" is the history behind them.
# Board diagrams: {{board:ROWS}} where ROWS are separated by "|" and each cell is
#   ? closed   F flag   . open and empty   1-8 a number   S safe to open (green)   M certainly a mine (red)

ARTICLES = [
{
"slug": "how-to-play-minesweeper",
"kind": "Guide",
"game": ("Minesweeper", "minesweeper/"),
"title": "How to play Minesweeper and the five patterns that solve most boards",
"short": "Minesweeper: the five patterns",
"description": "Minesweeper rules in one minute, then the 1-1, 1-2, 1-2-1 and 1-2-2-1 patterns that open most of a board without guessing.",
"dek": "Most people who say they can't play Minesweeper are clicking at random and calling it luck. The board is almost always telling you where to go.",
"minutes": 5,
"body": """
<h2 id="rules">The rules</h2>
<p>Every square is either a mine or not. Open a square and you'll see a number: how many of the eight squares around it hide a mine. A blank square has none nearby, so the game opens its neighbors for you, which is why the first click sometimes clears half the board. You win when every safe square is open. Flags are only notes to yourself. The game doesn't care if you use them.</p>
<p>On Free Period, left-click opens and right-click plants a flag. On a phone, a long press flags. Click a number that already has all its mines flagged and the game opens the rest of its neighbors in one go. That move is called chording and it's most of the speed in good Minesweeper.</p>

<h2 id="read">Read the edges, not the middle</h2>
<p>Everything you can deduce sits along the border between open and closed squares. A number in the middle of an open area tells you nothing new. So look along the edge, find the numbers that touch the fewest closed squares and start there. A 1 touching exactly one closed square is a mine. Flag it, then see what that flag settles for the numbers next to it.</p>

<h2 id="patterns">The patterns</h2>
<p>These come up on almost every board. Once you can spot them, you stop thinking and start clearing.</p>

<h3>1-1 from a wall</h3>
<p>Two 1s side by side along a straight edge, with the first one against a wall or an opened corner. The first 1 can only see two closed squares and the second 1 can see those same two plus a third. The mine has to be in the shared pair, so the third square is safe.</p>
{{board:??S|11#}}
<p>Walk the same logic along the row and a 1-1 keeps handing you safe squares.</p>

<h3>1-2</h3>
<p>A 1 next to a 2 along an edge. The 2 needs two mines among its three closed squares and the 1 says only one of them sits in the pair they share. So the square that only the 2 can see is a mine.</p>
{{board:??M|12#}}

<h3>1-2-1</h3>
<p>The classic. Three numbers in a row along a flat edge: 1, 2, 1. The mines are above the two 1s and the square above the 2 is safe. You'll see this one a dozen times a game.</p>
{{board:MSM|121}}

<h3>1-2-2-1</h3>
<p>Its longer cousin. The mines sit above the two 2s and the squares above both 1s are safe.</p>
{{board:SMMS|1221}}

<h3>The satisfied number</h3>
<p>Not a shape so much as a habit. Any number that already touches as many flags as its value is done, so every other closed square around it is safe. Chord it. Players who get fast at Minesweeper are mostly players who never leave a satisfied number unopened.</p>

<h2 id="guess">When you have to guess</h2>
<p>Sometimes two squares share one mine and nothing else on the board can tell them apart. That's a true 50/50 and no amount of staring fixes it. Two rules help. Clear everything else first, because the rest of the board sometimes settles it. And if you must guess, guess early, so a bad coin flip costs you ten seconds instead of four minutes.</p>
<p>Free Period's daily field always opens the first square for you, so nobody loses on turn one.</p>

<h2 id="sizes">Board sizes</h2>
<p>The classic sizes are Beginner (9 by 9 with 10 mines), Intermediate (16 by 16 with 40) and Expert (30 by 16 with 99). The daily field sits in between at 12 by 12 with 24 mines, small enough for a coffee and big enough that the 1-2-1 shows up. On a phone the Expert board turns on its side so the squares stay big enough to tap.</p>
"""
},
{
"slug": "sudoku-tips",
"kind": "Guide",
"game": ("Sudoku", "sudoku/"),
"title": "How to solve sudoku without guessing",
"short": "Sudoku without guessing",
"description": "The sudoku techniques that solve easy and medium puzzles every time: scanning, pencil marks, singles, pairs and pointing, with no trial and error.",
"dek": "A well-made sudoku never needs a guess. If you're erasing whole regions, you skipped a step somewhere. It's usually one of these.",
"minutes": 5,
"body": """
<h2 id="rules">The rules</h2>
<p>Fill the nine-by-nine grid so every row, every column and every three-by-three box holds the digits 1 to 9 once each. That's all of it. There's no maths in sudoku. The digits could be nine emoji and the puzzle would work the same.</p>

<h2 id="scan">Start by scanning</h2>
<p>Pick a digit that already appears a lot, say 7, and sweep the grid for boxes that don't have one yet. For each of those boxes, the 7s in other boxes cross out whole rows and columns. Often only one square in the box survives. That square is a 7. Do this for every digit before you touch a pencil. On an easy board, scanning alone finishes the puzzle.</p>

<h2 id="pencil">Pencil marks, but only when scanning stalls</h2>
<p>When nothing jumps out, start writing candidates: the small digits that could still go in a square. On Free Period, press N or tap Pencil and type. Write candidates for one box or row at a time rather than the whole grid. A grid full of tiny digits is hard to read and you'll miss the thing you were looking for.</p>

<h2 id="singles">Two kinds of single</h2>
<h3>Naked single</h3>
<p>A square with only one candidate left. Everything else in its row, column and box has already been used. Fill it in.</p>
<h3>Hidden single</h3>
<p>A digit that can only go in one square of a row, column or box, even if that square has other candidates too. If the 4 in a box can only sit in one place, it goes there and the other candidates in that square disappear. Hidden singles are the most common thing beginners miss.</p>

<h2 id="pairs">Pairs</h2>
<p>If two squares in the same row each have only the candidates 3 and 8, then the 3 and the 8 for that row are spoken for. Strike 3 and 8 from every other square in the row. It feels like nothing happened, then the next square over drops to a single. The same works for three squares sharing three candidates, though it's rarer and harder to spot.</p>

<h2 id="pointing">Pointing</h2>
<p>Inside one box, if every possible spot for a 5 sits in the same row, then the 5 for that whole row lives in this box. You can cross 5 off the rest of the row, outside the box. It works the other way too: if a row's only 5s sit inside one box, the rest of that box can't have a 5.</p>

<h2 id="stuck">When you're stuck</h2>
<p>Go back to scanning. Most stalls happen because a placement three moves ago opened a hidden single and nobody looked. Clashes turn red as you play on Free Period and Show mistakes checks your work against the answer if you want to know whether you went wrong earlier. A hint fills one square. It doesn't go on your permanent record.</p>
<p>The daily board is a medium. If it's taking you more than twenty minutes, the Easy board under Practice is a good place to get scanning into your hands.</p>
"""
},
{
"slug": "how-to-solve-crosswords",
"kind": "Guide",
"game": ("The Mini", "mini/"),
"title": "How to get faster at mini crosswords",
"short": "Faster mini crosswords",
"description": "Habits that make small crosswords quick: start with fill-in-the-blanks, trust the crossings, read the clue's tense and spot the question mark.",
"dek": "A five-by-five crossword has ten clues and you only need about six of them. The trick is knowing which six.",
"minutes": 4,
"body": """
<h2 id="blanks">Start with the blanks</h2>
<p>Fill-in-the-blank clues like <i>Daily ___</i> or <i>Black ___ (secret missions)</i> are the easiest in any grid because the answer is a phrase you already say. Do all of them first, before you read anything else. In a mini, they often give you a letter in every row.</p>

<h2 id="cross">Let the crossings do the work</h2>
<p>In a five-by-five grid every square belongs to an across word and a down word. So each answer you get gives a letter to as many as five others. If a clue stumps you, don't stay on it. Move to the clue that crosses it and come back when it has two or three letters filled in. Minis are solved sideways.</p>

<h2 id="grammar">The clue and the answer agree</h2>
<p>A clue in the past tense has an answer in the past tense. A plural clue has a plural answer, which often means an S in the last square. A clue that's an abbreviation, like <i>Approx.</i>, wants an abbreviated answer. Before you think about meaning, think about shape. It narrows things faster than you'd expect.</p>

<h2 id="question">A question mark means it's a joke</h2>
<p>When a clue ends in a question mark, the setter is playing with words. The obvious reading is wrong on purpose. <i>Thorny flower, or what the sun did</i> is a two-way clue: ROSE works for both. Read every question-mark clue twice, once straight and once sideways.</p>

<h2 id="check">Use Check, not Reveal</h2>
<p>On Free Period, Check crosses out wrong letters in red without filling anything in. It's the better habit, because you still have to find the right answer and you'll learn the setter's voice. Reveal is there for the days you'd rather go and make tea. The slip will mention it, gently.</p>

<h2 id="speed">Speed comes from typing, not knowing</h2>
<p>Most of the gap between a three-minute solve and a one-minute solve is moving around the grid. Tab or Enter jumps to the next clue, Space flips between across and down and the arrow keys move one square. Keep your hands on the keyboard and your times drop on their own.</p>
<p>Older puzzles are in the back of the notebook, under the grid, if you want to practice.</p>
"""
},
{
"slug": "klondike-solitaire-rules",
"kind": "Guide",
"game": ("Solitaire", "solitaire/"),
"title": "Klondike solitaire rules and the moves that win more deals",
"short": "Solitaire: rules and winning moves",
"description": "How Klondike solitaire works, draw one versus draw three and six habits that win more deals: when to move kings, when to wait and which column to dig first.",
"dek": "Klondike looks like a game of luck and some deals really are hopeless. But most lost games are lost in the first twenty moves by players in a hurry.",
"minutes": 5,
"body": """
<h2 id="rules">The rules</h2>
<p>Seven columns of cards, with the top card of each face up. The goal is to move every card to the four foundations, one pile per suit, from ace up to king. In the columns you build down in alternating colors: a red 6 can go on a black 7. You can move a run of face-up cards together. When a face-down card is uncovered it flips over. Only a king can go into an empty column. Cards you can't use come from the deck, either one at a time or three at a time.</p>

<h2 id="draw">Draw one or draw three</h2>
<p>Draw one shows you every card in the deck on each pass and wins a lot more often. Draw three only lets you play the top card of each group of three, so the order matters and some cards hide for several passes. Draw three is the traditional game. Draw one is the better place to learn. Free Period has both and remembers which you picked.</p>

<h2 id="habits">Six habits that win more deals</h2>
<h3>Dig the biggest column first</h3>
<p>The columns on the right hold the most face-down cards. Every move that turns one of them over is worth more than a move that tidies up a column that's already open.</p>
<h3>Don't empty a column without a king to fill it</h3>
<p>An empty column feels like progress, but it's only useful if a king is ready to move in. A king that's still buried makes the space a waste.</p>
<h3>Pick the right king</h3>
<p>When two kings could move into a space, choose the one whose color matches the queen you can reach next. A red king wants a black queen.</p>
<h3>Don't rush cards to the foundation</h3>
<p>Aces and twos, always. But a black 5 sitting on the foundation can't hold a red 4 you need later. Send mid-range cards up only when nothing in the columns wants them.</p>
<h3>Look before you draw</h3>
<p>Make every move the columns allow before you touch the deck. A card drawn too early can bury the one you needed.</p>
<h3>Use undo to look around</h3>
<p>Undo is there because sometimes you want to see what's under a card before committing. Nobody at the cyber cafe is counting.</p>

<h2 id="dead">When a deal is dead</h2>
<p>Some deals can't be won however well you play, because a card you need sits under a card that needs it. If you've been through the deck twice without a single new move, deal again. The kid at the next computer will tell you the same thing, less politely.</p>
"""
},
{
"slug": "seven-tiles-scoring-tips",
"kind": "Guide",
"game": ("Seven Tiles", "seventiles/"),
"title": "Seven Tiles: how to score more in eight turns",
"short": "Seven Tiles: score more",
"description": "Tips for Seven Tiles, Free Period's daily word game: bonus squares, two-letter words, the 30-point all-seven play and when a swap is worth a turn.",
"dek": "Everyone gets the same tiles and the same eight turns. The scores at the end still spread wide and it's mostly down to where people put their words.",
"minutes": 4,
"body": """
<h2 id="rules">The rules</h2>
<p>You draw seven letter tiles and play a word on a nine-by-nine board. Words read left to right or top to bottom. The first one has to cover the star in the middle and every word after that has to touch something already on the board. You get eight turns, the bag refills your rack after each one and the tiles are the same for everyone that day, so scores are comparable.</p>

<h2 id="squares">Squares beat words</h2>
<p>A short word on a word-times-three square usually outscores a long word in empty space. Before you look for the best word in your rack, look at the board. Find the colored squares you can reach and ask what fits there. Letter squares multiply one tile, so put your heaviest letter on them. Word squares multiply everything, including tiles that landed on letter squares in the same play.</p>

<h2 id="heavy">Where the points are</h2>
<p>Q and Z are worth 10, J and X are worth 8 and K is worth 5. Most other letters are worth 1 to 4. A heavy letter on a letter-times-three square is 24 or 30 points before the word is even counted. Hold them for a good square rather than dumping them in the first word you see.</p>

<h2 id="two">Learn the two-letter words</h2>
<p>Two-letter words let you lay a new word alongside an old one, scoring both and all the little words where they touch. Ones worth knowing that our dictionary accepts: QI, ZA, XI, JO, KA, OX, AX and EX. QI alone has rescued a lot of racks holding a Q with no U.</p>

<h2 id="seven">The all-seven bonus</h2>
<p>Use all seven tiles in one turn and you get 30 extra points. It's the biggest single swing in the game. Racks with common letters like E, A, R, S and T are the ones to look at. Shuffle them a few times. Seven-letter words often hide until the letters move around.</p>

<h2 id="swap">When to swap</h2>
<p>Swapping tiles costs you a whole turn, which is one eighth of your game. Only do it when your rack is properly stuck, like five vowels or three letters that can't be placed anywhere. A small word that keeps a good letter for next turn is usually better than a swap.</p>
<p>If a word gets rejected, it isn't in our dictionary. We asked twice.</p>
"""
},
{
"slug": "the-day-flash-games-died",
"kind": "Note",
"game": ("Free Period", ""),
"title": "The day the Flash games died",
"short": "The day the Flash games died",
"description": "Adobe switched off Flash at the end of 2020 and took a generation's lunch-break games with it. What happened, what was saved and why we built Free Period.",
"dek": "For about fifteen years, a huge share of the internet's games ran on one plugin. On 12 January 2021 it stopped opening them.",
"minutes": 4,
"body": """
<p>If you went to school in the 2000s, there's a good chance your first video games weren't on a console. They were in a browser on a shared computer, played between assignments with the volume off, on sites with names like Miniclip, Newgrounds and Armor Games. Almost all of those games were made in Flash.</p>

<h2 id="tenant">The internet's games were renting</h2>
<p>Flash was a browser plugin, first from Macromedia and later from Adobe. It made animation and games easy enough that a teenager could make one over a weekend and post it the same night. Thousands did. Portals sprang up to host them and paid for themselves with ads. For a while it felt like these games would always be there, the way the bell at the end of lunch would always be there.</p>
<p>They were renting. Flash had security problems for years, phones never really supported it and browsers slowly lost interest. In July 2017 Adobe announced it would end support. Support stopped on 31 December 2020 and from 12 January 2021 Flash Player blocked content from running at all. Games that had worked for fifteen years became grey boxes overnight.</p>

<h2 id="saved">What got saved</h2>
<p>More than people expected, thanks to volunteers. Flashpoint, an archive started by a preservationist who goes by BlueMaxima, collected a huge library of Flash games and animations so they can still be played offline. Ruffle, an open-source Flash emulator, lets some old games run in modern browsers again. Newgrounds uses it to keep much of its back catalogue alive. Plenty was still lost, especially games that lived on one small site that's long gone.</p>

<h2 id="what-changed">What the portals turned into</h2>
<p>The game sites that survived mostly moved on to HTML5, which works on phones. Many of them also leaned harder on what paid the bills: banner ads, video ads before you can start, pop-ups dressed as download buttons. If you've tried to play a quick game of anything on a phone recently, you've met the result.</p>

<h2 id="us">Why that matters to us</h2>
<p>We built Free Period because we missed the feeling and not the ads. It's a small arcade of games that work in any browser with no plugin, no account and nothing to sit through before you play. The daily puzzles give everyone the same board, so there's something to compare at lunch. The cabinet games are new ones made in the spirit of the old: a platformer in a stepwell, a bike race where everyone fights and Snake on a phone your dad still has in a drawer.</p>
<p>None of it needs a plugin and nothing in it is going to stop opening one January.</p>
"""
},
{
"slug": "why-windows-came-with-solitaire",
"kind": "Note",
"game": ("Solitaire", "solitaire/"),
"title": "Why Windows came with Solitaire and Minesweeper",
"short": "Why Windows came with Solitaire",
"description": "Solitaire arrived with Windows 3.0 in 1990 and Minesweeper soon after. The office's favorite time-wasters were really a lesson in using a mouse.",
"dek": "Two games got blamed for more lost office hours than anything before the internet. They were installed on purpose, as a training course.",
"minutes": 3,
"body": """
<p>In 1990 most people had never used a mouse. Computers were things you typed commands into. Windows 3.0 asked those people to point, click and drag, which sounds simple now and wasn't then. So Microsoft shipped a game.</p>

<h2 id="drag">Solitaire taught dragging</h2>
<p>Solitaire was in Windows 3.0. Klondike, the version most people know, is a game about picking things up and putting them somewhere else. That's exactly the motion a new mouse user needed to practice. Every card dragged onto a column was a lesson in drag and drop that didn't feel like one. The game was written by Wes Cherry while he was an intern at Microsoft and the card designs were by Susan Kare, who also drew many of the original Macintosh icons. Cherry has said in interviews that he never earned royalties from it.</p>

<h2 id="click">Minesweeper taught clicking</h2>
<p>Minesweeper came out in a Microsoft Entertainment Pack in 1990 and joined Windows itself with version 3.1 in 1992. Where Solitaire taught dragging, Minesweeper taught precision: left-click to open, right-click to flag and both at once to clear around a number. It also taught a generation of office workers how to look busy, because a Minesweeper window fits neatly behind a spreadsheet.</p>

<h2 id="after">What happened next</h2>
<p>Both games kept shipping with Windows for over twenty years. Windows 8 dropped the classic versions in 2012 in favor of separate apps with ads and subscriptions, which tells you most of what you need to know about the decade in between.</p>
<p>Free Period has both, as they were meant to be: Klondike with draw one or draw three with unlimited undo, plus a daily Minesweeper field that opens the first square for you. No ads and no subscription. You already know how to use the mouse.</p>
"""
},
{
"slug": "snake-on-the-nokia",
"kind": "Note",
"game": ("Snake", "snake/"),
"title": "Snake, the phone game that came with nothing else",
"short": "Snake on the Nokia",
"description": "How Snake ended up on Nokia phones in 1997, why one game on a tiny screen held a generation and the brick phone that inspired Free Period's version.",
"dek": "It had four directions, one fruit and a screen the size of a stamp. For a few years it was one of the most played games in the world.",
"minutes": 3,
"body": """
<p>The idea of Snake is older than mobile phones. Arcade games in the 1970s, starting with Blockade in 1976, had players steering lines that grew as they moved and crashing into their own tails. It was a simple rule that made a game harder the better you did.</p>

<h2 id="nokia">Then it went in your pocket</h2>
<p>In 1997 Nokia put a version on the 6110, programmed by an engineer named Taneli Armanto. Phones at the time had monochrome screens and number keys, so the controls were the keypad: 2 for up, 8 for down, 4 and 6 for left and right. Snake II followed on later models, including the Nokia 3310, which sold in such numbers that the game ended up on a huge share of the phones on Earth.</p>
<p>The trick was that the phone had nothing else to do. No apps, no feed and no notifications except an actual phone call. Snake was the whole entertainment budget, so people played it on buses, in queues and under desks until their thumbs knew the keypad blind.</p>

<h2 id="family">The family phone</h2>
<p>In many homes there was one mobile and it belonged to a parent. If you were a kid, Snake was something you played on borrowed time. The battery was always lower than you wanted and somebody always called right when the snake was getting long.</p>
<p>That's the version we made for Free Period. Our Snake lives on a teal family phone. The battery drains while you play, a charger turns up when it's nearly flat and every so often Mom calls. You can decline, but if you decline twice, Dad calls to tell you to call your mother. The keypad works like the original: 2, 4, 6 and 8 to turn and 5 to pause. Arrow keys and swipes work too.</p>
"""
},
{
"slug": "the-real-stepwells",
"kind": "Note",
"game": ("Stepwell", "stepwell/"),
"title": "The real stepwells behind Stepwell",
"short": "The real stepwells",
"description": "India's stepwells are wells built as buildings, with thousands of steps down to the water. A short guide to Chand Baori, Rani ki Vav and the game they inspired.",
"dek": "Most wells are a hole and a bucket. In western India, for more than a thousand years, people built them as architecture instead.",
"minutes": 4,
"body": """
<p>A stepwell is a well you walk down into. In dry parts of western India the water table moves a long way between seasons, so instead of a narrow shaft, builders cut wide flights of steps down to wherever the water happened to be. As the rains came and went, people simply walked further down or stopped higher up. The result is one of the strangest kinds of building in the world: a structure you enter by going underground, that gets cooler the further you go.</p>

<h2 id="chand">Chand Baori</h2>
<p>The one most people have seen in photos is Chand Baori in Abhaneri, Rajasthan. It's around 3,500 narrow steps arranged in zigzags down thirteen levels, built over a thousand years ago. From the top it looks like an optical illusion. From the bottom it looks like a very bad idea if you forgot something upstairs.</p>

<h2 id="rani">Rani ki Vav</h2>
<p>Rani ki Vav in Patan, Gujarat, is a stepwell turned into a temple, with hundreds of sculptures lining the way down. It was built in the eleventh century, then flooded and buried in silt for centuries before it was dug out. It became a UNESCO World Heritage Site in 2014 and you may have one in your wallet: it's printed on the back of India's lavender 100-rupee note.</p>

<h2 id="more">Others worth the trip</h2>
<p>The Adalaj stepwell near Ahmedabad, finished at the end of the fifteenth century, has five stories of carved pillars. Agrasen ki Baoli sits in the middle of Delhi, a short walk from Connaught Place. It's far calmer than anything else in that neighborhood.</p>

<h2 id="game">The game</h2>
<p>Stepwell, the platformer on Free Period, starts at the bottom of one of these. You fell asleep in the cool, it's past closing and the monsoon has started filling the well. You have twenty-five minutes to climb three levels of loose stones, old blades and guards who would like to see your ticket. It plays like the cinematic platformers of the early 1990s: careful jumps, ledges to hang from and sword fights with whoever is on duty.</p>
<p>Real stepwells are a lot safer, though you should still keep your ticket.</p>
"""
},
]
