/**
 * rulesLessons.js — the rules of chess, as lessons for Learn mode.
 *
 * Same shape as the drills in drills.js, with two additions:
 *
 *   - a step may bring its own `position` (and `context`), so one lesson can
 *     show several unrelated examples;
 *   - a step may ask a question instead of wanting a move: `choices`, the
 *     index of the right `answer`, and what to say about a `wrong` one.
 *
 * A lesson on the rules that gets a rule wrong is worse than none, so every
 * question carries a `claim` — "this move is illegal", "this is stalemate" —
 * and tests/rulesLessons.test.js puts each one to the engine. Steps marked
 * `every` promise that the accepted moves are *all* the legal ones (or, for
 * "mates", all the mating ones), and that is checked too.
 *
 * `reveal` draws arrows once a step is answered: red for an attack.
 */

import { initialBoard, initialContext } from "./engine.js";
import { pos, rc, mv } from "./drills.js";

const red = (from, to) => ({ from: rc(from), to: rc(to), color: "red" });
const YES_NO = ["Yes", "No"];

/** Castling rights for White only: the lessons' black kings aren't at home. */
const whiteCanCastle = () => ({
  ...initialContext(),
  rights: { wk: true, wq: true, bk: false, bq: false },
});

/** A lesson starts from its first step's position. */
const lesson = (l) => ({
  tactic: "Rules",
  position: l.steps[0].position,
  context: l.steps[0].context,
  ...l,
});

const ENDINGS = [
  "Checkmate: the game is over",
  "Stalemate: the game is a draw",
  "Just check: Black plays on",
];

