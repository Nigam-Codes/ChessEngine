import React, { useCallback, useMemo, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  WHITE,
  BLACK,
  opposite,
  initialBoard,
  legalMoves,
  applyMove,
  evaluate,
  getGameStatus,
  moveToString,
  squareName,
  inCheck,
  findKing,
  initialContext,
  nextContext,
} from "./engine.js";
import LearnMode from "./LearnMode.jsx";
import EnginePicker from "./engines/EnginePicker.jsx";
import { LAB, engineById, loadEngineChoice, saveEngineChoice } from "./engines/catalog.js";
import { openEngine } from "./engines/client.js";
import TeacherPicker from "./engines/TeacherPicker.jsx";
import { openTeacher, loadTeacherChoice, saveTeacherChoice } from "./engines/teacher.js";
import { describePeople, strongerThan, loadPeopleChoice, savePeopleChoice } from "./people.js";
import { describePlies, goalMet, recordGameWon } from "./fullGames.js";
import {
  classifyMove,
  moveGrade,
  isOnlyMove,
  explainLine,
  explainMistake,
  describeMove,
  socraticPrompt,
  blunderCheck,
  threatReport,
  verdictForLoss,
  PIECE_NAMES,
} from "./coach.js";
import { summarize, topMistakes, habitReport, criticalMoments, moveNumberFor } from "./review.js";
import { targetsForDrag, squareKey } from "./planning.js";
import { playSound, soundForMove, loadMuted, setMuted, isMuted } from "./sounds.js";
import { capturedFrom, drawVerdict } from "./material.js";
import { outcomeFor, positionKey, TERMINAL, DRAW_REASONS } from "./rules.js";
import { premoveSquares, resolvePremove } from "./premove.js";
import { openingForMoves } from "./openings.js";
import { THEMES, loadTheme, applyTheme } from "./themes.js";
import { isNative } from "./pwa.js";
import { cardModel, drawCard, CARD_WIDTH, CARD_HEIGHT } from "./share.js";
import { buildWalkthrough } from "./walkthrough.js";
import { mistakeFrom, recordMistakes } from "./mistakes.js";
import { whyIllegal, whyStuck } from "./whyNot.js";
import { useOnlineSession, loadSession, saveSession } from "./useOnlineSession.js";
import {
  encodeMove,
  moveToUci,
  uciToWire,
  moveFromWire,
  classifyIncoming,
  resolveSync,
  shareLink,
  parseJoin,
  formatCode,
  PUBLIC_URL,
  PROTOCOL_VERSION,
} from "./online.js";
import {
  TIME_CONTROLS,
  DEFAULT_CONTROL,
  findControl,
  createClocks,
  tick,
  addIncrement,
  formatClock,
  flagResult,
  depthForTime,
  pressureSplit,
  PRESSURE_THRESHOLD_MS,
} from "./clock.js";
import { LESSONS } from "./lessons.js";
import MiniBoard, { GLYPHS } from "./MiniBoard.jsx";
import ArrowLayer from "./Arrows.jsx";
import {
  HABITS,
  analyzeMove,
  gradingEvents,
  loadHabitStats,
  saveHabitStats,
  clearHabitStats,
  emptyStats,
} from "./habits.js";

const STRENGTH_LABELS = ["Beginner", "Casual", "Club", "Sharp", "Fierce", "Ruthless"];
// Beginners don't just search shallower — they also pick imperfect moves.
// Probability the engine plays a near-best candidate instead of the best.
const FUZZ_BY_DEPTH = [0, 0.6, 0.3, 0, 0, 0, 0];

const COLOR_NAME = { w: "White", b: "Black" };
// chess.com-style move marks. The buckets come from verdictForLoss in
// coach.js, so these are a rendering of the existing grades, not a new scale.
const GRADE_MARKS = {
  only: "!",
  best: "★",
  good: "✓",
  inaccuracy: "?!",
  mistake: "?",
  blunder: "??",
};
const PROMOTION_NAMES = { q: "Queen", r: "Rook", b: "Bishop", n: "Knight" };
// How long a piece takes to slide. Matches .piece-anim in the stylesheet.
const SLIDE_MS = 150;
// The least time between your move and the engine's reply landing: your
// piece's slide, then a beat. Without it a fast engine answers inside your
// own animation and the two moves land as one.
const REPLY_PAUSE_MS = SLIDE_MS + 350;
// Half the flip: squash shut, swap sides, open again. Matches --flip-ms in the
// stylesheet — keep the two in step.
const FLIP_MS = 160;

/** "Engine" on its own reads as "the engine" in a sentence; a name stays. */
const theEngine = (name) => (name === "Engine" ? "the engine" : name);

function statusText(status, turn, thinking, playerColor, vsHuman, flagged, ended, online = false, engineName = "Engine") {
  // Online there is a "you" and an "opponent", not two colours at one desk.
  if (online) {
    if (ended) {
      if (ended.outcome === "agreed") return "Draw agreed.";
      return ended.winner === playerColor ? "Your opponent resigned — you win!" : "You resigned.";
    }
    if (status === "checkmate") {
      return turn !== playerColor ? "Checkmate — you win!" : "Checkmate — your opponent wins.";
    }
    if (status === "stalemate") return "Stalemate — draw.";
    if (status === "insufficient") return "Draw — neither side has enough material to mate.";
    if (status === "fifty-move") return "Draw — fifty moves with no pawn move or capture.";
    if (status === "repetition") return "Draw — the same position three times.";
    if (turn !== playerColor) return "Your opponent's move…";
    return status === "check" ? "Check! Your move." : "Your move.";
  }
  // Resignation and agreement aren't facts about the position — nothing on the
  // board says the game stopped — so they're carried separately and read first.
  if (ended) {
    if (ended.outcome === "agreed") return "Draw agreed.";
    if (vsHuman) {
      return `${COLOR_NAME[opposite(ended.winner)]} resigned — ${COLOR_NAME[ended.winner]} wins.`;
    }
    return ended.winner === playerColor
      ? "The engine resigned — you win!"
      : "You resigned. The engine wins.";
  }
  if (flagged) {
    if (flagged.outcome === "flagged-draw") {
      return "Out of time — but the win needs material. Draw.";
    }
    if (vsHuman) return `${COLOR_NAME[turn]} flagged — ${COLOR_NAME[flagged.winner]} wins on time!`;
    return flagged.winner === playerColor
      ? "The engine flagged — you win on time!"
      : "Out of time — you lose on time.";
  }
  // `turn` is the side to move — and when the game is over, the side that has
  // no moves left, i.e. the loser.
  if (status === "checkmate") {
    if (vsHuman) return `Checkmate — ${COLOR_NAME[opposite(turn)]} wins!`;
    return turn !== playerColor ? "Checkmate — you win!" : `Checkmate — ${theEngine(engineName)} wins.`;
  }
  if (status === "stalemate") return "Stalemate — draw.";
  if (status === "insufficient") return "Draw — neither side has enough material to mate.";
  if (status === "fifty-move") return "Draw — fifty moves with no pawn move or capture.";
  if (status === "repetition") return "Draw — the same position three times.";
  if (thinking) return `${engineName} is thinking…`;
  if (vsHuman) {
    return status === "check"
      ? `Check! ${COLOR_NAME[turn]} to move.`
      : `${COLOR_NAME[turn]} to move.`;
  }
  if (status === "check") return "Check! Your move.";
  return "Your move.";
}

/**
 * What an outside engine says about its move. Not much, usually: a program
 * tells you what it expects to happen, and Maia how many people would play it.
 */
function OutsideThoughts({ telemetry, name }) {
  const { move, board, line, candidates } = telemetry;
  const played = moveToString(move, board);
  const same = (c) => moveToString(c.move, board) === played;
  return (
    <>
      {candidates.length > 0 ? (
        <>
          <p className="muted small">What people at this level play here:</p>
          <ol className="candidates">
            {candidates.map((c) => (
              <li key={moveToString(c.move, board)} className={same(c) ? "chosen" : ""}>
                <span className="cand-move">{moveToString(c.move, board)}</span>
                <span className="cand-score">{Math.round(c.share * 100)}%</span>
                {same(c) && <span className="cand-tag">played</span>}
              </li>
            ))}
          </ol>
          {!candidates.some(same) && <p>This time it chose {played}, a rarer move.</p>}
        </>
      ) : (
        <p>
          {name} played <strong>{played}</strong>.
        </p>
      )}
      {line.length > 1 && (
        <p className="engine-plan">
          <span className="muted small">What it expects:</span>{" "}
          {explainLine(board, line, move.piece[0], { maxPlies: 5 }).moves.join(" ")}
        </p>
      )}
      {candidates.length === 0 && (
        <p className="muted small">
          To see the moves an engine weighed up, and their scores, play the Lab engine.
        </p>
      )}
    </>
  );
}

