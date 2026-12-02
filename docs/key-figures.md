# Key figures — definitions

The calculation engine implements exactly these definitions. Change this document and the code in the same commit. Field names are the register's own; names marked *OCR* come from the Brreg-generated section of the filed document and are **provisional until confirmed against a real filing**.

## General rules

**Same basis for subject and peers.** A key figure's *comparison* — median, favourable quartile, percentile and any kroner amount — is shown only if the figure can be computed for the subject and for at least the minimum group size of peers, 10, from the same source. The count is taken per key figure, after companies with an undefined value are left out. A figure the subject has from OCR and the peers do not gets no comparison. The subject's own value is still shown, with the count of comparable values and the reason the comparison is absent: withholding a comparison is not the same as withholding the company's own figure.

**Same year.** The benchmark year is the subject's latest filed year. Peers use the same year; a peer without it is excluded. Only calendar-year filings pass the comparability filter. User-entered current-year figures are compared against the peers' latest filed year, with the difference in periods stated.

**Partial periods are never scaled.** Owner-entered year-to-date figures are used for the period they cover and are never annualised, so they yield ratios only and no kroner amount — a kroner translation needs a twelve-month revenue base. The primary comparison is the company's own same period in the previous year, entered by the owner, so that seasonality largely cancels; the company's last filed full year and the peer distribution are context only, labelled as whole years rather than the same period. No adjustment is made for seasonality or any other external factor.

**Closing balances.** Balance sheet items are taken at year end, not averaged. The key figures API gives only the latest year, so an average would not be available for every peer.

**Undefined is not zero.** If a denominator is zero or negative, or a component is missing and cannot be derived from its stated total, the key figure is undefined for that company. The company is left out of that figure's distribution, and the number left out is shown. A missing component is checked before the denominator's sign.

**Why a document figure is absent (Story 2.9).** Every figure is a value or an absence with exactly one reason: undefined (its cause: denominator not positive, component missing, or a line not read safely); below the floor; not in this dataset; failed reconciliation; not reconciled; refused; document missing; not read in v1. For the twelve document figures (2–11, 14 and cash share) the reason follows from the company's document basis, decided in `src/engine/document-inputs.ts` in this order: the orgnr not on the loaded manifest's list of orgnrs with document figures → not in this dataset (never inferred from a missing row); a filing year outside 2021–2025, the years step 1 fetches → not read in v1; no stored document → document missing (the only reason decided from a missing row); a paper filing → not read in v1; a document refused at reading → refused; otherwise the current column's status (failed reconciliation, not reconciled, or read). Figures 7 and 8 are not read in v1 on every basis (see *Productivity*). A peer whose filing failed is left out of the document figures' distributions only and still counts for the three API figures; a subject whose own filing failed keeps the full comparison of the API figures and the driftsmargin kroner (FR-71).

**A current asset line above its API subtotal is not used.** A current-year `kundefordringer` or `bankinnskudd` read from the filed document that exceeds the key-figures API's `sumOmloepsmidler` of the same filing by more than the between-sources rule, max(5 kr, 0.001 % of the subtotal), as step 1 compares a document figure with the API (`docs/data-sources-brreg.md`, "Reconciliation") cannot be right together with that subtotal — a part does not exceed its sum, so the figure or the subtotal is wrong — and is absent with the reason *exceeds the API subtotal* (`exceeds_api_subtotal`; Story 2.5c, R3, `guardCurrentAssets` in `src/engine/document-inputs.ts`). A figure that reads it, such as receivable days (9), is then undefined for that company, as for any missing component. The stored figure is kept as filed; only the engine does not use it. Of the probe's eight such columns, six were a leading digit read as two and two the register's subtotal, so the rule can also drop a correct line when the subtotal is wrong. Not checked: a prior-year column (the API holds no subtotal for it), and `kundefordringer` + `bankinnskudd` together above the subtotal while each is within it. `salgsinntekt` and `leverandorgjeld` get no such rule: a revenue line can exceed its total when another revenue row is negative.

**Deriving a missing API input.** An empty field is derived from stated values only, one level deep — a derived value never feeds another derivation:

- `sumDriftsinntekter` = `driftsresultat` + `sumDriftskostnad`
- `driftsresultat` = `sumDriftsinntekter` − `sumDriftskostnad`
- `sumEiendeler` = `sumEgenkapitalGjeld`
- `sumEgenkapital` = `sumEgenkapitalGjeld` − `sumGjeld`

