# SwiftCause Gift Aid + GASDS — Edge Cases View

**Date:** 26 May 2026
**Status:** DRAFT — to be merged into System Design v7 §30 (Edge Cases & Operational Rules) after reality audit
**Owner:** `swiftcause-gift-aid-gasds-expert` (agent), Qamar (human reviewer)

## Purpose

Beyond the 30 edge cases surfaced in the conversation on 26 May 2026, this doc covers the next layer of edge cases that today's design did not fully address. Each case has:

- **What it is** — plain description
- **HMRC position** — the actual rule that governs treatment
- **SwiftCause handling** — what the platform does (or should do)
- **Implication** — what changes in spec / code / process
- **Priority** — Phase 1 / Phase 2 / Phase 3 / out of scope

These edge cases inform whether the platform is genuinely audit-ready or merely demo-ready.

---

## A. Payment lifecycle edge cases

### A.1 — Refund issued INSIDE the same tax year, BEFORE R68 submitted

|                     |                                                                                                                                                                                                                                                           |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What                | Donor (or charity admin) issues a full or partial refund via Stripe within the same tax year, before the R68 claim has been submitted to HMRC                                                                                                             |
| HMRC position       | Refunded donation is NOT a valid Gift Aid donation. Cannot be included in R68 claim.                                                                                                                                                                      |
| SwiftCause handling | Add `refundedAt` + `refundedAmount` timestamps to Donation entity. Aggregation engine excludes refunded donations (or refunded amounts for partial refunds) from R68 export. If declaration exists, it remains valid for other donations from same donor. |
| Implication         | New fields. Aggregation filter update. Audit log entry per refund.                                                                                                                                                                                        |
| Priority            | Phase 1 (must be in place before any real R68 submission)                                                                                                                                                                                                 |

### A.2 — Refund issued AFTER R68 submitted to HMRC

|                     |                                                                                                                                                                                                                             |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What                | Donor refunded after the R68 claim has been filed with HMRC for that tax year                                                                                                                                               |
| HMRC position       | Charity must declare adjustment on next R68 submission via "Previously over-claimed amount" (Box 2). Must keep records of the original claim + the refund + the adjustment.                                                 |
| SwiftCause handling | Track `claimedInR68: bool` + `claimReference: string` on Donation. Adjustment workflow surfaces refunded-after-claim donations to charity admin. Box 2 auto-populates with the previously-over-claimed amount for next R68. |
| Implication         | New fields. Adjustment UI for charity admin. Box 2 calculation logic. This is the actual reason Box 2 exists in the R68 schema.                                                                                             |
| Priority            | Phase 2 (target 31 July 2026 — pre first real submission)                                                                                                                                                                   |

### A.3 — Chargeback (donor disputes the charge via card issuer)

|                     |                                                                                                                                                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | -------- | --------- |
| What                | Different from refund — donor goes to their card issuer claiming fraudulent / disputed charge. Stripe processes chargeback automatically.                                                                     |
| HMRC position       | Same as refund — donation is reversed, not eligible for Gift Aid.                                                                                                                                             |
| SwiftCause handling | Stripe webhook fires `charge.dispute.created` → SwiftCause marks donation as `chargebackPending`. On `charge.dispute.closed.lost` → treat as refund. On `charge.dispute.closed.won` → re-enable for Gift Aid. |
| Implication         | New webhook handlers. Donation state machine: `valid                                                                                                                                                          | chargeback_pending | refunded | invalid`. |
| Priority            | Phase 2                                                                                                                                                                                                       |

### A.4 — Failed payment mid-flow (declaration captured, payment fails)

