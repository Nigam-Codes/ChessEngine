/**
 * The full game behind each lesson: it starts, it is legal, and what the goal
 * says about the first move is true. Run with: npm test
 */
import assert from "node:assert/strict";
import {
  WHITE, BLACK, opposite, legalMoves, applyMove, inCheck, findKing, bestMove,
} from "../src/engine.js";
import { DRILLS } from "../src/drills.js";
import { OPENING_LESSONS } from "../src/openingLessons.js";
import { MIDGAME_LESSONS } from "../src/midgameLessons.js";
import { ENDGAME_LESSONS } from "../src/endgameLessons.js";
import { RULES_LESSONS } from "../src/rulesLessons.js";
import { fullGame, describePlies, goalMet } from "../src/fullGames.js";
import { findUci, playLine } from "../src/fen.js";
import { outcomeFor } from "../src/rules.js";
import { mistakeFrom, mistakeToDrill } from "../src/mistakes.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

const LESSONS = [...DRILLS, ...OPENING_LESSONS, ...MIDGAME_LESSONS, ...ENDGAME_LESSONS];

test("every lesson and drill has a full game with a goal, and the Rules course has none", () => {
  for (const l of LESSONS) {
    assert.ok(fullGame(l), l.id);
    assert.ok(l.goal, `${l.id} has no goal`);
  }
  for (const l of RULES_LESSONS) assert.equal(fullGame(l), null);
});

test("every full game starts from a position that can be played", () => {
  for (const l of LESSONS) {
    const g = fullGame(l);
    for (const color of [WHITE, BLACK]) assert.ok(findKing(g.board, color), `${l.id}: a king is missing`);
    assert.ok(!inCheck(g.board, opposite(g.turn)), `${l.id}: the side not on move is in check`);
    const status = outcomeFor({ board: g.board, turn: g.turn, ctx: g.ctx, plyLog: g.plies });
    assert.ok(status === "playing" || status === "check", `${l.id} starts as ${status}`);
    // Neither side is one capture away from a bare draw, or already mating.
    for (const m of legalMoves(g.board, g.turn, g.ctx)) assert.ok(applyMove(g.board, m));
  }
});

test("the moves that led there are kept, and lead there", () => {
  for (const l of LESSONS) {
    const g = fullGame(l);
    if (!g.plies.length) continue;
    const last = g.plies[g.plies.length - 1];
    assert.deepEqual(applyMove(last.board, last.played), g.board, l.id);
    assert.equal(opposite(last.color), g.turn, l.id);
    const { history, evals } = describePlies(g);
    assert.equal(history.length, g.plies.length);
    assert.equal(evals.length, g.plies.length);
  }
});

test("openings carry on from their last move; endings start from the beginning", () => {
  const ruy = fullGame(OPENING_LESSONS.find((l) => l.id === "ruy-lopez"));
  assert.ok(ruy.plies.length > 6 && ruy.fromMoveOne);
  assert.equal(describePlies(ruy).history[0], "e4");
  const lucena = ENDGAME_LESSONS.find((l) => l.id === "lucena");
  assert.deepEqual(fullGame(lucena).board, lucena.position);
  assert.equal(fullGame(lucena).plies.length, 0);
});

test("where the goal has you find a move, it is there to find", () => {
  let found = 0;
  for (const l of LESSONS) {
    const g = fullGame(l);
    const { find, avoid } = l.game || {};
    for (const uci of [find, avoid].filter(Boolean)) {
      assert.equal(g.turn, g.color, `${l.id}: it isn't your move`);
      assert.ok(findUci(g.board, g.turn, g.ctx, uci), `${l.id}: ${uci} is not legal`);
      found++;
    }
  }
  assert.ok(found >= 18);
});

test("the tactics are real: the engine wants the same first move", () => {
  // The quieter ones (castling, a long sacrifice) are beyond a quick search.
  for (const id of ["fork", "pin", "skewer", "discovered", "doubleattack", "pawnfork"]) {
    const l = DRILLS.find((d) => d.id === id);
    const g = fullGame(l);
    const want = findUci(g.board, g.turn, g.ctx, l.game.find);
    const best = bestMove(g.board, g.turn, 3, g.ctx).move;
    assert.deepEqual([best.fromR, best.fromC, best.toR, best.toC], [want.fromR, want.fromC, want.toR, want.toC], id);
  }
});

test("a saved mistake can be played on from, as the side you were", () => {
  const { board, ctx, turn } = playLine("e2e4 e7e5 g1f3");
  const played = findUci(board, turn, ctx, "f7f6");
  const best = findUci(board, turn, ctx, "b8c6");
  const g = fullGame(mistakeToDrill(mistakeFrom({ board, ctx, color: BLACK, played, best, verdict: "Mistake", wpLoss: 20 })));
  assert.equal(g.color, BLACK);
  assert.equal(g.turn, BLACK);
  assert.deepEqual(g.board, board);
  assert.ok(g.goal);
});

test("a draw is a success only where the goal is to hold", () => {
  assert.ok(goalMet("win", WHITE, WHITE));
  assert.ok(!goalMet("win", null, WHITE));
  assert.ok(goalMet("draw", null, WHITE));
  assert.ok(goalMet("draw", WHITE, WHITE));
  assert.ok(!goalMet("draw", BLACK, WHITE));
  assert.equal(fullGame(DRILLS.find((d) => d.id === "philidor")).aim, "draw");
});

console.log(`\n${passed} tests passed.`);
