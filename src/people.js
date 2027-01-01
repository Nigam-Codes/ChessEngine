/**
 * people.js — what players at your level do here.
 *
 * Maia can't say whether a move is good. What it knows is which moves people
 * of a given rating choose. Put next to a teacher's grade, that answers two
 * questions no engine can: is this mistake one that players like you make all
 * the time, and is the better move one you could be expected to find?
 *
 * Pure apart from load/save. Maia predicts; it doesn't count games. So every
 * sentence here speaks of what it *expects*, and the panel names it.
 */
import { moveToString } from "./engine.js";
import { sameMove } from "./grade.js";

/** Maia-3 covers 600–2600, in Lichess blitz ratings. */
export const RATINGS = [600, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2400, 2600];
export const DEFAULT_RATING = 1400;
const STEP_UP = 400;

/** The players to compare with: clearly stronger, but within reach. */
export const strongerThan = (rating) => Math.min(RATINGS[RATINGS.length - 1], rating + STEP_UP);

const COMMON = 0.25; // about one in four or more: a habit of the whole level
const RARE = 0.05;
const HARD = 0.1; // fewer than one in ten find it

const percent = (share) => (share < 0.01 ? "under 1%" : `${Math.round(share * 100)}%`);
const shareOf = (shares, move) => shares.find((s) => sameMove(s.move, move))?.share ?? 0;
const sameSquares = (m, { from, to }) =>
  m.fromR === from[0] && m.fromC === from[1] && m.toR === to[0] && m.toC === to[1];

/**
 * What to tell the player about a graded move, as a list of sentences.
 *
 *   board            — the position it was played in
 *   played, best     — the moves
 *   goodMoves        — others as good as best, as { from, to }
 *   costly           — whether the teacher called it an inaccuracy or worse
 *   mine, stronger   — [{ move, share }] at `rating`, and at a higher one
 */
export function describePeople({ board, played, best, goodMoves = [], costly, mine, stronger, rating }) {
  const name = (move) => moveToString(move, board);
  const up = strongerThan(rating);
  const you = `${rating}-rated players`;
  const yours = shareOf(mine, played);
  const lines = [];

  if (!costly) {
    const later = shareOf(stronger, played);
    if (mine.length === 1) return [];
    if (yours < HARD) {
      lines.push(`A hard move to find: only ${percent(yours)} of ${you} would play ${name(played)}.`);
    } else {
      lines.push(`${percent(yours)} of ${you} would play ${name(played)} here.`);
    }
    if (up > rating && Math.abs(later - yours) >= 0.1) {
      lines.push(`At ${up} it's ${percent(later)}.`);
    }
    return lines;
  }

  if (yours >= COMMON) {
    lines.push(`A common mistake at your level: ${percent(yours)} of ${you} would play ${name(played)} too. Worth fixing first.`);
  } else if (yours < RARE) {
    lines.push(`Not a typical mistake: ${percent(yours)} of ${you} would play ${name(played)}. More likely a slip than a gap in what you know.`);
  } else {
    lines.push(`${percent(yours)} of ${you} would play ${name(played)} too.`);
  }

  const found = shareOf(mine, best);
  const foundUp = shareOf(stronger, best);
  const bestName = name(best);
  if (found < HARD && foundUp < HARD) {
    lines.push(
      up > rating
        ? `${bestName} is hard to find: ${percent(found)} at ${rating}, and still ${percent(foundUp)} at ${up}.`
        : `${bestName} is hard to find: ${percent(found)} at ${rating}.`
    );
  } else if (up > rating) {
    lines.push(`${bestName} is found by ${percent(found)} at ${rating} and ${percent(foundUp)} at ${up}.`);
  } else {
    lines.push(`${bestName} is found by ${percent(found)} at ${rating}.`);
  }

  // Something just as good that people like you do find.
  const within = mine.find(
    (s) => !sameMove(s.move, best) && !sameMove(s.move, played) && goodMoves.some((g) => sameSquares(s.move, g))
  );
  if (within && within.share >= HARD && within.share > found) {
    lines.push(`${name(within.move)} is about as good and easier to spot: ${percent(within.share)} would play it.`);
  }
  return lines;
}

const STORAGE_KEY = "chess-lab-people-v1";

export function loadPeopleChoice() {
  const fallback = { on: false, rating: DEFAULT_RATING };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      on: saved.on === true,
      rating: RATINGS.includes(saved.rating) ? saved.rating : DEFAULT_RATING,
    };
  } catch {
    return fallback;
  }
}

export function savePeopleChoice(choice) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(choice));
  } catch {
    // Not remembered; it still applies until the page is closed.
  }
}
