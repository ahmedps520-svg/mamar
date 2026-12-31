import { defineConfig } from "vite";
import {
  copyFileSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { join, relative } from "node:path";
import { createHash } from "node:crypto";

let dist;
export default defineConfig({
  base: "./",
  build: {
    assetsInlineLimit: 0,
    // The song list alone is larger than the usual warning allows.
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        assetFileNames: ({ originalFileNames: [from] = [] }) =>
          from?.startsWith("media/")
            ? "media/[name]-[hash][extname]"
            : "assets/[name]-[hash][extname]",
      },
    },
  },
  plugins: [
    {
      name: "offline-manifest",
      apply: "build",
      configResolved(config) {
        dist = config.build.outDir + "/";
      },
      closeBundle() {
        // The App Store app brings its files along and needs none of this.
        if (process.env.VITE_APP) {
          for (const name of ["manifest.webmanifest", "drive.mp3"])
            rmSync(dist + name);
          return;
        }
        // A direct entry point that older offline builds have not cached.
        for (const name of ["play", "camera", "remix"])
          copyFileSync(dist + "index.html", dist + name + ".html");
        const names = readdirSync(dist, {
          recursive: true,
          withFileTypes: true,
        })
          .filter((f) => f.isFile())
          .map((f) => relative(dist, join(f.parentPath, f.name)))
          .filter((f) => f !== "sw.js")
          .sort();
        // Songs and backgrounds are saved the first time they are used. Their
        // names already carry a fingerprint.
        const later = names.filter((f) => f.startsWith("media/"));
        const files = names.filter((f) => !f.startsWith("media/"));
        const worker = readFileSync("sw.js", "utf8");
        const hash = createHash("sha256").update(worker);
        for (const f of files) hash.update(readFileSync(dist + f));
        writeFileSync(
          dist + "sw.js",
          worker
            .replace("__VERSION__", hash.digest("hex").slice(0, 12))
            .replace("__FILES__", JSON.stringify(files))
            .replace("__MEDIA__", JSON.stringify(later)),
        );
      },
    },
  ],
});
