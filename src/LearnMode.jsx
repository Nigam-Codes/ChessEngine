import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  WHITE, BLACK, opposite, legalMoves, applyMove, cloneBoard, squareName,
  EMPTY_CONTEXT, nextContext, inCheck, findKing,
} from "./engine.js";
import { GLYPHS } from "./MiniBoard.jsx";
import ArrowLayer from "./Arrows.jsx";
import { DRILLS } from "./drills.js";
import { OPENING_LESSONS } from "./openingLessons.js";
import { MIDGAME_LESSONS } from "./midgameLessons.js";
import { ENDGAME_LESSONS } from "./endgameLessons.js";
import { fullGame, loadGamesWon } from "./fullGames.js";
import { RULES_LESSONS, RULES_PATH, RULES_AT_A_GLANCE } from "./rulesLessons.js";
import { whyIllegal, whyStuck } from "./whyNot.js";
import {
  loadMistakes,
  saveMistakes,
  answerMistake,
  practiceOrder,
  dueMistakes,
  mistakeToDrill,
} from "./mistakes.js";

/**
 * Learn mode — "select and play" tutorials. Each drill puts a tactic on a
 * real board: you find and play the key move yourself, a scripted opponent
 * replies, and every step explains what just happened. Wrong tries get
 * feedback instead of a lost game.
 *
 * Most lessons are played as White, some openings as Black, and "Your
 * mistakes" as whichever side you were — so a drill may set `color`, and the
 * board turns to match.
 *
 * Every lesson outside the Rules course also has a full game: `onPlayGame`
 * hands it to the main board, and `openLesson` is how the game sends you back
 * to the lesson it came from.
 *
 * "Rules" is a course rather than a set of puzzles: lessons in a fixed order,
 * where a step may bring its own position or ask a question instead of
 * wanting a move. Everywhere in Learn, a move that isn't allowed is met with
 * the rule that forbids it, not with silence.
 */
const RULES = "Rules";
const MISTAKES = "Your mistakes";
const CATEGORIES = ["All", RULES, "Opening", "Midgame", "Endgame", "Offense", "Defense", MISTAKES];
const TAG_CLASS = {
  [RULES]: "tag-rules",
  Offense: "tag-offense",
  Defense: "tag-defense",
  Opening: "tag-opening",
  Midgame: "tag-midgame",
  Endgame: "tag-endgame",
  [MISTAKES]: "tag-mistakes",
};

/** Which lessons and drills you've finished, so a course remembers its place. */
const LEARNED_KEY = "chess-lab-learned-v1";
function loadLearned() {
  try {
    const ids = JSON.parse(localStorage.getItem(LEARNED_KEY) || "[]");
    return new Set(Array.isArray(ids) ? ids : []);
  } catch {
    return new Set();
  }
}
function saveLearned(ids) {
  try {
    localStorage.setItem(LEARNED_KEY, JSON.stringify([...ids]));
  } catch {
    // Storage full or blocked: the ticks just last for this visit.
  }
}

const BUILT_IN = [...RULES_LESSONS, ...DRILLS, ...OPENING_LESSONS, ...MIDGAME_LESSONS, ...ENDGAME_LESSONS];

