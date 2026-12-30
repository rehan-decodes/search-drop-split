import { defineConfig } from 'vitest/config';

// Added to the built page only: the dev server needs a socket for live reload.
// The one outside address is Google's public list of ranking updates.
const POLICY = [
  "default-src 'self'",
  "connect-src https://status.search.google.com",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

export default defineConfig({
  base: '/search-drop-split/',
  build: { target: 'es2023', assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  plugins: [
    {
      name: 'content-security-policy',
      apply: 'build',
      transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY }, injectTo: 'head-prepend' }],
    },
  ],
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000 },
});
