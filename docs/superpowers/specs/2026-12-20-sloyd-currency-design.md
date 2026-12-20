# Sloyd — prices in your currency (fu 270) — design

Date: 2026-12-20. Status: BUILT 2026-12-20 on branch `currency-270` (browser 5/5, `docs/browser-verification-currency.md`); was DESIGN (Claude's pick under "choose a feature-sized task/follow-up to work on, use your best judgement when it
comes to questions, and build it"; every decision below is Claude's call, marked D1–D8, each owed to the user).

## Intent

Every price Sloyd prints is US dollars (`formatMoney`: `$1,234.50`, fu 270). A woodworker in Canada, the UK, Europe or Australia types
their yard's prices as plain numbers already, and Sloyd then prints them back with a `$`, so the estimate is labelled wrong. Fix the
label: let the shop pick the currency its prices are in, and print every price in it.

## Goals

- One browser-level choice, **Currency**, in Materials & prices; every price Sloyd prints (Buying's lines, its total) uses it.
- The dialog's own price labels and price messages stop saying dollars.
- No schema change; nothing about a project changes; rolling back is free.

## Non-goals

- **Converting** prices between currencies. A switch RELABELS the numbers; it never multiplies them (D5).
- Per-project prices or currency (fu 265, a schema bump; open on its own). *(Per-project prices DEPLOYED 2026-12-20, `fca476db`, schema 79; per-project currency is fu 1136 (b).)*
- Decimal commas in typed prices (`12,50`): a price is still typed `12.50` (D6; residue).
- The Generate/Refine cost estimate (`llm/types.ts`): Anthropic bills in US dollars, so it stays dollars.

## Anti-goals

- A switch that silently changes the totals (that is conversion, D5).
- A stored currency this build cannot print throwing anywhere (`formatMoney` must never throw; Buying is drawn on every cut list).

## Approaches considered

1. **Browser-level, in `sloyd.shop.v1` (chosen).** Prices are browser-level already (lumber yield spec §2.2); the currency is a fact
   about the same shop, beside the prices it labels. No schema bump; the storage seam carries it; a build before it ignores the key
   (and drops it on its next Save, as fu 1027's `surfacing` does).
2. **Per project, in the document.** Would travel with an exported file, but prices do not (fu 265), so a file would carry a currency
   label and no prices to label. *(Amended 2026-12-20 by fu 265: a project now carries its own prices, so that reason is gone; the
   currency stays the browser's because a project's prices, band and hardware prices and the shop's are added into one total, which
   needs one currency. Per-project currency is fu 265's residue.)* Costs a schema bump and strands every project saved at it on rollback. Rejected.
3. **From the browser's locale** (`navigator.language`). No UI, but wrong for anyone whose browser locale is not their yard's
   currency (an English-language browser in Germany), and not correctable. Rejected; the picker's default is still USD (D2).

## Design

- **D1 Storage.** `ShopSettings.currency?: string`, an ISO 4217 code. ABSENT = USD, and USD is written as absent (as the standard
  rough-sizes table is), so a shop that never picks one stores exactly what it stores today. `validateShop` keeps a stored value that
  is well-formed (`isCurrencyCode`: three capital letters, `/^[A-Z]{3}$/`; `Intl.NumberFormat` accepts every such code, so no
  further check would add anything); anything malformed is dropped (USD) and reported on its own
  flag, `currencyOk` (fu 1050 (b)'s pattern), so the dialog does not claim the PRICES could not be read. `setShopSettings` writes it
  as a top-level key. `mergeShop` takes this Save's currency only when the person changed it in the dialog, else fresh's (fu 1033's
  rule, as `surfacing`).
- **D2 The list.** The picker offers: US dollar (USD), Canadian dollar (CAD), British pound (GBP), Euro (EUR), Australian dollar
  (AUD), New Zealand dollar (NZD), Swiss franc (CHF), Swedish krona (SEK), Norwegian krone (NOK), Danish krone (DKK), Japanese yen
  (JPY). A stored valid code not on the list (a later build's) is shown as one more option, by its code, so a Save does not drop it.
- **D3 Formatting.** `formatMoney(amount, currency = 'USD')` in `units/quantity.ts` stays the ONE home of money text:
  `Intl.NumberFormat('en-US', { style: 'currency', currency })`. USD prints exactly today's `$1,234.50`; CAD `CA$1,234.50`, GBP
  `£1,234.50`, EUR `€1,234.50`, AUD `A$…`, NZD `NZ$…`, CHF `CHF 1,234.50`, SEK/NOK/DKK by code, JPY `¥1,235` (no minor unit: the
  currency's own digits). en-US grouping on purpose: Sloyd's other numbers are en-US (`caps.ts`), and a fixed locale keeps every
  printed string the same on every machine (tests, the user's browser, a print). A MALFORMED code prints US dollars rather than throw
  (anti-goal); a well-formed code not on the list (`MXN`) prints by its code (`MX$`/`MXN`). Buying reads `shop.currency` in `buildPurchase` (every `priceText` and the total).
- **D4 Where it sits.** A `Currency` select at the top of Materials & prices, under its first note, with a note under it:
  `Changing the currency relabels your prices; it does not convert them.` It is part of the dialog's one Save and Cancel discards it.
  It stays enabled when the project is exploded or locked: like prices, it is not the project's.
- **D5 Relabel, never convert.** No exchange rates (they need a network call, which the CSP forbids beyond api.anthropic.com, and go
  stale). The note says so.
- **D6 Typed prices.** Unchanged: a non-negative decimal with a dot. Recorded as residue (a decimal comma).
- **D7 Words.** The two field labels `Price per bd ft ($)` and `Price per sheet ($)` take the currency's symbol
  (`currencySymbol(code)`, the `currency` part of the same formatter: `$`, `CA$`, `£`, `€`, `CHF`…). The three messages that say
  dollars read: `Price must be a number or empty.` (band and hardware rows) and `prices are numbers (or empty)` (the dialog's
  fix-the-fields line). Draft words, owed to copy review.
- **D8 Project-held prices.** Band-tape and hardware prices live in the project's copies of those types (and the libraries); they are
  plain numbers too, so they print in the browser's currency like the rest. A project opened in a browser set to another currency
  reads its hardware prices in that currency: the same relabel rule (D5), recorded, not fixed (fu 265 territory).

## What is left to the builder

Test names and file placement; the select's markup and styling (match `RoughSizes`/dialog idioms); whether `currencySymbol` is
exported from `units` (it is: the dialog prints a string a person reads, the `→ units` edge rule).

## Rollback

No schema change. A build before this ignores `currency` and prints `$`; its next Materials & prices Save drops the key (fu 1027's
precedent). Free.
