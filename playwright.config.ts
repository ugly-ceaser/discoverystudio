import { loadEnvConfig } from "@next/env";
import { defineConfig, devices } from "@playwright/test";

loadEnvConfig(process.cwd());

const port = 3100;

// Runs against the production build: `npm run build` first.
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 4,
  // All clients share one server here, and making a PDF keeps it busy for a moment.
  expect: { timeout: 10_000 },
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: `http://localhost:${port}`, channel: "chrome" },
  projects: [
    {
      name: "desktop",
      testIgnore: "price.spec.ts",
      use: { ...devices["Desktop Chrome"], channel: "chrome" },
    },
    {
      name: "mobile",
      testIgnore: "price.spec.ts",
      use: { ...devices["Pixel 7"], channel: "chrome" },
    },
    // The price is the same for everybody, so it only changes when nobody else is paying.
    // By itself: `npx playwright test --project price --no-deps`.
    {
      name: "price",
      testMatch: "price.spec.ts",
      dependencies: ["desktop", "mobile"],
      use: { ...devices["Desktop Chrome"], channel: "chrome" },
    },
  ],
  webServer: [
    {
      command: `node tests/e2e/fake-openai.mjs ${port + 1}`,
      url: `http://127.0.0.1:${port + 1}`,
      reuseExistingServer: false,
    },
    {
      command: `node tests/e2e/fake-paystack.mjs ${port + 2} http://localhost:${port}`,
      url: `http://127.0.0.1:${port + 2}`,
      reuseExistingServer: false,
    },
    {
      command: `npm run start -- --port ${port}`,
      url: `http://localhost:${port}`,
      reuseExistingServer: false,
      // These win over .env.local, so tests never reach the real OpenAI or Paystack.
      env: {
        ADMIN_EMAILS:
          "e2e-admin-desktop@example.com, E2E-admin-mobile@example.com, e2e-admin-price@example.com",
        CRON_SECRET: "e2e-cron",
        OPENAI_API_KEY: "test",
        OPENAI_BASE_URL: `http://127.0.0.1:${port + 1}/v1`,
        PAYSTACK_SECRET_KEY: "sk_test_e2e",
        PAYSTACK_WEBHOOK_SECRET: "whsec_e2e",
        PAYSTACK_BASE_URL: `http://127.0.0.1:${port + 2}`,
        RATES_URL: `http://127.0.0.1:${port + 2}/rates`,
      },
    },
  ],
});