The same derivation of `sumDriftsinntekter` applies to a document column's own lines (`documentRevenue` in `src/engine/document-inputs.ts`): a document `sumDriftsinntekter` that is empty is `driftsresultat` + `sumDriftskostnad` of the same column, and with either one empty too it is undefined, never 0. Step 1 stores the empty total as NULL.

**Deriving an empty cost line (Story 3.1a, decision 1, Meinich 2026-11-15).** The five cost lines of one document column — `varekostnad`, `lonnskostnad`, `avskrivninger`, `nedskrivninger` and `annenDriftskostnad` — are derived from that column's stated `sumDriftskostnad` (`documentCostLines` in `src/engine/document-inputs.ts`). The remainder is `sumDriftskostnad` minus the stated lines:

- a remainder within ±5 kr, both bounds included, is the register's rounding: every empty line is derived as 0, with one empty line or several, also when the remainder is positive;
- exactly one line empty and a remainder above +5 kr: that line is derived as the remainder;
- exactly one line empty and a remainder below −5 kr, or several lines empty and the remainder outside ±5 kr: each empty line is undefined (component missing), never 0.

Every derived line is marked derived, and a denominator with a derived part is a derived denominator. The 5 kr is the within-document bound of `ingest/config.toml`. Lines with no total to derive them from — the balance lines and `salgsinntekt` — stay undefined when empty; so does `driftsresultat`, which a reconciled column always states (check c1). Measured on the 2 614 reconciled current columns of the local document run (2026-11-15): 1 962 get all five lines (41 with none empty, 959 with one and the remainder within ±5 kr, 37 with one and the remainder above 5 kr, 925 with several and the remainder within ±5 kr); 13 have one empty line and a remainder below −5 kr, and 639 have several empty and the remainder outside ±5 kr.

A stated value is always used as it is, however small. **A derived denominator of 5 kr or less counts as not positive** (+5 kr itself included; any negative amount is not positive anyway), and the figure is undefined. The reason: the register prints whole kroner rounded from øre, so a derived figure inherits the rounding uncertainty of the totals it is computed from, and a derived amount within ±5 kr of zero cannot be told apart from zero. Example: JOAKIM BORDING AS (919728574), 2025, has no `sumDriftsinntekter`; it derives to −17 003 + 17 004 = 1 kr, and a margin over that 1 kr would be −1 700 300 %. The bound applies to derived figures only.

**Arithmetic.** Amounts are integers in øre. Ratios are computed with a decimal library and rounded only for display — to the nearest value, ties away from zero — percentages to one decimal, turnover ratios ((11) and the asset-turnover factor of return on assets) to two decimals, days to whole days, kroner to whole kroner. The margin decomposition's drill-downs show shares and margins to two decimals, so a bar can be recomputed by hand (*How a column is traced*, below), and its bars are rounded by largest remainder. **Exception: the percentile is shown in whole percent** ("bedre enn 61 %"), because with a peer group of around twenty a decimal is false precision; it is computed exactly and rounded only for display.

**Distribution.** Median and quartiles use linear interpolation between order statistics (the inclusive method, as `PERCENTILE.INC` in Excel), so every figure can be checked in a spreadsheet. The *favourable quartile* is the upper quartile where higher is better and the lower quartile where lower is better.

**Distribution strip.** The strip drawn in each benchmark row spans the 5th to the 95th percentile of the peer values used (`PERCENTILE.INC` at 0.05 and 0.95), so one extreme peer cannot squeeze the rest into a corner; the median and both quartiles always fall inside it. A subject value outside that domain is drawn at the edge with a marker pointing outwards. If the two percentiles are equal, every mark sits at the centre. Lower-is-better figures are drawn mirrored, so better is always to the right. The strip is geometry only: every value it shows is also in the row as text.

**Percentile.** The share of peers the subject does better than, counting ties as half: (peers worse + 0.5 × peers equal) / peers × 100, in the favourable direction.

## Source fields

