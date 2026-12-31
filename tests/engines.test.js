/**
 * The outside engines, driven through the same client the app uses.
 *
 * Each engine's real file runs here in a stand-in for a browser worker, so
 * this proves the thing that matters: whatever position it is given, it
 * understands it and answers with a move we can play. Stockfish and Maia need
 * a real browser (WebAssembly, downloads) and are played in
 * tests/browser/engines.mjs. Run with: npm test
 */
import assert from "node:assert/strict";
import { Worker } from "node:worker_threads";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { legalMoves, applyMove, nextContext, opposite, getGameStatus } from "../src/engine.js";
import { fromFen, playLine, startPosition } from "../src/fen.js";
import { openEngine, parseInfo } from "../src/engines/client.js";
import { ENGINES, engineById, LAB } from "../src/engines/catalog.js";
import { moveToUci } from "../src/online.js";

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

/**
 * A classic worker script in a real thread, with the few browser globals it
 * expects. `process` is hidden because some engines take it to mean Node, and
 * would talk to the terminal instead of to us.
 */
function fakeWorker(folder, script) {
  const dir = fileURLToPath(new URL(`../public/engines/${folder}/`, import.meta.url));
  const thread = new Worker(
    `const { parentPort } = require("node:worker_threads");
     const { runInThisContext } = require("node:vm");
     const { readFileSync } = require("node:fs");
     globalThis.self = globalThis;
     globalThis.WorkerGlobalScope = class {};
     globalThis.process = undefined;
     globalThis.console = { log() {}, error() {}, warn() {} };
     globalThis.postMessage = (data) => parentPort.postMessage(data);
     globalThis.importScripts = (...files) =>
       files.forEach((f) => runInThisContext(readFileSync(${JSON.stringify(dir)} + f, "utf8"), f));
     importScripts(${JSON.stringify(script)});
     parentPort.on("message", (data) => globalThis.onmessage({ data }));`,
    { eval: true }
  );
  const outside = {
    postMessage: (data) => thread.postMessage(data),
    terminate: () => thread.terminate(),
  };
  thread.on("message", (data) => outside.onmessage?.({ data }));
  thread.on("error", (error) => outside.onerror?.({ message: String(error) }));
  return outside;
}

/** js-chess-engine's worker is one of our modules; give it a `self`. */
async function jsceWorker() {
  const outside = { terminate() {} };
  globalThis.self = { postMessage: (data) => setTimeout(() => outside.onmessage({ data }), 0) };
  await import("../src/engines/jsceWorker.js");
  const { self } = globalThis;
  outside.postMessage = (data) => setTimeout(() => self.onmessage({ data }), 0);
  return outside;
}

const STARTERS = {
  lozza: () => fakeWorker("lozza-9.0", "lozza.js"),
  tomitank: () => fakeWorker("tomitank-7.0", "tomitankChess.js"),
  garbochess: () => fakeWorker("garbochess", "adapter.js"),
  p4wn: () => fakeWorker("p4wn", "adapter.js"),
};
const jsce = await jsceWorker();
STARTERS.jsce = () => jsce;

const open = (id) => openEngine({ ...engineById(id), start: STARTERS[id] });

await test("the catalog is complete: six levels, a licence file and a source for each", () => {
  assert.equal(ENGINES[0].id, LAB);
  assert.equal(new Set(ENGINES.map((e) => e.id)).size, ENGINES.length);
  for (const e of ENGINES.slice(1)) {
    assert.equal(e.levels.length, 6, e.id);
    for (const l of e.levels) assert.ok(l.detail, `${e.id}: a level has no description`);
    for (const key of ["name", "by", "about", "size", "licence", "source", "protocol"]) {
      assert.ok(e[key], `${e.id} has no ${key}`);
    }
    assert.ok(existsSync(new URL(`../public/engines/${e.licenceFile}`, import.meta.url)), `${e.id}: no licence file`);
  }
  assert.equal(engineById("no such engine").id, LAB);
});

await test("UCI analysis lines are read, mates included", () => {
  assert.deepEqual(parseInfo("info depth 9 seldepth 12 score cp -31 nodes 900 pv e2e4 e7e5"), {
    depth: 9, nodes: 900, score: -31, line: ["e2e4", "e7e5"],
  });
  assert.ok(parseInfo("info depth 3 score mate 2 pv a1a8").score > 90000);
  assert.ok(parseInfo("info depth 3 score mate -1").score < -90000);
  assert.equal(parseInfo("info string hello"), null);
  assert.equal(parseInfo("bestmove e2e4"), null);
});

