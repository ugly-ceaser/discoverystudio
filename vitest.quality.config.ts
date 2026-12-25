import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** The tests that use real AI and cost money. Only `npm run quality` runs them. */
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["quality/*.quality.ts"],
    testTimeout: 600_000,
    silent: false,
  },
});