|                     |                                                                                                                                                                                                                                                                       |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What                | Donor signs declaration → enters card details → payment fails at Stripe (card declined, 3DS abandoned, network error)                                                                                                                                                 |
| HMRC position       | No donation, no Gift Aid claim possible. Declaration captured without donation is meaningless.                                                                                                                                                                        |
| SwiftCause handling | Declaration with `donationId: null` AND no successful payment within 24 hours should be marked `orphaned` and excluded from any aggregation. Cron sweep daily. Already partly covered by Phase 1 P1-3 (kiosk donationId fix) but needs explicit orphan-cleanup logic. |
| Implication         | Cron job + state field. Avoids inflating Gift Aid totals with phantom declarations.                                                                                                                                                                                   |
| Priority            | Phase 1.5                                                                                                                                                                                                                                                             |

### A.5 — Currency / cross-border donations

|                     |                                                                                                                                                                                         |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What                | Non-UK donor donates in GBP via the kiosk or online; or UK donor donates in foreign currency through a multi-currency Stripe account                                                    |
| HMRC position       | Gift Aid only valid for UK income/capital gains taxpayer regardless of donation currency. GASDS only valid for donations in £ (and only the cash/contactless donations made in person). |
| SwiftCause handling | Currency check at write time. Non-£ donations excluded from R68 + GASDS. UK taxpayer self-declaration on the form (already required by HMRC declaration text).                          |
| Implication         | Currency field on Donation; filter at aggregation.                                                                                                                                      |
| Priority            | Phase 2 (low frequency at MVP)                                                                                                                                                          |

### A.6 — Mass donations / batch upload (corporate matching, sponsored events)

|                     |                                                                                                                                                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What                | Corporate donor matches all donations during a campaign — single large payment representing many sub-donations. Or sponsored event collected via spreadsheet upload.                                          |
| HMRC position       | Corporate matching: company donations go through corporate Gift Aid scheme (different — claimed via corporation tax return, not R68). Sponsored event: individual donor declarations needed for each sponsor. |
| SwiftCause handling | Distinguish at intake: corporate match → flagged as `donorType: corporate`, excluded from R68 individual scheme. Sponsored event → bulk import flow with per-sponsor declaration capture.                     |
| Implication         | New intake flows. Separate corporate donor entity. Sponsored event UI.                                                                                                                                        |
| Priority            | Phase 3 (not a pilot requirement)                                                                                                                                                                             |

---

## B. Donor lifecycle edge cases

### B.1 — Joint declarations (couples)

|                     |                                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------ |
| What                | Two people in a couple want their joint donation to be Gift Aided. Both must be UK taxpayers.                |
| HMRC position       | Joint declarations explicitly allowed. Both names on declaration; donation attributed to both.               |
| SwiftCause handling | Declaration form supports two-name capture. Both names appear on R68 schedule as a single row (HMRC allows). |
| Implication         | UI change + R68 export format flexibility. Low complexity.                                                   |
| Priority            | Phase 3 (low frequency, not pilot blocker)                                                                   |

### B.2 — Corporate donors

|                     |                                                                                                                                              |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What                | A company makes a donation (not an individual).                                                                                              |
| HMRC position       | Companies do NOT sign Gift Aid declarations. Corporate giving claimed by the company via corporation tax return, not by the charity via R68. |
| SwiftCause handling | At donor entity level: `donorType: individual                                                                                                | corporate`. Corporate donations bypass Gift Aid declaration form entirely. Issue corporate-style receipt with company name + amount. Excluded from R68 + GASDS pools. |
| Implication         | Donor type field + UI gating. Receipt template difference.                                                                                   |
| Priority            | Phase 2                                                                                                                                      |

### B.3 — Donor under 18

|                     |                                                                                                                                                                                                                      |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What                | Donor signing declaration is a minor                                                                                                                                                                                 |
| HMRC position       | Gift Aid requires donor to be a UK taxpayer paying enough tax to cover the claim. Most minors don't pay enough income/CGT. Declaration technically valid but charity may have to repay HMRC if minor isn't taxpayer. |
| SwiftCause handling | Add "I am 18+ and a UK taxpayer" self-declared checkbox alongside Gift Aid tick. If unchecked, donation captured without Gift Aid.                                                                                   |
| Implication         | UI checkbox + validation. Charity protected from claim repayment if checkbox false.                                                                                                                                  |
| Priority            | Phase 1.5 (low-effort defensive add)                                                                                                                                                                                 |

