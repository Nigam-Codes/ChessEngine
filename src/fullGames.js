/**
 * fullGames.js — from a lesson to a whole game.
 *
 * A lesson is scripted: it shows an idea in a few moves. Its full game starts
 * where that idea is on the board and the script ends, against an engine that
 * plays its own moves. Openings and midgame plans carry on from the lesson's
 * last move; endings start from the beginning, so you do the work yourself;
 * and the short tactics drills get a position from a real opening.
 *
 * tests/fullGames.test.js checks that every one of them can be played.
 */
import {
  WHITE, opposite, applyMove, nextContext, inCheck, evaluate, moveToString,
} from "./engine.js";
import { findUci, fromFen, playLine } from "./fen.js";

const RULES = "Rules";
const CONTINUES = new Set(["Opening", "Midgame"]);
const square = ([r, c]) => "abcdefgh"[c] + (8 - r);

/** The lesson's own line, played from `from`: every answer and every reply. */
function playSteps(lesson, from) {
  let { board, turn, ctx } = from;
  const plies = [...(from.plies || [])];
  for (const step of lesson.steps) {
    for (const m of [step.accept[0], step.reply]) {
      if (!m) continue;
      const uci = square(m.from) + square(m.to);
      const move = findUci(board, turn, ctx, uci) || findUci(board, turn, ctx, uci + "q");
      plies.push({ board, played: move, color: turn, ctx, msLeft: null });
      board = applyMove(board, move);
      ctx = nextContext(ctx, move);
      turn = opposite(turn);
    }
  }
  return { board, turn, ctx, plies };
}

/**
 * Where a lesson's full game begins, or null for the lessons that have none
 * (the Rules course asks questions; it isn't about winning anything).
 *
 *   board, turn, ctx  — the position; `turn` may be the engine's
 *   plies             — the moves that led there, for the move list
 *   color             — the side you play
 *   goal, aim         — what to do; aim "draw" means a draw is a success
 */
export function fullGame(lesson) {
  if (!lesson || lesson.tactic === RULES) return null;
  const color = lesson.color || WHITE;
  const game = lesson.game || {};
  const own = { board: lesson.position, turn: color, ctx: lesson.context, plies: [] };
  let start;
  if (game.moves) start = playLine(game.moves);
  else if (game.fen) start = { ...fromFen(game.fen), plies: [] };
  else if (lesson.game || !CONTINUES.has(lesson.tactic)) start = own;
  else start = playSteps(lesson, lesson.start ? playLine(lesson.start) : own);

  return {
    ...start,
    // A drill position made of a few pieces has no castling to speak of.
    ctx: start.ctx || { rights: { wk: false, wq: false, bk: false, bq: false }, ep: null, half: 0 },
    lessonId: lesson.id,
    title: lesson.title,
    color,
    goal: lesson.goal || "Play on from here, and do better than last time.",
    aim: game.aim || "win",
    // Set when the moves go back to move one, so "move 9" really is move 9.
    fromMoveOne: Boolean(game.moves || (!game.fen && !lesson.game && lesson.start)),
  };
}

/** The moves so far, named and evaluated the way the game keeps them. */
export function describePlies({ plies, board }) {
  const after = (i) => (plies[i + 1] ? plies[i + 1].board : board);
  return {
    history: plies.map(
      (p, i) => moveToString(p.played, p.board) + (inCheck(after(i), opposite(p.color)) ? "+" : "")
    ),
    evals: plies.map((_, i) => evaluate(after(i))),
  };
}

/** Did this result meet the lesson's goal? `winner` is null for a draw. */
export const goalMet = (aim, winner, color) =>
  winner === color || (aim === "draw" && winner == null);

/* ------------------------------------------------------------------ */
/* Which full games you have won (or held)                             */
/* ------------------------------------------------------------------ */

const STORAGE_KEY = "chess-lab-lesson-games-v1";

export function loadGamesWon() {
  try {
    const ids = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return new Set(Array.isArray(ids) ? ids : []);
  } catch {
    return new Set();
  }
}

export function recordGameWon(id) {
  const ids = loadGamesWon();
  if (ids.has(id)) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...ids, id]));
  } catch {
    // Storage full or blocked: the trophy just isn't remembered.
  }
}
