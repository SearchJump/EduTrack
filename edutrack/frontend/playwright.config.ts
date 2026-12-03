import { defineConfig } from "@playwright/test";
import chromium from "@sparticuz/chromium";
const local = process.env.EDUTRACK_CHROMIUM;
export default defineConfig({
  testDir: "./tests/e2e",
  workers: 1,
  fullyParallel: false,
  timeout: 45000,
  expect: { timeout: 12000 },
  retries: 0,
  reporter: [
    ["list"],
    [
      "json",
      {
        outputFile:
          process.env.PLAYWRIGHT_REPORT ||
          "../../docs/edutrack/evidence/playwright.json",
      },
    ],
  ],
  use: {
    baseURL: "http://localhost:8080/Edutrack/",
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: local
      ? {
          executablePath: local,
          args: chromium.args.filter(
            (a) =>
              a !== "--single-process" &&
              !a.includes("disable-web-security") &&
              !a.includes("disable-site-isolation-trials") &&
              !a.includes("IsolateOrigins"),
          ),
        }
      : {},
  },
});