### B.4 — Donor moves abroad (loses UK taxpayer status)

|                     |                                                                                                                                                                                         |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What                | Donor with enduring declaration relocates outside UK and ceases to be UK taxpayer                                                                                                       |
| HMRC position       | Enduring declaration is invalid from the date donor ceases to be UK taxpayer. Charity must cancel declaration on notification.                                                          |
| SwiftCause handling | Self-service "I am no longer a UK taxpayer" cancellation link on donor portal (or via charity admin). `declarationCancelledAt` timestamp. Past donations remain valid; future excluded. |
| Implication         | Donor portal flow + cancellation field. Periodic prompt to refresh declaration validity (annual).                                                                                       |
| Priority            | Phase 3                                                                                                                                                                                 |

### B.5 — Donor death

|                     |                                                                                                                                                                       |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What                | Donor with enduring declaration dies                                                                                                                                  |
| HMRC position       | Declaration valid up to date of death. Donations made before death (even if processed after) eligible. Future recurring donations cease.                              |
| SwiftCause handling | Charity admin marks donor as deceased on notification → `declarationCancelledAt = date of death`. Recurring subscriptions stop. Past donations remain claim-eligible. |
| Implication         | Donor state + recurring subscription termination logic.                                                                                                               |
| Priority            | Phase 3                                                                                                                                                               |

### B.6 — Same donor donating to multiple charities on SwiftCause

|                     |                                                                                                                                                                                                                               |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What                | Donor X is in the donor portal of Charity A. Same donor X also donates to Charity B via SwiftCause.                                                                                                                           |
| HMRC position       | Declarations are per-charity. Donor must declare separately to each charity. Cannot be reused.                                                                                                                                |
| SwiftCause handling | Donor entity scoped to a single charity. Same email donating to a different charity creates a NEW donor + new declaration. Surfaced as "you donated to [Charity A] before — declare for [Charity B] too" with one-click form. |
| Implication         | Donor entity model — per-charity scoping. UX nicety for cross-charity donors.                                                                                                                                                 |
| Priority            | Phase 2                                                                                                                                                                                                                       |

### B.7 — Donor doesn't pay enough tax to cover their Gift Aid claim (whole)

|                     |                                                                                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| What                | Donor's total tax paid in tax year < total Gift Aid claimed by charities on their donations                               |
| HMRC position       | Donor liable to repay HMRC the shortfall. Charity NOT liable. Charity is protected if it captured a valid declaration.    |
| SwiftCause handling | Nothing to do. This is a donor problem, not a SwiftCause problem. Declaration text already states donor's responsibility. |
| Implication         | No code change. Spec note that this risk is on donor, not charity, not platform.                                          |
| Priority            | Document only                                                                                                             |

---

## C. HMRC interaction edge cases

### C.1 — HMRC rejects part of an R68 claim

|                     |                                                                                                                             |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| What                | HMRC processes R68, accepts most rows, rejects specific rows (e.g. donor not found, declaration invalid, address mismatch). |
| HMRC position       | Charity receives partial payment + rejection report. Must correct the rejected rows or accept the loss.                     |
| SwiftCause handling | Manual entry by charity admin: per-donation `hmrcClaimStatus: accepted                                                      | rejected | not_yet_claimed`+`rejectionReason`. Rejected donations don't resubmit until corrected. Surface rejection rate as a quality metric. |
| Implication         | New fields + admin UI for rejection capture + reporting.                                                                    |
| Priority            | Phase 2                                                                                                                     |

### C.2 — HMRC enquiry / audit of submitted claim

