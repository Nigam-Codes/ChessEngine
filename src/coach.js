/**
 * coach.js — teacher-mode helpers built on top of the engine.
 *
 * Nothing here affects how the engine plays; these functions read a
 * position and produce human explanations for it:
 *   - classifyMove   — grade the player's move against the engine's best
 *   - moveGrade      — the same, as a record every other panel can share
 *   - hangingPieces  — pieces that lose material if they are taken
 *   - findForks      — one piece attacking two or more valuable targets
 *   - findPins       — pieces frozen against their own king
 *   - threatReport   — the above bundled into readable warnings for White
 */

import {
  WHITE,
  BLACK,
  opposite,
  cloneBoard,
  applyMove,
  inCheck,
  moveToString,
  findKing,
  generateMoves,
  legalMoves,
  nextContext,
  getGameStatus,
  EMPTY_CONTEXT,
  squareName,
  PIECE_VALUES,
  KNIGHT_JUMPS,
  KING_STEPS,
  BISHOP_DIRS,
  ROOK_DIRS,
} from "./engine.js";

export const PIECE_NAMES = {
  p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king",
};

const onBoard = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;

/**
 * Every piece of `byColor` that attacks (or defends) the square (r, c).
 * Same outward-scanning idea as the engine's isSquareAttacked, but it
 * collects all of them instead of stopping at the first.
 */
export function attackers(board, r, c, byColor) {
  const found = [];
  const pawnRow = byColor === WHITE ? r + 1 : r - 1;
  for (const dc of [-1, 1]) {
    if (onBoard(pawnRow, c + dc) && board[pawnRow][c + dc] === byColor + "p") {
      found.push({ r: pawnRow, c: c + dc, piece: byColor + "p" });
    }
  }
  for (const [dr, dc] of KNIGHT_JUMPS) {
    if (onBoard(r + dr, c + dc) && board[r + dr][c + dc] === byColor + "n") {
      found.push({ r: r + dr, c: c + dc, piece: byColor + "n" });
    }
  }
  for (const [dr, dc] of KING_STEPS) {
    if (onBoard(r + dr, c + dc) && board[r + dr][c + dc] === byColor + "k") {
      found.push({ r: r + dr, c: c + dc, piece: byColor + "k" });
    }
  }
  const scanRays = (dirs, sliderTypes) => {
    for (const [dr, dc] of dirs) {
      let tr = r + dr, tc = c + dc;
      while (onBoard(tr, tc)) {
        const p = board[tr][tc];
        if (p) {
          if (p[0] === byColor && sliderTypes.includes(p[1])) {
            found.push({ r: tr, c: tc, piece: p });
          }
          break;
        }
        tr += dr; tc += dc;
      }
    }
  };
  scanRays(BISHOP_DIRS, ["b", "q"]);
  scanRays(ROOK_DIRS, ["r", "q"]);
  return found;
}

/**
 * What `byColor` comes out with, in centipawns, if it starts capturing on
 * (r, c) and both sides keep recapturing with their cheapest piece for as
 * long as it pays — a static exchange evaluation.
 *
 * Played out on a copy of the board, one capture at a time, so a piece that
 * was hiding behind another (a rook behind a rook, a queen behind a bishop)
 * joins in as soon as the one in front of it has gone. Each side may also
 * stop at any point, which is what the unwinding at the end decides.
 */
export function exchangeGain(board, r, c, byColor) {
  const b = cloneBoard(board);
  const cheapest = (side) => {
    const list = attackers(b, r, c, side);
    if (!list.length) return null;
    return list.reduce((m, a) => (PIECE_VALUES[a.piece[1]] < PIECE_VALUES[m.piece[1]] ? a : m));
  };
  const take = (from) => {
    b[r][c] = b[from.r][from.c];
    b[from.r][from.c] = "";
  };

  const first = cheapest(byColor);
  if (!first || !b[r][c]) return 0;
  const gain = [PIECE_VALUES[b[r][c][1]]];
  take(first);
  let side = opposite(byColor);
  for (;;) {
    const next = cheapest(side);
    if (!next) break;
    // What this capture wins, minus everything the exchange had given so far.
    gain.push(PIECE_VALUES[b[r][c][1]] - gain[gain.length - 1]);
    take(next);
    side = opposite(side);
  }
  // Unwind: at each step the side to move may decline to recapture.
  for (let d = gain.length - 1; d > 0; d--) {
    gain[d - 1] = -Math.max(-gain[d - 1], gain[d]);
  }
  return gain[0] + 0; // normalise the -0 an even trade unwinds to
}

