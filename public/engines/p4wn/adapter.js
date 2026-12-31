/*
 * Lets the app talk to p4wn (see engine.js, which is unmodified).
 * In:  { fen, level: { depth } }
 * Out: { move, depth }
 *
 * No score: p4wn counts what a move gains from here, not how the game stands.
 */
importScripts("engine.js");

/* At its lowest level p4wn doesn't notice when a move loses the king. */
function losesTheKing(state, found) {
  var me = state.to_play;
  var undo = p4_make_move(state, found[0], found[1], P4_QUEEN);
  var bad = p4_check_check(state, me);
  p4_unmake_move(state, undo);
  return bad;
}

self.onmessage = function (event) {
  var ask = event.data;
  var state = p4_fen2state(ask.fen);
  var depth = ask.level.depth;
  var found = p4_findmove(state, depth - 1);
  if (losesTheKing(state, found)) found = p4_findmove(state, depth++);
  postMessage({
    // A pawn that reaches the last rank becomes a queen; the app adds that.
    move: p4_stringify_point(found[0]) + p4_stringify_point(found[1]),
    depth: depth,
  });
};