export default function LearnMode({ openLesson = null, onPlayGame, opponentName = "the engine" }) {
  // Your saved mistakes, read once when Learn opens and kept in step with
  // storage as you practise them.
  const [mistakes, setMistakes] = useState(loadMistakes);
  const [now] = useState(() => Date.now());
  // The practice order is fixed for as long as Learn is open. Answering one
  // reschedules it, and re-sorting then would slide a different position
  // under the drill you are in the middle of.
  const [order] = useState(() => practiceOrder(mistakes, now).map((m) => m.id));
  const mistakeDrills = useMemo(() => {
    const byId = new Map(mistakes.map((m) => [m.id, m]));
    return order.filter((id) => byId.has(id)).map((id) => mistakeToDrill(byId.get(id), now));
  }, [mistakes, order, now]);
  const dueCount = useMemo(() => dueMistakes(mistakes, now).length, [mistakes, now]);
  const DRILLS_ALL = useMemo(() => [...BUILT_IN, ...mistakeDrills], [mistakeDrills]);
  // Coming back from a full game opens its lesson, in its own category.
  const [drillIndex, setDrillIndex] = useState(() =>
    Math.max(0, DRILLS_ALL.findIndex((d) => d.id === openLesson))
  );
  const [category, setCategory] = useState(() => (openLesson ? DRILLS_ALL[drillIndex].tactic : "All"));
  const drill = DRILLS_ALL[drillIndex] || DRILLS_ALL[0];
  // The side you play in this drill.
  const side = drill.color || WHITE;
  // A miss on a saved mistake counts once per attempt, however many tries.
  const [missed, setMissed] = useState(false);
  const [board, setBoard] = useState(() => cloneBoard(drill.position));
  // Castling rights / en-passant target for this drill. Most drills are
  // constructed positions with neither, so the default is EMPTY_CONTEXT and
  // only the drills that teach those rules opt in via `drill.context`.
  const [ctx, setCtx] = useState(() => drill.context || EMPTY_CONTEXT);
  const [stepIndex, setStepIndex] = useState(0);
  const [selected, setSelected] = useState(null);
  const [lastMove, setLastMove] = useState(null);
  const [feedback, setFeedback] = useState(null); // { tone: "good" | "bad", text }
  const [hintShown, setHintShown] = useState(false);
  // Answered, and waiting for Continue: the board still shows the result,
  // because the next step will replace it (or because it was a question).
  const [answered, setAnswered] = useState(false);
  const [reveal, setReveal] = useState([]); // arrows that explain the answer
  const [tried, setTried] = useState([]); // wrong choices for this question
  const [slips, setSlips] = useState([]); // questions not right first time
  const [learned, setLearned] = useState(loadLearned);
  const [gamesWon] = useState(loadGamesWon);
  const game = useMemo(() => fullGame(drill), [drill]);
  const continueRef = useRef(null);
  useEffect(() => {
    // Keep keyboard users in place without yanking a phone's page around.
    if (answered && continueRef.current) continueRef.current.focus({ preventScroll: true });
  }, [answered]);

  const done = stepIndex >= drill.steps.length;
  const step = done ? null : drill.steps[stepIndex];

  const loadDrill = (i) => {
    setDrillIndex(i);
    setBoard(cloneBoard(DRILLS_ALL[i].position));
    setCtx(DRILLS_ALL[i].context || EMPTY_CONTEXT);
    setMissed(false);
    setStepIndex(0);
    setSelected(null);
    setLastMove(null);
    setFeedback(null);
    setHintShown(false);
    setAnswered(false);
    setReveal([]);
    setTried([]);
    setSlips([]);
  };

  /** A step is done: explain it, then move on, or wait for Continue. */
  const finishStep = () => {
    const following = drill.steps[stepIndex + 1];
    const hold = following && (step.choices || following.position);
    setSelected(null);
    setHintShown(false);
    setFeedback({
      tone: "good",
      text: step.explain + (!following && drill.outro ? ` ${drill.outro}` : ""),
    });
    setReveal(hold || !following ? step.reveal || [] : []);
    if (hold) {
      setAnswered(true);
      return;
    }
    setStepIndex(stepIndex + 1);
    if (!following && !drill.mistakeId && !learned.has(drill.id)) {
      const next = new Set(learned).add(drill.id);
      setLearned(next);
      saveLearned(next);
    }
  };

  const continueLesson = () => {
    const following = drill.steps[stepIndex + 1];
    if (following.position) {
      setBoard(cloneBoard(following.position));
      setCtx(following.context || EMPTY_CONTEXT);
      setLastMove(null);
    }
    setStepIndex(stepIndex + 1);
    setAnswered(false);
    setReveal([]);
    setTried([]);
    setFeedback(null);
  };

  const choose = (i) => {
    if (answered || done) return;
    if (i === step.answer) {
      finishStep();
      return;
    }
    setTried((t) => [...t, i]);
    setSlips((list) => (list.includes(stepIndex) ? list : [...list, stepIndex]));
    setFeedback({ tone: "bad", text: `Not quite. ${step.wrong}` });
  };

  const targets = useMemo(() => {
    if (!selected || done || answered) return [];
    return legalMoves(board, side, ctx).filter(
      (m) => m.fromR === selected.r && m.fromC === selected.c
    );
  }, [board, selected, done, answered, ctx, side]);

  const handleClick = (r, c) => {
    // A question is answered with its buttons; the board is just the picture.
    if (done || answered || step.choices) return;
    // Same castling shortcut as the main board: click the king two squares
    // over, or click your own rook.
    const move =
      targets.find((m) => m.toR === r && m.toC === c) ||
      targets.find((m) => m.castle && m.toR === r && m.rook.fromC === c);
    if (move) {
      const correct = step.accept.some(
        (a) =>
          a.from[0] === move.fromR && a.from[1] === move.fromC &&
          a.to[0] === move.toR && a.to[1] === move.toC
      );
      // Practising a saved mistake moves it along the spacing schedule: right
      // first time and it comes back later; a miss and it comes back soon.
      const schedule = (right) => {
        if (!drill.mistakeId) return;
        setMistakes((list) => {
          const next = list.map((m) => (m.id === drill.mistakeId ? answerMistake(m, right) : m));
          saveMistakes(next);
          return next;
        });
      };
      if (!correct) {
        const trap = (step.traps || []).find(
          (t) =>
            t.to[0] === move.toR && t.to[1] === move.toC &&
            (!t.from || (t.from[0] === move.fromR && t.from[1] === move.fromC))
        );
        if (!missed) {
          setMissed(true);
          schedule(false);
        }
        setFeedback({
          tone: "bad",
          text: trap
            ? trap.text
            : step.miss || drill.miss || "Not quite — that lets the chance slip. Look again, or press Hint.",
        });
        setSelected(null);
        return;
      }
      // Correct: play it, then the scripted reply. The context advances with
      // each ply so a drill can castle, or offer an en-passant capture.
      let next = applyMove(board, move);
      let nextCtx = nextContext(ctx, move);
      let last = move;
      if (step.reply) {
        const reply = legalMoves(next, opposite(side), nextCtx).find(
          (m) =>
            m.fromR === step.reply.from[0] && m.fromC === step.reply.from[1] &&
            m.toR === step.reply.to[0] && m.toC === step.reply.to[1]
        );
        if (reply) {
          next = applyMove(next, reply);
          nextCtx = nextContext(nextCtx, reply);
          last = reply;
        }
      }
      const isLastStep = stepIndex + 1 >= drill.steps.length;
      if (isLastStep && !missed) schedule(true);
      setCtx(nextCtx);
      setBoard(next);
      setLastMove(last);
      finishStep();
      return;
    }
    const piece = board[r][c];
    if (piece && piece[0] === side) {
      if (selected && selected.r === r && selected.c === c) {
        setSelected(null);
        return;
      }
      setSelected({ r, c });
      const stuck = whyStuck(board, side, ctx, { r, c });
      if (stuck) setFeedback({ tone: "rule", text: stuck });
      else if (feedback && feedback.tone === "rule") setFeedback(null);
    } else if (selected) {
      // Not a legal move. Say which rule is in the way, and keep the piece
      // picked up so another square can be tried. This is not a wrong answer:
      // it never counts against a saved mistake.
      const why = whyIllegal(board, side, ctx, selected, { r, c });
      if (why) setFeedback({ tone: "rule", text: why });
      else setSelected(null);
    }
  };

  const arrows =
    hintShown && step && step.hint && step.hint.arrow
      ? [{ ...step.hint.arrow, color: "green" }]
      : reveal;

  // The king in check glows, as in a real game — except while the question is
  // whether it *is* in check, which the glow would answer.
  const checkSquare = useMemo(() => {
    if (step && step.claim && step.claim.status && !answered) return null;
    const color = [WHITE, BLACK].find((k) => findKing(board, k) && inCheck(board, k));
    return color ? findKing(board, color) : null;
  }, [board, step, answered]);

  /** What a category lists, in order. Rules is a path, with its own order. */
  const listFor = (cat) => {
    const all = DRILLS_ALL.map((d, i) => ({ drill: d, index: i }));
    if (cat === "All") return all;
    if (cat === RULES) return RULES_PATH.map((id) => all.find((x) => x.drill.id === id));
    return all.filter((x) => x.drill.tactic === cat);
  };
  const visible = listFor(category);
  const place = visible.findIndex(({ index }) => index === drillIndex);

  const pickCategory = (cat) => {
    setCategory(cat);
    const list = listFor(cat);
    if (list.length === 0 || list.some(({ index }) => index === drillIndex)) return;
    // The course opens where you left off; the rest open at their first drill.
    const next = cat === RULES && list.find((x) => !learned.has(x.drill.id));
    loadDrill((next || list[0]).index);
  };
  const isLesson = drill.tactic === RULES;
  /** "Endgame: the ladder mate" needs no "Endgame:" inside Endgame. */
  const shortTitle = (title) => {
    if (!title.startsWith(`${category}: `)) return title;
    const rest = title.slice(category.length + 2);
    return rest[0].toUpperCase() + rest.slice(1);
  };

  // The list scrolls inside itself: sideways as a single row on a phone, up
  // and down on a wider screen. Keep the current one in view by moving the
  // list, never the page.
  const navRef = useRef(null);
  useEffect(() => {
    const row = navRef.current;
    const chip = row && row.querySelector(".chip-active");
    if (!chip) return;
    row.scrollLeft = chip.offsetLeft - row.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2;
    row.scrollTop = chip.offsetTop - row.offsetTop - (row.clientHeight - chip.offsetHeight) / 2;
  }, [drillIndex, category]);

  return (
    <section className="learn" aria-label="Learn mode">
      <div className="drill-nav" role="group" aria-label="Drill categories">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            className={"chip" + (cat === category ? " chip-active" : "")}
            onClick={() => pickCategory(cat)}
            aria-pressed={cat === category}
          >
            {cat === MISTAKES && dueCount > 0 ? `${cat} (${dueCount} due)` : cat}
          </button>
        ))}
      </div>
      {category === MISTAKES && visible.length === 0 && (
        <p className="muted learn-empty">
          No saved mistakes yet. Play with Teacher mode on, or press Review after a game —
          every mistake and blunder the coach finds lands here, to practise until it sticks.
        </p>
      )}
      <div className="drill-nav drill-list" role="tablist" aria-label="Drills" ref={navRef}>
        {visible.map(({ drill: d, index: i }, n) => (
          <button
            key={d.id}
            className={"chip" + (i === drillIndex ? " chip-active" : "")}
            onClick={() => loadDrill(i)}
            role="tab"
            aria-selected={i === drillIndex}
          >
            {n + 1}. {shortTitle(d.title)}
            {learned.has(d.id) && <span className="drill-learned" title="Finished"> ✓</span>}
            {gamesWon.has(d.id) && <span title="Full game: goal reached"> 🏆</span>}
          </button>
        ))}
      </div>

      <div className="learn-layout">
        <div className="board-column">
          <div
            className="board"
            role="grid"
            aria-label={`Drill board, you play ${side === WHITE ? "White" : "Black"}`}
          >
            {board.map((row, dr) =>
              row.map((_, dc) => {
                // Display coordinates follow the side you play.
                const r = side === BLACK ? 7 - dr : dr;
                const c = side === BLACK ? 7 - dc : dc;
                const piece = board[r][c];
                const dark = (r + c) % 2 === 1;
                const isSelected = selected && selected.r === r && selected.c === c;
                const isTarget = targets.some((m) => m.toR === r && m.toC === c);
                const isLast =
                  lastMove &&
                  ((lastMove.fromR === r && lastMove.fromC === c) ||
                    (lastMove.toR === r && lastMove.toC === c));
                const classes = [
                  "square",
                  dark ? "dark" : "light",
                  isSelected ? "selected" : "",
                  isLast ? "last-move" : "",
                  checkSquare && checkSquare.r === r && checkSquare.c === c ? "in-check" : "",
                ].join(" ");
                return (
                  <button
                    key={`${r}-${c}`}
                    className={classes}
                    onClick={() => handleClick(r, c)}
                    aria-label={
                      squareName(r, c) +
                      (piece ? `, ${piece[0] === "w" ? "white" : "black"} ${piece[1]}` : ", empty")
                    }
                  >
                    {piece && (
                      <span className={"piece " + (piece[0] === "w" ? "white-piece" : "black-piece")}>
                        {GLYPHS[piece]}
                      </span>
                    )}
                    {isTarget && (
                      <span className={"dot" + (piece ? " dot-capture" : "")} aria-hidden="true" />
                    )}
                    {dc === 0 && <span className="coord coord-rank" aria-hidden="true">{8 - r}</span>}
                    {dr === 7 && <span className="coord coord-file" aria-hidden="true">{"abcdefgh"[c]}</span>}
                  </button>
                );
              })
            )}
            <ArrowLayer
              arrows={
                side === BLACK
                  ? arrows.map((a) => ({
                      ...a,
                      from: [7 - a.from[0], 7 - a.from[1]],
                      to: [7 - a.to[0], 7 - a.to[1]],
                    }))
                  : arrows
              }
            />
          </div>
        </div>

        <aside className="panel-column">
          <section className="panel" aria-label="Drill instructions">
            <h2>
              {drill.title}{" "}
              <span className={"drill-tag " + (TAG_CLASS[drill.tactic] || "tag-offense")}>
                {drill.tactic}
              </span>
            </h2>
            <p className="muted">{drill.intro}</p>

            {!done && (
              <p className="drill-task">
                <strong>
                  {drill.quiz ? "Question" : "Step"} {stepIndex + 1} of {drill.steps.length}:
                </strong>{" "}
                {step.task}
              </p>
            )}
            {!done && step.choices && (
              <div className="drill-choices" role="group" aria-label="Answers">
                {step.choices.map((text, i) => (
                  <button
                    key={text}
                    className={
                      "reset drill-choice" +
                      (answered && i === step.answer ? " choice-right" : "") +
                      (tried.includes(i) ? " choice-wrong" : "")
                    }
                    onClick={() => choose(i)}
                    disabled={answered || tried.includes(i)}
                  >
                    {text}
                  </button>
                ))}
              </div>
            )}
            {done && (
              <p className="drill-task drill-done" role="status">
                {drill.quiz
                  ? `✔ You got ${drill.steps.length - slips.length} of ${drill.steps.length} right first time.`
                  : isLesson
                    ? "✔ Lesson complete!"
                    : "✔ Drill complete!"}
                {place !== -1 && place < visible.length - 1 && " Try the next one."}
              </p>
            )}

            {feedback && (
              <p
                className={`drill-feedback feedback-${feedback.tone}`}
                role="status"
                aria-live="polite"
              >
                {feedback.tone === "rule" && <strong>Not allowed. </strong>}
                {feedback.text}
              </p>
            )}
            {hintShown && step && step.hint && (
              <p className="drill-feedback feedback-hint">{step.hint.text}</p>
            )}

            {answered && (
              <button ref={continueRef} className="reset drill-continue" onClick={continueLesson}>
                Continue →
              </button>
            )}

            <div className="drill-buttons">
              {(done || !step.choices) && (
                <button
                  className="reset"
                  onClick={() => setHintShown(true)}
                  disabled={done || answered || hintShown}
                >
                  Hint
                </button>
              )}
              <button className="reset" onClick={() => loadDrill(drillIndex)}>
                {isLesson ? "Start over" : "Restart drill"}
              </button>
              <button
                className="reset"
                onClick={() => loadDrill(visible[place + 1].index)}
                disabled={place === -1 || place >= visible.length - 1}
              >
                {category === RULES ? "Next lesson →" : "Next drill →"}
              </button>
            </div>

            {game && (
              // Always there, for anyone who knows the idea already; it lights
              // up once the lesson is done, because it is what comes next.
              <div className={"full-game" + (done ? " full-game-ready" : "")}>
                <h3>Now play it for real</h3>
                <p className="muted small">{game.goal}</p>
                <button className="reset full-game-button" onClick={() => onPlayGame(game)}>
                  ♟ Play the full game
                </button>
                <p className="muted small">
                  You play {side === WHITE ? "White" : "Black"} against {opponentName}, at the
                  strength set in Play.
                  {game.aim === "draw" && " A draw counts as a success."}
                  {gamesWon.has(drill.id) && " 🏆 You've done this one."}
                </p>
              </div>
            )}
          </section>

          {(category === RULES || isLesson) && !(drill.quiz && !done) && (
            <section className="panel" aria-label="The rules at a glance">
              <h2>The rules at a glance</h2>
              <dl className="rules-glance">
                {RULES_AT_A_GLANCE.map(([term, text]) => (
                  <div key={term}>
                    <dt>{term}</dt>
                    <dd>{text}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          <section className="panel" aria-label="How Learn mode works">
            <h2>How this works</h2>
            <p className="muted small">
              Click a piece, then a highlighted square, and try to find the
              tactic yourself. Wrong tries are explained, not punished; if a
              move isn't allowed, you're told which rule is in the way. New
              to chess? Start with <strong>Rules</strong> and take the
              lessons in order. The Hint button draws the answer as a green arrow.
              <strong> Play the full game</strong> takes the idea to the main
              board, from a position where it matters, against an engine that
              fights back. Your own mistakes are played as the side you were,
              and they come back on a schedule — sooner when you miss them,
              later when you get them right.
            </p>
          </section>
        </aside>
      </div>
    </section>
  );
}
