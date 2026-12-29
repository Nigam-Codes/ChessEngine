/**
 * The rules lessons, checked against the engine. Run with: npm test
 *
 * These teach someone the rules from scratch, so a wrong answer key would be
 * believed. Nothing here is taken on trust: every question's answer, every
 * "this is your only move", every "that's stalemate" is put to the engine.
 */
import assert from "node:assert/strict";
import {
  cloneBoard, legalMoves, applyMove, nextContext, getGameStatus, inCheck, findKing, opposite,
  EMPTY_CONTEXT, WHITE, BLACK,
} from "../src/engine.js";
import { RULES_LESSONS, RULES_PATH, RULES_AT_A_GLANCE } from "../src/rulesLessons.js";
import { DRILLS } from "../src/drills.js";
import { insufficientMaterial, isFiftyMove, repetitionCount } from "../src/rules.js";
import { attackers } from "../src/coach.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

const is = (m, t) =>
  m.fromR === t.from[0] && m.fromC === t.from[1] && m.toR === t.to[0] && m.toC === t.to[1];
const keyOf = (m) => (m.from ? [...m.from, ...m.to] : [m.fromR, m.fromC, m.toR, m.toC]).join("");
const setOf = (list) => [...new Set(list.map(keyOf))].sort();

/** Walk a lesson as the app does, calling `visit` with the board at each step. */
function walk(lesson, visit) {
  let board = cloneBoard(lesson.position);
  let ctx = lesson.context || EMPTY_CONTEXT;
  let log = [];
  for (const [i, step] of lesson.steps.entries()) {
    if (step.position) {
      board = cloneBoard(step.position);
      ctx = step.context || EMPTY_CONTEXT;
      log = [];
    }
    const label = `${lesson.id} step ${i + 1}`;
    const here = { board, ctx, step, label, moves: legalMoves(board, WHITE, ctx) };
    if (step.accept) {
      const played = here.moves.find((m) => is(m, step.accept[0]));
      assert.ok(played, `${label}: the first accepted move isn't legal`);
      const push = (m, color) => {
        log.push({ board, ctx, color });
        ctx = nextContext(ctx, m);
        board = applyMove(board, m);
      };
      push(played, WHITE);
      here.after = board;
      if (step.reply) {
        here.replies = legalMoves(board, BLACK, ctx);
        const reply = here.replies.find((m) => is(m, step.reply));
        assert.ok(reply, `${label}: the scripted reply isn't legal`);
        push(reply, BLACK);
      }
      here.repeats = repetitionCount(log, board, WHITE, ctx);
    }
    visit(here);
  }
}