export const RULES_LESSONS = [
  lesson({
    id: "rules-goal",
    title: "The goal: checkmate",
    intro:
      "White moves first, then the players take turns, one move each. You can't skip a turn. You win by checkmate: attacking the enemy king so that it has no way out.",
    steps: [
      {
        position: pos({ h8: "bk", g6: "wk", b7: "wq" }),
        task: "Black's king is trapped in the corner. Attack it with your queen so that it can't escape.",
        accept: [mv("b7", "b8"), mv("b7", "g7"), mv("b7", "h7"), mv("b7", "a8"), mv("b7", "c8")],
        every: "mates",
        miss: "That's a legal move, but it doesn't attack the king. Aim the queen at h8, along the top row or from right beside the king.",
        explain:
          "Checkmate, you win! The king is attacked, every square around it is covered, and nothing can block or capture. The game stops here. The king itself is never taken off the board.",
        hint: { text: "From b8 the queen attacks along the whole top row.", arrow: mv("b7", "b8") },
      },
    ],
    outro: "Everything else in chess (winning pieces, attacking, defending) is a way of getting here.",
  }),

  lesson({
    id: "rules-pawn",
    title: "How the pawn moves",
    intro: "The pawn is the only piece that moves one way and captures another.",
    steps: [
      {
        position: pos({ e2: "wp", g1: "wk", g8: "bk" }),
        task: "On its first move a pawn may go two squares instead of one. Push it two squares.",
        accept: [mv("e2", "e4")],
        miss: "That's legal too. This time, push the pawn from e2 to e4.",
        explain: "From now on this pawn moves one square at a time. Pawns never move backwards.",
        hint: { text: "From e2 to e4.", arrow: mv("e2", "e4") },
      },
      {
        position: pos({ e4: "wp", e5: "bp", d5: "bn", g1: "wk", g8: "bk" }),
        task: "The pawn is blocked by the one in front of it. But it can capture. Take the piece it attacks.",
        accept: [mv("e4", "d5")],
        miss: "That's a legal move, but the pawn has something to take.",
        explain:
          "Pawns capture one square diagonally forward. The pawn on e5 was never in danger from yours: a piece straight ahead only blocks.",
        hint: { text: "Pawns take diagonally: look at d5.", arrow: mv("e4", "d5") },
      },
    ],
    outro: "Pawns have two more special moves, en passant and promotion. Each has its own lesson below.",
  }),

  lesson({
    id: "rules-knight",
    title: "How the knight moves",
    intro: "The knight moves in an L: two squares one way, then one to the side. It's the only piece that jumps.",
    steps: [
      {
        position: initialBoard(),
        context: initialContext(),
        task: "At the start of a game, everything behind the pawns is boxed in except the knights. Jump one out.",
        accept: [mv("g1", "f3"), mv("b1", "c3"), mv("g1", "h3"), mv("b1", "a3")],
        miss: "Pawns can move here too, but this one is about knights. Pick b1 or g1.",
        explain: "It jumped straight over the pawns. Knights don't care what's in between.",
        hint: { text: "The knight on g1 can jump to f3.", arrow: mv("g1", "f3") },
      },
      {
        position: pos({ e4: "wn", d5: "bp", e5: "bp", f5: "bp", f6: "br", g1: "wk", h8: "bk" }),
        task: "Your knight is surrounded by pawns, and a rook stands an L away. Take the rook.",
        accept: [mv("e4", "f6")],
        miss: "Legal, but the rook is worth more. Two squares up, one across.",
        explain: "A rook for free, right through a wall of pawns.",
        hint: { text: "Two up and one to the right is f6.", arrow: mv("e4", "f6") },
      },
    ],
  }),

  lesson({
    id: "rules-lines",
    title: "Bishop, rook and queen",
    intro: "These three slide as far as they like, until something is in the way.",
    steps: [
      {
        position: pos({ c1: "wb", h6: "bn", g1: "wk", e8: "bk" }),
        task: "A bishop moves diagonally, any distance. Take the knight.",
        accept: [mv("c1", "h6")],
        miss: "Legal, but the knight is there for the taking, at the end of the diagonal.",
        explain: "Because it only moves diagonally, a bishop stays on the same colour of square all game.",
        hint: { text: "Follow the diagonal from c1 all the way to h6.", arrow: mv("c1", "h6") },
      },
      {
        position: pos({ a1: "wr", a6: "bn", a8: "bb", g1: "wk", g8: "bk" }),
        task: "A rook moves in straight lines. Two black pieces stand on its column. Take the one it can reach.",
        accept: [mv("a1", "a6")],
        miss: "Legal, but there's a piece to win further up the column.",
        explain:
          "The bishop on a8 was out of reach: a piece that slides stops at the first thing it meets. It can take an enemy piece, but not pass it.",
        hint: { text: "The knight on a6 is first in line.", arrow: mv("a1", "a6") },
      },
      {
        position: pos({ d1: "wq", d7: "bn", h5: "br", g1: "wk", e8: "bk" }),
        task: "The queen moves like a rook and a bishop combined. She attacks two pieces here. Take the one nobody protects.",
        accept: [mv("d1", "h5")],
        traps: [
          {
            to: rc("d7"),
            text: "You can, but Black's king protects that knight and would take your queen. Look for the other one.",
          },
        ],
        miss: "Legal, but the queen can win a piece here.",
        explain: "The rook had no protector, so it was free. The queen is the strongest piece, so check who guards a piece before she takes it.",
        hint: { text: "Look along the diagonal from d1.", arrow: mv("d1", "h5") },
      },
    ],
    outro: "Rough values: pawn 1, knight 3, bishop 3, rook 5, queen 9. The king has no price, because losing it loses the game.",
  }),

  lesson({
    id: "rules-king",
    title: "The king, and what it can't take",
    intro:
      "The king moves one square in any direction, with one big limit: it may never step onto a square the enemy attacks.",
    steps: [
      {
        position: pos({ e4: "wk", d5: "bn", f5: "bn", g6: "bp", h7: "bk" }),
        task: "Your king is next to two knights. One is protected, the other isn't. Take the one that's allowed.",
        accept: [mv("e4", "d5")],
        miss: "That square is safe, but one of the knights is free.",
        explain:
          "The pawn on g6 protects f5, so your king can't take that knight. This limit is only for the king. Any other piece may take a protected piece, even if it's a bad trade.",
        reveal: [red("g6", "f5")],
        hint: { text: "Nothing protects the knight on d5.", arrow: mv("e4", "d5") },
      },
      {
        position: pos({ e4: "wk", e6: "bk", a2: "wp" }),
        task: "The square e5 is empty, and it's right between the two kings. Can your king go there?",
        choices: YES_NO,
        answer: 1,
        claim: { illegal: mv("e4", "e5") },
        wrong: "Think about which squares Black's king attacks.",
        explain:
          "Two kings can never stand next to each other. Each would be stepping onto a square the other one attacks.",
        reveal: [red("e6", "e5")],
      },
    ],
  }),

  lesson({
    id: "rules-check",
    title: "Check: the three ways out",
    intro:
      "Check means a king is under attack. You must end it with your very next move, and there are only three ways: move the king, block the attack, or capture the attacker.",
    steps: [
      {
        position: pos({ e1: "wk", e8: "br", g8: "bk", a2: "wp" }),
        task: "The rook on e8 checks your king. Way one: move the king out of the attack.",
        accept: [mv("e1", "d1"), mv("e1", "f1"), mv("e1", "d2"), mv("e1", "f2")],
        every: "legal",
        explain: "Any square off the e-column works. Moving to e2 would leave the king in the rook's line, so that isn't allowed.",
        hint: { text: "Step off the e-column, for example to d1.", arrow: mv("e1", "d1") },
      },
      {
        position: pos({ g1: "wk", f2: "wp", g2: "wp", h2: "wp", a1: "br", e3: "wb", g8: "bk" }),
        task: "Now the king has nowhere to go. Way two: put a piece between the rook and your king.",
        accept: [mv("e3", "c1")],
        every: "legal",
        explain: "The bishop stands in the way, so the king is no longer attacked. It was your only legal move.",
        hint: { text: "The bishop can reach c1.", arrow: mv("e3", "c1") },
      },
      {
        position: pos({ g1: "wk", f2: "wp", g2: "wp", h2: "wp", e1: "br", f3: "wn", g8: "bk" }),
        task: "Way three: capture the piece giving check.",
        accept: [mv("f3", "e1")],
        every: "legal",
        explain: "No attacker, no check. If none of the three ways works, it's checkmate.",
        hint: { text: "Your knight attacks e1.", arrow: mv("f3", "e1") },
      },
    ],
    outro: "One catch: a knight's check can't be blocked, because knights jump. You have to move the king or take the knight.",
  }),

  lesson({
    id: "rules-in-check",
    title: "In check: what you can't do",
    intro:
      "While you're in check, every other plan has to wait. A move that doesn't end the check isn't just bad, it's illegal.",
    steps: [
      {
        position: pos({ e1: "wk", a1: "wr", a7: "bq", e8: "br", g8: "bk" }),
        task: "The rook on e8 checks your king. Your rook on a1 could take Black's queen on a7. Are you allowed to?",
        choices: YES_NO,
        answer: 1,
        claim: { illegal: mv("a1", "a7") },
        wrong: "Imagine you took it. Would your king still be attacked by the rook on e8?",
        explain:
          "Your king would still be attacked, so you can't. In check, no enemy piece can be captured unless taking it ends the check.",
        reveal: [red("e8", "e1")],
      },
      {
        task: "So the queen has to wait. Get out of check first.",
        accept: [mv("e1", "d1"), mv("e1", "d2"), mv("e1", "f1")],
        every: "legal",
        reply: mv("a7", "b8"),
        explain:
          "And now Black used the time to move the queen to safety. That's why a check is so useful: the other side has to drop everything.",
        hint: { text: "The king has to step off the e-column.", arrow: mv("e1", "d1") },
      },
      {
        position: pos({ e1: "wk", a7: "wr", e7: "bq", g8: "bk" }),
        task: "This time the queen herself gives the check. What's your best move?",
        accept: [mv("a7", "e7")],
        miss: "That gets out of check, but look at your rook: it can take the queen.",
        explain: "Allowed, because capturing the piece that gives check ends the check.",
        hint: { text: "Your rook is on the same row as the queen.", arrow: mv("a7", "e7") },
      },
      {
        position: pos({ e1: "wk", d3: "wr", e8: "br", g8: "bk" }),
        task: "You're in check again. Your rook could go to g3 and check Black's king right back. Is that allowed?",
        choices: YES_NO,
        answer: 1,
        claim: { illegal: mv("d3", "g3") },
        wrong: "Whose king was attacked first, and does this move help it?",
        explain:
          "You can't answer a check with a check of your own, unless the same move also ends the attack on your king. Putting the rook on e3 to block would be fine.",
        reveal: [red("e8", "e1")],
      },
    ],
  }),

  lesson({
    id: "rules-pin",
    title: "Pinned: the piece that can't leave",
    intro:
      "You may never make a move that exposes your own king to attack. So a piece standing between your king and an attacker is stuck. That's called a pin.",
    steps: [
      {
        position: pos({ e1: "wk", e3: "wn", e8: "br", d5: "bq", g8: "bk" }),
        task: "You're not in check. Your knight on e3 attacks Black's queen on d5. Can it take her?",
        choices: YES_NO,
        answer: 1,
        claim: { illegal: mv("e3", "d5") },
        wrong: "Look at what's behind the knight, and what's in front of it on the e-column.",
        explain: "If the knight leaves, the rook on e8 attacks your king. So the knight can't move at all.",
        reveal: [red("e8", "e3")],
      },
      {
        position: pos({ e1: "wk", e3: "wr", e8: "br", g7: "bk" }),
        task: "Now a rook is pinned. It can't leave the e-column, but it can move along it. Find the best square.",
        accept: [mv("e3", "e8")],
        miss: "That's legal. But you can do better: the piece that pins you is on the same column.",
        explain: "A pinned piece may still move along the line of the pin, even to capture the piece pinning it.",
        hint: { text: "Follow the column up to e8.", arrow: mv("e3", "e8") },
      },
      {
        position: pos({ c3: "wk", e1: "wr", e6: "bn", e8: "bk" }),
        task: "Your rook pins Black's knight on e6 to its king, so the knight can't move. It attacks d4. Can your king go to d4?",
        choices: YES_NO,
        answer: 1,
        claim: { illegal: mv("c3", "d4") },
        wrong: "It's surprising, but a pinned piece doesn't lose its power completely.",
        explain: "A pinned piece still attacks its squares, so your king has to stay away from them. It can also still give check.",
        reveal: [red("e6", "d4")],
      },
    ],
  }),

  lesson({
    id: "rules-double",
    title: "Double check: the king must move",
    intro: "Sometimes two pieces give check at the same time. Then two of the three ways out are gone.",
    steps: [
      {
        position: pos({ e1: "wk", g2: "wp", e8: "br", f3: "bn", g8: "bk" }),
        task: "The rook and the knight both attack your king. Your pawn could take the knight, but would that be enough? Get out of check.",
        accept: [mv("e1", "d1"), mv("e1", "f1"), mv("e1", "f2")],
        every: "legal",
        explain:
          "Only the king could move. Take one attacker, or block it, and the other one still has your king.",
        reveal: [red("e8", "e1"), red("f3", "e1")],
        hint: { text: "Find a square that neither the rook nor the knight attacks, such as f2.", arrow: mv("e1", "f2") },
      },
    ],
  }),

  lesson({
    id: "rules-endings",
    title: "Checkmate, stalemate or just check?",
    intro:
      "Two questions settle it. Is the king attacked? And is there any legal move? No legal move and attacked is checkmate. No legal move and not attacked is stalemate, and that's a draw.",
    steps: [
      {
        position: pos({ g8: "bk", f7: "bp", g7: "bp", h7: "bp", e8: "wr", g1: "wk" }),
        task: "It's Black's turn. What is this?",
        choices: ENDINGS,
        answer: 0,
        claim: { status: "checkmate" },
        wrong: "Is Black's king attacked? Can it move, or can anything block or take the rook?",
        explain: "The rook attacks the king, and its own pawns stop it from escaping.",
        reveal: [red("e8", "g8")],
      },
      {
        position: pos({ h8: "bk", g6: "wq", e5: "wk" }),
        task: "It's Black's turn. White is a whole queen ahead. What is this?",
        choices: ENDINGS,
        answer: 1,
        claim: { status: "stalemate" },
        wrong: "Look closely: is anything attacking the king on h8 right now?",
        explain:
          "Nothing attacks the king, but every square it could go to is covered and Black has no other piece to move. The game is a draw, even though White is far ahead.",
      },
      {
        position: pos({ g8: "bk", f7: "bp", g7: "bp", h6: "bp", e8: "wr", g1: "wk" }),
        task: "It's Black's turn. What is this?",
        choices: ENDINGS,
        answer: 2,
        claim: { status: "check" },
        wrong: "Compare this with the first one. One of the pawns has moved.",
        explain: "The h-pawn has moved up, so the king can slip out to h7. That one little pawn move saves the game.",
      },
      {
        position: pos({ h8: "bk", f7: "wk", g1: "wq" }),
        task: "Your turn. Finish the game, and don't stalemate!",
        accept: [mv("g1", "g7"), mv("g1", "g8"), mv("g1", "h1"), mv("g1", "h2")],
        every: "mates",
        traps: [
          {
            ...mv("g1", "g6"), // the queen: the king can step there too, harmlessly
            text: "Careful! That's stalemate: the king has no squares left but isn't attacked. You'd throw away the win.",
            claim: { status: "stalemate" },
          },
        ],
        miss: "That's legal, but it isn't checkmate. Attack the king while your own king covers its escape.",
        explain: "Checkmate. When you're far ahead, always check that the other side still has a legal move before you play a quiet one.",
        hint: { text: "Your king guards the queen on g7.", arrow: mv("g1", "g7") },
      },
    ],
  }),

  lesson({
    id: "rules-castling",
    title: "Castling: when it's allowed",
    intro:
      "Once per game, king and rook may move together. The king goes two squares towards the rook, and the rook hops to its other side. It's allowed only if neither has moved yet and nothing stands between them.",
    steps: [
      {
        position: pos({ e1: "wk", a1: "wr", h1: "wr", f2: "wp", g2: "wp", h2: "wp", a7: "bp", e8: "bk" }),
        context: whiteCanCastle(),
        task: "Castle, on either side. Click the king, then the square two steps over.",
        accept: [mv("e1", "g1"), mv("e1", "c1")],
        miss: "That's legal, but once the king or a rook has moved, castling with it is gone for good. Castle first.",
        explain: "Two pieces in one move, and the king is tucked away safely.",
        hint: { text: "King from e1 to g1. The rook comes along by itself.", arrow: mv("e1", "g1") },
      },
      {
        position: pos({ e1: "wk", h1: "wr", g2: "wp", h2: "wp", f8: "br", c8: "bk" }),
        context: whiteCanCastle(),
        task: "Black's rook looks all the way down the f-column. Can you castle here?",
        choices: YES_NO,
        answer: 1,
        claim: { illegal: mv("e1", "g1") },
        wrong: "Which square does the king pass over on its way to g1?",
        explain: "The king would pass over f1, which the rook attacks. You can't castle through an attacked square, or onto one.",
        reveal: [red("f8", "f1")],
      },
      {
        position: pos({ e1: "wk", h1: "wr", f2: "wp", g2: "wp", h2: "wp", e8: "br", c8: "bk" }),
        context: whiteCanCastle(),
        task: "The rook on e8 checks your king. Can you castle to get away?",
        choices: YES_NO,
        answer: 1,
        claim: { illegal: mv("e1", "g1") },
        wrong: "It would be a neat escape. But castling has a rule about this.",
        explain:
          "You can't castle out of check. If you deal with the check without moving the king or that rook, you can still castle later.",
        reveal: [red("e8", "e1")],
      },
      {
        position: pos({ e1: "wk", h1: "wr", f2: "wp", g2: "wp", h8: "br", c8: "bk" }),
        context: whiteCanCastle(),
        task: "Now Black attacks your rook on h1, not your king. Can you castle?",
        choices: YES_NO,
        answer: 0,
        claim: { legal: mv("e1", "g1") },
        wrong: "The rules about attacked squares are only about the king.",
        explain: "It doesn't matter if the rook is attacked. Only the squares the king starts on, passes over and lands on have to be safe.",
        reveal: [red("h8", "h1")],
      },
    ],
  }),

  lesson({
    id: "rules-promotion",
    title: "Promotion: a pawn becomes a queen",
    intro: "A pawn that reaches the far end of the board turns into another piece on the spot.",
    steps: [
      {
        position: pos({ e7: "wp", a5: "wq", g1: "wk", h7: "bk" }),
        task: "One step to go. Push the pawn to the last row.",
        accept: [mv("e7", "e8")],
        miss: "Legal, but the pawn is one step from becoming a queen.",
        explain:
          "It became a queen, and now you have two. You may choose a queen, rook, bishop or knight, whatever you've already lost or still have. In a real game the app asks you. In lessons it picks the queen.",
        hint: { text: "Push the pawn from e7 to e8.", arrow: mv("e7", "e8") },
      },
      {
        position: pos({ b7: "wp", b8: "bn", a8: "br", g1: "wk", g7: "bk" }),
        task: "The way ahead is blocked. Promote anyway.",
        accept: [mv("b7", "a8")],
        miss: "Legal, but remember how pawns capture.",
        explain: "A pawn can promote by capturing too. You won a rook and got a new queen in one move.",
        hint: { text: "Pawns capture diagonally, and there's a rook on a8.", arrow: mv("b7", "a8") },
      },
    ],
  }),

  lesson({
    id: "rules-draws",
    title: "Draws: when nobody wins",
    intro:
      "Stalemate isn't the only draw. A game also ends level when neither side can win, when the same position keeps coming back, or when nothing happens for fifty moves. The players can also simply agree.",
    steps: [
      {
        position: pos({ e4: "wk", e5: "bp", g7: "bk" }),
        task: "Black's last pawn could become a queen one day. Take it.",
        accept: [mv("e4", "e5")],
        miss: "Legal, but the pawn is right next to your king, and nothing protects it.",
        after: "insufficient",
        explain:
          "Now only the kings are left, and a king can never checkmate a king. The game is a draw at once. The same goes for a king with just one bishop or knight against a lone king.",
        hint: { text: "The pawn on e5 isn't protected.", arrow: mv("e4", "e5") },
      },
      {
        position: pos({ g1: "wk", h5: "wq", g8: "bk", g7: "bp", a2: "br", b2: "bq" }),
        task: "You're losing badly, and Black is about to checkmate you. But you can check the king again and again. Start on e8.",
        accept: [mv("h5", "e8")],
        reply: mv("g8", "h7"),
        forced: true,
        miss: "That gives Black time to checkmate you. Keep giving check!",
        explain: "The king had only one square.",
        hint: { text: "Check from e8.", arrow: mv("h5", "e8") },
      },
      {
        task: "Now check from where you came from.",
        accept: [mv("e8", "h5")],
        reply: mv("h7", "g8"),
        forced: true,
        miss: "Keep giving check: go back to h5.",
        explain: "This is exactly the position you started with, so that's the second time it's on the board.",
        hint: { text: "Back to h5.", arrow: mv("e8", "h5") },
      },
      {
        task: "Once more: check from e8.",
        accept: [mv("h5", "e8")],
        reply: mv("g8", "h7"),
        forced: true,
        miss: "Keep giving check from e8.",
        explain: "Black still has no choice.",
        hint: { text: "Check from e8.", arrow: mv("h5", "e8") },
      },
      {
        task: "And back to h5.",
        accept: [mv("e8", "h5")],
        reply: mv("h7", "g8"),
        forced: true,
        repetition: 3,
        miss: "Keep giving check: go back to h5.",
        explain:
          "The same position for the third time: that's a draw. Checking forever like this is called perpetual check, and it saves many lost games.",
        hint: { text: "Back to h5.", arrow: mv("e8", "h5") },
      },
      {
        position: pos({ e3: "wk", a4: "wr", e6: "bk", h5: "br" }),
        task: "For fifty moves each, nobody has captured anything or moved a pawn. What happens?",
        choices: ["It's a draw", "The player with more time left wins", "They have to keep playing"],
        answer: 0,
        claim: { fiftyMoves: true },
        wrong: "There has to be some way to stop a game that isn't going anywhere.",
        explain: "Any capture or pawn move starts the count again from zero.",
      },
    ],
    outro: "In a tournament, a player has to claim the draw for repetition or fifty moves. This app ends the game for you.",
  }),

  lesson({
    id: "rules-quiz",
    title: "Quiz: do you know the rules?",
    intro: "Eight short questions about everything above. Wrong answers don't end it, but only first tries count.",
    quiz: true,
    steps: [
      {
        position: pos({ g1: "wk", f2: "wp", g3: "wp", h2: "wp", d2: "wb", a5: "bq", f3: "bn", g8: "bk" }),
        task: "Black's knight checks your king. Can your bishop take the queen on a5?",
        choices: YES_NO,
        answer: 1,
        claim: { illegal: mv("d2", "a5") },
        wrong: "You're in check. Does this end it?",
        explain: "The knight would still attack your king. In check, only moves that end the check are legal.",
        reveal: [red("f3", "g1")],
      },
      {
        position: pos({ e1: "wk", d2: "wb", b4: "bq", g8: "bk" }),
        task: "Black's queen pins your bishop to your king. Can the bishop take the queen?",
        choices: YES_NO,
        answer: 0,
        claim: { legal: mv("d2", "b4") },
        wrong: "A pinned piece can't leave the line. Would it, here?",
        explain: "The bishop stays on the line of the pin, so your king is never exposed.",
      },
      {
        position: pos({ g1: "wk", g2: "bq", b7: "bb", g8: "bk" }),
        task: "Black's queen has landed right next to your king. Can your king take her?",
        choices: YES_NO,
        answer: 1,
        claim: { illegal: mv("g1", "g2"), status: "checkmate", turn: "w" },
        wrong: "Look along the long diagonal. Is the queen protected?",
        explain: "The bishop on b7 protects her, and a king can't take a protected piece. This is checkmate.",
        reveal: [red("b7", "g2")],
      },
      {
        position: pos({ a8: "bk", b6: "wq", e4: "wk" }),
        task: "It's Black's turn, but Black has no legal move. Nothing attacks the king on a8. What's the result?",
        choices: ["White wins", "It's a draw", "Black skips a turn"],
        answer: 1,
        claim: { status: "stalemate" },
        wrong: "Is the king attacked? That makes all the difference.",
        explain: "Stalemate: no legal move, but not in check.",
      },
      {
        position: pos({ e1: "wk", a1: "wr", a2: "wp", b8: "br", g8: "bk" }),
        context: whiteCanCastle(),
        task: "You want to castle towards a1. Black's rook attacks b1, a square only your rook passes over. Is castling allowed?",
        choices: YES_NO,
        answer: 0,
        claim: { legal: mv("e1", "c1") },
        wrong: "Which squares does the king itself touch?",
        explain: "The king goes from e1 over d1 to c1, and all three are safe. The rook may pass over an attacked square.",
        reveal: [red("b8", "b1")],
      },
      {
        position: pos({ d4: "wp", d5: "bq", g1: "wk", c8: "bk" }),
        task: "Black's queen stands right in front of your pawn. Can the pawn take her?",
        choices: YES_NO,
        answer: 1,
        claim: { illegal: mv("d4", "d5") },
        wrong: "How do pawns capture?",
        explain: "Pawns only capture diagonally. A piece straight ahead blocks them.",
      },
      {
        position: pos({ e1: "wk", a3: "wp", b4: "bb", e8: "br", g8: "bk" }),
        task: "The bishop and the rook both check your king. Can your pawn get you out by taking the bishop?",
        choices: YES_NO,
        answer: 1,
        claim: { illegal: mv("a3", "b4") },
        wrong: "Count the attackers. How many would be left?",
        explain: "The rook would still attack your king. In double check, only the king can move.",
        reveal: [red("e8", "e1"), red("b4", "e1")],
      },
      {
        position: pos({ c7: "wp", d1: "wq", g1: "wk", h7: "bk" }),
        task: "You still have your queen. Can the pawn on c7 become a second one?",
        choices: YES_NO,
        answer: 0,
        claim: { legal: mv("c7", "c8") },
        wrong: "Nothing in the promotion rule mentions the pieces you already have.",
        explain: "You can have as many queens as you have pawns to promote.",
      },
    ],
  }),
];