/**
 * Pieces of `color` the opponent can win material from right now. Three ways
 * that happens, each worded differently for the player:
 *   - undefended: nothing protects it at all;
 *   - cheaper-attacker: something worth less is attacking it;
 *   - outnumbered: defended, but attacked more times than it is defended
 *     (or defended only by pieces too valuable to recapture with).
 * Decided by exchangeGain, so a piece that is attacked but safely defended
 * is left alone — the coach never cries wolf about a trade.
 */
export function hangingPieces(board, color) {
  const enemy = opposite(color);
  const hanging = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece || piece[0] !== color || piece[1] === "k") continue;
      const attack = attackers(board, r, c, enemy);
      if (attack.length === 0) continue;
      if (exchangeGain(board, r, c, enemy) <= 0) continue;
      const defense = attackers(board, r, c, color);
      const cheapest = Math.min(...attack.map((a) => PIECE_VALUES[a.piece[1]]));
      const reason =
        defense.length === 0
          ? "undefended"
          : cheapest < PIECE_VALUES[piece[1]]
            ? "cheaper-attacker"
            : "outnumbered";
      hanging.push({ r, c, piece, reason });
    }
  }
  return hanging;
}

/**
 * Forks by `byColor`: a single piece attacking two or more targets that
 * each matter (a king, a more valuable piece, or an undefended piece).
 */
export function findForks(board, byColor) {
  const targetsByAttacker = new Map();
  for (const move of generateMoves(board, byColor)) {
    if (!move.captured) continue;
    const attackerValue = PIECE_VALUES[move.piece[1]];
    const victimValue = PIECE_VALUES[move.captured[1]];
    const victimDefended =
      attackers(board, move.toR, move.toC, opposite(byColor)).length > 0;
    const matters =
      move.captured[1] === "k" || victimValue > attackerValue || !victimDefended;
    if (!matters) continue;
    const key = `${move.fromR},${move.fromC}`;
    if (!targetsByAttacker.has(key)) {
      targetsByAttacker.set(key, {
        r: move.fromR, c: move.fromC, piece: move.piece, targets: [],
      });
    }
    targetsByAttacker.get(key).targets.push({
      r: move.toR, c: move.toC, piece: move.captured,
    });
  }
  return [...targetsByAttacker.values()].filter((f) => f.targets.length >= 2);
}

/**
 * Pieces of `color` pinned to their own king: from the king, walk each
 * ray; if the first piece met is friendly and the next one beyond it is
 * an enemy slider moving on that line, the friendly piece cannot move.
 */
export function findPins(board, color) {
  const king = findKing(board, color);
  if (!king) return [];
  const pins = [];
  const scan = (dirs, sliderTypes) => {
    for (const [dr, dc] of dirs) {
      let r = king.r + dr, c = king.c + dc;
      let shield = null;
      while (onBoard(r, c)) {
        const p = board[r][c];
        if (p) {
          if (!shield) {
            if (p[0] !== color) break;
            shield = { r, c, piece: p };
          } else {
            if (p[0] !== color && sliderTypes.includes(p[1])) {
              pins.push({ ...shield, by: { r, c, piece: p } });
            }
            break;
          }
        }
        r += dr; c += dc;
      }
    }
  };
  scan(BISHOP_DIRS, ["b", "q"]);
  scan(ROOK_DIRS, ["r", "q"]);
  return pins;
}

/* ------------------------------------------------------------------ */
/* Grading                                                             */
/* ------------------------------------------------------------------ */

/**
 * Centipawns to a win probability in 0..1 — the standard logistic behind
 * every eval bar. Lives here because grading is built on it; share.js
 * re-exports it for the game card.
 */
export function winProbability(cp) {
  if (!Number.isFinite(cp)) return 0.5;
  return 1 / (1 + Math.pow(10, -cp / 400));
}

/** The mover's winning chances, in percent, for a White-relative score. */
export function winChance(cp, color = WHITE) {
  const p = winProbability(cp);
  return 100 * (color === WHITE ? p : 1 - p);
}

