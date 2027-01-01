/**
 * client.js — asking someone else's engine for a move, or for its opinion.
 *
 * Two kinds of engine sit behind one function. Those that speak UCI, the
 * text protocol chess programs use, are talked to directly; the others have a
 * small adapter that takes a position and answers with a move. Either way the
 * answer comes back as one of *our* legal moves, checked against our own
 * rules: a foreign engine can suggest, but it can't put anything on the board
 * that isn't chess.
 */
import { WHITE, BLACK, opposite, applyMove, nextContext } from "../engine.js";
import { toFen, findUci } from "../fen.js";
import { positionKey } from "../rules.js";
import { moveToUci } from "../online.js";
import { depthForTime } from "../clock.js";

/** How long to wait for a move beyond the engine's own limit. */
const GRACE_MS = 15000;
/** How long to wait for an engine to start, on top of any visible download. */
const START_MS = 60000;
const MATE = 100000;

/** Our move for its text. Some engines don't say that a pawn becomes a queen. */
const ourMove = (board, turn, ctx, uci) =>
  uci ? findUci(board, turn, ctx, uci) || findUci(board, turn, ctx, uci + "q") : null;

/** A line of text moves → our moves, as far as it makes sense. */
function ourLine(board, turn, ctx, ucis) {
  const line = [];
  for (const uci of ucis) {
    const move = ourMove(board, turn, ctx, uci);
    if (!move) break;
    line.push(move);
    board = applyMove(board, move);
    ctx = nextContext(ctx, move);
    turn = opposite(turn);
  }
  return line;
}

/** "info depth 9 score cp 31 nodes 900 pv e2e4 e7e5" → what it says. */
export function parseInfo(text) {
  const words = text.trim().split(/\s+/);
  if (words[0] !== "info" || !words.includes("score")) return null;
  const after = (name) => words[words.indexOf(name) + 1];
  const number = (name) => (words.includes(name) ? Number(after(name)) : undefined);
  const mate = number("mate");
  return {
    depth: number("depth"),
    ...(words.includes("multipv") && { rank: number("multipv") }),
    nodes: number("nodes"),
    // A mate in n: huge, and huger the sooner it is. Mate in 0 is being mated.
    score: mate != null ? (mate > 0 ? MATE - mate : -MATE - mate) : number("cp"),
    line: words.includes("pv") ? words.slice(words.indexOf("pv") + 1) : [],
  };
}

/** Talk UCI to a worker that takes and gives lines of text. */
function uciConversation(worker) {
  let listener = () => {};
  worker.onmessage = ({ data }) => {
    for (const line of String(data).split("\n")) listener(line.trim());
  };
  const say = (text) => worker.postMessage(text);
  const until = (word) =>
    new Promise((resolve) => {
      listener = (line) => line.startsWith(word) && resolve(line);
    });
  return {
    async start() {
      const ok = until("uciok");
      say("uci");
      await ok;
      say("ucinewgame");
      const ready = until("readyok");
      say("isready");
      await ready;
    },
    ask({ start, moves, level, ms, only }) {
      for (const [name, value] of Object.entries(level.options || {})) {
        say(`setoption name ${name} value ${value}`);
      }
      say(`position fen ${start}${moves.length ? ` moves ${moves.join(" ")}` : ""}`);
      let info = {};
      const ranked = []; // the best line, the second best, …
      return new Promise((resolve) => {
        listener = (line) => {
          const heard = parseInfo(line);
          if (heard?.rank) ranked[heard.rank - 1] = heard;
          if (heard && !(heard.rank > 1)) info = { ...info, ...heard };
          if (line.startsWith("bestmove")) resolve({ ...info, ranked, move: line.split(/\s+/)[1] });
        };
        const moves = only ? ` searchmoves ${only}` : "";
        say(`go ${level.depth ? `depth ${level.depth} ` : ""}movetime ${ms}${moves}`);
      });
    },
  };
}

/**
 * Talk to one of our adapters: one question, one answer. An engine with a big
 * download reports its progress first, and says when it is ready.
 */
function plainConversation(worker, onProgress, slowStart) {
  return {
    start: () =>
      new Promise((resolve, reject) => {
        if (!slowStart) return resolve();
        worker.onmessage = ({ data }) => {
          if (data.progress != null) onProgress(data.progress);
          else if (data.error) reject(new Error(data.error));
          else if (data.ready) resolve();
        };
      }),
    ask: (question) =>
      new Promise((resolve, reject) => {
        worker.onmessage = ({ data }) =>
          data.error ? reject(new Error(data.error)) : resolve(data);
        worker.postMessage({ ...question, level: { ...question.level, ms: question.ms } });
      }),
  };
}

