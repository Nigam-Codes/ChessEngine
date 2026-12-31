/*
 * Lets the app talk to GarboChess (see garbochess.js, which is unmodified).
 * In:  { start, moves, level: { depth, ms } }   a FEN, and coordinate moves
 * Out: { move, score, depth, nodes }            score in centipawns, own side
 */
importScripts("garbochess.js");

self.onmessage = function (event) {
  var ask = event.data;
  ResetGame();
  InitializeFromFen(ask.start);
  ask.moves.forEach(function (move) {
    MakeMove(GetMoveFromString(move));
  });
  g_timeout = ask.level.ms;
  Search(function (best, value, timeTaken, ply) {
    postMessage({
      move: best ? FormatMove(best) : null,
      score: value / 10, // it counts a pawn as about 1000
      depth: ply,
      nodes: g_nodeCount + g_qNodeCount,
    });
  }, ask.level.depth || 99, null);
};
