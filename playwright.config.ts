import { defineConfig } from '@playwright/test';

const url = 'http://localhost:4329/search-drop-split/';
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 40_000,
  use: { baseURL: url },
  webServer: { command: 'npx vite preview --port 4329 --strictPort', url },
});