/** Reject if `promise` takes too long; `extend` starts the wait again. */
function withLimit(promise, ms, what) {
  let timer;
  let fail;
  const limit = new Promise((_, reject) => {
    fail = () => reject(new Error(what));
    timer = setTimeout(fail, ms);
  });
  return {
    result: Promise.race([promise, limit]).finally(() => clearTimeout(timer)),
    extend() {
      clearTimeout(timer);
      timer = setTimeout(fail, ms);
    },
  };
}

/**
 * The game so far, as an engine wants it: a starting position and the moves
 * since. Only as much of it as truly leads to the position in question — an
 * engine given a move that can't be played may crash, or quietly go on from a
 * different game.
 */
function gameSoFar({ board, turn, ctx, plies = [] }) {
  let from = plies.length;
  let next = positionKey(board, turn, ctx);
  while (from > 0) {
    const p = plies[from - 1];
    const leadsTo = positionKey(applyMove(p.board, p.played), opposite(p.color), nextContext(p.ctx, p.played));
    if (leadsTo !== next) break;
    next = positionKey(p.board, p.color, p.ctx);
    from--;
  }
  const since = plies.slice(from);
  const first = since[0] || { board, color: turn, ctx };
  return {
    start: toFen(first.board, first.color, first.ctx),
    moves: since.map((p) => moveToUci(p.played)),
    fen: toFen(board, turn, ctx, 1 + since.filter((p) => p.color === BLACK).length),
  };
}

const ABANDONED = "abandoned";

/** One running copy of an engine. */
function startSession(engine, onProgress) {
  const worker = engine.start();
  let limit = null;
  const heard = (share) => {
    limit?.extend(); // still downloading: that isn't being stuck
    onProgress(share);
  };
  const talk =
    engine.protocol === "uci"
      ? uciConversation(worker)
      : plainConversation(worker, heard, engine.slowStart);
  // Not every failure arrives as an answer: a missing file is an error event.
  const broken = new Promise((_, reject) => {
    worker.onerror = (e) => {
      e.preventDefault?.();
      reject(new Error(e.message || "it could not be loaded"));
    };
  });
  broken.catch(() => {});
  let stop;
  const stopped = new Promise((_, reject) => {
    stop = () => reject(new Error(ABANDONED));
  });
  stopped.catch(() => {});
  const within = (ms, promise, what) => {
    limit = withLimit(Promise.race([promise, broken, stopped]), ms, what);
    return limit.result;
  };
  const ready = within(START_MS, talk.start(), "it took too long to start");
  const session = {
    ready,
    started: false,
    ask: (question, ms) => within(ms + GRACE_MS, talk.ask(question), "it took too long to answer"),
    close() {
      worker.terminate();
      stop();
    },
  };
  ready.then(
    () => (session.started = true),
    () => {} // whoever asks for a move hears about it
  );
  return session;
}

/** Engines too big to hold twice: one copy, whoever is using it. */
const shared = new Map();

/**
 * Open an engine from the catalog. It starts (and downloads) straight away.
 *
 * `move({ board, turn, ctx, plies, level, clockMs })` resolves to
 *   { move, line, depth, score, nodes, ms, chance?, candidates? }
 * with `score` in centipawns from White's side, as everywhere in the app.
 * It rejects if the engine can't be loaded, gives up, or answers nonsense.
 *
 * `analyse({ board, turn, ctx, plies, lines, only, depth, ms })` is for UCI
 * engines: the best `lines` moves, or a verdict on the move `only`, as
 *   [{ move, pv, score, depth }]   best first; pv is what follows the move
 *
 * `shares({ board, turn, ctx, plies, elo })` is for Maia: every legal move
 * with the share of players rated `elo` expected to choose it, as
 *   [{ move, share }]              most popular first
 *
 * `abandon()` forgets a question that no longer matters, because the game was
 * left or a move taken back. Most of these engines can't be interrupted, so
 * that means starting a new copy; one that is slow to start is left to finish
 * its (short) thought instead, and the next question waits for it.
 */
