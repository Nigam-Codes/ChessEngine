/**
 * Runs Maia-3 off the main thread: a neural network that predicts the move a
 * person of a given rating would play. See public/engines/maia-3 for licences.
 *
 * In:  { fen, start, moves, level: { elo }, everyMove }
 * Out: { progress: 0–1 } while the model downloads, then { ready: true }, then
 *      for each question { move, chance, candidates: [{ move, share }] }
 *      (every legal move if `everyMove`, else the top three; chance is its estimate that the side to move wins, draws counted half)
 */
import { Maia3 } from "maia3-js/web";
import modelUrl from "../../node_modules/maia3-js/models/maia3_5m.onnx?url";
import wasmUrl from "../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url";

/** Fetch with progress, because on a phone this is a real wait. */
async function download(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`the model could not be downloaded (${res.status})`);
  const total = Number(res.headers.get("Content-Length")) || 22_550_022;
  const chunks = [];
  let got = 0;
  for (const reader = res.body.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    self.postMessage({ progress: Math.min(1, got / total) });
  }
  return new Blob(chunks).arrayBuffer();
}

const ready = (async () => {
  const maia = new Maia3({
    modelBytes: await download(modelUrl),
    wasmPaths: { wasm: new URL(wasmUrl, self.location.href).toString() },
    // More threads would need headers that GitHub Pages can't send.
    numThreads: 1,
  });
  await maia.load();
  return maia;
})();
ready.then(
  () => self.postMessage({ ready: true }),
  (error) => self.postMessage({ error: String(error?.message || error) })
);

self.onmessage = async ({ data: { fen, start, moves, level, everyMove } }) => {
  try {
    const maia = await ready;
    const result = await maia.predict({
      fen,
      baseFen: start,
      priorMoves: moves,
      selfElo: level.elo,
      // Drawn from what people play, not always their favourite: that is
      // what makes it human. The rarest moves are left out.
      temperature: 1,
      topP: 0.92,
      topK: 0,
    });
    const candidates = [...result.moves]
      .sort((a, b) => b[1] - a[1])
      .slice(0, everyMove ? undefined : 3)
      .map(([move, share]) => ({ move, share }));
    self.postMessage({ move: result.bestMove, chance: result.winProbability, candidates });
  } catch (error) {
    self.postMessage({ error: String(error?.message || error) });
  }
};
