---
title: Peerless
status: complete
created: 2026-09-17
updated: 2026-11-15
---

# Product Brief: Peerless — Peer Benchmarking from Public Accounts

## Executive Summary

Peerless answers a question most companies cannot answer about themselves: where are we losing money relative to companies like us, and what would closing that gap be worth. A user enters an organisation number and sees their company positioned against a group of genuinely comparable businesses across margin, cost structure, working capital, capital efficiency and productivity. Every deviation is converted into kroner, and one control sets how much of each gap the user believes is closable — expressed as annual profit uplift, working capital released, and what that is worth in enterprise value.

The data is already public and free. Every Norwegian limited company files its accounts, and the register publishes them alongside industry classification, size and a description of what the company does — used almost exclusively for credit checks. Only a summary of the latest year is structured; the full accounts are scanned pages, which Peerless reads with optical recognition and accepts only where the figures reconcile.

The comparison itself is not hard. Choosing the group is. Industry codes are too coarse — one programming code covers resellers, product companies and consultancies — and comparing against the wrong set produces confident nonsense. Peerless builds the group with rules first and uses AI to read what each company does where the rules run out. Whether that AI actually picks better peers than the industry code is measured against human judgement, not assumed — because the peer group is the thing Peerless lives or dies on.

## The Problem

A managing director knows their gross margin. They do not know whether it is good.

A wage share of thirty-one per cent sounds neither high nor low until you know that comparable companies run at twenty-nine, and for a typical software company with eighteen million kroner in revenue, that difference is 360 000 kroner a year. Without that reference point, attention goes to whichever problem is loudest rather than whichever gap is largest — and the largest gaps are usually quiet, because they have been there for years.

**Today** the question is answered rarely and expensively: a consultant spends weeks on a deck that is never revisited, or an accountant offers an impression that cannot show its working. Advisers rebuild the same analysis from scratch for every client, so it is offered rarely and priced as a project.

**What exists commercially leaves the hard part to the user.** Credit bureaus answer a counterparty's question — will this company pay — not the company's own. Proff Forvalt offers competitor analysis, but the user picks the companies, and picking well is exactly what requires knowing the industry. Enin can generate lists of comparable companies, but sells to banks for credit and fraud work. Valutico recommends and explains comparable companies, but for valuation against listed companies. Empirion Performance comes closest in form — a self-service analysis of public accounts, 17 key figures against up to 250 comparable companies, with an AI summary — but the user searches out the comparison set, and positions are shown, not kroner. None of them chooses the peers for a Norwegian SME and turns each deviation into kroner.

## The Solution

**Start from an overview.** The front page explains in a sentence what Peerless does, holds one field — a company name or organisation number — and links to "Slik fungerer Peerless", which explains how peers are chosen, where AI is used, and where the figures come from.

**Enter a company name or organisation number.** That is the entire setup — no account, upload or configuration. Within seconds the company appears with its figures, its peer group and its position, organised in tabs: overview, peers, key figures and gaps, and value — development over time follows in stage 2. A company outside the covered industries gets its own key figures and a plain statement that its industry is not yet covered, rather than a comparison against a group nobody has checked.

**See where it stands.** About a dozen measures, with revenue growth alongside for context. For each: the company's value, the peer median, the favourable quartile, and its percentile. Strengths are shown as clearly as weaknesses.

**See what the gap is worth, and decide how much is closable.** Each deviation becomes kroner — a margin gap an annual amount, a receivable-days gap capital tied up. One control runs from nothing to full convergence with the favourable quartile and updates profit uplift, working capital released and enterprise value at an EV/EBIT multiple the user sets.

**Interrogate the peer group.** It is visible, not hidden. The user sees how many companies remain after each filter, can widen a criterion or exclude a company, and everything recomputes. The page says what the group rests on: in v1, industry, size and comparable accounts, because reading the accounts and the description did not pick clearly better peers when measured. With one basis for every peer, no peer carries a reason of its own; each will state why it was included once either reading chooses peers. A benchmark the user cannot interrogate is one they will not trust.

**Understand where to start.** An AI-written explanation names the largest gaps in kroner and the strengths; which gaps have persisted follows in stage 2, with multi-year data. It explains; it does not recommend. The AI never calculates: every figure in the text comes from the engine and links back to its calculation, and text containing any other figure is rejected.

**Keep it and share it — stage 2.** In v1 every analysis is open and nothing is stored about who looked. Accounts by emailed magic link, workspaces with invited read-only viewers and a portfolio front page come in stage 2; the account wall and what it protects are in the addendum.

## What Makes This Different

**Peerless tests whether the peer group can be built from what companies do, not how they are registered.** It reads what they do in two places. The accounts show what kind of business a company is — a reseller carries stock and cost of goods, a product company capitalises its development, a consultancy is almost all payroll. AI reads the description, where it says anything, for what the numbers cannot show. Both are measured against a labelled set before they may choose a peer. In v1 neither chose clearly better peers than industry and size, so the v1 group rests on industry, size and comparable accounts, and Peerless says so rather than presenting a guess as a judgement. Both readings are kept and measured again later.

**Every deviation is also expressed in kroner.** A four-point margin deviation is true and not yet actionable; seven hundred thousand kroner a year is. Peerless shows both, and keeps the path from the money back to the ratio and the filed accounts visible, because a figure nobody can trace is a figure nobody acts on.

