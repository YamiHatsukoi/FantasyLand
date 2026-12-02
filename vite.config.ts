import { defineConfig } from "vitest/config";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// phiên bản kho atlas nhân vật = băm bộ dựng (chargen.js): sửa bộ dựng là kho cũ tự bỏ
const atlasVer = createHash("sha1").update(readFileSync(new URL("./src/tactics/hd2d/chargen.js", import.meta.url))).digest("hex").slice(0, 12);

export default defineConfig({
  define: { __ATLAS_VER__: JSON.stringify(atlasVer) },
  // Relative base so the build works under https://<user>.github.io/<repo>/
  base: "./",
  build: { target: "es2020", chunkSizeWarningLimit: 1500 },
  // some tests generate all 100 floors or play whole arena matches: CI runners are slower
  test: { testTimeout: 60_000 },
});
