/**
 * midgameLessons.js — plans for the middle of the game.
 *
 * Tactics win pieces; these are about what to do when there is no tactic.
 * Each lesson is one plan on a full board, the kind of position a real game
 * gives you, and "Play the full game" carries on from where it stops.
 *
 * In a quiet position several moves are often fine, so a wrong try is told it
 * doesn't belong to this plan, not that it is a mistake.
 *
 * Checked with Stockfish when written; replayed by tests/strategyLessons.test.js.
 */
import { fromMoves, fromPosition, step } from "./lessonKit.js";

const TACTIC = "Midgame";
const MISS = "That's a legal move, but it doesn't carry out this plan. Read the task again, or press Hint.";

const midgame = (fen, lesson) => fromPosition(fen, { tactic: TACTIC, miss: MISS, ...lesson });

export const MIDGAME_LESSONS = [
  midgame("2r2rk1/2q1bppp/p2p1n2/1p2p1B1/4P3/2NQ4/PPP2PPP/3R1RK1 w - - 0 1", {
    id: "outpost",
    title: "Midgame: the outpost",
    intro:
      "An outpost is a square in enemy territory where no pawn can chase your piece away. Look at d5: Black's c-pawn and e-pawn can never attack it again. Only the knight on f6 guards it.",
    steps: [
      step("g5f6", "e7f6", {
        task: "Get rid of the piece that guards d5.",
        explain:
          "Bxf6. You gave a bishop for a knight, but look what's left: Black's bishop moves on dark squares, and d5 is a light one.",
        hint: "Take the knight that covers d5.",
        traps: {
          c3d5: "Good square, wrong moment. The knight on f6 takes, and your own knight is gone. Remove the guard first.",
        },
      }),
      step("c3d5", "c7d8", {
        task: "Now move in, and attack something on the way.",
        explain:
          "Nd5! It hits the queen, and nothing can ever push it away. A knight like this is worth more than Black's bishop.",
        hint: "The knight goes to d5.",
      }),
      step("c2c3", null, {
        task: "Black's rook attacks your c-pawn. Protect it, and take d4 and b4 away from Black's pieces too.",
        explain:
          "c3. There's no rush. The knight isn't going anywhere, so you can improve the rest of your pieces around it.",
        hint: "A quiet pawn move, c2 to c3.",
      }),
    ],
    outro: "In your own games, ask which squares the enemy pawns can no longer guard. Then put a knight there.",
    goal: "Keep the knight on d5 and build your attack around it.",
  }),

  midgame("r4rk1/pp2bppp/2p1p3/8/2P5/1P2PN2/P4PPP/3R1RK1 w - - 0 1", {
    id: "seventh-rank",
    title: "Midgame: a rook on the seventh",
    intro:
      "A rook wants an open file, but the file is only the road. The destination is the seventh rank, where the enemy pawns still stand on their starting squares.",
    steps: [
      step("d1d7", "e7f6", {
        task: "You have the only open file. Go all the way in.",
        explain: "Rd7 attacks the bishop and the b7-pawn together. Black can save only one of them.",
        hint: "The rook goes to d7.",
      }),
      step("d7b7", "f8b8", {
        task: "Collect what couldn't be saved.",
        explain: "Rxb7. A pawn up, and your rook is still on the seventh. Black offers a trade to get rid of it.",
        hint: "Take on b7.",
      }),
      step("b7c7", null, {
        task: "Don't trade your best piece. Stay on the seventh and attack another pawn.",
        explain:
          "Rc7. Your rook attacks c6 now, and it keeps Black's king shut in on the back rank.",
        hint: "Slide along the rank to c7.",
      }),
    ],
    outro: "Two rooks on the seventh are even stronger. When you have one there, bring the other.",
    goal: "You're a pawn up. Bring your other rook in and win more.",
  }),

  midgame("3r2k1/5ppp/8/1p1P4/1P6/5K2/5PPP/3R4 w - - 0 1", {
    id: "passed-pawn",
    title: "Midgame: push the passed pawn",
    intro:
      "No black pawn can ever stop your d-pawn, so it's a passed pawn. Every step it takes ties Black's pieces down a little more. Push it, then bring your king to help.",
    steps: [
      step("d5d6", "g8f8", {
        task: "Passed pawns must be pushed.",
        explain:
          "d6. Your rook stands behind the pawn, so the pawn gets stronger as it goes. Black's king hurries over to stop it.",
        hint: "Push the d-pawn.",
      }),
      step("f3e4", "f8e8", {
        task: "The pawn needs a helper. Bring your king to the centre.",
        explain: "Ke4. With the queens off, the king is a strong piece. Use it.",
        hint: "The king steps up to e4.",
      }),
      step("e4d5", "d8c8", {
        task: "Go on. Stand next to your pawn.",
        explain: "Kd5. Now the king protects the pawn, and your rook is free to do something else.",
        hint: "The king goes to d5.",
      }),
      step("d1e1", null, {
        task: "Use the rook you just freed. Chase the king with a check.",
        explain:
          "Re1+. Black's king has to step aside, and your rook gets in on e7. The pawn did all this just by being a threat.",
        hint: "The rook gives check on the e-file.",
      }),
    ],
    outro: "A passed pawn doesn't have to queen to win. It's enough that the enemy pieces can never stop watching it.",
    goal: "Get your rook to e7, win pawns, and queen one of your own.",
  }),

  midgame("r2qr1k1/pp2bppp/2n1bn2/3p4/8/1NN1P1B1/PP2BPPP/R2Q1RK1 w - - 0 1", {
    id: "isolated-pawn",
    title: "Midgame: the isolated pawn",
    intro:
      "Black's d5-pawn has no pawn beside it to protect it. It's an isolated pawn. The method has three parts: block it, trade the minor pieces, then attack it with everything.",
    steps: [
      step("b3d4", "c6d4", {
        task: "Block the pawn. Put a piece on the square right in front of it.",
        explain: "Nd4. A blocked pawn can't run and can't open lines. Black trades knights, and that helps you.",
        hint: "The knight on b3 goes to d4.",
      }),
      step("d1d4", "d8a5", {
        task: "Take back, but keep the pawn blocked.",
        explain:
          "Qxd4. The queen blocks d5 and attacks it. With each trade, the weak pawn has fewer defenders.",
        hint: "Take with the queen.",
        traps: {
          e3d4: "Now you have an isolated pawn too. Black's weakness is gone, because it's shared.",
        },
      }),
      step(["f1d1", "a1d1"], "a8c8", {
        task: "Bring a rook to the d-file.",
        explain: "Another piece aims at d5, through your own queen.",
        hint: "Put a rook on d1.",
      }),
      step("e2f3", null, {
        task: "Add one more attacker to d5.",
        explain:
          "Bf3. Queen, rook, knight and bishop all press on one pawn. Black's pieces are stuck protecting it, and that's the real cost of an isolated pawn.",
        hint: "The bishop goes to f3.",
      }),
    ],
    outro: "If it's your pawn that is isolated, do the opposite: keep the pieces on, and push it when you can.",
    goal: "Keep d5 blocked, trade pieces, and win the pawn.",
  }),

  midgame("r1bqrnk1/pp2bppp/2p2n2/3p2B1/3P4/2NBPN2/PPQ2PPP/1R3RK1 w - - 0 1", {
    id: "minority-attack",
    title: "Midgame: the minority attack",
    intro:
      "On the queenside you have two pawns and Black has three. It sounds wrong, but attack with the two. When the pawns come off, Black is left with a weak one.",
    steps: [
      step("b2b4", "a7a6", {
        task: "Start the attack with the pawn your rook stands behind.",
        explain: "b4. The plan is b5, to break up Black's pawns. Black slows it down.",
        hint: "The b-pawn goes two squares.",
      }),
      step("a2a4", "f6e4", {
        task: "Support b5.",
        explain: "a4. Now b5 can't be stopped. Black looks for play in the centre.",
        hint: "The a-pawn goes two squares.",
      }),
      step("g5e7", "d8e7", {
        task: "Your bishop on g5 is attacked. Trade it.",
        explain: "Bxe7. Fewer pieces means less danger for your king while you work on the other side.",
        hint: "Take on e7.",
      }),
      step("b4b5", "a6b5", {
        task: "Break.",
        explain: "b5! Whatever Black does, a weak pawn will be left behind.",
        hint: "Push the b-pawn.",
      }),
      step("a4b5", null, {
        task: "Take back, and keep attacking c6.",
        explain:
          "axb5. Next is bxc6. Black takes back with a pawn that nothing can protect except pieces, and your rook gets the b-file.",
        hint: "The a-pawn takes on b5.",
      }),
    ],
    outro: "The pawn left on c6 is a target for the rest of the game. Put rooks on the b-file and c-file and squeeze.",
    goal: "Take on c6 and attack the weak pawn that's left.",
  }),

  midgame("r4rk1/p2qbp1p/1p2p1pQ/3pP3/3P4/P2B4/1P3PPP/R3R1K1 w - - 0 1", {
    id: "rook-lift",
    title: "Midgame: the rook lift",
    intro:
      "Your queen and bishop both point at h7, but Black's g6-pawn is in the bishop's way. You need one more attacker, and your rook doesn't need an open file to get there.",
    steps: [
      step("e1e3", "f8c8", {
        task: "Lift a rook to the third rank, so it can swing across.",
        explain:
          "Re3! The rook gets out in front of your own pawns. Black missed the idea. The defence was ...f5, giving the queen a way to protect h7.",
        hint: "The rook goes up the e-file to e3.",
      }),
      step("e3h3", "e7f8", {
        task: "Swing it over.",
        explain:
          "Rh3. Queen and rook on the same file. Black attacks your queen, but look at what you can take.",
        hint: "Along the third rank to h3.",
      }),
      step("h6h7", null, {
        task: "Checkmate in one.",
        explain: "Qxh7#. The rook protects the queen, and Black's own bishop blocks the way out on f8.",
        hint: "Take on h7.",
      }),
    ],
    endsInMate: true,
    outro: "Rooks can go up and over as well as along open files. The third rank is their back door to the enemy king.",
    goal: "Lift a rook to e3, swing it to h3, and attack h7.",
    game: { find: "e1e3" },
  }),

  fromMoves(
    "e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5",
    {
      id: "opera-game",
      title: "Midgame: the king caught in the centre",
      tactic: TACTIC,
      miss: "Not the move Morphy played. Look for a way to open lines at the king on e8, or press Hint.",
      intro:
        "This is a real game: Paul Morphy played it at the Paris Opera in 1858, against two opponents who chose their moves together. Black's king is still on e8 and half of Black's pieces haven't moved. Don't give them time.",
      steps: [
        step("c3b5", "c6b5", {
          task: "Black attacks your bishop. Don't retreat. Open lines.",
          explain: "10. Nxb5! A knight for two pawns, and the way to the king is open.",
          hint: "The knight takes on b5.",
        }),
        step("c4b5", "b8d7", {
          task: "Take back with check.",
          explain: "11. Bxb5+. The knight that blocks is pinned to the king, and so is the one on f6 to the queen.",
          hint: "The bishop takes on b5.",
        }),
        step("e1c1", "a8d8", {
          task: "Bring a rook into the attack and make your own king safe, in one move.",
          explain: "12. O-O-O. Castling is an attacking move here: the rook lands on d1, looking at d7.",
          hint: "Castle long: the king goes to c1.",
        }),
        step("d1d7", "d8d7", {
          task: "Everything points at d7. Break it open.",
          explain: "13. Rxd7! Each trade removes a defender, and White still has another rook to bring.",
          hint: "The rook takes on d7.",
        }),
        step("h1d1", "e7e6", {
          task: "Bring the last piece that isn't playing.",
          explain: "14. Rd1. Every white piece is attacking. Black's bishop and rook on the kingside have never moved.",
          hint: "The other rook goes to d1.",
        }),
        step("b5d7", "f6d7", {
          task: "Remove the defender of d7.",
          explain: "15. Bxd7+ Nxd7. Now only one thing keeps your rook away from d8.",
          hint: "The bishop takes on d7 with check.",
        }),
        step("b3b8", "d7b8", {
          task: "Find one of the most famous moves in chess. Give up your queen.",
          explain: "16. Qb8+!! The knight has to take, and that leaves the d-file.",
          hint: "The queen goes to b8, with check.",
        }),
        step("d1d8", null, {
          task: "Checkmate.",
          explain: "17. Rd8#. A rook and a bishop mate a king that never left the centre.",
          hint: "The rook goes to d8.",
        }),
      ],
      endsInMate: true,
      outro:
        "Black lost by leaving pieces at home. When your opponent hasn't castled, open lines even if it costs something, and bring everyone.",
      goal: "Black hasn't castled. Open lines and attack before they get organised.",
      game: {
        moves: "e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5",
        find: "c3b5",
      },
    }
  ),

  midgame("r2q1rk1/pp3ppp/2p1b3/8/8/2NQ1N2/PPP2PPP/3R1RK1 w - - 0 1", {
    id: "trade-when-ahead",
    title: "Midgame: trade when you're ahead",
    intro:
      "You're a knight up. With many pieces on the board that's a small edge, but with nothing else left it decides the game. So trade pieces, not pawns.",
    steps: [
      step("d3d8", "a8d8", {
        task: "Offer the biggest trade first.",
        explain: "Qxd8. Without queens, Black has almost no way to attack you or set a trap.",
        hint: "Trade the queens.",
      }),
      step("d1d8", "f8d8", {
        task: "Keep going.",
        explain: "Rxd8. One pair of rooks gone.",
        hint: "Trade the rooks on d8.",
      }),
      step("f1d1", "d8d1", {
        task: "Offer to trade the last rooks.",
        explain: "Rd1. If Black refuses, you own the open file. Black trades.",
        hint: "Put your rook opposite Black's.",
      }),
      step("c3d1", null, {
        task: "Take back.",
        explain:
          "Two knights against one bishop. Your extra piece can attack pawns that Black doesn't have enough pieces to protect.",
        hint: "The knight takes on d1.",
      }),
    ],
    outro: "Ahead in pieces, trade pieces. Behind in pieces, trade pawns, so that nothing is left to queen.",
    goal: "Bring your king up, win pawns with your extra knight, and queen one.",
  }),

  midgame("2rr2k1/2q1bpp1/p2p3p/1p2p3/4P3/N1PQ4/PP3PPP/3RR1K1 w - - 0 1", {
    id: "worst-piece",
    title: "Midgame: improve your worst piece",
    intro:
      "No tactics, nothing to attack. When you don't know what to do, find your worst piece and give it a better square. Here it's the knight on a3, at the edge of the board.",
    steps: [
      step("a3c2", "g7g6", {
        task: "Where would the knight be best? d5. Start the journey.",
        explain: "Nc2. One step back, so it can take two good steps forward.",
        hint: "The knight goes to c2.",
      }),
      step("c2e3", "e7g5", {
        task: "Next step.",
        explain: "Ne3. From here it sees d5. Black wants to swap it off before it gets there.",
        hint: "On to e3.",
      }),
      step("e3d5", null, {
        task: "Arrive, with an attack on the queen.",
        explain: "Nd5, just in time. Two moves ago this was your worst piece. Now it's the best one on the board.",
        hint: "The knight lands on d5.",
      }),
    ],
    outro: "This works in any quiet position. Ask: which of my pieces is doing the least?",
    goal: "Keep asking which of your pieces is doing the least, and improve it.",
  }),

  midgame("3rr1k1/1p3pp1/p2p1q1p/4p3/4P3/1P1Q3P/P1P2PP1/3R1RK1 w - - 0 1", {
    id: "backward-pawn",
    title: "Midgame: the backward pawn",
    intro:
      "The d6-pawn is stuck behind its neighbour, with no pawn left to protect it. It's a backward pawn. First make sure it can't escape. Then line up your heavy pieces against it.",
    steps: [
      step("c2c4", "e8e6", {
        task: "The pawn's only hope is ...d5. Take that away for good.",
        explain: "c4. Now d5 is covered twice, and the pawn will stay on d6. Black starts protecting it.",
        hint: "The c-pawn goes two squares.",
      }),
      step("d1d2", "d8c8", {
        task: "Make room to double your rooks.",
        explain: "Rd2. The rook steps up so the other one can come in behind it.",
        hint: "Move the d-rook up one square.",
      }),
      step("f1d1", null, {
        task: "Double them.",
        explain:
          "Rfd1. Queen and two rooks on one file. Black needs every heavy piece to hold one pawn, and you're free to open a second front.",
        hint: "The other rook goes to d1.",
      }),
    ],
    outro: "One weakness can often be held. Tie Black down here, then attack somewhere else.",
    goal: "Tie Black to d6, then push on the queenside with a4 and b4.",
  }),

  fromMoves(
    "d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8 f1e2 e7e5 e1g1 b8c6 d4d5 c6e7",
    {
      id: "pawn-chain",
      title: "Midgame: attack the base of the chain",
      tactic: TACTIC,
      miss: MISS,
      intro:
        "The centre is locked. Your pawns on e4 and d5 point to the queenside, so that's where you play. Black's chain is e5-d6-c7. Attack it near its base, not at the front. (This is the King's Indian, from White's side.)",
      steps: [
        step("b2b4", "f6h5", {
          task: "Prepare the break c4-c5.",
          explain: "9. b4. The pawn supports c5. Black goes for your king on the other wing.",
          hint: "The b-pawn goes two squares.",
        }),
        step("c4c5", "h5f4", {
          task: "Attack the chain.",
          explain: "10. c5. You hit d6, the pawn that holds up e5.",
          hint: "Push the c-pawn.",
        }),
        step("a2a4", null, {
          task: "Bring up support. The more pawns you push here, the more lines will open.",
          explain:
            "11. a4. Next come a5 and b5, or cxd6 to open the c-file. You're faster on this side, so keep the game here.",
          hint: "The a-pawn goes two squares.",
        }),
      ],
      outro: "When the centre is closed, look where your pawn chain points. That's the side to play on.",
      goal: "Open the queenside with cxd6, and get a rook to the c-file.",
    }
  ),
];
