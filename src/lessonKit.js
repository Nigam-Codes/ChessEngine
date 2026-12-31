/**
 * lessonKit.js — shorthand for writing lessons.
 *
 * A step used to be written out in full, with the same move repeated for the
 * answer and again for the hint's arrow. Here a step is one line of moves and
 * its words, so a lesson reads in the order it is played.
 */
import { mv, rc } from "./drills.js";
import { fromFen, playLine } from "./fen.js";

const move = (uci) => mv(uci.slice(0, 2), uci.slice(2, 4));

/**
 * One step: `play` is the move to find ("f1b5", or several when they are
 * equally good — the first is the one the hint draws), `reply` is what the
 * opponent answers.
 *
 * `traps` maps a tempting wrong move to why it fails. `only` marks a move that
 * the lesson says is the single one that wins, for the tests to check.
 */
export function step(play, reply, { task, explain, hint, traps = {}, miss, only }) {
  const answers = [].concat(play);
  return {
    task,
    accept: answers.map(move),
    reply: reply ? move(reply) : null,
    explain,
    hint: { text: hint, arrow: move(answers[0]) },
    traps: Object.entries(traps).map(([uci, text]) => ({
      from: rc(uci.slice(0, 2)),
      to: rc(uci.slice(2, 4)),
      text,
    })),
    ...(miss ? { miss } : {}),
    ...(only ? { only } : {}),
  };
}

/** A lesson that begins after some opening moves. */
export function fromMoves(start, lesson) {
  const { board, ctx, turn } = playLine(start);
  return { ...lesson, start, position: board, context: ctx, color: turn };
}

/** A lesson that begins from a set position. */
export function fromPosition(fen, lesson) {
  const { board, ctx, turn } = fromFen(fen);
  return { ...lesson, fen, position: board, context: ctx, color: turn };
}
