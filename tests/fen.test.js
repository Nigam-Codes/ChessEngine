/**
 * Positions and moves as text. Run with: npm test
 */
import assert from "node:assert/strict";
import {
  initialBoard, initialContext, legalMoves, applyMove, nextContext, opposite, WHITE, BLACK,
} from "../src/engine.js";
import { toFen, fromFen, findUci, playLine, startPosition } from "../src/fen.js";
import { moveToUci } from "../src/online.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

test("the starting position is the FEN everyone knows", () => {
  assert.equal(toFen(initialBoard(), WHITE, initialContext()), START);
  assert.deepEqual(fromFen(START).board, startPosition().board);
});

test("en passant, lost castling rights and the fifty-move count all make it across", () => {
  const e4 = playLine("e2e4");
  assert.match(toFen(e4.board, e4.turn, e4.ctx), / b KQkq (e3|-) 0 1$/);
  const ep = playLine("e2e4 g8f6 e4e5 d7d5");
  assert.match(toFen(ep.board, ep.turn, ep.ctx), / w KQkq d6 0 1$/);
  const king = playLine("e2e4 e7e5 e1e2 g8f6");
  assert.match(toFen(king.board, king.turn, king.ctx), / w kq - 2 1$/);
});

test("a position survives the round trip, all through a random game", () => {
  // A small fixed-seed generator, so a failure can be reproduced.
  let seed = 7;
  const next = (n) => (seed = (seed * 48271) % 2147483647) % n;
  let { board, turn, ctx } = startPosition();
  for (let i = 0; i < 160; i++) {
    const back = fromFen(toFen(board, turn, ctx));
    assert.deepEqual(back.board, board);
    assert.equal(back.turn, turn);
    const names = (b, t, c) => legalMoves(b, t, c).map(moveToUci).sort();
    const moves = legalMoves(board, turn, ctx);
    assert.deepEqual(names(back.board, back.turn, back.ctx), moves.map(moveToUci).sort());
    if (moves.length === 0) break;
    const move = moves[next(moves.length)];
    board = applyMove(board, move);
    ctx = nextContext(ctx, move);
    turn = opposite(turn);
  }
});

test("coordinate moves are found only when they are legal", () => {
  const { board, turn, ctx } = startPosition();
  assert.ok(findUci(board, turn, ctx, "g1f3"));
  assert.equal(findUci(board, turn, ctx, "g1g3"), null);
  assert.equal(findUci(board, turn, ctx, "e7e5"), null);
  const promo = fromFen("8/P6k/8/8/8/8/8/K7 w - - 0 1");
  assert.equal(findUci(promo.board, promo.turn, promo.ctx, "a7a8n").promotion, "wn");
});

test("a line is logged the way the game logs it, and an illegal one is refused", () => {
  const { plies, turn } = playLine("e2e4 e7e5 g1f3");
  assert.deepEqual(plies.map((p) => p.color), [WHITE, BLACK, WHITE]);
  assert.equal(turn, BLACK);
  assert.throws(() => playLine("e2e4 e7e5 e4e5"), /illegal move e4e5/);
});

console.log(`\n${passed} tests passed.`);
