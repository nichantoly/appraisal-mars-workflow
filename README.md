# MARS / Regression Adjustment Support (v2.5.3)

Adjustment support for residential sales-comparison grids, pulled from your own MLS export. It prices the lines an appraiser actually adjusts: site (in dollars per square foot of lot), townhouse end unit (when the export marks End vs. Interior), bedrooms, full baths and half baths (above grade), GLA, garage spaces, carport spaces and pool, plus a percent market-conditions (time) line from a quality-adjusted index built on every sale in the export. MARS (multivariate adaptive regression splines, the R `earth` package) finds where each curve bends. Built for litigation work, including divorce assignments with retrospective effective dates.

Two ways to run it. They give the same numbers to the cent:

| | What it is | Use it when |
|---|---|---|
| **Browser** | `docs/index.html`, one self-contained page. The MLS file is read in the browser and never uploaded. It prints a Letter report for the appraisal. | Day-to-day work. Nothing to install. |
| **R** | `R/mars_adjustment_support.R`, the reference script. | You want CSV/JSON outputs on disk, the degree-2 interaction check, or an independent rerun by a reviewer or opposing expert. |

The output is adjustment **support** only. It never produces an indicated value, a reconciled value or an opinion of value. The licensed appraiser selects every final adjustment.

---

## What changed in v2.5.3: Detached / Attached / Condo property-type toggle

* **Property-type selector (`property_type`: `detached`, `attached`, `condo`, or `auto`).** Added a one-click **Detached / Attached (Townhouse) / Condo** toggle in Step 01 (auto-detected when your CSV loads, switchable anytime) so irrelevant fields are never checked, dropped, or weighted:
  * **Detached:** omits `end_unit` completely — stray mislabeled townhouse rows in a detached pull can never trigger `unknown end unit` exclusions or leak into the model.
  * **Attached / Townhouse:** includes `end_unit` (when `Structure Type` marks End vs. Interior) alongside independent `lot_sf`.
  * **Condo:** omits `lot_sf`, `end_unit`, `carport`, `pool`, `levels`, and `fin_bsmt` from cleaning, listing weights (including lumped-basement checks), time index, and MARS model.
* **50% majority threshold in `auto` mode.** Auto-detection now requires at least half of rows to carry End/Interior (for `attached`) or condo structure types (for `condo`), preventing 1–2 mislabeled MLS rows from flipping a whole export.

## What changed in v2.5.2: audit fixes, townhouse end-unit line, and UI/CI parity

* **Townhouse end-unit line (`end_unit`).** Automatically detected from `Structure Type`, `Unit/Building Type`, `Townhouse Type`, or `End Unit` / `end_unit` (End/Corner = 1, Interior/Middle = 0) and priced as its own straight-line feature right after Site when present in the export. Site (`lot_sf`) stays independent so the appraiser can apply either or both where warranted. Single-family detached exports are unaffected.
* **Honest directional status label.** Lines with 60%+ half-sample sign agreement whose 95% half-sample range still includes $0 now read `DIRECTIONAL (RANGE INCLUDES $0)` instead of `SUPPORTED, SIZE VARIABLE`.
* **Defensible bedroom grid-rule wording.** `NOT ADJUSTED` bedroom lines now explain the appraiser's grid rule plainly ("appraiser grid rule (GLA adjusted first; same-direction bedroom not adjusted separately)") instead of claiming GLA "covers it."
* **Bug fixes across JS, R, and the browser UI:**
  * Turning off "Count listings that look off for less" in the browser now disables both the count-distance weight *and* the lumped-basement weight (`lumpedWeight: 1`).
  * Zero/negative `lot_sf` values are no longer treated as valid 0 sf lots; they map to unknown/impossible site size and are excluded with a clear reason.
  * `Basement Type` values like `"Finished"` or `"Walkout - Finished"` now set `fin_bsmt = 1` (without matching `"Unfinished"` / `"Not Finished"`).
  * R script strips UTF-8 BOMs from Excel-saved CSVs and no longer breaks when a manual comp has a blank `mls_id`.
  * Browser Advanced Settings now expose the GLA no-adjust threshold, half-bath ratio, and bedroom grid-rule toggle; comp metadata edits no longer steal input focus; and the demo-market toast points to step 01.
  * Added `scripts/sync_docs.js` (`--check`) to keep `docs/index.html` locked in sync with `web/mars_engine.js` and `web/mars_analysis.js`, plus a GitHub Actions workflow running real R (`earth`) + Node parity and synthetic test gates.

## What changed in v2.5.1: the printed report ends at the sign-off

The browser page's printed report is the summary, time, rates and curves, cross-checks, then the workfile note and the appraiser's sign-off. Nothing prints after the sign-off: the data trail, the reproducibility table and every list of pool sales (listing weights, prices far from the model, repeat sales, excluded sales, the monthly index and the leave-comps-out detail) stay on the page and in its CSV copies. A large export no longer adds dozens of pages. No calculation changed.