/** Maia's word on a move: what players at your level would do. */
function PeopleSay({ lines, waiting }) {
  if (!lines) return waiting ? <p className="muted small people-say">Asking what players at your level do…</p> : null;
  if (!lines.length) return null;
  return (
    <div className="people-say">
      <strong>Players at your level</strong>
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}

/** Format centipawns as pawns, e.g. +1.25 / −0.40, with mate detection. */
function formatScore(cp) {
  if (cp == null) return "—";
  if (cp > 90000) return "mate for White";
  if (cp < -90000) return "mate for Black";
  const pawns = cp / 100;
  return (pawns > 0 ? "+" : "") + pawns.toFixed(2);
}

export default function ChessEngineLab() {
  const [mode, setMode] = useState("play"); // "play" | "learn"
  const [opponent, setOpponent] = useState("engine"); // "engine" | "human" | "online"
  const [playerColor, setPlayerColor] = useState(WHITE);
  const [board, setBoard] = useState(initialBoard);
  const [turn, setTurn] = useState(WHITE);
  const [selected, setSelected] = useState(null); // { r, c } or null
  const [lastMove, setLastMove] = useState(null);
  const [history, setHistory] = useState([]); // notation strings, in order
  const [thinking, setThinking] = useState(false);
  const [depth, setDepth] = useState(3);
  const [status, setStatus] = useState("playing");
  const [telemetry, setTelemetry] = useState(null); // last engine search result
  // Teacher mode state.
  const [teacherMode, setTeacherMode] = useState(false);
  const [coachReport, setCoachReport] = useState(null); // grading of your last move
  const [threats, setThreats] = useState(null); // dangers after the engine's reply
  const [hint, setHint] = useState(null); // full analysis backing the hint ladder
  const [hintLevel, setHintLevel] = useState(0); // 0 = hidden … 4 = best move
  const [hintLoading, setHintLoading] = useState(false);
  const [lessonIndex, setLessonIndex] = useState(0);
  // Board display options.
  const [flipped, setFlipped] = useState(false);
  const [blindfold, setBlindfold] = useState(false);
  // Hot-seat: rotate the board so the side to move sees their own pieces.
  const [autoFlip, setAutoFlip] = useState(true);
  // Where a new game starts from: the opening, or a generated practice position.
  // Blitz: clocks in milliseconds, plus the moment the running clock last
  // started. Time is always recomputed from real timestamps, never decremented
  // by the interval, so a late or throttled tick can't gift back spent time.
  const [timed, setTimed] = useState(false);
  const [controlId, setControlId] = useState(DEFAULT_CONTROL);
  const [clocks, setClocks] = useState(() => createClocks(DEFAULT_CONTROL));
  const [flagged, setFlagged] = useState(null); // { outcome, winner }
  // Endings that aren't on the board: resignation and an agreed draw. Kept
  // apart from `status` so getGameStatus stays a pure function of the position.
  const [ended, setEnded] = useState(null); // { outcome, winner }
  const [drawOffer, setDrawOffer] = useState(null); // hot-seat: { from }
  const [drawReply, setDrawReply] = useState(null); // what the engine said back
  // A pawn is on the last rank and the player has to say what it becomes:
  // { r, c, moves } — four moves that differ only in `promotion`.
  const [promotionChoice, setPromotionChoice] = useState(null);
  // The result card over the board. Opens itself when the game ends and can be
  // dismissed, because the final position is usually the thing you want to see.
  // The result card is up whenever the game is over, unless you put it away.
  // Derived rather than opened by an effect, so it arrives in the same frame
  // as the result itself instead of one render behind it.
  const [cardDismissed, setCardDismissed] = useState(false);
  const setCardOpen = useCallback((open) => setCardDismissed(!open), []);
  // Stepping back through the game. Counted in plies *already played*, so
  // `viewPly` is an index into plyLog and `null` means "watching the live
  // game" — distinct from "happen to be on the last ply", so a new move
  // doesn't strand you in history.
  const [viewPly, setViewPly] = useState(null);
  // A position that is not in the game record — the better move, or the line
  // the engine expected — shown read-only while the walkthrough replays it:
  // { board, lastMove, turn }. Takes precedence over the history view.
  const [scratch, setScratch] = useState(null);
  // Read by goToPly, which can be called twice in one tick by the replay.
  const viewPlyRef = useRef(null);
  const scratchRef = useRef(null);
  viewPlyRef.current = viewPly;
  scratchRef.current = scratch;
  // A move queued while the engine is still thinking, played the instant it
  // becomes your turn — how blitz actually feels. { from: {r,c}, to: {r,c} }.
  const [premove, setPremove] = useState(null);
  // Which step of the guided post-mortem is showing, or null when it is closed.
  const [walkStep, setWalkStep] = useState(null);
  // Blunder check: in teacher mode, pause a move that throws something away
  // and give one chance to look again. Opt-in, and remembered.
  const [blunderCheckOn, setBlunderCheckOn] = useState(() => {
    try {
      return localStorage.getItem("chess-lab-blunder-check-v1") === "1";
    } catch {
      return false;
    }
  });
  // A move held back by the blunder check: { move, warning }.
  const [pendingMove, setPendingMove] = useState(null);
  // Why the move you just tried isn't allowed: { text, board }. It belongs to
  // the position it was said about, so any move or undo retires it.
  const [ruleNote, setRuleNote] = useState(null);
  // "Show me": the coach's explanation drawn on the position it is about.
  // { ply, arrows } — active only while the board is showing that ply.
  const [coachLens, setCoachLens] = useState(null);
  const turnStartRef = useRef(null);
  const [startMode, setStartMode] = useState("standard"); // standard|midgame|endgame
  const [startDifficulty, setStartDifficulty] = useState("balanced");
  // What a game that didn't start from move one is about: { label, target },
  // plus `game` when it is a lesson's full game (see fullGames.js).
  const [scenario, setScenario] = useState(null);
  // The lesson to open Learn at, when coming back from its full game.
  const [openLesson, setOpenLesson] = useState(null);
  const [settingUp, setSettingUp] = useState(false);
  // Every ply of this game, captured before the move was applied. This is the
  // input for the post-game coach report (and, later, PGN export).
  const [plyLog, setPlyLog] = useState([]);
  // Castling rights + en-passant target: the rules state a board can't hold.
  const [ctx, setCtx] = useState(initialContext);
  const [reviewGrades, setReviewGrades] = useState(null);
  const [reviewProgress, setReviewProgress] = useState(null);
  const [reviewColor, setReviewColor] = useState(WHITE); // which report is shown
  // User-drawn annotations (chess.com style): right-click-drag an arrow,
  // right-click a square to highlight it, left-click to clear everything.
  // The ✏️ Draw toggle lets touch screens draw with a plain drag.
  const [userArrows, setUserArrows] = useState([]); // board coords
  const [userHighlights, setUserHighlights] = useState([]); // "r-c" keys
  const [previewArrow, setPreviewArrow] = useState(null);
  // Where the in-progress sketch may end: a Set of "r-c" keys, or null when
  // the drag began on an empty square and so is freeform.
  const [drawDests, setDrawDests] = useState(null);
  const [muted, setMutedState] = useState(loadMuted);
  const [boardTheme, setBoardTheme] = useState(loadTheme);
  // The piece that just moved, rendered one frame at its *old* offset so CSS
  // can slide it home. Cleared as soon as the transition starts.
  const [slide, setSlide] = useState(null);
  // A piece being dragged: { from, piece, x, y } in client coordinates.
  const [drag, setDrag] = useState(null);
  const dragRef = useRef(null);
  const [drawMode, setDrawMode] = useState(false);
  const drawStartRef = useRef(null);
  const boardElRef = useRef(null);
  // Game record for the post-game review.
  const [evalHistory, setEvalHistory] = useState([]); // static eval after each ply
  const [gradeLog, setGradeLog] = useState([]); // { moveStr, loss } per graded move
  // Snapshots taken just before each of your moves, so Undo can rewind a
  // full move pair (your move + the engine's reply) in one click.
  const [past, setPast] = useState([]);
  // Habit tracker: lifetime stats (localStorage) and this game's counts.
  const [habitStats, setHabitStats] = useState(loadHabitStats);
  const [gameCounts, setGameCounts] = useState({});

  const workerRef = useRef(null);
  // Who chooses the opponent's moves: our own engine, or one from the catalog.
  const [engineId, setEngineId] = useState(loadEngineChoice);
  const engineIdRef = useRef(engineId);
  const outsideRef = useRef(null); // the open outside engine, if any
  const askedRef = useRef(null); // the position it was last asked about
  // Who teaches: the Lab engine, or one from engines/teacher.js.
  const [teacherId, setTeacherId] = useState(loadTeacherChoice);
  const teacherIdRef = useRef(teacherId);
  const teacherRef = useRef(null); // the open outside teacher, if any
  const [teacherProgress, setTeacherProgress] = useState(null);
  const [teacherNote, setTeacherNote] = useState(null);
  const [reviewBy, setReviewBy] = useState(null); // who did the last review
  // What players at your level do: { on, rating }, and what Maia has said so
  // far, by rating and position. Predictions never change, so undoing a move
  // or coming back to it in the review needs no second question.
  const [people, setPeople] = useState(loadPeopleChoice);
  const [peopleBook, setPeopleBook] = useState({});
  const peopleAskedRef = useRef(new Set());
  const maiaRef = useRef(null);
  const [peopleProgress, setPeopleProgress] = useState(null);
  // While one downloads: how far along, 0–1 (0 = no telling yet). Else null.
  const [engineProgress, setEngineProgress] = useState(null);
  const [engineNote, setEngineNote] = useState(null);
  // When you last moved, so the engine's reply can wait for your piece to land.
  const lastOwnMoveAtRef = useRef(0);
  const depthRef = useRef(depth);
  depthRef.current = depth;
  const boardRef = useRef(board);
  boardRef.current = board;
  const playerColorRef = useRef(playerColor);
  playerColorRef.current = playerColor;
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const plyLogRef = useRef(plyLog);
  plyLogRef.current = plyLog;
  const timedRef = useRef(timed);
  timedRef.current = timed;
  // Your moves so far this game, for opening-habit detection.
  const yourMovesRef = useRef([]);

  const engineColor = opposite(playerColor);
  const engine = engineById(engineId);
  const engineName = engineId === LAB ? "Engine" : engine.name;
  // Online is a human opponent who happens to be elsewhere, so it shares the
  // hot-seat path ("no engine") and overrides only where it really differs.
  const online = opponent === "online";
  const vsHuman = opponent !== "engine";
  // Moves a lesson's full game began with: shown in the record, never judged.
  const givenPlies = scenario?.game ? scenario.game.plies.length : 0;
  // The side the person at the keyboard may move right now. Against the engine
  // or online that's always your colour; in hot-seat it's whoever is on move.
  const controlledColor = vsHuman && !online ? turn : playerColor;
  // Teacher mode names the rule behind a refused move. Same reach as the rest
  // of the live coach: against the engine, without a clock.
  const explainsRules = teacherMode && !vsHuman && !timed;

  // ---- Online play -------------------------------------------------------
  const net = useOnlineSession();
  // The game in progress with the other device: its number (rematches count
  // up, so a stray message from the last game can't touch this one) and the
  // host's colour. Null until both players are connected.
  const [onlineInfo, setOnlineInfo] = useState(null);
  const [hostPick, setHostPick] = useState("w"); // "w" | "b" | "random"
  // Moves to apply that came from the other device — one per render, so each
  // is checked against the board as it really is by then. { uci, quiet }.
  const [replayQueue, setReplayQueue] = useState([]);
  const [rematch, setRematch] = useState({ mine: false, theirs: false });
  const [joinInput, setJoinInput] = useState("");
  const [joinError, setJoinError] = useState(null);
  const [copied, setCopied] = useState(false);

  const recordHabitEvents = useCallback((events) => {
    if (!events || events.length === 0) return;
    setGameCounts((g) => {
      const next = { ...g };
      for (const id of events) next[id] = (next[id] || 0) + 1;
      return next;
    });
    setHabitStats((s) => {
      const next = { ...s, counts: { ...s.counts } };
      for (const id of events) next.counts[id] = (next.counts[id] || 0) + 1;
      saveHabitStats(next);
      return next;
    });
  }, []);

  const recordGameEnd = useCallback(() => {
    setHabitStats((s) => {
      const next = { ...s, games: s.games + 1 };
      saveHabitStats(next);
      return next;
    });
  }, []);

  /**
   * Everything that happens *around* a move landing: the sound it makes and
   * the slide from its old square. Shared so your moves and the engine's
   * behave identically.
   */
  /**
   * Slide a move's piece onto the board — or, with `reverse`, back off it,
   * when stepping backwards through a game. A reverse FLIP: render the piece
   * one frame at its old offset with transitions off, then drop the offset so
   * CSS carries it home; no piece identity required.
   *
   * The slide also carries what the move captured (faded out as the piece
   * arrives, faded back in when stepping back) and whether it promoted (the
   * pawn slides, then turns into its new piece once it has landed).
   */
  const slideIdRef = useRef(0);
  const animateMove = useCallback((move, { reverse = false } = {}) => {
    const reduced =
      typeof matchMedia === "function" &&
      matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !move) {
      setSlide(null);
      return;
    }
    const id = ++slideIdRef.current;
    const capturedAt = move.captured
      ? { r: move.epCapture ? move.capturedR : move.toR, c: move.epCapture ? move.capturedC : move.toC }
      : null;
    setSlide({
      id,
      reverse,
      fromR: reverse ? move.toR : move.fromR,
      fromC: reverse ? move.toC : move.fromC,
      toR: reverse ? move.fromR : move.toR,
      toC: reverse ? move.fromC : move.toC,
      rook: move.castle
        ? reverse
          ? { fromC: move.rook.toC, toC: move.rook.fromC }
          : { fromC: move.rook.fromC, toC: move.rook.toC }
        : null,
      captured: move.captured || null,
      capturedAt,
      // Only forwards: stepping back, the pawn simply un-becomes a queen.
      promotion: !reverse && move.promotion ? move.piece : null,
      phase: "start",
    });
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        setSlide((sl) => (sl && sl.id === id ? { ...sl, phase: "end" } : sl))
      )
    );
    // Once the slide has finished, a promoting pawn becomes its new piece.
    if (!reverse && move.promotion) {
      setTimeout(
        () => setSlide((sl) => (sl && sl.id === id ? { ...sl, phase: "landed" } : sl)),
        SLIDE_MS + 10
      );
    }
  }, []);

  /**
   * Everything that happens *around* a move landing: the sound it makes and
   * the slide from its old square. Shared so your moves and the engine's
   * behave identically.
   */
  const announceMove = useCallback(
    (move, { check = false, over = false } = {}) => {
      playSound(soundForMove(move, { check, gameOver: over }));
      animateMove(move);
    },
    [animateMove]
  );

  // Grading quality shouldn't drop with an easy opponent, nor stall the
  // reply at high depths: analyze at depth 3-4 regardless of the slider.
  const coachDepth = Math.min(Math.max(depth, 3), 4);

  const makeWorker = useCallback(() => {
    const worker = new Worker(new URL("./engineWorker.js", import.meta.url), {
      type: "module",
    });
    worker.onmessage = (event) => {
      const msg = event.data;
      if (msg.type === "coach") {
        worker.graded?.(msg.coach);
        return;
      }
      if (msg.type === "hint") {
        worker.hinted?.(msg.result);
        return;
      }
      if (msg.type === "generate-done") {
        const p = msg.position;
        setSettingUp(false);
        setBoard(p.board);
        boardRef.current = p.board;
        setCtx(p.ctx);
        ctxRef.current = p.ctx;
        setTurn(p.turn);
        setScenario({ label: p.label, target: p.target });
        setPlyLog([]);
        setStatus(outcomeFor({ board: p.board, turn: p.turn, ctx: p.ctx, plyLog: [] }));
        return;
      }
      if (msg.type === "review-progress") {
        setReviewProgress({ done: msg.done, total: msg.total });
        return;
      }
      if (msg.type === "review-done") {
        worker.reviewed?.(msg.grades);
        return;
      }
      worker.replied?.(msg.reply);
    };
    /** Play the opponent's move, whichever engine chose it. */
    worker.landReply = (msg) => {
      const result = msg.reply;
      /**
       * Land the engine's move. Called after a short pause (see below), so
       * "thinking" stays on until the move is actually on the board — which
       * is also what lets undo, resign or a new game during the pause cancel
       * it cleanly.
       */
      const land = () => {
        const pc = playerColorRef.current;
        setThinking(false);
        // The engine pays for its own thinking out of its own clock.
        if (timedRef.current && turnStartRef.current != null) {
          const spent = Date.now() - turnStartRef.current;
          const engine = opposite(pc);
          setClocks((c) => addIncrement(tick(c, engine, spent), engine));
          turnStartRef.current = Date.now();
        }
        // Keep the position the search ran in: the candidate moves belong to it,
        // not to the board that exists once the reply has been played, and
        // naming them against the wrong position would disambiguate wrongly.
        setTelemetry({ ...result, board: boardRef.current });
        setViewPly(null); // the engine moved; the live game is the thing to show
        if (msg.coach) {
          // The position the explanation is about is the one right after your
          // move — the next entry in the log, once this reply is appended.
          setCoachReport({ ...msg.coach, afterPly: plyLogRef.current.length });
          if (msg.coach.playedScore != null && msg.coach.best) {
            // One grade record — winning chance lost decides it, centipawns
            // describe it — shared by the habit tracker and the review.
            const grade = moveGrade(msg.coach.bestScore, msg.coach.playedScore, pc);
            recordHabitEvents(gradingEvents(grade));
            // A mistake or blunder is kept, to come back as a drill in Learn.
            const { bucket, verdict } = verdictForLoss(grade);
            if (bucket === "mistake" || bucket === "blunder") {
              recordMistakes([
                mistakeFrom({
                  board: msg.coach.board,
                  ctx: msg.coach.ctx,
                  color: pc,
                  played: msg.coach.played,
                  best: msg.coach.best,
                  goodMoves: msg.coach.goodMoves,
                  playedLine: msg.coach.playedLine,
                  verdict,
                  wpLoss: grade.wpLoss,
                }),
              ]);
            }
            setGradeLog((g) => [
              ...g,
              { moveStr: moveToString(msg.coach.played, msg.coach.board), ...grade },
            ]);
          }
        }
        if (!result.move) return;
        const next = applyMove(boardRef.current, result.move);
        const afterCtx = nextContext(ctxRef.current, result.move);
        setCtx(afterCtx);
        // The engine's reply is a ply of this game like any other. It has to be
        // logged: without it plyLog holds only half the game, which would make
        // repetition undetectable and the move-list rewind skip every reply.
        const log = [
          ...plyLogRef.current,
          {
            board: boardRef.current,
            played: result.move,
            color: opposite(pc),
            ctx: ctxRef.current,
            msLeft: null,
          },
        ];
        setPlyLog(log);
        const newStatus = outcomeFor({ board: next, turn: pc, ctx: afterCtx, plyLog: log });
        const over = TERMINAL.has(newStatus);
        if (over) recordGameEnd();
        setBoard(next);
        setStatus(newStatus);
        setLastMove(result.move);
        announceMove(result.move, { check: newStatus === "check", over });
        setTurn(pc);
        setThreats(threatReport(next, pc));
        setEvalHistory((h) => [...h, evaluate(next)]);
        setHistory((h) => [
          ...h,
          moveToString(result.move, log[log.length - 1].board) +
            (newStatus === "checkmate" ? "#" : newStatus === "check" ? "+" : ""),
        ]);
      };
      // Give your own move time to land before the reply does: a fast engine
      // otherwise answers inside your piece's slide and the two moves arrive
      // as one. Never under a clock, where the time is real.
      const pause = timedRef.current
        ? 0
        : Math.max(0, REPLY_PAUSE_MS - (Date.now() - lastOwnMoveAtRef.current));
      if (pause === 0) land();
      // Only if this worker is still the game's: a new game, undo or
      // resignation replaces it, and its reply must then never land.
      else setTimeout(() => workerRef.current === worker && land(), pause);
    };
    return worker;
  }, [recordHabitEvents, recordGameEnd, announceMove]);

  useEffect(() => {
    workerRef.current = makeWorker();
    return () => workerRef.current?.terminate();
  }, [makeWorker]);

  /**
   * Drop whatever is being thought about and start clean. A reply only lands
   * through the worker it was asked with, so replacing the worker is what
   * makes an old answer harmless, from an outside engine too.
   */
  const freshWorker = () => {
    workerRef.current?.terminate();
    workerRef.current = makeWorker();
    outsideRef.current?.abandon();
    teacherRef.current?.abandon();
    return workerRef.current;
  };

  /**
   * An outside engine that can't play is replaced by ours, and you are told.
   * The choice stays saved: next time it may well be back.
   */
  const giveUpOn = (id, error) => {
    const { name } = engineById(id);
    console.warn(`${name}: ${error.message}`);
    outsideRef.current?.close();
    outsideRef.current = null;
    engineIdRef.current = LAB;
    setEngineId(LAB);
    setEngineProgress(null);
    setEngineNote(
      `${name} couldn't play: ${error.message}. The Lab engine has taken over.` +
        (navigator.onLine === false ? " You're offline, and it hasn't been downloaded yet." : "")
    );
  };

  /** The chosen outside engine, started if it isn't running yet. */
  const outsideEngine = () => {
    const id = engineIdRef.current;
    if (outsideRef.current?.id === id) return outsideRef.current;
    outsideRef.current?.close();
    const opened = openEngine(engineById(id), {
      onProgress: (share) => outsideRef.current === opened && setEngineProgress(share),
    });
    outsideRef.current = opened;
    setEngineProgress(0);
    opened.ready().then(
      () => outsideRef.current === opened && setEngineProgress(null),
      (error) => outsideRef.current === opened && giveUpOn(id, error)
    );
    return opened;
  };
  useEffect(
    () => () => {
      outsideRef.current?.close();
      teacherRef.current?.close();
      maiaRef.current?.close();
      // Gone for good, so that a remount starts new ones.
      outsideRef.current = teacherRef.current = maiaRef.current = null;
    },
    []
  );

  /* ---------------- Who teaches ---------------- */

  /** Ask the Lab engine's worker to grade a move, give a hint or review. */
  const labGrade = (worker, coach) =>
    new Promise((resolve) => {
      worker.graded = resolve;
      worker.postMessage({ type: "coach", coach });
    });
  const labHint = (worker, asked) =>
    new Promise((resolve) => {
      worker.hinted = resolve;
      worker.postMessage({ type: "hint", ...asked });
    });
  const labReview = (worker, asked) =>
    new Promise((resolve) => {
      worker.reviewed = resolve;
      worker.postMessage({ type: "review", ...asked });
    });

  const giveUpOnTeacher = (id, error) => {
    const { name } = engineById(id);
    console.warn(`${name} (teacher): ${error.message}`);
    teacherRef.current?.close();
    teacherRef.current = null;
    teacherIdRef.current = LAB;
    setTeacherId(LAB);
    setTeacherProgress(null);
    setTeacherNote(
      `${name} couldn't teach: ${error.message}. The Lab engine is standing in.` +
        (navigator.onLine === false ? " You're offline, and it hasn't been downloaded yet." : "")
    );
  };

  /** The chosen outside teacher, started if it isn't running yet. */
  const outsideTeacher = () => {
    if (teacherRef.current) return teacherRef.current;
    const id = teacherIdRef.current;
    const opened = openTeacher(id, {
      onProgress: (share) => teacherRef.current === opened && setTeacherProgress(share),
    });
    teacherRef.current = opened;
    setTeacherProgress(0);
    opened.ready().then(
      () => teacherRef.current === opened && setTeacherProgress(null),
      (error) => teacherRef.current === opened && giveUpOnTeacher(id, error)
    );
    return opened;
  };

  /**
   * Put a question to whoever teaches: resolves to { answer, by }. If an
   * outside teacher can't answer, the Lab engine does, and you are told; if
   * you pick another teacher while it is being worked out, that one is asked
   * instead. It never settles once the worker it was asked with has been
   * replaced: the game it was about is gone.
   */
  const askTeacher = (worker, askOutside, askLab) => {
    const by = teacherIdRef.current;
    if (by === LAB) return askLab().then((answer) => ({ answer, by }));
    const teacher = outsideTeacher();
    return askOutside(teacher).then(
      (answer) => ({ answer, by }),
      (error) => {
        if (workerRef.current !== worker) return new Promise(() => {});
        if (teacherRef.current === teacher) giveUpOnTeacher(by, error);
        return askTeacher(worker, askOutside, askLab);
      }
    );
  };

  const chooseTeacher = (id) => {
    teacherRef.current?.close();
    teacherRef.current = null;
    teacherIdRef.current = id;
    setTeacherId(id);
    saveTeacherChoice(id);
    setTeacherNote(null);
    setTeacherProgress(null);
    // A hint is this teacher's opinion, and so is a review.
    setHint(null);
    setHintLevel(0);
    setReviewGrades(null);
    if (id !== LAB) outsideTeacher();
  };

  /** Maia, asked what people play rather than asked to play. */
  const openMaia = () => {
    if (maiaRef.current) return maiaRef.current;
    const opened = openEngine(engineById("maia"), {
      onProgress: (share) => maiaRef.current === opened && setPeopleProgress(share),
    });
    maiaRef.current = opened;
    setPeopleProgress(0);
    opened.ready().then(
      () => maiaRef.current === opened && setPeopleProgress(null),
      (error) => maiaRef.current === opened && giveUpOnPeople(error)
    );
    return opened;
  };
  const closeMaia = () => {
    maiaRef.current?.close();
    maiaRef.current = null;
    peopleAskedRef.current.clear();
    setPeopleProgress(null);
  };
  const giveUpOnPeople = (error) => {
    console.warn(`Maia-3 (players at your level): ${error.message}`);
    closeMaia();
    setPeople((p) => ({ ...p, on: false }));
    setTeacherNote(
      `Maia-3 couldn't say what players at your level do: ${error.message}.` +
        (navigator.onLine === false ? " You're offline, and it hasn't been downloaded yet." : "")
    );
  };
  const choosePeople = (choice) => {
    setPeople(choice);
    savePeopleChoice(choice);
    setTeacherNote(null);
    if (!choice.on) closeMaia();
  };

  const chooseEngine = (id) => {
    outsideRef.current?.close();
    outsideRef.current = null;
    engineIdRef.current = id;
    setEngineId(id);
    saveEngineChoice(id);
    setEngineNote(null);
    setEngineProgress(null);
    // Changed your mind while the last one was thinking, or downloading: the
    // new one takes over the same question.
    if (thinking) askOpponent(freshWorker(), askedRef.current);
    else if (id !== LAB) outsideEngine(); // fetch it now, not at the first move
  };

  /**
   * Ask the opponent for a move. `coach` is the grading of your last move,
   * which is always our own engine's work; the move lands once both are in.
   */
  const askOpponent = (worker, asked) => {
    askedRef.current = asked;
    const { board, color, ctx, plies, clockMs = null, coach = null } = asked;
    const level = depthRef.current;
    const labMove = () =>
      new Promise((resolve) => {
        worker.replied = resolve;
        worker.postMessage({
          type: "move",
          board,
          color,
          depth: clockMs == null ? level : depthForTime(clockMs, level),
          ctx,
          fuzz: FUZZ_BY_DEPTH[level] || 0,
        });
      });
    const outsideMove = (id) =>
      outsideEngine()
        .move({ board, turn: color, ctx, plies, level, clockMs })
        .then(
          (reply) => ({ ...reply, by: id }),
          (error) => {
            // If that game is gone, so is the question.
            if (workerRef.current !== worker) return new Promise(() => {});
            // Never leave you waiting for an opponent who isn't coming.
            giveUpOn(id, error);
            return labMove();
          }
        );

    const graded = coach
      ? askTeacher(
          worker,
          (teacher) => teacher.grade(coach),
          () => labGrade(worker, coach)
        ).then(({ answer, by }) => ({ ...answer, by }))
      : null;
    const replied = engineIdRef.current === LAB ? labMove() : outsideMove(engineIdRef.current);
    Promise.all([replied, graded]).then(([reply, grade]) => {
      if (workerRef.current === worker) worker.landReply({ reply, coach: grade });
    });
  };

  // Have the teachers ready by the time you need them: fetched when Teacher
  // mode is switched on, not in the middle of your first move.
  const teaching = teacherMode && opponent === "engine" && !timed;
  useEffect(() => {
    if (teaching && teacherId !== LAB) outsideTeacher();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teaching, teacherId]);
  useEffect(() => {
    if (teaching && people.on) openMaia();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teaching, people.on]);

  // Legal moves for the currently selected piece.
  const targets = useMemo(() => {
    if (!selected) return [];
    return legalMoves(board, controlledColor, ctx).filter(
      (m) => m.fromR === selected.r && m.fromC === selected.c
    );
  }, [board, selected, controlledColor, ctx]);

  // Where a premove may be aimed: geometry, not legality. See premove.js for
  // why ordinary move generation is the wrong tool here.
  const premoveTargets = useMemo(
    () => (selected ? premoveSquares(board, selected) : new Set()),
    [board, selected]
  );

  const gameOver = TERMINAL.has(status) || !!flagged || !!ended;

  /* ---------------- Stepping through the game ---------------- */

  // plyLog[i].board is the position *before* ply i, so plyLog[i] is exactly
  // "after i plies" — which makes viewPly both a ply count and an index.
  const viewingHistory = viewPly !== null && viewPly < plyLog.length;
  // Anything that is not the live game: a past position, or a hypothetical
  // one the walkthrough is playing out. Either way the board is read-only.
  const reviewing = viewingHistory || !!scratch;
  const shownBoard = scratch ? scratch.board : viewingHistory ? plyLog[viewPly].board : board;
  // The move that produced the position on screen, so the from/to highlight
  // follows you back through the game.
  // The king in check on the position shown — live or rewound — gets a glow.
  // In history the side to move is whoever played the next ply.
  const checkSquare = useMemo(() => {
    const side = scratch ? scratch.turn : viewingHistory ? plyLog[viewPly].color : turn;
    return inCheck(shownBoard, side) ? findKing(shownBoard, side) : null;
  }, [shownBoard, scratch, viewingHistory, viewPly, plyLog, turn]);

  const shownLastMove = scratch
    ? scratch.lastMove
    : viewingHistory
    ? viewPly > 0
      ? plyLog[viewPly - 1].played
      : null
    : lastMove;

  const goToPly = useCallback(
    (n) => {
      const total = plyLog.length;
      const clamped = Math.max(0, Math.min(total, n));
      const from = viewPlyRef.current === null ? total : viewPlyRef.current;
      const leavingScratch = !!scratchRef.current;
      viewPlyRef.current = clamped >= total ? null : clamped;
      scratchRef.current = null;
      setScratch(null);
      setViewPly(clamped >= total ? null : clamped);
      setSelected(null);
      setPromotionChoice(null);
      // One step is a move: play it, forwards or backwards, with its sound.
      // A jump of several moves is not a move, and simply appears — and
      // leaving a hypothetical position for the game is not a move either.
      if (leavingScratch) {
        setSlide(null);
      } else if (clamped === from + 1) {
        const move = plyLog[from].played;
        animateMove(move);
        playSound(soundForMove(move));
      } else if (clamped === from - 1) {
        animateMove(plyLog[clamped].played, { reverse: true });
        playSound("move");
      } else if (clamped !== from) {
        setSlide(null);
      }
    },
    [plyLog, animateMove]
  );

  // ←/→ walk the game, Home/End jump to the ends. Ignored while typing, and
  // while the picker is up — Escape owns that.
  // A layout effect, so the handler changes in the same update as the board.
  // Attached any later, a key pressed just as the engine moved would count
  // from the game as it was before, and ← would jump to the start.
  useLayoutEffect(() => {
    const onKey = (e) => {
      if (promotionChoice) return;
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const current = viewPly === null ? plyLog.length : viewPly;
      if (e.key === "ArrowLeft") goToPly(current - 1);
      else if (e.key === "ArrowRight") goToPly(current + 1);
      else if (e.key === "Home") goToPly(0);
      else if (e.key === "End") goToPly(plyLog.length);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goToPly, viewPly, plyLog.length, promotionChoice]);

  /**
   * Grades from the post-game review, keyed by the ply they belong to. The
   * review already computes a centipawn loss per ply; running it through the
   * same verdictForLoss the live coach uses means a move can never be a
   * "Mistake" on the board and an "Inaccuracy" in the panel.
   */
  const gradeByPly = useMemo(() => {
    if (!reviewGrades) return null;
    const map = new Map();
    for (const g of reviewGrades) {
      // A move that was the only good one outranks "Excellent" — finding it
      // took more than avoiding a mistake, and the badge should say so.
      const verdict = g.only
        ? { verdict: "Only move!", tone: "good", bucket: "only" }
        : verdictForLoss(g);
      map.set(g.ply, { ...g, ...verdict });
    }
    return map;
  }, [reviewGrades]);

  // The badge to draw on the board: the grade of the move that just landed,
  // sitting on the square it landed on.
  const shownBadge = useMemo(() => {
    // A hypothetical position was never played, so it has no grade.
    if (!gradeByPly || scratch) return null;
    const played = viewingHistory ? viewPly : plyLog.length;
    if (played === 0) return null;
    const grade = gradeByPly.get(played - 1);
    if (!grade) return null;
    const move = plyLog[played - 1].played;
    return { r: move.toR, c: move.toC, bucket: grade.bucket, verdict: grade.verdict };
  }, [gradeByPly, viewingHistory, viewPly, plyLog, scratch]);

  // What each side has taken, and who is up. Derived from the board, so it is
  // right after an undo or a generated position without any bookkeeping — and
  // it follows you back through the game for free.
  const captured = useMemo(() => capturedFrom(shownBoard), [shownBoard]);

  // The result card opens itself the moment the game ends. Dismissing it
  // doesn't touch `gameOver`, so it stays closed; once the game is no longer
  // over (a new game, a rematch), the next result opens it again.
  const cardOpen = gameOver && !cardDismissed;
  useEffect(() => {
    if (!gameOver) setCardDismissed(false);
  }, [gameOver]);

  // A counter purely to re-render the clock display; the times themselves are
  // always derived from timestamps, never from how often this fires.
  const [clockNow, setClockNow] = useState(0);
  useEffect(() => {
    if (!timed || gameOver || settingUp) return;
    const id = setInterval(() => setClockNow((n) => n + 1), 100);
    return () => clearInterval(id);
  }, [timed, gameOver, settingUp]);

  /** Time left for a colour right now, counting the move in progress. */
  const liveClock = (color) => {
    const committed = clocks[color];
    if (!timed || gameOver || color !== turn || turnStartRef.current == null) return committed;
    return Math.max(0, committed - (Date.now() - turnStartRef.current));
  };

  // Flag the moment a clock empties. Whether that is a win or a draw depends
  // on whether the opponent has enough material to mate.
  useEffect(() => {
    if (!timed || gameOver || turnStartRef.current == null) return;
    if (liveClock(turn) <= 0) {
      setFlagged(flagResult(board, turn));
      setThinking(false);
    }
  });

  /**
   * Commit a move that has already been chosen. Split out from the click
   * handler so the promotion picker can play the move the player picked
   * without duplicating any of this — there is still exactly one move path.
   */
  const playMove = (move, { remote = false, quiet = false } = {}) => {
    setViewPly(null); // playing on always snaps back to the live game
    // A move arriving from the other device must not cancel the premove you
    // queued against it — releasing that premove is the whole point.
    if (!remote) {
      setPremove(null);
      lastOwnMoveAtRef.current = Date.now();
    }
    setPromotionChoice(null);
    setDrawOffer(null);
    setDrawReply(null);
    setPast((p) => [
      ...p,
      {
        board, lastMove, telemetry, status, history, coachReport, threats,
        evalHistory, gradeLog, turn, ctx, plyLog,
        yourMoves: yourMovesRef.current,
      },
    ]);
    const next = applyMove(board, move);
    const afterCtx = nextContext(ctx, move);
    setCtx(afterCtx);
    // Record the ply for the post-game report, capturing the position it was
    // played in so the review can grade it exactly as it happened. The status
    // is worked out *after*, because repetition is a fact about the whole log.
    const msLeftAtMove = timed ? liveClock(turn) : null;
    const log = [...plyLog, { board, played: move, color: turn, ctx, msLeft: msLeftAtMove }];
    setPlyLog(log);
    const newStatus = outcomeFor({ board: next, turn: opposite(turn), ctx: afterCtx, plyLog: log });
    // Charge the mover for the time they just used, then hand over the clock.
    if (timed && turnStartRef.current != null) {
      const spent = Date.now() - turnStartRef.current;
      setClocks((c) => addIncrement(tick(c, turn, spent), turn));
      turnStartRef.current = Date.now();
    }
    // Habit tracking is a personal profile — pause it in hot-seat so an
    // opponent's blunders never land in your lifetime stats.
    if (!vsHuman) {
      // Habit detection compares the position before and after your move.
      // Undone moves stay counted — the habit still happened.
      recordHabitEvents(
        analyzeMove({
          prevBoard: board,
          nextBoard: next,
          move,
          // From a random midgame/endgame there is no opening to judge, so
          // push past the opening windows in analyzeMove rather than
          // reporting "brought the queen out early" on move 30.
          // A lesson's game that began with real opening moves keeps count.
          moveNumber:
            yourMovesRef.current.length + 1 + (scenario && !scenario.game?.fromMoveOne ? 50 : 0),
          previousMoves: yourMovesRef.current,
          color: playerColor,
        })
      );
      yourMovesRef.current = [...yourMovesRef.current, move];
    }
    setBoard(next);
    setSelected(null);
    setLastMove(move);
    // A burst of moves replayed after a reconnect would be a drum roll.
    if (!quiet) announceMove(move, { check: newStatus === "check", over: TERMINAL.has(newStatus) });
    // Your own moves go to the other device. Moves that arrived *from* it are
    // never echoed back, and if the line is down right now the resync on
    // reconnect delivers this one anyway.
    if (online && !remote && onlineInfo) {
      net.send({ type: "move", game: onlineInfo.game, ply: log.length - 1, move: encodeMove(move) });
    }
    setStatus(newStatus);
    setHint(null);
    setHintLevel(0);
    setCoachReport(null);
    setThreats(null);
    setEvalHistory((h) => [...h, evaluate(next)]);
    setHistory((h) => [
      ...h,
      moveToString(move, board) +
        (newStatus === "checkmate" ? "#" : newStatus === "check" ? "+" : ""),
    ]);
    // Hand the turn over first, even when the game just ended: `turn` always
    // means "side to move", so on checkmate it names the player who has no
    // reply — which is what the status line reads to announce the winner.
    setTurn(opposite(turn));
    if (TERMINAL.has(newStatus)) {
      if (!vsHuman) recordGameEnd();
      return;
    }
    // Hot-seat: the other player is sitting right here, so there is nobody to
    // search for — the worker stays idle until the post-game review.
    if (vsHuman) return;
    setThinking(true);
    askOpponent(workerRef.current, {
      board: next,
      color: engineColor,
      ctx: afterCtx,
      plies: log,
      clockMs: timed ? clocks[engineColor] : null,
      // In teacher mode, also grade the move just played: analyze the
      // position it was played *in* (the pre-move board).
      coach: teacherMode
        ? { board, color: playerColor, depth: coachDepth, played: move, ctx, plies: plyLog }
        : null,
    });
  };

  // True while the engine is searching and the next click should be banked
  // rather than played.
  // Online, the opponent "thinking" is simply it being their turn.
  const queueingPremove =
    !gameOver &&
    !settingUp &&
    turn !== controlledColor &&
    (online ? !!onlineInfo : thinking && !vsHuman);

  /**
   * Release a queued premove the moment it is your turn again.
   *
   * This runs as an effect rather than at the end of the worker's callback
   * because playMove reads the current board, context and ply log from the
   * render it was created in — inside the callback those are all still the
   * pre-reply values. Waiting a render means it sees the position the engine
   * actually produced, which is the whole correctness question here.
   */
  useEffect(() => {
    if (!premove || thinking || gameOver || settingUp || turn !== controlledColor) return;
    const move = resolvePremove(board, turn, ctx, premove);
    setPremove(null);
    if (!move) {
      // The engine didn't play what you assumed. Say so rather than guessing.
      playSound("illegal");
      return;
    }
    playMove(move);
    // playMove is rebuilt every render; depending on it here would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [premove, thinking, gameOver, settingUp, turn, controlledColor, board, ctx]);

  /**
   * Play a move the player chose by hand — through the blunder check, when it
   * is on. Premoves and moves from the other device skip it: one was decided
   * in advance, the other is not ours to question.
   */
  const commitMove = (move) => {
    if (teacherMode && blunderCheckOn && opponent === "engine" && !timed) {
      const warning = blunderCheck(board, move, playerColor, ctx);
      if (warning) {
        setSelected(null);
        setPendingMove({ move, warning });
        playSound("illegal");
        return;
      }
    }
    setPendingMove(null);
    playMove(move);
  };

  const handleSquareClick = (r, c, { dropped = false } = {}) => {
    // A click elsewhere while the blunder check is asking means "no, let me
    // look again" — the click then does whatever it would have done.
    if (pendingMove) setPendingMove(null);
    if (ruleNote) setRuleNote(null);
    if (drawMode) return; // clicks draw, they don't move pieces
    // Any left click wipes the sketch, like on chess.com.
    if (userArrows.length || userHighlights.length) {
      setUserArrows([]);
      setUserHighlights([]);
    }
    // While the promotion picker is up it owns the next click: the pawn is
    // still on the seventh and the move hasn't happened yet, so anything else
    // would be acting on a position the player is mid-way through leaving.
    if (promotionChoice) {
      setPromotionChoice(null);
      return;
    }
    // A rewound board is a record, not a game. Clicking it returns to the
    // live position rather than doing nothing, which is what you want after
    // stepping back to check something.
    if (reviewing) {
      goToPly(plyLog.length);
      return;
    }
    // Premove: while the engine is searching, a click queues a move instead of
    // playing one. Only against the engine — in hot-seat the other player is
    // sitting right here and there is no wait to fill.
    if (queueingPremove) {
      if (selected && premoveTargets.has(`${r}-${c}`)) {
        setPremove({ from: { ...selected }, to: { r, c } });
        setSelected(null);
        return;
      }
      // Anything else re-aims: picking a different piece, or clicking away,
      // drops whatever was queued rather than leaving a stale move armed.
      setPremove(null);
      const own = board[r][c];
      setSelected(
        own && own[0] === controlledColor && !(selected?.r === r && selected?.c === c)
          ? { r, c }
          : null
      );
      return;
    }
    if (thinking || gameOver || turn !== controlledColor) return;
    if (online && !onlineInfo) return; // nobody to play yet

    // Promotions arrive as four moves to the same square that differ only in
    // what the pawn becomes, so the player has to say which — everything else
    // matches exactly one move.
    const matches = targets.filter((m) => m.toR === r && m.toC === c);
    if (matches.length > 1) {
      setSelected(null);
      setPromotionChoice({ r, c, moves: matches });
      return;
    }
    // Castling can be entered two ways: click the king two squares over (the
    // move already appears as a normal target), or click your own rook — which
    // is easier to hit on a phone than c1 next to b1.
    const move =
      matches[0] || targets.find((m) => m.castle && m.toR === r && m.rook.fromC === c);
    if (move) {
      commitMove(move);
      return;
    }

    const explain = (text) => {
      if (explainsRules && text) setRuleNote({ text, board });
    };
    const piece = board[r][c];
    if (piece && piece[0] === controlledColor) {
      const same = selected && selected.r === r && selected.c === c;
      if (dropped && selected) {
        // Clicking another of your pieces picks it up instead, but dropping
        // one onto it was a try. King onto rook is a try at castling.
        const castling = board[selected.r][selected.c][1] === "k" && piece[1] === "r" && selected.r === r;
        const to = castling && selected.c === 4 ? { r, c: c > 4 ? 6 : 2 } : { r, c };
        explain(whyIllegal(board, controlledColor, ctx, selected, to));
      } else if (!same) {
        explain(whyStuck(board, controlledColor, ctx, { r, c }));
      }
      setSelected(same ? null : { r, c });
    } else {
      if (selected) explain(whyIllegal(board, controlledColor, ctx, selected, { r, c }));
      setSelected(null);
    }
  };

  // The hint ladder: first press fetches the analysis and shows a general
  // idea; each further press reveals more (piece → candidates → best move),
  // so you can take just as much help as you need.
  const requestHint = () => {
    if (thinking || hintLoading || gameOver || turn !== playerColor) return;
    if (hint) {
      setHintLevel((l) => Math.min(4, l + 1));
      return;
    }
    setHintLoading(true);
    const worker = workerRef.current;
    const asked = { board, color: playerColor, depth: coachDepth, ctx };
    askTeacher(
      worker,
      (teacher) => teacher.hint({ ...asked, plies: plyLog }),
      () => labHint(worker, asked)
    ).then(({ answer: result }) => {
      if (workerRef.current !== worker) return;
      setHintLoading(false);
      // You may have moved on without waiting for it.
      if (boardRef.current !== board) return;
      setHint(result.move ? result : null);
      setHintLevel(result.move ? 1 : 0);
    });
  };

  // Level-1 hint: a Socratic nudge derived from what the best move *does*,
  // without revealing it.
  const hintIdea = useMemo(() => {
    if (!hint || !hint.move) return "";
    const best = hint.move;
    if (best.captured) return "There's a capture worth calculating — count attackers and defenders first.";
    const after = applyMove(board, best);
    if (inCheck(after, engineColor)) return "Look at forcing moves — checks first, always.";
    if (threats && threats.warnings.length > 0) return "Something of yours is under fire — deal with the threat.";
    const homeRow = playerColor === WHITE ? 7 : 0;
    if (best.fromR === homeRow && (best.piece[1] === "n" || best.piece[1] === "b")) {
      return "Your development isn't finished — bring a new piece into the game.";
    }
    return "No tactics here — find your worst-placed piece and give it a better square.";
  }, [hint, board, threats, playerColor, engineColor]);

  const undo = () => {
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    // The engine is still searching a position we're abandoning.
    if (thinking) freshWorker();
    setPast((p) => p.slice(0, -1));
    setBoard(prev.board);
    setLastMove(prev.lastMove);
    setTelemetry(prev.telemetry);
    setStatus(prev.status);
    setHistory(prev.history);
    setCoachReport(prev.coachReport);
    setThreats(prev.threats);
    setEvalHistory(prev.evalHistory);
    setGradeLog(prev.gradeLog);
    setHint(null);
    setHintLevel(0);
    setHintLoading(false);
    // Vs the engine a snapshot covers a full move pair, so the turn always
    // comes back to you. In hot-seat every ply is snapshotted, so hand the
    // turn back to whoever played the move being taken back.
    setTurn(vsHuman ? prev.turn : playerColor);
    setCtx(prev.ctx);
    setPlyLog(prev.plyLog);
    setReviewGrades(null);
    setSelected(null);
    setThinking(false);
    // Taking a move back resumes a game that resignation or agreement had
    // stopped, so those endings have to go with it.
    setEnded(null);
    setDrawOffer(null);
    setDrawReply(null);
    setPromotionChoice(null);
    setViewPly(null);
    setPremove(null);
    yourMovesRef.current = prev.yourMoves;
  };

  /**
   * Start a fresh game with you playing `color`. `nextOpponent` is passed
   * explicitly when switching modes, because the `opponent` state hasn't
   * re-rendered yet at that point. `lessonGame` starts from a lesson's
   * position (fullGames.js) instead of the usual one.
   */
  const newGame = (color, nextOpponent = opponent, nextTimed = timed, lessonGame = null) => {
    const humanOpponent = nextOpponent !== "engine";
    setOpponent(nextOpponent);
    setTimed(nextTimed);
    timedRef.current = nextTimed;
    // A search may be mid-flight; kill the worker so its result never lands.
    const worker = freshWorker();
    const fresh = lessonGame ? lessonGame.board : initialBoard();
    const freshCtx = lessonGame ? lessonGame.ctx : initialContext();
    const toMove = lessonGame ? lessonGame.turn : WHITE; // chess always starts with White to move
    const before = lessonGame ? lessonGame.plies : [];
    const told = lessonGame ? describePlies(lessonGame) : { history: [], evals: [] };
    setCtx(freshCtx);
    ctxRef.current = freshCtx;
    setPlayerColor(color);
    playerColorRef.current = color;
    setBoard(fresh);
    boardRef.current = fresh;
    setTurn(toMove);
    setSelected(null);
    setLastMove(before.length ? before[before.length - 1].played : null);
    setHistory(told.history);
    setStatus(outcomeFor({ board: fresh, turn: toMove, ctx: freshCtx, plyLog: before }));
    setTelemetry(null);
    setCoachReport(null);
    setThreats(null);
    setHint(null);
    setHintLevel(0);
    setHintLoading(false);
    setPast([]);
    setGameCounts({});
    setEvalHistory(told.evals);
    setGradeLog([]);
    setUserArrows([]);
    setUserHighlights([]);
    setPreviewArrow(null);
    setClocks(createClocks(controlId));
    setFlagged(null);
    setEnded(null);
    setDrawOffer(null);
    setDrawReply(null);
    setPromotionChoice(null);
    setViewPly(null);
    setPremove(null);
    setPendingMove(null);
    setCoachLens(null);
    turnStartRef.current = nextTimed ? Date.now() : null;
    setPlyLog(before);
    setReviewGrades(null);
    setReviewProgress(null);
    setReviewColor(WHITE);
    drawStartRef.current = null;
    yourMovesRef.current = before.filter((p) => p.color === color).map((p) => p.played);
    // A random practice position replaces the opening. The generator runs in
    // the worker (the midgame one plays a short opening against itself), so the
    // board arrives via generate-done rather than synchronously here.
    // An online game is always a real game from the opening: a generated
    // position would have to be agreed and sent, and practice is what the
    // other modes are for.
    if (startMode !== "standard" && nextOpponent !== "online" && !lessonGame) {
      setScenario(null);
      setSettingUp(true);
      setThinking(false);
      worker.postMessage({
        type: "generate",
        phase: startMode,
        difficulty: startDifficulty,
        playerColor: color,
        seed: (Math.random() * 2 ** 32) >>> 0,
      });
      return;
    }
    setScenario(
      lessonGame
        ? { label: lessonGame.title, target: lessonGame.goal, game: lessonGame }
        : null
    );

    if (color !== toMove && !humanOpponent) {
      // You chose Black, so the engine opens the game as White — or a lesson
      // ended with your move, and the engine answers it.
      setThinking(true);
      askOpponent(worker, {
        board: fresh,
        color: toMove,
        ctx: freshCtx,
        plies: before,
        clockMs: nextTimed ? createClocks(controlId)[toMove] : null,
      });
    } else {
      setThinking(false);
    }
  };

  const reset = () => newGame(playerColor);

  /** A lesson's full game: always against the engine, never on a clock. */
  const playLessonGame = (game) => {
    if (!confirmLeaveOnline()) return;
    setMode("play");
    setFlipped(false);
    newGame(game.color, "engine", false, game);
  };

  const backToLesson = () => {
    setOpenLesson(scenario.game.lessonId);
    setMode("learn");
  };

  /** The other half of a finished game's card: again, on the same terms. */
  const playAgain = () => {
    if (online) requestRematch();
    else newGame(playerColor, opponent, timed, scenario?.game);
  };

  /**
   * End the game without a mate. `controlledColor` is whoever is entitled to
   * act right now: your colour against the engine, the side to move in
   * hot-seat — so resigning always gives up on behalf of the right player.
   */
  const finishGame = (result) => {
    if (thinking) {
      // A search is in flight on a game that no longer exists.
      freshWorker();
      setThinking(false);
    }
    setEnded(result);
    setPremove(null);
    setDrawOffer(null);
    setSelected(null);
    setPromotionChoice(null);
    playSound("gameEnd");
    if (!vsHuman) recordGameEnd();
  };

  const resign = () => {
    if (gameOver) return;
    finishGame({ outcome: "resigned", winner: opposite(controlledColor) });
    if (online && onlineInfo) net.send({ type: "resign", game: onlineInfo.game });
  };

  /**
   * Offer a draw. Against a human it's a question; against the engine it's
   * answered immediately from the same evaluation the search uses, which makes
   * the refusal informative — being told "I'm a pawn up and still playing for
   * it" is worth more to a learner than a silent no.
   */
  const offerDraw = () => {
    if (gameOver || thinking) return;
    if (online) {
      if (!onlineInfo) return;
      net.send({ type: "draw-offer", game: onlineInfo.game });
      setDrawReply("Draw offered — waiting for your opponent to answer.");
      return;
    }
    if (vsHuman) {
      setDrawOffer({ from: turn });
      return;
    }
    const verdict = drawVerdict(board, engineColor);
    setDrawReply(verdict.reason);
    if (verdict.accept) finishGame({ outcome: "agreed", winner: null });
  };

  /** Hot-seat: the player who was asked answers. */
  const answerDraw = (accepted) => {
    setDrawOffer(null);
    if (online && onlineInfo) net.send({ type: "draw-answer", game: onlineInfo.game, accept: accepted });
    if (accepted) finishGame({ outcome: "agreed", winner: null });
  };

  /* ---------------- Online play ---------------- */

  /** Begin game `game` with the host on `hostColor`; we take whichever side that leaves. */
  const startOnlineGame = (game, hostColor) => {
    const mine = net.role === "host" ? hostColor : opposite(hostColor);
    newGame(mine, "online", false);
    setOnlineInfo({ game, hostColor });
    setReplayQueue([]);
    setRematch({ mine: false, theirs: false });
  };

  // Every move this device knows about — played, or received and waiting to
  // be applied. This is what is compared on reconnect, so a move that is
  // already queued is never asked for twice.
  const knownMoves = () => [
    ...plyLog.map((p) => moveToUci(p.played)),
    ...replayQueue.map((q) => q.uci),
  ];

  /**
   * Handle the oldest message from the other device. One per render, for the
   * same reason as the replay queue: each needs the game as it is *now*.
   */
  useEffect(() => {
    if (!online || net.inbox.length === 0) return;
    const msg = net.inbox[0];
    net.consume();
    const isHost = net.role === "host";
    const mine = knownMoves();
    const sameGame = onlineInfo && msg.game === onlineInfo.game;

    switch (msg.type) {
      case "hello":
        // The line just came up — the first time, or again after a drop. Only
        // the host acts: it states (or restates) the game, then its moves.
        if (!isHost) break;
        if (!onlineInfo) {
          const hostColor =
            hostPick === "random" ? (Math.random() < 0.5 ? WHITE : BLACK) : hostPick;
          net.send({ type: "start", v: PROTOCOL_VERSION, game: 0, hostColor });
          startOnlineGame(0, hostColor);
        } else {
          net.send({
            type: "start",
            v: PROTOCOL_VERSION,
            game: onlineInfo.game,
            hostColor: onlineInfo.hostColor,
          });
          net.send({ type: "sync", game: onlineInfo.game, moves: mine });
        }
        break;

      case "start": {
        if (isHost) break;
        const fresh =
          !onlineInfo || onlineInfo.game !== msg.game || onlineInfo.hostColor !== msg.hostColor;
        if (fresh) startOnlineGame(msg.game, msg.hostColor);
        // Tell the host where we are so it can fill in anything we missed.
        net.send({ type: "sync", game: msg.game, moves: fresh ? [] : mine });
        break;
      }

      case "move": {
        if (!sameGame) break;
        const kind = classifyIncoming(mine.length, msg.ply);
        if (kind === "apply") {
          const uci = msg.move.from + msg.move.to + (msg.move.promotion || "");
          setReplayQueue((q) => [...q, { uci, quiet: false }]);
        } else if (kind === "gap") {
          // We missed something. Our list prompts theirs in reply.
          net.send({ type: "sync", game: onlineInfo.game, moves: mine });
        }
        break; // a duplicate — the resend after a drop — is simply ignored
      }

      case "sync": {
        if (!sameGame) break;
        const r = resolveSync(mine, msg.moves, { isHost });
        if (r.action === "apply") {
          const quiet = r.moves.length > 1;
          setReplayQueue((q) => [...q, ...r.moves.map((uci) => ({ uci, quiet }))]);
        } else if (r.action === "wait") {
          // They are behind (or forked and we are host): send ours so they
          // can catch up. They will not reply, so this cannot loop.
          net.send({ type: "sync", game: onlineInfo.game, moves: mine });
        } else if (r.action === "replace") {
          startOnlineGame(onlineInfo.game, onlineInfo.hostColor);
          setReplayQueue(r.moves.map((uci) => ({ uci, quiet: true })));
        }
        break;
      }

      case "resign":
        if (sameGame && !gameOver) finishGame({ outcome: "resigned", winner: playerColor });
        break;

      case "draw-offer":
        if (sameGame && !gameOver) setDrawOffer({ from: opposite(playerColor) });
        break;

      case "draw-answer":
        if (!sameGame) break;
        if (msg.accept) {
          if (!gameOver) finishGame({ outcome: "agreed", winner: null });
        } else {
          setDrawReply("Your opponent declined the draw.");
        }
        break;

      case "rematch":
        if (sameGame) setRematch((r) => ({ ...r, theirs: true }));
        break;

      default:
        break;
    }
    // Re-run per message; every other value is read fresh from this render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online, net.inbox]);

  /**
   * Apply the next move from the other device — but only if it is legal on
   * the board as it stands. If it isn't, the two games have drifted, so drop
   * the queue and ask for the whole list rather than guess.
   */
  useEffect(() => {
    if (!online || replayQueue.length === 0 || settingUp) return;
    if (gameOver) {
      setReplayQueue([]);
      return;
    }
    const [next, ...rest] = replayQueue;
    const move = moveFromWire(board, turn, ctx, uciToWire(next.uci));
    if (!move) {
      setReplayQueue([]);
      if (onlineInfo) {
        net.send({ type: "sync", game: onlineInfo.game, moves: plyLog.map((p) => moveToUci(p.played)) });
      }
      return;
    }
    setReplayQueue(rest);
    playMove(move, { remote: true, quiet: next.quiet });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online, replayQueue, board, turn, ctx, gameOver, settingUp]);

  /** Offer a rematch. Colours swap, as they do between games over the board. */
  const requestRematch = () => {
    if (!onlineInfo) return;
    net.send({ type: "rematch", game: onlineInfo.game });
    setRematch((r) => ({ ...r, mine: true }));
    setCardOpen(false);
  };

  // Once both have asked, the host starts the next game for both of them.
  useEffect(() => {
    if (!online || net.role !== "host" || !onlineInfo) return;
    if (!rematch.mine || !rematch.theirs) return;
    const game = onlineInfo.game + 1;
    const hostColor = opposite(onlineInfo.hostColor);
    net.send({ type: "start", v: PROTOCOL_VERSION, game, hostColor });
    startOnlineGame(game, hostColor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online, rematch, onlineInfo, net.role]);

  // Remember the session after every move, so a phone that kills the app in
  // the background reopens straight back into the same game.
  useEffect(() => {
    if (!online || !net.code || !net.role) return;
    saveSession({
      role: net.role,
      code: net.code,
      hostPick,
      game: onlineInfo ? onlineInfo.game : null,
      hostColor: onlineInfo ? onlineInfo.hostColor : null,
      moves: onlineInfo ? plyLog.map((p) => moveToUci(p.played)) : [],
    });
  }, [online, net.code, net.role, onlineInfo, plyLog, hostPick]);

  /** Switch into Online mode with an empty board and no session yet. */
  const enterOnline = () => {
    setMode("play");
    newGame(WHITE, "online", false);
    setOnlineInfo(null);
    setReplayQueue([]);
    setJoinError(null);
  };

  const resumeSession = (saved) => {
    setMode("play");
    if (saved.game == null) {
      // A host who reloaded before anyone joined: re-open the same room.
      newGame(WHITE, "online", false);
      setOnlineInfo(null);
      setHostPick(saved.hostPick || "w");
    } else {
      const mine = saved.role === "host" ? saved.hostColor : opposite(saved.hostColor);
      newGame(mine, "online", false);
      setOnlineInfo({ game: saved.game, hostColor: saved.hostColor });
      setReplayQueue((saved.moves || []).map((uci) => ({ uci, quiet: true })));
    }
    if (saved.role === "host") net.host(saved.code);
    else net.join(saved.code);
  };

  // On first load: a #join= link takes you straight into that game; otherwise
  // a remembered session resumes. The fragment is cleared afterwards so a
  // later reload doesn't re-join a game you have since left.
  const bootedRef = useRef(false);
  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    const fromLink = parseJoin(window.location.hash);
    const saved = loadSession();
    if (fromLink) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      if (saved && saved.role === "guest" && saved.code === fromLink) {
        resumeSession(saved);
      } else {
        enterOnline();
        net.join(fromLink);
      }
      return;
    }
    if (saved) resumeSession(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // In the native app, a game link can arrive while the app is already running
  // (once universal/app links are set up — see NATIVE.md). The listener only
  // records the code; an effect then joins with this render's state rather
  // than with whatever the listener closed over when it was registered.
  const [linkJoin, setLinkJoin] = useState(null);
  useEffect(() => {
    if (!isNative()) return undefined;
    let handle;
    import("@capacitor/app").then(({ App }) => {
      handle = App.addListener("appUrlOpen", ({ url }) => {
        const code = parseJoin(url);
        if (code) setLinkJoin(code);
      });
    });
    return () => handle?.then?.((h) => h.remove());
  }, []);
  useEffect(() => {
    if (!linkJoin) return;
    setLinkJoin(null);
    if (online && net.code === linkJoin) return; // already in that game
    if (!confirmLeaveOnline()) return;
    enterOnline();
    net.join(linkJoin);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkJoin]);

  const createOnlineGame = () => {
    enterOnline();
    net.host();
  };

  const joinOnlineGame = () => {
    const code = parseJoin(joinInput);
    if (!code) {
      setJoinError("That doesn't look like a game link or code. Codes are 8 characters, like k7m2-qx9p.");
      return;
    }
    enterOnline();
    net.join(code);
  };

  /**
   * Leave the online game. Walking out of an unfinished game is resigning it —
   * saying so means the opponent sees a result instead of "reconnecting"
   * forever.
   */
  const leaveOnlineGame = ({ reset = true } = {}) => {
    if (onlineInfo && !gameOver) net.send({ type: "resign", game: onlineInfo.game });
    // Give that last message a moment to leave before the line is cut.
    net.leave({ linger: 250 });
    setOnlineInfo(null);
    setReplayQueue([]);
    setRematch({ mine: false, theirs: false });
    saveSession(null);
    if (reset) newGame(WHITE, "online", false);
  };

  /** Called before leaving Online mode for another tab. False means stay. */
  const confirmLeaveOnline = () => {
    if (!online) return true;
    if (
      onlineInfo &&
      !gameOver &&
      !window.confirm("Leave this online game? Leaving counts as resigning.")
    ) {
      return false;
    }
    leaveOnlineGame({ reset: false });
    return true;
  };

  // The link you send. Inside the native app the page's own address is
  // capacitor://localhost, which means nothing to anyone else, so use the
  // published address instead.
  const shareBase =
    typeof window !== "undefined" && window.Capacitor?.isNativePlatform?.()
      ? PUBLIC_URL
      : typeof window !== "undefined"
        ? window.location.origin + window.location.pathname
        : PUBLIC_URL;
  const inviteLink = net.code && net.role === "host" ? shareLink(net.code, shareBase) : null;

  const copyInvite = async () => {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
    } catch {
      // Clipboard blocked (insecure context, or permissions): select the field
      // so a long-press or Ctrl+C still works.
      document.querySelector(".invite-link")?.select();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const shareInvite = async () => {
    if (!inviteLink) return;
    try {
      // Android's web view has no Web Share API, so inside the native app the
      // system share sheet comes from Capacitor's plugin instead.
      if (isNative()) {
        const { Share } = await import("@capacitor/share");
        await Share.share({
          title: "Play chess with me",
          text: "I've set up a game — open this to play:",
          url: inviteLink,
        });
        return;
      }
      await navigator.share({
        title: "Play chess with me",
        text: "I've set up a game — open this to play:",
        url: inviteLink,
      });
    } catch {
      // Cancelled, or no share sheet on this device. Copying is the fallback.
      copyInvite();
    }
  };

  const ONLINE_STATUS = {
    idle: "",
    registering: "Connecting to the matchmaking server…",
    waiting: "Waiting for your opponent to open the link…",
    connected: "Connected",
    reconnecting:
      net.role === "guest" && !onlineInfo
        ? "Looking for the host — they may still be sending you the link…"
        : "Connection lost — reconnecting…",
    closed: "Disconnected",
    error: "Couldn't reach the matchmaking server. Check your connection and try again.",
  };

  // The theme is a document attribute, so it has to be pushed out to the DOM
  // rather than rendered — including on first load, for the saved choice.
  useEffect(() => {
    applyTheme(boardTheme);
  }, [boardTheme]);

  // Escape backs out of whatever is on top: the picker first (a pawn is
  // waiting mid-move), then the result card.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      if (promotionChoice) setPromotionChoice(null);
      else if (cardOpen) setCardOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [promotionChoice, cardOpen]);

  /** Batch-grade every ply of the finished game for the per-colour report. */
  const requestReview = () => {
    if (reviewProgress || plyLog.length <= givenPlies) return;
    setReviewProgress({ done: 0, total: plyLog.length - givenPlies });
    const worker = workerRef.current;
    // A lesson's own moves were given to you, so they are not graded.
    const asked = { plies: plyLog, from: givenPlies, depth: coachDepth };
    const still = () => workerRef.current === worker && plyLogRef.current === asked.plies;
    askTeacher(
      worker,
      (teacher) =>
        teacher.review(asked, (done, total) => still() && setReviewProgress({ done, total })),
      () => labReview(worker, asked)
    ).then(({ answer: grades, by }) => {
      if (workerRef.current !== worker) return;
      setReviewProgress(null);
      if (!still()) return; // a move was taken back: it's not this game any more
      setReviewBy(by);
      setReviewGrades(grades);
    });
  };

  const resetHabits = () => {
    clearHabitStats();
    setHabitStats(emptyStats());
    setGameCounts({});
  };

  // Static evaluation of the position on the board right now.
  const staticEval = useMemo(() => evaluate(board), [board]);
  // Eval bar: 50% is equal; each pawn of advantage shifts it ~5%.
  const whitePct = Math.max(3, Math.min(97, 50 + staticEval / 20));

  // 1 when the game record begins with a black move, else 0.
  const blackFirst = plyLog.length > 0 && plyLog[0].color === BLACK ? 1 : 0;
  /** "7 (Nf3)" or "7… (Nf6)": a ply named the way the move list numbers it. */
  const plyLabel = (ply) => {
    const color = plyLog[ply]?.color;
    return `${moveNumberFor(ply, color)}${color === BLACK ? "…" : ""} (${history[ply] || "—"})`;
  };

  // Each cell carries the ply it represents, so clicking it can jump straight
  // to the position that move produced.
  const moveRows = useMemo(() => {
    const rows = [];
    // A practice position may have Black to move; then row one has no White.
    for (let i = -blackFirst; i < history.length; i += 2) {
      rows.push({
        n: rows.length + 1,
        white: history[i],
        black: history[i + 1],
        whitePly: i,
        blackPly: i + 1,
      });
    }
    return rows;
  }, [history, blackFirst]);

  // Turn the raw coach report into display-ready grading.
  const grading = useMemo(() => {
    if (!coachReport || coachReport.playedScore == null || !coachReport.best) return null;
    const { played, best, bestScore, playedScore, secondScore, playedLine, board: before } = coachReport;
    const isBest =
      played.fromR === best.fromR && played.fromC === best.fromC &&
      played.toR === best.toR && played.toC === best.toC;
    const only = isBest && isOnlyMove(bestScore, secondScore, playerColor);
    const graded = only
      ? { verdict: "Only move!", tone: "good", bucket: "only" }
      : isBest
        ? { verdict: "Best move!", tone: "good", bucket: "best" }
        : classifyMove(bestScore, playedScore, playerColor);
    // For a move that cost something, say *why*: what the engine expects to
    // happen next, narrated from the line it actually searched.
    const costly = ["inaccuracy", "mistake", "blunder"].includes(graded.bucket);
    let refutation = null;
    if (costly && playedLine && playedLine.length) {
      const after = applyMove(before, played);
      refutation = explainMistake(after, playedLine, playerColor, {
        extraCaptures: played.captured ? [played.captured] : [],
      });
      refutation.arrows = [
        { from: [played.fromR, played.fromC], to: [played.toR, played.toC], color: "red" },
        ...refutation.arrows,
      ];
    }
    return {
      ...graded,
      isBest,
      only,
      playedStr: moveToString(played, before),
      bestStr: moveToString(best, before),
      bestDoes: isBest ? null : describeMove(before, best, playerColor),
      refutation,
      afterPly: coachReport.afterPly,
      costly,
      by: coachReport.by || LAB,
      depth: coachReport.depth,
      playedScore,
      bestScore,
    };
  }, [coachReport, playerColor]);

  const threatSquares = useMemo(() => {
    const set = new Set();
    if (pendingMove) set.add(`${pendingMove.warning.square.r}-${pendingMove.warning.square.c}`);
    if (!teacherMode || !threats) return set;
    for (const s of threats.squares) set.add(`${s.r}-${s.c}`);
    return set;
  }, [teacherMode, threats, pendingMove]);

  const hintSquares = useMemo(() => {
    if (!teacherMode || !hint) return new Set();
    return new Set([
      `${hint.move.fromR}-${hint.move.fromC}`,
      `${hint.move.toR}-${hint.move.toC}`,
    ]);
  }, [teacherMode, hint]);

  // Arrows drawn on the live board in teacher mode: red = threats aimed at
  // you, green = the hint move, blue = the engine's last move.
  // Board orientation: the side that "owns" the bottom of the board. Against
  // the engine that's your colour; in hot-seat with auto-flip it follows the
  // side to move, so each player sees their own pieces nearest them. The manual
  // Flip button XORs on top of either.
  const bottomColor = vsHuman && !online ? (autoFlip ? turn : WHITE) : playerColor;
  const targetOrient = (bottomColor === BLACK) !== flipped;

  // Card-flip animation. `orientBlack` lags one beat behind the target so the
  // board can squash shut, swap sides at the midpoint, and open again. Driving
  // it off the derived orientation means both triggers animate: the Flip board
  // button and the hot-seat auto-flip between turns.
  const [orientBlack, setOrientBlack] = useState(targetOrient);
  const [flipping, setFlipping] = useState(false);
  // Read the current orientation through a ref so the effect below depends on
  // the *target* alone. Depending on `orientBlack` too would re-run the effect
  // the moment the mid-flip swap lands, and its cleanup would cancel the very
  // timer that re-opens the board — leaving it squashed shut forever.
  const orientRef = useRef(orientBlack);
  orientRef.current = orientBlack;

  useEffect(() => {
    if (targetOrient === orientRef.current) {
      // Nothing to do — but a flip already in flight was just cancelled (e.g.
      // hitting Flip board mid-auto-flip lands us back where we started), so
      // make sure the board doesn't stay squashed shut.
      setFlipping(false);
      return;
    }
    // Someone who asked for less motion gets the swap with no theatre — and
    // crucially no timer, which a CSS-only override would leave stalling.
    const reduced =
      typeof matchMedia === "function" &&
      matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setOrientBlack(targetOrient);
      return;
    }
    setFlipping(true);
    const swap = setTimeout(() => setOrientBlack(targetOrient), FLIP_MS);
    const open = setTimeout(() => setFlipping(false), FLIP_MS * 2);
    return () => {
      clearTimeout(swap);
      clearTimeout(open);
    };
  }, [targetOrient]);

  /**
   * The guided post-mortem. Only built once the game is reviewed, and empty
   * when there is nothing to teach — see walkthrough.js for why that matters.
   * Against the engine it walks your own mistakes; in hot-seat, the game's.
   */
  const walkthrough = useMemo(
    () =>
      buildWalkthrough({
        plyLog,
        grades: reviewGrades,
        evalHistory,
        color: vsHuman ? null : playerColor,
      }),
    [plyLog, reviewGrades, evalHistory, vsHuman, playerColor]
  );

  const activeStep = walkStep != null ? walkthrough[walkStep] : null;

  // Which ply to ask Maia about: the walkthrough's open step, else the move
  // the coach has just graded.
  const gradedPly = teaching && coachReport ? coachReport.afterPly - 1 : null;
  const peoplePly = activeStep ? activeStep.ply : gradedPly;
  const peopleKey = (ply) => {
    const p = plyLog[ply];
    return p ? `${people.rating} ${positionKey(p.board, p.color, p.ctx)}` : null;
  };
  useEffect(() => {
    const key = people.on && peoplePly != null ? peopleKey(peoplePly) : null;
    if (!key || peopleAskedRef.current.has(key)) return;
    peopleAskedRef.current.add(key);
    const { board: before, color, ctx: then } = plyLog[peoplePly];
    const asked = { board: before, turn: color, ctx: then, plies: plyLog.slice(0, peoplePly) };
    const maia = openMaia();
    Promise.all([
      maia.shares({ ...asked, elo: people.rating }),
      maia.shares({ ...asked, elo: strongerThan(people.rating) }),
    ]).then(
      ([mine, stronger]) => setPeopleBook((book) => ({ ...book, [key]: { mine, stronger } })),
      (error) => maiaRef.current === maia && giveUpOnPeople(error)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people.on, people.rating, peoplePly, plyLog]);

  /** What Maia says about a graded ply, as sentences; null while unknown. */
  const peopleSay = (ply, { best, goodMoves, costly }) => {
    const said = people.on && best ? peopleBook[peopleKey(ply)] : null;
    if (!said) return null;
    const { board: before, played } = plyLog[ply];
    return describePeople({ board: before, played, best, goodMoves, costly, ...said, rating: people.rating });
  };
  const peopleOnMove =
    gradedPly != null && grading
      ? peopleSay(gradedPly, { ...coachReport, costly: grading.costly })
      : null;
  const peopleOnStep = activeStep
    ? peopleSay(activeStep.ply, { best: activeStep.best, goodMoves: activeStep.goodMoves, costly: true })
    : null;

  /*
   * The walkthrough replays each step rather than jumping to it:
   *   1. the position before your move, then your move slides in (red);
   *   2. "What happens next" plays the engine's expected line, one move a click;
   *   3. "Show the better move" rewinds, and the better move slides in (green),
   *      whose line can be played out the same way.
   * `walkView` says which of those is on the board: { kind: "played" | "best",
   * at } where `at` is how far into that line the board has got.
   */
  const [walkView, setWalkView] = useState(null);
  const walkTimers = useRef([]);
  const clearWalkTimers = () => {
    walkTimers.current.forEach(clearTimeout);
    walkTimers.current = [];
  };
  const later = (fn, ms) => walkTimers.current.push(setTimeout(fn, ms));
  // Long enough to see the position before the move slides in.
  const REPLAY_BEAT = 650;
  useEffect(() => () => clearWalkTimers(), []);

  // How much of a line to play out: enough to see the point. Most make it
  // within six moves; one that only loses something later says so.
  const WALK_PLIES = 6;
  const walkPlies =
    walkView?.kind === "played" && activeStep?.story?.later
      ? Math.max(WALK_PLIES, activeStep.story.moves.length)
      : WALK_PLIES;

  /** Open a step: the position before the move, then the move itself. */
  const goToStep = useCallback(
    (index) => {
      const step = walkthrough[index];
      if (!step) return;
      clearWalkTimers();
      setWalkStep(index);
      setWalkView({ kind: "played", at: 0 });
      // The board is what a step is about: the result card steps aside.
      setCardOpen(false);
      goToPly(step.ply);
      later(() => goToPly(step.ply + 1), REPLAY_BEAT);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [walkthrough, goToPly]
  );

  /** The line being replayed for the active step, with the board it starts from. */
  const walkLine = useMemo(() => {
    if (!activeStep || !walkView || !activeStep.before) return null;
    if (walkView.kind === "best" && activeStep.best) {
      return {
        start: applyMove(activeStep.before, activeStep.best),
        moves: activeStep.bestLine,
        firstMove: activeStep.best,
      };
    }
    return { start: activeStep.after, moves: activeStep.playedLine, firstMove: activeStep.played };
  }, [activeStep, walkView]);

  /** Play the next move of the line on a scratch board. */
  const stepWalkLine = () => {
    if (!walkLine || !walkView) return;
    const at = walkView.at;
    if (at >= walkLine.moves.length) return;
    clearWalkTimers();
    let b = walkLine.start;
    for (let i = 0; i < at; i++) b = applyMove(b, walkLine.moves[i]);
    const move = walkLine.moves[at];
    const next = applyMove(b, move);
    const scratchNow = { board: next, lastMove: move, turn: opposite(move.piece[0]) };
    scratchRef.current = scratchNow;
    setScratch(scratchNow);
    animateMove(move);
    playSound(soundForMove(move, { check: inCheck(next, opposite(move.piece[0])) }));
    setWalkView({ ...walkView, at: at + 1 });
  };

  /** Rewind to before your move, then slide the better move in. */
  const showBetterMove = () => {
    if (!activeStep || !activeStep.best) return;
    clearWalkTimers();
    setWalkView({ kind: "best", at: 0 });
    goToPly(activeStep.ply);
    later(() => {
      const after = applyMove(activeStep.before, activeStep.best);
      const scratchNow = { board: after, lastMove: activeStep.best, turn: opposite(activeStep.color) };
      scratchRef.current = scratchNow;
      setScratch(scratchNow);
      animateMove(activeStep.best);
      playSound(soundForMove(activeStep.best));
    }, REPLAY_BEAT);
  };

  const closeWalkthrough = () => {
    clearWalkTimers();
    setWalkStep(null);
    setWalkView(null);
    goToPly(plyLog.length);
  };

  // After a review, keep your own mistakes and blunders as drills. Not in
  // hot-seat, where the moves belong to two people at one keyboard — the same
  // reason the habit tracker pauses there.
  const [savedMistakes, setSavedMistakes] = useState(0);
  useEffect(() => {
    if (!reviewGrades || opponent === "human") {
      setSavedMistakes(0);
      return;
    }
    const entries = [];
    for (const g of reviewGrades) {
      if (g.color !== playerColor) continue;
      const { bucket, verdict } = verdictForLoss(g);
      if (bucket !== "mistake" && bucket !== "blunder") continue;
      const ply = plyLog[g.ply];
      if (!ply) continue;
      entries.push(
        mistakeFrom({
          board: ply.board,
          ctx: ply.ctx,
          color: g.color,
          played: ply.played,
          best: g.best,
          goodMoves: g.goodMoves,
          playedLine: g.playedLine,
          verdict,
          wpLoss: g.wpLoss,
        })
      );
    }
    recordMistakes(entries);
    setSavedMistakes(entries.length);
    // Saved once per review; plyLog and colour are fixed once a game is over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewGrades]);

  // A new game, a fresh review, or teacher mode switched off closes whatever
  // step was open — including a hypothetical position it was showing.
  useEffect(() => {
    clearWalkTimers();
    setWalkStep(null);
    setWalkView(null);
    if (scratchRef.current) {
      scratchRef.current = null;
      setScratch(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewGrades, plyLog.length === 0, teacherMode]);

  const boardArrows = useMemo(() => {
    if (!teacherMode) return [];
    // A walkthrough step owns the board while it is open: it draws the move
    // that was played against the move that should have been, and the live
    // coaching arrows would only be noise over a position from the past.
    if (activeStep && walkView) {
      // The move that brought the board here, in the colour of whose idea it
      // is: yours in red, the better one in green, the expected line in
      // orange, numbered as it unfolds.
      if (walkView.at > 0 && scratch && scratch.lastMove) {
        const m = scratch.lastMove;
        return [{ from: [m.fromR, m.fromC], to: [m.toR, m.toC], color: "orange", label: walkView.at }];
      }
      const m = walkView.kind === "best" ? activeStep.best : activeStep.played;
      if (!m || (walkView.kind === "best" && !scratch)) return [];
      return [{ from: [m.fromR, m.fromC], to: [m.toR, m.toC], color: walkView.kind === "best" ? "green" : "red" }];
    }
    if (coachLens && viewPly === coachLens.ply) return coachLens.arrows;
    const arrows = [];
    if (lastMove && lastMove.piece[0] === engineColor) {
      arrows.push({
        from: [lastMove.fromR, lastMove.fromC],
        to: [lastMove.toR, lastMove.toC],
        color: "blue",
      });
    }
    if (threats && threats.arrows) arrows.push(...threats.arrows);
    // The hint arrow is the top of the ladder — only level 4 reveals it.
    if (hint && hintLevel === 4) {
      arrows.push({
        from: [hint.move.fromR, hint.move.fromC],
        to: [hint.move.toR, hint.move.toC],
        color: "green",
      });
    }
    return arrows;
  }, [teacherMode, lastMove, threats, hint, hintLevel, engineColor, activeStep, coachLens, viewPly, walkView, scratch]);

  // Everything drawn on the board — coach arrows, your sketched arrows, and
  // the drag preview — flipped together to match the display orientation.
  const allArrows = useMemo(() => {
    const arrows = [...boardArrows, ...userArrows];
    if (previewArrow) arrows.push(previewArrow);
    if (!orientBlack) return arrows;
    return arrows.map((a) => ({
      ...a,
      from: [7 - a.from[0], 7 - a.from[1]],
      to: [7 - a.to[0], 7 - a.to[1]],
    }));
  }, [boardArrows, userArrows, previewArrow, orientBlack]);

  /**
   * The offset a just-moved piece starts from, in display space. Only applied
   * on the first frame ("start"); dropping it lets the CSS transition carry
   * the piece home. Board deltas are converted here rather than when the move
   * was made, so a board that flipped in between still animates correctly.
   */
  const slideStyle = (r, c) => {
    if (!slide || slide.phase !== "start") return undefined;
    const sign = orientBlack ? -1 : 1;
    const offset = (dr, dc) => ({
      transform: `translate(${dc * sign * 100}%, ${dr * sign * 100}%)`,
      transition: "none",
    });
    if (r === slide.toR && c === slide.toC) {
      return offset(slide.fromR - slide.toR, slide.fromC - slide.toC);
    }
    // Castling moves two pieces; the rook slides along the same rank.
    if (slide.rook && r === slide.toR && c === slide.rook.toC) {
      return offset(0, slide.rook.fromC - slide.rook.toC);
    }
    return undefined;
  };

  /**
   * Where the promotion picker sits: a column of four squares hanging off the
   * promotion square, in display space. It drops downwards from the top half
   * of the board and upwards from the bottom half, so it is always on screen
   * whichever way round the board is.
   */
  const promoStyle = ({ r, c }) => {
    const dr = orientBlack ? 7 - r : r;
    const dc = orientBlack ? 7 - c : c;
    const downwards = dr <= 3;
    return {
      left: `${dc * 12.5}%`,
      [downwards ? "top" : "bottom"]: `${(downwards ? dr : 7 - dr) * 12.5}%`,
      flexDirection: downwards ? "column" : "column-reverse",
    };
  };

  /**
   * How the game ended, in the two pieces the result card needs: a headline
   * ("You win") and the manner of it ("by checkmate"). Every ending funnels
   * through here so the card, unlike the status line, never has to know which
   * of the three ways a game can stop actually happened.
   */
  const result = useMemo(() => {
    if (!gameOver) return null;
    let winner = null;
    let how = "";
    if (ended) {
      winner = ended.winner;
      how = ended.outcome === "agreed" ? "by agreement" : "by resignation";
    } else if (flagged) {
      winner = flagged.outcome === "flagged-draw" ? null : flagged.winner;
      how = flagged.outcome === "flagged-draw" ? "on time, without the material to mate" : "on time";
    } else if (status === "checkmate") {
      // `turn` is the side with no reply, so the winner is the other one.
      winner = opposite(turn);
      how = "by checkmate";
    } else {
      // Every remaining terminal status is a draw, and rules.js owns the
      // wording so the card and the status line can't drift apart.
      how = DRAW_REASONS[status] || "by agreement";
    }
    const headline =
      winner == null
        ? "Draw"
        : vsHuman
          ? online
            ? winner === playerColor
              ? "You win"
              : "Your opponent wins"
            : `${COLOR_NAME[winner]} wins`
          : winner === playerColor
            ? "You win"
            : `${engineName} wins`;
    return { headline, how, winner };
  }, [gameOver, ended, flagged, status, turn, vsHuman, playerColor, online, engineName]);

  // Reaching a lesson's goal is remembered, and Learn shows it.
  const lessonGoalMet =
    !!result && !!scenario?.game && goalMet(scenario.game.aim, result.winner, playerColor);
  useEffect(() => {
    if (lessonGoalMet) recordGameWon(scenario.game.lessonId);
  }, [lessonGoalMet, scenario]);

  // Send focus to the card when it opens, so keyboard users land on it and
  // Escape is obviously the way out.
  const cardRef = useRef(null);
  useEffect(() => {
    if (cardOpen) cardRef.current?.focus();
  }, [cardOpen]);

  // Where the display is in the game, counted in plies. `viewPly` is null when
  // live, which is the same position as the end of the log.
  const currentPly = viewPly === null ? plyLog.length : viewPly;

  /**
   * The opening, named from the moves played up to whatever position is on
   * screen — so stepping back through the game walks the name back too.
   * Keyed on coordinates rather than notation (see openings.js).
   */
  const opening = useMemo(() => {
    const played = plyLog.slice(0, currentPly).map((p) => p.played);
    return played.length ? openingForMoves(played) : null;
  }, [plyLog, currentPly]);

  /**
   * The step-through controls. Rendered in two places — a compact box under
   * the board, where your eyes are while reviewing, and at the top of the move
   * list — so this is one definition rather than two that could drift apart.
   */
  const moveNav = (label) => (
    <div className="move-nav" role="group" aria-label={label}>
      <button
        className="chip"
        onClick={() => goToPly(0)}
        disabled={currentPly === 0}
        aria-label="Jump to the start"
        title="Start (Home)"
      >
        ⏮
      </button>
      <button
        className="chip"
        onClick={() => goToPly(currentPly - 1)}
        disabled={currentPly === 0}
        aria-label="Previous move"
        title="Back (←)"
      >
        ◀
      </button>
      <span className="move-nav-pos">
        {currentPly} / {plyLog.length}
      </span>
      <button
        className="chip"
        onClick={() => goToPly(currentPly + 1)}
        disabled={!reviewing}
        aria-label="Next move"
        title="Forward (→)"
      >
        ▶
      </button>
      <button
        className="chip"
        onClick={() => goToPly(plyLog.length)}
        disabled={!reviewing}
        aria-label="Back to the live position"
        title="Live (End)"
      >
        ⏭
      </button>
    </div>
  );

  // Keep the move on screen in the list. The list scrolls on its own rather
  // than growing without limit, and follows the game — or your review of it —
  // without scrolling the page under your thumb.
  const moveScrollRef = useRef(null);
  useEffect(() => {
    const box = moveScrollRef.current;
    const cell = box && box.querySelector(".move-cell-current");
    if (!box || !cell) return;
    const b = box.getBoundingClientRect();
    const c = cell.getBoundingClientRect();
    if (c.top < b.top) box.scrollTop -= b.top - c.top + 6;
    else if (c.bottom > b.bottom) box.scrollTop += c.bottom - b.bottom + 6;
  }, [currentPly, history.length]);

  /**
   * One move in the list: a button that jumps to the position it produced,
   * carrying its review grade when the game has been analysed.
   */
  const moveCell = (text, ply) => {
    if (!text) return "";
    const grade = gradeByPly?.get(ply);
    return (
      <button
        className={
          "move-cell" +
          (currentPly === ply + 1 ? " move-cell-current" : "") +
          (grade ? " move-" + grade.bucket : "")
        }
        onClick={() => goToPly(ply + 1)}
        title={grade ? `${grade.verdict} — best was ${grade.bestStr}` : "Jump to this move"}
      >
        {text}
        {grade && <span className="move-mark">{GRADE_MARKS[grade.bucket]}</span>}
      </button>
    );
  };

  /**
   * Render the finished game to a PNG and hand it to the browser.
   *
   * Drawn at twice the nominal size and scaled back down, or the card is soft
   * on any modern screen — the canvas has no idea about device pixel ratio
   * unless it is told.
   */
  const saveCard = () => {
    const model = cardModel({
      result,
      evalHistory,
      plyLog,
      grades: reviewGrades,
      opening,
      playerColor,
      vsHuman,
      from: givenPlies,
    });
    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = CARD_WIDTH * scale;
    canvas.height = CARD_HEIGHT * scale;
    const c2d = canvas.getContext("2d");
    c2d.scale(scale, scale);
    drawCard(c2d, model);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "chess-game-card.png";
      link.click();
      // Revoking immediately can cancel the download in some browsers.
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }, "image/png");
  };

  /** The strip of pieces one colour has taken, with its material lead. */
  const capturedStrip = (color) => {
    const taken = captured[color];
    const lead = color === WHITE ? captured.advantage : -captured.advantage;
    if (taken.length === 0 && lead <= 0) return <div className="captured" aria-hidden="true" />;
    return (
      <div className="captured" aria-label={`Pieces ${COLOR_NAME[color]} has captured`}>
        {taken.map((type, i) => (
          <span
            key={i}
            className={"captured-piece " + (color === WHITE ? "black-piece" : "white-piece")}
          >
            {GLYPHS[opposite(color) + type]}
          </span>
        ))}
        {lead > 0 && <span className="captured-lead">+{lead}</span>}
      </div>
    );
  };

  /** The board square under a pointer event, in board coordinates. */
  const squareAt = (clientX, clientY) => {
    const el = boardElRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const dc = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const dr = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (dr < 0 || dr > 7 || dc < 0 || dc > 7) return null;
    return { r: orientBlack ? 7 - dr : dr, c: orientBlack ? 7 - dc : dc };
  };

  // Sketch color: plain drag = yellow; hold Shift for red, Alt for blue,
  // Ctrl/Cmd for green.
  const sketchColor = (e) =>
    e.shiftKey ? "red" : e.altKey ? "blue" : e.ctrlKey || e.metaKey ? "green" : "yellow";

  const onBoardPointerDown = (e) => {
    const drawing = e.button === 2 || (drawMode && (e.button === 0 || e.pointerType === "touch"));
    const start = squareAt(e.clientX, e.clientY);

    // Dragging a piece: left button, not in draw mode, on a piece you may move.
    // Click-to-move still works — this only adds a second way in, as on
    // chess.com, and selecting on pointer-down means the target dots are
    // already up by the time the drag begins.
    if (!drawing && e.button === 0 && start) {
      const piece = board[start.r][start.c];
      const yours = piece && piece[0] === controlledColor;
      // Dragging is allowed on your turn, and also while the engine thinks —
      // dropping then queues a premove, because it lands in handleSquareClick
      // exactly as a click does.
      const canGrab = queueingPremove || (!thinking && !gameOver && !settingUp && turn === controlledColor);
      if (yours && canGrab && !reviewing) {
        // Deliberately *not* capturing the pointer here: capturing on
        // pointer-down retargets the following click to the board, which
        // silently breaks click-to-move. Capture only once the pointer
        // actually moves (see onBoardPointerMove), so a plain click is
        // untouched and a real drag still tracks outside the board.
        // Note we do *not* select here. A plain click selects via the
        // square's own onClick, and selecting on pointer-down too would let
        // the click immediately toggle it back off.
        dragRef.current = { from: start, piece, moved: false, pointerId: e.pointerId };
        setDrag({ from: start, piece, x: e.clientX, y: e.clientY });
        return;
      }
      return; // not a draggable piece — let the click handler deal with it
    }

    if (!drawing) return;
    // Right-click is how a premove is taken back, the same as on chess.com.
    // Drawing an arrow with one is a side effect of that, not a conflict.
    if (premove) setPremove(null);
    const sq = start;
    if (!sq) return;
    e.preventDefault();
    // Arrows have to be real chess: work out where this piece may legally go,
    // replaying any arrows already drawn so plans can chain. A null result
    // means the square is empty, and the arrow is a freeform annotation.
    const dests = targetsForDrag(board, ctx, userArrows, sq);
    drawStartRef.current = { sq, color: sketchColor(e), dests };
    setDrawDests(dests);
    boardElRef.current?.setPointerCapture?.(e.pointerId);
  };

  /** May the sketch in progress end on this square? */
  const canDrawTo = (start, sq) => !start.dests || start.dests.has(squareKey(sq.r, sq.c));

  const onBoardPointerMove = (e) => {
    if (dragRef.current) {
      if (!dragRef.current.moved) {
        dragRef.current.moved = true;
        // Now it is a real drag: capture the pointer so it keeps tracking
        // outside the board, and select the piece so its legal squares light
        // up under the cursor.
        boardElRef.current?.setPointerCapture?.(dragRef.current.pointerId);
        setSelected(dragRef.current.from);
      }
      setDrag((d) => (d ? { ...d, x: e.clientX, y: e.clientY } : null));
      return;
    }
    const start = drawStartRef.current;
    if (!start) return;
    const sq = squareAt(e.clientX, e.clientY);
    if (!sq || (sq.r === start.sq.r && sq.c === start.sq.c) || !canDrawTo(start, sq)) {
      // Nothing is previewed over an illegal square — the destination dots
      // already show where the arrow is allowed to land.
      setPreviewArrow(null);
      return;
    }
    setPreviewArrow({ from: [start.sq.r, start.sq.c], to: [sq.r, sq.c], color: start.color });
  };

  const onBoardPointerUp = (e) => {
    if (dragRef.current) {
      const { from, moved } = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      // A press with no movement is a click, and the square's own onClick will
      // handle it — doing it here as well would toggle the selection twice.
      if (!moved) return;
      const sq = squareAt(e.clientX, e.clientY);
      // Dropping back where you started just leaves the piece selected, so a
      // mis-grab doesn't deselect. Anywhere else goes through the same
      // handler a click would, so there is one move path, not two.
      if (sq && !(sq.r === from.r && sq.c === from.c)) handleSquareClick(sq.r, sq.c, { dropped: true });
      return;
    }
    const start = drawStartRef.current;
    if (!start) return;
    drawStartRef.current = null;
    setPreviewArrow(null);
    setDrawDests(null);
    const sq = squareAt(e.clientX, e.clientY);
    if (!sq) return;
    if (sq.r === start.sq.r && sq.c === start.sq.c) {
      // A drag that stays on one square toggles a highlight ring.
      const key = `${sq.r}-${sq.c}`;
      setUserHighlights((h) =>
        h.includes(key) ? h.filter((k) => k !== key) : [...h, key]
      );
      return;
    }
    if (!canDrawTo(start, sq)) return; // not a move that piece could make
    const same = (a) =>
      a.from[0] === start.sq.r && a.from[1] === start.sq.c &&
      a.to[0] === sq.r && a.to[1] === sq.c;
    setUserArrows((arr) => {
      const existing = arr.find(same);
      // Redrawing an identical arrow erases it; a new color replaces it.
      if (existing && existing.color === start.color) return arr.filter((a) => !same(a));
      return [
        ...arr.filter((a) => !same(a)),
        { from: [start.sq.r, start.sq.c], to: [sq.r, sq.c], color: start.color },
      ];
    });
  };

  // A Socratic prompt for the coach panel — a question, not an answer.
  // The question to ask yourself before moving, read off the position itself.
  const socratic = useMemo(() => {
    if (!teacherMode || turn !== playerColor || gameOver) return "";
    return socraticPrompt(board, playerColor, ctx, lastMove);
  }, [teacherMode, turn, playerColor, gameOver, board, ctx, lastMove]);

  // Blitz's payoff: did accuracy hold up when the clock got low? Grades come
  // back in ply order, so they line up with the clock readings in plyLog.
  const pressure = useMemo(() => {
    if (!timed || !gameOver) return null;
    const mine = [];
    gradeLog.forEach((g, i) => {
      const ply = plyLog.filter((p) => p.color === playerColor)[i];
      if (ply) mine.push({ loss: g.loss, wpLoss: g.wpLoss, msLeft: ply.msLeft });
    });
    if (mine.length === 0) return null;
    const split = pressureSplit(mine);
    return split.rushed.moves > 0 && split.calm.moves > 0 ? split : null;
  }, [timed, gameOver, gradeLog, plyLog, playerColor]);

  // Post-game review (vs engine): verdict counts, accuracy, biggest swings.
  const review = useMemo(() => {
    if (!gameOver) return null;
    return {
      ...summarize(gradeLog),
      critical: criticalMoments(evalHistory, 3, givenPlies),
    };
  }, [gameOver, gradeLog, evalHistory, givenPlies]);

  // Post-game coach report (hot-seat): one per colour, built from the batch
  // analysis plus a read-only replay of the habit detector.
  const coachReports = useMemo(() => {
    if (!reviewGrades) return null;
    const build = (color) => ({
      color,
      ...summarize(reviewGrades, color),
      mistakes: topMistakes(reviewGrades, color),
      ...habitReport(plyLog, color),
    });
    return { w: build(WHITE), b: build(BLACK), critical: criticalMoments(evalHistory, 3, givenPlies) };
  }, [reviewGrades, plyLog, evalHistory, givenPlies]);

  // Which bad habit needs the most work, for the "Focus" advice line.
  const worstHabit = useMemo(() => {
    let worst = null;
    for (const h of HABITS) {
      if (h.kind !== "avoid") continue;
      const count = habitStats.counts[h.id] || 0;
      if (count > 0 && (!worst || count > (habitStats.counts[worst.id] || 0))) worst = h;
    }
    return worst;
  }, [habitStats]);

  const lesson = LESSONS[lessonIndex];

  return (
    <div className="lab">
      <header className="lab-header">
        <h1>Chess Engine Lab</h1>
        <p className="tagline">
          Pick a side, play a minimax engine — and watch it think.
        </p>
      </header>

      <div className="mode-tabs" role="tablist" aria-label="Mode">
        <button
          className={"mode-tab" + (mode === "play" && !vsHuman && !timed ? " active" : "")}
          role="tab"
          aria-selected={mode === "play" && !vsHuman && !timed}
          onClick={() => {
            if (opponent === "engine" && !timed) return setMode("play");
            if (!confirmLeaveOnline()) return;
            setMode("play");
            newGame(WHITE, "engine", false);
          }}
        >
          ♟ Play
        </button>
        <button
          className={"mode-tab" + (mode === "play" && opponent === "human" ? " active" : "")}
          role="tab"
          aria-selected={mode === "play" && opponent === "human"}
          onClick={() => {
            if (opponent === "human" && !timed) return setMode("play");
            if (!confirmLeaveOnline()) return;
            setMode("play");
            newGame(WHITE, "human", false);
          }}
        >
          👥 2 Players
        </button>
        <button
          className={"mode-tab" + (mode === "play" && online ? " active" : "")}
          role="tab"
          aria-selected={mode === "play" && online}
          onClick={() => (online ? setMode("play") : enterOnline())}
        >
          🌐 Online
        </button>
        <button
          className={"mode-tab" + (mode === "play" && timed ? " active" : "")}
          role="tab"
          aria-selected={mode === "play" && timed}
          onClick={() => {
            if (timed) return setMode("play");
            if (!confirmLeaveOnline()) return;
            setMode("play");
            newGame(WHITE, "engine", true);
          }}
        >
          ⏱ Blitz
        </button>
        <button
          className={"mode-tab" + (mode === "learn" ? " active" : "")}
          role="tab"
          aria-selected={mode === "learn"}
          onClick={() => {
            setOpenLesson(null);
            setMode("learn");
          }}
        >
          🎓 Learn
        </button>
      </div>

      {mode === "learn" && <LearnMode openLesson={openLesson} onPlayGame={playLessonGame}
          opponentName={engineId === LAB ? "the Lab engine" : engine.name} />}

      {mode === "play" && (
      <>
      <main className="layout">
        <section className="board-column" aria-label="Chess board">
          <div className={"status" + (status === "check" ? " status-check" : "")}
               role="status" aria-live="polite">
            {settingUp
              ? "Setting up a position…"
              : online && !onlineInfo
                ? net.code
                  ? "Waiting for your opponent…"
                  : "Start a game, or join one."
                : statusText(status, turn, thinking, playerColor, vsHuman, flagged, ended, online, engineName)}
            {(thinking || settingUp) && <span className="spinner" aria-hidden="true" />}
          </div>

          {online && (
            <section className="online-box" aria-label="Online game">
              {!net.code ? (
                // The lobby: start a game, or join one from a link or code.
                <>
                  <p className="online-lede">
                    Play anyone, anywhere: create a game and send them the link. It opens
                    in any browser or in the app — no account needed.
                  </p>
                  <div className="start-picker" role="group" aria-label="Your colour">
                    <span className="muted small">You play</span>
                    {[
                      ["w", "♔ White"],
                      ["b", "♚ Black"],
                      ["random", "🎲 Random"],
                    ].map(([id, text]) => (
                      <button
                        key={id}
                        className={"chip" + (hostPick === id ? " chip-active" : "")}
                        onClick={() => setHostPick(id)}
                        aria-pressed={hostPick === id}
                      >
                        {text}
                      </button>
                    ))}
                  </div>
                  <button className="reset online-create" onClick={createOnlineGame}>
                    Create game &amp; get a link
                  </button>
                  <form
                    className="join-row"
                    onSubmit={(e) => {
                      e.preventDefault();
                      joinOnlineGame();
                    }}
                  >
                    <input
                      className="join-input"
                      value={joinInput}
                      onChange={(e) => {
                        setJoinInput(e.target.value);
                        setJoinError(null);
                      }}
                      placeholder="…or paste a link or code"
                      aria-label="Game link or code to join"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                    />
                    <button className="reset" type="submit" disabled={!joinInput.trim()}>
                      Join
                    </button>
                  </form>
                  {joinError && (
                    <p className="online-error" role="alert">
                      {joinError}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className={"online-status online-" + net.status} role="status" aria-live="polite">
                    <span className="online-dot" aria-hidden="true" />
                    {ONLINE_STATUS[net.status] || net.status}
                    {onlineInfo && net.status === "connected" && (
                      <span className="muted"> · you play {COLOR_NAME[playerColor]}</span>
                    )}
                  </p>

                  {inviteLink && !onlineInfo && (
                    <div className="invite">
                      <p className="muted small">
                        Send this link to your opponent. Game code{" "}
                        <strong className="invite-code">{formatCode(net.code)}</strong>
                      </p>
                      <div className="join-row">
                        <input
                          className="join-input invite-link"
                          value={inviteLink}
                          readOnly
                          onFocus={(e) => e.target.select()}
                          aria-label="Invitation link"
                        />
                        <button className="reset" onClick={copyInvite}>
                          {copied ? "Copied!" : "Copy"}
                        </button>
                        {(isNative() || (typeof navigator !== "undefined" && navigator.share)) && (
                          <button className="reset" onClick={shareInvite}>
                            Share
                          </button>
                        )}
                      </div>
                      <p className="muted small">
                        Keep this screen open until they join — on a phone, switching apps to
                        send the link is fine; the game reconnects when you come back.
                      </p>
                    </div>
                  )}

                  {gameOver && onlineInfo && (
                    <p className="online-rematch">
                      {rematch.mine && !rematch.theirs && "Rematch offered — waiting for your opponent…"}
                      {rematch.theirs && !rematch.mine && (
                        <>
                          Your opponent wants a rematch.{" "}
                          <button className="reset" onClick={requestRematch}>
                            Accept
                          </button>
                        </>
                      )}
                      {!rematch.mine && !rematch.theirs && (
                        <button className="reset" onClick={requestRematch}>
                          Offer a rematch
                        </button>
                      )}
                    </p>
                  )}

                  {net.rejected > 0 && (
                    <p className="muted small">
                      Ignored {net.rejected} message{net.rejected > 1 ? "s" : ""} this app didn't
                      recognise — is your opponent on an older version?
                    </p>
                  )}

                  <button className="link-button" onClick={() => leaveOnlineGame()}>
                    {onlineInfo && !gameOver ? "Resign and leave" : "Leave"}
                  </button>
                </>
              )}
            </section>
          )}

          {timed && (
            <div className="clocks" aria-label="Clocks">
              {[opposite(playerColor), playerColor].map((color) => {
                const ms = liveClock(color);
                const running = !gameOver && color === turn;
                return (
                  <div
                    key={color}
                    className={
                      "clock" +
                      (running ? " clock-running" : "") +
                      (ms < 10000 ? " clock-low" : "") +
                      (ms <= 0 ? " clock-flag" : "")
                    }
                    role="timer"
                    aria-label={`${COLOR_NAME[color]} clock`}
                  >
                    <span className="clock-who">
                      {color === playerColor ? "You" : engineName}
                    </span>
                    <span className="clock-time">{formatClock(ms)}</span>
                  </div>
                );
              })}
            </div>
          )}

          {scenario && (
            <p className="scenario" role="status">
              <strong>{scenario.label}</strong> — {scenario.target}
              {scenario.game && (
                <>
                  {" "}
                  <button className="link-button" onClick={backToLesson}>
                    Back to the lesson
                  </button>
                </>
              )}
            </p>
          )}

          {premove && (
            <p className="premove-note" role="status">
              Premove queued: {squareName(premove.from.r, premove.from.c)} →{" "}
              {squareName(premove.to.r, premove.to.c)}. It plays the moment it's your
              turn, or is dropped if the engine makes it illegal.{" "}
              <button className="link-button" onClick={() => setPremove(null)}>
                Cancel
              </button>
            </p>
          )}

          {pendingMove && (
            <div className="blunder-check" role="alertdialog" aria-label="Blunder check">
              <span>
                <strong>Blunder check:</strong> {pendingMove.warning.text} Play{" "}
                <strong>{moveToString(pendingMove.move, board)}</strong> anyway?
              </span>
              <button className="reset" onClick={() => setPendingMove(null)}>
                Let me look again
              </button>
              <button
                className="reset"
                onClick={() => {
                  const { move } = pendingMove;
                  setPendingMove(null);
                  playMove(move);
                }}
              >
                Play it anyway
              </button>
            </div>
          )}

          {drawOffer && (
            <div className="draw-offer" role="alertdialog" aria-label="Draw offer">
              <span>
                {online
                  ? "Your opponent offers a draw. Do you accept?"
                  : `${COLOR_NAME[drawOffer.from]} offers a draw. ${COLOR_NAME[opposite(drawOffer.from)]}, do you accept?`}
              </span>
              <button className="reset" onClick={() => answerDraw(true)}>Accept</button>
              <button className="reset" onClick={() => answerDraw(false)}>Decline</button>
            </div>
          )}
          {drawReply && !drawOffer && (
            <p className="draw-reply" role="status">{drawReply}</p>
          )}

          {capturedStrip(opposite(bottomColor))}

          <div
            ref={boardElRef}
            className={
              "board" +
              (blindfold ? " blindfold" : "") +
              (drawMode ? " drawing" : "") +
              (flipping ? " flipping" : "") +
              (reviewing ? " history" : "")
            }
            role="grid"
            aria-label={`Board, you play ${playerColor === WHITE ? "White" : "Black"}`}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={onBoardPointerDown}
            onPointerMove={onBoardPointerMove}
            onPointerUp={onBoardPointerUp}
          >
            {Array.from({ length: 8 }, (_, dr) =>
              Array.from({ length: 8 }, (_, dc) => {
                // Display coordinates follow the orientation; game logic never flips.
                const r = orientBlack ? 7 - dr : dr;
                const c = orientBlack ? 7 - dc : dc;
                const piece = shownBoard[r][c];
                const dark = (r + c) % 2 === 1;
                const isSelected =
                  !reviewing && selected && selected.r === r && selected.c === c;
                // Coaching overlays describe the live position, so they are
                // meaningless — and misleading — over a rewound board.
                // While the engine thinks, the dots show where a premove may
                // be aimed rather than where you may move right now.
                const isTarget =
                  !reviewing &&
                  ((queueingPremove
                    ? premoveTargets.has(`${r}-${c}`)
                    : targets.some((m) => m.toR === r && m.toC === c)) ||
                    (drawDests ? drawDests.has(squareKey(r, c)) : false));
                const isPremove =
                  premove &&
                  ((premove.from.r === r && premove.from.c === c) ||
                    (premove.to.r === r && premove.to.c === c));
                const isLast =
                  shownLastMove &&
                  ((shownLastMove.fromR === r && shownLastMove.fromC === c) ||
                    (shownLastMove.toR === r && shownLastMove.toC === c));
                const badge = shownBadge && shownBadge.r === r && shownBadge.c === c
                  ? shownBadge
                  : null;
                const classes = [
                  "square",
                  dark ? "dark" : "light",
                  isSelected ? "selected" : "",
                  isLast ? "last-move" : "",
                  isPremove ? "premove" : "",
                  checkSquare && checkSquare.r === r && checkSquare.c === c ? "in-check" : "",
                  !reviewing && threatSquares.has(`${r}-${c}`) ? "threat" : "",
                  !reviewing && hintSquares.has(`${r}-${c}`) ? "hint" : "",
                  userHighlights.includes(`${r}-${c}`) ? "user-hl" : "",
                ].join(" ");
                return (
                  <button
                    key={`${r}-${c}`}
                    className={classes}
                    onClick={() => handleSquareClick(r, c)}
                    aria-label={
                      squareName(r, c) + (piece ? `, ${piece[0] === "w" ? "white" : "black"} ${piece[1]}` : ", empty")
                    }
                  >
                    {slide && !slide.reverse && slide.captured && slide.capturedAt &&
                      slide.capturedAt.r === r && slide.capturedAt.c === c && (
                        // What was taken stays for a moment under the piece
                        // taking it, and fades as it arrives.
                        <span
                          key={`ghost-${slide.id}`}
                          className={
                            "piece capture-ghost " +
                            (slide.captured[0] === "w" ? "white-piece" : "black-piece")
                          }
                          aria-hidden="true"
                        >
                          {GLYPHS[slide.captured]}
                        </span>
                      )}
                    {piece && (() => {
                      const arriving = slide && r === slide.toR && c === slide.toC;
                      // A promoting pawn slides as a pawn and becomes its
                      // new piece once it has landed.
                      const asPawn = arriving && slide.promotion && slide.phase !== "landed";
                      const promoted = arriving && slide.promotion && slide.phase === "landed";
                      // Stepping back, a captured piece comes back into view.
                      const restored =
                        slide && slide.reverse && slide.capturedAt &&
                        slide.capturedAt.r === r && slide.capturedAt.c === c;
                      return (
                        <span
                          key={restored ? `restored-${slide.id}` : promoted ? `promoted-${slide.id}` : "piece"}
                          className={
                            "piece " +
                            (piece[0] === "w" ? "white-piece" : "black-piece") +
                            (slide ? " piece-anim" : "") +
                            (promoted ? " promote-pop" : "") +
                            (restored ? " capture-return" : "") +
                            (drag && drag.from.r === r && drag.from.c === c ? " piece-dragging" : "")
                          }
                          style={slideStyle(r, c)}
                        >
                          {GLYPHS[asPawn ? slide.promotion : piece]}
                        </span>
                      );
                    })()}
                    {badge && (
                      <span className={"grade-badge grade-" + badge.bucket} title={badge.verdict}>
                        {GRADE_MARKS[badge.bucket]}
                      </span>
                    )}
                    {isTarget && <span className={"dot" + (piece ? " dot-capture" : "")} aria-hidden="true" />}
                    {dc === 0 && <span className="coord coord-rank" aria-hidden="true">{8 - r}</span>}
                    {dr === 7 && <span className="coord coord-file" aria-hidden="true">{"abcdefgh"[c]}</span>}
                  </button>
                );
              })
            )}
            <ArrowLayer arrows={allArrows} />
            {drag && (
              <span
                className={
                  "piece drag-ghost " +
                  (drag.piece[0] === "w" ? "white-piece" : "black-piece")
                }
                style={{ left: drag.x, top: drag.y }}
                aria-hidden="true"
              >
                {GLYPHS[drag.piece]}
              </span>
            )}

            {promotionChoice && (
              <div
                className="promo-picker"
                style={promoStyle(promotionChoice)}
                role="dialog"
                aria-label="Choose what the pawn becomes"
                // The board's own pointer handlers would read this as a drag
                // starting on the square underneath.
                onPointerDown={(e) => e.stopPropagation()}
              >
                {promotionChoice.moves.map((m) => (
                  <button
                    key={m.promotion}
                    className="promo-option"
                    autoFocus={m.promotion[1] === "q"}
                    onClick={(e) => {
                      e.stopPropagation();
                      commitMove(m);
                    }}
                    aria-label={`Promote to ${PROMOTION_NAMES[m.promotion[1]]}`}
                    title={PROMOTION_NAMES[m.promotion[1]]}
                  >
                    <span
                      className={
                        "piece " + (m.promotion[0] === "w" ? "white-piece" : "black-piece")
                      }
                    >
                      {GLYPHS[m.promotion]}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {cardOpen && result && (
              <div
                className="result-scrim"
                // Clicking anywhere off the card puts it away — the final
                // position is usually the thing you actually want to look at.
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setCardOpen(false);
                }}
              >
                <div
                  className="result-card"
                  role="dialog"
                  aria-label="Game over"
                  tabIndex={-1}
                  ref={cardRef}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <button
                    className="result-close"
                    onClick={() => setCardOpen(false)}
                    aria-label="Dismiss and look at the position"
                  >
                    ×
                  </button>
                  <p className="result-headline">{result.headline}</p>
                  <p className="result-how">{result.how}</p>
                  {scenario?.game && (
                    <p className="result-goal">
                      {lessonGoalMet
                        ? "🏆 Goal reached. This lesson has its trophy in Learn."
                        : scenario.game.aim === "draw"
                          ? "The goal was to hold this. Have another go."
                          : "The goal was to win this. Have another go."}
                    </p>
                  )}
                  <div className="result-actions">
                    <button className="reset" onClick={playAgain}>
                      {scenario?.game ? "Play it again" : "Rematch"}
                    </button>
                    {scenario?.game && (
                      <button className="reset" onClick={backToLesson}>
                        Back to the lesson
                      </button>
                    )}
                    <button
                      className="reset"
                      onClick={() => {
                        setCardOpen(false);
                        requestReview();
                      }}
                      disabled={!!reviewProgress || plyLog.length <= givenPlies}
                    >
                      Review
                    </button>
                    <button
                      className="reset"
                      onClick={saveCard}
                      disabled={plyLog.length === 0}
                      title="Download a PNG summary of this game"
                    >
                      Save card
                    </button>
                  </div>
                  <p className="muted small">Esc, or click the board, to look at the position.</p>
                </div>
              </div>
            )}
          </div>

          {/* Below the board, not above: appearing must not shift the squares. */}
          {explainsRules && ruleNote && ruleNote.board === board && !reviewing && !gameOver && (
            <p className="rule-note" role="status">
              <strong>Not allowed.</strong> {ruleNote.text}
            </p>
          )}

          {capturedStrip(bottomColor)}

          {plyLog.length > 0 && (
            // The same controls as the move list carries, but beside the
            // board — which is where you are actually looking while stepping
            // through a game, and the list can be a long scroll away.
            <div className={"board-nav" + (reviewing ? " board-nav-active" : "")}>
              {moveNav("Step through the game, beside the board")}
              {reviewing ? (
                <button className="link-button" onClick={() => goToPly(plyLog.length)}>
                  Back to the game
                </button>
              ) : (
                <span className="muted small">Live · ← → to review</span>
              )}
            </div>
          )}

          {teacherMode && boardArrows.length > 0 && (
            <p className="arrow-legend">
              {coachLens && viewPly === coachLens.ply ? (
                <>
                  Arrows: <span className="lg lg-red">red</span> = your move
                  {" · "}<span className="lg lg-orange">orange</span> = what the engine expects next, in order
                </>
              ) : activeStep ? (
                // A walkthrough step redefines what the arrows mean, so the
                // legend has to follow or it is actively misleading.
                walkView && walkView.at > 0 ? (
                  <>
                    Arrow: <span className="lg lg-orange">orange</span> = move {walkView.at} of what
                    the engine expects {walkView.kind === "best" ? "after the better move" : "after your move"}
                  </>
                ) : walkView && walkView.kind === "best" ? (
                  <>
                    Arrow: <span className="lg lg-green">green</span> = the better move
                  </>
                ) : (
                  <>
                    Arrow: <span className="lg lg-red">red</span> = the move you played
                  </>
                )
              ) : (
                <>
                  Arrows: <span className="lg lg-red">red</span> = threat against you
                  {" · "}<span className="lg lg-green">green</span> = hint for you
                  {" · "}<span className="lg lg-blue">blue</span> = engine's last move
                </>
              )}
            </p>
          )}

          <div className="controls">
            {!vsHuman && (
              <label className="strength">
                <span>
                  Engine strength: <strong>{STRENGTH_LABELS[depth - 1]}</strong>{" "}
                  <span className="muted">
                    ({engine.levels ? engine.levels[depth - 1].detail : `depth ${depth}`})
                  </span>
                </span>
                <input
                  type="range"
                  min="1"
                  max="6"
                  value={depth}
                  onChange={(e) => setDepth(Number(e.target.value))}
                  aria-label="Engine strength, 1 to 6"
                />
              </label>
            )}
            {!vsHuman && (
              <EnginePicker
                engineId={engineId}
                onChoose={chooseEngine}
                progress={engineProgress}
                note={engineNote}
              />
            )}
            {(teaching || gameOver) && (
              <TeacherPicker
                teacherId={teacherId}
                onChooseTeacher={chooseTeacher}
                teacherProgress={teacherProgress}
                people={people}
                onChoosePeople={choosePeople}
                peopleProgress={peopleProgress}
                note={teacherNote}
              />
            )}
            {/* A takeback would need the other player's consent; online it is
                simply not offered. */}
            {!online && (
              <button
                className="reset"
                onClick={undo}
                disabled={past.length === 0 || timed}
                title={
                  vsHuman
                    ? "Take back the last move"
                    : `Take back your last move and ${theEngine(engineName)}'s reply`
                }
              >
                Undo move
              </button>
            )}
            {!online && <button className="reset" onClick={reset}>New game</button>}
            {!gameOver && !settingUp && (!online || onlineInfo) && (
              <>
                <button
                  className="reset"
                  onClick={offerDraw}
                  disabled={thinking || !!drawOffer}
                  title={
                    vsHuman
                      ? "Ask your opponent for a draw"
                      : engineId === LAB
                        ? "Ask the engine for a draw — it answers from its own evaluation"
                        : `Ask for a draw — the Lab engine judges it on ${engine.name}'s behalf`
                  }
                >
                  Offer draw
                </button>
                <button
                  className="reset danger"
                  onClick={resign}
                  title={vsHuman ? `${COLOR_NAME[controlledColor]} gives up` : "Give up this game"}
                >
                  Resign
                </button>
              </>
            )}
            {gameOver && (
              // Also on the result card, but that can be dismissed — and the
              // card is worth more *after* a review, when it can show accuracy.
              <button
                className="reset"
                onClick={saveCard}
                disabled={plyLog.length === 0}
                title="Download a PNG summary of this game"
              >
                Save card
              </button>
            )}
            {timed && (
              <div className="start-picker" role="group" aria-label="Time control">
                <span className="muted small">Clock</span>
                {TIME_CONTROLS.map((c) => (
                  <button
                    key={c.id}
                    className={"chip" + (controlId === c.id ? " chip-active" : "")}
                    onClick={() => {
                      setControlId(c.id);
                      setClocks(createClocks(c.id));
                      setFlagged(null);
                    }}
                    aria-pressed={controlId === c.id}
                    title="Takes effect on the next new game"
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            )}
            {!online && (
            <div className="start-picker" role="group" aria-label="Where a new game starts from">
              <span className="muted small">Start from</span>
              {[
                ["standard", "Opening"],
                ["midgame", "Random midgame"],
                ["endgame", "Random endgame"],
              ].map(([id, text]) => (
                <button
                  key={id}
                  className={"chip" + (startMode === id ? " chip-active" : "")}
                  onClick={() => setStartMode(id)}
                  aria-pressed={startMode === id}
                >
                  {text}
                </button>
              ))}
            </div>
            )}
            {!online && startMode !== "standard" && (
              <div className="start-picker" role="group" aria-label="Practice difficulty">
                <span className="muted small">Give me</span>
                {[
                  ["balanced", "An equal game"],
                  ["convert", "A win to convert"],
                  ["defend", "A loss to defend"],
                ].map(([id, text]) => (
                  <button
                    key={id}
                    className={"chip" + (startDifficulty === id ? " chip-active" : "")}
                    onClick={() => setStartDifficulty(id)}
                    aria-pressed={startDifficulty === id}
                  >
                    {text}
                  </button>
                ))}
              </div>
            )}
            <div className="start-picker" role="group" aria-label="Board colours">
              <span className="muted small">Board</span>
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  className={"chip" + (boardTheme === t.id ? " chip-active" : "")}
                  onClick={() => setBoardTheme(t.id)}
                  aria-pressed={boardTheme === t.id}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button className="reset" onClick={() => setFlipped((f) => !f)} title="Rotate the board 180°">
              Flip board
            </button>
            <button
              className="reset"
              onClick={() => setMutedState(setMuted(!isMuted()))}
              aria-pressed={muted}
              title={muted ? "Turn sound on" : "Turn sound off"}
            >
              {muted ? "🔇 Sound off" : "🔊 Sound on"}
            </button>
            <button
              className={"reset" + (drawMode ? " draw-active" : "")}
              onClick={() => setDrawMode((d) => !d)}
              aria-pressed={drawMode}
              title="Sketch plans: drag to draw arrows, tap a square to highlight it. Right-click-drag always draws, even with this off. Shift = red, Alt = blue, Ctrl = green. Left click clears."
            >
              ✏️ Draw
            </button>
            {!vsHuman && (
              <div className="side-picker" role="group" aria-label="Choose your side (starts a new game)">
                <span className="muted small">You play</span>
                <button
                  className={"chip" + (playerColor === WHITE ? " chip-active" : "")}
                  onClick={() => playerColor !== WHITE && newGame(WHITE)}
                  aria-pressed={playerColor === WHITE}
                  title="Play White (starts a new game)"
                >
                  ♔ White
                </button>
                <button
                  className={"chip" + (playerColor === BLACK ? " chip-active" : "")}
                  onClick={() => playerColor !== BLACK && newGame(BLACK)}
                  aria-pressed={playerColor === BLACK}
                  title="Play Black (starts a new game)"
                >
                  ♚ Black
                </button>
              </div>
            )}
            {opponent === "human" && (
              <label
                className="teacher-toggle"
                title="Rotate the board after each move so the player to move sees their own pieces at the bottom"
              >
                <input
                  type="checkbox"
                  checked={autoFlip}
                  onChange={(e) => setAutoFlip(e.target.checked)}
                />
                <span>Auto-flip</span>
              </label>
            )}
            {!vsHuman && !timed && (
              <label className="teacher-toggle">
                <input
                  type="checkbox"
                  checked={teacherMode}
                  onChange={(e) => setTeacherMode(e.target.checked)}
                />
                <span>Teacher mode</span>
              </label>
            )}
            {!vsHuman && !timed && teacherMode && (
              <label
                className="teacher-toggle"
                title="Before a move that hangs a piece or allows mate in one, stop and ask once"
              >
                <input
                  type="checkbox"
                  checked={blunderCheckOn}
                  onChange={(e) => {
                    setBlunderCheckOn(e.target.checked);
                    setPendingMove(null);
                    try {
                      localStorage.setItem("chess-lab-blunder-check-v1", e.target.checked ? "1" : "0");
                    } catch {
                      // not remembered; still works this session
                    }
                  }}
                />
                <span>Blunder check</span>
              </label>
            )}
            <label className="teacher-toggle" title="Hide the pieces and play from the move list — the classic visualization exercise">
              <input
                type="checkbox"
                checked={blindfold}
                onChange={(e) => setBlindfold(e.target.checked)}
              />
              <span>Blindfold</span>
            </label>
          </div>
        </section>

        <aside className="panel-column">
          {teacherMode && gameOver && (
            <section className="panel panel-walk" aria-label="Guided walkthrough">
              <h2>Step-by-step</h2>
              {savedMistakes > 0 && (
                <p className="saved-note">
                  Saved {savedMistakes} position{savedMistakes > 1 ? "s" : ""} to practise in{" "}
                  <strong>Learn → Your mistakes</strong>.
                </p>
              )}
              {!reviewGrades ? (
                // The walkthrough needs the full review, and against the engine
                // the only other way to start one is the result card — which is
                // dismissable. So it offers its own.
                <>
                  <p className="muted small">
                    Analyse every move of the game you just played, then walk
                    the moments that cost you something.
                  </p>
                  <button
                    className="reset"
                    onClick={requestReview}
                    disabled={!!reviewProgress || plyLog.length <= givenPlies}
                  >
                    {reviewProgress ? "Analysing…" : "Analyse this game"}
                  </button>
                  {reviewProgress && (
                    <p className="muted small" role="status" aria-live="polite">
                      Move {reviewProgress.done} of {reviewProgress.total}…
                    </p>
                  )}
                </>
              ) : walkthrough.length === 0 ? (
                <p className="muted small">
                  Nothing to walk through — every move was near the engine's
                  choice. There is no lesson hiding in a clean game.
                </p>
              ) : activeStep == null ? (
                <>
                  <p className="muted small">
                    {walkthrough.length} moment{walkthrough.length > 1 ? "s" : ""} worth a second
                    look, found by {reviewBy === LAB ? "the Lab engine" : engineById(reviewBy).name}. Each one puts the position back on the board and shows what was played
                    against what should have been.
                  </p>
                  <button className="reset" onClick={() => goToStep(0)}>
                    Walk me through it
                  </button>
                </>
              ) : (
                <>
                  <div className="walk-head">
                    <span className={"badge badge-" + (activeStep.bucket === "inaccuracy" ? "warn" : "bad")}>
                      {activeStep.verdict}
                    </span>
                    <span className="walk-move">
                      {activeStep.moveNumber}. {activeStep.color === WHITE ? "" : "… "}
                      {activeStep.moveStr}
                    </span>
                  </div>
                  <ul className="walk-points">
                    {activeStep.points.map((point, i) => (
                      <li key={i}>{point}</li>
                    ))}
                  </ul>
                  {walkLine && walkLine.moves.length > 0 && (
                    <p className="walk-line">
                      <span className="muted small">
                        {walkView.kind === "best" ? "After the better move:" : "After your move:"}
                      </span>{" "}
                      {explainLine(walkLine.start, walkLine.moves, activeStep.color, { maxPlies: walkPlies }).moves.map(
                        (san, i) => (
                          <span
                            key={i}
                            className={"walk-ply" + (i < walkView.at ? " walk-ply-shown" : "")}
                          >
                            {san}
                          </span>
                        )
                      )}
                    </p>
                  )}
                  <PeopleSay lines={peopleOnStep} waiting={people.on && peopleProgress == null} />
                  <div className="walk-actions">
                    <button
                      className="reset"
                      onClick={stepWalkLine}
                      disabled={!walkLine || walkView.at >= Math.min(walkLine.moves.length, walkPlies)}
                    >
                      What happens next ▶
                    </button>
                    {walkView && walkView.kind === "played" ? (
                      <button className="reset" onClick={showBetterMove} disabled={!activeStep.best}>
                        Show the better move
                      </button>
                    ) : (
                      <button className="reset" onClick={() => goToStep(walkStep)}>
                        ↺ Back to your move
                      </button>
                    )}
                  </div>
                  <p className="walk-legend muted small">
                    <span className="lg lg-red">red</span> what you played ·{" "}
                    <span className="lg lg-green">green</span> what was better ·{" "}
                    <span className="lg lg-orange">orange</span> what the engine expects next
                  </p>
                  <div className="walk-nav">
                    <button
                      className="chip"
                      onClick={() => goToStep(walkStep - 1)}
                      disabled={walkStep === 0}
                    >
                      ◀ Previous
                    </button>
                    <span className="move-nav-pos">
                      {walkStep + 1} / {walkthrough.length}
                    </span>
                    <button
                      className="chip"
                      onClick={() => goToStep(walkStep + 1)}
                      disabled={walkStep >= walkthrough.length - 1}
                    >
                      Next ▶
                    </button>
                    <button className="link-button" onClick={closeWalkthrough}>
                      Done
                    </button>
                  </div>
                </>
              )}
            </section>
          )}

          {vsHuman && gameOver && (
            <section className="panel panel-review" aria-label="Coach report">
              <h2>Coach report</h2>
              <p className="review-result">
                {statusText(status, turn, false, playerColor, true, flagged, ended)}
              </p>
              {!coachReports && (
                <>
                  <p className="muted small">
                    Analyze the whole game and get separate feedback for each
                    player — accuracy, the moves that cost the most, and the
                    habits to work on.
                  </p>
                  <button
                    className="reset"
                    onClick={requestReview}
                    disabled={!!reviewProgress || plyLog.length <= givenPlies}
                  >
                    {reviewProgress ? "Analyzing…" : "Coach the game"}
                  </button>
                  {reviewProgress && (
                    <p className="muted small" role="status" aria-live="polite">
                      Analyzing move {reviewProgress.done} of {reviewProgress.total}…
                    </p>
                  )}
                </>
              )}

              {coachReports && (
                <>
                  <p className="muted small graded-by">
                    Analysed by {reviewBy === LAB ? "the Lab engine" : engineById(reviewBy).name}.
                  </p>
                  <div className="drill-nav" role="group" aria-label="Whose report to show">
                    {[WHITE, BLACK].map((col) => (
                      <button
                        key={col}
                        className={"chip" + (reviewColor === col ? " chip-active" : "")}
                        onClick={() => setReviewColor(col)}
                        aria-pressed={reviewColor === col}
                      >
                        {col === WHITE ? "♔ White" : "♚ Black"}
                      </button>
                    ))}
                  </div>

                  {(() => {
                    const rep = coachReports[reviewColor];
                    return (
                      <>
                        <p>
                          {COLOR_NAME[reviewColor]} accuracy:{" "}
                          <strong>{rep.accuracy != null ? `${rep.accuracy}%` : "—"}</strong>{" "}
                          <span className="muted small">({rep.graded} moves)</span>
                        </p>
                        <p className="review-counts">
                          <span className="rc rc-good">{rep.counts.best} best</span>
                          <span className="rc rc-good">{rep.counts.good} good</span>
                          <span className="rc rc-warn">{rep.counts.inaccuracy} inaccuracies</span>
                          <span className="rc rc-bad">{rep.counts.mistake} mistakes</span>
                          <span className="rc rc-bad">{rep.counts.blunder} blunders</span>
                        </p>

                        <h3 className="review-h3">Biggest mistakes</h3>
                        {rep.mistakes.length === 0 ? (
                          <p className="muted small">
                            Nothing serious — no move cost more than half a pawn.
                          </p>
                        ) : (
                          <ul className="review-critical">
                            {rep.mistakes.map((m) => (
                              <li key={m.ply}>
                                <span className={`badge badge-${m.tone}`}>{m.verdict}</span>{" "}
                                Move {m.moveNumber}: you played <strong>{m.playedStr}</strong>,
                                better was <strong>{m.bestStr}</strong>{" "}
                                <span className="muted">(−{(m.loss / 100).toFixed(1)})</span>
                              </li>
                            ))}
                          </ul>
                        )}

                        <h3 className="review-h3">Work on this</h3>
                        {rep.lessons.length === 0 ? (
                          <p className="muted small">
                            No recurring bad habits showed up this game — well played.
                          </p>
                        ) : (
                          <ul className="review-lessons">
                            {rep.lessons.slice(0, 3).map((l) => (
                              <li key={l.id}>
                                <strong>{l.label}</strong> ×{l.count} — {l.advice}
                              </li>
                            ))}
                          </ul>
                        )}
                        {rep.strengths.length > 0 && (
                          <p className="muted small">
                            Good habits seen: {rep.strengths.map((s) => s.label).join(", ")}.
                          </p>
                        )}
                      </>
                    );
                  })()}

                  {coachReports.critical.length > 0 && (
                    <>
                      <h3 className="review-h3">Critical moments</h3>
                      <ul className="review-critical">
                        {coachReports.critical.map((s) => (
                          <li key={s.ply}>
                            Move {plyLabel(s.ply)}:{" "}
                            {s.delta > 0 ? "+" : ""}{(s.delta / 100).toFixed(1)} swing
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </>
              )}

              {evalHistory.length > 1 && (
                <svg className="eval-graph" viewBox="0 0 300 80" preserveAspectRatio="none"
                     aria-label="Evaluation over the game">
                  <line x1="0" y1="40" x2="300" y2="40" stroke="#4a5266" strokeWidth="1" strokeDasharray="4 4" />
                  <polyline
                    fill="none"
                    stroke="#6ea8fe"
                    strokeWidth="2"
                    points={evalHistory
                      .map((cp, i) => {
                        const x = (i / (evalHistory.length - 1)) * 300;
                        const y = 40 - Math.max(-38, Math.min(38, cp / 13));
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(" ")}
                  />
                </svg>
              )}
            </section>
          )}

          {!vsHuman && review && (
            <section className="panel panel-review" aria-label="Game review">
              <h2>Game review</h2>
              {!teacherMode && savedMistakes > 0 && (
                <p className="saved-note">
                  Saved {savedMistakes} position{savedMistakes > 1 ? "s" : ""} to practise in{" "}
                  <strong>Learn → Your mistakes</strong>.
                </p>
              )}
              <p className="review-result">
                {statusText(status, turn, false, playerColor, false, flagged, ended)}
              </p>
              {review.accuracy != null ? (
                <p>
                  Your accuracy: <strong>{review.accuracy}%</strong>{" "}
                  <span className="muted small">({review.graded} graded moves)</span>
                </p>
              ) : (
                <p className="muted small">
                  Play with Teacher mode on to get accuracy and move grades in the review.
                </p>
              )}
              {pressure && (
                <div className="pressure">
                  <h3 className="review-h3">Under pressure</h3>
                  <p>
                    With time to think: <strong>{pressure.calm.accuracy}%</strong>{" "}
                    <span className="muted small">({pressure.calm.moves} moves)</span>
                    {" · "}
                    Under {PRESSURE_THRESHOLD_MS / 1000}s:{" "}
                    <strong>{pressure.rushed.accuracy}%</strong>{" "}
                    <span className="muted small">({pressure.rushed.moves} moves)</span>
                  </p>
                  <p className="muted small">
                    {pressure.rushed.accuracy < pressure.calm.accuracy - 5
                      ? "Your play drops when the clock does — that gap is the thing to train."
                      : "You held your standard as the clock ran down. That's the hard part."}
                  </p>
                </div>
              )}
              {review.graded > 0 && (
                <p className="review-counts">
                  <span className="rc rc-good">{review.counts.best} best</span>
                  <span className="rc rc-good">{review.counts.good} good</span>
                  <span className="rc rc-warn">{review.counts.inaccuracy} inaccuracies</span>
                  <span className="rc rc-bad">{review.counts.mistake} mistakes</span>
                  <span className="rc rc-bad">{review.counts.blunder} blunders</span>
                </p>
              )}
              {evalHistory.length > 1 && (
                <svg className="eval-graph" viewBox="0 0 300 80" preserveAspectRatio="none"
                     aria-label="Evaluation over the game">
                  <line x1="0" y1="40" x2="300" y2="40" stroke="#4a5266" strokeWidth="1" strokeDasharray="4 4" />
                  <polyline
                    fill="none"
                    stroke="#6ea8fe"
                    strokeWidth="2"
                    points={evalHistory
                      .map((cp, i) => {
                        const x = (i / (evalHistory.length - 1)) * 300;
                        const y = 40 - Math.max(-38, Math.min(38, cp / 13));
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(" ")}
                  />
                </svg>
              )}
              {review.critical.length > 0 && (
                <>
                  <h3 className="review-h3">Critical moments</h3>
                  <ul className="review-critical">
                    {review.critical.map((s) => (
                      <li key={s.ply}>
                        Move {plyLabel(s.ply)}:{" "}
                        {s.delta > 0 ? "+" : ""}{(s.delta / 100).toFixed(1)} swing
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <p className="muted small">
                Undo steps back into the game; New game starts fresh.
              </p>
            </section>
          )}

          {teacherMode && !vsHuman && !timed && (
            <section className="panel panel-coach" aria-label="Coach">
              <h2>Coach</h2>
              {grading ? (
                <div className="coach-grade">
                  <span className={`badge badge-${grading.only ? "only" : grading.tone}`}>
                    {grading.verdict}
                  </span>
                  <p>
                    You played <strong>{grading.playedStr}</strong>{" "}
                    ({formatScore(grading.playedScore)}).
                    {!grading.isBest && (
                      <>
                        {" "}Coach preferred <strong>{grading.bestStr}</strong>{" "}
                        ({formatScore(grading.bestScore)}) — it {grading.bestDoes}.
                      </>
                    )}
                  </p>
                  {grading.only && (
                    <p className="coach-praise">
                      That was the only move that held — every alternative was a mistake or worse.
                    </p>
                  )}
                  {grading.refutation && grading.refutation.later && (
                    <div className="coach-why">
                      <p>
                        <strong>Why:</strong> nothing is lost right away, but it catches up with
                        you a few moves later: {grading.refutation.result}.
                      </p>
                      <p className="coach-line">Expected: {grading.refutation.moves.join(" ")}</p>
                    </div>
                  )}
                  {grading.refutation && grading.refutation.quiet && !grading.refutation.later && (
                    <div className="coach-why">
                      <p>
                        <strong>Why:</strong> nothing is lost right away — this one is positional.
                        The engine simply rates {grading.bestStr} higher here.
                      </p>
                      <p className="coach-line">Expected: {grading.refutation.moves.join(" ")}</p>
                    </div>
                  )}
                  {grading.refutation && !grading.refutation.quiet && !grading.refutation.later && (
                    <div className="coach-why">
                      <p>
                        <strong>What goes wrong:</strong> {COLOR_NAME[engineColor]} can answer{" "}
                        <strong>{grading.refutation.moves[0]}</strong>, which{" "}
                        {grading.refutation.first}.
                        {grading.refutation.threat && <> {grading.refutation.threat}</>}
                      </p>
                      <p className="coach-line">
                        Expected: {grading.refutation.moves.join(" ")}
                        {grading.refutation.result && <> — {grading.refutation.result}.</>}
                      </p>
                      <button
                        className="link-button"
                        onClick={() => {
                          setCoachLens({ ply: grading.afterPly, arrows: grading.refutation.arrows });
                          goToPly(grading.afterPly);
                        }}
                      >
                        Show me on the board
                      </button>
                    </div>
                  )}
                  <PeopleSay lines={peopleOnMove} waiting={people.on && peopleProgress == null} />
                  <p className="muted small graded-by">
                    Graded by {grading.by === LAB ? "the Lab engine" : engineById(grading.by).name},
                    looking {grading.depth} moves ahead (yours and theirs).
                  </p>
                </div>
              ) : (
                <p className="muted">
                  Make a move and I'll grade it against the engine's best choice
                  for you.
                </p>
              )}
              {threats && threats.warnings.length > 0 && (
                <ul className="threat-list">
                  {threats.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
              {threats && threats.warnings.length === 0 && grading && (
                <p className="muted">No immediate tactics against you. Keep developing.</p>
              )}
              {socratic && !thinking && <p className="socratic">Coach asks: {socratic}</p>}
              <div className="hint-row">
                <button
                  className="reset"
                  onClick={requestHint}
                  disabled={thinking || hintLoading || gameOver || turn !== playerColor || hintLevel >= 4}
                >
                  {hintLoading ? "Analyzing…" : hint ? `More help (${hintLevel}/4)` : "Hint"}
                </button>
              </div>
              {hint && hintLevel >= 1 && (
                <ol className="hint-ladder">
                  <li><strong>Idea:</strong> {hintIdea}</li>
                  {hintLevel >= 2 && (
                    <li><strong>Piece:</strong> look at your {PIECE_NAMES[hint.move.piece[1]]}.</li>
                  )}
                  {hintLevel >= 3 && (
                    <li>
                      <strong>Candidates:</strong>{" "}
                      {hint.candidates.slice(0, 3).map((c) => moveToString(c.move, board)).join(", ")}
                    </li>
                  )}
                  {hintLevel >= 4 && (
                    <li>
                      <strong>Best:</strong> {moveToString(hint.move, board)} ({formatScore(hint.score)})
                      — drawn on the board.
                    </li>
                  )}
                </ol>
              )}
            </section>
          )}

          {!vsHuman && (
          <section className="panel" aria-label="Habit tracker">
            <h2>Habit tracker</h2>
            <p className="muted small">
              Counted from your moves — this game / all time
              {habitStats.games > 0 && ` · ${habitStats.games} game${habitStats.games === 1 ? "" : "s"} finished`}.
            </p>
            <div className="habit-group">
              <h3>Habits to break</h3>
              <ul className="habit-list">
                {HABITS.filter((h) => h.kind === "avoid").map((h) => (
                  <li key={h.id} className={h.teacherOnly && !teacherMode ? "habit-dim" : ""}>
                    <span>{h.label}</span>
                    <span className="habit-counts">
                      {gameCounts[h.id] || 0} / {habitStats.counts[h.id] || 0}
                    </span>
                  </li>
                ))}
              </ul>
              <h3>Habits to build</h3>
              <ul className="habit-list">
                {HABITS.filter((h) => h.kind === "build").map((h) => (
                  <li key={h.id} className={h.teacherOnly && !teacherMode ? "habit-dim" : ""}>
                    <span>{h.label}</span>
                    <span className="habit-counts">
                      {gameCounts[h.id] || 0} / {habitStats.counts[h.id] || 0}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            {worstHabit && (
              <p className="habit-advice">
                <strong>Focus:</strong> {worstHabit.advice}
              </p>
            )}
            {!teacherMode && (
              <p className="muted small">
                Graded habits are only tracked while Teacher mode is on.
              </p>
            )}
            <button className="reset" onClick={resetHabits}>
              Reset stats
            </button>
          </section>
          )}

          {!vsHuman && (
          <section className="panel" aria-label="Telemetry">
            <h2>Telemetry</h2>
            <div className="eval-bar" aria-label={`Evaluation ${formatScore(staticEval)} pawns`}>
              <div className="eval-white" style={{ width: `${whitePct}%` }} />
            </div>
            <div className="eval-number">
              Position evaluation: <strong>{formatScore(staticEval)}</strong>
              <span className="muted"> pawns (＋ favors White)</span>
            </div>
            <dl className="stats">
              <div>
                <dt>Positions examined</dt>
                <dd>
                  {(telemetry?.by ? telemetry.nodes : telemetry?.stats.nodes)?.toLocaleString() ?? "—"}
                </dd>
              </div>
              {telemetry?.by ? (
                <div>
                  <dt>Time taken</dt>
                  <dd>{(telemetry.ms / 1000).toFixed(1)} s</dd>
                </div>
              ) : (
                <div>
                  <dt>Branches pruned</dt>
                  <dd>{telemetry ? telemetry.stats.pruned.toLocaleString() : "—"}</dd>
                </div>
              )}
              {telemetry?.chance != null ? (
                <div>
                  <dt>Its winning chance</dt>
                  <dd>{Math.round(telemetry.chance * 100)}%</dd>
                </div>
              ) : (
                <div>
                  <dt>Chosen-line score</dt>
                  <dd>{telemetry ? formatScore(telemetry.score) : "—"}</dd>
                </div>
              )}
              <div>
                <dt>Depth reached</dt>
                <dd>
                  {telemetry?.depth
                    ? `${telemetry.depth} plies${telemetry.by ? "" : " + quiescence"}`
                    : "—"}
                </dd>
              </div>
            </dl>
          </section>
          )}

          {!vsHuman && (
          <section className="panel" aria-label="Why this move">
            <h2>Why this move?</h2>
            {telemetry?.by ? (
              <OutsideThoughts telemetry={telemetry} name={engineById(telemetry.by).name} />
            ) : telemetry && telemetry.candidates.length > 0 ? (
              <>
              <ol className="candidates">
                {telemetry.candidates.slice(0, 3).map((cand, i) => (
                  <li key={i} className={i === 0 ? "chosen" : ""}>
                    <span className="cand-move">{moveToString(cand.move, telemetry.board)}</span>
                    <span className="cand-score">{formatScore(cand.score)}</span>
                    {i === 0 && <span className="cand-tag">played</span>}
                  </li>
                ))}
              </ol>
              {telemetry.line && telemetry.line.length > 1 && (
                <p className="engine-plan">
                  <span className="muted small">Its plan:</span>{" "}
                  {explainLine(telemetry.board, telemetry.line, engineColor, { maxPlies: 5 }).moves.join(" ")}
                </p>
              )}
              </>
            ) : (
              <p className="muted">
                After the engine moves, its top three candidate moves and their
                scores appear here. Compare them with what you expected!
              </p>
            )}
          </section>
          )}

          <section className="panel" aria-label="Move list">
            <h2>Moves</h2>
            {moveRows.length === 0 ? (
              <p className="muted">
                {playerColor === WHITE
                  ? "No moves yet — you're White, go ahead."
                  : `No moves yet — ${theEngine(engineName)} opens as White.`}
              </p>
            ) : (
              <>
                {opening && (
                  <p className="opening">
                    <strong>{opening.name}</strong>{" "}
                    <span className="opening-eco">{opening.eco}</span>
                  </p>
                )}
                {moveNav("Step through the game")}
                {reviewing && (
                  <p className="viewing-note" role="status">
                    Reviewing move {currentPly} — the board is read-only.{" "}
                    <button className="link-button" onClick={() => goToPly(plyLog.length)}>
                      Back to the game
                    </button>
                  </p>
                )}
                <div className="move-scroll" ref={moveScrollRef}>
                <table className="move-list">
                  <tbody>
                    {moveRows.map((row) => (
                      <tr key={row.n}>
                        <td className="move-num">{row.n}.</td>
                        <td>{moveCell(row.white, row.whitePly)}</td>
                        <td>{moveCell(row.black, row.blackPly)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
                {gradeByPly && (
                  <p className="muted small grade-key">
                    ! only move · ★ best · ✓ good · ?! inaccuracy · ? mistake · ?? blunder
                  </p>
                )}
              </>
            )}
          </section>
        </aside>
      </main>

      {teacherMode && (
        <section className="school" aria-label="Chess school">
          <h2>Chess school</h2>
          <div className="school-nav" role="tablist" aria-label="Lessons">
            {LESSONS.map((l, i) => (
              <button
                key={l.id}
                className={"chip" + (i === lessonIndex ? " chip-active" : "")}
                onClick={() => setLessonIndex(i)}
                role="tab"
                aria-selected={i === lessonIndex}
              >
                {i + 1}. {l.title}
              </button>
            ))}
          </div>
          <div className="school-lesson">
            <MiniBoard
              position={lesson.position}
              highlights={lesson.highlights}
              arrows={lesson.arrows}
            />
            <div className="school-text">
              <h3>{lesson.title}</h3>
              <p>{lesson.body}</p>
              <div className="school-pager">
                <button
                  className="reset"
                  onClick={() => setLessonIndex((i) => Math.max(0, i - 1))}
                  disabled={lessonIndex === 0}
                >
                  ← Previous
                </button>
                <span className="muted">
                  {lessonIndex + 1} / {LESSONS.length}
                </span>
                <button
                  className="reset"
                  onClick={() => setLessonIndex((i) => Math.min(LESSONS.length - 1, i + 1))}
                  disabled={lessonIndex === LESSONS.length - 1}
                >
                  Next →
                </button>
              </div>
            </div>
          </div>
        </section>
      )}
      </>
      )}

      <footer className="lab-footer">
        <h2>How the Lab engine thinks</h2>
        <dl className="concepts">
          <div>
            <dt>Evaluation</dt>
            <dd>
              A number for "who's better": material (queen = 9 pawns…) plus
              piece-square tables that reward pieces for standing on good squares.
            </dd>
          </div>
          <div>
            <dt>Minimax</dt>
            <dd>
              The engine assumes both sides play their best reply: it picks the
              move that maximizes its score even after your strongest response.
            </dd>
          </div>
          <div>
            <dt>Alpha-beta pruning</dt>
            <dd>
              Once a line is proven worse than one already found, the rest of its
              branches are skipped — the same answer for a fraction of the work.
              That's the "branches pruned" counter.
            </dd>
          </div>
          <div>
            <dt>Quiescence search</dt>
            <dd>
              At the depth limit the engine keeps checking captures until the
              position is quiet, so it never grabs a defended pawn just because
              the recapture falls beyond its horizon.
            </dd>
          </div>
          <div>
            <dt>Depth</dt>
            <dd>
              How many half-moves the engine looks ahead. Each extra ply makes it
              markedly stronger — and slower. The strength slider is exactly this.
            </dd>
          </div>
        </dl>
      </footer>
    </div>
  );
}
