import { defineConfig, devices } from "@playwright/test";

// Porta del dev server per i test (E2E_PORT=8090 se la 8080 è occupata da altro).
const PORT = process.env.E2E_PORT ?? "8080";
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 1, // 1 in locale: al primo avvio Vite può ricaricare la pagina mentre ottimizza le dipendenze
  reporter: process.env.CI ? "github" : "list",
  timeout: 60_000,
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: `npm run dev -- --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
