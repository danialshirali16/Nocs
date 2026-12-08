import path from "node:path"
import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/server/**/*.test.ts"],
    fileParallelism: false,
    globalSetup: ["./tests/server/global-setup.ts"],
    env: {
      FOLIO_DATA_DIR: path.resolve(".test-data"),
      FOLIO_BASE_URL: "http://localhost:3000",
    },
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
  resolve: {
    alias: {
      "@": path.resolve("src"),
    },
  },
})