| Field | Meaning | Source |
|---|---|---|
| `sumDriftsinntekter` | Total operating revenue | API |
| `driftsresultat` | Operating profit (EBIT) | API |
| `sumEiendeler` | Total assets | API |
| `sumEgenkapital` | Total equity | API |
| `salgsinntekt` | Sales revenue | OCR |
| `varekostnad` | Cost of goods sold | OCR |
| `lonnskostnad` | Personnel costs | OCR |
| `avskrivninger` | Depreciation and amortisation | OCR |
| `nedskrivninger` | Impairment | OCR |
| `annenDriftskostnad` | Other operating expenses | OCR |
| `kundefordringer` | Trade receivables | OCR |
| `bankinnskudd` | Bank deposits and cash | OCR |
| `leverandorgjeld` | Trade payables | OCR |
| `aarsverk` | Full-time equivalents, one decimal, from the notes | OCR |
| `sumDriftsinntekter` (prior year) | From the prior-year column of the same document | OCR |

## Key figures

Direction: ↑ higher is better, ↓ lower is better, – no direction.

### Margin

| # | Key figure | Formula | Source | Dir. | Kroner |
|---|---|---|---|---|---|
| 1 | Operating margin | `driftsresultat / sumDriftsinntekter` | API | ↑ | Profit |
| 2 | EBITDA margin | `(driftsresultat + avskrivninger + nedskrivninger) / sumDriftsinntekter` | OCR | ↑ | – |

### Cost structure

| # | Key figure | Formula | Source | Dir. | Kroner |
|---|---|---|---|---|---|
| 3 | Cost of goods share | `varekostnad / sumDriftsinntekter` | OCR | ↓ | None of its own; a bar in the margin decomposition |
| 4 | Personnel cost share | `lonnskostnad / sumDriftsinntekter` | OCR | ↓ | None of its own; a bar in the margin decomposition |
| 5 | Other operating cost share | `annenDriftskostnad / sumDriftsinntekter` | OCR | ↓ | None of its own; a bar in the margin decomposition |
| 6 | Total cost share *(check)* | `(varekostnad + lonnskostnad + annenDriftskostnad) / sumDriftsinntekter` | OCR | – | – |

### Productivity

| # | Key figure | Formula | Source | Dir. | Kroner |
|---|---|---|---|---|---|
| 7 | Revenue per FTE | `sumDriftsinntekter / aarsverk` | OCR | ↑ | – |
| 8 | Personnel cost per FTE | `lonnskostnad / aarsverk` | OCR | – | – |

**Not computed from stored data in v1.** `aarsverk` is printed in the notes, which v1 does not read, so both figures are absent in v1 with that reason, for the subject and every peer, and so is the pay-level side of the decomposition below. The engine implements both formulas, and the identity is asserted on test inputs. Reading `aarsverk` is stage 2.

### Working capital

| # | Key figure | Formula | Source | Dir. | Kroner |
|---|---|---|---|---|---|
| 9 | Receivable days | `kundefordringer / salgsinntekt × 365` | OCR | ↓ | Capital |
| 10 | Payable days | `leverandorgjeld / (varekostnad + annenDriftskostnad) × 365` | OCR | ↑ | Capital |

### Capital efficiency and strength

| # | Key figure | Formula | Source | Dir. | Kroner |
|---|---|---|---|---|---|
| 11 | Operating asset turnover | `sumDriftsinntekter / (sumEiendeler − bankinnskudd)` | OCR | ↑ | Capital |
| 12 | Return on assets | `driftsresultat / sumEiendeler` | API | ↑ | – |
| 13 | Equity ratio | `sumEgenkapital / sumEiendeler` | API | – | – |
| – | Cash share | `bankinnskudd / sumEiendeler` | OCR | – | – |

Cash share carries no number because it is a diagnostic rather than a benchmarked figure: it is shown as context, is never ranked, and produces no kroner amount.

### Context

| # | Key figure | Formula | Source | Dir. | Kroner |
|---|---|---|---|---|---|
| 14 | Revenue growth | `sumDriftsinntekter / sumDriftsinntekter(prior year) − 1` | OCR | – | – |

Revenue growth has no direction: fast growth often explains a weak margin, and the analysis shows the two side by side rather than ranking growth.

**The prior year's revenue (Story 3.1a, decision 2).** Growth reads the prior-year column of the same document only when that column reconciled; a missing or failed one leaves growth undefined (component missing). A prior column's status ignores the key-figures API (its comparison is information only), so a reconciled prior column whose `api_check` fails on `sum_driftsinntekter` is not used either: growth is undefined, a line not read safely. A prior column with no API filing to check against (`api_check` `not_evaluable`) is used; that path is unguarded (technical note, AD-15).

