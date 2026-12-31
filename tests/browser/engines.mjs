/**
 * The outside engines, in the real app.
 *
 * tests/engines.test.js checks that the smaller ones understand chess. What
 * only a browser can show is here: that every engine in the menu starts from
 * its own files, answers inside a game you can see, and gets out of the way
 * politely when it can't. Four parts that don't depend on each other, so they
 * run side by side.
 */
import { chromium } from "playwright-core";
import { EXE, APP_URL, sq, play, engineIdle, main } from "./_harness.mjs";

const MENU = ".engine-picker select";
const moves = (page) => page.$$eval(".move-cell", (els) => els.map((e) => e.innerText.trim()).filter(Boolean));
const seen = (page, n) =>
  page.waitForFunction(
    (want) => [...document.querySelectorAll(".move-cell")].filter((e) => e.innerText.trim()).length >= want,
    n,
    { timeout: 90000 }
  );
const strength = (page, level) =>
  page.$eval(
    'input[aria-label^="Engine strength"]',
    (el, v) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    },
    String(level)
  );
const settled = (page) => page.waitForSelector(".engine-loading", { state: "detached", timeout: 90000 });

main(async () => {
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [];
  const visit = async (options = {}) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 1900 }, ...options });
    const page = await context.newPage();
    page.on("pageerror", (e) => {
      // Blocking service workers (so that requests can be intercepted) makes
      // register() resolve to nothing, which no real browser does.
      if (options.serviceWorkers === "block" && /reading 'waiting'/.test(String(e))) return;
      errors.push(String(e));
    });
    page.on("console", (m) => {
      if (m.type() === "error" && !/ERR_|Failed to load resource/.test(m.text())) errors.push(m.text());
    });
    await page.goto(APP_URL, { waitUntil: "networkidle" });
    return { context, page };
  };

  /* --- Every engine plays, as Black and as White --------------------------- */

  const everyEngine = async (which) => {
    const { context, page } = await visit({ serviceWorkers: "block" });
    const all = await page.$$eval(`${MENU} option`, (els) => els.map((e) => [e.value, e.innerText]));
    if (all.length < 8) throw new Error(`only ${all.length} engines in the menu`);
    for (const [id, label] of all.filter(([id], i) => id !== "lab" && which(i))) {
      const name = label.replace(/ \(.*/, "");
      await page.selectOption(MENU, id);
      await settled(page);
      await page.click('button:has-text("New game")');
      for (const [i, level] of [1, 3, 6].entries()) {
        await strength(page, level);
        await play(page, ...[["a2", "a3"], ["h2", "h3"], ["b1", "c3"]][i]);
        await seen(page, 2 * i + 2);
        await engineIdle(page);
      }
      if (await page.$(".engine-note")) {
        throw new Error(`${name}: ${await page.$eval(".engine-note", (e) => e.innerText)}`);
      }
      const why = await page.$eval('[aria-label="Why this move"]', (e) => e.innerText);
      const stats = await page.$eval('[aria-label="Telemetry"]', (e) => e.innerText);
      if (/NaN|undefined|null/.test(why + stats)) throw new Error(`${name}: ${why} ${stats}`);
      if (id === "maia" ? !/%/.test(why) : !why.includes(name)) throw new Error(`${name}: unexpected "${why}"`);
      const game = await moves(page);

      // As White it has to open the game itself.
      await page.click('.side-picker button:has-text("Black")');
      await seen(page, 1);
      await engineIdle(page);
      const status = await page.$eval(".status", (e) => e.innerText);
      if (!/your move/i.test(status)) throw new Error(`${name} opened, then: ${status}`);
      console.log(`PASS: ${name} plays Black (${game.join(" ")}) and opens as White (${(await moves(page))[0]})`);
      await page.click('.side-picker button:has-text("White")');
    }
    await context.close();
  };

  /* --- The app around it: teacher, lessons, clock, credits, memory --------- */

  const aroundIt = async () => {
    const { context, page } = await visit({ serviceWorkers: "block" });
    await page.selectOption(MENU, "lozza");
    await settled(page);
    await page.check('label:has-text("Teacher mode") input');
    await play(page, "e2", "e4");
    await seen(page, 2);
    await page.waitForSelector(".panel-coach .coach-grade", { timeout: 20000 });
    console.log("PASS: the teacher still grades your move when someone else is the opponent");

    await page.reload({ waitUntil: "networkidle" });
    if ((await page.$eval(MENU, (e) => e.value)) !== "lozza") throw new Error("the choice was forgotten");
    await page.click('.mode-tabs button:has-text("Learn")');
    await page.click('[aria-label="Drill categories"] button:has-text("Endgame")');
    await page.locator('[aria-label="Drills"] button').first().click();
    if (!/Lozza/.test(await page.$eval(".learn", (e) => e.innerText))) {
      throw new Error("the lesson doesn't say who you would play");
    }
    await page.click('button:has-text("Play the full game")');
    await page.waitForSelector(".scenario");
    console.log("PASS: the choice is remembered, and lessons play their full games against it");

    await page.click('.mode-tabs button:has-text("Blitz")');
    await page.waitForSelector(".clocks");
    if (!/lozza/i.test(await page.$eval(".clocks", (e) => e.innerText))) throw new Error("the clock isn't named");
    await strength(page, 6);
    await play(page, "e2", "e4");
    await seen(page, 2);
    await page.click('button:has-text("Resign")');
    await page.waitForSelector(".result-card");
    const card = await page.$eval(".result-card", (e) => e.innerText);
    if (!/lozza 9 wins/i.test(card)) throw new Error(`result card: ${card}`);
    console.log("PASS: it plays on a clock, and the clock and the result use its name");

    await page.click('summary:has-text("licences")');
    const links = await page.$$eval(".engine-credits a", (els) => els.map((a) => a.href));
    const licences = links.filter((l) => l.startsWith(APP_URL));
    if (licences.length !== 7) throw new Error(`${licences.length} licence links`);
    for (const url of licences) {
      const res = await page.request.get(url);
      if (res.status() !== 200 || !/text\/plain/.test(res.headers()["content-type"])) {
        throw new Error(`${url} → ${res.status()} ${res.headers()["content-type"]}`);
      }
    }
    console.log("PASS: every engine is credited, and every licence opens");
    await context.close();
  };

  /* --- When it can't play --------------------------------------------------- */

  const whenItCant = async () => {
    const { context, page } = await visit({ serviceWorkers: "block" });
    await page.route("**/tomitankChess.js", (r) => r.abort());
    await page.selectOption(MENU, "tomitank");
    await page.waitForSelector('.engine-note:has-text("Lab engine has taken over")', { timeout: 15000 });
    if ((await page.$eval(MENU, (e) => e.value)) !== "lab") throw new Error("still claims to be tomitank");
    await play(page, "e2", "e4");
    await seen(page, 2);
    console.log("PASS: an engine that won't load is named, and ours takes over");

    // A download that never finishes must not trap you.
    await page.route("**/*.onnx", () => {});
    await page.selectOption(MENU, "maia");
    await page.click('button:has-text("New game")');
    await play(page, "e2", "e4");
    await page.waitForSelector(".engine-loading");
    await page.waitForTimeout(500);
    if ((await moves(page)).length !== 1) throw new Error("something answered for Maia");
    await page.selectOption(MENU, "p4wn");
    await seen(page, 2);
    await engineIdle(page);
    console.log("PASS: you can change your mind while one is downloading, and the new one answers");

    // Leave a game while an engine is thinking: its move must not turn up in
    // the next one.
    await page.selectOption(MENU, "lozza");
    await settled(page);
    await strength(page, 6);
    await play(page, "g1", "f3");
    await page.click('button:has-text("New game")');
    await page.waitForTimeout(2500);
    if ((await moves(page)).length) throw new Error(`an old answer landed: ${await moves(page)}`);
    await play(page, "d2", "d4");
    await seen(page, 2);
    console.log("PASS: an answer to a game you left never lands in the next");
    await context.close();
  };

  /* --- Offline -------------------------------------------------------------- */

  const offline = async () => {
    const { context, page } = await visit();
    await page.waitForFunction(() => navigator.serviceWorker?.ready.then(() => true), null, { timeout: 20000 });
    await page.reload({ waitUntil: "networkidle" });
    if (await page.evaluate(() => caches.has("chess-lab-engines"))) throw new Error("engines cached unasked");
    for (const id of ["maia", "stockfish", "garbochess"]) {
      await page.selectOption(MENU, id);
      await settled(page);
    }
    // The last file is still being put away when the engine starts.
    await page.waitForFunction(async () => {
      const kept = await (await caches.open("chess-lab-engines")).keys();
      return ["onnx", "simd-threaded", "19-lite-single.wasm", "garbochess.js"].every((f) =>
        kept.some((r) => r.url.includes(f))
      );
    }, null, { timeout: 30000 });
    await context.setOffline(true);
    await page.reload({ waitUntil: "load" });
    for (const id of ["maia", "stockfish", "garbochess"]) {
      await page.selectOption(MENU, id);
      await settled(page);
      await page.click('button:has-text("New game")');
      await play(page, "e2", "e4");
      await seen(page, 2);
      if (await page.$(".engine-note")) throw new Error(`${id} could not play offline`);
    }
    console.log("PASS: engines you have used before still play with the network cut");
    await page.selectOption(MENU, "tomitank");
    await page.waitForSelector('.engine-note:has-text("offline")', { timeout: 15000 });
    console.log("PASS: one you haven't is explained instead");
    await context.close();
  };

  await Promise.all([everyEngine((i) => i % 2), everyEngine((i) => i % 2 === 0), aroundIt(), whenItCant()]);
  await offline();
  if (errors.length) throw new Error("console errors: " + errors.join(" | "));
  console.log("\nALL ENGINE TESTS PASSED");
  await browser.close();
});