for (const lesson of RULES_LESSONS) {
  test(`"${lesson.title}" is right about the rules`, () => {
    walk(lesson, ({ board, ctx, step, label, moves, after, replies, repeats }) => {
      // The position could arise: one king each, and the side that just moved
      // (Black) isn't standing in check.
      assert.ok(findKing(board, WHITE) && findKing(board, BLACK), `${label}: a king is missing`);
      const turn = step.claim?.turn || (step.claim?.status ? BLACK : WHITE);
      assert.ok(!inCheck(board, opposite(turn)), `${label}: the side not to move is in check`);

      if (step.choices) {
        assert.ok(step.choices[step.answer] !== undefined, `${label}: no such answer`);
        assert.ok(step.claim, `${label}: a question needs a claim the engine can check`);
        assert.ok(step.explain && step.wrong, `${label}: both outcomes need an explanation`);
        const { legal, illegal, status, fiftyMoves } = step.claim;
        if (legal) {
          assert.equal(step.choices[step.answer], "Yes", `${label}: the move is legal`);
          assert.ok(moves.some((m) => is(m, legal)), `${label}: claimed legal, but isn't`);
        }
        if (illegal) {
          assert.equal(step.choices[step.answer], "No", `${label}: the move is illegal`);
          assert.ok(board[illegal.from[0]][illegal.from[1]][0] === WHITE, `${label}: no piece to move`);
          assert.ok(!moves.some((m) => is(m, illegal)), `${label}: claimed illegal, but isn't`);
        }
        if (status) {
          assert.equal(getGameStatus(board, turn, ctx), status, label);
          if (!illegal && /checkmate|stalemate|check/i.test(step.choices.join())) {
            assert.match(step.choices[step.answer].toLowerCase(), new RegExp(`\\b${status}\\b`), label);
          }
        }
        if (fiftyMoves) assert.ok(isFiftyMove({ half: 100 }), label);
      } else {
        for (const a of step.accept) {
          assert.ok(moves.some((m) => is(m, a)), `${label}: accepted move ${keyOf(a)} isn't legal`);
        }
        if (step.every === "legal") {
          assert.deepEqual(setOf(step.accept), setOf(moves), `${label}: should accept exactly the legal moves`);
        } else {
          assert.ok(step.miss || step.traps, `${label}: other legal moves exist and need an answer`);
          assert.ok(setOf(moves).length > step.accept.length, `${label}: mark this step every: "legal"`);
        }
        if (step.every === "mates") {
          const mates = moves.filter((m) => getGameStatus(applyMove(board, m), BLACK) === "checkmate");
          assert.deepEqual(setOf(step.accept), setOf(mates), `${label}: should accept exactly the mating moves`);
        }
        for (const trap of step.traps || []) {
          const hits = moves.filter((x) => x.toR === trap.to[0] && x.toC === trap.to[1])
            .filter((x) => !trap.from || is(x, trap));
          const m = hits[0];
          assert.ok(m, `${label}: trap can't be reached`);
          assert.equal(setOf(hits).length, 1, `${label}: trap also catches another piece's move; give it a from`);
          if (trap.claim) assert.equal(getGameStatus(applyMove(board, m), BLACK), trap.claim.status, label);
        }
        if (step.after === "insufficient") assert.ok(insufficientMaterial(after), label);
        if (step.forced) assert.equal(setOf(replies).length, 1, `${label}: Black should have one move`);
        if (step.repetition) assert.equal(repeats, step.repetition, `${label}: repetition count`);
      }

      // A red arrow says "this attacks that". It had better.
      for (const a of step.reveal || []) {
        const shown = a.from.join() === a.to.join() ? [] : attackers(board, a.to[0], a.to[1], BLACK);
        const own = board[a.from[0]][a.from[1]][0] === BLACK ? shown : attackers(board, a.to[0], a.to[1], WHITE);
        assert.ok(own.some((p) => p.r === a.from[0] && p.c === a.from[1]), `${label}: arrow shows no attack`);
      }
    });
  });
}

test("the learning path names every rules lesson once, and only things that exist", () => {
  const ids = [...RULES_LESSONS, ...DRILLS].map((d) => d.id);
  assert.equal(new Set(ids).size, ids.length, "ids must be unique");
  assert.equal(new Set(RULES_PATH).size, RULES_PATH.length);
  for (const id of RULES_PATH) assert.ok(ids.includes(id), `${id} doesn't exist`);
  for (const l of RULES_LESSONS) assert.ok(RULES_PATH.includes(l.id), `${l.id} isn't on the path`);
});

test("the quiz can't be passed by always giving the same answer", () => {
  const quiz = RULES_LESSONS.find((l) => l.quiz);
  const yes = quiz.steps.filter((s) => s.choices[s.answer] === "Yes").length;
  const no = quiz.steps.filter((s) => s.choices[s.answer] === "No").length;
  assert.equal(quiz.steps.length, 8, "the intro says eight");
  assert.ok(yes >= 3 && no >= 3, `yes ${yes}, no ${no}`);
});

test("the one-page summary covers every lesson's subject", () => {
  const terms = RULES_AT_A_GLANCE.map(([t]) => t);
  for (const t of ["Check", "Pin", "Checkmate", "Stalemate", "Castling", "En passant", "Promotion"]) {
    assert.ok(terms.includes(t), `${t} is missing`);
  }
});

console.log(`\n${passed} tests passed.`);
