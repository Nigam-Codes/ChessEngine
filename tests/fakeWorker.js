/**
 * Runs an outside engine's real file in Node, in a thread of its own, behind
 * the same interface as a browser's Worker. Shared by the engine tests.
 */
import { Worker } from "node:worker_threads";
import { fileURLToPath } from "node:url";

/**
 * `folder` and `script` as under public/engines/. The thread gets the few
 * browser globals these scripts expect. `process` is hidden because some of
 * them take it to mean Node, and would talk to the terminal instead of to us.
 */
export function fakeWorker(folder, script) {
  const dir = fileURLToPath(new URL(`../public/engines/${folder}/`, import.meta.url));
  const thread = new Worker(
    `const { parentPort } = require("node:worker_threads");
     const { runInThisContext } = require("node:vm");
     const { readFileSync } = require("node:fs");
     const dir = ${JSON.stringify(dir)};
     globalThis.self = globalThis;
     globalThis.WorkerGlobalScope = class {};
     globalThis.process = undefined;
     globalThis.console = { log() {}, error() {}, warn() {} };
     globalThis.onmessage = null;
     globalThis.location = { hash: "", href: "http://engine/" + ${JSON.stringify(script)}, origin: "http://engine", pathname: "/" + ${JSON.stringify(script)} };
     globalThis.fetch = async (url) =>
       new Response(readFileSync(dir + String(url).split("/").pop()), { headers: { "Content-Type": "application/wasm" } });
     globalThis.postMessage = (data) => parentPort.postMessage(data);
     globalThis.importScripts = (...files) =>
       files.forEach((f) => runInThisContext(readFileSync(dir + f, "utf8"), f));
     importScripts(${JSON.stringify(script)});
     parentPort.on("message", (data) => globalThis.onmessage({ data }));`,
    { eval: true }
  );
  const outside = {
    postMessage: (data) => thread.postMessage(data),
    terminate: () => thread.terminate(),
  };
  thread.on("message", (data) => outside.onmessage?.({ data }));
  thread.on("error", (error) => outside.onerror?.({ message: String(error) }));
  return outside;
}