|                     |                                                                                                                                                                                                                                                                                                                  |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What                | HMRC opens an enquiry into a submitted R68 or GASDS claim. May request donor declaration evidence, event records, building qualification evidence.                                                                                                                                                               |
| HMRC position       | Charity must produce evidence within reasonable time. SwiftCause is the charity's record-keeping system but not the responder.                                                                                                                                                                                   |
| SwiftCause handling | Per-donation audit pack export: declaration capture timestamp + IP (where available) + declaration text version + magic link path (kiosk) + amount + payment evidence. For community buildings: event records + attendee count + venue evidence. Single-click export for any tax year for HMRC enquiry response. |
| Implication         | Audit pack export feature. Per-donation immutable audit log.                                                                                                                                                                                                                                                     |
| Priority            | Phase 2 (must be ready before first real claim submission)                                                                                                                                                                                                                                                       |

### C.3 — HMRC rule change mid-year

|                     |                                                                                                                                                                                                                                         |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What                | HMRC publishes a Budget update, tax administration update, or guidance update that changes Gift Aid / GASDS rules (cap increase, format change, etc.)                                                                                   |
| HMRC position       | Changes typically take effect from next tax year (April) but occasionally immediate.                                                                                                                                                    |
| SwiftCause handling | Compliance Guide v-bump within 7 days of HMRC announcement (per Documentation Management Plan). Impact assessment by `swiftcause-gift-aid-gasds-expert` agent. Code changes as needed. Charity-facing alert if charity action required. |
| Implication         | Spec + comms process. No specific code today.                                                                                                                                                                                           |
| Priority            | Ongoing process                                                                                                                                                                                                                         |

### C.4 — Building loses qualifying status retrospectively (HMRC enquiry)

|                     |                                                                                                                                                                                                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| What                | Building was claimed as community building. HMRC enquires and concludes it didn't meet 6 events × 10 attendees rule.                                                                                                                                                                 |
| HMRC position       | Repayment of community buildings allowance claimed. Standard GASDS portion may still be valid.                                                                                                                                                                                       |
| SwiftCause handling | Per-donation, retain BOTH classifications (community buildings AND standard GASDS). If retrospective reclass needed, aggregation engine can flip the building's donations from CB pool to Standard pool (subject to standard cap). Surface adjustment for next R68 (similar to A.2). |
| Implication         | Model B already handles this (classification is at aggregation time, can be re-run). Adjustment workflow shared with A.2.                                                                                                                                                            |
| Priority            | Phase 2                                                                                                                                                                                                                                                                              |

---

## D. Data lifecycle edge cases

### D.1 — GDPR right to erasure vs HMRC retention requirement

|                     |                                                                                                                                                                                                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| What                | Donor requests their personal data be deleted under UK GDPR Article 17                                                                                                                                                                                             |
| HMRC position       | Gift Aid records must be retained for 6 years from the end of the tax year in which the donation was made. Statutory obligation overrides erasure.                                                                                                                 |
| SwiftCause handling | Charity admin tools: the donor's data is retained for HMRC purposes. Anonymise non-statutory fields (e.g. preferences, marketing opt-ins) but retain declaration + donation per HMRC. Document the lawful basis at write time (legal obligation, Article 6(1)(c)). |
| Implication         | Privacy policy text. DPA addendum with charity. Charity-admin "respond to erasure request" flow.                                                                                                                                                                   |
| Priority            | Phase 2 (must exist before pilot if any donor exercises rights)                                                                                                                                                                                                    |

### D.2 — Donor data subject access request (DSAR) under UK GDPR

|                     |                                                                                                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| What                | Donor requests copy of all data SwiftCause holds about them.                                                                                                                         |
| HMRC position       | Not HMRC concern. UK GDPR Article 15.                                                                                                                                                |
| SwiftCause handling | Self-service "download my data" button on donor portal. Or charity-admin DSAR response flow with single-click data export per donor. Subject to ICO statutory 1-month response time. |
| Implication         | DSAR export feature. Process documentation.                                                                                                                                          |
| Priority            | Phase 2                                                                                                                                                                              |

### D.3 — Declaration validity period