/**
 * How many centipawns a move gave up, from the mover's point of view.
 * Engine scores are always from White's perspective, so Black's loss is the
 * inverse. Kept for *describing* a mistake ("it cost about a pawn"); grades
 * are decided by winLoss below.
 */
export function lossFor(bestScore, playedScore, color = WHITE) {
  return color === WHITE ? bestScore - playedScore : playedScore - bestScore;
}

/**
 * How many points of winning chance a move gave up, 0..100.
 *
 * This is what a grade should measure, because a pawn is not worth the same
 * in every position. Going from +12 to +9 costs three pawns and changes
 * nothing — the game is still won — while going from level to −1.5 costs a
 * pawn and a half and a fifth of your chances. Raw centipawns called the
 * first a Mistake and the second an Inaccuracy; this gets both right.
 */
export function winLoss(bestScore, playedScore, color = WHITE) {
  return winChance(bestScore, color) - winChance(playedScore, color);
}

/** Everything a grade needs, computed once: both scales and who moved. */
export function moveGrade(bestScore, playedScore, color = WHITE) {
  return {
    loss: lossFor(bestScore, playedScore, color),
    wpLoss: winLoss(bestScore, playedScore, color),
  };
}

/**
 * A centipawn loss with no position attached is read as if the game were
 * level — the case the old thresholds were designed around. Only callers with
 * nothing better use it; anything that knows the scores passes them.
 */
const levelWinLoss = (cpLoss) => 50 - winChance(-cpLoss, WHITE);

/**
 * The single source of truth for grade thresholds — used by live coaching,
 * the habit tracker, the review, the walkthrough and the game card, so a
 * move can never be called a "Mistake" in one panel and an "Inaccuracy" in
 * another.
 *
 * Takes a grade record ({ wpLoss } from moveGrade, or the review's grades,
 * which carry it) or, for callers with no scores, a bare centipawn loss.
 * Thresholds are chess.com's, in points of winning chance: 2 / 5 / 10 / 20.
 */
export function verdictForLoss(arg) {
  const loss = typeof arg === "number" ? arg : arg?.loss;
  const wpLoss =
    typeof arg === "number"
      ? levelWinLoss(arg)
      : arg?.wpLoss ?? levelWinLoss(arg?.loss ?? 0);
  const out = (verdict, tone, bucket) => ({ verdict, tone, bucket, loss, wpLoss });
  if (wpLoss <= 2) return out("Excellent", "good", "best");
  if (wpLoss <= 5) return out("Good move", "good", "good");
  if (wpLoss <= 10) return out("Inaccuracy", "warn", "inaccuracy");
  if (wpLoss <= 20) return out("Mistake", "bad", "mistake");
  return out("Blunder", "bad", "blunder");
}

/** Grade the player's move against the engine's best in the same position. */
export function classifyMove(bestScore, playedScore, color = WHITE) {
  return verdictForLoss(moveGrade(bestScore, playedScore, color));
}

/**
 * Was the best move also the *only* good one? True when the second-best move
 * would itself have been a Mistake — the moves worth celebrating, because
 * finding them took more than avoiding errors.
 */
export function isOnlyMove(bestScore, secondScore, color = WHITE) {
  if (secondScore == null || !Number.isFinite(secondScore)) return false;
  return winLoss(bestScore, secondScore, color) > 10;
}

/**
 * Accuracy, 0..100, from the winning chance each move gave up — lichess's
 * published per-move formula, averaged. One definition for the review, the
 * blitz pressure report and the game card.
 */
export function accuracyOf(grades) {
  if (!grades.length) return null;
  const perMove = grades.map((g) => {
    const w = Math.max(0, verdictForLoss(g).wpLoss);
    return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * w) - 3.1669));
  });
  return Math.round(perMove.reduce((a, b) => a + b, 0) / perMove.length);
}

const pieceLabel = (piece) => PIECE_NAMES[piece[1]];

/**
 * Everything the player (`color`, default White) should worry about right
 * now, as readable warnings, the squares to highlight on the board, and
 * red attacker→target arrows that show each threat's direction.
 */
