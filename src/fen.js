/**
 * fen.js — positions and lines of moves as text.
 *
 * The app's own format is a board array plus a context (castling rights, en
 * passant, the fifty-move count). The outside world — other chess engines,
 * and anyone writing a lesson — speaks FEN and coordinate moves ("e2e4").
 * This file is the only place that translates between them.
 */
import {
  WHITE, BLACK, opposite, initialBoard, initialContext, applyMove, nextContext,
} from "./engine.js";
import { moveFromWire, uciToWire } from "./online.js";

const FILES = "abcdefgh";

/** "K2n…": one side of the board letter ↔ our two-character piece codes. */
const toLetter = (piece) => (piece[0] === WHITE ? piece[1].toUpperCase() : piece[1]);
const fromLetter = (ch) => (ch === ch.toUpperCase() ? WHITE : BLACK) + ch.toLowerCase();

/** The position as FEN. `moveNumber` only matters to programs that log it. */
export function toFen(board, turn, ctx, moveNumber = 1) {
  const rows = board.map((row) => {
    let out = "";
    let gap = 0;
    for (const piece of row) {
      if (!piece) {
        gap++;
        continue;
      }
      if (gap) out += gap;
      gap = 0;
      out += toLetter(piece);
    }
    return out + (gap || "");
  });
  const { wk, wq, bk, bq } = ctx.rights;
  const rights = (wk ? "K" : "") + (wq ? "Q" : "") + (bk ? "k" : "") + (bq ? "q" : "") || "-";
  const ep = ctx.ep ? FILES[ctx.ep.c] + (8 - ctx.ep.r) : "-";
  return `${rows.join("/")} ${turn} ${rights} ${ep} ${ctx.half ?? 0} ${moveNumber}`;
}

/** FEN → { board, turn, ctx }. For positions we wrote ourselves, not user input. */
export function fromFen(fen) {
  const [rows, turn = WHITE, rights = "-", ep = "-", half = "0"] = fen.trim().split(/\s+/);
  const board = rows.split("/").map((row) =>
    [...row].flatMap((ch) => (/\d/.test(ch) ? Array(Number(ch)).fill("") : [fromLetter(ch)]))
  );
  return {
    board,
    turn,
    ctx: {
      rights: {
        wk: rights.includes("K"), wq: rights.includes("Q"),
        bk: rights.includes("k"), bq: rights.includes("q"),
      },
      ep: ep === "-" ? null : { r: 8 - Number(ep[1]), c: FILES.indexOf(ep[0]) },
      half: Number(half),
    },
  };
}

export const startPosition = () => ({ board: initialBoard(), turn: WHITE, ctx: initialContext() });

/** Coordinate text → a legal move in this position, or null. */
export const findUci = (board, turn, ctx, uci) => moveFromWire(board, turn, ctx, uciToWire(uci));

/**
 * Play a line such as "e2e4 e7e5 g1f3" and return where it leads, with every
 * ply logged the way the game itself logs them. Throws on an illegal move: a
 * lesson that can't be played is a bug, and should not fail quietly.
 */
export function playLine(line, from = startPosition()) {
  let { board, turn, ctx } = from;
  const plies = [];
  for (const uci of line.split(/\s+/).filter(Boolean)) {
    const move = findUci(board, turn, ctx, uci);
    if (!move) throw new Error(`illegal move ${uci} in "${line}"`);
    plies.push({ board, played: move, color: turn, ctx, msLeft: null });
    board = applyMove(board, move);
    ctx = nextContext(ctx, move);
    turn = opposite(turn);
  }
  return { board, turn, ctx, plies };
}