|                     |                                                                                                                                                                                                                                                    |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What                | An enduring declaration is valid until the donor cancels OR ceases to be UK taxpayer. Single-donation declarations are valid only for that donation. Retrospective declarations are valid for donations up to 4 years before the declaration date. |
| HMRC position       | Charity may claim Gift Aid on donations going back 4 years from a valid declaration.                                                                                                                                                               |
| SwiftCause handling | Three declaration scopes: `single`, `enduring`, `retrospective`. Retrospective declarations include a `coversFromDate` field. Aggregation engine respects declaration scope when including donations in claim.                                     |
| Implication         | declarationScope enum (already Phase 3 P3-2). Phase 3 priority should arguably be Phase 2.                                                                                                                                                         |
| Priority            | Phase 2 (recommend upgrade from Phase 3)                                                                                                                                                                                                           |

### D.4 — Anonymous donation claimed retroactively

|                     |                                                                                                                                                                                                     |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What                | Donor donated anonymously (no email, no declaration). Later identifies themselves and wants to add Gift Aid retrospectively.                                                                        |
| HMRC position       | Allowed up to 4 years from donation date (per D.3). Donation must be traceable to the donor.                                                                                                        |
| SwiftCause handling | At kiosk: each anonymous donation gets a unique receipt code. Donor can enter the code later via portal + sign retrospective declaration → donation moves from anonymous pool to that donor's pool. |
| Implication         | Receipt code generation + redemption flow.                                                                                                                                                          |
| Priority            | Phase 3                                                                                                                                                                                             |

---

## E. Building / multi-charity edge cases

### E.1 — Building shared by two charities (community space)

|                     |                                                                                                                                                                                                          |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What                | A community building used by two different Gift Aid registered charities (e.g. shared church hall).                                                                                                      |
| HMRC position       | Each charity assesses qualification independently for its own use of the building. Both can claim if both meet 6 × 10 rule from their own activities at the building.                                    |
| SwiftCause handling | Building is a charity-scoped entity. Two charities each have their own Location record for the same physical building. Independent event tracking. Donations tagged to the receiving charity's Location. |
| Implication         | No cross-charity coupling. Model already supports this.                                                                                                                                                  |
| Priority            | Document only                                                                                                                                                                                            |

### E.2 — Building used part-year (acquired or disposed of mid-year)

|                     |                                                                                                                                    |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| What                | Charity acquires a new building partway through the tax year, or sells/loses access to one                                         |
| HMRC position       | Building qualifies only for the period it meets the 6 × 10 rule. Pro-rata may apply if activity threshold met within partial year. |
| SwiftCause handling | `firstQualifyingYear` + `lastQualifyingYear` per Location. Aggregation engine respects active period.                              |
| Implication         | Two new date fields. Aggregation filter.                                                                                           |
| Priority            | Phase 2                                                                                                                            |

### E.3 — Sponsored event collected at qualifying community building

|                     |                                                                                                                                                                                                                                                                |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What                | Sponsored walk + community building. Donations are sponsored (Gift Aid eligible if declarations captured) but the building's GASDS qualification can't include these donations.                                                                                |
| HMRC position       | Sponsored event donations are excluded from GASDS. They must be claimed via Gift Aid only.                                                                                                                                                                     |
| SwiftCause handling | Sponsored event campaign type already excludes from GASDS (per §29.3). Donations at community building during sponsored event tagged Location AND `campaignBuildingAffinity: sponsored_event` → goes to Gift Aid only, NOT to community buildings GASDS count. |
| Implication         | Already covered by Model B + sponsored event sentinel. No additional code.                                                                                                                                                                                     |
| Priority            | Document only                                                                                                                                                                                                                                                  |

---

## F. Operational edge cases

### F.1 — Cash count discrepancy at end of event