export function threatReport(board, color = WHITE) {
  const enemy = opposite(color);
  const warnings = [];
  const squares = [];
  const arrows = [];

  for (const h of hangingPieces(board, color)) {
    squares.push({ r: h.r, c: h.c });
    for (const a of attackers(board, h.r, h.c, enemy)) {
      arrows.push({ from: [a.r, a.c], to: [h.r, h.c], color: "red" });
    }
    const where = `Your ${pieceLabel(h.piece)} on ${squareName(h.r, h.c)}`;
    warnings.push(
      h.reason === "undefended"
        ? `${where} is attacked and nothing defends it.`
        : h.reason === "cheaper-attacker"
          ? `${where} is attacked by something cheaper — move it or lose material.`
          : `${where} is attacked more times than it is defended — it would be lost in the exchanges.`
    );
  }

  for (const f of findForks(board, enemy)) {
    squares.push({ r: f.r, c: f.c });
    for (const t of f.targets) {
      arrows.push({ from: [f.r, f.c], to: [t.r, t.c], color: "red" });
    }
    const targets = f.targets
      .map((t) => `${pieceLabel(t.piece)} on ${squareName(t.r, t.c)}`)
      .join(" and ");
    warnings.push(
      `Fork! The ${pieceLabel(f.piece)} on ${squareName(f.r, f.c)} attacks your ${targets} at the same time.`
    );
  }

  const king = findKing(board, color);
  for (const p of findPins(board, color)) {
    squares.push({ r: p.r, c: p.c });
    if (king) {
      // One arrow along the whole pin line: it passes through the pinned
      // piece on its way to the king, which is exactly the point.
      arrows.push({ from: [p.by.r, p.by.c], to: [king.r, king.c], color: "red" });
    }
    warnings.push(
      `Your ${pieceLabel(p.piece)} on ${squareName(p.r, p.c)} is pinned to your king by the ${pieceLabel(p.by.piece)} on ${squareName(p.by.r, p.by.c)} — it can't move.`
    );
  }

  return { warnings, squares, arrows };
}

/* ------------------------------------------------------------------ */
/* Explaining lines                                                    */
/* ------------------------------------------------------------------ */

/**
 * What a move *does*, in plain words, in the position it is played in.
 * `perspective` is the player being spoken to, so the same capture reads
 * "wins the knight on e5" when it is theirs and "takes your knight on e5"
 * when it is the opponent's.
 */
export function describeMove(board, move, perspective = move.piece[0]) {
  if (!move) return "";
  const mine = move.piece[0] === perspective;
  if (move.castle) return mine ? "castles the king into safety" : "castles";
  const after = applyMove(board, move);
  const target = move.captured
    ? `${mine ? "the" : "your"} ${PIECE_NAMES[move.captured[1]]} on ${squareName(move.toR, move.toC)}`
    : null;
  if (inCheck(after, opposite(move.piece[0]))) {
    return target ? `takes ${target} with check` : "gives check, which forces the reply";
  }
  if (target) return mine ? `wins ${target}` : `takes ${target}`;
  if (move.promotion) return `promotes to a ${PIECE_NAMES[move.promotion[1]]}`;
  const home = move.piece[0] === WHITE ? 7 : 0;
  if (mine && move.fromR === home && (move.piece[1] === "n" || move.piece[1] === "b")) {
    return "brings a new piece into the game";
  }
  return `moves the ${PIECE_NAMES[move.piece[1]]} to ${squareName(move.toR, move.toC)}`;
}

const valueOf = (piece) => PIECE_VALUES[piece[1]];
const pieceList = (pieces) => {
  const names = pieces
    .sort((a, b) => valueOf(b) - valueOf(a))
    .map((p) => `a ${PIECE_NAMES[p[1]]}`);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
};

/**
 * Narrate a line the engine expects, for `player`, starting from `board`
 * with `line[0]` to move. Every statement is computed from the moves
 * themselves — notation by replaying them, the threat from threatReport, the
 * material from the captures — so the coach cannot describe a line it did
 * not actually see.
 *
 *   {
 *     moves:  ["Qd4", "Nf3", "Qxb2"],      // short algebraic, in order
 *     first:  "takes your knight on e5",  // what the first move does
 *     threat: "Fork! The queen on d4 …",   // what is wrong for `player` after it, if anything
 *     result: "you lose a knight and win a pawn",  // only if material changed
 *     arrows: [{ from, to, color: "orange", label: 1 }, …],
 *   }
 *
 * `extraCaptures` lets the caller count a capture made just before the line
 * (the player's own move, when explaining what went wrong with it).
 */
