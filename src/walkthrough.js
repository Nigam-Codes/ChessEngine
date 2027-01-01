/**
 * walkthrough.js — a guided, move-by-move post-mortem of a finished game.
 *
 * The design rule here is that nothing is invented. Every sentence traces back
 * to something already computed: the review's grade per ply, the line the
 * engine expected after each move, and the same `threatReport` the live coach
 * uses to describe a position. Where the
 * engine can't say *why* a move was bad in tactical terms, the walkthrough
 * says exactly that instead of inventing a reason — a plausible-sounding wrong
 * explanation is worse for a learner than an honest "this one is positional".
 *
 * "If needed" is load-bearing: a game where nothing went wrong produces no
 * steps at all, and the UI says so, rather than padding a walkthrough with
 * moves that were fine.
 */

import { applyMove, WHITE } from "./engine.js";
import { moveNumberFor } from "./review.js";
import { threatReport, verdictForLoss, describeMove, explainMistake, winChance } from "./coach.js";

/** Buckets worth stopping on. "good" and "best" moves teach nothing here. */
const WORTH_STOPPING = new Set(["inaccuracy", "mistake", "blunder"]);

const pawns = (cp) => (Math.abs(cp) / 100).toFixed(1);


/**
 * Build the steps.
 *
 * `grades` is the review output (one entry per graded ply). `color` limits the
 * walkthrough to one player's mistakes, which is what you want against the
 * engine; pass null in hot-seat to walk the whole game.
 */
export function buildWalkthrough({
  plyLog = [],
  grades = null,
  evalHistory = [],
  color = null,
  max = 8,
}) {
  if (!grades || grades.length === 0) return [];

  const mine = color ? grades.filter((g) => g.color === color) : grades;
  const notable = mine
    .map((g) => ({ ...g, ...verdictForLoss(g) }))
    .filter((g) => WORTH_STOPPING.has(g.bucket))
    // The worst by winning chance lost — what each move actually cost.
    .sort((a, b) => b.wpLoss - a.wpLoss)
    .slice(0, max)
    // Back into game order: a walkthrough that jumps about is not a story.
    .sort((a, b) => a.ply - b.ply);

  return notable.map((g) => step(g, plyLog, evalHistory));
}

function step(grade, plyLog, evalHistory) {
  const ply = plyLog[grade.ply];
  const { verdict, bucket } = verdictForLoss(grade);
  const moveNumber = moveNumberFor(grade.ply, grade.color);
  const mover = grade.color;

  const base = {
    ply: grade.ply,
    moveNumber,
    color: mover,
    moveStr: grade.playedStr,
    bestStr: grade.bestStr,
    verdict,
    bucket,
    loss: grade.loss,
    headline: `Move ${moveNumber}${mover === WHITE ? "" : "…"} — ${verdict}`,
    points: [],
    arrows: [],
    // For the replay: the moves themselves and the lines the engine expects
    // after each, so the board can play them out.
    played: ply ? ply.played : null,
    best: grade.best || null,
    playedLine: grade.playedLine || [],
    bestLine: grade.bestLine || [],
    goodMoves: grade.goodMoves || [],
  };

  // Without the position we can still report the grade, just not explain it.
  if (!ply) {
    base.points.push(`${grade.playedStr} gave up ${pawns(grade.loss)} pawns.`);
    return base;
  }

  const before = ply.board;
  const after = applyMove(before, ply.played);
  base.before = before;
  base.after = after;

  // What goes wrong, narrated from the line the engine actually searched
  // after the move — the same narration the live coach gives, so a mistake
  // reads the same during the game and after it.
  const story =
    base.playedLine.length > 0
      ? explainMistake(after, base.playedLine, mover, {
          extraCaptures: ply.played.captured ? [ply.played.captured] : [],
        })
      : null;
  const opponent = mover === WHITE ? "Black" : "White";
  if (story?.later) {
    base.story = story;
    base.points.push(
      `Nothing is lost right away, but it catches up with you: ${story.moves.join(" ")} — ${story.result}.`
    );
  } else if (story && story.moves.length && !story.quiet) {
    base.story = story;
    base.points.push(
      `${opponent} can answer ${story.moves[0]}, which ${story.first}${story.result ? ` — ${story.result}` : ""}.`
    );
    if (story.threat) base.points.push(story.threat);
  } else {
    // No line to narrate: fall back to what is wrong with the position the
    // move produced, from the same detector the live coach uses.
    const threats = threatReport(after, mover);
    base.points.push(...threats.warnings.slice(0, 2));
    if (threats.warnings.length === 0) {
      base.points.push(
        `Nothing is hanging — this one is positional. The engine simply rates its own move ${pawns(grade.loss)} pawns better.`
      );
    }
  }

  // The cost, in the terms the grade was decided by.
  if (Number.isFinite(grade.bestScore) && Number.isFinite(grade.playedScore)) {
    const from = Math.round(winChance(grade.bestScore, mover));
    const to = Math.round(winChance(grade.playedScore, mover));
    if (from !== to) base.points.push(`Your winning chances went from ${from}% to ${to}%.`);
  } else if (story) {
    base.points.push(`That cost about ${pawns(grade.loss)} pawns.`);
  }

  // The move that was better, and what it actually does.
  const best = grade.best;
  if (best) {
    const does = describeMove(before, best, mover);
    base.points.push(`Better was ${grade.bestStr} — it ${does}.`);
    base.arrows.push({ from: [best.fromR, best.fromC], to: [best.toR, best.toC], color: "green" });
  } else if (grade.bestStr) {
    base.points.push(`Better was ${grade.bestStr}.`);
  }

  base.arrows.push({
    from: [ply.played.fromR, ply.played.fromC],
    to: [ply.played.toR, ply.played.toC],
    color: "red",
  });

  // The swing, when the review recorded one either side of this ply.
  const swing = evalHistory[grade.ply] != null && evalHistory[grade.ply - 1] != null
    ? evalHistory[grade.ply] - evalHistory[grade.ply - 1]
    : null;
  if (swing != null && Math.abs(swing) >= 150) {
    base.swing = swing;
  }

  return base;
}