|                     |                                                                                                                                                                                                                                           |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What                | Charity collected £247 in cash at an event but kiosk recorded £230 in contactless. Discrepancy of £17 in cash.                                                                                                                            |
| HMRC position       | Cash and contactless are treated differently — GASDS for both, but the cash portion needs separate manual reconciliation.                                                                                                                 |
| SwiftCause handling | Cash reconciliation flow: charity admin enters total cash collected, system reconciles against any cash entries already in the platform. Discrepancy logged + flagged to charity admin (could be unmarked donations, theft, miscounting). |
| Implication         | Cash reconciliation UI. Audit log of discrepancies.                                                                                                                                                                                       |
| Priority            | Phase 3                                                                                                                                                                                                                                   |

### F.2 — Multiple kiosks at same event, same building, multiple charities

|                     |                                                                                                                                                             |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What                | At a community event, three charities each have a kiosk in the same hall.                                                                                   |
| HMRC position       | Each charity claims its own donations. No cross-attribution.                                                                                                |
| SwiftCause handling | Each kiosk is registered to a specific charity. Donations route to that charity only. Event records are per-charity (each charity's view of "their event"). |
| Implication         | No coupling. Already supported.                                                                                                                             |
| Priority            | Document only                                                                                                                                               |

### F.3 — Migration of historic donations into the platform

|                     |                                                                                                                                                                                                                                                     |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What                | New charity onboards bringing 12 months of historic donation data (from a previous platform).                                                                                                                                                       |
| HMRC position       | Historic Gift Aid claims valid up to 4 years if declarations captured at time.                                                                                                                                                                      |
| SwiftCause handling | Bulk import flow with declaration provenance: source platform, original declaration capture date, original donation date. Imported donations excluded from new R68 export unless charity admin explicitly opts in (avoids accidental double-claim). |
| Implication         | Bulk import + provenance fields + opt-in flag.                                                                                                                                                                                                      |
| Priority            | Phase 3 (not a pilot requirement)                                                                                                                                                                                                                   |

---

## G. Summary — what NEEDS to be in v7 §30 (Edge Cases) vs PHASE LATER

### Must be in v7 §30 by Mon 1 June:

- A.1 Refund within tax year, pre-submission (Phase 1)
- A.4 Failed payment mid-flow (Phase 1.5)
- B.3 Under-18 self-declaration (Phase 1.5)
- D.1 GDPR erasure vs HMRC retention conflict (lawyer brief amendment needed)
- D.3 Declaration scope (single / enduring / retrospective)
- F.2 Multi-kiosk same event (document — no code)
- E.1 Shared community buildings (document — no code)

### Phase 2 (pre-first-submission, target 31 July):

- A.2 Refund post-submission + Box 2 adjustment workflow
- A.3 Chargebacks
- A.5 Cross-border currency
- B.2 Corporate donor entity type
- B.6 Cross-charity same donor
- C.1 HMRC partial rejection workflow
- C.2 HMRC enquiry audit pack export
- C.4 Building retroactive reclass (Model B already handles, needs surface UI)
- D.2 DSAR / GDPR Article 15 export
- E.2 Building part-year acquisition / disposal

### Phase 3 (post-commercial polish):

- A.6 Mass donations / corporate matching / sponsored event upload
- B.1 Joint declarations
- B.4 Donor moves abroad
- B.5 Donor death
- D.4 Anonymous donation retroactive claim
- F.1 Cash reconciliation
- F.3 Historic donation migration

### Document only (no code needed):

- B.7 Donor under-pays tax (donor's risk, not platform's)
- C.3 HMRC rule change response process
- E.3 Sponsored event at community building (already correct)

---

## H. Honest gap statement

This view covers ~30 additional edge cases beyond the first 30. There are MORE still uncovered:

- Multi-currency display vs claim amounts
- Donor portal login / forgotten password / 2FA
- Admin portal RBAC (who can see what)
- Mid-campaign donor moving from anonymous to identified
- Donor changing email (declaration ownership)
- Building re-naming (audit trail)
- Charity merger / split (donor + declaration migration)
- Stripe Connect account suspension mid-claim period

A genuinely complete edge case catalogue is probably 100-150 items. This doc captures the load-bearing ones for pilot + first commercial year. Full catalogue is a multi-week deliverable post-pilot.
