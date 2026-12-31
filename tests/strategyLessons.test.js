/**
 * The opening, midgame and endgame lessons, replayed against the engine.
 *
 * A lesson says things: this move is legal, that try loses, this is mate, only
 * one move wins. Everything here that can be checked is checked, so a lesson
 * can't teach something the board doesn't agree with. Run with: npm test
 */
import assert from "node:assert/strict";
import {
  cloneBoard, legalMoves, applyMove, nextContext, getGameStatus, opposite, WHITE, BLACK,
} from "../src/engine.js";
import { DRILLS } from "../src/drills.js";
import { OPENING_LESSONS } from "../src/openingLessons.js";
import { MIDGAME_LESSONS } from "../src/midgameLessons.js";
import { ENDGAME_LESSONS } from "../src/endgameLessons.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

const LESSONS = [...OPENING_LESSONS, ...MIDGAME_LESSONS, ...ENDGAME_LESSONS];
const at = (moves, t) =>
  moves.find(
    (m) => m.fromR === t.from[0] && m.fromC === t.from[1] && m.toR === t.to[0] && m.toC === t.to[1]
  );
const name = ([r, c]) => "abcdefgh"[c] + (8 - r);

/** Walk a lesson, calling `visit` at each step, and return where it ends. */
function walk(lesson, visit = () => {}) {
  let board = cloneBoard(lesson.position);
  let ctx = lesson.context;
  const me = lesson.color;
  let turn = me;
  for (const [i, step] of lesson.steps.entries()) {
    const moves = legalMoves(board, me, ctx);
    visit({ step, i, moves, board, ctx, me, where: `${lesson.id}, step ${i + 1}` });
    const mine = at(moves, step.accept[0]);
    assert.ok(mine, `${lesson.id}, step ${i + 1}: the answer is not legal`);
    board = applyMove(board, mine);
    ctx = nextContext(ctx, mine);
    turn = opposite(me);
    if (step.reply) {
      const theirs = at(legalMoves(board, turn, ctx), step.reply);
      assert.ok(theirs, `${lesson.id}, step ${i + 1}: the reply is not legal`);
      board = applyMove(board, theirs);
      ctx = nextContext(ctx, theirs);
      turn = me;
    }
  }
  return { board, ctx, turn };
}

test("ids are unique, across the drills too", () => {
  const ids = [...DRILLS, ...LESSONS].map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);
});

for (const lesson of LESSONS) {
  test(`${lesson.tactic}: "${lesson.title}"`, () => {
    for (const key of ["id", "title", "tactic", "intro", "outro", "goal", "miss"]) {
      assert.ok(lesson[key], `${lesson.id} has no ${key}`);
    }
    walk(lesson, ({ step, i, moves, where }) => {
      for (const key of ["task", "explain"]) assert.ok(step[key], `${where}: no ${key}`);
      assert.ok(step.hint.text, `${where}: no hint`);
      for (const a of step.accept) assert.ok(at(moves, a), `${where}: ${name(a.to)} is not legal`);
      for (const t of step.traps) {
        assert.ok(at(moves, t), `${where}: the trap ${name(t.from)}${name(t.to)} is not legal`);
        assert.ok(!at(step.accept.map((a) => ({
          fromR: a.from[0], fromC: a.from[1], toR: a.to[0], toC: a.to[1],
        })), t), `${where}: a trap is also an answer`);
      }
      // Only the last step may leave the opponent without a reply: a lesson
      // that skips one would hand you two moves in a row.
      if (i < lesson.steps.length - 1) assert.ok(step.reply, `${where}: no reply`);
    });
  });
}

test("a lesson that promises mate ends in mate, and no other ends the game", () => {
  for (const lesson of LESSONS) {
    const { board, ctx, turn } = walk(lesson);
    const status = getGameStatus(board, turn, ctx);
    if (lesson.endsInMate) assert.equal(status, "checkmate", lesson.id);
    else if (lesson.id === "rook-pawn-draw") assert.equal(status, "stalemate");
    else assert.ok(status === "playing" || status === "check", `${lesson.id} ends in ${status}`);
  }
});

