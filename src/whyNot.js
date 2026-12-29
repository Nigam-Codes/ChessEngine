/**
 * whyNot.js — why a move isn't allowed, in words.
 *
 * A board that silently ignores an illegal click teaches nothing: the rule
 * was enforced, but you can't tell which one. This names it, with the pieces
 * and squares involved: "You're in check from the rook on e8…", "The knight
 * is pinned…", "The king can't take it: the pawn on g6 protects it."
 *
 * Nothing here decides legality. The engine does that; this only explains a
 * verdict the engine has already given, so the two can't disagree. The unit
 * tests hold it to that: an explanation for every illegal move, none for a
 * legal one.
 */

import {
  WHITE, BLACK, EMPTY_CONTEXT, opposite, legalMoves, generateMoves,
  applyMove, inCheck, findKing, isSquareAttacked, squareName,
} from "./engine.js";
import { attackers, PIECE_NAMES } from "./coach.js";

const nameOf = (piece) => PIECE_NAMES[piece[1]];

/** "the rook on e8", or "the rook on e8 and the knight on f3". */
function listOf(pieces) {
  return pieces.map((p) => `the ${nameOf(p.piece)} on ${squareName(p.r, p.c)}`).join(" and ");
}

const at = (board, list) => list.map((p) => ({ r: p.r, c: p.c, piece: board[p.r][p.c] }));

/** Who is giving check to `color`, as { r, c, piece }. */
function checkersOf(board, color) {
  const k = findKing(board, color);
  return k ? at(board, attackers(board, k.r, k.c, opposite(color))) : [];
}

/** The ways out of this check that exist in principle, given who is checking. */
function waysOut(board, color, checkers) {
  if (checkers.length > 1) return "With two pieces attacking at once, only a king move can help.";
  const k = findKing(board, color);
  const [a] = checkers;
  const apart = Math.max(Math.abs(a.r - k.r), Math.abs(a.c - k.c)) > 1;
  const canBlock = apart && "brq".includes(a.piece[1]);
  return `You have to move the king${canBlock ? "," : " or"} capture the ${nameOf(a.piece)}${
    canBlock ? ", or put a piece in between" : ""
  }.`;
}

/** How each piece moves, for a square it could never reach from here. */
const SHAPE = {
  n: "A knight moves in an L: two squares one way, then one to the side.",
  b: "A bishop only moves diagonally.",
  r: "A rook only moves in straight lines: along its row or its column.",
  q: "A queen moves in straight lines or diagonally, any distance.",
  k: "The king moves one square at a time, in any direction.",
};

function whyPawnCant(board, color, from, to) {
  const dir = color === WHITE ? -1 : 1;
  const home = color === WHITE ? 6 : 1;
  const forward = (to.r - from.r) * dir;
  const sideways = Math.abs(to.c - from.c);
  const target = board[to.r][to.c];
  if (forward <= 0) return "Pawns only ever move forward, never sideways or back.";
  if (sideways === 0) {
    const ahead = board[from.r + dir][from.c];
    if (forward === 1) {
      return `A pawn can't capture straight ahead. The ${nameOf(target)} on ${squareName(to.r, to.c)} just blocks it; pawns capture diagonally.`;
    }
    if (forward === 2 && from.r !== home) {
      return "A pawn can only move two squares on its very first move. After that it's one at a time.";
    }
    if (forward === 2 && (ahead || target)) {
      return "The pawn is blocked. Pawns can't jump over a piece or capture straight ahead.";
    }
  }
  if (sideways === 1 && forward === 1) {
    return "A pawn only moves diagonally when it captures, and there's nothing to take there.";
  }
  return "A pawn moves straight ahead one square (or two on its first move) and captures one square diagonally forward.";
}

/** The first piece in the way on a straight or diagonal line, or null if not on one. */
function blockerBetween(board, from, to) {
  const dr = to.r - from.r;
  const dc = to.c - from.c;
  if (dr !== 0 && dc !== 0 && Math.abs(dr) !== Math.abs(dc)) return null;
  const sr = Math.sign(dr);
  const sc = Math.sign(dc);
  for (let r = from.r + sr, c = from.c + sc; r !== to.r || c !== to.c; r += sr, c += sc) {
    if (board[r][c]) return { r, c, piece: board[r][c] };
  }
  return null;
}

/** Why the king can't castle to the square two along from home. */
function whyNoCastle(board, color, ctx, toC) {
  const row = color === WHITE ? 7 : 0;
  const enemy = opposite(color);
  const short = toC === 6;
  const right = color + (short ? "k" : "q");
  if (inCheck(board, color)) return "You can't castle while you're in check. Deal with the check first.";
  if (!ctx.rights[right] || board[row][short ? 7 : 0] !== color + "r") {
    return "You can't castle on this side: it's only allowed if neither the king nor that rook has moved yet.";
  }
  const between = short ? [5, 6] : [1, 2, 3];
  const inWay = between.find((c) => board[row][c]);
  if (inWay !== undefined) {
    return `You can't castle yet: the ${nameOf(board[row][inWay])} on ${squareName(row, inWay)} is in the way. Every square between king and rook must be empty.`;
  }
  const cross = short ? 5 : 3;
  if (isSquareAttacked(board, row, cross, enemy)) {
    const by = listOf(at(board, attackers(board, row, cross, enemy)).slice(0, 1));
    return `You can't castle through an attacked square: the king would pass over ${squareName(row, cross)}, which ${by} attacks.`;
  }
  return `You can't castle into check: ${squareName(row, toC)} is attacked.`;
}

