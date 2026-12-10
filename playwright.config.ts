import { defineConfig, devices } from "@playwright/test"

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: "http://localhost:3100",
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command:
      "NOCS_DATA_DIR=.e2e-data pnpm exec tsx scripts/ops/seed.ts --reset && NOCS_DATA_DIR=.e2e-data NOCS_BASE_URL=http://localhost:3100 NOCS_ALLOWED_ORIGINS=http://localhost:3100 NOCS_ALLOWED_HOSTS=localhost:3100 pnpm dev --port 3100",
    url: "http://localhost:3100/api/health",
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: "pipe",
    stderr: "pipe",
  },
})
