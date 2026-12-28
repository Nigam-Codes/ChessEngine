/**
 * The teacher's reasoning: the line the engine expects, the timed deeper
 * search, the exchange simulation behind "this piece is hanging", and the
 * narration built on them. Run with: npm test
 *
 * The rule under test throughout is the walkthrough's: nothing is invented.
 * Every claim the coach makes must come from a line the engine actually saw.
 */
import assert from "node:assert/strict";
import {
  bestMove,
  bestMoveWithin,
  legalMoves,
  applyMove,
  initialBoard,
  initialContext,
  EMPTY_CONTEXT,
  WHITE,
  BLACK,
} from "../src/engine.js";
import {
  exchangeGain,
  hangingPieces,
  threatReport,
  explainLine,
  describeMove,
  socraticPrompt,
  blunderCheck,
} from "../src/coach.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

const E = "";
function pos(pieces) {
  const board = Array.from({ length: 8 }, () => Array(8).fill(E));
  for (const [sq, piece] of Object.entries(pieces)) {
    board[8 - Number(sq[1])][sq.charCodeAt(0) - 97] = piece;
  }
  return board;
}
const at = (n) => [8 - Number(n[1]), n.charCodeAt(0) - 97];
const find = (board, color, from, to, ctx = EMPTY_CONTEXT) => {
  const [fr, fc] = at(from);
  const [tr, tc] = at(to);
  return legalMoves(board, color, ctx).find(
    (m) => m.fromR === fr && m.fromC === fc && m.toR === tr && m.toC === tc
  );
};
const same = (a, b) => a.fromR === b.fromR && a.fromC === b.fromC && a.toR === b.toR && a.toC === b.toC;

/** Replay a line, asserting every move in it is legal when it is played. */
function replay(board, color, ctx, line) {
  let b = board;
  let side = color;
  for (const move of line) {
    assert.ok(
      legalMoves(b, side, ctx).some((m) => same(m, move)),
      "every move in an expected line must be legal at its turn"
    );
    b = applyMove(b, move);
    side = side === WHITE ? BLACK : WHITE;
  }
  return b;
}

/* ---------------- The expected line ---------------- */

test("every candidate carries the line the engine expects after it, and it is legal", () => {
  const board = initialBoard();
  const ctx = initialContext();
  const result = bestMove(board, WHITE, 3, ctx);
  assert.ok(result.line.length >= 3, "a depth-3 search should see at least three plies");
  assert.ok(same(result.line[0], result.move), "the line starts with the chosen move");
  // Castling rights change along the line, so replay with an empty context —
  // nothing in the first moves of a game castles.
  replay(board, WHITE, ctx, result.line);
  for (const cand of result.candidates) {
    assert.ok(Array.isArray(cand.pv), "each candidate has its own line");
  }
});

test("the line after a blunder shows the punishment", () => {
  // White's knight on d4 can step to c6, where the pawn on b7 takes it.
  const board = pos({ e1: "wk", d4: "wn", b7: "bp", h8: "bk" });
  const analysis = bestMove(board, WHITE, 3, EMPTY_CONTEXT);
  const blunder = analysis.allMoves.find((m) => same(m.move, find(board, WHITE, "d4", "c6")));
  assert.ok(blunder.pv.length >= 1, "the engine expects a reply");
  const reply = blunder.pv[0];
  assert.equal(reply.piece, "bp", "the expected reply is the pawn…");
  assert.equal(reply.captured, "wn", "…taking the knight");
});

test("searching longer never searches shallower, and stops for the clock", () => {
  const board = initialBoard();
  const ctx = initialContext();
  const quick = bestMoveWithin(board, WHITE, ctx, { minDepth: 2, maxDepth: 6, budgetMs: 1 });
  assert.equal(quick.depth, 2, "with no time to spare it does exactly the minimum");
  // An endgame with three pieces is cheap, so the same budget goes deeper.
  const sparse = pos({ e1: "wk", e2: "wp", e8: "bk" });
  const deep = bestMoveWithin(sparse, WHITE, EMPTY_CONTEXT, { minDepth: 3, maxDepth: 6, budgetMs: 400 });
  assert.ok(deep.depth > 3, `a sparse endgame should be searched deeper (got ${deep.depth})`);
});

