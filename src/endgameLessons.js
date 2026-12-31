/**
 * endgameLessons.js — the endings worth knowing by heart.
 *
 * Few pieces, exact play: here there is usually one right method, and knowing
 * it is the difference between a win and a draw. "Play the full game" gives
 * you the ending to win (or hold) by yourself, against an engine that fights.
 *
 * Checked with Stockfish when written; replayed by tests/strategyLessons.test.js.
 */
import { fromPosition, step } from "./lessonKit.js";

const endgame = (fen, lesson) =>
  fromPosition(fen, {
    tactic: "Endgame",
    miss: "Other moves may work too, but this lesson shows one clean method. Try again, or press Hint.",
    ...lesson,
  });

export const ENDGAME_LESSONS = [
  endgame("8/8/6k1/R7/8/8/8/1R4K1 w - - 0 1", {
    id: "ladder-mate",
    title: "Endgame: the ladder mate",
    intro:
      "Two rooks don't even need their king. One rook builds a wall, the other gives check, and they take turns. The a5-rook already stops the king from going down.",
    steps: [
      step("b1b6", "g6f7", {
        task: "Check on the next rank up.",
        explain: "Rb6+. The king can only go up: the rook on a5 guards the rank below.",
        hint: "The b-rook goes to b6.",
      }),
      step("a5a7", "f7e8", {
        task: "Now the other rook climbs past it.",
        explain: "Ra7+. One more step up the ladder. The king is on the last rank.",
        hint: "The a-rook goes to a7.",
      }),
      step("b6b8", null, {
        task: "Checkmate.",
        explain: "Rb8#. The rook on a7 guards the rank the king would need to escape.",
        hint: "The b-rook goes to b8.",
      }),
    ],
    endsInMate: true,
    outro: "If the king comes close to your rooks, slide them to the far side of the board and continue.",
    goal: "Mate with two rooks. You won't need your king.",
    game: { fen: "8/8/8/4k3/8/8/8/R3K2R w - - 0 1" },
  }),

  endgame("3k4/8/8/8/4K3/8/1Q6/8 w - - 0 1", {
    id: "queen-mate",
    title: "Endgame: the queen mate",
    intro:
      "The most common ending of all: you've just made a queen. The queen shuts the king in at the edge, and your own king comes up to help. The danger is stalemate, so never take the last square away without giving check.",
    steps: [
      step("b2b7", "d8e8", {
        task: "Shut the king in on the last rank.",
        explain: "Qb7. The king can only move along the edge now. Leave the queen here.",
        hint: "The queen goes to the seventh rank, on b7.",
        traps: { b2g7: "That works just as well, on the other side. For this lesson, use b7." },
      }),
      step("e4e5", "e8d8", {
        task: "The queen has done her part. Bring your king.",
        explain: "Ke5. Don't chase with checks. Just walk closer.",
        hint: "The king goes straight up to e5.",
      }),
      step("e5d6", "d8e8", {
        task: "Stand right in front of the enemy king.",
        explain: "Kd6. Your king covers the squares in front of Black's king. Everything is ready.",
        hint: "The king goes to d6.",
      }),
      step("b7e7", null, {
        task: "Checkmate, protected by your king.",
        explain: "Qe7#. The queen stands right next to the king, and your king protects her.",
        hint: "The queen goes to e7.",
      }),
    ],
    endsInMate: true,
    outro: "Shut the king in, walk your king up, mate. And before every quiet move, check that Black still has a legal move.",
    goal: "Mate with king and queen, and don't let it be stalemate.",
    game: { fen: "8/8/8/3k4/8/8/8/Q3K3 w - - 0 1" },
  }),

  endgame("8/8/4k3/8/8/4PK2/8/8 w - - 0 1", {
    id: "opposition",
    title: "Endgame: the opposition",
    intro:
      "Two kings facing each other with one square between them: whoever has to move must give way. That's called the opposition. Here exactly one move wins. Every other move is only a draw.",
    steps: [
      step("f3e4", "e6d6", {
        task: "Put your king opposite Black's, with one square between them.",
        explain: "Ke4! It's Black's move, so Black's king has to step aside.",
        hint: "The king goes to e4, facing the king on e6.",
        miss: "That's only a draw. Black's king gets in front of your pawn. Face the king, one square apart.",
        only: true,
      }),
      step("e4f5", "d6e7", {
        task: "Black stepped to one side. Go past on the other.",
        explain: "Kf5. You gain ground every time Black gives way.",
        hint: "The king goes to f5.",
      }),
      step("f5e5", "e7d7", {
        task: "Take the opposition again. Once more, only one move wins.",
        explain: "Ke5. Same thing, one rank higher.",
        hint: "Face the king again, on e5.",
        only: true,
      }),
      step("e5f6", "d7e8", {
        task: "And go past again.",
        explain:
          "Kf6. Your king is on the sixth rank, well ahead of its pawn. Now the pawn can come up, and nothing stops it.",
        hint: "The king goes to f6.",
      }),
    ],
    outro: "The king goes first, the pawn follows. If you push the pawn too early, Black's king gets in front of it and the win is gone.",
    goal: "Win with king and pawn. Lead with your king.",
    game: { fen: "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1" },
  }),

  endgame("3K4/3P2k1/8/8/8/8/2r5/5R2 w - - 0 1", {
    id: "lucena",
    title: "Endgame: the Lucena position",
    intro:
      "The most important win in rook endings. Your pawn is one step from queening, but your own king is in the way, and when it comes out Black's rook gives check after check. The answer is to build a bridge.",
    miss: "There can be other ways, but learn the bridge: it works every time. Try again, or press Hint.",
    steps: [
      step("f1f4", "c2c1", {
        task: "First put your rook on the fourth rank. You'll see why at the end.",
        explain: "Rf4! It looks strange now, but this rook is the bridge.",
        hint: "The rook goes to f4.",
      }),
      step("d8e7", "c1e1", {
        task: "Bring your king out.",
        explain: "Ke7. The checks begin.",
        hint: "The king comes out to e7.",
      }),
      step("e7d6", "e1d1", {
        task: "Walk towards your rook, and keep the pawn protected.",
        explain: "Kd6. Another check.",
        hint: "The king goes to d6.",
      }),
      step("d6e6", "d1e1", {
        task: "Step off the file, still protecting the pawn.",
        explain: "Ke6. And another.",
        hint: "The king goes to e6.",
      }),
      step("e6d5", "e1d1", {
        task: "Come one step closer to your rook's rank.",
        explain: "Kd5. Black gives one more check.",
        hint: "The king goes to d5.",
      }),
      step("f4d4", null, {
        task: "Now use the bridge.",
        explain: "Rd4! The rook blocks the check and is protected by the king. Nothing stops the pawn now.",
        hint: "The rook slides across to d4.",
      }),
    ],
    outro: "Rook to the fourth rank, king out, walk down, block. If you reach this position in a game, you've won.",
    goal: "Build the bridge and queen the pawn.",
  }),

  endgame("8/r4pkp/6p1/P7/8/5P2/1R3KPP/8 w - - 0 1", {
    id: "rook-behind-pawn",
    title: "Endgame: rooks belong behind passed pawns",
    intro:
      "You have a passed a-pawn and Black attacks it. Where should your rook protect it from? The side makes your rook passive. Behind is best: every step the pawn takes gives your rook more room.",
    steps: [
      step("b2a2", "g7f6", {
        task: "Protect the pawn from behind.",
        explain: "Ra2. Black's rook is stuck in front of the pawn, with less room each time it moves.",
        hint: "The rook goes to a2.",
      }),
      step("a5a6", "f6e5", {
        task: "Push it.",
        explain: "a6. Black's rook can hardly move now. Black's king has to come over to help.",
        hint: "The a-pawn goes one step.",
      }),
      step("f2e3", "e5d5", {
        task: "Your rook works without any help. So use your king.",
        explain: "Ke3. The kings come to the centre.",
        hint: "The king goes to e3.",
      }),
      step("e3d3", "d5c5", {
        task: "Keep Black's king from getting comfortable.",
        explain:
          "Kd3. If Black's king goes to win the a-pawn, yours goes to the kingside and takes everything there.",
        hint: "The king goes to d3.",
      }),
    ],
    outro: "The same rule works in defence: put your rook behind the enemy's passed pawn too.",
    goal: "Use the a-pawn to tie Black down, then win on the kingside.",
  }),

  endgame("8/5ppk/7p/1p6/1P6/7P/4KPP1/8 w - - 0 1", {
    id: "active-king",
    title: "Endgame: wake up your king",
    intro:
      "All game long you hide the king. In the endgame that's over: with the queens gone, it's a strong piece. The pawns are equal here, and the faster king wins.",
    steps: [
      step(["e2d3"], "h7g6", {
        task: "Head for the b5-pawn. Take the shortest way.",
        explain: "Kd3. A king moves diagonally as fast as straight.",
        hint: "Diagonally up, to d3.",
      }),
      step("d3d4", "g6f6", {
        task: "Keep walking.",
        explain: "Kd4. Your king is in the middle of the board, and Black's is still on its way.",
        hint: "The king goes to d4.",
      }),
      step("d4c5", "f6e6", {
        task: "Attack the pawn.",
        explain: "Kc5. Nothing can protect it.",
        hint: "The king goes to c5.",
      }),
      step("c5b5", "e6d6", {
        task: "Take it.",
        explain: "Kxb5. A pawn up, and your b-pawn is free to run.",
        hint: "Take on b5.",
      }),
    ],
    outro: "When the queens come off, ask at once: how does my king get to the centre?",
    goal: "Bring the king to b5, then queen your b-pawn.",
  }),

  endgame("8/8/3k2p1/7p/P3K2P/6P1/8/8 w - - 0 1", {
    id: "outside-passed-pawn",
    title: "Endgame: the outside passed pawn",
    intro:
      "Your a-pawn is far away from everything else. You don't need to queen it. It's bait: while Black's king goes to catch it, your king eats the pawns on the other side.",
    steps: [
      step("a4a5", "d6c5", {
        task: "Send the pawn away from the action.",
        explain: "a5. Black's king has to go after it, or it queens.",
        hint: "Push the a-pawn.",
      }),
      step("e4f4", "c5b5", {
        task: "Don't protect it. Go the other way.",
        explain: "Kf4. Black's king is leaving, and nobody is left to guard g6 and h5.",
        hint: "The king goes to f4.",
      }),
      step("f4g5", "b5a5", {
        task: "Attack both pawns.",
        explain: "Kg5. Black wins the a-pawn, which is exactly what you wanted.",
        hint: "The king goes to g5.",
      }),
      step("g5g6", "a5b5", {
        task: "Eat.",
        explain: "Kxg6. Now the last one.",
        hint: "Take on g6.",
      }),
      step("g6h5", null, {
        task: "Take the last pawn.",
        explain: "Kxh5. Two pawns up, and Black's king is five files away.",
        hint: "Take on h5.",
      }),
    ],
    outro: "In a pawn ending, a passed pawn far from the kings is often worth more than an extra pawn close to them.",
    goal: "Use the a-pawn as bait, take the kingside pawns, and queen.",
  }),

  endgame("6k1/ppp5/8/PPP5/8/8/8/6K1 w - - 0 1", {
    id: "breakthrough",
    title: "Endgame: the pawn breakthrough",
    intro:
      "Three pawns against three, and none of them is passed. Your pawns are further forward, though, and both kings are too far away to matter. Give up two pawns to queen the third.",
    miss: "Now Black's pawns hold. The breakthrough works only with the right pawn at the right moment.",
    steps: [
      step("b5b6", "c7b6", {
        task: "Start with the pawn in the middle.",
        explain: "b6! If Black takes with the c-pawn, you push the a-pawn. If Black takes with the a-pawn, you push the c-pawn.",
        hint: "The b-pawn goes to b6.",
      }),
      step("a5a6", "b7a6", {
        task: "Black took with the c-pawn. Pull the b7-pawn away.",
        explain: "a6! That pawn was the only one that could stop your c-pawn.",
        hint: "The a-pawn goes to a6.",
      }),
      step("c5c6", "g8f7", {
        task: "The road is open.",
        explain: "c6. Two pawns gone, and no pawn can catch the third.",
        hint: "The c-pawn runs.",
      }),
      step("c6c7", "f7e7", {
        task: "Keep running.",
        explain: "c7. Black's king is one step too late.",
        hint: "Push.",
      }),
      step("c7c8", null, {
        task: "Make a queen.",
        explain: "c8=Q. You gave two pawns for a queen.",
        hint: "One more push.",
      }),
    ],
    outro: "It works against you as well: if the enemy pawns are far advanced, keep your king near.",
    goal: "Break through, queen, and win the game.",
  }),

  endgame("4Q3/8/8/8/7K/8/2kp4/8 w - - 0 1", {
    id: "queen-vs-pawn",
    title: "Endgame: queen against a pawn on the seventh",
    intro:
      "Black is one step from queening and your king is far away. You still win. Check until Black's king has to stand in front of its own pawn. That gives your king one free step. Then do it again.",
    steps: [
      step("e8e4", "c2c1", {
        task: "Come closer with a check.",
        explain: "Qe4+. Every check brings the queen nearer.",
        hint: "The queen goes to e4.",
      }),
      step("e4c4", "c1b2", {
        task: "Check again, and closer still.",
        explain: "Qc4+. Black's king has to stay close to its pawn.",
        hint: "The queen goes to c4.",
      }),
      step("c4d3", "b2c1", {
        task: "Attack the pawn.",
        explain: "Qd3. Black has to go back and protect it.",
        hint: "The queen goes to d3.",
      }),
      step("d3c3", "c1d1", {
        task: "This is the key check.",
        explain: "Qc3+! The king has to stand in front of its own pawn, or it loses the pawn. So the pawn is blocked for one move.",
        hint: "The queen goes to c3.",
      }),
      step("h4g3", "d1e2", {
        task: "Use the free move: bring your king one step closer.",
        explain: "Kg3. Now repeat: check, check, force the king onto d1, and take another step.",
        hint: "The king comes closer, to g3.",
      }),
    ],
    outro:
      "This works against a pawn in the centre or on a knight's file. Against a rook's pawn or a bishop's pawn it can be a draw, because the king gets out by stalemate.",
    goal: "Repeat the method until your king arrives, then win the pawn and mate.",
  }),

  endgame("8/8/8/8/pk6/8/3K4/8 w - - 0 1", {
    id: "rook-pawn-draw",
    title: "Endgame: the rook's pawn draw",
    intro:
      "This time you're the one who is losing. Black has an extra pawn, but it's on the edge of the board. If your king reaches the corner in front of it, the game is a draw, however well Black plays.",
    steps: [
      step("d2c1", "b4b3", {
        task: "Run to the corner.",
        explain: "Kc1. You don't have to catch the pawn. You only have to get in front of it.",
        hint: "Towards a1: the king goes to c1.",
        traps: {
          d2c2: "That holds as well. But the corner is what matters, so go straight there: c1, then b1.",
          d2d3: "That's the wrong way. The pawn runs, and your king never gets back in front of it.",
        },
      }),
      step("c1b1", "a4a3", {
        task: "Keep going.",
        explain: "Kb1. Black can't push you out, because there's no room on the other side of an edge pawn.",
        hint: "The king goes to b1.",
      }),
      step("b1a1", "a3a2", {
        task: "Into the corner.",
        explain:
          "Ka1. Black pushed, and it's stalemate: you have no legal move and you aren't in check. Draw. If Black doesn't push, you just go back and forth between a1 and b1.",
        hint: "The king goes to a1.",
        traps: {
          b1c1: "Then ...a2 shuts you out of the corner, and the pawn queens.",
        },
      }),
    ],
    outro: "So a rook's pawn is worth less than the others. Remember it from both sides.",
    goal: "Get to the corner and hold the draw.",
    game: { fen: "8/8/8/p7/1k6/8/8/3K4 w - - 0 1", aim: "draw" },
  }),
];