export function openEngine(engine, { onProgress = () => {} } = {}) {
  if (!engine.slowStart) return openOwn(engine, onProgress);

  let entry = shared.get(engine.id);
  if (!entry) {
    const listeners = new Set();
    const tellAll = (share) => listeners.forEach((tell) => tell(share));
    entry = { engine: openOwn(engine, tellAll), listeners };
    shared.set(engine.id, entry);
    // One that failed is not handed to the next to ask: they get a new try.
    const mine = entry;
    entry.engine.ready().catch(() => shared.get(engine.id) === mine && shared.delete(engine.id));
  }
  const mine = entry;
  const tell = (share) => onProgress(share); // a name of its own, per user
  mine.listeners.add(tell);
  return {
    ...mine.engine,
    close() {
      if (!mine.listeners.delete(tell) || mine.listeners.size) return;
      if (shared.get(engine.id) === mine) shared.delete(engine.id);
      mine.engine.close();
    },
  };
}

function openOwn(engine, onProgress) {
  let session = startSession(engine, onProgress);
  let thinking = null;
  let era = 0; // goes up when what was asked no longer matters

  /** Wait your turn, then `work` with an engine that is up and running. */
  const queue = (work) => {
    const before = thinking;
    const asked = era;
    const current = () => {
      if (asked !== era) throw new Error(ABANDONED);
    };
    const now = (async () => {
      if (before) await before.catch(() => {});
      current();
      session ||= startSession(engine, onProgress);
      const mine = session;
      await mine.ready;
      current();
      return work(mine);
    })();
    thinking = now;
    const done = () => {
      if (thinking === now) thinking = null;
    };
    now.then(done, done);
    return now;
  };

  const chooseMove = async (mine, { board, turn, ctx, plies, level, clockMs = null }) => {
    // With a clock running, never spend more than a small share of it. An
    // engine that can't be told how long to take is given an easier level.
    const notch = engine.untimed && clockMs != null ? depthForTime(clockMs, level) : level;
    const setting = engine.levels[notch - 1];
    const ms = Math.min(setting.ms ?? 1000, clockMs == null ? Infinity : Math.max(50, clockMs / 30));
    const began = Date.now();
    const said = await mine.ask({ ...gameSoFar({ board, turn, ctx, plies }), level: setting, ms }, ms);
    const move = ourMove(board, turn, ctx, said.move);
    if (!move) throw new Error(`it suggested ${said.move || "nothing"}, which isn't a legal move`);
    const line = ourLine(board, turn, ctx, said.line || []);
    return {
      move,
      line: line.length ? line : [move],
      depth: said.depth ?? null,
      nodes: said.nodes ?? null,
      score: said.score == null ? null : said.score * (turn === WHITE ? 1 : -1),
      ms: Date.now() - began,
      chance: said.chance ?? null,
      candidates: (said.candidates || [])
        .map((c) => ({ ...c, move: ourMove(board, turn, ctx, c.move) }))
        .filter((c) => c.move),
    };
  };

  return {
    id: engine.id,
    ready: () => (session ||= startSession(engine, onProgress)).ready,
    move: (question) => queue((mine) => chooseMove(mine, question)),

    analyse: ({ board, turn, ctx, plies, lines = 1, only = null, depth, ms }) =>
      queue(async (mine) => {
        const said = await mine.ask(
          {
            ...gameSoFar({ board, turn, ctx, plies }),
            level: { depth, options: { MultiPV: lines } },
            only: only && moveToUci(only),
            ms,
          },
          ms
        );
        const sign = turn === WHITE ? 1 : -1;
        return said.ranked.filter(Boolean).flatMap((r) => {
          const [move, ...pv] = ourLine(board, turn, ctx, r.line);
          return move ? [{ move, pv, score: r.score * sign, depth: r.depth }] : [];
        });
      }),

    shares: ({ board, turn, ctx, plies, elo }) =>
      queue(async (mine) => {
        const said = await mine.ask(
          { ...gameSoFar({ board, turn, ctx, plies }), level: { elo }, everyMove: true, ms: 1000 },
          START_MS
        );
        return said.candidates
          .map(({ move, share }) => ({ move: ourMove(board, turn, ctx, move), share }))
          .filter((c) => c.move);
      }),

    abandon() {
      if (!thinking || engine.slowStart) return;
      era++;
      thinking = null;
      // Still starting up, it hasn't been asked anything yet: let it.
      if (!session?.started) return;
      session.close();
      session = null;
    },
    close() {
      era++;
      session?.close();
      session = null;
    },
  };
}
