/**
 * catalog.js — every engine you can play against.
 *
 * The app's own engine comes first, and its rules are the ones that count.
 * The others are other people's programs, run unmodified. They are listed here
 * as opponents; two of them can also teach, whoever you are playing: see
 * teacher.js (Stockfish) and ../people.js (Maia).
 *
 * Each has six `levels`, one per notch of the strength slider. A level says
 * how the engine is held back, in terms the engine itself understands:
 *   depth, ms   — how far it may look, and for how long
 *   options     — UCI options to set first (Stockfish has an Elo setting)
 *   elo, level  — for engines with a strength scale of their own
 *                 (`untimed` marks those that can't be given a time limit)
 *   detail      — the same thing in words, for the slider's label
 *
 * Levels are the engine's settings, not measured ratings: "Club" in one
 * engine is not promised to play like "Club" in another.
 */

/** Hang on to a slow phone, but never let one move take forever. */
const DEFAULT_MS = 3000;

const depths = (...list) =>
  list.map((depth) => ({ depth, ms: DEFAULT_MS, detail: `depth ${depth}` }));
const fullStrength = (ms) => ({ ms, detail: `full strength, ${ms / 1000} s a move` });
const stockfishElo = (elo, ms) => ({
  ms,
  options: { "Skill Level": 20, UCI_LimitStrength: true, UCI_Elo: elo },
  detail: `its ${elo} Elo setting`,
});

/** A file under public/, found from wherever the app is served. */
const file = (path) => new URL(`engines/${path}`, document.baseURI).toString();

export const LAB = "lab";

export const ENGINES = [
  {
    id: LAB,
    name: "Lab engine",
    by: "this app",
    about: "The engine this app is built around. It shows you what it's thinking.",
  },
  {
    id: "stockfish",
    name: "Stockfish 19",
    by: "the Stockfish developers and Chess.com",
    about:
      "The strongest chess engine there is, in its small version for browsers. It can also hold back, from about 1300 Elo up to full strength.",
    size: "1.9 MB",
    licence: "GPL-3.0",
    licenceFile: "stockfish-19/COPYING.txt",
    source: "https://github.com/nmrugg/stockfish.js",
    protocol: "uci",
    start: () => new Worker(file("stockfish-19/stockfish-19-lite-single.js")),
    levels: [
      {
        depth: 1,
        ms: 500,
        options: { "Skill Level": 0, UCI_LimitStrength: false },
        detail: "its lowest skill setting",
      },
      stockfishElo(1320, 300),
      stockfishElo(1600, 300),
      stockfishElo(2000, 500),
      stockfishElo(2500, 700),
      {
        ms: 1000,
        options: { "Skill Level": 20, UCI_LimitStrength: false },
        detail: "full strength, 1 s a move",
      },
    ],
  },
  {
    id: "maia",
    name: "Maia-3",
    by: "the CSSLab at the University of Toronto",
    about:
      "Learned from millions of games between people, so it plays like one, with human mistakes at the level you pick. It doesn't calculate ahead at all.",
    size: "37 MB",
    licence: "AGPL-3.0 (model), MIT (code that runs it)",
    licenceFile: "maia-3/AGPL-3.0.txt",
    source: "https://github.com/CSSLab/maia3",
    protocol: "plain",
    slowStart: true,
    start: () => new Worker(new URL("./maiaWorker.js", import.meta.url), { type: "module" }),
    levels: [600, 1000, 1400, 1800, 2200, 2600].map((elo) => ({
      elo,
      detail: `set to play like a ${elo}-rated person`,
    })),
  },
  {
    id: "lozza",
    name: "Lozza 9",
    by: "Colin Jenkins",
    about: "A strong engine written by hand in JavaScript, with a small neural network inside.",
    size: "0.6 MB",
    licence: "free to use",
    licenceFile: "lozza-9.0/LICENCE.txt",
    source: "https://github.com/op12no2/lozza",
    protocol: "uci",
    start: () => new Worker(file("lozza-9.0/lozza.js")),
    levels: [...depths(1, 2, 3, 5, 8), fullStrength(1000)],
  },
  {
    id: "tomitank",
    name: "tomitankChess 7",
    by: "Tamás Kuzmics",
    about: "Another strong JavaScript engine, from Hungary, and still being improved.",
    size: "0.4 MB",
    licence: "GPL-3.0",
    licenceFile: "tomitank-7.0/LICENSE.txt",
    source: "https://github.com/tomitank/tomitankchess",
    protocol: "uci",
    start: () => new Worker(file("tomitank-7.0/tomitankChess.js")),
    levels: [...depths(1, 2, 3, 5, 8), fullStrength(1000)],
  },
  {
    id: "garbochess",
    name: "GarboChess",
    by: "Gary Linscott",
    about:
      "A classic from 2011, when a browser that played good chess was news. Its author later worked on Stockfish and Leela.",
    size: "0.1 MB",
    licence: "BSD-3-Clause",
    licenceFile: "garbochess/LICENSE.txt",
    source: "https://github.com/glinscott/garbochess-js",
    protocol: "plain",
    start: () => new Worker(file("garbochess/adapter.js")),
    levels: [...depths(1, 2, 3, 5, 7), fullStrength(1000)],
  },
  {
    id: "jsce",
    name: "js-chess-engine",
    by: "Josef Jadrný",
    about: "A small, friendly engine made for web games. A gentle opponent on its lower levels.",
    size: "0.1 MB",
    licence: "MIT",
    licenceFile: "js-chess-engine/LICENSE.txt",
    source: "https://github.com/josefjadrny/js-chess-engine",
    protocol: "plain",
    start: () => new Worker(new URL("./jsceWorker.js", import.meta.url), { type: "module" }),
    untimed: true,
    // It has five levels, so the first notch is level 1 made less careful.
    levels: [
      { level: 1, variety: 80, detail: "level 1 of 5, and careless" },
      ...[1, 2, 3, 4, 5].map((level) => ({ level, variety: 0, detail: `level ${level} of 5` })),
    ],
  },
  {
    id: "p4wn",
    name: "p4wn",
    by: "Douglas Bagnall and friends",
    about: "Began in 2002 as chess in 5 kilobytes of code. Quick, simple and fun to beat.",
    size: "0.1 MB",
    licence: "public domain",
    licenceFile: "p4wn/LICENCE.txt",
    source: "https://github.com/douglasbagnall/p4wn",
    protocol: "plain",
    start: () => new Worker(file("p4wn/adapter.js")),
    untimed: true,
    levels: depths(1, 2, 3, 4, 5, 6),
  },
];

export const engineById = (id) => ENGINES.find((e) => e.id === id) || ENGINES[0];
export const licenceUrl = (engine) => file(engine.licenceFile);

const STORAGE_KEY = "chess-lab-engine-v1";

export function loadEngineChoice() {
  try {
    return engineById(localStorage.getItem(STORAGE_KEY)).id;
  } catch {
    return LAB;
  }
}

export function saveEngineChoice(id) {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Not remembered; it still applies until the page is closed.
  }
}
