# How the split works

Everything here can be run again with `npm test` and `npm run simulate`.

## The file

The layout comes from nine real exports that site owners had published. Six of them were compare exports. None of that data is in this repo. The rows below are invented.

A compare export is a zip with six CSV files: `Queries.csv`, `Pages.csv`, `Countries.csv`, `Devices.csv`, `Search appearance.csv` and `Filters.csv`. The lists have nine columns:

```text
Top queries,Last 28 days Clicks,Previous 28 days Clicks,Last 28 days Impressions,Previous 28 days Impressions,Last 28 days CTR,Previous 28 days CTR,Last 28 days Position,Previous 28 days Position
garden shed ideas,120,210,6000,6100,2%,3.44%,3.2,3.1
```

With your own dates, the headers carry the dates instead:

```text
Top queries,11/30/26 - 12/27/26 Clicks,11/2/26 - 11/29/26 Clicks,...
```

An export of one period has five columns, and adds `Chart.csv` with a row for each day:

```text
Top queries,Clicks,Impressions,CTR,Position
Date,Clicks,Impressions,CTR,Position
```

What to know about these files:

- **There is no total in a compare export.** The daily file is missing. The tool adds up `Devices.csv` instead, because that list includes the clicks of hidden queries.
- **The order of the two periods changes.** With "Last 28 days" the newer period comes first. With your own dates either one can come first, so the tool reads the dates and sorts them. There is a Swap button too.
- **Dates come in the format of the account**, such as `12/27/26` or `27/12/2026`. If the day and month could be either way round, the tool takes the reading where both periods are about the same length. When that doesn't settle it, the page asks you to check the dates.
- **"Last 28 days" has no dates at all.** The tool counts back from the export date, less two days, because Google's data is about two days behind. The page marks those dates as worked out, and you can change them.
- **`Filters.csv` names only the newer period.**
- **A compare export can hold more than 1,000 rows.** It joins the list of each period.
- **Other languages change the names and headers**, not the layout. `Suchanfragen.csv` and `Consultas.csv` are read by their shape. No compare export in another language was found, so that case is only tested with invented files.

## The formulas

For each query, 0 is before and 1 is after. C is clicks, I is impressions, P is position and r is C / I.

1. **Impression part:** `(I1 - I0) x (r0 + r1) / 2`
2. **Rate part:** `(I0 + I1) / 2 x (r1 - r0)`. Parts 1 and 2 always add up to `C1 - C0`.
3. **The site's own curve:** a weighted line through `ln(r) = a + b ln(P)` in the period before, from rows with 50 or more impressions and at least one click. With fewer than 20 such rows, or a slope outside the range `-3` to `-0.3`, the tool uses `b = -1.2` and says so. That number is an assumption.
4. **Position part**, when the position got worse: `(I0 + I1) / 2 x (r0 x (P1 / P0)^b - r0)`. When it got better, the same sum runs from the other side: `(I0 + I1) / 2 x (r1 - r1 x (P0 / P1)^b)`.
5. **Same-position part:** the rate part less the position part.
6. The impression part counts as **demand** only if the position moved by less than 1. Otherwise it is "not proven".
7. A query found in only one period goes to **vanished or appeared**.
8. **Not listed:** the change in the site total less the change in the list.
9. The piles are rounded to whole clicks, so that they still add up to the total.

A row is marked "could be chance" when the change is at most 2 x the square root of `C0 + C1`.

**Worked by hand:** a query went from 100 clicks in 1,000 impressions at position 2, to 40 clicks in 800 at position 4. With `b = -1.2`:

```text
Impressions     -200 x (0.10 + 0.05) / 2       = -15
Rate             900 x (0.05 - 0.10)           = -45
Position         900 x (0.10 x 2^-1.2 - 0.10)  = -50.8
Same position    -45 + 50.8                    =   5.8
Sum              -15 - 50.8 + 5.8              = -60
```

Ten queries from two real exports were also worked out in a separate Python script. All ten matched to four decimals.

## Known answers

Made-up sites with 300 queries, where the cause is known. The click rates fall harder near the top than one straight curve can follow, as a stress test. Averages of 50 sites:

| True change | Clicks before | Total | Demand | Impressions, position moved | Position | Same-position clicks | Worst single leak |
|---|---|---|---|---|---|---|---|
| None | 7,830 | -8 | 8 | 0 | -18 | 2 | 9.4% of the clicks before |
| Demand 30% lower | 7,830 | -2,352 | -2,332 | -9 | -15 | 4 | 8.0% of the clicks before |
| All positions 3 lower | 7,830 | -4,806 | 0 | 5 | -5,029 | 218 | 8.0% of the clicks before |
| All positions 3 better | 7,830 | 7,119 | 5 | 5 | 8,558 | -1,449 | 27.0% of the clicks before |
| Click rate 40% lower, same position | 7,830 | -3,135 | 6 | 0 | -246 | -2,895 | 7.8% of the clicks before |

"Leak" means clicks that landed in the position pile and belong in the same-position pile, or the other way round.

## Known errors

- **Position and same-position clicks leak into each other.** With 1,000 sites for each case, the leak stayed under 7% of the clicks before on 98% of sites where nothing changed, and on 94% where only the click rate fell. That is why a pile under 7% is marked "too close to call". On very small sites, with 60 queries, only 82% stayed under it.
- **Gains are less exact than losses.** When every position improved by three places, the position pile was about 20% too high.
- **One curve for the whole site.** Brand searches get far more clicks at position 1 than others do. The curve is an average of both.
- **An average position hides a lot.** Position 5 can be 3 on phones and 9 on computers.
- **The method shows how, never why.** Nothing in the file is about AI answers, ads, competitors or tracking.

## Two traps

- **Two separate exports.** For a made-up site with 3,000 queries where nothing changed, 226 queries looked lost (-1,240 clicks) and 226 looked new (1,201). They only moved on or off the list of 1,000. The page warns you and suggests a compare export.
- **Wrong impressions.** Google says impressions were wrong from 13 May 2025 to 27 April 2026, and that clicks were right. When impressions were 25% too high before and nothing really changed, the split showed -1,748 for demand and 1,635 for same-position clicks. Both are false. So a period that touches those days gets no split. The list is in `src/data/known-errors.json`, last checked on 30 December 2026.

## Sources

- [Rows, and what "~" and "-" become](https://support.google.com/webmasters/answer/12919797)
- [Hidden queries](https://support.google.com/webmasters/answer/17011259)
- [Google's list of data errors](https://support.google.com/webmasters/answer/6211453)
- [Google's list of ranking updates](https://status.search.google.com/products/rGHU1u87FJnkP6W2GwMi/history)