/* ---------------- Exchanges ---------------- */

test("an undefended piece is lost; a defended one attacked by its equal is not", () => {
  // A white knight on e5 attacked by a black knight.
  const loose = pos({ e1: "wk", e5: "wn", f7: "bn", h8: "bk" });
  assert.equal(exchangeGain(loose, ...at("e5"), BLACK), 320);
  const guarded = pos({ e1: "wk", e5: "wn", d4: "wp", f7: "bn", h8: "bk" });
  assert.equal(exchangeGain(guarded, ...at("e5"), BLACK), 0, "knight for knight is a trade, not a loss");
  assert.equal(hangingPieces(guarded, WHITE).length, 0, "the coach must not cry wolf about a trade");
});

test("attacked twice, defended only by the queen: the knight is lost", () => {
  // The old check missed this: nothing cheaper attacks it, and it *is*
  // defended — but recapturing with the queen loses the queen.
  const board = pos({ e1: "wk", e4: "wn", e2: "wq", c5: "bn", f6: "bn", h8: "bk" });
  assert.ok(exchangeGain(board, ...at("e4"), BLACK) > 0);
  const [hanging] = hangingPieces(board, WHITE);
  assert.equal(hanging.reason, "outnumbered");
  assert.match(threatReport(board, WHITE).warnings[0], /attacked more times than it is defended/);
});

test("a battery joins in: the rook behind the rook counts", () => {
  // Black doubles rooks on the e-file against a pawn defended once by a rook.
  // Only the front rook attacks directly; the one behind it is an x-ray.
  const board = pos({ g1: "wk", e4: "wp", e1: "wr", e7: "br", e8: "br", h8: "bk" });
  // Without the rook behind it, RxP, RxR is an even trade of sorts for Black;
  // with it, Black wins the pawn.
  assert.ok(exchangeGain(board, ...at("e4"), BLACK) > 0, "the second rook should win the pawn");
});

/* ---------------- Narration ---------------- */

test("a line is narrated from what happens in it", () => {
  const board = pos({ e1: "wk", d4: "wn", b7: "bp", h8: "bk" });
  const played = find(board, WHITE, "d4", "c6");
  const after = applyMove(board, played);
  const reply = find(after, BLACK, "b7", "c6");
  const story = explainLine(after, [reply], WHITE);
  assert.deepEqual(story.moves, ["bxc6"]);
  assert.equal(story.first, "takes your knight on c6");
  assert.equal(story.result, "you lose a knight");
  assert.equal(story.arrows[0].label, 1);
  assert.equal(story.arrows[0].color, "orange");
});

test("captures you make in the line count as wins, and quiet lines claim nothing", () => {
  const board = pos({ e1: "wk", d1: "wq", d7: "bp", h8: "bk" });
  const take = find(board, WHITE, "d1", "d7");
  assert.equal(explainLine(board, [take], WHITE).result, "you win a pawn");
  const quiet = find(board, WHITE, "e1", "e2");
  assert.equal(explainLine(board, [quiet], WHITE).result, null, "no captures, no material claim");
});

test("describing a move depends on whose it is", () => {
  const board = pos({ e1: "wk", e4: "wp", d5: "bp", h8: "bk" });
  const exd5 = find(board, WHITE, "e4", "d5");
  assert.equal(describeMove(board, exd5, WHITE), "wins the pawn on d5");
  assert.equal(describeMove(board, exd5, BLACK), "takes your pawn on d5");
});

/* ---------------- The question before the move ---------------- */