## What changed in v2.5: the appraiser's grid rules

| # | v2.5 behavior | Why it matters |
|---|---|---|
| 38 | **A GLA difference of 100 sf or less gets no GLA adjustment** (`gla_no_adjust_sf`, 100). The GLA line reads NOT ADJUSTED with the difference. More than 100 sf apart, GLA is adjusted. | The appraiser's grid rule: a difference that small sits inside the gap between tax-record GLA (from the original plans) and an ANSI measurement. For the model it is a hard line: 100 sf is not adjusted, 101 sf is. |
| 39 | **Bedrooms follow GLA** (`bedroom_gla_rule`). At 100 sf or less, the bedroom line is adjusted whenever the counts differ, either way. More than 100 sf apart, GLA is adjusted first and the bedroom line only when the bedroom difference runs the other way: a bigger comp with fewer bedrooms, or a smaller comp with more. The same way (bigger with more, smaller with fewer), the bedroom line reads NOT ADJUSTED. | A bigger house with an extra bedroom is mostly the same space counted twice: the GLA adjustment already pays for the room. A smaller comp with an extra bedroom has utility the GLA line does not capture, so it gets both lines: up for GLA, down for the bedroom. |
| 40 | **Bath lines are always adjusted on their own**, never dropped because of the bedroom or GLA lines. | Matches the appraiser's grid: a bigger comp short a bedroom and a bath gets the bedroom, bath and GLA lines. |
| 41 | **The rules change grid lines only, never the model.** A NOT ADJUSTED line has no model amount and no range; its grid entry is $0. With `gla_no_adjust_sf: null` every line comes back exactly as v2.4 priced it. | On the demo market and the five synthetic markets, 217 of 238 grid lines are identical to v2.4 to the cent; the other 21 are the lines the rules leave out. |
| 42 | **The printed report drops the grid page, the per-comp line detail appendix and the GLA local validation check.** The grid, with every line's status, stays on the page and in the grid CSV; the per-comp detail stays on the page. | Dropped at the appraiser's request. |

The rules read the comp's GLA and bedroom count as they appear on the grid: the export's GLA (an analysis pull with assessor GLA switched on gives the tax-record figure) or the verified comps.csv row. Total room count plays no part.

## What changed in v2.4: bathrooms and the SUPPORTED label

| # | v2.4 behavior | Why it matters |
|---|---|---|
| 34 | **Bathrooms are one count in the model**: full baths plus half of each half bath (`half_bath_ratio`, 0.5), above grade, as a straight line. The full-bath line is that per-bath rate times the full-bath difference; the half-bath line is half the rate times the half-bath difference. The grid still shows both lines. | A half bath is half a full bath: half the fixtures, and builder option pricing runs about 2 to 1 (a lower-level half bath at $8,000 where a full bath is $16,000). The regression could not separate them: on the 16 test markets v2.3.1 missed the half-bath amount by 57% (median) with ranges 2.4 times the true amount; v2.4 misses by 11% with ranges at 76%. Set `half_bath_ratio` to `null` to price them separately again. |
| 35 | **Room counts are straight lines** (`linear_only`: bedrooms, carports and the bathroom count). Garage keeps its curve. | With only 3 or 4 values, MARS put bends the data could not place: on the demo market 1 to 2 full baths read $0 and 2 to 3 read $20,766 against a true $14,000. Bedrooms: median miss 59% to 29%, and no bedroom or bath line reads $0 on a real difference. A 3rd garage space really is worth less than the 1st, so garage keeps its bends (forced straight, its range held the truth on 9 of 30 lines instead of 29). |
| 36 | **SUPPORTED needs the half-sample range clear of $0**, as well as the same sign in at least 90% of the refits. Otherwise the line reads SUPPORTED, SIZE VARIABLE (60% or more) or UNSTABLE. | v2.3.1 could print SUPPORTED next to a range that ran to $0 (on the 16 test markets: 4 of 12 SUPPORTED full-bath lines, 6 of 9 half-bath lines, 8 of 8 bedroom lines). Now a SUPPORTED line's own range never contains $0. |
| 37 | **Room-count release gate** (`tests/synthetic/bath_lines.js`, run by `run_coverage.sh`): fails if any bedroom or bath line reads $0 on a real difference, if any SUPPORTED line has a range that reaches $0, if the half-bath rate is not the set share of the full-bath rate, or if the full-bath, half-bath or bedroom miss gets worse than v2.4's. v2.3.1 fails it on 11 counts. | Locks the fix in: no later change can bring the bath problem back without the test saying so. |

Unchanged: the time index, cleaning, listing weights and the data SHA-256 still use full and half baths as recorded, so a v2.3.1 rerun and a v2.4 rerun of the same export give the same exclusions, time lines and fingerprint. With `half_bath_ratio: null` and `linear_only: []`, v2.4 reproduces v2.3.1 to the cent on every case tested; only status labels change, and only where the half-sample range reaches $0.

## What changed in v2.3.1: first field run