export function explainLine(board, line, player, { maxPlies = 4, extraCaptures = [] } = {}) {
  const shown = (line || []).slice(0, maxPlies);
  const moves = [];
  const arrows = [];
  const lost = [];
  const won = [...extraCaptures];
  let b = board;
  let first = "";
  let threat = null;
  let forcing = false;
  shown.forEach((move, i) => {
    moves.push(moveToString(move, b));
    if (i === 0) first = describeMove(b, move, player);
    if (move.captured) (move.piece[0] === player ? won : lost).push(move.captured);
    arrows.push({ from: [move.fromR, move.fromC], to: [move.toR, move.toC], color: "orange", label: i + 1 });
    b = applyMove(b, move);
    if (i === 0) {
      threat = threatReport(b, player).warnings[0] || null;
      forcing = !!move.captured || inCheck(b, opposite(move.piece[0]));
    }
  });
  let result = null;
  if (lost.length || won.length) {
    const parts = [];
    if (lost.length) parts.push(`you lose ${pieceList(lost)}`);
    if (won.length) parts.push(`${lost.length ? "" : "you "}win ${pieceList(won)}`);
    result = parts.join(" and ");
  }
  // Nothing changes hands, nothing is attacked, the reply is not a capture or
  // a check: the line is real but the mistake is positional, and narrating
  // "Black answers Nc6, which moves the knight" would only sound like a
  // reason without being one.
  const quiet = !result && !threat && !forcing;
  return { moves, first, threat, result, arrows, quiet };
}

/** Rough worth of what changed hands in a line, for `player`. */
const PIECE_WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/**
 * explainLine for a move that cost something. When nothing happens in the
 * first few moves, read on: a teacher that looks far ahead often objects to
 * something several moves away, and "it's positional" would be untrue. Then
 * `later` is set, and the line runs to where the damage is done.
 */
export function explainMistake(board, line, player, options = {}) {
  const near = explainLine(board, line, player, options);
  if (!near.quiet) return near;
  let balance = (options.extraCaptures || []).reduce((sum, p) => sum + PIECE_WORTH[p[1]], 0);
  for (const [i, move] of (line || []).slice(0, 10).entries()) {
    if (!move.captured) continue;
    balance += PIECE_WORTH[move.captured[1]] * (move.piece[0] === player ? 1 : -1);
    const next = line[i + 1];
    // Not in the middle of a trade: the piece may be taken straight back.
    const trading = next?.captured && next.toR === move.toR && next.toC === move.toC;
    if (balance < 0 && !trading) {
      return { ...explainLine(board, line, player, { ...options, maxPlies: i + 1 }), later: true };
    }
  }
  return near;
}

/* ------------------------------------------------------------------ */
/* Before the move: a question, and a blunder check                    */
/* ------------------------------------------------------------------ */

const COLOR_WORD = { w: "White", b: "Black" };

/**
 * One question for the player to ask themselves before moving, chosen from
 * what is actually true of the position — the order is the order a strong
 * player checks things in: threats against me, what their last move did,
 * forcing moves for me, then my worst piece.
 *
 * It points without telling: it says *that* something can be won, never
 * which move wins it. The hint ladder is there for telling.
 */