**It costs a minute, not a project.** The realistic competitor is the analysis never being done. Anything needing setup or a purchase order loses to inertia; one field and a few seconds does not.

None of this is defensible; the addendum says why.

## Who This Serves

**Primary: accountants and advisers.** Dozens of clients ask "are we doing well?", and they answer from impression because the evidence takes hours to build. A repeatable analysis across a portfolio turns an unbillable conversation into an advisory service. They are also best placed to judge whether a peer group is right, and most likely to pay. They use it before meeting a company they hope to win as well, which is where the open route earns its place: a prospect's accounts are public, so the conversation can open on that company's largest gap rather than on a brochure. That pull has a boundary — one organisation number at a time, because searching the register for weak companies is out of scope.

**Also in v1: managing directors and finance leads**, who own the problem but will not maintain a modelling tool, through the open route. **Board members and co-owners** follow in stage 2, as invited viewers in their adviser's workspace.

**Later: investors**, whose screening and portfolio needs depend on views outside v1.

## Success Criteria

**Credibility — the central result.** The headline measurement is what each layer of the funnel adds, and above all whether AI reading a description adds anything beyond what the accounts alone already say. That question can come back “no”, which is exactly what makes it the result. Peer selection is scored as precision and recall against a labelled set of candidate pairs, judged by whether two companies share a main revenue model. A person labelled part of the set blind; the rest was computed from revenue models that a language model filled in and the person approved — candidates drawn at random from the subject's size band rather than from the funnel's own output, so a comparable the funnel missed still counts against it. The comparison with industry classification alone is kept as a sanity check rather than a claim: the labeller designed the method, so that baseline is expected to lose, and its losing shows the labelling is coherent rather than that the method works. Three things guard against judging the method by its own criterion — the rubric is written and dated before the feature list is fixed, part of the set is labelled from description and website alone with the accounts hidden, and, from stage 2, a second labeller scores about fifty pairs with Cohen's κ reported. Results are reported for 62.100, separately for informative and uninformative descriptions; with one industry they say whether AI adds anything there, and the contrast between industries comes with stage 3. Measured for v1, the answer was no for AI and no for the accounts-based fingerprint: neither picked clearly better peers than industry and size, so v1 uses neither to choose peers.

**Functional.** A complete analysis from an organisation number alone. No aggregate below ten peers. Every kroner figure traces to its ratio and the filed accounts. No AI-written text contains a figure the engine did not compute.

**Technical.** Peer group in under a second, full analysis within a few. Recognition accuracy measured against a hand-transcribed sample; a figure that fails reconciliation is withheld, never shown. Calculations tested against hand-calculated cases from real filings.

**Security.** Confidentiality attaches to use, not to public figures. v1 stores no user data: every lookup is anonymous and read-only. The authorisation criteria — zero cross-workspace access, including between workspaces held by the same owner — apply from stage 2, when accounts and workspaces arrive.

**Runnable.** A fresh clone runs from the README on a local database with seed data — no API key, paid account, email or hosted service.

**Known risks.** Three things could limit the result: how reliably the scanned accounts can be read — measured already, about nine in ten recent filings reconcile; how little many company descriptions say, which bounds what AI can add; and delivery, which v1 meets by being the core flow only, with everything else in named later stages. A fourth is unresolved: the register states no licence for the filed documents, so the seed data in the public repository carries register data and key figures in full but document-derived figures for a small sample only.

## Scope

**In for v1 — the core flow, built to run on a sensor's machine.** One industry, programming services (62.100), offered once its peer selection is measured — the industry where classification has most to prove, since product companies, consultancies and resellers share one code. A front page that explains Peerless and holds the search field for a name or organisation number, and an About page, "Slik fungerer Peerless". Analysis without an account: the peer group, visible and adjustable, with what it rests on; about a dozen key figures with percentiles and the two decomposition views; kroner gaps with the closable-share control and EV/EBIT valuation; the AI-written explanation. The measurement of peer selection against a labelled set. Runs locally from the README without our keys, on a local database with seed data. A responsive, Norwegian-language interface down to phone width.

**Stage 2, if time allows.** Accounts by magic link, workspaces with invited viewers, the portfolio front page, saved analyses and audit log, development over time and sparklines, own unfiled and year-to-date figures, PDF export, a user-written company description.

**Stage 3.** More industries — bookkeeping (69.202) and electrical installation (43.210) are screened and ready — each offered only once its own peer selection is measured; comparing them will show *when* AI earns its place, not only whether. And a picture of the market around the company: the industry overviews on the front page, with industry context from Statistics Norway (SSB) — market size, growth and profitability over time — shown as context and never mixed into the peer benchmark.

**Out of v1.** Named rankings, share links, a full valuation tool, screening, a composite score, free-form chat, credit scoring and forecasting, among others — the complete list, with the reason for each, is in the addendum.

## Vision

The near-term goal is that any company can see itself in context in under a minute, for nothing, and that the comparison is good enough to argue with.

Beyond that, the opportunity is the register itself — treated as a management data source rather than a credit check. On one foundation: a company's position tracked over time, an investor's portfolio benchmarked in one view, and companies whose figures have moved in ways that merit attention. The longer-term position is that the comparison becomes the reflexive first step before any significant decision — because it is free and takes a minute, and the alternative is a consultant and three weeks.
