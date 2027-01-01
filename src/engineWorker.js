/**
 * engineWorker.js — runs engine searches off the main thread so the UI
 * stays responsive while the engine thinks.
 *
 * Messages in:
 *   { type: "move", board, color, depth, ctx, fuzz }   choose a move
 *   { type: "coach", coach: { board, color, depth, played, ctx } }
 *     grade a move — `board` is the position *before* it
 *   { type: "hint", board, color, depth, ctx }
 *   { type: "review", plies, from, depth }             grade a whole game
 *   { type: "generate", … }                            a practice position
 *
 * Messages out: { type: "move", reply }, { type: "coach", coach } (the shape
 * is in grade.js), { type: "hint", result }, "review-progress", "review-done",
 * "generate-done".
 */
import { bestMove, bestMoveWithin } from "./engine.js";
import { gradeFrom, reviewEntry } from "./grade.js";
import { generatePosition } from "./positions.js";

/**
 * Score one played move against the best move in the same position.
 * Shared by live coaching and the batch review so both grade identically.
 */
function gradePly({ board, color, played, depth, ctx }, budgetMs = 0) {
  // The post-game review is not in a hurry, so it may search deeper where
  // that is cheap; live grading keeps to a fixed depth and stays quick.
  const analysis = budgetMs
    ? bestMoveWithin(board, color, ctx, { minDepth: depth, maxDepth: 6, budgetMs })
    : bestMove(board, color, depth, ctx);
  return gradeFrom({ board, color, ctx, played, moves: analysis.allMoves, depth: analysis.depth });
}

self.onmessage = (event) => {
  const msg = event.data;

  if (msg.type === "hint") {
    self.postMessage({
      type: "hint",
      result: bestMove(msg.board, msg.color, msg.depth, msg.ctx),
    });
    return;
  }

  // Build a random practice position. The midgame generator plays a short
  // opening against itself, so this belongs off the main thread with the rest
  // of the searching.
  if (msg.type === "generate") {
    self.postMessage({ type: "generate-done", position: generatePosition(msg) });
    return;
  }

  // Batch post-game analysis: grade every ply, reporting progress as it goes
  // so a long game can show a progress bar instead of freezing silently.
  if (msg.type === "review") {
    const grades = [];
    msg.plies.forEach((ply, i) => {
      if (i < (msg.from || 0)) return;
      const g = gradePly({ ...ply, depth: msg.depth }, msg.budgetMs ?? 300);
      const entry = reviewEntry(i, ply, g);
      if (entry) grades.push(entry);
      self.postMessage({ type: "review-progress", done: i + 1 - (msg.from || 0), total: msg.plies.length - (msg.from || 0) });
    });
    self.postMessage({ type: "review-done", grades });
    return;
  }

  if (msg.type === "coach") {
    self.postMessage({ type: "coach", coach: gradePly(msg.coach) });
    return;
  }

  let reply = bestMove(msg.board, msg.color, msg.depth, msg.ctx);

  // Human-like fallibility: at low strength settings, sometimes play a
  // near-best candidate instead of the top choice (msg.fuzz = probability).
  // Real beginners don't just search shallower — they pick plausible-but-
  // imperfect moves, and this simulates that.
  if (msg.fuzz && reply.candidates.length > 1 && Math.random() < msg.fuzz) {
    const best = reply.candidates[0].score;
    const near = reply.candidates.filter((c) => Math.abs(c.score - best) <= 150);
    const pool = near.length > 1 ? near : reply.candidates.slice(0, 2);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    reply = { ...reply, move: pick.move, score: pick.score };
  }

  self.postMessage({ type: "move", reply });
};
