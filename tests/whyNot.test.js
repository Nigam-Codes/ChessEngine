/**
 * Why a move isn't allowed. Run with: npm test
 *
 * The property test matters most: over thousands of positions there must be a
 * reason for every illegal move and none for a legal one, so the explanation
 * can never contradict the board.
 */
import assert from "node:assert/strict";
import {
  initialBoard, initialContext, legalMoves, applyMove, nextContext, opposite, inCheck,
  EMPTY_CONTEXT, WHITE,
} from "../src/engine.js";
import { whyIllegal, whyStuck } from "../src/whyNot.js";
import { pos } from "../src/drills.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

const at = (s) => ({ r: 8 - Number(s[1]), c: s.charCodeAt(0) - 97 });
const why = (pieces, from, to, ctx = EMPTY_CONTEXT) => whyIllegal(pos(pieces), WHITE, ctx, at(from), at(to));
const stuck = (pieces, sq) => whyStuck(pos(pieces), WHITE, EMPTY_CONTEXT, at(sq));

test("in check, a tempting capture is refused with the ways out", () => {
  assert.equal(
    why({ e1: "wk", a1: "wr", a7: "bq", e8: "br", g8: "bk" }, "a1", "a7"),
    "You're in check from the rook on e8, and taking the queen doesn't stop it. You have to move the king, capture the rook, or put a piece in between."
  );
});

test("blocking is only offered when the check can be blocked", () => {
  const knight = why({ g1: "wk", a2: "wp", f3: "bn", g8: "bk" }, "a2", "a3");
  assert.match(knight, /move the king or capture the knight\.$/);
  const beside = why({ g1: "wk", a2: "wp", g2: "bq", b7: "bb", g8: "bk" }, "a2", "a3");
  assert.match(beside, /move the king or capture the queen\.$/);
});

test("double check says only the king can move", () => {
  const text = why({ e1: "wk", g2: "wp", e8: "br", f3: "bn", g8: "bk" }, "g2", "f3");
  assert.match(text, /in check from the knight on f3 and the rook on e8/);
  assert.match(text, /only a king move can help\.$/);
});

test("a pinned piece is told what it is shielding the king from", () => {
  const board = { e1: "wk", e3: "wn", e8: "br", d5: "bq", g8: "bk" };
  assert.equal(why(board, "e3", "d5"), "The knight is pinned: if it goes there, the rook on e8 attacks your king.");
  assert.equal(stuck(board, "e3"), "This knight is pinned: move it, and the rook on e8 attacks your king.");
});

test("the king: protected pieces, attacked squares, the other king", () => {
  const board = { e4: "wk", d5: "bn", f5: "bn", g6: "bp", h7: "bk" };
  assert.match(why(board, "e4", "f5"), /can't take the knight on f5: the pawn on g6 protects it/);
  assert.match(why(board, "e4", "e3"), /can't go to e3: the knight on [df]5 attacks that square/);
  assert.match(why({ e4: "wk", e6: "bk" }, "e4", "e5"), /^Two kings can never stand next to each other/);
  assert.match(why({ e1: "wk", a1: "wr", a8: "bk" }, "a1", "b8"), /straight lines/);
});

test("each way castling can be refused has its own reason", () => {
  const ctx = { ...initialContext(), rights: { wk: true, wq: true, bk: false, bq: false } };
  const base = { e1: "wk", h1: "wr", c8: "bk" };
  assert.match(why({ ...base, f8: "br" }, "e1", "g1", ctx), /through an attacked square: the king would pass over f1, which the rook on f8 attacks/);
  assert.match(why({ ...base, g8: "br" }, "e1", "g1", ctx), /into check: g1 is attacked/);
  assert.match(why({ ...base, e8: "br" }, "e1", "g1", ctx), /while you're in check/);
  assert.match(why({ ...base, g1: "wn" }, "e1", "g1", ctx), /the knight on g1 is in the way/);
  assert.match(why(base, "e1", "g1"), /only allowed if neither the king nor that rook has moved/);
});

test("pawns: straight-ahead captures, empty diagonals, second double steps, going back", () => {
  const board = { e4: "wp", e5: "bp", a3: "wp", g1: "wk", g8: "bk" };
  assert.match(why(board, "e4", "e5"), /can't capture straight ahead\. The pawn on e5 just blocks it/);
  assert.match(why(board, "e4", "d5"), /only moves diagonally when it captures/);
  assert.match(why(board, "a3", "a5"), /two squares on its very first move/);
  assert.match(why(board, "a3", "a2"), /only ever move forward/);
  assert.match(stuck(board, "e4"), /^This pawn is blocked/);
});

test("sliders are told what is in the way; other squares get the piece's own rule", () => {
  const board = { a1: "wr", a6: "bn", a8: "bb", g1: "wk", g8: "bk" };
  assert.equal(why(board, "a1", "a8"), "The rook can't jump over the knight on a6. Only knights jump.");
  assert.match(why(board, "a1", "b2"), /^A rook only moves in straight lines/);
});

test("no reason is given for a legal move, or for a piece that isn't yours", () => {
  const board = { a1: "wr", a6: "bn", g1: "wk", g8: "bk" };
  assert.equal(why(board, "a1", "a6"), null);
  assert.equal(why(board, "a6", "a1"), null);
  assert.equal(stuck(board, "a1"), null);
});

test("over random games: a reason for every illegal move, none for a legal one", () => {
  let seed = 7;
  const rand = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  let illegal = 0;
  let checks = 0;
  for (let g = 0; g < 5; g++) {
    let board = initialBoard();
    let ctx = initialContext();
    let side = WHITE;
    for (let ply = 0; ply < 90; ply++) {
      const moves = legalMoves(board, side, ctx);
      if (!moves.length) break;
      const inChk = inCheck(board, side);
      if (inChk) checks++;
      // Every square pair is slow; look at every fourth ply, and all checks.
      if (ply % 4 === 0 || inChk) {
        for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
          if (!board[r][c] || board[r][c][0] !== side) continue;
          const mine = moves.filter((m) => m.fromR === r && m.fromC === c);
          assert.equal(whyStuck(board, side, ctx, { r, c }) === null, mine.length > 0);
          for (let tr = 0; tr < 8; tr++) for (let tc = 0; tc < 8; tc++) {
            if (tr === r && tc === c) continue;
            const text = whyIllegal(board, side, ctx, { r, c }, { r: tr, c: tc });
            const legal = mine.some((m) => m.toR === tr && m.toC === tc);
            assert.equal(text === null, legal);
            if (text) {
              illegal++;
              assert.ok(!/undefined|null/.test(text), text);
              // It may only blame a check when there is one.
              if (/You're in check from/.test(text)) assert.ok(inChk, text);
            }
          }
        }
      }
      const m = moves[rand(moves.length)];
      ctx = nextContext(ctx, m);
      board = applyMove(board, m);
      side = opposite(side);
    }
  }
  assert.ok(illegal > 20000 && checks > 5, `covered ${illegal} illegal moves, ${checks} checks`);
});

console.log(`\n${passed} tests passed.`);
