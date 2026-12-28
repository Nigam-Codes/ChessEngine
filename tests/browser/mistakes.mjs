/**
 * Your mistakes, from the game to Learn mode and back on a schedule.
 *
 * Part one plays a real blunder (2. Ba6) with the teacher on, then finds it
 * waiting in Learn → Your mistakes. Part two seeds a mistake made as Black,
 * built by the app's own code, to check the drill is played from Black's side.
 */
import { open, sq, play, engineIdle, finish, main } from "./_harness.mjs";
import { mistakeFrom } from "../../src/mistakes.js";
import { bestMove, legalMoves, EMPTY_CONTEXT, BLACK } from "../../src/engine.js";

const name = ([r, c]) => "abcdefgh"[c] + (8 - r);

main(async () => {
  /* --- A real blunder is saved ------------------------------------------- */

  const { browser, page, errors } = await open();
  await page.check('label:has-text("Teacher mode") input');
  await play(page, "e2", "e4");
  await engineIdle(page);
  await play(page, "f1", "a6");
  await page.waitForSelector(".coach-why", { timeout: 60000 });
  await engineIdle(page);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("chess-lab-mistakes-v1") || "[]"));
  if (saved.length !== 1 || saved[0].playedStr !== "Ba6") {
    throw new Error(`expected Ba6 saved, got ${JSON.stringify(saved.map((m) => m.playedStr))}`);
  }
  console.log(`PASS: the blunder is saved with its position (${saved[0].verdict}: ${saved[0].playedStr})`);

  /* --- It waits in Learn ---------------------------------------------------- */

  await page.click('.mode-tabs button:has-text("Learn")');
  const chip = await page.$eval('[aria-label="Drill categories"] button:last-child', (el) => el.innerText);
  if (chip !== "Your mistakes (1 due)") throw new Error(`category chip reads "${chip}"`);
  await page.click('[aria-label="Drill categories"] button:has-text("Your mistakes")');
  await page.waitForSelector('[aria-label="Drills"] button:has-text("Ba6")');
  const intro = await page.$eval('[aria-label="Drill instructions"]', (el) => el.innerText);
  if (!/You played Ba6 here/.test(intro)) throw new Error(`unexpected intro: ${intro}`);
  // The position is the one *before* the mistake: the bishop is home.
  if (!/white b/.test(await page.$eval(sq("f1"), (el) => el.getAttribute("aria-label")))) {
    throw new Error("the drill should start from the position before Ba6");
  }
  console.log("PASS: Learn → “Your mistakes (1 due)” holds it, from the position before the move");

  /* --- Playing your own move again is explained ---------------------------- */

  await play(page, "f1", "a6");
  await page.waitForSelector(".feedback-bad", { timeout: 5000 });
  const trap = await page.$eval(".feedback-bad", (el) => el.innerText);
  if (!/That's what you played in the game\./.test(trap) || !/takes your bishop on a6/.test(trap)) {
    throw new Error(`the repeat should be explained: ${trap}`);
  }
  console.log(`PASS: repeating the mistake is explained — "${trap}"`);

  /* --- The better move, first time, pushes it out ---------------------------- */

  await page.click('button:has-text("Restart drill")');
  const best = saved[0].best;
  await play(page, name(best.from), name(best.to));
  await page.waitForSelector(".drill-done", { timeout: 5000 });
  const after = await page.$eval('[aria-label="Drill categories"] button:last-child', (el) => el.innerText);
  if (after !== "Your mistakes") throw new Error(`a correct answer should clear it from due, chip: "${after}"`);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("chess-lab-mistakes-v1"))[0]);
  if (stored.level !== 1) throw new Error(`expected level 1 after a clean answer, got ${stored.level}`);
  console.log(`PASS: getting it right first time schedules it for later (level ${stored.level}, back in a day)`);
  await page.close();

  /* --- A mistake made as Black is played from Black's side ------------------- */

  const E = "";
  const board = Array.from({ length: 8 }, () => Array(8).fill(E));
  const put = (s, p) => (board[8 - Number(s[1])][s.charCodeAt(0) - 97] = p);
  put("e8", "bk"); put("d5", "bn"); put("g3", "wp"); put("a1", "wk");
  const played = legalMoves(board, BLACK, EMPTY_CONTEXT).find((m) => m.fromC === 3 && m.toR === 4 && m.toC === 5);
  const analysis = bestMove(board, BLACK, 2, EMPTY_CONTEXT);
  const blackMistake = mistakeFrom({
    board, ctx: EMPTY_CONTEXT, color: BLACK, played, best: analysis.move,
    playedLine: analysis.allMoves.find((m) => m.move.toC === 5 && m.move.toR === 4).pv,
    verdict: "Blunder", wpLoss: 30,
  });
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 1700 } });
  await ctx2.addInitScript((m) => localStorage.setItem("chess-lab-mistakes-v1", JSON.stringify([m])), blackMistake);
  const p2 = await ctx2.newPage();
  p2.on("pageerror", (e) => errors.push(String(e)));
  await p2.goto(process.env.APP_URL || "http://localhost:4173/", { waitUntil: "networkidle" });
  await p2.click('.mode-tabs button:has-text("Learn")');
  await p2.click('[aria-label="Drill categories"] button:has-text("Your mistakes")');
  await p2.waitForSelector('[aria-label="Drill board, you play Black"]', { timeout: 5000 });
  const firstSquare = await p2.$eval(".learn .board button", (el) => el.getAttribute("aria-label").split(",")[0]);
  if (firstSquare !== "h1") throw new Error(`Black's drill should be seen from Black's side, top-left is ${firstSquare}`);
  await p2.click(sq(name(blackMistake.best.from)));
  await p2.click(sq(name(blackMistake.best.to)));
  await p2.waitForSelector(".drill-done", { timeout: 5000 });
  console.log("PASS: a mistake made as Black is drilled from Black's side, and Black's move is accepted");

  await finish(browser, errors, "ALL YOUR-MISTAKES TESTS PASSED");
});
