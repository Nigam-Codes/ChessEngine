import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, relative } from "node:path";

/** Every file under public/, as paths relative to the site root. */
function publicFiles(dir = "public", root = dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? publicFiles(full, root) : [relative(root, full)];
  });
}

/**
 * The outside engines (src/engines/catalog.js): tens of megabytes that most
 * visitors never use, so they are not part of installing the app. The service
 * worker keeps each one the first time it is chosen instead.
 */
const isEngineFile = (f) =>
  (f.startsWith("engines/") && !f.endsWith("/adapter.js")) ||
  /\.(onnx|wasm)$/.test(f) ||
  /\/(maiaWorker-|ort\.)/.test(f);

/**
 * Emit sw.js with the exact list of files this build produced, and a version
 * derived from them. Done here rather than with a plugin dependency because it
 * is thirty lines and the app otherwise has almost none.
 */
function serviceWorker() {
  return {
    name: "chess-lab-service-worker",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
      const files = [
        "./",
        ...Object.keys(bundle).filter((f) => !f.endsWith(".map")),
        ...publicFiles(),
      ];
      const all = [...new Set(files)].sort();
      const unique = all.filter((f) => !isEngineFile(f));
      const engines = all.filter(isEngineFile);
      // Built asset names carry content hashes, so their names are enough to
      // give every distinct build its own cache. Public files keep their
      // names, so for those the contents count.
      const hash = createHash("sha256").update(unique.join("\n"));
      for (const f of publicFiles().sort()) {
        if (!isEngineFile(f)) hash.update(readFileSync(join("public", f)));
      }
      const version = hash.digest("hex").slice(0, 12);
      const source = readFileSync("pwa/service-worker.js", "utf8")
        .replace('"__VERSION__"', JSON.stringify(version))
        .replace("__PRECACHE__", JSON.stringify(unique))
        .replace("__ENGINE_FILES__", JSON.stringify(engines));
      this.emitFile({ type: "asset", fileName: "sw.js", source });
    },
  };
}

// base: "./" makes asset URLs relative, so the build works when served from
// a GitHub Pages project site (https://user.github.io/repo/) and from inside
// the native app's web view alike.
export default defineConfig({
  base: "./",
  plugins: [react(), serviceWorker()],
  worker: { format: "es" },
  resolve: {
    // Maia runs on the plain WebAssembly build of ONNX Runtime. The default
    // one also carries WebGPU support, and is twice the download.
    alias: [{ find: /^onnxruntime-web$/, replacement: "onnxruntime-web/wasm" }],
  },
});
