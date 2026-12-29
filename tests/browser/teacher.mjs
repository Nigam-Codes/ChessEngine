/**
 * The live teacher, end to end: the blunder check that stops a move, the
 * explanation of what goes wrong when you play it anyway, "Show me on the
 * board", the question before each move, and the engine's own plan.
 *
 * The blunder is 2. Ba6 — the bishop walks to a square two black pieces
 * attack. It hangs whatever the engine replied to 1. e4 with, because the
 * pawn on b7 and the knight on b8 both still guard a6.
 */
import { open, sq, play, centre, engineIdle, finish, main } from "./_harness.mjs";

main(async () => {
  const { browser, page, errors } = await open();

  await page.check('label:has-text("Teacher mode") input');
  await page.check('label:has-text("Blunder check") input');
  console.log("PASS: teacher mode and blunder check switched on");

  await play(page, "e2", "e4");
  await engineIdle(page);

  // The question before the move is drawn from the position, not a script.
  const ask = await page.$eval(".socratic", (el) => el.innerText);
  if (!/Coach asks:/.test(ask) || ask.length < 30) throw new Error(`no position-based question: ${ask}`);
  console.log(`PASS: the coach asks a question about this position — "${ask.replace("Coach asks: ", "")}"`);

  // The engine's own plan, from the line it searched.
  const plan = await page.$eval(".engine-plan", (el) => el.innerText);
  if (plan.replace("Its plan:", "").trim().split(/\s+/).length < 2) {
    throw new Error(`the engine's plan should be a line of moves: ${plan}`);
  }
  console.log(`PASS: "Why this move?" shows the engine's plan — ${plan.trim()}`);

  /* --- The blunder check stops the move ----------------------------------- */

  const before = await page.$$eval(".move-cell", (e) => e.length);
  await play(page, "f1", "a6");
  await page.waitForSelector(".blunder-check", { timeout: 5000 });
  const warning = await page.$eval(".blunder-check", (el) => el.innerText);
  if (!/bishop on a6 can be taken/.test(warning)) throw new Error(`unexpected warning: ${warning}`);
  if (!(await page.$('button[aria-label^="a6,"].threat'))) throw new Error("the square to look at is not marked");
  if ((await page.$$eval(".move-cell", (e) => e.length)) !== before) throw new Error("the move was played anyway");
  console.log("PASS: the blunder check stops Ba6, says why, and marks a6");

  await page.click('.blunder-check button:has-text("Let me look again")');
  await page.waitForSelector(".blunder-check", { state: "detached", timeout: 3000 });
  if (!/white b/.test(await page.$eval(sq("f1"), (el) => el.getAttribute("aria-label")))) {
    throw new Error("looking again should leave the bishop on f1");
  }
  console.log("PASS: “Let me look again” takes it back before it happens");

  /* --- Play it anyway: the coach explains what goes wrong ------------------ */

  await play(page, "f1", "a6");
  await page.waitForSelector(".blunder-check", { timeout: 5000 });
  await page.click('.blunder-check button:has-text("Play it anyway")');
  await page.waitForSelector(".coach-why", { timeout: 60000 });
  await engineIdle(page);
  const why = await page.$eval(".coach-why", (el) => el.innerText);
  if (!/What goes wrong/.test(why)) throw new Error(`no explanation: ${why}`);
  if (!/takes your bishop on a6/.test(why)) throw new Error(`the punishment is not named: ${why}`);
  if (!/you lose a bishop/.test(why)) throw new Error(`the cost is not counted: ${why}`);
  const badge = await page.$eval(".coach-grade .badge", (el) => el.innerText.trim());
  if (!/blunder|mistake/i.test(badge)) throw new Error(`hanging a bishop graded "${badge}"`);
  console.log(`PASS: graded "${badge}" and explained — ${why.split("\n")[0].replace("What goes wrong: ", "")}`);

  /* --- Show me on the board ------------------------------------------------- */

  await page.click('.coach-why button:has-text("Show me on the board")');
  await page.waitForSelector(".board.history", { timeout: 5000 });
  const onA6 = await page.$eval(sq("a6"), (el) => el.getAttribute("aria-label"));
  if (!/white b/.test(onA6)) throw new Error(`the board should show the position right after Ba6, got a6 = ${onA6}`);
  const numbered = await page.$$eval(".board .arrow-numbered text", (els) => els.map((e) => e.textContent));
  if (!numbered.includes("1")) throw new Error("the expected line should be drawn as numbered arrows");
  console.log(`PASS: "Show me" rewinds to the moment after the mistake and numbers the line (${numbered.join(", ")})`);

  const legend = await page.$eval(".arrow-legend", (el) => el.innerText).catch(() => "");
  if (legend && /threat against you/.test(legend)) {
    throw new Error("the legend still describes live arrows while showing an explanation");
  }

  await page.keyboard.press("End");
  await page.waitForFunction(() => !document.querySelector(".board.history"), null, { timeout: 5000 });
  if (await page.$(".board .arrow-numbered")) throw new Error("the explanation's arrows outlived it");
  console.log("PASS: back at the live position, the explanation's arrows are gone");

  /* --- The preference is remembered --------------------------------------------*/

  await page.reload({ waitUntil: "networkidle" });
  await page.check('label:has-text("Teacher mode") input');
  if (!(await page.isChecked('label:has-text("Blunder check") input'))) {
    throw new Error("blunder check should be remembered");
  }
  console.log("PASS: blunder check is remembered across a reload");

  /* --- A move that isn't allowed gets the rule, not silence --------------------- */

  const note = () => page.$eval(".rule-note", (el) => el.innerText).catch(() => null);
  const expectNote = async (what, pattern) => {
    const text = await note();
    if (!text || !pattern.test(text)) throw new Error(`${what}: expected ${pattern}, got ${text}`);
    return text;
  };
  const drag = async (from, to) => {
    const [fx, fy] = await centre(page, from);
    const [tx, ty] = await centre(page, to);
    await page.mouse.move(fx, fy);
    await page.mouse.down();
    await page.mouse.move(fx + 8, fy - 8, { steps: 2 });
    await page.mouse.move(tx, ty, { steps: 5 });
    await page.mouse.up();
  };

  const [, topBefore] = await centre(page, "a1");
  await page.click(sq("a1"));
  await expectNote("a boxed-in rook", /Not allowed\. This rook is boxed in by your own pieces\./);
  const [, topAfter] = await centre(page, "a1");
  if (Math.abs(topBefore - topAfter) > 0.5) throw new Error("the message must not move the board");
  await page.click(sq("g1"));
  if (await note()) throw new Error("picking a piece that can move should clear the message");
  await page.click(sq("g4"));
  const shape = await expectNote("a knight moving straight", /A knight moves in an L/);
  console.log(`PASS: an illegal click names the rule, without moving the board — “${shape}”`);

  await drag("e2", "e5");
  await expectNote("a pawn dragged too far", /A pawn/);
  await drag("e1", "h1");
  const castle = await expectNote("the king dropped on its rook", /can't castle yet: the bishop on f1 is in the way/);
  console.log(`PASS: dragging counts too, and king onto rook is read as castling — “${castle}”`);

  await play(page, "e2", "e4");
  if (await note()) throw new Error("a legal move should clear the message");
  await engineIdle(page);

  await page.uncheck('label:has-text("Teacher mode") input');
  await page.click(sq("a1"));
  if (await note()) throw new Error("without Teacher mode, nothing should be explained");
  // Left on, Teacher mode must still stay out of a two-player game.
  await page.check('label:has-text("Teacher mode") input');
  await page.click('.mode-tabs button:has-text("2 Players")');
  await page.waitForSelector('label:has-text("Auto-flip")');
  await page.click(sq("a1"));
  if (await note()) throw new Error("two-player games are coached after the game, not during it");
  console.log("PASS: silent without Teacher mode, and in two-player games");

  await finish(browser, errors, "ALL TEACHER TESTS PASSED");
});
