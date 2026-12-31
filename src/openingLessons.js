/**
 * openingLessons.js — the openings, played move by move.
 *
 * Seven for White, five for Black. Each one starts where it becomes itself
 * (nobody needs 1. e4 e5 explained twelve times) and stops when the opening's
 * idea is on the board. From there "Play the full game" carries straight on.
 *
 * The aim is the reason behind each move, not the longest memorised line, so
 * a wrong try is told it is a different opening rather than a mistake.
 *
 * Every move here was checked with Stockfish when it was written, and
 * tests/strategyLessons.test.js replays every line against our own engine.
 */
import { fromMoves, step } from "./lessonKit.js";

const opening = (start, lesson) =>
  fromMoves(start, {
    tactic: "Opening",
    miss: "You can play that, but it leaves the opening we're learning. Try again, or press Hint.",
    ...lesson,
  });

export const OPENING_LESSONS = [
  /* ---------------------------------------------------------------- White */
  opening("e2e4 e7e5 g1f3 b8c6", {
    id: "ruy-lopez",
    title: "Opening: the Ruy López",
    intro:
      "You play White. The Ruy López has been played at the top for over a hundred years. Black's e5-pawn is guarded by the knight on c6, so White puts pressure on the guard. (After 1. e4 e5 2. Nf3 Nc6.)",
    steps: [
      step("f1b5", "a7a6", {
        task: "Put pressure on the knight that guards e5.",
        explain:
          "3. Bb5. If that knight ever disappears, the e5-pawn loses its protection. Black asks the bishop what it wants to do.",
        hint: "The light-squared bishop goes to b5.",
      }),
      step("b5a4", "g8f6", {
        task: "Your bishop is attacked. Step back, but keep looking at the knight.",
        explain: "4. Ba4 keeps the pressure. Black develops and attacks your e4-pawn.",
        hint: "Back one square along the same diagonal: a4.",
        traps: {
          b5c6:
            "That's the Exchange Variation, and it's a real opening. But it gives up your good bishop for a knight, and Black gets the bishop pair. Here we keep the bishop.",
        },
      }),
      step("e1g1", "f8e7", {
        task: "Your e4-pawn is attacked. Make a more important move anyway.",
        explain:
          "5. O-O. If Black takes on e4, the king in the centre is in trouble and you win the pawn back. The king is safe and your rook is ready.",
        hint: "Castle: the king goes to g1.",
      }),
      step("f1e1", "b7b5", {
        task: "Now protect e4 with the piece you just brought out.",
        explain:
          "6. Re1. With e4 safe, you now really threaten Bxc6 followed by Nxe5. Black has to act, and pushes your bishop again.",
        hint: "The rook goes to e1, behind the pawn.",
      }),
      step("a4b3", "d7d6", {
        task: "Move the bishop to its best diagonal.",
        explain: "7. Bb3. From here it points at f7, the weakest square near Black's king.",
        hint: "The only safe square is b3, and it's a good one.",
        traps: {
          a4b5: "That gives a whole bishop for two pawns: ...axb5 takes it.",
        },
      }),
      step("c2c3", "e8g8", {
        task: "Prepare the big centre: get ready for d2-d4.",
        explain:
          "8. c3 supports d4, and gives the bishop a home on c2 if a knight comes to a5. This is the main position of the Ruy López.",
        hint: "A quiet pawn move, c2 to c3.",
      }),
    ],
    outro:
      "Your plan from here: h3 to stop ...Bg4, then d4. The other knight travels b1-d2-f1-g3 to join the kingside.",
    goal: "Play h3 and d4, then bring the b1-knight round to g3.",
  }),

  opening("e2e4 e7e5 g1f3 b8c6", {
    id: "scotch",
    title: "Opening: the Scotch Game",
    intro:
      "You play White. Instead of building up slowly, the Scotch opens the centre on move three. It's easy to learn because your pieces come out to natural squares. (After 1. e4 e5 2. Nf3 Nc6.)",
    steps: [
      step("d2d4", "e5d4", {
        task: "Open the centre right away.",
        explain: "3. d4 attacks e5 and opens lines for both bishops. Black takes, as almost everyone does.",
        hint: "The queen's pawn goes two squares.",
      }),
      step("f3d4", "g8f6", {
        task: "Take back.",
        explain: "4. Nxd4. Your knight stands in the middle of the board. Black develops and attacks e4.",
        hint: "The knight takes on d4.",
      }),
      step("b1c3", "f8b4", {
        task: "Protect e4 with a developing move.",
        explain:
          "5. Nc3 guards the pawn. Black pins that knight to your king, so e4 is under attack again.",
        hint: "The other knight goes to c3.",
      }),
      step("d4c6", "b7c6", {
        task: "Your bishop wants to go to d3, but your knight on d4 needs the queen's protection. Solve that first.",
        explain: "6. Nxc6 removes the problem: now nothing of yours is loose.",
        hint: "Exchange the knights on c6.",
        traps: {
          f1d3: "The right idea too early: the bishop blocks your queen's view of d4, and ...Nxd4 wins a knight.",
        },
      }),
      step("f1d3", "d7d5", {
        task: "Now protect e4 and get ready to castle.",
        explain: "7. Bd3. The bishop guards e4 and aims at Black's kingside. Black strikes back in the centre.",
        hint: "The bishop goes to d3.",
      }),
      step("e4d5", "c6d5", {
        task: "Exchange in the centre, so the bishop's diagonal stays open.",
        explain: "8. exd5 cxd5. The lines are open, and you're ready to use them.",
        hint: "Your e-pawn takes on d5.",
      }),
      step("e1g1", "e8g8", {
        task: "Get your king safe.",
        explain: "9. O-O. Both sides are developed, and your bishops have clear diagonals.",
        hint: "Castle short.",
      }),
    ],
    outro: "Next: Bg5 to pin the f6-knight, bring the queen to f3, and attack on the kingside.",
    goal: "Pin the f6-knight with Bg5, then attack on the kingside.",
  }),

  opening("e2e4 e7e5", {
    id: "vienna",
    title: "Opening: the Vienna Gambit",
    intro:
      "You play White. The Vienna prepares f2-f4 with the knight already on c3. If Black grabs the pawn, their knight gets chased all the way home. (After 1. e4 e5.)",
    steps: [
      step("b1c3", "g8f6", {
        task: "Protect e4 first, and keep the f-pawn free to move.",
        explain: "2. Nc3. Notice the difference from Nf3: here your f-pawn isn't blocked.",
        hint: "The queen's knight comes to c3.",
      }),
      step("f2f4", "e5f4", {
        task: "Attack e5 with a pawn.",
        explain:
          "3. f4. Black took the pawn, which is the answer you're hoping for. Hitting back with 3...d5 was better.",
        hint: "The f-pawn goes two squares.",
      }),
      step("e4e5", "f6g8", {
        task: "Chase the knight.",
        explain:
          "4. e5! Your queen and knight cover every square it could jump forward to, so it goes back to where it started. Black has lost two moves.",
        hint: "Push the e-pawn to attack the knight on f6.",
      }),
      step("g1f3", "d7d6", {
        task: "Develop, and stop Black's queen from coming to h4 with check.",
        explain: "5. Nf3 covers h4. Always check that diagonal once your f-pawn has moved.",
        hint: "The king's knight goes to f3.",
        traps: {
          d2d4: "Not yet: ...Qh4+ is check, and your king has to walk. Cover h4 first.",
        },
      }),
      step("d2d4", null, {
        task: "Take over the centre.",
        explain:
          "6. d4. You have two big central pawns and a piece out, and Black has developed nothing. You'll win the f4-pawn back with your bishop.",
        hint: "The d-pawn goes two squares.",
      }),
    ],
    outro: "From here, win back the f4-pawn with Bxf4, bring your bishop to c4 and castle.",
    goal: "Win the f4-pawn back, castle, and use your lead in development.",
  }),

  opening("d2d4 d7d5", {
    id: "london",
    title: "Opening: the London System",
    intro:
      "You play White. The London is the same sturdy setup against almost anything Black does, which makes it a good first opening with 1. d4. (After 1. d4 d5.)",
    steps: [
      step("c1f4", "g8f6", {
        task: "Bring out the bishop that usually gets stuck.",
        explain: "2. Bf4. This has to come before e3, or the pawn would lock the bishop in.",
        hint: "The dark-squared bishop goes to f4.",
        traps: {
          e2e3: "That shuts your own bishop in behind the pawns. In the London the bishop comes out first.",
        },
      }),
      step("e2e3", "c7c5", {
        task: "Support d4 and open the way for your other bishop.",
        explain: "3. e3. Black attacks your centre from the side.",
        hint: "A small step with the e-pawn.",
      }),
      step("c2c3", "b8c6", {
        task: "Make d4 rock solid.",
        explain: "4. c3. Now if Black takes on d4, you take back with a pawn and keep your centre.",
        hint: "The c-pawn takes one step.",
      }),
      step("b1d2", "e7e6", {
        task: "Develop the queen's knight without blocking anything.",
        explain: "5. Nd2. The c3-square is taken, and from d2 it supports e4 later on.",
        hint: "The knight goes to d2.",
      }),
      step("g1f3", "f8d6", {
        task: "Develop the other knight.",
        explain: "6. Ngf3. It watches e5, the square where a London knight loves to land. Black offers to trade bishops.",
        hint: "The king's knight goes to f3.",
      }),
      step("f4g3", "e8g8", {
        task: "Let Black take your bishop only if it helps you.",
        explain:
          "7. Bg3! If Black takes, your h-pawn takes back and your rook on h1 suddenly has an open file towards the king.",
        hint: "Step back to g3.",
      }),
      step("f1d3", "b7b6", {
        task: "Point your last bishop at Black's king.",
        explain: "8. Bd3. That's the whole London setup, a pyramid of pawns with every piece on a useful square.",
        hint: "The bishop goes to d3 and looks at h7.",
      }),
    ],
    outro: "The classic plan: Ne5, then f4 to hold it there, and swing the queen to f3 and h3.",
    goal: "Put a knight on e5, support it with f4, and attack the king.",
  }),

  opening("d2d4 d7d5 c2c4 e7e6", {
    id: "qgd",
    title: "Opening: the Queen's Gambit Declined",
    intro:
      "You play White. Black doesn't take the gambit pawn but holds d5 with e6. It's solid, but it leaves the bishop on c8 shut in. Your job is to add pressure to d5. (After 1. d4 d5 2. c4 e6.)",
    steps: [
      step("b1c3", "g8f6", {
        task: "Add an attacker to d5.",
        explain: "3. Nc3. Black adds a defender. Most of this opening is an argument about d5.",
        hint: "The queen's knight goes to c3.",
      }),
      step("c1g5", "f8e7", {
        task: "Put pressure on the knight that defends d5.",
        explain: "4. Bg5 pins the knight to the queen. Black breaks the pin.",
        hint: "The bishop goes to g5.",
      }),
      step("e2e3", "e8g8", {
        task: "Protect c4 and let your other bishop out.",
        explain:
          "5. e3. The dark-squared bishop is already outside the pawn chain, so this pawn doesn't lock it in. Black's bishop on c8 isn't so lucky.",
        hint: "The e-pawn takes one step.",
      }),
      step("g1f3", "b8d7", {
        task: "Develop your last knight.",
        explain: "6. Nf3. Simple and good.",
        hint: "The knight goes to f3.",
      }),
      step("a1c1", "c7c6", {
        task: "Place a rook where a file is going to open.",
        explain: "7. Rc1. When pawns come off on c4 or d5, your rook will already be on the c-file.",
        hint: "The queen's rook goes to c1.",
      }),
      step("f1d3", "d5c4", {
        task: "Finish your development.",
        explain: "8. Bd3. Black waited for this move, so that your bishop has to move twice.",
        hint: "The bishop goes to d3.",
      }),
      step("d3c4", "f6d5", {
        task: "Take the pawn back.",
        explain: "9. Bxc4. You have more space and freer pieces. Black will try to swap pieces to get some air.",
        hint: "The bishop takes on c4.",
      }),
    ],
    outro: "Trade on e7, castle, and look for the push e3-e4, which opens the game for your better pieces.",
    goal: "Castle, then prepare the push e3-e4.",
  }),

  opening("e2e4 c7c5", {
    id: "open-sicilian",
    title: "Opening: beating the Sicilian",
    intro:
      "You play White. The Sicilian is Black's most popular answer to 1. e4. The Open Sicilian swaps a centre pawn for a side pawn, and in return you get fast development and attacking chances. (After 1. e4 c5.)",
    steps: [
      step("g1f3", "d7d6", {
        task: "Prepare to open the centre.",
        explain: "2. Nf3 supports d4.",
        hint: "The king's knight goes to f3.",
      }),
      step("d2d4", "c5d4", {
        task: "Open it.",
        explain: "3. d4. Black gets an extra centre pawn, and you get open lines and the first punch.",
        hint: "The d-pawn goes two squares.",
      }),
      step("f3d4", "g8f6", {
        task: "Take back with the right piece.",
        explain: "4. Nxd4. Black attacks e4 so you have to spend a move protecting it.",
        hint: "The knight takes on d4.",
        traps: {
          d1d4: "The queen can take, but ...Nc6 attacks it at once and Black gains a move.",
        },
      }),
      step("b1c3", "a7a6", {
        task: "Protect e4 and develop.",
        explain: "5. Nc3 a6. This is the Najdorf. The little pawn move keeps your pieces out of b5.",
        hint: "The other knight goes to c3.",
      }),
      step("c1e3", "e7e5", {
        task: "Start the English Attack: develop the bishop and prepare Qd2.",
        explain: "6. Be3. Black hits your knight, but leaves a hole on d5 that no black pawn can cover again.",
        hint: "The bishop goes to e3.",
      }),
      step("d4b3", "c8e6", {
        task: "Move the knight to safety.",
        explain: "7. Nb3. Out of the way and still useful.",
        hint: "Back to b3.",
      }),
      step("f2f3", "f8e7", {
        task: "Hold e4 and prepare to throw your kingside pawns forward.",
        explain: "8. f3. It protects e4, stops ...Ng4 and supports g2-g4, all in one move.",
        hint: "The f-pawn takes one step.",
      }),
    ],
    outro: "Now Qd2, castle long, and push the g-pawn at Black's king. The kings are on opposite sides, so speed decides.",
    goal: "Play Qd2 and castle long, then storm with g4 and h4.",
  }),

  opening("e2e4 e7e5 g1f3 b8c6 f1c4 g8f6", {
    id: "fried-liver",
    title: "Opening: the Fried Liver Attack",
    intro:
      "You play White. When Black brings the knight to f6 in the Italian, f7 has only the king to guard it. This is the sharpest way to punish a natural-looking slip. (After 1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6.)",
    steps: [
      step("f3g5", "d7d5", {
        task: "Attack f7 with a second piece.",
        explain: "4. Ng5. The bishop and knight both hit f7. Black blocks the bishop, the only good answer.",
        hint: "The knight jumps to g5.",
      }),
      step("e4d5", "f6d5", {
        task: "Take the pawn.",
        explain:
          "5. exd5. Taking back with the knight is the natural move, and it's the slip. (5...Na5 is what strong players choose.)",
        hint: "Your e-pawn takes on d5.",
      }),
      step("g5f7", "e8f7", {
        task: "Now sacrifice.",
        explain:
          "6. Nxf7! It hits the queen and the rook at once, so the king has to take, and it is dragged into the open.",
        hint: "The knight takes on f7.",
      }),
      step("d1f3", "f7e6", {
        task: "Give a check that also attacks the knight on d5.",
        explain: "7. Qf3+. To keep the knight, Black's king has to walk to the middle of the board.",
        hint: "The queen goes to f3, looking at both f7 and d5.",
      }),
      step("b1c3", "c6b4", {
        task: "Bring another attacker to d5. It's pinned to the king.",
        explain:
          "8. Nc3. You're a piece down, but Black's king stands on e6 with most of the pieces still on the board. That's worth far more.",
        hint: "The queen's knight goes to c3.",
      }),
    ],
    outro:
      "Keep bringing pieces: castle, d4, and Re1 against the king on e6. Don't hurry to win material back. Every piece you bring is worth more than a pawn.",
    goal: "Bring every piece at the king on e6. Castle, then play d4 and Re1.",
  }),

  /* ---------------------------------------------------------------- Black */
  opening("e2e4 e7e5 d1h5", {
    id: "stop-scholars-mate",
    title: "Opening: stop the four-move mate",
    intro:
      "You play Black. White has brought the queen out early, hoping for a quick mate on f7. If you know the answers, White just loses time. (After 1. e4 e5 2. Qh5.)",
    steps: [
      step("b8c6", "f1c4", {
        task: "Your e5-pawn is attacked. Protect it with a developing move.",
        explain: "2...Nc6. Now White threatens Qxf7, checkmate.",
        hint: "The queen's knight goes to c6.",
        traps: {
          g7g6: "The queen takes on e5 with check and then takes your rook in the corner.",
          g8f6: "It attacks the queen, but gives up the e5-pawn with check. Keep the pawn and develop.",
        },
      }),
      step("g7g6", "h5f3", {
        task: "Stop the mate, and make the queen move again.",
        explain: "3...g6. White tries once more, from f3.",
        hint: "Push the g-pawn one square.",
        traps: {
          g8f6: "It attacks the queen, but Qxf7 is checkmate. Look at what White threatens first.",
          d7d6: "f7 is still only guarded by your king. Qxf7 is checkmate.",
        },
      }),
      step("g8f6", "g1e2", {
        task: "Block the queen's path to f7 with a developing move.",
        explain: "4...Nf6. The mate is over, and you have two pieces out. White's queen has moved twice for nothing.",
        hint: "Now the knight to f6 is right.",
        traps: {
          f8g7: "That develops a piece, but f7 falls: Qxf7 is checkmate.",
        },
      }),
      step("f8g7", "b1c3", {
        task: "Give the bishop the diagonal your g-pawn opened.",
        explain: "5...Bg7. The move that stopped the mate has also given you a strong bishop.",
        hint: "The bishop goes to g7.",
      }),
      step("d7d6", "d2d3", {
        task: "Protect e5 again and open the way for your other bishop.",
        explain: "6...d6. Look where that bishop can go next.",
        hint: "The d-pawn takes one step.",
      }),
      step("c8g4", "f3g3", {
        task: "Now you do the chasing.",
        explain: "7...Bg4! The queen has to move for the third time. That's what happens to an early queen.",
        hint: "The bishop attacks the queen from g4.",
      }),
    ],
    outro:
      "Remember the order: protect e5, block with ...g6, then ...Nf6. After that you're simply ahead in development.",
    goal: "You're ahead in development. Castle, and open the centre.",
  }),

  opening("e2e4", {
    id: "sicilian-dragon",
    title: "Opening: the Sicilian Dragon",
    intro:
      "You play Black. The Sicilian fights for the centre from the side. In the Dragon your bishop goes to g7 and looks down the longest diagonal on the board. (After 1. e4.)",
    steps: [
      step("c7c5", "g1f3", {
        task: "Fight for d4 without copying White.",
        explain: "1...c5. If White plays d4, you'll swap a side pawn for a centre pawn.",
        hint: "The c-pawn goes two squares.",
      }),
      step("d7d6", "d2d4", {
        task: "Cover e5 and open your bishop's diagonal.",
        explain: "2...d6. White opens the centre.",
        hint: "The d-pawn takes one step.",
      }),
      step("c5d4", "f3d4", {
        task: "Make the trade you wanted.",
        explain: "3...cxd4. You have two centre pawns to White's one, and an open c-file for a rook.",
        hint: "Your c-pawn takes on d4.",
      }),
      step("g8f6", "b1c3", {
        task: "Develop, and attack e4.",
        explain: "4...Nf6. White has to protect it.",
        hint: "The king's knight goes to f6.",
      }),
      step("g7g6", "c1e3", {
        task: "Make room for the Dragon bishop.",
        explain: "5...g6. The pawns on d6, e7, f7, g6 and h7 are said to look like a dragon.",
        hint: "The g-pawn takes one step.",
      }),
      step("f8g7", "f2f3", {
        task: "Put the bishop on the long diagonal.",
        explain: "6...Bg7. From here it sees all the way to b2, and that's often where White's king ends up.",
        hint: "The bishop goes to g7.",
        traps: {
          f6g4: "It attacks the bishop, but Bb5+ comes with check, and White wins your knight.",
        },
      }),
      step("e8g8", "d1d2", {
        task: "Get your king safe.",
        explain: "7...O-O. White will usually castle on the other side, and then both sides attack.",
        hint: "Castle short.",
      }),
      step("b8c6", "f1c4", {
        task: "Bring out your last knight and challenge d4.",
        explain: "8...Nc6. That's the main line of the Dragon, one of the sharpest openings there is.",
        hint: "The queen's knight goes to c6.",
      }),
    ],
    outro: "Your counterplay is on the c-file: ...Bd7, ...Rc8, and a knight to c4. Be quick, because White is coming for your king.",
    goal: "Play ...Bd7 and ...Rc8, and attack down the c-file.",
  }),

  opening("e2e4", {
    id: "french",
    title: "Opening: the French Defence",
    intro:
      "You play Black. The French lets White have space, then attacks the front of White's pawn chain again and again. (After 1. e4.)",
    steps: [
      step("e7e6", "d2d4", {
        task: "Prepare to hit the centre with support behind you.",
        explain: "1...e6. White takes the centre, as you expected.",
        hint: "The e-pawn takes one step.",
      }),
      step("d7d5", "e4e5", {
        task: "Challenge e4.",
        explain: "2...d5. White pushes past, which gains space but leaves d4 needing protection.",
        hint: "The d-pawn goes two squares.",
      }),
      step("c7c5", "c2c3", {
        task: "Attack the base of White's pawn chain.",
        explain: "3...c5! A pawn chain is only as strong as its base. Here that's d4.",
        hint: "Hit d4 with your c-pawn.",
      }),
      step("b8c6", "g1f3", {
        task: "Add a second attacker to d4.",
        explain: "4...Nc6. White adds a defender. Keep counting attackers and defenders on d4.",
        hint: "The queen's knight goes to c6.",
      }),
      step("d8b6", "f1e2", {
        task: "Add a third attacker.",
        explain: "5...Qb6. It also looks at b2, so White's bishop on c1 can't leave without thinking.",
        hint: "The queen goes to b6.",
      }),
      step("c5d4", "c3d4", {
        task: "Exchange pawns, so that d4 can never be protected by a pawn again.",
        explain: "6...cxd4 7. cxd4. Now only pieces can protect d4.",
        hint: "Take on d4 with the pawn.",
      }),
      step("g8e7", "b1c3", {
        task: "Your last knight wants to attack d4 too. Start it on its way.",
        explain: "7...Nge7. It doesn't stop here.",
        hint: "The king's knight goes to e7, heading for f5.",
      }),
      step("e7f5", null, {
        task: "Finish the trip.",
        explain: "8...Nf5. The queen and both knights now attack d4, and White is tied to protecting it.",
        hint: "The knight goes on to f5.",
      }),
    ],
    outro: "Keep up the pressure on d4. Your problem piece is the bishop on c8, so look for ...Bd7 and a trade on b5.",
    goal: "Keep pressing on d4, and find a job for your light-squared bishop.",
  }),

  opening("e2e4", {
    id: "caro-kann",
    title: "Opening: the Caro-Kann",
    intro:
      "You play Black. The Caro-Kann is as solid as the French, but your light-squared bishop gets out before the door closes. (After 1. e4.)",
    steps: [
      step("c7c6", "d2d4", {
        task: "Prepare ...d5 without locking in your bishop.",
        explain: "1...c6. In the French this pawn is on e6 and shuts in the c8-bishop. Here the diagonal stays open.",
        hint: "The c-pawn takes one step.",
      }),
      step("d7d5", "b1c3", {
        task: "Challenge the centre.",
        explain: "2...d5. White protects e4.",
        hint: "The d-pawn goes two squares.",
      }),
      step("d5e4", "c3e4", {
        task: "Exchange pawns.",
        explain: "3...dxe4. White's knight comes to the centre, and you can attack it to gain time.",
        hint: "Take on e4.",
      }),
      step("c8f5", "e4g3", {
        task: "Bring out the bishop, with a threat.",
        explain: "4...Bf5. This is the reason to play the Caro-Kann. The bishop is out and it attacks the knight.",
        hint: "The bishop goes to f5.",
      }),
      step("f5g6", "h2h4", {
        task: "Your bishop is attacked. Keep it on the diagonal.",
        explain: "5...Bg6. White plans h5 to trap it.",
        hint: "Step back to g6.",
      }),
      step("h7h6", "g1f3", {
        task: "Give the bishop a way out.",
        explain: "6...h6. If h5, the bishop goes to h7.",
        hint: "The h-pawn takes one step.",
        traps: {
          e7e6: "Then h5 attacks the bishop, and it has no good square left. White wins it or wrecks your pawns.",
        },
      }),
      step("b8d7", "h4h5", {
        task: "Develop, and stop White's knight from landing on e5.",
        explain: "7...Nd7. If the knight comes to e5, you simply take it.",
        hint: "The knight goes to d7.",
        traps: {
          g8f6: "Playable, but Ne5 is annoying, because it hits your bishop on g6. Cover e5 first.",
        },
      }),
      step("g6h7", "f1d3", {
        task: "Use the square you prepared.",
        explain: "8...Bh7. White will offer to trade it, and you've solved the problem of your worst piece.",
        hint: "The bishop goes to h7.",
      }),
    ],
    outro: "Trade on d3, play ...e6 and ...Ngf6, and you have a healthy position with nothing weak.",
    goal: "Trade the bishops, then play ...e6 and ...Ngf6 and get castled.",
  }),

  opening("d2d4", {
    id: "kings-indian",
    title: "Opening: the King's Indian Defence",
    intro:
      "You play Black, this time against 1. d4. Let White build a big centre, get castled quickly, and then hit back. (After 1. d4.)",
    steps: [
      step("g8f6", "c2c4", {
        task: "Stop White's e4 with a piece, not a pawn.",
        explain: "1...Nf6. Flexible: you haven't shown your pawns yet.",
        hint: "The king's knight goes to f6.",
      }),
      step("g7g6", "b1c3", {
        task: "Prepare to develop the bishop on the long diagonal.",
        explain: "2...g6.",
        hint: "The g-pawn takes one step.",
      }),
      step("f8g7", "e2e4", {
        task: "Put the bishop there.",
        explain: "3...Bg7. White takes the whole centre, and you allow it on purpose.",
        hint: "The bishop goes to g7.",
      }),
      step("d7d6", "g1f3", {
        task: "Stop the e-pawn from going any further.",
        explain: "4...d6 covers e5.",
        hint: "The d-pawn takes one step.",
      }),
      step("e8g8", "f1e2", {
        task: "Get your king safe before the fight starts.",
        explain: "5...O-O. Castled on move five.",
        hint: "Castle short.",
      }),
      step("e7e5", "e1g1", {
        task: "Now hit the centre.",
        explain:
          "6...e5! White can take the pawn, but after the queens come off you win it back by taking on e4.",
        hint: "The e-pawn goes two squares.",
      }),
      step("b8c6", "d4d5", {
        task: "Add pressure to d4, so White has to decide.",
        explain: "7...Nc6. White closes the centre and attacks the knight.",
        hint: "The queen's knight goes to c6.",
      }),
      step("c6e7", "b2b4", {
        task: "Move the knight towards the side where you'll attack.",
        explain:
          "8...Ne7. The centre is closed, so both sides attack on the wings: White on the queenside, you on the kingside.",
        hint: "The knight goes to e7.",
      }),
    ],
    outro: "Your plan: move the f6-knight away, push ...f5 and then ...f4, and roll your kingside pawns towards White's king.",
    goal: "Move the f6-knight, then push ...f5 and attack the king.",
  }),
];
