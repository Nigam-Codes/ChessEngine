# Chess Engine Lab

Pick a side and play a small, readable chess engine — and watch it think.
Choose White or Black (the board flips and the engine opens when you take
Black), flip the board anytime, try blindfold mode, and get a post-game
review with accuracy, move grades, and an evaluation graph. Castle by clicking your king two squares over — or just click the rook.
Plan your ideas chess.com-style: right-click-drag (or the ✏️ Draw toggle on
touch screens) sketches arrows on the board, dragging within one square
highlights it, Shift/Alt/Ctrl pick red/blue/green, and a left click wipes
the sketch. **Sketched arrows have to be legal chess** — see below. Flipping
the board animates. Switch to
**Learn mode** for a course on the rules and hands-on lessons across tactics,
openings, midgames and endgames, each of which can be played on as a full game.
At low strength levels the engine also makes human-like mistakes instead of
just searching shallower. See `PLAN.md` for the full roadmap toward the
AI-coach feature set.
After every engine move a telemetry panel shows the position evaluation,
how many positions were examined, how many branches alpha-beta pruning
skipped, and the engine's top three candidate moves with their scores, so
you can compare your instinct against its ranking.

**Play other engines too**: Stockfish, Maia (which plays like a person) and
five more can take the other side of the board. See
[Play other engines](#play-other-engines).

**Play anyone online**: create a game, send the link, and whoever opens it
is your opponent — in any browser, no account. And it **installs on your
phone** like an app (iOS and Android), working offline against the engine.
See [Play online](#play-online) and [Install it on your phone](#install-it-on-your-phone).

Built with React + Vite. The engine itself (`src/engine.js`) is plain
JavaScript with no dependencies, written to be readable as a teaching
reference.

## Running it

```bash
npm install
npm run dev        # start the dev server
npm test           # run the engine sanity tests
npm run build      # production build (output in dist/)
npm run preview    # serve the production build locally
npm run test:browser   # headless-Chromium suites (needs `npm run preview` running)
npm run icons      # regenerate every icon and splash screen
npm run android    # open the Android app in Android Studio (see NATIVE.md)
npm run ios        # open the iPhone app in Xcode, on a Mac (see NATIVE.md)
```

Pushing to `main` deploys automatically to GitHub Pages via
`.github/workflows/deploy.yml`. The workflow enables the Pages site
itself on the first run; if that fails in your fork, flip
**Settings → Pages → Source: GitHub Actions** once manually. The Vite
config uses `base: "./"` so the build works from a project-site subpath.

## Teacher mode

Flip the **Teacher mode** switch under the board to turn the lab into a
tutor:

- **Move grading** — after each of your moves, the coach analyzes the
  position you moved in and grades your choice against the engine's best
  (Best move! / Good / Inaccuracy / Mistake / Blunder), showing both
  scores so you can see exactly how much a mistake cost.
- **Threat warnings** — after every engine reply, the coach scans the
  board for hanging pieces, forks, and pins against you, explains each in
  plain language, and marks the squares in red.
- **Hint ladder** — four levels of help: a general idea, then which piece,
  then candidate moves, and only at level four the best move (drawn on the
  board in green). The coach also asks Socratic questions ("What is your
  opponent threatening?") instead of only telling.
- **Tactic arrows** — threats, hints, and the engine's last move are
  drawn as directional arrows on the board (red = threat against you,
  green = resource for you, blue = explanation), so you see not just
  *which* squares matter but *which way* the tactic points. The lesson
  diagrams use the same arrows to show how each pattern works.
- **Chess school** — eleven short lessons with annotated diagrams
  covering the basics behind the tactics: piece values, center control,
  development, hanging pieces, forks, pins, skewers, discovered attacks,
  back-rank mates, counting attackers vs defenders, and the five ways to
  defend a threat.

**Who teaches you** is a choice, made in the **Teacher** menu and separate
from who you play:

- **Stockfish 19** (the default) grades your moves, gives the hints and does
  the review after the game. It sees much further than this app's own engine:
  it knows, for example, that taking the queen in the Légal trap gets you
  mated.
- The **Lab engine**, this app's own, looks only a few moves ahead. Its
  advice is simpler, but it can be wrong about deep tactics. It stands in if
  Stockfish can't be loaded.

**Show what players at my level do** adds a second voice: Maia-3, which
predicts what people of a given rating play. It can't say whether a move is
good. It says how many players like you would make the same mistake, how many
would find the better move, and whether something just as good is easier to
spot. Ratings are Lichess blitz ratings. It is off until you ask for it,
because the model is a 37 MB download.

Engines give moves and numbers, never reasons: the explanations are always
written by `src/coach.js`, from the line the teacher expects.
`src/engines/teacher.js` puts the questions to Stockfish, `src/grade.js` is
the form every teacher's answer takes, and `src/people.js` turns Maia's
predictions into sentences.

The coaching logic lives in `src/coach.js` — small, readable functions
(`hangingPieces`, `findForks`, `findPins`, `classifyMove`) built on the
same move generator the engine uses.

## Blitz mode

The **⏱ Blitz** tab adds the one thing a practice board usually lacks: a clock.
Pick 1+0 bullet through 10+0 rapid, and both clocks run — yours while you
think, the engine's while it searches. Under ten seconds the display switches
to tenths, which is exactly when you start watching it instead of the board.

Two details make it a real game rather than a countdown:

- **The engine budgets its own time.** It picks the deepest search it can
  afford from what's left on *its* clock (`depthForTime`), so it plays fast in
  a scramble instead of thinking for twelve seconds and flagging itself.
- **Flagging follows the actual rule.** Running out of time loses — unless the
  opponent couldn't possibly mate with what they have left, in which case it's
  a draw. A lone king, or a king and one minor piece, can't.

Takebacks and live coaching are off under a clock; the post-game review still
runs, and adds the question the mode exists to ask: **your accuracy with time
to think, against your accuracy under 30 seconds.** If the second number is
much lower, that gap is the thing to train.

Clock rules live in `src/clock.js`, unit-tested in `tests/clock.test.js`.

## Drawing arrows that are actually chess

Most boards let you drag an arrow anywhere, so you can draw a knight moving in
a straight line. In an app that grades your moves and names your bad habits,
that quietly teaches the wrong thing — so an arrow starting on a piece may only
end where that piece could legally go. Press a knight and you get dots on its
two L-squares and nowhere else.

Because the destinations come from the engine's own `legalMoves`, arrows
inherit every rule for free: castling, en passant, promotion — and pins. A
pinned knight offers no destinations at all, because it genuinely has none.

Two behaviours fall out of one rule. Arrows are replayed in draw order against
a scratch board; an arrow whose from-square holds a piece is applied as a move,
and one starting on an empty square is left alone as an annotation. So:

- **Freeform still works.** Drag from an empty square to mark an idea, a
  target, or a pawn-storm direction — no piece there, nothing to constrain.
- **Arrows chain.** Draw `Nf3`, then drag from f3 and you get the knight's
  moves *from there*, so you can sketch `Nf3 → Ng5` a move ahead. Nothing has
  to check whose turn it is, because a plan legitimately holds two moves by the
  same side, or a move and its reply.

You can draw the opponent's moves too, which is most of what arrows are for
while thinking. The logic is in `src/planning.js`, unit-tested in
`tests/planning.test.js`.

## Practice from a random position

Most games are lost in the middlegame and endgame, but you can only reach
those by playing twenty moves of opening first. The **Start from** control
fixes that: pick *Random midgame* or *Random endgame*, choose whether you want
an equal game, a win to convert, or a loss to defend, and hit New game. A
banner names what you're practising — *"Rook and pawn vs rook — you're winning,
convert it"*. It works in 2-player hot-seat too, so two people can drill rook
endings together.

The two phases are generated differently, because scattering pieces works for
one and not the other:

- **Endgames** are built procedurally from material templates (K+P vs K, rook
  endings, opposite-coloured bishops…) written as a *strong* and a *weak* side,
  which is what lets the same table hand you either side. Positions are then
  validated by the engine itself — kings not adjacent, nobody left in check,
  game not already over — and rejected and retried until one passes.
- **Middlegames** come from letting the engine play a short semi-random opening
  against itself. Twenty pieces dropped at random make a position no real game
  could reach; sixteen plies of actual play make one worth thinking about.

Generation lives in `src/positions.js`, is seeded (so a seed reproduces a
position exactly), and is fuzz-tested in `tests/positions.test.js` — hundreds
of generated positions, each asserted legal and playable.

## 2-player mode

The **👥 2 Players** tab turns the app into a shared board for two people on
one device. The board auto-flips after each move so whoever is on move sees
their own pieces at the bottom (toggle it off for a screen sitting flat
between you), undo takes back a single ply, and the engine never runs — it
stays idle until you ask for the review.

Because the habit tracker is a personal profile, it is **paused** during
2-player games: your opponent's blunders never land in your lifetime stats.
Live coaching is off too, so nothing interrupts the game.

Instead, all the coaching arrives at the end. Press **Coach the game** and the
worker grades every ply, then builds a separate report for each colour:

- accuracy, and a breakdown of best / good / inaccuracy / mistake / blunder;
- the three moves that cost the most, each spelled out — *"Move 14: you played
  Qxd5, better was Nf3 (−3.2)"*;
- the habits that showed up in that player's moves, with the advice for each,
  so both players leave with something specific to work on.

## Play online

The **🌐 Online** tab plays someone on another device. Pick a colour, tap
**Create game**, and send the link (or the 8-character code — it has no
look-alike characters, because people read codes out). Whoever opens it is
your opponent: in any browser, or in the installed app, with no account.

Moves travel **directly between the two devices** over WebRTC. A free public
matchmaking server (PeerJS) only introduces them; there is no game server.
The networking sits behind a five-method interface in `src/net/`, so a hosted
relay could replace it later without touching the game.

It is built for phones, which drop connections constantly:

- **Switching apps is fine.** iOS suspends the app the moment you switch to
  Messages to send the link; both sides reconnect on their own when it comes
  back, and a heartbeat notices a vanished player within seconds.
- **Nothing is lost.** Every move carries its number. On reconnecting, the two
  devices compare move lists and the one that is behind catches up, so a move
  made while the other phone was asleep is waiting when it wakes.
- **Even an app that was killed resumes** — the game is saved after every
  move, so reopening the app puts you straight back in it.
- **The other device is not trusted.** Every message is checked before
  anything reads it, and a move is applied only if it is legal on *your*
  board. A misbehaving peer cannot make you play an illegal move.

Resign, draw offers and rematches (colours swap) go over the wire; leaving
an unfinished game resigns it, so your opponent sees a result rather than
"reconnecting" forever. Premoves work against people too. Undo is off — a
takeback would need your opponent's say-so.

**Limits, honestly:** both players must have the app open at the same time
(this is live play, not correspondence); a small share of mobile networks
block direct connections, in which case PeerJS's free relay is tried; and
because the devices connect directly, each learns the other's IP address.
The link is the key to the game — anyone who has it can take the second
seat — so send it only to the person you are playing.

## Install it on your phone

It is a **progressive web app**: open the site, then

- **iPhone / iPad** — Safari's **Share** button → **Add to Home Screen**
  (the app explains this itself, once);
- **Android** — accept the **Install** prompt the app offers.

It then opens full-screen from its own icon and **works with no signal** —
the engine, Learn mode and everything except online play. Updates are
announced with a *Reload* button rather than swapped in mid-game.

For the App Store and Google Play, the same app is wrapped as native iOS and
Android projects in `android/` and `ios/` — see **[NATIVE.md](NATIVE.md)**,
including how GitHub builds an installable Android APK for you on every push.

## Learn mode

New to chess? **Rules** is a course of 15 short lessons, in order: the goal,
how each piece moves, what the king can't take, the three ways out of
check, what you can't do while in check, pins, double check, checkmate
versus stalemate, castling, en passant, promotion and draws, ending in a
quiz. You play the moves or answer questions on a real board, finished
lessons keep a tick, and a one-page summary sits beside them. Lessons live
in `src/rulesLessons.js`; every question carries a claim ("this move is
illegal", "this is stalemate") that `tests/rulesLessons.test.js` puts to
the engine, so an answer can't be wrong about the rules.

A move that isn't allowed is met with the rule that forbids it, such as
"You're in check from the rook on e8, and taking the queen doesn't stop it"
(`src/whyNot.js`). That holds everywhere in Learn, and in games against the
engine with Teacher mode on.

The rest of the tab holds "select and play" tutorials: real positions where
you must find and play the tactic yourself. Each drill walks you through
a line step by step. **Offense**: knight fork, pawn fork, attacking a
pinned piece, skewer, discovered attack, the queen's double attack,
removing the defender, back-rank mate, the smothered mate, the Greek Gift
sacrifice, and en passant as a weapon. **Defense**: saving an attacked
piece, making luft, refusing a poisoned pawn, and the three cases where
castling is illegal. **Midgame**: opposite-side castling pawn storms,
connecting the rooks, outposts, a rook on the seventh, the rook lift, passed,
isolated and backward pawns, the minority attack, attacking a pawn chain,
the king caught in the centre, trading when ahead, and improving your worst
piece. **Opening**: the Italian Game, the Queen's Gambit and how to decline
it, the Ruy López, the Scotch, the Vienna Gambit, the London System, the
Fried Liver, playing against the Sicilian, stopping the four-move mate, and,
as Black, the Sicilian Dragon, French, Caro-Kann and King's Indian.
**Endgame**: the ladder, queen and rook mates, pawn escorting, the square
rule, the opposition, the Lucena and Philidor positions, rooks behind passed
pawns, the active king, the outside passed pawn, the breakthrough, queen
against pawn, and the rook's-pawn draw. Wrong
tries get explained (tempting traps get *specific* explanations), the
Hint button draws the answer as a green arrow, and scripted replies keep
the lesson on rails. Drills live in `src/drills.js`, and
`tests/drills.test.js` replays every one against the engine so the
scripted moves can never drift out of legality. The newer lessons are in
`src/openingLessons.js`, `src/midgameLessons.js` and `src/endgameLessons.js`.

**Play the full game.** Every one of these lessons ends with a button that
starts a real game against the engine from where the lesson leaves off (or
from a position with the same idea), with a goal such as "win it" or "hold
the draw". Reach the goal and the lesson gets a trophy. The starting positions
were checked with Stockfish, so each goal is a fair one. See
`src/fullGames.js`.

## Play other engines

The **Opponent** menu under the board swaps in someone else's engine. The
strength slider works for all of them, in each one's own terms.

| Engine | What it's like | Size | Licence |
| --- | --- | --- | --- |
| [Stockfish 19](https://github.com/nmrugg/stockfish.js) (lite) | The strongest there is; can hold back to about 1300 Elo | 1.9 MB | GPL-3.0 |
| [Maia-3](https://github.com/CSSLab/maia3) (5M) | Learned from people's games, so it errs like a person, from 600 to 2600 | 37 MB | AGPL-3.0 model, MIT wrapper |
| [Lozza 9](https://github.com/op12no2/lozza) | Strong, in plain JavaScript | 0.6 MB | free to use |
| [tomitankChess 7](https://github.com/tomitank/tomitankchess) | Strong, in plain JavaScript | 0.4 MB | GPL-3.0 |
| [GarboChess](https://github.com/glinscott/garbochess-js) | A classic from 2011 | 0.1 MB | BSD-3-Clause |
| [js-chess-engine](https://github.com/josefjadrny/js-chess-engine) | Small and gentle | 0.1 MB | MIT |
| [p4wn](https://github.com/douglasbagnall/p4wn) | Tiny and quick | 0.1 MB | public domain |

They run on your device, unmodified, each in its own worker. An engine is
downloaded the first time you choose it, and works offline from then on. If
one can't load, the app says so and its own engine takes over.

This app's own engine (the **Lab engine**) still decides what is legal, so a
foreign engine can suggest a move but can't put anything on the board that
isn't chess. Who teaches you is a separate choice: see
[Teacher mode](#teacher-mode).
`src/engines/catalog.js` lists the engines and their levels,
`src/engines/client.js` talks to them, and `public/engines/` holds their
files and licence texts.

Left out: **Leela Chess Zero**, whose browser build is slow and needs
multi-threading headers that GitHub Pages can't send, and
**Fairy-Stockfish**, which also needs them and is built for chess variants.

**If you publish this app**, know that the GPL and AGPL engines come with
conditions, mainly passing on their licences and source code, and that the
GPL is widely held to conflict with the terms of Apple's App Store. To leave
an engine out, delete its entry in the catalog and its folder in
`public/engines/`.

## Habit tracker

The **Habit tracker** panel watches how you actually play and keeps
score across games (stored in your browser's localStorage):

- **Habits to break** — leaving pieces hanging, ignoring threats,
  bringing the queen out early, shuffling the same piece in the opening,
  and graded mistakes/blunders.
- **Habits to build** — developing minor pieces early, answering
  threats, and matching the engine's top move.

Each row shows this game's count and your all-time total, and the panel
highlights the habit that most needs work with concrete advice. Most
habits are detected from the board alone; the graded ones need Teacher
mode's analysis. Undone moves still count — the habit happened! The
detection logic is in `src/habits.js`.

## How the engine works

The board is an 8×8 array of strings like `"wp"` (white pawn), `"bk"`
(black king), or `""` (empty). Pawns auto-promote to a queen; everything
else is here, including full check/checkmate/stalemate detection,
**castling**, and **en passant**.

Those last two need state a board can't express — has the king moved? did
a pawn *just* double-step? — so they travel in a small **context** object
alongside the board:

```js
{ rights: { wk, wq, bk, bq }, ep: { r, c } | null }
```

Every move-generating function takes it as an optional trailing argument
that defaults to "neither rule available", which is why lesson diagrams and
constructed puzzle positions behave exactly as they always did. `nextContext`
returns a fresh context after each move, so the search recurses without any
unwind logic.

### 1. Move generation

`generateMoves` produces every *pseudo-legal* move (each piece's movement
pattern). `legalMoves` then filters out moves that would leave the mover's
own king in check, by playing each move, asking `isSquareAttacked` about
the king's square, and taking the move back. `isSquareAttacked` looks
*outward from a square* along pawn/knight/king/sliding attack patterns,
which is much cheaper than generating all enemy replies.

### 2. Evaluation

`evaluate(board)` returns a single number in centipawns (100 = one pawn)
from White's perspective: positive is good for White. It sums:

- **Material** — pawn 100, knight 320, bishop 330, rook 500, queen 900.
- **Piece-square tables** — a small bonus or penalty per square, so the
  engine knows *where* pieces belong, not just what they're worth:
  knights love the center, advanced pawns gain value. Black uses the same
  tables mirrored vertically.
- **Tapered evaluation** — a king wants opposite things in the opening and
  the endgame: hidden on g1 while the queens are on, marching to the centre
  once they're off. So there are two sets of tables, blended by how much
  material is left. Without this the engine shuffles its king in the corner
  while your pawn queens — it is the difference between an opponent that can
  play an endgame and one that can't.

### 3. Minimax with alpha-beta pruning

`search` plays out every line to a fixed depth assuming both sides choose
their best move: White picks the maximum score, Black the minimum
(minimax). Alpha-beta pruning makes this affordable: `alpha` tracks the
best score White is already guaranteed and `beta` the best for Black, and
as soon as a branch is proven irrelevant to best play (`alpha >= beta`)
its remaining siblings are skipped. Trying **captures first** (ordered by
"most valuable victim, least valuable attacker") makes those cutoffs
happen much earlier. The search counts every node it examines and every
branch it prunes — those are the numbers in the telemetry panel.

### 4. Quiescence search

Stopping abruptly at depth 0 causes the *horizon effect*: the engine plays
queen-takes-pawn on the last ply and never sees the recapture just beyond
its horizon. So at depth 0, `quiescence` keeps searching **capture moves
only** until the position is quiet, then trusts the static evaluation. The
side to move may also "stand pat" — decline all captures and keep the
current score — since capturing is never mandatory. This is what lets the
engine search 5–6 plies without blundering pieces at the edge of its
sight.

### 5. Choosing a move

`bestMove(board, color, depth)` searches every root move with a full
window so each candidate gets an exact score, then returns the best move,
its score, the node/prune counters, and the ranked candidate list the UI
shows in the "Why this move?" panel. The strength slider simply changes
the search depth (1–6): each extra ply makes the engine noticeably
stronger and slower. The search runs in a Web Worker so the page never
freezes while it thinks.

## Tests

`npm test` runs the unit suites in `tests/` — the engine (20 legal opening
moves, Fool's Mate, quiescence, castling, en passant, underpromotion), the
coach, review, draw rules, premoves, openings, the share card, and the online
protocol, including hostile and malformed messages from the other device. The
outside engines are run for real, and every move they suggest has to be legal.

`npm run test:browser` runs the headless-Chromium suites in `tests/browser/`
against `npm run preview`: every mode, end to end. The online suite starts
its own matchmaking server and plays a real game between two separate browser
contexts — including one player vanishing mid-game and coming back to a board
that has caught up. The installable-app suite cuts the network and checks the
engine still plays. See `tests/browser/README.md`.
