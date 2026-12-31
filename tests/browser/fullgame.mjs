/**
 * The full game behind a lesson: it starts where the lesson left off, plays
 * like any other game, knows its goal, and leads back to the lesson.
 */
import { open, sq, play, engineIdle, finish, main } from "./_harness.mjs";
import { fromFen } from "../../src/fen.js";

// A saved mistake is a lesson too, and one whose ending we can choose: White
// mates in one here, so the "goal reached" path doesn't depend on the engine.
const { board, ctx } = fromFen("6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1");
const move = (from, to) => ({ from, to, promotion: "" });
const MISTAKE = {
  id: "test-mate", board, ctx, color: "w",
  played: move([7, 6], [7, 5]), best: move([7, 3], [0, 3]), good: [],
  playedStr: "Kf1", bestStr: "Rd8#", bestDoes: "gives checkmate", bestPiece: "rook",
  why: "", verdict: "Blunder", wpLoss: 50, createdAt: 1, due: 1, level: 0, seen: 0,
};

main(async () => {
  const { browser, page, errors } = await open({
    init: `if (!localStorage.getItem("chess-lab-mistakes-v1"))
      localStorage.setItem("chess-lab-mistakes-v1", ${JSON.stringify(JSON.stringify([MISTAKE]))});`,
  });
  const learn = () => page.click('.mode-tabs button:has-text("Learn")');
  const category = (name) => page.click(`[aria-label="Drill categories"] button:has-text("${name}")`);
  const lesson = (name) => page.click(`[aria-label="Drills"] button:has-text("${name}")`);
  const start = () => page.click('button:has-text("Play the full game")');
  const moves = () => page.$$eval(".move-list tr", (rows) => rows.map((r) => r.innerText.trim().split(/\s+/)));
  const plies = async () => (await moves()).flatMap((r) => r.slice(1)).length;
  const piece = (name) => page.getAttribute(sq(name), "aria-label");

  /* --- Every lesson outside the Rules course has one ---------------------- */

  await learn();
  for (const name of ["Opening", "Midgame", "Endgame", "Offense", "Defense"]) {
    await category(name);
    const count = await page.locator('[aria-label="Drills"] button').count();
    for (let i = 0; i < count; i++) {
      await page.locator('[aria-label="Drills"] button').nth(i).click();
      if (!(await page.isVisible('button:has-text("Play the full game")'))) {
        throw new Error(`${name} lesson ${i + 1} has no full game`);
      }
    }
    console.log(`PASS: all ${count} ${name} lessons offer a full game`);
  }
  await category("Rules");
  if (await page.isVisible('button:has-text("Play the full game")')) throw new Error("a Rules lesson offers a game");

  /* --- An opening carries on from its last move, as the side you learned -- */

  await category("Opening");
  await lesson("Sicilian Dragon");
  await start();
  await page.waitForSelector(".scenario");
  const goal = await page.innerText(".scenario");
  if (!/Dragon/.test(goal)) throw new Error(`the goal is not shown: ${goal}`);
  if ((await plies()) !== 17) throw new Error(`expected the lesson's 17 plies, got ${await plies()}`);
  if (!/Sicilian/.test(await page.innerText(".opening"))) throw new Error("the opening is not named");
  // You are Black, so the board turns round (it is animated, hence the wait).
  await page.waitForFunction(() => {
    const top = (name) => document.querySelector(`.board button[aria-label^="${name},"]`).getBoundingClientRect().top;
    return top("h8") > top("h1");
  }, null, { timeout: 5000 });
  await play(page, "a7", "a6");
  await engineIdle(page);
  await page.waitForFunction(() => document.querySelectorAll(".move-list tr").length >= 10);
  if ((await plies()) !== 19) throw new Error("your move and the reply are not both recorded");
  console.log("PASS: an opening's game carries on from the lesson, with you as Black");

  await page.click('button:has-text("Undo")');
  if ((await plies()) !== 17) throw new Error("undo did not return to the start of the game");
  if (await page.isEnabled('button:has-text("Undo")')) throw new Error("undo can go back into the lesson");
  console.log("PASS: undo stops where the game began");

  /* --- Back to the lesson opens Learn there -------------------------------- */

  await page.click('.scenario button:has-text("Back to the lesson")');
  await page.waitForSelector(".learn");
  if (!/dragon/i.test(await page.innerText(".learn h2"))) throw new Error("Learn opened at " + (await page.innerText(".learn h2")));
  console.log("PASS: Back to the lesson opens that lesson");

  /* --- When a lesson ends on your move, the engine answers first ----------- */

  await lesson("Vienna");
  await start();
  await engineIdle(page);
  await page.waitForFunction(() => document.querySelectorAll(".move-list tr").length === 6);
  if ((await plies()) !== 12) throw new Error("the engine did not answer the lesson's last move");
  console.log("PASS: the engine moves first when it is its turn");

  /* --- Your own moves are reviewed; the ones you were given are not -------- */

  await learn();
  await category("Offense");
  await lesson("The knight fork");
  await start();
  await play(page, "g5", "f7");
  await engineIdle(page);
  await page.waitForFunction(() => document.querySelectorAll(".move-list tr").length === 5);
  await page.click('button:has-text("Resign")');
  await page.waitForSelector(".result-card");
  if (!/goal was to win/i.test(await page.innerText(".result-card"))) throw new Error("the missed goal is not mentioned");
  await page.click('.result-card button:has-text("Review")');
  await page.waitForSelector(".grade-key", { timeout: 60000 });
  const graded = await page.$$eval(".move-list td:not(.move-num)", (cells) =>
    cells.map((c) => /[!?★✓]/.test(c.innerText))
  );
  if (graded.slice(0, 8).some(Boolean)) throw new Error("the lesson's own moves were graded");
  if (!graded[8]) throw new Error("your move was not graded");
  console.log("PASS: the review grades only the moves played in the game");

  /* --- Reaching the goal ---------------------------------------------------- */

  await learn();
  await category("Your mistakes");
  await start();
  await play(page, "d1", "d8");
  await page.waitForSelector(".result-card");
  if (!/Goal reached/.test(await page.innerText(".result-card"))) throw new Error("the goal is not marked as reached");
  await page.click('.result-card button:has-text("Play it again")');
  await page.waitForSelector(".result-card", { state: "detached" });
  if (!/white r/.test(await piece("d1"))) throw new Error("Play it again did not restart the lesson's game");
  await play(page, "d1", "d8");
  await page.click('.result-card button:has-text("Back to the lesson")');
  await page.waitForSelector(".learn");
  if (!/🏆/.test(await page.innerText('[aria-label="Drills"]'))) throw new Error("no trophy in Learn");
  console.log("PASS: the goal is recognised, the game can be replayed, and Learn shows a trophy");

  /* --- New game is an ordinary game again ----------------------------------- */

  await page.click('.mode-tabs button:has-text("Play")');
  await page.click('button:has-text("New game")');
  if (await page.isVisible(".scenario")) throw new Error("the goal outlived its game");
  if (!/white p/.test(await piece("e2")) || !/black k/.test(await piece("e8"))) throw new Error("not the starting position");
  console.log("PASS: New game goes back to a normal game");

  await finish(browser, errors, "BROWSER PASS: every lesson leads to a full game and back.");
});
