# Search Drop Split

**Your Google clicks fell by 1,240. Here is where each one went.**

Drop in a Search Console export that compares two periods. Every lost click lands in one of six piles: fewer searches, a lower position, fewer clicks at the same position, and so on. The piles add up to your exact loss, down to the last click.

![The sample is loaded. A bar from 6,900 to 5,660 clicks breaks into six steps, then the queries behind one step are shown](docs/media/demo.gif)

**[Open the tool](https://rehan-decodes.github.io/search-drop-split/)**. There's no signup and no Google login, and your file never leaves the browser.

## Try it in one minute

Press **Try the sample**. It's an invented garden shop, and this is what you get:

| Pile | Clicks |
|---|---|
| Fewer searches, steady position | -390 |
| Fewer impressions, position moved (not proven) | -47 |
| Lower position (too close to call) | -190 |
| Fewer clicks at the same position | -516 |
| Queries that vanished or appeared | -29 |
| Clicks Google does not list | -68 |
| **Sum** | **-1,240** |

So this shop shouldn't start by rewriting pages to win back rankings. Its biggest loss is on searches where it still sits in about the same place.

## Export the right file

| 1. Compare two periods | 2. Download the CSV | 3. Drop the zip |
|---|---|---|
| ![Drawing: the Compare tab of the date filter](docs/media/export-1.png) | ![Drawing: the Export menu with Download CSV](docs/media/export-2.png) | ![Drawing: a zip file in the drop box](docs/media/export-3.png) |
| In Search Console, open Performance, press the date filter and choose Compare. | Press Export at the top right. You get one zip. | Leave it zipped, and don't rename it. |

Use two periods of the same length. Two separate exports work as well, with a warning, because Google cuts each list at 1,000 rows and queries then seem to vanish when they only moved down the list.

## What each pile means

| Pile | What it can mean | What it can't prove |
|---|---|---|
| Fewer searches, steady position | A season, a trend, a query people type less | That demand is the only reason |
| Fewer impressions, position moved | Less demand, worse ranking, or both | Which of the two it was |
| Lower position | Other pages moved above yours | Why Google moved them |
| Fewer clicks at the same position | An AI answer, ads, a new result feature, a weaker title | Which of these it was |
| Queries that vanished or appeared | A search that stopped or started showing you | That it's really gone. It may only be too rare to list |
| Clicks Google does not list | Rare queries, hidden for privacy | Anything. Nobody can split these |

Click a pile and you'll see up to ten queries or pages behind it. Clicks that Google doesn't list have none. Type your brand words to see brand searches apart from the rest. At the end there's a plain text summary to copy into an email or a report.

If a Google ranking update overlaps your dates, the page says "overlaps". It doesn't say "caused by", because the file can't show that.

## How exact is it?

The sum is always exact. A test checks that on 5,000 random sites. **The size of each pile is an estimate**, so I tested it on made-up sites where the true cause is known. These are averages of 50 sites with 300 queries each and 7,830 clicks before:

| What really changed | Total | Demand | Position | Same-position clicks |
|---|---|---|---|---|
| Nothing | -8 | 8 | -18 | 2 |
| 30% less demand | -2,352 | -2,332 | -15 | 4 |
| Every position 3 places lower | -4,806 | 0 | -5,029 | 218 |
| Every position 3 places better | 7,119 | 5 | 8,558 | -1,449 |
| 40% fewer clicks at the same position | -3,135 | 6 | -246 | -2,895 |

The parts can miss the total by a few clicks, because one small pile, impressions with a moved position, isn't in this table. The [full table](docs/method.md) has it. Losses come out close. Gains in position come out about 20% too high, and the difference shows up as a false loss at the same position. When either of those two piles is too small to trust, the page marks it "too close to call".

The formulas, and more of what goes wrong, are in [docs/method.md](docs/method.md).

## Limits

- **Hidden queries.** In the real exports checked for this tool, Google named the query for only 14% to 60% of the clicks. When it's under half, the page says so and suggests splitting by page.
- **Bad dates.** Google reported wrong impressions from 13 May 2025 to 27 April 2026. If a period touches those days, you'll see your clicks and no split. That rules out many year on year comparisons.
- **Small sites.** Under 100 clicks in either period, it stops. A handful of visitors could change every pile.
- **1,000 rows.** Google exports no more than that per list and period.
- **Not here:** the separate export about AI answers, Excel files, and page text in other languages. German and Spanish files can be read.

## Privacy

Your file is read in the browser. It's never sent and never stored. The page makes one outside request, to Google's public list of ranking updates, and a security policy blocks every other address. If that request fails, the page uses the list it came with.

## Run it yourself

You need Node 24.

```bash
git clone https://github.com/rehan-decodes/search-drop-split.git
cd search-drop-split
npm ci
npm run dev
```

`npm test` runs the checks, and `npm run simulate` prints the table above again.

## Credits

[Papa Parse](https://www.papaparse.com) reads the CSV, [fflate](https://github.com/101arrowz/fflate) opens the zip and [uPlot](https://github.com/leeoniya/uPlot) draws the daily chart. All three are MIT. The fonts are Inter and Bricolage Grotesque, under the SIL Open Font License.

This project isn't affiliated with Google.

## License

MIT. Made by [Rehan Ur Rashid](https://rehanurrashid.com). What to do about each pile is on [the project page](https://rehanurrashid.com/open-source/google-traffic-drop/), and the way of working behind it is the [Prove and Undo playbook](https://github.com/rehan-decodes/prove-and-undo).
