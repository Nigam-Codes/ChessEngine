/**
 * Runs js-chess-engine (the npm package, unmodified) off the main thread.
 * In:  { fen, level: { level, variety } }
 * Out: { move, score, depth, nodes }
 */
import { ai } from "js-chess-engine";

self.onmessage = ({ data: { fen, level } }) => {
  const result = ai(fen, {
    level: level.level,
    randomness: level.variety,
    play: false,
    analysis: true,
  });
  const [[from, to]] = Object.entries(result.move);
  self.postMessage({
    move: (from + to).toLowerCase(),
    score: result.bestScore,
    depth: result.depth,
    nodes: result.nodesSearched,
  });
};
