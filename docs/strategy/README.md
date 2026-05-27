# SwiftCause Strategy Pack — `docs/strategy/`

This folder holds the strategy, governance, and design documents that underpin the SwiftCause Gift Aid + GASDS work. These are **destination-state** documents — they describe what we are building and why. Day-to-day flow documentation lives in `docs/` (e.g. `GIFTAID_FLOW.md`, `GASDS_EXPORT_FLOW.md`).

**Last updated:** 26 May 2026
**Pilot date:** 22 June 2026
**Target for first real HMRC R68 submission:** Q3 2026

---

## Reading order

If you're new to this work, read in this order:

1. **[`documentation-management-plan.md`](./documentation-management-plan.md)** — how docs in this folder relate to each other, who owns what, when they get updated, and the reality-audit precondition (read this first to understand the tags used in every other doc).
2. **[`golive-giftaid-gasds.md`](./golive-giftaid-gasds.md)** — the go-live readiness picture for the 22 June pilot: 3-process HMRC model, Tier 0/1/2 charity opt-in, per-record tracking, 3-gate sign-off cadence.
3. **[`giftaid-design-pack-v0.1.md`](./giftaid-design-pack-v0.1.md)** — the six NEW spec sections drafted 26 May (§8.4 ODS format, §9 GASDS rewrite, §26 verified-total architecture, §27 phased remediation, §28 charity tiers, §29 Community Buildings GASDS).
4. **[`giftaid-edge-cases.md`](./giftaid-edge-cases.md)** — ~30 edge cases beyond the design pack (refunds, chargebacks, GDPR vs HMRC retention, joint declarations, building eligibility loss, etc.) with phase assignments.
5. **[`system-design-v7.md`](./system-design-v7.md)** — DRAFT consolidated System Design. **Reality audit pending — do not treat as canonical until 1 June.** Once the audit is complete this becomes the master spec.

---

## Source-of-truth designations

| Topic                                               | Authoritative doc                                              |
| --------------------------------------------------- | -------------------------------------------------------------- |
| End-to-end system architecture for Gift Aid + GASDS | `system-design-v7.md` (when finalised; v6 in Drive until then) |
| HMRC R68 / R68CB compliance checklist               | Compliance Guide v2 (in Drive — not in repo yet)               |
| Code-vs-spec gap analysis                           | The compliance audit doc (in Drive — point-in-time, 26 May)    |
| Phased remediation roadmap                          | `giftaid-design-pack-v0.1.md` §27 + `system-design-v7.md` §27  |
| Per-charity opt-in tier model                       | `system-design-v7.md` §28 + `golive-giftaid-gasds.md` §3       |
| Community Buildings GASDS architecture              | `system-design-v7.md` §29 + `giftaid-design-pack-v0.1.md` §29  |
| Edge-case handling per scenario                     | `giftaid-edge-cases.md`                                        |
| Doc ownership + refresh cadence                     | `documentation-management-plan.md`                             |

---

## Tag scheme (used across all docs)

Every section of every spec doc carries one of five tags:

| Tag                   | Meaning                                                                 |
| --------------------- | ----------------------------------------------------------------------- |
| **CONFIRMED CURRENT** | Verified by agent owner against current code, no gap                    |
| **DRIFTED**           | Spec says X, code does Y. Gap is named in the doc.                      |
| **ASPIRATIONAL**      | Planned, not built. Do NOT cite as current state in lawyer/charity docs |
| **UNKNOWN**           | No source confirms or denies. Investigate before next refresh           |
| **DEPRECATED**        | Was real, now removed. Kept for audit trail                             |

See `documentation-management-plan.md` §4 (Amendment 4) for the full reality-audit procedure.

---

## What's intentionally NOT in this folder

The following documents exist in Drive but are **not published to this repo** by design:

- **PM Definitive Plan** — internal-only orchestration / weekly countdown doc
- **Legal & Compliance Brief** — confidential, intended for the law firm pricing inquiry
- **EOD Master Status** synthesis — internal cross-workstream daily summary
- **Compliance Blueprint PDF** (NotebookLM mirror) — supporting blueprint, lives in Drive
- **Compliance audit (26 May)** — point-in-time gap analysis, lives in Drive as the remediation tracker

If you need access to any of those, ask Qamar — they're shared on a need-to-know basis.

---

## Three things to know about this folder

1. **Strategy ≠ Flow.** The flow docs in `docs/` describe how the code behaves today. The strategy docs here describe the destination. Both are needed, but for different audiences.
2. **One commit, multiple docs.** When a structural decision changes (e.g. the 3-process HMRC model expands to 4), expect a single PR that updates several files in this folder coherently — not piecemeal edits.
3. **Pilot-driven cadence.** Until the 22 June pilot ships, this folder may update daily. Post-pilot, it shifts to weekly. After the first real HMRC R68 submission (Q3 2026), it shifts to per-release.