**A figure with no declared direction gets no favourable quartile and no percentile.** Both are defined in the favourable direction, so neither exists for total cost share (6), personnel cost per FTE (8), equity ratio (13), revenue growth (14) and cash share. For 8, 13 and 14 the direction is genuinely arguable. Total cost share is a check row showing that the three cost shares add up, and ranking it would rank the operating margin again, since it equals 1 minus the operating margin minus the share of depreciation and other items. These figures show the subject's value and the peer median and quartiles as a distribution, and are never ranked or converted to kroner.

## Decompositions

Both hold exactly, and the engine's tests assert them:

- **Return on assets** = operating margin × (`sumDriftsinntekter / sumEiendeler`). Defined without financial income for this reason.
- **Personnel cost share** = personnel cost per FTE ÷ revenue per FTE. Separates paying more per person from producing less per person.

**Each factor is compared with its own median, and the factors are never multiplied together.** The median margin times the median asset turnover is not the median return on assets, so the decomposition shows the subject's two factors side by side with the peers' median of each, and no single peer is presented as the benchmark. Asset turnover here is `sumDriftsinntekter / sumEiendeler` — total assets, not key figure 11's operating assets. **Total asset turnover is a derived factor of this decomposition, not a numbered key figure.** It follows the same-basis rule and the minimum group size, and shows a median and the count of peers behind it, but it has no favourable quartile, no percentile and no kroner amount, and it is never labelled as key figure 11.

### Margin decomposition against the peer group as a whole

The cost shares explain the operating margin. They are not compared with the favourable quartile in kroner, because quartiles are not additive: each cost share's quartile comes from different companies, so their kroner amounts could sum to more than the margin gap they explain. Instead the margin difference is decomposed against **the peer group as a whole** (*peer-gruppen samlet*), which is additive by construction.

