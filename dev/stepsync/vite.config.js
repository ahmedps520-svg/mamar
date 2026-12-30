import { defineConfig } from "vite";
import {
  mkdirSync,
  copyFileSync,
  readFileSync,
  writeFileSync,
  readdirSync,
} from "node:fs";
import { createHash } from "node:crypto";

mkdirSync("public/wasm", { recursive: true });
for (const ext of ["js", "wasm"]) {
  const name = "vision_wasm_internal." + ext;
  copyFileSync(
    "node_modules/@mediapipe/tasks-vision/wasm/" + name,
    "public/wasm/" + name,
  );
}
export default defineConfig({
  base: "./",
  plugins: [
    {
      name: "offline-manifest",
      apply: "build",
      closeBundle() {
        const files = readdirSync("dist", {
          recursive: true,
          withFileTypes: true,
        })
          .filter((f) => f.isFile())
          .map((f) => f.parentPath + "/" + f.name);
        const worker = readFileSync("sw.js", "utf8");
        const hash = createHash("sha256").update(worker);
        for (const f of files) hash.update(readFileSync(f));
        const assets = files
          .map((f) => f.slice("dist/".length))
          .filter((f) => f != "sw.js");
        writeFileSync(
          "dist/sw.js",
          worker
            .replace("__VERSION__", hash.digest("hex").slice(0, 12))
            .replace("__FILES__", JSON.stringify(assets)),
        );
      },
    },
  ],
});
