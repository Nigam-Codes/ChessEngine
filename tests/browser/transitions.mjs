/**
 * Move transitions: stepping through a game animates, the engine waits for
 * your move to land, captures fade, promotions morph, check glows, and the
 * move list scrolls to keep up.
 *
 * The slide's first frame lasts two animation frames, so where a test needs
 * to see it, it triggers the step and reads the DOM inside the page as soon
 * as React has rendered, rather than polling from outside.
 */
import { open, sq, play, engineIdle, finish, main } from "./_harness.mjs";
import {
  initialBoard, initialContext, legalMoves, applyMove, nextContext, getGameStatus, WHITE, BLACK,
} from "../../src/engine.js";

/** Press a key and return the inline transform of the piece on `square` at the slide's first frame. */
const stepAndRead = (page, key, square) =>
  page.evaluate(
    async ([k, s]) => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
      const piece = document.querySelector(`button[aria-label^="${s},"] .piece:not(.capture-ghost)`);
      return piece ? piece.style.transform : null;
    },
    [key, square]
  );

const hotseat = async (page) => {
  await page.click('.mode-tabs button:has-text("2 Players")');
  await page.waitForSelector('label:has-text("Auto-flip")');
  await page.uncheck('label:has-text("Auto-flip") input');
};

main(async () => {
  const { browser, page, errors } = await open();

  /* --- The engine waits for your move to land ------------------------------ */

  await page.$eval('input[aria-label^="Engine strength"]', (el) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(el, "1");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForFunction(() => /depth 1/.test(document.querySelector(".strength").innerText));
  const timing = await page.evaluate(async () => {
    const cells = () => document.querySelectorAll(".move-cell").length;
    const at = (n) =>
      new Promise((resolve) => {
        const tick = () => (cells() >= n ? resolve(performance.now()) : requestAnimationFrame(tick));
        tick();
      });
    document.querySelector('button[aria-label^="e2,"]').click();
    await new Promise((r) => setTimeout(r, 20));
    document.querySelector('button[aria-label^="e4,"]').click();
    const mine = await at(1);
    const thinkingDuringPause = /thinking/i.test(document.querySelector(".status").innerText);
    const theirs = await at(2);
    return { gap: theirs - mine, thinkingDuringPause };
  });
  if (timing.gap < 300) throw new Error(`the engine replied ${timing.gap.toFixed(0)} ms after your move — no pause`);
  if (!timing.thinkingDuringPause) throw new Error("the status should say the engine is thinking during the pause");
  console.log(`PASS: at depth 1 the reply still waits for your move to land (${timing.gap.toFixed(0)} ms)`);
  await engineIdle(page);

  /* --- A new game during the pause: the old reply never lands -------------- */

  await page.evaluate(async () => {
    document.querySelector('button[aria-label^="d2,"]').click();
    await new Promise((r) => setTimeout(r, 20));
    document.querySelector('button[aria-label^="d4,"]').click();
  });
  await page.waitForTimeout(80); // inside the pause
  await page.click('button:has-text("New game")');
  await page.waitForTimeout(700); // longer than the pause
  const leftovers = await page.$$eval(".move-cell", (e) => e.length);
  if (leftovers !== 0) throw new Error(`a reply from the abandoned game landed (${leftovers} moves)`);
  console.log("PASS: a new game during the pause cancels the old game's reply");

  /* --- Stepping through the game slides the pieces ------------------------- */

  await hotseat(page);
  for (const [f, t] of [["e2", "e4"], ["e7", "e5"], ["g1", "f3"]]) await play(page, f, t);
  const back = await stepAndRead(page, "ArrowLeft", "g1");
  if (!/translate/.test(back || "")) throw new Error(`stepping back should slide the knight home, got "${back}"`);
  const forward = await stepAndRead(page, "ArrowRight", "f3");
  if (!/translate/.test(forward || "")) throw new Error(`stepping forward should slide it out, got "${forward}"`);
  // A jump of several moves is not a move: it simply appears.
  const jump = await stepAndRead(page, "Home", "e2");
  if (jump && /translate/.test(jump)) throw new Error("a multi-move jump should not animate");
  console.log("PASS: ← and → slide the piece back and forth; Home jumps without animating");
  await page.keyboard.press("End");

  /* --- Captures fade, check glows ------------------------------------------ */

  await page.click('.mode-tabs button:has-text("Play")');
  await hotseat(page);
  await play(page, "e2", "e4");
  await play(page, "f7", "f5");
  await play(page, "e4", "f5"); // exf5
  const ghost = await page.$eval(sq("f5"), (el) => {
    const g = el.querySelector(".capture-ghost");
    return g ? g.className + "|" + g.textContent : null;
  });
  if (!ghost || !/black-piece/.test(ghost)) throw new Error(`the captured pawn should fade on f5, got ${ghost}`);
  console.log("PASS: the captured pawn fades out under the piece that took it");

  await play(page, "a7", "a6");
  await play(page, "d1", "h5"); // Qh5+ — the f-pawn has gone, so the diagonal is open
  await page.waitForSelector('button[aria-label^="e8,"].in-check', { timeout: 3000 });
  console.log("PASS: the king in check glows");
  await play(page, "g7", "g6"); // …g6 blocks
  await page.waitForFunction(() => !document.querySelector(".square.in-check"), null, { timeout: 3000 });
  console.log("PASS: the glow goes when the check is answered");

  /* --- A promotion: the pawn slides, then becomes a queen -------------------- */

  await page.click('.mode-tabs button:has-text("Play")');
  await hotseat(page);
  for (const [f, t] of [
    ["b2", "b4"], ["a7", "a5"], ["b4", "a5"], ["h7", "h6"],
    ["a5", "a6"], ["h6", "h5"], ["a6", "a7"], ["h5", "h4"],
  ]) await play(page, f, t);
  await play(page, "a7", "b8");
  await page.waitForSelector(".promo-picker");
  const glyphs = await page.evaluate(async () => {
    document.querySelector('.promo-option[aria-label*="Queen"]').click();
    await Promise.resolve();
    await Promise.resolve();
    // Not the fading capture-ghost: b8 held a knight, and it is fading out too.
    const read = () =>
      document.querySelector('button[aria-label^="b8,"] .piece:not(.capture-ghost)')?.textContent;
    const during = read();
    await new Promise((r) => setTimeout(r, 400));
    const popped = !!document.querySelector('button[aria-label^="b8,"] .promote-pop');
    return { during, after: read(), popped };
  });
  if (glyphs.during !== "♟︎") throw new Error(`a promoting pawn should slide as a pawn, showed ${glyphs.during}`);
  if (glyphs.after !== "♛︎" || !glyphs.popped) throw new Error(`…then become a queen, showed ${glyphs.after}`);
  console.log("PASS: the promoting pawn slides as a pawn, then pops into a queen");

  /* --- A long game: the move list scrolls itself --------------------------- */

  // Thirty legal plies, chosen by the app's own engine code — the first legal
  // move each turn that is not a capture, so the game stays long.
  let b = initialBoard();
  let c = initialContext();
  let side = WHITE;
  const line = [];
  for (let i = 0; i < 30; i++) {
    const moves = legalMoves(b, side, c).filter((m) => !m.captured && !m.castle && !m.promotion);
    const m = moves[(i * 7) % moves.length];
    const name = (r, cc) => "abcdefgh"[cc] + (8 - r);
    line.push([name(m.fromR, m.fromC), name(m.toR, m.toC)]);
    b = applyMove(b, m);
    c = nextContext(c, m);
    side = side === WHITE ? BLACK : WHITE;
    if (getGameStatus(b, side, c) !== "playing" && getGameStatus(b, side, c) !== "check") break;
  }
  await page.click('.mode-tabs button:has-text("Play")');
  await hotseat(page);
  for (const [f, t] of line) await play(page, f, t);
  const inView = () =>
    page.evaluate(() => {
      const box = document.querySelector(".move-scroll");
      const cell = box.querySelector(".move-cell-current");
      const b = box.getBoundingClientRect();
      const r = cell.getBoundingClientRect();
      return { scrolls: box.scrollHeight > box.clientHeight, visible: r.top >= b.top - 1 && r.bottom <= b.bottom + 1 };
    });
  let view = await inView();
  if (!view.scrolls) throw new Error("a long game's move list should scroll rather than grow");
  if (!view.visible) throw new Error("the latest move should be in view");
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(100);
  view = await inView();
  if (!view.visible) throw new Error("stepping back to the start should scroll the list to it");
  console.log(`PASS: the move list scrolls itself and keeps the current move in view (${line.length} plies)`);

  /* --- Reduced motion: nothing slides ---------------------------------------- */

  await page.emulateMedia({ reducedMotion: "reduce" });
  const still = await stepAndRead(page, "ArrowRight", line[1][1]);
  if (still && /translate/.test(still)) throw new Error("with reduced motion, stepping should not animate");
  console.log("PASS: with reduced motion, nothing slides");

  await finish(browser, errors, "ALL TRANSITION TESTS PASSED");
});