test("every move the text calls checkmate is one", () => {
  for (const lesson of LESSONS) {
    walk(lesson, ({ step, moves, board, ctx, me, where }) => {
      if (!/#/.test(step.explain)) return;
      const m = at(moves, step.accept[0]);
      const status = getGameStatus(applyMove(board, m), opposite(me), nextContext(ctx, m));
      assert.equal(status, "checkmate", where);
    });
  }
});

/* "Only one move wins" is a claim about every other move as well. For king
   and pawn against king it can be settled exactly, by working backwards from
   the positions where the pawn queens. Squares are 0 (a1) to 63 (h8). */
function kingAndPawnWins() {
  const near = Array.from({ length: 64 }, (_, s) => {
    const out = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const x = (s % 8) + dx;
        const y = (s >> 3) + dy;
        if ((dx || dy) && x >= 0 && x < 8 && y >= 0 && y < 8) out.push(x + 8 * y);
      }
    }
    return out;
  });
  const touching = (a, b) => a === b || near[a].includes(b);
  const pawnHits = (p, s) => (p % 8 > 0 && s === p + 7) || (p % 8 < 7 && s === p + 9);
  const key = (w, p, b, blackToMove) => ((w * 64 + p) * 64 + b) * 2 + (blackToMove ? 1 : 0);
  const won = new Uint8Array(64 * 64 * 64 * 2);
  const whiteMoves = (w, p, b) => {
    const out = near[w].filter((t) => t !== p && !touching(t, b)).map((t) => [w, t, t, p]);
    const one = p + 8;
    if (one !== w && one !== b) {
      out.push([p, one, w, one]);
      if (p >> 3 === 1 && one + 8 !== w && one + 8 !== b) out.push([p, one + 8, w, one + 8]);
    }
    return out;
  };
  const wins = (w, p, b) =>
    whiteMoves(w, p, b).filter(([, , w2, p2]) =>
      p2 >= 56 ? !touching(b, p2) || touching(w2, p2) : won[key(w2, p2, b, true)]
    );
  for (let changed = true; changed; ) {
    changed = false;
    for (let w = 0; w < 64; w++) {
      for (let p = 8; p < 56; p++) {
        for (let b = 0; b < 64; b++) {
          if (w === p || b === p || touching(w, b)) continue;
          if (!won[key(w, p, b, false)] && !pawnHits(p, b) && wins(w, p, b).length) {
            won[key(w, p, b, false)] = 1;
            changed = true;
          }
          if (!won[key(w, p, b, true)]) {
            const steps = near[b].filter(
              (t) => !touching(t, w) && !pawnHits(p, t) && (t !== p || !touching(w, p))
            );
            if (steps.length && steps.every((t) => t !== p && won[key(w, p, t, false)])) {
              won[key(w, p, b, true)] = 1;
              changed = true;
            }
          }
        }
      }
    }
  }
  return wins;
}

test("where a lesson says only one move wins, every other move really is a draw", () => {
  const wins = kingAndPawnWins();
  let checked = 0;
  const flat = (r, c) => c + 8 * (7 - r);
  const find = (board, piece) => {
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (board[r][c] === piece) return flat(r, c);
  };
  for (const lesson of LESSONS) {
    walk(lesson, ({ step, board, where }) => {
      if (!step.only) return;
      const winning = wins(find(board, "wk"), find(board, "wp"), find(board, "bk"));
      assert.equal(winning.length, 1, `${where}: ${winning.length} moves win`);
      const [from, to] = winning[0];
      assert.deepEqual([from, to], [flat(...step.accept[0].from), flat(...step.accept[0].to)], where);
      checked++;
    });
  }
  assert.ok(checked >= 2);
});

test("there are lessons for both colours, and enough of each kind", () => {
  assert.ok(OPENING_LESSONS.some((l) => l.color === BLACK) && OPENING_LESSONS.some((l) => l.color === WHITE));
  assert.ok(MIDGAME_LESSONS.length >= 10 && ENDGAME_LESSONS.length >= 10 && OPENING_LESSONS.length >= 12);
});

console.log(`\n${passed} tests passed.`);
