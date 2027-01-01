/**
 * teacher.js — letting a stronger engine do the teaching.
 *
 * The Lab engine scores every legal move but only looks a few moves ahead.
 * Stockfish sees much further, and reports just its best few moves. This
 * module asks it the questions the coach needs answered, and returns them in
 * the shapes the Lab engine's worker uses (grade.js), so everything after —
 * the coach's panel, the hint ladder, the review, the saved mistakes — works
 * the same whoever is teaching.
 *
 * Stockfish gives moves and numbers, never reasons. The words come from
 * coach.js, told from the line Stockfish expects.
 */
import { WHITE } from "../engine.js";
import { winLoss } from "../coach.js";
import { gradeFrom, reviewEntry, sameMove, asGood } from "../grade.js";
import { LAB, engineById } from "./catalog.js";
import { openEngine } from "./client.js";

export const TEACHERS = [
  {
    id: "stockfish",
    about:
      "Sees much further than the Lab engine, so it catches deeper tactics. Its best move can be hard to understand.",
  },
  {
    id: LAB,
    about: "Looks only a few moves ahead, like you would. Simpler advice, but it can be wrong about deep tactics.",
  },
];

export const teacherById = (id) => TEACHERS.find((t) => t.id === id) || TEACHERS[0];

/** How hard it thinks: about each of your moves, and about each in a review. */
const LIVE = { depth: 14, ms: 800 };
const REVIEW = { depth: 14, ms: 450 };
/** How many of its best moves it reports. Enough for hints and for "only move". */
const LINES = 4;
/** From here on a move is saved as a drill, which must accept every good answer. */
const DRILL_LOSS = 10;
const MANY_LINES = 24;

const better = (a, b, color) => (color === WHITE ? a.score > b.score : a.score < b.score);

/** Open a teacher from TEACHERS (not the Lab engine, which has its own worker). */
export function openTeacher(id, options) {
  return teach(openEngine(engineById(id), options), id);
}

/** The teaching itself, for an engine that can `analyse` (see client.js). */
export function teach(engine, id) {
  async function grade({ board, color, ctx, played, plies }, effort = LIVE) {
    const ask = (extra) => engine.analyse({ board, turn: color, ctx, plies, ...effort, ...extra });
    const top = await ask({ lines: LINES });
    if (!top.length) throw new Error("it had nothing to say about the position");

    let mine = top.find((m) => sameMove(m.move, played));
    if (!mine) {
      [mine] = await ask({ only: played });
      if (!mine) throw new Error("it had nothing to say about your move");
      // Two searches can differ by a hair. Yours can't be better than best.
      if (better(mine, top[0], color)) mine = { ...mine, score: top[0].score };
    }
    let good = top.filter((m) => asGood(top[0], m, color));
    const costly = winLoss(top[0].score, mine.score, color) > DRILL_LOSS;
    if (costly && good.length === LINES) {
      // Even its last choice is fine, so there are probably more. A drill
      // that turned a good move down would teach the wrong thing.
      const all = await ask({ lines: MANY_LINES });
      good = [
        ...good,
        ...all.filter(
          (m) =>
            asGood(all[0], m, color) &&
            !sameMove(m.move, played) &&
            !good.some((g) => sameMove(g.move, m.move))
        ),
      ];
    }
    const moves = top.includes(mine) ? top : [...top, mine];
    return gradeFrom({ board, color, ctx, played, moves, depth: top[0].depth, good });
  }

  return {
    id,
    ready: engine.ready,
    close: engine.close,
    abandon: engine.abandon,
    grade,

    /** The best move and the alternatives, as the hint ladder wants them. */
    async hint({ board, color, ctx, plies }) {
      const moves = await engine.analyse({ board, turn: color, ctx, plies, ...LIVE, lines: LINES });
      if (!moves.length) throw new Error("it had nothing to suggest");
      return { move: moves[0].move, score: moves[0].score, candidates: moves };
    },

    /** Grade a whole game from ply `from` on, telling `onStep(done, total)`. */
    async review({ plies, from = 0 }, onStep = () => {}) {
      const grades = [];
      for (let i = from; i < plies.length; i++) {
        const ply = plies[i];
        const g = await grade({ ...ply, plies: plies.slice(0, i) }, REVIEW);
        const entry = reviewEntry(i, ply, g);
        if (entry) grades.push(entry);
        onStep(i + 1 - from, plies.length - from);
      }
      return grades;
    },
  };
}

const STORAGE_KEY = "chess-lab-teacher-v1";

export function loadTeacherChoice() {
  try {
    return teacherById(localStorage.getItem(STORAGE_KEY)).id;
  } catch {
    return TEACHERS[0].id;
  }
}

export function saveTeacherChoice(id) {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Not remembered; it still applies until the page is closed.
  }
}
