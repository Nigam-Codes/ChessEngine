/**
 * Stockfish as the teacher, and Maia's word on what players at your level do.
 *
 * The first half runs the real Stockfish and checks that what it teaches is
 * right: a blunder is called one, for the right reason, and a good move is
 * never marked down. The rest checks how the answers are put together.
 * Run with: npm test
 */
import assert from "node:assert/strict";
import { WHITE, BLACK, applyMove, bestMove, moveToString } from "../src/engine.js";
import { fromFen, findUci, playLine, startPosition } from "../src/fen.js";
import { verdictForLoss, moveGrade, explainMistake, isOnlyMove } from "../src/coach.js";
import { mistakeFrom } from "../src/mistakes.js";
import { buildWalkthrough } from "../src/walkthrough.js";
import { openEngine } from "../src/engines/client.js";
import { engineById, LAB } from "../src/engines/catalog.js";
import { teach, teacherById, TEACHERS } from "../src/engines/teacher.js";
import { describePeople, strongerThan, RATINGS } from "../src/people.js";
import { sameMove } from "../src/grade.js";
import { fakeWorker } from "./fakeWorker.js";

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

const stockfish = openEngine({
  ...engineById("stockfish"),
  start: () => fakeWorker("stockfish-19", "stockfish-19-lite-single.js"),
});
const teacher = teach(stockfish, "stockfish");

/** Grade a move, given as text, in a position given as FEN. */
async function gradeIn(fen, uci) {
  const { board, turn, ctx } = fromFen(fen);
  const played = findUci(board, turn, ctx, uci);
  assert.ok(played, `${uci} is not legal in ${fen}`);
  const g = await teacher.grade({ board, color: turn, ctx, played, plies: [] });
  return { ...g, verdict: verdictForLoss(moveGrade(g.bestScore, g.playedScore, turn)), color: turn };
}

console.log("teachers");

await test("the menu offers Stockfish first, and the Lab engine", () => {
  assert.deepEqual(TEACHERS.map((t) => t.id), ["stockfish", LAB]);
  assert.equal(teacherById("nobody").id, "stockfish");
  for (const t of TEACHERS) assert.ok(engineById(t.id).id === t.id && t.about);
});

await test("a blunder is called one, with the reply that punishes it", async () => {
  // 1. e4 e5 2. Ba6, and the bishop is simply taken.
  const g = await gradeIn("rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", "f1a6");
  assert.equal(g.verdict.bucket, "blunder");
  assert.match(moveToString(g.playedLine[0], g.board), /a6/);
  assert.ok(g.playedLine[0].captured === "wb");
  assert.ok(!g.goodMoves.some((m) => m.to[0] === 2 && m.to[1] === 0), "Ba6 is not among the good moves");
});

await test("the same for Black, whose losses count the other way", async () => {
  const g = await gradeIn("rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2", "d8h4");
  assert.equal(g.verdict.bucket, "blunder");
  assert.ok(g.playedScore > g.bestScore, "scores are from White's side");
});

