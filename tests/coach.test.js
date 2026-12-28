/**
 * Teacher-mode coach tests. Run with: npm test
 */
import assert from "node:assert/strict";
import { WHITE, BLACK } from "../src/engine.js";
import {
  hangingPieces,
  findForks,
  findPins,
  classifyMove,
  winChance,
  winLoss,
  accuracyOf,
  verdictForLoss,
  isOnlyMove,
  threatReport,
} from "../src/coach.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

/** Build an 8×8 board from { e4: "wp", ... } (same helper as lessons.js). */
function pos(pieces) {
  const board = Array.from({ length: 8 }, () => Array(8).fill(""));
  for (const [sq, piece] of Object.entries(pieces)) {
    board[8 - Number(sq[1])][sq.charCodeAt(0) - 97] = piece;
  }
  return board;
}

test("hanging piece: undefended bishop attacked by a rook is flagged", () => {
  const board = pos({ d4: "wb", d8: "br", h8: "bk", e1: "wk" });
  const hanging = hangingPieces(board, WHITE);
  assert.equal(hanging.length, 1);
  assert.equal(hanging[0].piece, "wb");
  assert.equal(hanging[0].reason, "undefended");
});

test("hanging piece: defended queen attacked by a pawn is still flagged", () => {
  // Queen on d4 defended by the rook on d1, but the pawn on c5 attacks it.
  const board = pos({ d4: "wq", d1: "wr", c5: "bp", h8: "bk", h1: "wk" });
  const hanging = hangingPieces(board, WHITE);
  assert.equal(hanging.length, 1);
  assert.equal(hanging[0].piece, "wq");
  assert.equal(hanging[0].reason, "cheaper-attacker");
});

test("fork: knight attacking king and rook is detected", () => {
  const board = pos({ c7: "wn", a8: "bk", e8: "br", g1: "wk" });
  const forks = findForks(board, WHITE);
  assert.equal(forks.length, 1);
  assert.equal(forks[0].piece, "wn");
  assert.equal(forks[0].targets.length, 2);
});

test("pin: knight in front of its king on a bishop's diagonal is pinned", () => {
  const board = pos({ g4: "bb", f3: "wn", e2: "wk", g8: "bk" });
  const pins = findPins(board, WHITE);
  assert.equal(pins.length, 1);
  assert.equal(pins[0].piece, "wn");
  assert.equal(pins[0].by.piece, "bb");
});

test("classifyMove grades by winning chance lost, not raw centipawns", () => {
  // Near a level position the scale behaves the way you would expect.
  assert.equal(classifyMove(0, 0).verdict, "Excellent");
  assert.equal(classifyMove(0, -25).verdict, "Good move");
  assert.equal(classifyMove(0, -50).verdict, "Inaccuracy");
  assert.equal(classifyMove(0, -100).verdict, "Mistake");
  assert.equal(classifyMove(0, -300).verdict, "Blunder");

  // The point of the change: the same centipawns mean different things.
  // Three pawns thrown away in a long-won game change almost nothing…
  assert.equal(classifyMove(1200, 900).verdict, "Excellent");
  // …while barely more than a pawn from a level position is a real mistake.
  assert.equal(classifyMove(0, -120).verdict, "Mistake");

  // Black's chances are the mirror image.
  assert.equal(classifyMove(0, 300, BLACK).verdict, "Blunder");
  assert.equal(classifyMove(-1200, -900, BLACK).verdict, "Excellent");
});

test("winning chances, accuracy and only moves", () => {
  assert.equal(winChance(0), 50);
  assert.ok(Math.abs(winChance(300, WHITE) + winChance(300, BLACK) - 100) < 1e-9);
  assert.ok(winLoss(0, -150) > 20 - 0.5 && winLoss(0, -150) < 21, "a pawn and a half from level ≈ 20%");
  assert.ok(winLoss(1200, 900) < 1, "three pawns from +12 ≈ nothing");

  assert.equal(accuracyOf([{ wpLoss: 0 }, { wpLoss: 0 }]), 100);
  assert.equal(accuracyOf([]), null);
  assert.ok(accuracyOf([{ wpLoss: 2 }]) > accuracyOf([{ wpLoss: 20 }]));
  // A bare centipawn loss is read as if from a level position.
  assert.equal(verdictForLoss(0).bucket, "best");
  assert.equal(verdictForLoss(500).bucket, "blunder");

  // Only move: the best was the only good one when second-best was a mistake.
  assert.equal(isOnlyMove(50, -200), true);
  assert.equal(isOnlyMove(50, 40), false, "two good moves — neither is the only one");
  assert.equal(isOnlyMove(50, null), false, "a single legal move is forced, not found");
});

test("threatReport bundles warnings with squares to highlight", () => {
  const board = pos({ d4: "wb", d8: "br", h8: "bk", e1: "wk" });
  const report = threatReport(board);
  assert.equal(report.warnings.length, 1);
  assert.match(report.warnings[0], /bishop on d4/);
  assert.deepEqual(report.squares, [{ r: 4, c: 3 }]);
});

test("a quiet position produces no warnings", () => {
  const report = threatReport(pos({ e1: "wk", e8: "bk", e2: "wp", e7: "bp" }));
  assert.equal(report.warnings.length, 0);
});

console.log(`\n${passed} tests passed.`);