| # | v2.3.1 behavior | Why it matters |
|---|---|---|
| 30 | **Finished basement (yes or no) is a background control**, next to year built and levels. It is read from Below Grade Finished SQFT or Basement Type and never prints as a grid line. | Basement value no longer leaks into the GLA and room rates, and the appraiser still adjusts basements by room and utility. |
| 31 | **The time index's half-sample refits scale the bend rule to their size**: a bend needs the same share of the sales on each side (10 sales a side at half of the data when the full fit needs 20), the way the MARS refits already rescale the earth recipe. | On a 74-sale export the full fit could keep a bend the halves could never place, so a comp's time line read -10.7% with a range of 0 to +5.7%. |
| 32 | **New review prompts.** A grid amount outside its own half-sample range gets the flag OUTSIDE ITS RANGE. A trend the full data keep but most refits drop gets a warning. The GLA local validation reads NOT INFORMATIVE when its slope is too noisy to confirm or reject anything (its 95% interval includes zero). | Thin data now say so instead of reading as validated. |
| 33 | **The page loads in the order the work is done**: subject and effective date, the comps in the report, then the market file, then the pool and rules. Comps loaded from a Spark CSV are matched to the market file when it arrives, and the page says which ones are not in it. Loudoun County joins the FHFA presets (eleven counties). The report cover and time page are tighter, and the R script now keeps comps in the order listed. | Matches how an appraiser builds the grid. |

## What changed in v2.3: the appraiser's own grid lines

| # | v2.3 behavior | Why it matters |
|---|---|---|
| 22 | **Priced lines are exactly** site ($ per sf of lot), bedrooms, full baths and half baths (all above grade: the MLS total minus the lower-level count), GLA, garage spaces, carport spaces (both per space) and pool, plus time. Basement finished area, fireplaces, decks, patios, porches, concessions and location are gone. | Regression cannot price a deck that could be a $4,000 deck or a $70,000 one, and finished basement area is rarely recorded the same way twice. Those stay with the appraiser (basements by room and utility), and so do concessions. |
| 23 | **Year built and levels are background controls.** They stay in the model and never print as grid lines. | Newer houses or a different style cannot leak into the priced lines. |
| 24 | **Every priced variable gets a number and a range.** MARS still decides where curves bend; a priced variable it leaves out goes back in as a straight line. A line needs at least 10 pool sales that differ from the most common value; with fewer it reads NOT ENOUGH DATA. | The 2 BR versus 3 BR townhouse question gets an answer with an honest range, even where MARS alone would drop bedrooms. |
| 25 | **Listings that deviate from the norm count for less, never dropped.** A bedroom, bath, garage or carport count more than 2 from what is typical for the sale's size (the median count among the nearest 20% of the sales by GLA, at least 30) gets weight 2 divided by the distance. A finished basement whose lower-level rooms are left blank while the main line shows more rooms than typical (rooms put on one line) gets half weight on top. Where MARS looks for bends, far-out counts are pulled in to the edge of the normal band. Every listing that lost weight is listed with the reason. | Realtors count driveway spots as garage spaces and put basement rooms on the main line. A recorded 36-car garage on a 2-car street counts about 6%. |
| 26 | **Prices far from the model count for less too:** Huber weights (1.345 robust SDs) by iteratively reweighted least squares, in the time index and in the adjustment model. The dollar amounts come from the weighted refit. | A dated house or a full renovation the MLS fields do not describe moves the rates less. |
| 27 | **The whole procedure is refit** on each cross-validation fold, each half-sample and the leave-comps-out check, weights included. | The reported out-of-sample fit and ranges describe the procedure actually used. |
| 28 | **Printable report.** Summary, the grid, market conditions with the chart, per-unit rates with the value curves, cross-checks, then the workfile record (workfile note with sign-off lines, data trail, reproducibility, appendices), which can be switched off before printing. | Part one goes into the appraisal as an addendum; the workfile record backs it up. |
| 29 | **Fixes.** Yearly medians use the latest year with sales as the base when the export has no sales yet in the effective date's year. Lot size is read in square feet (acres x 43,560 when only acres are given). A blank full-bath field is unknown, not zero. Zip is never used against a sale. | The median column no longer reads n/a early in a year. |

## What changed in v2.2: time in percent, one export, two pools

v2.1 priced time the way it priced square feet: a dollar slope inside the MARS model. Over a four to six year window that is wrong, because a 2021 comp needs the same percent change whether it sold for $400,000 or $900,000. v2.2 replaces it.

