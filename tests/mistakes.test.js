/**
 * Your mistakes, kept and practised. Run with: npm test
 *
 * The schedule is the part worth pinning: a miss must come back now, a hit
 * later and later, and the same position must stay one entry however many
 * times you get it wrong.
 */
import assert from "node:assert/strict";
import {
  mistakeFrom,
  addMistakes,
  dueMistakes,
  answerMistake,
  practiceOrder,
  mistakeToDrill,
  INTERVALS_DAYS,
  MAX_MISTAKES,
} from "../src/mistakes.js";
import { legalMoves, applyMove, bestMove, EMPTY_CONTEXT, WHITE, BLACK } from "../src/engine.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

const DAY = 24 * 60 * 60 * 1000;
const E = "";
function pos(pieces) {
  const board = Array.from({ length: 8 }, () => Array(8).fill(E));
  for (const [sq, piece] of Object.entries(pieces)) {
    board[8 - Number(sq[1])][sq.charCodeAt(0) - 97] = piece;
  }
  return board;
}
const at = (n) => [8 - Number(n[1]), n.charCodeAt(0) - 97];
const find = (board, color, from, to) => {
  const [fr, fc] = at(from);
  const [tr, tc] = at(to);
  return legalMoves(board, color, EMPTY_CONTEXT).find(
    (m) => m.fromR === fr && m.fromC === fc && m.toR === tr && m.toC === tc
  );
};

/** A real graded blunder: White's knight walks into a pawn. */
function blunder(now = 1000) {
  const board = pos({ e1: "wk", d4: "wn", b7: "bp", h8: "bk" });
  const played = find(board, WHITE, "d4", "c6");
  const analysis = bestMove(board, WHITE, 3, EMPTY_CONTEXT);
  const line = analysis.allMoves.find((m) => m.move === played || (m.move.toR === played.toR && m.move.toC === played.toC && m.move.fromR === played.fromR)).pv;
  return mistakeFrom(
    {
      board, ctx: EMPTY_CONTEXT, color: WHITE, played, best: analysis.move,
      goodMoves: [], playedLine: line, verdict: "Blunder", wpLoss: 30,
    },
    now
  );
}

test("a saved mistake carries what is needed to practise and explain it", () => {
  const m = blunder();
  assert.equal(m.playedStr, "Nc6");
  assert.equal(m.color, WHITE);
  assert.equal(m.level, 0);
  assert.equal(m.due, 1000, "a new mistake is due straight away");
  assert.match(m.why, /Black answers bxc6, which takes your knight on c6 — you lose a knight\./);
});

test("the same position is one mistake, and keeps its progress", () => {
  const first = blunder(1000);
  const learned = answerMistake(first, true, 2000);
  const again = blunder(5000); // made the same mistake in a later game
  const list = addMistakes([learned], [again]);
  assert.equal(list.length, 1);
  assert.equal(list[0].level, 1, "progress survives being saved again");
});

test("right answers push it further out; a miss brings it straight back", () => {
  let m = blunder(0);
  m = answerMistake(m, true, 0);
  assert.equal(m.due, INTERVALS_DAYS[1] * DAY);
  m = answerMistake(m, true, m.due);
  assert.equal(m.level, 2);
  assert.equal(m.due, INTERVALS_DAYS[1] * DAY + INTERVALS_DAYS[2] * DAY);
  m = answerMistake(m, false, m.due);
  assert.equal(m.level, 0, "a miss starts it over");
  assert.ok(dueMistakes([m], m.due).length === 1, "…and it is due again now");
});

test("due mistakes come first, most overdue first", () => {
  const a = { ...blunder(), id: "a", due: 50, wpLoss: 10 };
  const b = { ...blunder(), id: "b", due: 10, wpLoss: 10 };
  const later = { ...blunder(), id: "c", due: 10 * DAY, wpLoss: 40 };
  assert.deepEqual(dueMistakes([a, b, later], 100).map((m) => m.id), ["b", "a"]);
  assert.deepEqual(practiceOrder([later, a, b], 100).map((m) => m.id), ["b", "a", "c"]);
});

test("past the cap, the best-learned are dropped first", () => {
  const list = Array.from({ length: MAX_MISTAKES }, (_, i) => ({
    ...blunder(), id: `m${i}`, createdAt: i, level: i === 3 ? 5 : 0,
  }));
  const next = addMistakes(list, [{ ...blunder(), id: "new", createdAt: 9999 }]);
  assert.equal(next.length, MAX_MISTAKES);
  assert.ok(next.some((m) => m.id === "new"));
  assert.ok(!next.some((m) => m.id === "m3"), "the one you know best makes room");
});

test("a mistake becomes a drill: the better move is accepted, yours is explained", () => {
  const m = blunder();
  const drill = mistakeToDrill(m, 1000);
  assert.equal(drill.tactic, "Your mistakes");
  assert.equal(drill.color, WHITE);
  assert.equal(drill.title, "Blunder: Nc6");
  const step = drill.steps[0];
  assert.deepEqual(step.accept[0], { from: m.best.from, to: m.best.to, promotion: m.best.promotion });
  assert.deepEqual(step.traps[0].from, at("d4"), "your own move is recognised by where it came from too");
  assert.match(step.traps[0].text, /That's what you played in the game\. Black answers bxc6/);
});

test("a mistake made as Black becomes a drill played as Black", () => {
  // Black's knight steps to f4, where White's g3 pawn takes it.
  const board = pos({ e8: "bk", d5: "bn", g3: "wp", a1: "wk" });
  const played = find(board, BLACK, "d5", "f4");
  const analysis = bestMove(board, BLACK, 2, EMPTY_CONTEXT);
  const line = analysis.allMoves.find((m) => m.move.toR === played.toR && m.move.toC === played.toC).pv;
  const m = mistakeFrom({
    board, ctx: EMPTY_CONTEXT, color: BLACK, played, best: analysis.move,
    playedLine: line, verdict: "Blunder", wpLoss: 30,
  });
  assert.match(m.why, /^White answers gxf4, which takes your knight on f4/);
  const drill = mistakeToDrill(m);
  assert.equal(drill.color, BLACK);
  assert.match(drill.steps[0].task, /^Black to move/);
});

console.log(`\n${passed} tests passed.`);
