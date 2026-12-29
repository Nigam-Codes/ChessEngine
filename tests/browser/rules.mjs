/**
 * Learn → Rules: the course that teaches the rules from scratch.
 *
 * tests/rulesLessons.test.js proves the lessons are *right*; this proves they
 * can be *done*. It plays every lesson to the end on the real board, from the
 * same data the app uses, and checks the parts a data test can't see: the
 * reason given for an illegal move, the pause before the next example, the
 * quiz score, and that the course remembers where you were.
 */
import { open, APP_URL, sq, finish, main } from "./_harness.mjs";
import { RULES_LESSONS, RULES_PATH } from "../../src/rulesLessons.js";
import { DRILLS } from "../../src/drills.js";

const name = ([r, c]) => "abcdefgh"[c] + (8 - r);
const lessonOf = (id) => [...RULES_LESSONS, ...DRILLS].find((l) => l.id === id);

main(async () => {
  const { browser, page, errors } = await open();
  const text = (s) => page.$eval(s, (el) => el.innerText);
  const pick = (title) => page.click(`[aria-label="Drills"] button:has-text("${title}")`);
  const goRules = async () => {
    await page.click('.mode-tabs button:has-text("Learn")');
    await page.click('[aria-label="Drill categories"] button:has-text("Rules")');
  };

  /* --- The path ------------------------------------------------------------ */

  await goRules();
  const titles = await page.$$eval('[aria-label="Drills"] button', (b) => b.map((x) => x.innerText.trim()));
  const wanted = RULES_PATH.map((id, i) => `${i + 1}. ${lessonOf(id).title}`);
  if (JSON.stringify(titles) !== JSON.stringify(wanted)) {
    throw new Error(`the lessons should follow the path, got ${JSON.stringify(titles)}`);
  }
  console.log(`PASS: Rules lists ${titles.length} lessons in order, from “${titles[0]}” to “${titles.at(-1)}”`);

  /* --- Illegal moves are explained ------------------------------------------ */

  await pick("In check");
  await page.click('.drill-choice:has-text("Yes")');
  await page.waitForSelector(".feedback-bad");
  if (await page.$(".drill-continue")) throw new Error("a wrong answer must not let you continue");
  await page.click('.drill-choice:has-text("No")');
  await page.waitForSelector(".feedback-good");
  await page.waitForSelector(".learn .arrow-layer line", { state: "attached" });
  await page.waitForSelector(sq("e1") + ".in-check");
  await page.click(".drill-continue");
  await page.click(sq("a1")); // the rook, which can't help
  await page.waitForSelector(".feedback-rule");
  if (!/Not allowed\. You're in check from the rook on e8/.test(await text(".feedback-rule"))) {
    throw new Error(`unexpected reason: ${await text(".feedback-rule")}`);
  }
  await page.click(sq("a7")); // …try taking the queen anyway
  await page.waitForFunction(() => /taking the queen doesn't stop it/.test(document.querySelector(".feedback-rule").innerText));
  console.log(`PASS: taking the queen while in check is refused with the rule — “${await text(".feedback-rule")}”`);

  await page.click(sq("e1"));
  if (await page.$(".feedback-rule")) throw new Error("picking a piece that can move should clear the reason");
  await page.click(sq("e2"));
  await page.waitForFunction(() => /can't go to e2: the rook on e8 attacks/.test(document.querySelector(".feedback-rule")?.innerText));
  await page.click(sq("d1")); // the king is still picked up
  await page.waitForFunction(() => /Step 3 of 4|Continue/.test(document.querySelector('[aria-label="Drill instructions"]').innerText));
  console.log("PASS: the king is told why e2 is no good, stays picked up, and can go to d1");

  /* --- The glow never gives away the answer ---------------------------------- */

  await pick("Checkmate, stalemate");
  await page.waitForSelector(".drill-choices");
  if (await page.$(".learn .in-check")) throw new Error("the glow answers the question before you do");
  await page.click('.drill-choice:has-text("Checkmate")');
  await page.waitForSelector(".learn .in-check");
  console.log("PASS: the king only glows once you've said whether it's checkmate");

  /* --- Every lesson can be finished ------------------------------------------ */

  for (const id of RULES_PATH) {
    const lesson = lessonOf(id);
    await pick(lesson.title);
    await page.click('button:has-text("Start over"), button:has-text("Restart drill")');
    for (const [i, step] of lesson.steps.entries()) {
      const where = `${lesson.title}, step ${i + 1}`;
      const task = await text(".drill-task");
      if (!task.includes(step.task.replace(/\s+/g, " "))) throw new Error(`${where}: showing “${task}”`);
      if (step.choices) {
        // One deliberate slip in the quiz, to see that it's counted.
        if (lesson.quiz && i === 2) await page.click(`.drill-choice >> nth=${step.answer === 0 ? 1 : 0}`);
        await page.click(`.drill-choice >> nth=${step.answer}`);
      } else {
        await page.click(sq(name(step.accept[0].from)));
        await page.click(sq(name(step.accept[0].to)));
      }
      await page.waitForSelector(".feedback-good", { timeout: 4000 }).catch(() => {
        throw new Error(`${where}: the right answer wasn't accepted`);
      });
      const next = lesson.steps[i + 1];
      if (next && (step.choices || next.position)) await page.click(".drill-continue");
    }
    await page.waitForSelector(".drill-done", { timeout: 4000 });
  }
  console.log(`PASS: all ${RULES_PATH.length} lessons can be played to the end`);
  if (!/You got 7 of 8 right first time/.test(await text(".drill-done"))) {
    throw new Error(`the quiz should count first tries: ${await text(".drill-done")}`);
  }
  console.log(`PASS: the quiz scores first tries only — “${await text(".drill-done")}”`);

  /* --- It remembers ----------------------------------------------------------- */

  await page.evaluate((ids) => localStorage.setItem("chess-lab-learned-v1", JSON.stringify(ids)), RULES_PATH.slice(0, 5));
  await page.goto(APP_URL, { waitUntil: "networkidle" });
  await page.click('.mode-tabs button:has-text("Learn")');
  await page.click('[aria-label="Drill categories"] button:has-text("Offense")');
  await page.click('[aria-label="Drill categories"] button:has-text("Rules")');
  const ticks = await page.$$eval('[aria-label="Drills"] .drill-learned', (e) => e.length);
  const at = await text('[aria-label="Drills"] .chip-active');
  if (ticks !== 5 || !at.startsWith("6.")) throw new Error(`expected 5 ticks and lesson 6, got ${ticks} and “${at}”`);
  console.log(`PASS: finished lessons keep their tick, and Rules reopens at the next one (“${at}”)`);

  /* --- On a phone the board is on the first screen ----------------------------- */

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const phone = await ctx.newPage();
  phone.on("pageerror", (e) => errors.push(String(e)));
  await phone.goto(APP_URL, { waitUntil: "networkidle" });
  await phone.click('.mode-tabs button:has-text("Learn")');
  await phone.click('[aria-label="Drill categories"] button:has-text("Rules")');
  await phone.click('[aria-label="Drills"] button:has-text("Quiz")');
  const view = await phone.evaluate(() => {
    const box = (s) => document.querySelector(s).getBoundingClientRect();
    const row = box('[aria-label="Drills"]');
    const chip = box('[aria-label="Drills"] .chip-active');
    return {
      boardBottom: box(".learn .board").bottom + scrollY,
      chipShown: chip.left >= row.left - 1 && chip.right <= row.right + 1,
      sideways: document.documentElement.scrollWidth > innerWidth,
    };
  });
  if (view.boardBottom > 844) throw new Error(`the board ends at ${Math.round(view.boardBottom)}px, off the first screen`);
  if (!view.chipShown) throw new Error("the current lesson should be scrolled into view in its row");
  if (view.sideways) throw new Error("the page itself must not scroll sideways");
  console.log(`PASS: on a phone the whole board is on the first screen (ends at ${Math.round(view.boardBottom)} of 844px)`);

  await finish(browser, errors, "ALL RULES-COURSE TESTS PASSED");
});