| # | v2.2 behavior | Why it matters |
|---|---|---|
| 13 | **Time is a percent index.** A quality-adjusted log-price model is fit on every clean sale in the export (the market pool): log price on the model features, location and quarter of the year, plus a time curve that may change slope only on a calendar grid (Jan 1 and Jul 1 by default) and only where at least 20 sales sit on each side. Bends are pruned by GCV, so the curve keeps a bend only when the data pay for it. | A bigger pool gives a tighter index. On a real 22406 export, acreage homes and subdivision-lot homes appreciated at the same rate (p = 0.37), while narrowing the pool by lot size made the index noisier (quarterly ranges about 1.7 times wider) and let an unrestricted curve drop 13.8% and then rise 10.0% within ten months. |
| 14 | **Quarter-of-year control.** Spring and winter swings are estimated and reported, not applied. | Without it, a 6-month grid chases the season: up every spring, down every winter. |
| 15 | **One export, two pools.** The similarity ranges you set (GLA, year built, lot size) pick the adjustment pool. Its prices are brought to the effective date with the index, then MARS prices the features on those time-adjusted prices. | No second MLS pull. The 5,000-row export limit is not an issue for a zip-level, one-property-type pull. |
| 16 | **The time line** is the comp's price times the index change from its sale date to the effective date, with its own half-sample range (the whole time fit, bends included, refit on 200 halves of the market pool). | Defensible in percent, and the range says how sure the data are. |
| 17 | **FHFA check.** Pick a county FHFA series (ten DC-area counties built in, from FRED, through 2025) or paste any FRED/FHFA series. It is compared with this index over the same FHFA periods; a comp whose FHFA change falls outside the local half-sample range gets a review flag. Partial periods are not compared. | The national cross-check a reviewer will ask for, on an apples-to-apples basis. |
| 18 | **Your median-to-median method**, side by side: yearly medians of the export as pulled, year-over-year, change to the effective year, and each year's new-construction share. | Shows the reader why the medians move: in the narrowed 22406 pull, new construction was 28% of 2024's sales and 8% of 2026's. |
| 19 | **Leave-comps-out check.** The adjustment model is refit without the report comps; a line their own sales push outside its range is flagged. | Answers "did your comps make their own adjustments?" |
| 20 | **Price screen.** A sale more than 3x above or below what the time model expects for its features, location and date is listed and left out (data error or not a market sale). Switchable. | One $4,995 "sale" in a $780,000 market took the v1.2 example's time model from R-squared 0.97 to 0.17. |
| 21 | **Fixes.** Placeholder tax IDs (NOTAXRECORD, NONE, 0000) no longer tie different houses together as repeat sales. "New construction" is judged against the year each house sold, not the effective date's year. A Bright export without a Status column no longer drops every row. | 26 rows in the 22406 export carried NOTAXRECORD. |

## What changed from v1.2, and why

v1.2 got gross living area roughly right and most other lines wrong. An audit against W. Craytor's earthUI and a test on a real 244-sale Bright MLS export found these causes, all fixed in v2.1:

| # | v1.2 behavior | v2.1 behavior | Why it matters |
|---|---|---|---|
| 1 | Blank MLS fields were median-imputed, and features over 30% blank were dropped | Blanks that mean "none" in the MLS (garage spaces, half baths, fireplaces, carports, basement finish when Basement = No) are read as 0. Nothing is imputed. A truly unknown value excludes the sale and is listed. | On Bright exports a blank garage field means no garage. v1.2 dropped the garage and half-bath variables entirely and invented basement finish. |
| 2 | Effective date defaulted to the latest sale | Effective date is a required input | Retrospective dates (date of separation, filing, trial) are the norm in divorce work. |
| 3 | Prices were always netted of concessions | Gross prices by default. Concessions are deducted only at a market reaction you declare (0 to 1), and the run tests the reaction from the data. | Dollar-for-dollar netting distorts prices where concessions don't move price. |
| 4 | Default `earth` settings, no cross-validation | earthUI's parameter recipe (nk, minspan, endspan, penalty 2, new-variable penalty 0.1, backward pruning) and cross-validation on every run (CVRSq) | Settings scale with the number of sales; CVRSq shows out-of-sample fit. |
| 5 | Location fell back silently | Location is a declared column (zip by default). Thin levels are pooled. If the subject's level is not in the data, location is NOT EXTRACTABLE. | No invented location adjustment. |
| 6 | Total bath count | Above-grade baths (full + 0.5 x half, lower-level baths removed) | Matches the grid's room count. |
| 7 | Line status from the textbook +/-1.96 SE interval | Status from 200 half-sample refits of the whole procedure (knots and variable choice can move) | In tests with known answers the textbook interval held the true amount 56% of the time; the half-sample range held it 94% of the time. |
| 8 | Extrapolation and odd segments not flagged | Flags for comp or subject outside the modeled sales, time gaps over 91 days, knot crossings (with segment math), and segments that run against the normal market direction | The lines a cross-examiner will go after are marked before you sign. |
| 9 | Rare amenities forced into the regression | Fireplace, pool, deck, porch and carport priced from the model residuals (earthUI's residual-contribution method), with t-values | Thin features don't distort the core model. |
| 10 | No repeat-sale, exposure or flip checks | Repeat sales reported. The earlier sale of a property resold within 365 days for 20% or more (likely bought for renovation) is excluded. Sales entered in the MLS on or after closing (no MLS exposure) are excluded. Only resales that closed by the effective date count, so no hindsight enters a retrospective assignment. | In the 244-sale test file, six sales that were flip purchases or off-market entries were sitting in the model as low-price outliers. |
| 11 | Sale age from the contract date only | Closing-date clock by default; contract-date clock optional | Exports are pulled by closing date. On a contract clock the oldest weeks only contain the slow closings, which bent the time curve in testing. The contract clock now drops contracts dated before the first closing in the file. |
| 12 | Seeds documented, RNG not pinned | R's RNG is pinned (Mersenne-Twister, Rejection sampling) and the browser reproduces it draw for draw | The browser and R give identical folds, half-samples, ranges and statuses, and the same data SHA-256. |

---

## Validation

* **Engine.** The JavaScript MARS engine reproduces R `earth` (forward pass, knot search, `leaps` backward pruning) on 71 of 71 test fits: 11 fixed cases, including a 1,488-sale fit on earthUI's demo file, and 60 random configurations. Coefficients agree to within 1e-10, relative.
* **Full workup (v2.5).** On 13 runs, the demo market and five synthetic markets (one with location on and the contract clock, one with a GLA pool range and a 3-month bend grid, one where a half bath is worth less than half a full bath, one thin 160-sale market) each run with the v2.5 defaults and in legacy mode, plus the grid-rules case below, the browser and the R script produce the same exclusions, data SHA-256, listing and price weights, CVRSq, time index, grid rules, run notes word for word, and the same amount, standard errors, half-sample range, status, review flag and leave-comps-out amount on every grid line: 584 grid lines, 29,392 values compared. Legacy mode (`half_bath_ratio: null`, `linear_only: []`, `gla_no_adjust_sf: null`) reproduces v2.3.1 on the same six markets: every amount, standard error, range, flag, run note and output table identical; only status labels moved, from SUPPORTED to SUPPORTED, SIZE VARIABLE, where the half-sample range reached $0 (19 of the lines). (v2.3.1 was also checked against real Bright exports, a 244-sale and a 1,027-sale file from zip 22406, which are not in this repository; v2.4 and v2.5 have not been rerun on those.)
* **Grid rules** (`tests/grid_rules_test.js`, 179 checks). Twelve comps around the demo subject (2,100 sf, 4 bedrooms, 2.1 baths) cover each case: bigger with fewer bedrooms, bigger with more, smaller with more, smaller with fewer, 50 and 80 sf apart, exactly 100 sf, 101 sf, the same GLA, the same bedrooms, two extra bedrooms and a missing GLA. Every GLA and bedroom line reads what the rules say, no bath line is ever touched, and with the rules off every other line keeps the same amount, range, status and flag.
* **Uncertainty, with realtor-style listing errors.** Sixteen synthetic markets (420 sales each, four price paths) built from true above-grade counts, with the errors realtors make mixed into what the listing records: 22% of finished basements leave the lower-level section blank and put those rooms on the main line, 3% of listings add 3 to 8 garage spaces, 1% add 3 bedrooms, 8% of houses are dated and 8% redone, plus REO and short sales and a 10x price typo. On 320 grid lines (v2.4, unchanged in v2.5: these tests score the model with the grid rules off, since the rules only blank lines) the half-sample range held the true amount 308 times (96%); the conditional ±1.96 SE interval 232 times (73%). Every line rated SUPPORTED (253) had the right sign, and 49 of 55 rated SUPPORTED, SIZE VARIABLE. By line: time 48 of 52, site 64 of 64, bedrooms 37 of 37, full baths 34 of 36, half baths 23 of 25, GLA 61 of 64, garage 29 of 30, carport 5 of 5, pool 7 of 7. With the weights switched off the range held the truth 94% of the time and the median miss grew on 6 of the 9 line types. (The synthetic markets give a finished basement no value, so the basement control is pure noise in this test; it cost nothing in coverage.)

* **Room-count lines, v2.3.1 to v2.4** (`tests/synthetic/bath_lines.js`, same 16 markets; miss and range width as a share of the true amount):

  | Line | v2.3.1 median miss | v2.4 median miss | v2.3.1 range width | v2.4 range width | $0 on a real difference (v2.3.1 / v2.4) | SUPPORTED with a range reaching $0 (v2.3.1 / v2.4) |
  |---|---|---|---|---|---|---|
  | Full baths | 24% | 20% | 151% | 76% | 6 / 0 | 4 / 0 |
  | Half baths | 57% | 11% | 243% | 76% | 4 / 0 | 6 / 0 |
  | Bedrooms | 59% | 29% | 197% | 153% | 11 / 0 | 8 / 0 |
  | Garage (curve kept) | 28% | 27% | 160% | 156% | 2 / 3 | 5 / 0 |

  The synthetic markets price a half bath at exactly half a full bath, which is the appraiser's standard this version adopts. In a test market built with a half bath at 29% of a full bath, the pooled count still printed SUPPORTED on every comp and missed the truth on 39 of 91: the 0.5 ratio is a stated appraiser standard, not something the regression proves.

* **Release gates.** Before any change ships: `node tests/compare_r_js.js` matches on every case folder, `tests/synthetic/run_coverage.sh` passes (the room-count gate and the grid-rules test exit 1 on a failure), and a frozen real export reproduces its locked outputs unless the change is meant to move them and says so.

Check it yourself. `examples/` holds the synthetic demo market, its inputs and the R output (`examples/expected_output/`); `examples/truth.json` holds the true values it was built from.

```
Rscript R/mars_adjustment_support.R examples/sales.csv examples/subject.csv examples/comps.txt,examples/comps.csv examples/out examples/cfg.json
node tests/compare_r_js.js examples out
node tests/grid_rules_test.js
tests/synthetic/run_coverage.sh
```

---

## Run it

### Browser

Open `docs/index.html` in a current browser, or host it: GitHub repository Settings, Pages, deploy from branch `main`, folder `/docs`. The page opens empty. Try the demo market (step 03) loads and runs a synthetic demo market; your first file (subject, comps or market) clears it.

1. Subject: enter the effective date, your name and the file number for the report, then load the subject from a Spark CSV or type it in, as of the effective date.
2. Comps: load the comps in your report from a Spark CSV, or type them in. Edited values are treated as verified data for the grid; the model keeps the MLS record. Each comp's record gets the same listing check as the pool sales.
3. Market: load the MLS export (CSV), every closed sale of the property type in the market over the whole window (up to six years is fine). Bright MLS (Spark) columns map automatically; other exports can be mapped by hand. Bedrooms and baths are read above grade (total minus the lower-level count). The page says which of your comps are in the file.
4. Pool and rules: set the similarity ranges for the adjustment pool (GLA, year built, lot size in square feet), check the data rules and weights, and pick the FHFA series (the county is preselected from the export's County column when it is one of the eleven built in).
5. Run. Type your own grid adjustments into the result grid to see which fall inside the model range. **Print report** opens the print dialog with the Letter report (pick Save as PDF); **Save report file** keeps an HTML copy. Copy the grid (Excel or CSV), the workfile note, or the full JSON.

### R

One-time setup: install R, then in R

```
install.packages(c("earth", "MASS", "jsonlite", "digest"))
```

Each run:

```
Rscript R/mars_adjustment_support.R sales.csv subject.csv comps.txt out/ [config.json]
```

Pass `comps.txt,comps.csv` to combine MLS numbers with verified comp rows.

---

## Inputs

**sales.csv**: a raw Bright MLS (Spark) export, or the standard schema:

| Column | Notes |
|---|---|
| `mls_id`, `address`, `tax_id` | Tax ID (else address) identifies repeat sales |
| `sale_price` | Gross closed price |
| `sale_date`, `contract_date`, `list_date` | YYYY-MM-DD (M/D/YYYY also read). `list_date` is the MLS entry date. |
| `gla` | Above-grade finished square feet |
| `beds_ag`, `fb_ag`, `hb_ag` | Bedrooms, full baths and half baths above grade. From a Bright export: Beds, Bathrooms Full and Bathrooms Half minus the Lower Levels Total fields (blank read as 0). |
| `garage`, `carport` | Spaces. Blank in a Bright export means none. |
| `pool` | 1 or 0 (private pool only: "Yes - Personal") |
| `lot_sf` | Lot square feet (Lot Size SqFt, else acres x 43,560; 0 or negative treated as unknown/impossible) |
| `end_unit` | Townhouse end/interior indicator (1 = End/Corner, 0 = Interior/Middle). Auto-detected from Bright's `Structure Type` when present; omitted on detached exports. |
| `year_built`, `levels` | Background controls |
| `fin_bsmt`, `ll_blank` | 1 or 0: finished basement; lower-level room fields all blank. Read from Bright's basement fields. Finished basement is a background control; both feed the listing check. |
| `zip`, `subdivision`, `county` | Kept for the record; county picks the FHFA series. Location is off unless you name a column. |
| `sale_type`, `status`, `arms_length`, `new_construction` | Cleaning |

Older files still load: `ag_baths` is split into full and half baths, and `lot_ac` is converted to square feet. In the standard schema a blank is unknown; enter 0 for none.

**subject.csv**: one row with `effective_date` (required) and the same feature columns, `subject_is_new` (1 keeps new-construction sales).

**comps.txt**: one MLS number per line. **comps.csv**: full rows for comps that are not in the export or that you verified.

**config.json** (optional, any subset):

| Key | Default | Meaning |
|---|---|---|
| `date_basis` | `"close"` | `"close"` or `"contract"` |
| `trim_contract_edge` | `true` | Contract clock only: drop contracts dated before the first closing in the file |
| `exclude_after_effective` | `true` | Only sales closed on or before the effective date |
| `features` | lot_sf, beds_ag, fb_ag, hb_ag, gla, garage, carport, pool | Priced lines, in grid order |
| `controls` | year_built, levels, fin_bsmt | Background controls: in the model, never on the grid |
| `half_bath_ratio` | `0.5` | Bathrooms enter the model as one count, full + ratio x half; the half-bath line is ratio x the full-bath rate. `null` prices full and half baths separately (v2.3) |
| `linear_only` | beds_ag, fb_ag, hb_ag, carport | Straight lines, no bends (the pooled bathroom count is always straight) |
| `gla_no_adjust_sf` | `100` | Grid rule: a GLA difference of this many sf or less is not adjusted. `null` turns the grid rules off |
| `bedroom_gla_rule` | `true` | Grid rule: beyond `gla_no_adjust_sf`, the bedroom line is adjusted only when it runs opposite to GLA |
| `min_vary` | `10` | Pool sales that must differ from the most common value to price a line |
| `count_weight_cut` | `2` | A count more than this from typical for the sale's size gets weight cut/distance |
| `lumped_weight` | `0.5` | Extra weight factor for a finished basement with blank lower-level rooms and more main-line rooms than typical |
| `norm_share`, `norm_min` | `0.2`, `30` | Typical count = median among the nearest 20% of the sales by GLA, at least 30 |
| `huber_k` | `1.345` | Huber weight constant, in robust SDs |
| `clip_for_selection` | `true` | Where MARS looks for bends, far-out counts are pulled in to the edge of the normal band |
| `location`, `location_min_n` | `""`, `5` | Location column (empty = the whole export is one market) and pooling threshold |
| `exclude_sale_types` | REO, BANK OWNED, SHORT SALE, FORECLOSURE, AUCTION | Matched against Sale Type |
| `exclude_flip_purchases`, `flip_days`, `flip_ratio` | `true`, `365`, `1.2` | Likely flip rule |
| `exclude_unexposed` | `true` | Drop sales entered in the MLS on or after closing |
| `time_gap_days` | `91` | Newest sale older than this: time lines flagged |
| `bootstrap` | `200` | Half-sample refits |
| `master_seed` | `20260606` | Seeds CV folds, half-samples and Theil-Sen sampling |
| `penalty`, `newvar_penalty`, `thresh` | `2`, `0.1`, `0.001` | earth settings; nk, minspan, endspan, nfold and ncross follow the earthUI recipe unless set. `penalty` is also the GCV cost per bend in the time index. |
| `pool_ranges` | none | Adjustment pool, e.g. `{"gla": [2200, 3200], "year_built": [1980, null], "lot_sf": [21780, null]}`; `null` is an open end |
| `time_knot_months` | `6` | Calendar grid the time curve may bend on (3, 6 or 12) |
| `time_min_side` | `20` | Sales needed before and after a bend |
| `time_season` | `"auto"` | Quarter-of-year control: `"auto"` (2+ years and 10+ sales in every quarter), `"on"`, `"off"` |
| `time_screen_ratio` | `3` | Price screen (0 = off) |
| `fhfa` | none | `{"label": "...", "csv": "fred_download.csv"}` or `{"label": "...", "values": [{"date": "2025-01-01", "value": 299.78}]}` |
| `leave_comps_out` | `true` | Refit without the report comps and flag lines they move |

Example (the 22406 test run):

```
{"pool_ranges": {"lot_sf": [21780, null], "gla": [2200, 3200]},
 "fhfa": {"label": "FHFA all-transactions HPI, Stafford County, VA (FRED ATNHPIUS51179A)", "csv": "ATNHPIUS51179A.csv"}}
```

## Outputs (R)

`comp_grid.csv` (one row per comp and line, full and half baths as separate lines; a line the grid rules leave out has a blank amount and the status NOT ADJUSTED: amount, conditional and HC1 SEs, half-sample range and sign counts, knot and extrapolation flags, segment math, status, review flag, percent of price for the time line, leave-comps-out amount for the feature lines), `listing_weights.csv` (every sale that counts for less, with its weight and the reason), `time_index.csv` (the index by month, with its half-sample range), `time_years.csv` (yearly medians as pulled, new-construction share, and the index by year), `fhfa_check.csv` (when an FHFA series is given), `comp_influence.csv`, `segments.csv`, `battery.csv` (one bathroom row, per full bath, when bathrooms are pooled), `exclusions.csv` (cleaning exclusions, price-screen exclusions, and sales outside the adjustment-pool ranges, which still feed the time index), `repeat_sales.csv`, `model_data.csv` (with the pooled bathroom count `bath_eq`, each sale's time factor, time-adjusted price, listing weight, price weight and combined weight), `results.json`, `workfile_note.txt`. The browser page shows the same content, copies it to the clipboard and prints it as a report.

## Reading a grid line

* **Time line:** the comp's price times the index change from its sale date to the effective date. A comp sold in a flat stretch gets $0 (NO MODEL DIFFERENCE) with its range still shown. Segment math lists each stretch of the index the comp's period crosses, in percent per month. In the browser grid you can type a percent (8%) or dollars.
* Bath lines: the pooled per-bath rate times the full-bath difference, and half that rate times the half-bath difference. The half-bath line is never estimated on its own.
* **NOT ADJUSTED**: the grid rules leave the line out, and the status says why: a GLA difference of 100 sf or less, or a bedroom difference that runs the same way as a GLA difference of more than 100 sf (appraiser grid rule: GLA adjusted first; same-direction bedroom not adjusted separately). The grid entry is $0; there is no model amount or range to test. Bath lines are never NOT ADJUSTED.
* Feature lines: g(subject) minus g(comp) for that variable on time-adjusted prices, the standard grid direction, per sf of site, per end unit (townhouses), per bedroom, per bath, per sf of GLA, per garage or carport space, per pool. Knot safe: a line that crosses a knot is the sum of its segments, and the segment math is shown.
* **SUPPORTED**: same sign in at least 90% of the half-sample refits and a half-sample range that stays clear of $0. **DIRECTIONAL (RANGE INCLUDES $0)**: at least 60% same sign, or 90%+ with a range that reaches/crosses $0. **UNSTABLE**: under 60%. **NOT ENOUGH DATA**: fewer than 10 pool sales differ from the most common value (subject and comp alike read NO MODEL DIFFERENCE instead). Nothing is filled in.
* **OUTSIDE MODELED DATA RANGE**: the comp or subject sits beyond the modeled sales; the line is an extrapolation. **REVERSED SEGMENT**: a segment runs against the normal market direction (more GLA, site, rooms, garage and so on adding value). **FHFA CHECK**: FHFA's change over the comp's FHFA periods falls outside this index's half-sample range over the same periods. **COMP INFLUENCE**: with the report comps left out of the fit, the line moves outside its range. **OUTSIDE ITS RANGE**: the full-data amount falls outside its own half-sample range; the refits on half the sales do not reproduce it, so treat it as unsupported. A comp whose own listing fails the listing check is named in the run notes and the comp check. The amounts are never changed by a flag.

## Divorce and other retrospective assignments

* Enter the date of value. Sales that closed after it drop out, and the flip rule only uses resales that had closed by that date. The time index, its bends and the FHFA comparison are all built from what was knowable on that date.
* Enter the subject as it was on that date.
* The workfile note records the data rules, the data SHA-256 and the seed. Anyone with the same export can rerun the analysis in the browser or in R and get the same numbers.

## Scope and use language

> Scope and use: statistical analysis supporting the appraiser's adjustment development. Per-unit figures and line amounts are model estimates with stated uncertainty, not confirmed market facts. The appraiser makes all final adjustment selections, within or outside the supported ranges. No indicated, reconciled or opinion-of-value figure is produced. Prepared with reference to USPAP Advisory Opinion 41 (Use of Technology in an Appraisal or Appraisal Review Assignment): the tool cannot comply with USPAP; the appraiser remains responsible for judging whether this output is accurate and relevant to the assignment.

Have your E&O carrier or an appraisal attorney review this block once before adopting it as boilerplate.

## Using an AI assistant

Ask the assistant to run the R script, not to estimate from the data:

```
Run R/mars_adjustment_support.R (v2.5.3) from this repository on my files with the default
settings unless I say otherwise: sales.csv (my MLS export), subject.csv (effective date
and subject features), comps.txt. Do not change the code and do not impute anything.
Report comp_grid.csv line by line with the amount, half-sample range and status, list every
flag and every listing in listing_weights.csv, and include workfile_note.txt.
Never produce an indicated, reconciled or opinion-of-value figure.
```

## Notes for adopters

* Export the whole market for the window; let the similarity ranges narrow the adjustment pool. Keep the pool at 150 or more sales: narrower ranges trade bias for noise. The time index always uses the whole export.
* Never filter sales by price. Filtering on the dependent variable biases every adjustment toward zero. The one exception is the price screen, which only removes sales more than 3x away from what the time model expects (data errors and non-market sales), lists each one, and can be switched off.
* Cleaning is assignment aware: new-construction sales are noise for a 1985 colonial and signal for a 2024 build.
* Year built and levels (story count) stay in the model as background controls because age and stories proxy for cohort and style in many markets. They never print as grid lines.
* Long windows are fine for the time index (several hundred sales over four to six years is a good pool). The FHFA check is only as current as the FHFA series: the built-in county series are annual through 2025.
* The model only sees what the MLS records. Condition, quality, view, finish and basement finish are not in the data; the comp check (residual and CQA rank) shows how far each comp sold above or below the model.
* No tool can be USPAP compliant. That determination is the appraiser's, per assignment.

## Credits

MARS: J. H. Friedman, "Multivariate Adaptive Regression Splines," *Annals of Statistics* 19(1), 1991. The `earth` R package by S. Milborrow, from whose source the JavaScript engine was reimplemented. Parameter recipe, the value-contribution adjustment convention and the CQA rank follow W. Craytor's open-source earthUI.

*MARS / Regression Adjustment Support v2.5.3. MIT License.*