test("the coach's question comes from the position, in the order a player checks", () => {
  // A piece in trouble comes first.
  const loose = pos({ e1: "wk", c3: "wn", b4: "bp", h8: "bk" });
  assert.match(socraticPrompt(loose, WHITE), /knight on c3 is in trouble/);

  // Something to win, named only as "something" — the question must not
  // give the answer away.
  const prize = pos({ e1: "wk", d1: "wq", d7: "bn", h8: "bk" });
  const q = socraticPrompt(prize, WHITE);
  assert.match(q, /can be won/);
  assert.doesNotMatch(q, /d7|knight/, "it points, it doesn't tell");

  // A check, when nothing can be won.
  const check = pos({ e1: "wk", a1: "wr", h8: "bk", g7: "bp", h7: "bp" });
  assert.match(socraticPrompt(check, WHITE), /check/i);

  // A buried piece — one that has moved and ended up doing nothing.
  const buried = pos({ g1: "wk", h3: "wn", g2: "wp", h2: "wp", g5: "wp", f2: "wp", a8: "bk" });
  assert.match(socraticPrompt(buried, WHITE), /knight on h3 can only reach/);
});

test("in the opening the question is about development, not 'buried' rooks", () => {
  // After 1. e4 e5 every rook and most minors reach nothing — because they
  // have not moved yet, which is a different problem with a different question.
  let b = initialBoard();
  const ctx = initialContext();
  b = applyMove(b, find(b, WHITE, "e2", "e4", ctx));
  b = applyMove(b, find(b, BLACK, "e7", "e5", ctx));
  const q = socraticPrompt(b, WHITE, ctx);
  assert.doesNotMatch(q, /can only reach 0/);
  assert.match(q, /minor pieces haven't moved/);
});

test("their last move's target is pointed out", () => {
  // Black's bishop just landed on b4, eyeing the knight on c3 — which is
  // defended by the pawn, so it is a question, not an alarm.
  const board = pos({ e1: "wk", c3: "wn", b2: "wp", b4: "bb", h8: "bk" });
  const lastMove = { fromR: 0, fromC: 5, toR: 4, toC: 1, piece: "bb", captured: "" };
  assert.match(socraticPrompt(board, WHITE, EMPTY_CONTEXT, lastMove), /last move eyes your knight/);
});

/* ---------------- Blunder check ---------------- */

test("blunder check: a move that hangs the queen is caught, with where to look", () => {
  const board = pos({ e1: "wk", d1: "wq", c6: "bp", h8: "bk" });
  const blunder = find(board, WHITE, "d1", "d5"); // into the pawn's jaws
  const warn = blunderCheck(board, blunder, WHITE);
  assert.equal(warn.kind, "hanging");
  assert.match(warn.text, /your queen on d5 can be taken/);
  assert.deepEqual(warn.square, { r: 3, c: 3 });
  // A safe queen move is not.
  assert.equal(blunderCheck(board, find(board, WHITE, "d1", "d2"), WHITE), null);
});

test("blunder check: allowing mate in one is caught", () => {
  // Fool's mate: 1. f3 e5 2. g4?? Qh4#.
  let b = initialBoard();
  let ctx = initialContext();
  for (const [color, from, to] of [[WHITE, "f2", "f3"], [BLACK, "e7", "e5"]]) {
    const m = find(b, color, from, to, ctx);
    b = applyMove(b, m);
  }
  const g4 = find(b, WHITE, "g2", "g4", ctx);
  const warn = blunderCheck(b, g4, WHITE, ctx);
  assert.equal(warn.kind, "mate");
  assert.match(warn.text, /Qh4/);
});

test("blunder check stays quiet about good trades", () => {
  // Taking a queen with a knight that is then lost is a fine trade.
  const board = pos({ e1: "wk", f3: "wn", e5: "bq", d6: "bp", h8: "bk" });
  const take = find(board, WHITE, "f3", "e5");
  assert.equal(blunderCheck(board, take, WHITE), null);
});

console.log(`\n${passed} tests passed.`);
