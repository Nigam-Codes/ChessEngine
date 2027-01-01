/**
 * grade.js — one shape for "how good was that move", whoever worked it out.
 *
 * The Lab engine scores every legal move itself; Stockfish reports its best
 * few and is asked about yours. Both end up here, so the coach, the review,
 * the walkthrough and the saved mistakes never need to know who the teacher is.
 */
import { moveToString } from "./engine.js";
import { moveGrade, isOnlyMove, winLoss } from "./coach.js";

export const sameMove = (a, b) =>
  a.fromR === b.fromR && a.fromC === b.fromC && a.toR === b.toR && a.toC === b.toC &&
  (a.promotion || "") === (b.promotion || "");

/** Within a sliver of winning chance of the best: just as good, in practice. */
export const asGood = (best, move, color) => winLoss(best.score, move.score, color) <= 2;

/**
 * Grade `played` in a position, given the scored moves there.
 *   moves — [{ move, score, pv }] best first, scores from White's side, `pv`
 *           being what is expected after the move. It must include `played`
 *           for there to be a grade.
 *   good  — the moves as good as the best, when `moves` isn't all of them
 */
export function gradeFrom({ board, color, ctx, played, moves, depth, good = null }) {
  const [best, second] = moves;
  const match = moves.find((m) => sameMove(m.move, played));
  return {
    played,
    best: best ? best.move : null,
    bestScore: best ? best.score : 0,
    playedScore: match ? match.score : null,
    // How good the next-best move was: if it would itself have been a
    // mistake, finding the best one deserves to be called an only move.
    secondScore: second ? second.score : null,
    // What is expected after each move: after yours, what goes wrong; after
    // the better choice, why that one was better.
    playedLine: match ? match.pv : [],
    bestLine: best ? best.pv : [],
    // Every move as good as the best one, so a drill built from this position
    // accepts any of them, not only the one that happened to rank first.
    goodMoves: (good || moves.filter((m) => asGood(best, m, color)))
      .map((m) => ({ from: [m.move.fromR, m.move.fromC], to: [m.move.toR, m.move.toC] })),
    depth,
    ctx,
    // The position both moves were played from, so the caller can name them
    // in short algebraic without having to remember which board that was.
    board,
  };
}

/** One line of the post-game review, from the ply and its grade. */
export function reviewEntry(index, ply, g) {
  if (g.playedScore == null || !g.best) return null;
  const isBest = sameMove(g.best, ply.played);
  return {
    ply: index,
    color: ply.color,
    // Both scales: wpLoss decides the grade, loss describes it.
    ...moveGrade(g.bestScore, g.playedScore, ply.color),
    playedStr: moveToString(ply.played, ply.board),
    bestStr: moveToString(g.best, ply.board),
    // The move itself, not just its name: the guided walkthrough needs it to
    // say what the move *does* and to draw it on the board.
    best: g.best,
    playedScore: g.playedScore,
    bestScore: g.bestScore,
    only: isBest && isOnlyMove(g.bestScore, g.secondScore, ply.color),
    playedLine: g.playedLine,
    bestLine: g.bestLine,
    goodMoves: g.goodMoves,
    depth: g.depth,
  };
}