await test("the best move is never marked down, even one it didn't list", async () => {
  const book = await gradeIn("rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", "g1f3");
  assert.equal(book.verdict.bucket, "best");
  // Playable, if not its first choice. Whatever it thinks, never above best.
  const slow = await gradeIn("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "a2a3");
  assert.ok(slow.playedScore != null && slow.playedScore <= slow.bestScore);
  assert.ok(slow.playedLine.length, "and it says what it expects next");
});

await test("it sees a trap the Lab engine falls for", async () => {
  // The Noah's Ark trap: 8. Qxd4 wins a pawn, and then ...c5 and ...c4 shut
  // the bishop in on b3. The loss is further off than the Lab engine looks.
  const fen = "r1bqkbnr/2p2ppp/p2p4/1p6/3pP3/1B6/PPP2PPP/RNBQK2R w KQkq - 0 8";
  const { board, turn, ctx } = fromFen(fen);
  const played = findUci(board, turn, ctx, "d1d4");
  const lab = bestMove(board, turn, 4, ctx);
  const seen = lab.allMoves.find((m) => sameMove(m.move, played));
  assert.ok(["best", "good"].includes(verdictForLoss(moveGrade(lab.score, seen.score, turn)).bucket));

  const g = await gradeIn(fen, "d1d4");
  assert.ok(["mistake", "blunder"].includes(g.verdict.bucket), g.verdict.verdict);
  const story = explainMistake(applyMove(board, played), g.playedLine, turn, { extraCaptures: [played.captured] });
  assert.match([story.first, story.threat, story.result].join(" "), /queen|bishop/, "and it can say why");
});

await test("an only move is recognised", async () => {
  // White is mated on the back rank unless the rook takes.
  const g = await gradeIn("6k1/5ppp/8/8/8/8/4rPPP/R5K1 w - - 0 1", "a1a8");
  assert.equal(moveToString(g.best, g.board), "Ra8");
  assert.ok(isOnlyMove(g.bestScore, g.secondScore, WHITE));
});

await test("a position saved as a drill accepts every move that is as good", async () => {
  // A queen up with many ways to stay there, and one that gives her away.
  const g = await gradeIn("4k3/2p5/8/8/8/8/3Q4/6K1 w - - 0 1", "d2d6");
  assert.equal(g.verdict.bucket, "blunder");
  assert.ok(g.goodMoves.length > 4, `only ${g.goodMoves.length} good moves kept`);
  const blunder = (m) => m.from[1] === 3 && m.to[0] === 2 && m.to[1] === 3;
  assert.ok(!g.goodMoves.some(blunder), "not the blunder itself");
});

await test("a hint comes with alternatives, best first", async () => {
  const { board, turn, ctx } = fromFen("6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1");
  const hint = await teacher.hint({ board, color: turn, ctx, plies: [] });
  assert.equal(moveToString(hint.move, board), "Rd8");
  assert.ok(hint.candidates.length > 1 && sameMove(hint.candidates[0].move, hint.move));
});

await test("a review grades each move once, skips the given ones, and reports progress", async () => {
  const game = playLine("e2e4 e7e5 f1a6 b7a6 g1f3 d8h4 f3h4");
  const steps = [];
  const grades = await teacher.review({ plies: game.plies, from: 2 }, (done, total) => steps.push([done, total]));
  assert.deepEqual(grades.map((g) => g.ply), [2, 3, 4, 5, 6]);
  assert.deepEqual(steps, [[1, 5], [2, 5], [3, 5], [4, 5], [5, 5]]);
  const buckets = Object.fromEntries(grades.map((g) => [g.playedStr, verdictForLoss(g).bucket]));
  assert.equal(buckets.Ba6, "blunder");
  assert.equal(buckets.Qh4, "blunder");
  assert.equal(buckets.bxa6, "best");
  assert.equal(buckets.Nxh4, "best");
  const walk = buildWalkthrough({ plyLog: game.plies, grades, evalHistory: [], color: BLACK });
  assert.deepEqual(walk.map((s) => s.moveStr), ["Qh4"]);
  assert.ok(walk[0].goodMoves.length, "the walkthrough knows the other good moves");
});

await test("leaving the game stops it at once, and it is ready for the next", async () => {
  const s = startPosition();
  const long = stockfish.analyse({ ...s, lines: 4, ms: 5000 });
  const queued = stockfish.analyse({ ...s, lines: 1, ms: 50 });
  await new Promise((r) => setTimeout(r, 100));
  const began = Date.now();
  stockfish.abandon();
  await assert.rejects(long, /abandoned/);
  await assert.rejects(queued, /abandoned/);
  const next = await stockfish.analyse({ ...s, lines: 2, ms: 100 });
  assert.equal(next.length, 2);
  assert.ok(Date.now() - began < 3000);
});

await test("an engine left while it is still starting is not taken for broken", async () => {
  const fresh = openEngine({
    ...engineById("stockfish"),
    start: () => fakeWorker("stockfish-19", "stockfish-19-lite-single.js"),
  });
  const asked = fresh.move({ ...startPosition(), level: 1 });
  fresh.abandon();
  await assert.rejects(asked, /abandoned/);
  await fresh.ready();
  assert.ok((await fresh.move({ ...startPosition(), level: 1 })).move);
  fresh.close();
});
stockfish.close();

/* --- Saying why, when the damage is further off --------------------------- */

const line = (start, text) => playLine(text, start).plies.map((p) => p.played);

const QUIET_THEN_LOST = "1r2k3/p7/8/8/8/8/P7/1N2K3 b - - 0 1";
const lostLater = line({ ...fromFen(QUIET_THEN_LOST), plies: [] }, "a7a6 a2a3 a6a5 a3a4 b8b1");

await test("a loss several moves away is not called positional", () => {
  // The rook could take the knight at once; in this line it waits.
  const { board } = fromFen("4k3/p7/8/8/8/8/P7/1N2K3 b - - 0 1");
  assert.ok(explainMistake(board, lostLater.slice(0, 4), WHITE).quiet, "four quiet moves are quiet");
  const story = explainMistake(board, lostLater, WHITE);
  assert.ok(story.later);
  assert.equal(story.moves.length, 5, "told up to where the damage is done");
  assert.match(story.result, /you lose a knight/);
});

await test("an even trade further on is not reported as a loss", () => {
  const fen = "3rk3/p7/8/8/8/8/P7/3RK3 b - - 0 1";
  const trade = line({ ...fromFen(fen), plies: [] }, "a7a6 a2a3 a6a5 a3a4 d8d1 e1d1");
  const story = explainMistake(fromFen(fen).board, trade, WHITE);
  assert.ok(!story.later, JSON.stringify(story.result));
});

await test("a saved mistake and the walkthrough tell a later loss the same way", () => {
  const { board, turn, ctx } = fromFen("4k3/p7/8/8/8/8/P7/1N2K3 w - - 0 1");
  const played = findUci(board, turn, ctx, "e1e2");
  const best = findUci(board, turn, ctx, "b1d2");
  const graded = { color: turn, best, playedLine: lostLater, wpLoss: 40, verdict: "Blunder" };
  const saved = mistakeFrom({ board, ctx, played, ...graded });
  assert.match(saved.why, /catches up with you a few moves later: a6 a3 a5 a4 .*you lose a knight/);
  const [step] = buildWalkthrough({
    plyLog: [{ board, ctx, color: turn, played }],
    grades: [{ ply: 0, loss: 300, playedStr: "Ke2", bestStr: "Nd2", ...graded }],
    evalHistory: [],
  });
  assert.match(step.points[0], /Nothing is lost right away, but it catches up with you/);
});

/* --- Players at your level ------------------------------------------------- */

const spot = startPosition();
const named = (uci) => findUci(spot.board, spot.turn, spot.ctx, uci);
const shares = (obj) => Object.entries(obj).map(([uci, share]) => ({ move: named(uci), share })).sort((a, b) => b.share - a.share);
const say = (o) =>
  describePeople({
    board: spot.board, played: named("g2g4"), best: named("e2e4"), goodMoves: [], costly: true, rating: 1400,
    mine: shares({ g2g4: 0.3, e2e4: 0.4, d2d4: 0.3 }), stronger: shares({ g2g4: 0.1, e2e4: 0.6, d2d4: 0.3 }), ...o,
  }).join(" ");

await test("a mistake everyone makes is the one to fix first", () => {
  assert.match(say({}), /common mistake at your level: 30% of 1400-rated players would play g4 too. Worth fixing first/);
  assert.match(say({}), /e4 is found by 40% at 1400 and 60% at 1800/);
});

await test("one hardly anybody makes is called a slip", () => {
  const text = say({ mine: shares({ g2g4: 0.004, e2e4: 0.996 }) });
  assert.match(text, /Not a typical mistake: under 1%/);
});

await test("a better move nobody finds is called hard, and an easier one is offered", () => {
  const text = say({
    mine: shares({ g2g4: 0.1, e2e4: 0.03, d2d4: 0.5 }),
    stronger: shares({ g2g4: 0.1, e2e4: 0.06, d2d4: 0.5 }),
    goodMoves: [{ from: [6, 4], to: [4, 4] }, { from: [6, 3], to: [4, 3] }],
  });
  assert.match(text, /e4 is hard to find: 3% at 1400, and still 6% at 1800/);
  assert.match(text, /d4 is about as good and easier to spot: 50%/);
  // Not offered when the teacher doesn't think it as good.
  assert.doesNotMatch(say({ mine: shares({ g2g4: 0.1, e2e4: 0.03, d2d4: 0.5 }) }), /easier to spot/);
});

await test("a good move is praised by how few would find it", () => {
  const good = (mine, stronger) => say({ played: named("e2e4"), costly: false, mine: shares(mine), stronger: shares(stronger) });
  assert.match(good({ e2e4: 0.06, d2d4: 0.94 }, { e2e4: 0.3 }), /hard move to find: only 6%.*At 1800 it's 30%/);
  assert.equal(good({ e2e4: 0.5 }, { e2e4: 0.5 }), "", "a forced move is no achievement");
  assert.doesNotMatch(good({ e2e4: 0.5, d2d4: 0.5 }, { e2e4: 0.52 }), /At 1800/, "no difference, nothing to say");
});

await test("at the top of the scale there is nobody stronger to compare with", () => {
  assert.equal(strongerThan(1400), 1800);
  assert.equal(strongerThan(2600), 2600);
  assert.ok(RATINGS.every((r) => r >= 600 && r <= 2600));
  const text = say({ rating: 2600 });
  assert.match(text, /e4 is found by 40% at 2600\./);
});

console.log(`\n${passed} tests passed.`);
process.exit(0);
