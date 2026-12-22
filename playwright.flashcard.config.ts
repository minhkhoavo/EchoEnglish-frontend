/// <reference types="node" />
import { defineConfig, devices } from '@playwright/test';

/**
 * Fast config for the flashcard study specs. They mock the API with
 * `page.route`, so no backend or login is needed.
 *
 *   npx playwright test -c playwright.flashcard.config.ts
 *
 * (builds first; with an existing `dist/` start `vite preview --port 4173`
 * yourself and the config will reuse it.)
 */
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /flashcard-.*\.spec\.ts/,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    screenshot: 'only-on-failure',
  },
  projects: [
    // 375x667 touch viewport (iPhone SE width) emulated in Chromium so only
    // one browser needs installing; it checks layout, not WebKit quirks.
    {
      name: 'iphone-se',
      use: { ...devices['Pixel 5'], viewport: { width: 375, height: 667 } },
    },
    { name: 'pixel-5', use: { ...devices['Pixel 5'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    // Tests run against the production build (what actually ships), which
    // also loads far faster than the unbundled dev server.
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 120 * 1000,
  },
});
