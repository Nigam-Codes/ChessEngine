/**
 * mistakes.js — your own mistakes, kept and brought back as drills.
 *
 * Feedback after a game is easy to read and easy to forget. What changes how
 * you play is meeting the same kind of position again and getting it right.
 * So every mistake or blunder the coach grades is saved with its position,
 * the better move and what went wrong, and Learn mode serves it back as a
 * drill on a spacing schedule: a position you get right comes back later and
 * later; one you miss comes back straight away.
 *
 * Pure apart from load/save, so the schedule and the drill it produces are
 * unit-tested without a browser.
 */

import { WHITE, BLACK, applyMove, moveToString } from "./engine.js";
import { explainMistake, describeMove, PIECE_NAMES } from "./coach.js";
import { positionKey } from "./rules.js";

const STORAGE_KEY = "chess-lab-mistakes-v1";
/** Enough to keep a season of games, small enough for localStorage. */
export const MAX_MISTAKES = 120;
const DAY = 24 * 60 * 60 * 1000;
/** Days until a mistake comes back, by how many times in a row you got it right. */
export const INTERVALS_DAYS = [0, 1, 3, 7, 16, 35];

const sq = (r, c) => [r, c];
const slim = (m) => ({ from: sq(m.fromR, m.fromC), to: sq(m.toR, m.toC), promotion: m.promotion || "" });

/**
 * Build a saved mistake from a graded move.
 *
 *   board, ctx, color — the position the move was played in, and who moved
 *   played, best      — the moves (engine move objects)
 *   goodMoves         — other moves as good as best, as { from, to }, accepted too
 *   playedLine        — what the engine expected after the played move
 *   verdict, wpLoss   — the grade
 */
export function mistakeFrom({ board, ctx, color, played, best, goodMoves = [], playedLine = [], verdict, wpLoss }, now = Date.now()) {
  const after = applyMove(board, played);
  const story = playedLine.length
    ? explainMistake(after, playedLine, color, { extraCaptures: played.captured ? [played.captured] : [] })
    : null;
  const opponent = color === WHITE ? "Black" : "White";
  const why = story?.later
    ? `It catches up with you a few moves later: ${story.moves.join(" ")} — ${story.result}.`
    : story
    ? `${opponent} answers ${story.moves[0]}, which ${story.first}${story.result ? ` — ${story.result}` : ""}.`
    : "";
  return {
    id: positionKey(board, color, ctx),
    board,
    ctx,
    color,
    played: slim(played),
    best: slim(best),
    good: goodMoves,
    playedStr: moveToString(played, board),
    bestStr: moveToString(best, board),
    bestDoes: describeMove(board, best, color),
    bestPiece: PIECE_NAMES[best.piece[1]],
    why,
    verdict,
    wpLoss,
    createdAt: now,
    due: now,
    level: 0,
    seen: 0,
  };
}

/**
 * Add new mistakes to the saved list. The same position (same side to move,
 * same rights) is the same mistake: its progress is kept and only its text is
 * refreshed. Newest first; past the cap, the best-learned go first.
 */
export function addMistakes(list, entries) {
  const byId = new Map(list.map((m) => [m.id, m]));
  for (const e of entries) {
    const old = byId.get(e.id);
    byId.set(e.id, old ? { ...e, createdAt: old.createdAt, due: old.due, level: old.level, seen: old.seen } : e);
  }
  const all = [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
  if (all.length <= MAX_MISTAKES) return all;
  // Drop the ones you have learned best, then the oldest.
  const keep = [...all].sort((a, b) => a.level - b.level || b.createdAt - a.createdAt).slice(0, MAX_MISTAKES);
  const ids = new Set(keep.map((m) => m.id));
  return all.filter((m) => ids.has(m.id));
}

/** The mistakes due for practice, most overdue first, and worst first among equals. */
export function dueMistakes(list, now = Date.now()) {
  return list
    .filter((m) => m.due <= now)
    .sort((a, b) => a.due - b.due || b.wpLoss - a.wpLoss);
}

/**
 * Record an attempt. Right first time pushes the next showing further out;
 * a miss sends it back to the start, due again now.
 */
export function answerMistake(entry, correct, now = Date.now()) {
  const level = correct ? Math.min(entry.level + 1, INTERVALS_DAYS.length - 1) : 0;
  return { ...entry, level, seen: entry.seen + 1, due: now + INTERVALS_DAYS[level] * DAY };
}

/** Practice order: due ones first, then everything else by when it is next due. */
export function practiceOrder(list, now = Date.now()) {
  const due = dueMistakes(list, now);
  const ids = new Set(due.map((m) => m.id));
  return [...due, ...list.filter((m) => !ids.has(m.id)).sort((a, b) => a.due - b.due)];
}

/** Turn a saved mistake into a Learn-mode drill. */
export function mistakeToDrill(entry, now = Date.now()) {
  const days = Math.round((now - entry.createdAt) / DAY);
  const when = days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
  return {
    id: `mistake-${entry.id}`,
    mistakeId: entry.id,
    title: `${entry.verdict}: ${entry.playedStr}`,
    tactic: "Your mistakes",
    color: entry.color,
    intro: `From one of your games, ${when}. You played ${entry.playedStr} here — a ${entry.verdict.toLowerCase()}. Find the better move.`,
    position: entry.board,
    context: entry.ctx,
    steps: [
      {
        task: `${entry.color === BLACK ? "Black" : "White"} to move. Find the move the coach preferred, or one just as good.`,
        accept: [entry.best, ...entry.good],
        reply: null,
        traps: [
          {
            from: entry.played.from,
            to: entry.played.to,
            text: `That's what you played in the game. ${entry.why}`.trim(),
          },
        ],
        explain: `${entry.bestStr} — it ${entry.bestDoes}.`,
        hint: { text: `Look at your ${entry.bestPiece}.`, arrow: { from: entry.best.from, to: entry.best.to } },
      },
    ],
  };
}

/* ------------------------------------------------------------------ */
/* Storage                                                             */
/* ------------------------------------------------------------------ */

function store() {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadMistakes() {
  const s = store();
  if (!s) return [];
  try {
    const list = JSON.parse(s.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(list) ? list.filter((m) => m && m.id && m.board && m.best) : [];
  } catch {
    return [];
  }
}

export function saveMistakes(list) {
  const s = store();
  if (!s) return;
  try {
    s.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Storage full or blocked: practice still works for this session.
  }
}

/** Load, add, save — the one call the game makes after grading. */
export function recordMistakes(entries) {
  if (!entries.length) return loadMistakes();
  const next = addMistakes(loadMistakes(), entries);
  saveMistakes(next);
  return next;
}