export function socraticPrompt(board, color, ctx = EMPTY_CONTEXT, lastMove = null) {
  const enemy = opposite(color);

  const hanging = hangingPieces(board, color);
  if (hanging.length) {
    const h = hanging[0];
    return `Your ${PIECE_NAMES[h.piece[1]]} on ${squareName(h.r, h.c)} is in trouble. Move it, defend it — or is there something stronger?`;
  }

  // What did their last move point at? A newly attacked piece that is still
  // adequately defended is worth a glance, not an alarm.
  if (lastMove && lastMove.piece[0] === enemy) {
    const piece = board[lastMove.toR][lastMove.toC];
    const targets = [];
    if (piece) {
      for (const m of generateMoves(board, enemy, ctx)) {
        if (m.fromR === lastMove.toR && m.fromC === lastMove.toC && m.captured && m.captured[1] !== "p") {
          targets.push(m.captured);
        }
      }
    }
    if (targets.length) {
      const named = [...new Set(targets.map((t) => PIECE_NAMES[t[1]]))];
      return `${COLOR_WORD[enemy]}'s last move eyes your ${named.join(" and ")}. Is that a real threat, or is it covered?`;
    }
  }

  const moves = legalMoves(board, color, ctx);
  // Material that is there for the taking.
  if (moves.some((m) => m.captured && exchangeGain(board, m.toR, m.toC, color) > 0)) {
    return `One of ${COLOR_WORD[enemy]}'s pieces can be won. Can you find which?`;
  }
  // Checks — the first forcing moves to look at.
  if (moves.some((m) => inCheck(applyMove(board, m), enemy))) {
    return "You have a check available. Look at every check first: does any of them win something?";
  }

  // Pieces still on the square they started on are not "badly placed" —
  // they are undeveloped, and that wants a different question. A rook on a1
  // reaches nothing in every opening; saying so teaches nothing.
  const home = color === WHITE ? 7 : 0;
  const atHome = (r, c, p) =>
    r === home &&
    ((p[1] === "n" && (c === 1 || c === 6)) ||
      (p[1] === "b" && (c === 2 || c === 5)) ||
      (p[1] === "r" && (c === 0 || c === 7)));
  const undevelopedMinors = [1, 2, 5, 6].filter((c) => {
    const p = board[home][c];
    return p && p[0] === color && atHome(home, c, p) && "nb".includes(p[1]);
  }).length;
  if (undevelopedMinors >= 2) {
    return `${undevelopedMinors} of your minor pieces haven't moved yet. Which one can join the game with a purpose?`;
  }

  // The piece doing least, among those that have moved. Minor pieces and rooks
  // only: a king or pawn with few moves is usually exactly where it should be.
  let worst = null;
  const all = generateMoves(board, color, ctx);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p[0] !== color || !"nbr".includes(p[1]) || atHome(r, c, p)) continue;
      const reach = all.filter((m) => m.fromR === r && m.fromC === c).length;
      if (!worst || reach < worst.reach) worst = { r, c, p, reach };
    }
  }
  if (worst && worst.reach <= 2) {
    return `Your ${PIECE_NAMES[worst.p[1]]} on ${squareName(worst.r, worst.c)} can only reach ${worst.reach} square${worst.reach === 1 ? "" : "s"}. Where would it do more?`;
  }
  return "No tactics jump out. Which of your pieces is least active, and how could it improve?";
}

/**
 * Would this move throw something away? Checked before the move is played,
 * when blunder check is on, so the player gets one chance to look again.
 *
 * Two things only, both cheap and both certain:
 *   - it allows mate in one;
 *   - it leaves a piece the opponent can legally take and come out ahead,
 *     by more than the move itself captured (taking a queen and leaving a
 *     knight loose is not a blunder).
 *
 * Returns null, or { kind, text, square } — square being where to look.
 */
export function blunderCheck(board, move, color, ctx = EMPTY_CONTEXT) {
  const enemy = opposite(color);
  const after = applyMove(board, move);
  const afterCtx = nextContext(ctx, move);
  const replies = legalMoves(after, enemy, afterCtx);

  for (const reply of replies) {
    const b = applyMove(after, reply);
    if (getGameStatus(b, color, nextContext(afterCtx, reply)) === "checkmate") {
      return {
        kind: "mate",
        text: `This allows checkmate: ${moveToString(reply, after)}.`,
        square: { r: reply.toR, c: reply.toC },
      };
    }
  }

  const gained = move.captured ? PIECE_VALUES[move.captured[1]] : 0;
  let worst = null;
  for (const h of hangingPieces(after, color)) {
    // Hanging only counts if they can actually take it — in check they may
    // have no legal move that does.
    if (!replies.some((r) => r.toR === h.r && r.toC === h.c && r.captured)) continue;
    const loss = exchangeGain(after, h.r, h.c, enemy);
    if (loss > gained && (!worst || loss > worst.loss)) worst = { ...h, loss };
  }
  if (worst) {
    const where = `${PIECE_NAMES[worst.piece[1]]} on ${squareName(worst.r, worst.c)}`;
    const why =
      worst.reason === "undefended"
        ? "nothing defends it"
        : worst.reason === "cheaper-attacker"
          ? "something cheaper attacks it"
          : "it is attacked more times than it is defended";
    return {
      kind: "hanging",
      text: `After this, your ${where} can be taken — ${why}.`,
      square: { r: worst.r, c: worst.c },
    };
  }
  return null;
}
