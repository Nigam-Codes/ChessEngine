/**
 * engineWorker.js — runs engine searches off the main thread so the UI
 * stays responsive while the engine thinks.
 *
 * Messages in:
 *   { type: "move", board, color, depth, coach? }
 *     coach (teacher mode): { board, color, depth, played } — the position
 *     *before* the player's move, so their choice can be graded against
 *     the engine's best in that same position.
 *   { type: "coach", coach }   grade the player's move, choose nothing
 *   { type: "hint", board, color, depth }
 *
 * Messages out:
 *   { type: "move", reply, coach? }
 *     coach: { played, best, bestScore, playedScore, secondScore,
 *              playedLine, bestLine, board }
 *   { type: "hint", result }
 */
import { bestMove, bestMoveWithin, moveToString } from "./engine.js";
import { moveGrade, isOnlyMove, winLoss } from "./coach.js";
import { generatePosition } from "./positions.js";

const sameMove = (a, b) =>
  a.fromR === b.fromR && a.fromC === b.fromC && a.toR === b.toR && a.toC === b.toC;

/**
 * Score one played move against the best move in the same position.
 * Shared by live coaching and the batch review so both grade identically.
 */
function gradePly(board, color, played, depth, ctx, budgetMs = 0) {
  // The post-game review is not in a hurry, so it may search deeper where
  // that is cheap; live grading keeps to a fixed depth and stays quick.
  const analysis = budgetMs
    ? bestMoveWithin(board, color, ctx, { minDepth: depth, maxDepth: 6, budgetMs })
    : bestMove(board, color, depth, ctx);
  const match = analysis.allMoves.find((m) => sameMove(m.move, played));
  const second = analysis.allMoves[1];
  return {
    played,
    best: analysis.move,
    bestScore: analysis.score,
    playedScore: match ? match.score : null,
    // How good the next-best move was: if it would itself have been a
    // mistake, finding the best one deserves to be called an only move.
    secondScore: second ? second.score : null,
    // What the engine expects after each move: after yours, what goes wrong;
    // after its own choice, why that one was better.
    playedLine: match ? match.pv : [],
    bestLine: analysis.allMoves[0] ? analysis.allMoves[0].pv : [],
    // Every move as good as the best one, within a sliver of winning chance —
    // so a drill built from this position accepts any of them, not only the
    // one the engine happened to rank first.
    goodMoves: analysis.allMoves
      .filter((m) => winLoss(analysis.score, m.score, color) <= 2)
      .map((m) => ({ from: [m.move.fromR, m.move.fromC], to: [m.move.toR, m.move.toC] })),
    depth: analysis.depth,
    ctx,
    // The position both moves were played from, so the caller can name them
    // in short algebraic without having to remember which board that was.
    board,
  };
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
      const g = gradePly(ply.board, ply.color, ply.played, msg.depth, ply.ctx, msg.budgetMs ?? 300);
      if (g.playedScore != null && g.best) {
        const isBest = sameMove(g.best, ply.played);
        grades.push({
          ply: i,
          color: ply.color,
          // Both scales: wpLoss decides the grade, loss describes it.
          ...moveGrade(g.bestScore, g.playedScore, ply.color),
          playedStr: moveToString(ply.played, ply.board),
          bestStr: moveToString(g.best, ply.board),
          // The move itself, not just its name: the guided walkthrough needs
          // it to say what the move *does* and to draw it on the board.
          best: g.best,
          playedScore: g.playedScore,
          bestScore: g.bestScore,
          only: isBest && isOnlyMove(g.bestScore, g.secondScore, ply.color),
          playedLine: g.playedLine,
          bestLine: g.bestLine,
          goodMoves: g.goodMoves,
          depth: g.depth,
        });
      }
      self.postMessage({ type: "review-progress", done: i + 1 - (msg.from || 0), total: msg.plies.length - (msg.from || 0) });
    });
    self.postMessage({ type: "review-done", grades });
    return;
  }

  // An outside engine is choosing the move; ours only grades yours.
  const gradeOnly = msg.type === "coach";
  let coach = null;
  if (msg.coach) {
    coach = gradePly(
      msg.coach.board, msg.coach.color, msg.coach.played, msg.coach.depth, msg.coach.ctx
    );
  }

  if (gradeOnly) {
    self.postMessage({ type: "coach", coach });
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

  self.postMessage({ type: "move", reply, coach });
};