- **Common peer set *P*.** Peers whose `driftsresultat`, `varekostnad`, `lonnskostnad` and `annenDriftskostnad` all come from the same reconciled filing for the benchmark year, with `sumDriftsinntekter` > 0. Every bar uses the same set. If *P* has fewer than 10 peers, or the subject lacks any component, no decomposition is shown and the count is stated.
  - **Source (Story 3.3, decisions 1 and 2, Meinich 2026-11-19).** All five figures, for the subject and for every peer, come from the one reconciled current column of the benchmark-year document (document basis `read`). A cost line derived by the rule above (*Deriving an empty cost line*) and a derived `sumDriftsinntekter` count, as for 3–5; a derived revenue of 5 kr or less is not positive. A column that fails R2 (its four main cost lines read and short of `sumDriftskostnad` by more than 5 kr, the fingerprint's rule, one predicate `costLinesShortOfTotal`) is left out, and a subject that fails it has no decomposition, with its own reason. The subject's end value is the document's `driftsresultat`, which can differ from the API's by up to the tolerance between sources, max(5 kr, 0.001 %); the margin the waterfall shows is the document's, the one the bars sum to.
  - **When there is none.** A subject outside the demo data, with a failed, unreconciled or missing document, or a component missing, gives the reason of its cost-share rows; one whose filing is not in NOK has no decomposition (amounts are written in kroner). When *P* has fewer than 10 but *P* plus the group's peers outside the demo data would reach 10, the reason is that the peers' accounts are not loaded, not that they lack a line. `marginWaterfall` in `src/engine/waterfall.ts`.
- **Components**, each as a share of `sumDriftsinntekter`: cost of goods (3), personnel (4), other operating (5), and **depreciation and other items**, defined as the residual (`sumDriftsinntekter` − `driftsresultat` − `varekostnad` − `lonnskostnad` − `annenDriftskostnad`) / `sumDriftsinntekter`. Defining the fourth as the residual makes operating margin = 1 − the four shares hold exactly for every company.
- **The peer group as a whole**, per component *x*: *A*ₓ = Σ*P* numeratorₓ / Σ*P* `sumDriftsinntekter`, and the margin *M* = Σ*P* `driftsresultat` / Σ*P* `sumDriftsinntekter`. A revenue-weighted aggregate, not a mean of ratios: a mean is dominated by peers with very little revenue (in the `62.100` screening sample the mean margin is −660 % against a median of −3.2 %), while within the default size band no peer weighs more than four times another (sixteen at the widest step).
- **Bars.** For each component, (*A*ₓ − *c*ₓ) × the subject's `sumDriftsinntekter`, where *c*ₓ is the subject's share. Positive means the subject spends less than the peer group as a whole. The four bars sum exactly to (subject margin − *M*) × `sumDriftsinntekter`.
- **Start, end and total.** The decomposition runs from the peer group's margin applied to the subject's revenue, *M* × `sumDriftsinntekter`, to the subject's `driftsresultat`. The total is `driftsresultat` − *M* × `sumDriftsinntekter`, computed exactly and rounded to whole kroner with ties away from zero. The start bar is displayed as `driftsresultat` − the displayed total, so start plus bars equals the end exactly.
- **Rounding, signed largest remainder.** Each bar's exact value is rounded down (towards negative infinity) to whole kroner; the kroner still needed to reach the displayed total are added one at a time to the bars with the largest fractional parts. This works for negative bars without special cases, and the displayed bars always sum to the displayed total. The remainder lies between 0 and the number of bars with a fractional part, so at most 4, and never negative; equal fractional parts go in bar order (varekostnad, lønn, andre, the residual). The end is the subject's `driftsresultat` rounded half away from zero, so start + bars = end in whole kroner even when `driftsresultat` has øre. Every step is exact: the bars are fractions of øre and the comparisons bigint arithmetic, because a 40-digit decimal of a non-terminating quotient could tell two equal fractional parts apart (`displayWaterfall`, Story 3.3).
- **How a column is traced (Story 3.8; FR-60, FR-64).** Every row of "Vis tallene" (the start, the four bars, "Sum av postene" and the end) opens "Hvordan er dette regnet?" with the forms below, every number written through the formatter, *A*ₓ, *c*ₓ, *M* and *m* with two decimals (the table keeps one), and each line of displayed numbers reading "≈" in place of "=" exactly where its displayed operands do not give its displayed result:
  - **a bar:** (*A* − *c*) × *R* with the displayed shares; the exact kroner line *A*ₓ × *R* − the subject's own line = the bar, where *A*ₓ × *R* is the pooled share on the subject's revenue in exact øre, rounded once (`pooledOnRevenue`, an `explanation` in `src/engine/amounts.ts`); *c* = line / *R*; for the residual *c* = (*R* − `driftsresultat` − the three lines) / *R* and *A* = 1 − *M* − Σ*A* over the three other bars. Where the signed largest remainder moved the bar off its own rounding (`ownKroner` in `displayWaterfall`), it says so: "Vist som {vist}, ikke {egen}: postene er rundet slik at de til sammen blir {total}.";
  - **the start:** *M* × *R*, and that it is shown as `driftsresultat` − the displayed sum, so start plus bars give the end;
  - **the sum:** (*m* − *M*) × *R* and the displayed bars added, stated as against the peer group as a whole, not beste fjerdedel, and not the Driftsmargin row's gap;
  - **the end:** the subject's `driftsresultat`, and *m* = `driftsresultat` / *R*;
  - **about *P*:** *R* is `sumDriftsinntekter` as `documentRevenue` reads it, a derived one with its rule; how samlet is pooled (Σ line / Σ revenue over *P*, in words); *n* = \|*P*\| of the group, and how many of the group are outside *P*, counted by reason (`outsideCommonSet`), never named; and samlet's read date, the range of `register.document.read_at` over *P*, one date where it is one calendar date. Never a Σ over *P*, an exact *A*ₓ or *M*, or any peer's line. Only a peer whose document is on the manifest enters *P* (`documentBasis`), so two URLs that differ by one exclusion can show only lines of companies in the published dataset (Story 3.8, decision 1; `docs/ai-log.md`).
  - **data quality:** the start, end and sum read `sumDriftsinntekter` and `driftsresultat`, which both sources hold: "Kontrollert mot registerets nøkkeltall: {felt}" where 3.7's conditions for "Avstemt" hold for every input (`api_check` passed, the document compared with the filing shown, every input read in the column), otherwise "Ikke kontrollert mot andre tall: {felt}". A bar reads a cost line no check covers and always reads the latter. None is "Avstemt": the amounts are the document's.
- **It explains; it is not a gap to close.** The decomposition shows the actual difference against the peer group as a whole. It is not scaled by *s*, is never added to the profit uplift, and states its reference so it is not read against the favourable quartile.

## From gap to kroner

Let *r* be the subject's value, *T* the target — **the favourable quartile** — and *s* the closable share set by the user, 0–1. Only gaps where the subject is worse than the target produce kroner; where it is better, the figure is shown as a strength with no amount.

The target is the favourable quartile at every setting of *s*, and *s* scales the gap to it: *s* = 0 produces no kroner at all, *s* = 1 is full convergence with the quartile. The peer median is shown in every distribution and marked on the control so the user can see where the typical peer sits, but it never enters this arithmetic.

**One exception: the "to the median" step.** The control offers, besides its fixed steps, the share at which the subject's operating margin (1) would reach the peer median *M*: *s*<sub>med</sub> = (M − r) / (T − r), computed exactly and shown rounded to a whole percent. The median only sets *s*; the amounts are then computed by the formulas below with that exact *s*, never with the rounded one shown, and every amount still targets the favourable quartile. **The profit uplift at that step is computed as (M − r) × `sumDriftsinntekter`**, in which (T − r) cancels exactly, never as the full amount × *s*<sub>med</sub>: at 40 significant digits the two can round to different kroner (Story 3.5, decision 2; `profitAtMedian` in `src/engine/closable.ts`); a capital amount at that step is its full amount × the exact *s*<sub>med</sub>. The step stands among the fixed steps in the order of its exact *s*<sub>med</sub>, right after a fixed step it equals, and is labelled with the whole percent of the exact *s*<sub>med</sub> ("under 1 %" and "over 99 %" at the ends). Where it does not exist, the reason is, in this order: the subject's own margin missing, below the floor, above the median (a strength included), at the median, or the median equal to the favourable quartile (`medianStep`). Each Verdi card's median line is for its own figure: (M − r) / (T − r) of that figure. The step is defined on operating margin only and labelled so, because other figures reach their own medians at other shares. It exists only where r < M < T; where the subject is at or above the median, it is shown disabled.

- **Profit (1):** (T − r) × `sumDriftsinntekter` × s. This is the annual profit uplift. `sumDriftsinntekter` is the subject's resolved revenue — stated, or derived from `driftsresultat` + `sumDriftskostnad` as under *Deriving a missing API input* — in exact øre, never a rounded figure; the product is rounded once, to whole kroner, at display. The amount is produced only when the subject's filing has `valuta` NOK; otherwise the cell reads "Beløpet er ikke i kroner", because amounts are written in kroner. A subject at or above T is a strength with no amount in any currency.
- **Cost shares (3–5):** no kroner amount of their own. Their median, favourable quartile and percentile are shown as for any figure; what they mean in kroner is shown by the margin decomposition against the peer group as a whole (see *Decompositions*), which sums exactly and is never added to the profit uplift.
- **Receivable days (9):** (r − T) / 365 × `salgsinntekt` × s of capital released. Since r = `kundefordringer` / `salgsinntekt` × 365, this is the same amount as (`kundefordringer` − T × `salgsinntekt` / 365) × s, the form the engine evaluates from the filed amounts and the drill-down shows (Story 3.7).
- **Payable days (10):** (T − r) / 365 × (`varekostnad` + `annenDriftskostnad`) × s; with r = `leverandorgjeld` / (`varekostnad` + `annenDriftskostnad`) × 365, the same amount as (T × (`varekostnad` + `annenDriftskostnad`) / 365 − `leverandorgjeld`) × s.
- **Operating asset turnover (11):** ((`sumEiendeler` − `bankinnskudd`) − `sumDriftsinntekter` / T) × s of capital released, in that form already. Where T is zero or negative, `sumDriftsinntekter` / T is no capital base, and there is no amount (`target_not_positive`).
- **9, 10 and 11 are one-off amounts** (engangsbeløp), capital released once rather than per year, and are never added to the profit uplift. Each amount is computed from the subject's exact figure and the same filed amounts its formula reads, at full convergence (s = 1) in the engine (`capitalGap` in `src/engine/benchmark.ts`). **They are produced only when the subject's filing has `valuta` NOK** (Story 3.1a, decision 6, Meinich 2026-11-15); otherwise the engine returns its own reason, `not_nok`, as for profit (1). A subject at or beyond T is a strength with no amount in any currency.
- **Enterprise value:** annual profit uplift × EV/EBIT multiple set by the user. **There is no default multiple**, and no enterprise value is computed or shown until the user supplies one. EBIT is used because `driftsresultat` is available from the API for every company and traces directly to the filing. **Rounding and "≈" (Story 3.6, decisions 1 and 3, Meinich 2026-11-19):** the value is the exact profit uplift at the share × m, rounded once to whole kroner, ties away from zero — at the median step (M − r) × `sumDriftsinntekter` × m, never full × *s*<sub>med</sub> × m (`valueAtShare` in `src/engine/closable.ts`, which calls `profitAtShare`). The product line shows the displayed uplift *U* and the multiple; with *V* the displayed value, it reads "≈" in place of "=" exactly when *U* × m ≠ *V* (`productIsApproximate`): 999,5 kr shows as 1 000 kr, and × 7 is 6 996,5 kr, shown as 6 997 kr, so "1 000 kr × 7 ≈ 6 997 kr". The value is never added to the profit uplift, working capital or (11); the registry classifies it as a `value`, which builds on `profitAtShare`, sums nothing and reaches no capital amount (`test/engine/no-double-counting.test.ts`).

**How an amount is traced (Story 3.7; FR-60, FR-64).** Every displayed kroner amount — the four gap cells of the table (1, 9, 10, 11), the Oversikt hero, "Største kapitalgap", Verdi's three cards and the enterprise value — opens "Hvordan er dette regnet?": the formula above with the displayed numbers, "≈" in place of "=" exactly where the displayed operands do not give the displayed result; the subject's r, the median M where the formula reads it, and T as the upper or lower quartile of the n values by `PERCENTILE.INC`, with the n values themselves ("Vis fordelingen", no name or orgnr) and the interpolation a + f × (b − a), h = (n − 1) × p, k = ⌊h⌋ + 1, f = h − ⌊h⌋; the filed values by the register's names, a derived one with its rule (a cost line set to 0 with its remainder within ±5 kr); each source's filing year and read date; and the data-quality line from the stored status (`src/engine/provenance.ts`, `src/analysis/provenance.ts`). The margin waterfall's columns explain the margin gap and are traced their own way (Story 3.8; *How a column is traced* above).

**Two amounts that must never be added.** *Working capital released* is (9) plus (10) — receivable days and payable days — which are safe to add because one is an asset and the other a liability. The operating asset turnover amount (11) is reported **separately** and is never added to either, because its capital base `sumEiendeler − bankinnskudd` already contains `kundefordringer`: adding it to (9) counts the same receivable reduction twice. **Where only one of (9) and (10) clears the minimum group size**, that part is shown as its own line and no working-capital total is shown; the total appears only when both exist. **A part that is a strength counts as 0** (Story 3.5, decision 1, Meinich 2026-11-19): the total exists when both (9) and (10) clear the floor and the filing is in NOK; with one part a strength the total is the other part's amount, and the strength part is shown on its own line as "▲ Styrke"; with both parts strengths the total is a strength, with no kroner (`workingCapitalReleased` in `src/engine/benchmark.ts`). With either one below the floor, undefined or not in NOK there is no total. Every engine function that returns a kroner amount is classified in `src/engine/amounts.ts`, and `test/engine/no-double-counting.test.ts` fails on one that is not, and on a total that references a waterfall bar, a cost share or (11).

**Oversikt's small cards (Story 3.4, decisions 1–3, Meinich 2026-11-19).** They choose; they compute no new amount.

- **Største kapitalgap** shows the largest one-off capital amount at full convergence (s = 1). The candidates are working capital released, when `workingCapitalReleased` gives an amount (both (9) and (10) amounts, or one an amount and the other a strength, which counts as 0: the card then names the total, "Arbeidskapital (…)", with that part's amount; Story 3.5, decision 1); otherwise the one of (9) and (10) that is an amount, shown alone under its own label with no total; and (11). The largest exact amount in øre wins, compared before any rounding; on a tie the lower figure number, so working capital before (11) (`largestCapitalGap` in `src/engine/benchmark.ts`, registered in `src/engine/amounts.ts` as a `choice`). It sums nothing itself: its one sum is `workingCapitalReleased`'s, and (11) is compared with working capital, never added to it (`test/engine/no-double-counting.test.ts` "a choice sums nothing"). It is never ranked against the per-year profit uplift, and always carries "Ikke per år, og legges ikke til resultatet." With no amount, the first that applies: the subject's document basis is not read (that basis's words, as on the rows); an amount there would be is not in NOK ("Beløpet er ikke i kroner"); (9), (10) and (11) are all strengths; otherwise none of the figures with a comparison has a gap.
- **Største styrke** is the figure at or beyond beste fjerdedel (`atOrBeyondBest`) with the highest Plassering, ranked on the whole percent the table shows (`wholePercent` in `src/engine/format.ts`, the one rounding), ties to the lower figure number. Cost of goods share (3), total cost share (6), personnel cost per FTE (8), equity ratio (13), revenue growth (14) and cash share never qualify; (3) keeps its ↓ direction, but a low share, 0 % at a consultancy, says what kind of business a company is, not how well it performs (Story 5.5a, decision 2, Meinich 2026-12-01). It has no kroner.
- **Mangler grunnlag** is the first figure, in the table's order, whose comparison is absent (any absence, 7 and 8 included) or below the floor, with how many more there are. No reason ranks above another.

## Peer selection and benchmarking

**Stages 1–4 (rules, `src/engine/peers.ts`).** A candidate is compared on its benchmark filing: its filing for the benchmark year, preferring the subject's `regnskapstype`, then the latest `periode_til`, `periode_fra` and register id. A company with no filing that year is excluded.

- **Stage 1.** Same `naeringskode1` (the primary code only). `sumDriftsinntekter` inside the size band around the subject's, both bounds included, computed exactly on øre: 0.5–2× by default, widened to 0.33–3× and 0.25–4×. A candidate with no stated revenue is out. A subject with no positive revenue (zero, negative or not stated) has no size band and therefore no peers.
- **Stage 2.** `valuta`, `regnskapsregler`, `smaaForetak`, `avviklingsregnskap`, `regnskapstype` and the financial period are equal and stated on both sides. A `valuta` that is not an ISO 4217 code matches nothing, not even itself, and is never read as NOK. Only filings running 1 January – 31 December pass, so a subject with another financial year has no peers. None of these is loosenable.
- **Stage 3.** Legal form `AS` only (`ASA` is a different form).
- **Stage 4.** Business model (Story 2.5): the business type derived from the subject's stored fingerprint for the benchmark year, against each candidate's for the same year. In v1 it selects nothing. Story 5.2 measured it against the labelled set and the fingerprint signal is off (`V1_FINGERPRINT_SIGNAL` in `src/engine/peers.ts`), as is stage 5's text signal, so the group is the stage 1–3 pool. The fingerprint is still computed and stored. With the signal on, a candidate of another type is removed; one with no fingerprint or no type stays, and a subject with neither keeps the whole pool. A column whose four main cost lines are read and fall short of sum kostnader by more than 5 kr gets no fingerprint (Story 2.5c, R2: a read line is misread). The fingerprint reads cost of goods share (3) and personnel cost share (4) only as bands, never as values; the categories, bands and rule are in the technical note, "Rules fixed by the stories".

Selection never reads total assets, the register's employee count, or any benchmarked measure.

Any measure used to select peers enters selection only in coarse bands, and is benchmarked within its band. With stage 4 on, that is cost of goods share (3) and personnel cost share (4); see the fingerprint in the technical note. In v1 stage 4 is off (Story 5.2), so no benchmarked measure enters selection at all. Selecting on the exact value would make that gap close to zero by construction.

## Known limitations

- **Receivable days are overstated by VAT.** Receivables include VAT; revenue does not. The overstatement is up to 25 %, and it is only roughly similar across a peer group, not cancelled by it: export sales are zero-rated, so a company selling abroad carries less VAT in its receivables and shows fewer receivable days for the same credit terms, and export share varies between peers. The comparison holds only to the extent that peers share a VAT profile, and is weakest where the group is most mixed. Not adjusted silently; stated here.
- **Cost lines are classified differently.** A consultancy using subcontractors may book them as cost of goods or other operating cost rather than personnel, lowering its personnel share and raising the others. Total cost share (6) is shown as a check.
- **Employee count from Enhetsregisteret is not used.** It is today's figure, not the accounting year's. FTEs come from the notes.
- **Excluded on purpose:** cash flow (small companies are exempt from the statement), gearing, interest cover and return on equity (financing and credit risk, not operations), ROIC (needs interest-bearing debt separated; operating asset turnover covers most of it), inventory days (added with 43.210).
