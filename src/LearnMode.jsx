import React, { useMemo, useState } from "react";
import {
  WHITE, BLACK, opposite, legalMoves, applyMove, cloneBoard, squareName,
  EMPTY_CONTEXT, nextContext,
} from "./engine.js";
import { GLYPHS } from "./MiniBoard.jsx";
import ArrowLayer from "./Arrows.jsx";
import { DRILLS } from "./drills.js";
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
 * Built-in drills are played as White. "Your mistakes" are positions from
 * your own games, played as whichever side you were — so a drill may set
 * `color`, and the board turns to match.
 */
const MISTAKES = "Your mistakes";
const CATEGORIES = ["All", "Offense", "Defense", "Strategy", "Opening", "Endgame", MISTAKES];
const TAG_CLASS = {
  Offense: "tag-offense",
  Defense: "tag-defense",
  Strategy: "tag-strategy",
  Opening: "tag-opening",
  Endgame: "tag-endgame",
  [MISTAKES]: "tag-mistakes",
};

export default function LearnMode() {
  const [category, setCategory] = useState("All");
  const [drillIndex, setDrillIndex] = useState(0);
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
  const DRILLS_ALL = useMemo(() => [...DRILLS, ...mistakeDrills], [mistakeDrills]);
  const drill = DRILLS_ALL[drillIndex] || DRILLS[0];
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
  };

  const targets = useMemo(() => {
    if (!selected || done) return [];
    return legalMoves(board, side, ctx).filter(
      (m) => m.fromR === selected.r && m.fromC === selected.c
    );
  }, [board, selected, done, ctx, side]);

  const handleClick = (r, c) => {
    if (done) return;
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
            : "Not quite — that lets the chance slip. Look again, or press Hint.",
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
      setSelected(null);
      setHintShown(false);
      setStepIndex(stepIndex + 1);
      setFeedback({
        tone: "good",
        text: step.explain + (isLastStep && drill.outro ? ` ${drill.outro}` : ""),
      });
      return;
    }
    const piece = board[r][c];
    if (piece && piece[0] === side) {
      setSelected(selected && selected.r === r && selected.c === c ? null : { r, c });
    } else {
      setSelected(null);
    }
  };

  const arrows =
    hintShown && step && step.hint && step.hint.arrow
      ? [{ ...step.hint.arrow, color: "green" }]
      : [];

  const visible = DRILLS_ALL.map((d, i) => ({ drill: d, index: i })).filter(
    ({ drill: d }) => category === "All" || d.tactic === category
  );

  const pickCategory = (cat) => {
    setCategory(cat);
    const first = DRILLS_ALL.findIndex((d) => cat === "All" || d.tactic === cat);
    if (first !== -1 && (cat !== "All" && drill.tactic !== cat)) loadDrill(first);
  };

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
      <div className="drill-nav" role="tablist" aria-label="Drills">
        {visible.map(({ drill: d, index: i }, n) => (
          <button
            key={d.id}
            className={"chip" + (i === drillIndex ? " chip-active" : "")}
            onClick={() => loadDrill(i)}
            role="tab"
            aria-selected={i === drillIndex}
          >
            {n + 1}. {d.title}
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
                <strong>Step {stepIndex + 1} of {drill.steps.length}:</strong> {step.task}
              </p>
            )}
            {done && (
              <p className="drill-task drill-done" role="status">
                ✔ Drill complete!
                {drillIndex < DRILLS_ALL.length - 1 && " Try the next one."}
              </p>
            )}

            {feedback && (
              <p
                className={"drill-feedback " + (feedback.tone === "good" ? "feedback-good" : "feedback-bad")}
                role="status"
                aria-live="polite"
              >
                {feedback.text}
              </p>
            )}
            {hintShown && step && step.hint && (
              <p className="drill-feedback feedback-hint">{step.hint.text}</p>
            )}

            <div className="drill-buttons">
              <button className="reset" onClick={() => setHintShown(true)} disabled={done || hintShown}>
                Hint
              </button>
              <button className="reset" onClick={() => loadDrill(drillIndex)}>
                Restart drill
              </button>
              <button
                className="reset"
                onClick={() => {
                  const at = visible.findIndex(({ index }) => index === drillIndex);
                  if (at !== -1 && at < visible.length - 1) loadDrill(visible[at + 1].index);
                }}
                disabled={visible.findIndex(({ index }) => index === drillIndex) >= visible.length - 1}
              >
                Next drill →
              </button>
            </div>
          </section>

          <section className="panel" aria-label="How Learn mode works">
            <h2>How this works</h2>
            <p className="muted small">
              Click a piece, then a highlighted square, and try to find the
              tactic yourself. Wrong tries are explained, not punished — and
              the Hint button draws the answer as a green arrow. Built-in
              drills are played as White; your own mistakes as the side you
              were, and they come back on a schedule — sooner when you miss
              them, later when you get them right.
            </p>
          </section>
        </aside>
      </div>
    </section>
  );
}
