/**
 * Other engines as teachers: Stockfish doing the grading, hints and reviews,
 * and Maia saying what players at your level would have done.
 *
 * tests/teachers.test.js checks that the teaching is right. This checks that
 * it reaches you, from either teacher, and that a teacher who can't come is
 * replaced rather than waited for. Parts that don't depend on each other run
 * side by side.
 */
import { chromium } from "playwright-core";
import { EXE, APP_URL, play, engineIdle, main } from "./_harness.mjs";

const TEACHER = '.teacher-picker label:has-text("Teacher") select';
const OPPONENT = ".engine-picker:not(.teacher-picker) select";
const text = (page, css) => page.$eval(css, (e) => e.innerText);
const ready = (page) => page.waitForSelector(".engine-loading", { state: "detached", timeout: 90000 });
const graded = (page, by) =>
  page.waitForFunction((who) => document.querySelector(".coach-grade")?.innerText.includes(`Graded by ${who}`), by, {
    timeout: 60000,
  });
const replied = async (page, n) => {
  await page.waitForFunction(
    (want) => [...document.querySelectorAll(".move-cell")].filter((e) => e.innerText.trim()).length >= want,
    n,
    { timeout: 60000 }
  );
  await engineIdle(page);
};

main(async () => {
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [];
  const visit = async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 2000 }, serviceWorkers: "block" });
    // Blunders are what is under test; don't stop to ask about them.
    await context.addInitScript(() => localStorage.setItem("chess-lab-blunder-check-v1", "0"));
    const page = await context.newPage();
    page.on("pageerror", (e) => !/reading 'waiting'/.test(String(e)) && errors.push(String(e)));
    page.on("console", (m) => {
      if (m.type() === "error" && !/ERR_|Failed to load resource/.test(m.text())) errors.push(m.text());
    });
    return { context, page };
  };
  const teach = (page) => page.check('label:has-text("Teacher mode") input');
  const people = (page) => page.locator('label:has-text("players at my level") input');

  /* --- Stockfish, and back to the Lab engine -------------------------------- */

  const live = async () => {
    const { context, page } = await visit();
    await page.goto(APP_URL, { waitUntil: "networkidle" });
    if (await page.$(".teacher-picker")) throw new Error("a teacher is offered with Teacher mode off");
    await teach(page);
    await ready(page);
    if ((await page.$eval(TEACHER, (e) => e.value)) !== "stockfish") throw new Error("Stockfish isn't the first choice");
    await play(page, "e2", "e4");
    await replied(page, 2);
    await graded(page, "Stockfish 19");
    await play(page, "f1", "a6");
    await replied(page, 4);
    await page.waitForFunction(() => /BLUNDER/i.test(document.querySelector(".coach-grade").innerText));
    const why = await text(page, ".coach-grade");
    if (!/What goes wrong/.test(why) || !/lose a bishop/.test(why)) throw new Error(`no reason given: ${why}`);
    console.log("PASS: Stockfish grades your moves, and says what goes wrong");

    for (let i = 0; i < 4; i++) {
      await page.click(".hint-row button");
      await page.waitForFunction(() => !/Analyzing/.test(document.querySelector(".hint-row").innerText));
    }
    const hint = await text(page, ".hint-ladder");
    if (!/Candidates: .*,/.test(hint) || !/Best:/.test(hint)) throw new Error(`hint ladder: ${hint}`);
    console.log("PASS: its hints climb the same ladder, from an idea to the move");

    await page.selectOption(TEACHER, "lab");
    if (await page.$(".hint-ladder")) throw new Error("the old teacher's hint is still up");
    await play(page, "a2", "a3");
    await replied(page, 6);
    await graded(page, "the Lab engine");
    await page.reload({ waitUntil: "networkidle" });
    await teach(page);
    if ((await page.$eval(TEACHER, (e) => e.value)) !== "lab") throw new Error("the choice was forgotten");
    console.log("PASS: you can go back to the Lab engine, and the choice is remembered");

    // An Undo used to leave half a move on record, which Stockfish, as the
    // opponent, was then sent: an impossible game, and it broke.
    await page.selectOption(TEACHER, "stockfish");
    await page.selectOption(OPPONENT, "stockfish");
    await ready(page);
    await play(page, "e2", "e4");
    await replied(page, 2);
    await page.click('button:has-text("Undo")');
    await play(page, "d2", "d4");
    await replied(page, 2);
    await graded(page, "Stockfish 19");
    if (await page.$(".engine-note")) throw new Error(await text(page, ".engine-note"));
    if (!/d4/.test(await text(page, ".coach-grade"))) throw new Error("the grade is for the move taken back");
    console.log("PASS: after Undo, both the opponent and the teacher are on the right game");
    await context.close();
  };

  /* --- Maia: as opponent and adviser at once, during the game and after ----- */

  const level = async () => {
    const { context, page } = await visit();
    let downloads = 0;
    page.on("request", (r) => /\.onnx/.test(r.url()) && downloads++);
    context.on("request", (r) => /\.onnx/.test(r.url()) && downloads++);
    await page.goto(APP_URL, { waitUntil: "networkidle" });
    await teach(page);
    if (await people(page).isChecked()) throw new Error("37 MB should be asked for, not assumed");
    await people(page).check();
    await page.selectOption(OPPONENT, "maia");
    await ready(page);
    await play(page, "e2", "e4");
    await replied(page, 2);
    await page.waitForSelector(".people-say strong", { timeout: 30000 });
    if (!/\d+% of 1400-rated players would play e4/.test(await text(page, ".people-say"))) {
      throw new Error(await text(page, ".people-say"));
    }
    if (downloads > 2) throw new Error(`the model was fetched ${downloads} times`);
    console.log("PASS: it says what players at your level do, sharing one Maia with the opponent");

    await page.selectOption('.teacher-picker label:has-text("My rating") select', "2200");
    await page.waitForFunction(() => /2200-rated/.test(document.querySelector(".people-say")?.innerText), null, { timeout: 20000 });
    console.log("PASS: changing your rating changes the answer for the move on show");

    await play(page, "f1", "a6");
    await replied(page, 4);
    await page.waitForFunction(() => /mistake|would play Ba6 too/i.test(document.querySelector(".people-say")?.innerText), null, { timeout: 20000 });
    await page.click('button:has-text("Resign")');
    await page.waitForSelector(".result-card");
    await page.keyboard.press("Escape");
    await page.click('.panel-walk button:has-text("Analyse this game")');
    await page.waitForSelector('.panel-walk:has-text("found by Stockfish 19")', { timeout: 60000 });
    await page.click('.panel-walk button:has-text("Walk me through it")');
    await page.waitForSelector(".panel-walk .people-say strong", { timeout: 20000 });
    if (!/Ba6/.test(await text(page, ".panel-walk .people-say"))) throw new Error("wrong move in the walkthrough");
    console.log("PASS: the review is Stockfish's, and each step says how common the mistake is");
    await context.close();
  };

  /* --- Teachers who can't come ----------------------------------------------- */

  const missing = async () => {
    const { context, page } = await visit();
    await page.route("**/stockfish-19-lite-single.js", (r) => r.abort());
    await page.route("**/*.onnx", (r) => r.abort());
    await page.goto(APP_URL, { waitUntil: "networkidle" });
    await teach(page);
    await page.waitForSelector('.teacher-picker .engine-note:has-text("The Lab engine is standing in")', { timeout: 20000 });
    await play(page, "e2", "e4");
    await replied(page, 2);
    await graded(page, "the Lab engine");
    console.log("PASS: a teacher that won't load is named, and the Lab engine stands in");

    await people(page).check();
    await page.waitForSelector('.teacher-picker .engine-note:has-text("Maia-3 couldn\'t say")', { timeout: 20000 });
    if (await people(page).isChecked()) throw new Error("still claims to ask Maia");
    await play(page, "d2", "d4");
    await replied(page, 4);
    console.log("PASS: without Maia the lesson simply goes on");
    await context.close();
  };

  /* --- Two players: both get the better analysis, and you can switch -------- */

  const twoPlayers = async () => {
    const { context, page } = await visit();
    await page.goto(APP_URL, { waitUntil: "networkidle" });
    await page.click('.mode-tabs button:has-text("2 Players")');
    for (const [from, to] of [["f2", "f3"], ["e7", "e5"], ["g2", "g4"], ["d8", "h4"]]) {
      await play(page, from, to);
      await page.waitForTimeout(900); // the board turns round between moves
    }
    await page.waitForSelector(".result-card");
    await page.keyboard.press("Escape");
    await page.click('button:has-text("Coach the game")');
    await page.selectOption(TEACHER, "lab"); // mid-review
    await page.waitForSelector('.panel-review:has-text("Analysed by the Lab engine")', { timeout: 60000 });
    await page.selectOption(TEACHER, "stockfish");
    await page.click('button:has-text("Coach the game")');
    await page.waitForSelector('.panel-review:has-text("Analysed by Stockfish 19")', { timeout: 60000 });
    console.log("PASS: a finished two-player game is analysed by the teacher you pick, even mid-review");
    await context.close();
  };

  await Promise.all([live(), level(), missing(), twoPlayers()]);
  if (errors.length) throw new Error("console errors: " + errors.join(" | "));
  console.log("\nALL TEACHER-ENGINE TESTS PASSED");
  await browser.close();
});