/**
 * Why `color` can't move the piece on `from` to `to` ({ r, c } each).
 * Null when the move is legal, or when there is no move there to explain.
 */
export function whyIllegal(board, color, ctx = EMPTY_CONTEXT, from, to) {
  const piece = board[from.r][from.c];
  if (!piece || piece[0] !== color || (from.r === to.r && from.c === to.c)) return null;
  const isIt = (m) => m.fromR === from.r && m.fromC === from.c && m.toR === to.r && m.toC === to.c;
  if (legalMoves(board, color, ctx).some(isIt)) return null;

  const type = piece[1];
  const target = board[to.r][to.c];
  const where = squareName(to.r, to.c);

  const homeRow = color === WHITE ? 7 : 0;
  if (type === "k" && from.r === homeRow && from.c === 4 && to.r === homeRow && (to.c === 6 || to.c === 2)) {
    return whyNoCastle(board, color, ctx, to.c);
  }
  if (target && target[0] === color) return "That's your own piece. You can never capture your own side.";
  if (target && target[1] === "k") {
    return "A king is never captured. You win by attacking it so that it has no way out: checkmate.";
  }

  const pseudo = generateMoves(board, color, ctx).find(isIt);
  if (!pseudo) {
    if (type === "p") return whyPawnCant(board, color, from, to);
    const onLine =
      (type === "r" && (from.r === to.r || from.c === to.c)) ||
      (type === "b" && from.r !== to.r && from.c !== to.c) ||
      type === "q";
    const blocker = onLine && blockerBetween(board, from, to);
    if (blocker) {
      return `The ${nameOf(piece)} can't jump over the ${nameOf(blocker.piece)} on ${squareName(blocker.r, blocker.c)}. Only knights jump.`;
    }
    return SHAPE[type];
  }

  // The piece can make this move; the king is what forbids it.
  const after = applyMove(board, pseudo);
  const king = findKing(after, color);
  const threats = at(after, attackers(after, king.r, king.c, opposite(color)));

  if (type === "k") {
    if (threats.some((t) => t.piece[1] === "k")) {
      return "Two kings can never stand next to each other: each would be stepping onto a square the other attacks.";
    }
    const by = listOf(threats.slice(0, 1));
    return target
      ? `The king can't take the ${nameOf(target)} on ${where}: ${by} protects it, and a king may never step onto an attacked square.`
      : `The king can't go to ${where}: ${by} attacks that square.`;
  }

  const checkers = checkersOf(board, color);
  const still = checkers.filter((k) => threats.some((t) => t.r === k.r && t.c === k.c));
  if (still.length) {
    const doing = target ? `taking the ${nameOf(target)}` : `moving the ${nameOf(piece)} there`;
    return `You're in check from ${listOf(checkers)}, and ${doing} doesn't stop it. ${waysOut(board, color, checkers)}`;
  }
  return `The ${nameOf(piece)} is pinned: if it goes there, ${listOf(threats.slice(0, 1))} attacks your king.`;
}

/**
 * Why the piece on `sq` can't move at all. Null when it can, or when it isn't
 * `color`'s piece.
 */
export function whyStuck(board, color, ctx = EMPTY_CONTEXT, sq) {
  const piece = board[sq.r][sq.c];
  if (!piece || piece[0] !== color) return null;
  const mine = (m) => m.fromR === sq.r && m.fromC === sq.c;
  if (legalMoves(board, color, ctx).some(mine)) return null;

  const type = piece[1];
  const checkers = checkersOf(board, color);
  if (type === "k") {
    return `${checkers.length ? "Your king is in check and" : "Your king"} has no safe square: each one is attacked or taken up by your own pieces.`;
  }
  const pseudo = generateMoves(board, color, ctx).filter(mine);
  if (pseudo.length === 0) {
    if (type === "p") return "This pawn is blocked. Pawns can't capture straight ahead, and there's nothing to take diagonally.";
    return type === "n"
      ? "Every square this knight could jump to is taken by your own pieces."
      : `This ${nameOf(piece)} is boxed in by your own pieces.`;
  }
  if (checkers.length) {
    return `You're in check from ${listOf(checkers)}, and this ${nameOf(piece)} can't stop it. ${waysOut(board, color, checkers)}`;
  }
  const after = applyMove(board, pseudo[0]);
  const king = findKing(after, color);
  const by = at(after, attackers(after, king.r, king.c, opposite(color)));
  return `This ${nameOf(piece)} is pinned: move it, and ${listOf(by.slice(0, 1))} attacks your king.`;
}

