# Contributing

The most useful report is an export the page couldn't read, or read wrongly. Send the file names and the header row, with invented rows under it. Never send real data.

To run the tests you need Node 24:

```bash
npm ci
npm test
npx playwright install chromium
npm run test:e2e
```

To add a case:

1. For a new file layout, add the header and an invented row to `tests/read.test.ts` and watch it fail.
2. For the maths, add a case to `CASES` in `tests/simulate.ts` and run `npm run simulate`. If the numbers in `docs/method.md` change, change them there too.
3. For a new error in Google's data, add it to `src/data/known-errors.json` with the date you checked.

`npm run artifact` builds `dist-artifact/index.html`, one file with three invented sites for a Claude artifact. It uses the same engine, and the browser tests run on it too.

`npm run updates` refreshes the list of ranking updates that ships with the page.

The piles must always add up to the total exactly. A change that breaks this won't be merged.