/**
 * The order to learn them in. En passant already had a lesson of its own
 * among the drills, so the path simply passes through it.
 */
export const RULES_PATH = [
  "rules-goal",
  "rules-pawn",
  "rules-knight",
  "rules-lines",
  "rules-king",
  "rules-check",
  "rules-in-check",
  "rules-pin",
  "rules-double",
  "rules-endings",
  "rules-castling",
  "en-passant-rule",
  "rules-promotion",
  "rules-draws",
  "rules-quiz",
];

/** The rules on one page, for looking something up. */
export const RULES_AT_A_GLANCE = [
  ["Check", "Your king is attacked. End it now: move the king, block, or capture the attacker."],
  ["In check", "No other move is legal, not even winning a queen."],
  ["Double check", "Two attackers at once. Only the king can move."],
  ["Pin", "A piece shielding your king can't leave the line. It still attacks its squares."],
  ["The king", "Can't step onto an attacked square, take a protected piece, or stand next to the other king."],
  ["Checkmate", "In check with no way out. The game is over; the king is never actually taken."],
  ["Stalemate", "No legal move, but not in check. A draw."],
  ["Castling", "King and rook unmoved, nothing between them, and the king not in, through or into check."],
  ["En passant", "A pawn that just moved two squares past yours can be taken as if it had moved one. Right away or never."],
  ["Promotion", "A pawn on the last row becomes a queen, rook, bishop or knight."],
  ["Other draws", "The same position three times, fifty moves without a capture or pawn move, too few pieces to win, or by agreement."],
];