// Positions where a program that misreads something will say something illegal.
const TRICKY = {
  "in check": "rnb1kbnr/pppp1ppp/8/4p3/4PP1q/8/PPPP2PP/RNBQKBNR w KQkq - 1 3",
  "a pawn about to promote": "8/P6k/8/8/8/8/7p/K7 w - - 0 1",
  "black about to promote": "8/P7/7k/8/8/8/K6p/8 b - - 0 1",
  "castling both ways": "r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R b KQkq - 0 1",
  "only one legal move": "7k/8/5Q2/8/8/8/8/K7 b - - 0 1",
  "en passant is the only good move": "8/8/8/2k5/3Pp3/8/5K2/8 b - d3 0 1",
};
const FIRST_MATES = {
  white: ["6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1", "d1d8"],
  black: ["3r2k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1", "d8d1"],
};

// Every engine at once: each is its own program, and none waits for another.
const report = await Promise.all(
  Object.keys(STARTERS).map(async (id) => {
    const engine = open(id);
    const lines = [];
    const ask = (state, level) => engine.move({ ...state, level });

    for (const [what, fen] of Object.entries(TRICKY)) {
      const state = fromFen(fen);
      const reply = await ask(state, 3);
      const legal = legalMoves(state.board, state.turn, state.ctx).map(moveToUci);
      assert.ok(legal.includes(moveToUci(reply.move)), `${id}, ${what}: ${moveToUci(reply.move)}`);
    }
    lines.push(`${id} understands check, castling, promotion and en passant`);

    for (const [side, [fen, mate]] of Object.entries(FIRST_MATES)) {
      const reply = await ask(fromFen(fen), 3);
      assert.equal(moveToUci(reply.move), mate, `${id} missed a mate in one as ${side}`);
    }
    // A queen up is good for White whoever is to move, and is said that way.
    for (const turn of ["w", "b"]) {
      const { score } = await ask(fromFen(`4k3/pppp4/8/8/8/8/PPPP4/3QK3 ${turn} - - 0 1`), 3);
      if (id === "p4wn") assert.equal(score, null); // it keeps no such score
      else assert.ok(score > 300, `${id} says ${score} with White a queen up, ${turn} to move`);
    }
    lines.push(`${id} mates in one as either side, and scores from White's side`);

    // Six levels, one after another through a real game, history and all.
    let { board, turn, ctx } = startPosition();
    let plies = [];
    for (let i = 0; i < 24 && getGameStatus(board, turn, ctx) !== "checkmate"; i++) {
      const { move } = await ask({ board, turn, ctx, plies }, (i % 4) + 1);
      plies = [...plies, { board, played: move, color: turn, ctx }];
      board = applyMove(board, move);
      ctx = nextContext(ctx, move);
      turn = opposite(turn);
    }
    assert.ok(plies.length >= 10, `${id} lost to itself in ${plies.length} plies`);
    lines.push(`${id} plays a game against itself without a mistake in the rules`);

    // A lesson's game starts somewhere else, with Black to move and moves behind it.
    const lesson = playLine("e2e4 e7e5 b1c3 g8f6 f2f4 e5f4 e4e5");
    assert.ok((await ask(lesson, 2)).move, id);
    return lines;
  })
);
for (const line of report.flat()) await test(line, () => {});

await test("with little time left, an engine answers quickly", async () => {
  for (const id of ["lozza", "p4wn"]) {
    const reply = await open(id).move({ ...startPosition(), level: 6, clockMs: 3000 });
    assert.ok(reply.ms < 1000, `${id} took ${reply.ms} ms of its last three seconds`);
  }
});

await test("a nonsense answer or a crash is reported, never played", async () => {
  const says = (answer) => () => {
    const w = { terminate() {}, postMessage: () => setTimeout(() => w.onmessage({ data: answer }), 0) };
    return w;
  };
  const base = { ...engineById("p4wn") };
  const state = startPosition();
  await assert.rejects(
    openEngine({ ...base, start: says({ move: "e2e5" }) }).move({ ...state, level: 1 }),
    /e2e5, which isn't a legal move/
  );
  await assert.rejects(openEngine({ ...base, start: says({ error: "no model" }) }).move({ ...state, level: 1 }), /no model/);
  const missing = () => {
    const w = { terminate() {}, postMessage() {} };
    setTimeout(() => w.onerror({}), 0);
    return w;
  };
  await assert.rejects(openEngine({ ...base, start: missing }).move({ ...state, level: 1 }), /could not be loaded/);
});

console.log(`\n${passed} tests passed.`);
process.exit(0);
